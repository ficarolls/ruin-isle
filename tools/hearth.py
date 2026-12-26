"""Build public/hearth.glb from the Hearth's walkable shell. Blender 5.1: -b -P tools/hearth.py.
Pass -- --house-still for the eye-height cottage render, or -- --stills for the cottage and square.
Game uses x east, y up, z south. Blender uses x east, y north, z up.
"""
import json
import math
import random
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'hearth.glb'
RULES = json.loads(subprocess.run(
    ['node', '--input-type=module', '-e', """
      import { HOUSES, SQUARE, PAVING, FIRE_PLACE } from './src/levels/isle/hearth/village.js';
      import { DOOR_W, SHELLS, TOWER_SHELL } from './src/levels/isle/hearth/shell.js';
      import { GROUND } from './src/levels/isle/hearth/base.js';
      import { MAP_QUARTERS } from './src/view/stages/isle/hearth/blocks.js';
      console.log(JSON.stringify({ HOUSES, SQUARE, PAVING, FIRE_PLACE, DOOR_W, SHELLS, TOWER_SHELL, GROUND, MAP_QUARTERS }));
    """], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
HOUSE, SHELL = RULES['HOUSES'][3], RULES['SHELLS'][3]
GROUND, SQUARE, PAVING = (RULES[k] for k in ('GROUND', 'SQUARE', 'PAVING'))
rng = random.Random(30)

# sRGB swatches. The glass has its own two tones in the same atlas.
COLOURS = {
    'wash': '#aa9f8b', 'roomwash': '#a28b75', 'chimney': '#a39380',
    'sandstone': '#aa9183', 'sandstone2': '#bba18c', 'sandstone3': '#9d897d',
    'plinth': '#938077', 'limestone': '#c5ae91', 'room': '#826652',
    'oak': '#824b31', 'oak2': '#965d3c', 'oak3': '#a56a43', 'endgrain': '#b58255',
    'beam': '#593b30', 'iron': '#4e4240',
    'clay': '#b76545', 'clay2': '#ba6c4b', 'clay3': '#a65438', 'clay4': '#c07852',
    'ridge': '#c47a53', 'underroof': '#764335',
    'brass': '#c58b35', 'brass-edge': '#e0a846', 'brass-dark': '#825125',
    'glass': '#f4be66', 'glass2': '#eaa458',
    'paving': '#a69b98', 'paving2': '#a39997', 'paving3': '#a89e99', 'paving4': '#aa9d94',
    'setts': '#b1a397', 'setts2': '#ac9e94', 'joint': '#8d817d',
    'inlay': '#dfc9a1', 'inlay2': '#d6be95',
    'grass': '#626b40', 'grass2': '#7d804c', 'grass3': '#918653',
}
GRID, CELL = 8, 8
SWATCH = {name: i for i, name in enumerate(COLOURS)}


def game(x, y, z):
    return Vector((x, -z, y))


def place(x, y, z, yaw=0):
    return Matrix.Translation(game(x, y, z)) @ Matrix.Rotation(yaw, 4, 'Z')


class Kit:
    """One mesh, each piece with a single swatch (sampled at its centre)."""

    def __init__(self, name, shaded=False):
        self.name, self.bm = name, bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.shade = self.bm.verts.layers.float_color.new('Shade') if shaded else None

    def take(self, bm, colour, bevel=0, matrix=None, segments=1, shade=None):
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segments,
                            affect='EDGES', clamp_overlap=True)
        bm.normal_update()
        verts = {v: self.bm.verts.new(matrix @ v.co if matrix is not None else v.co) for v in bm.verts}
        if self.shade is not None:
            for source, vert in verts.items():
                vert[self.shade] = shade(source) if shade else (1, 1, 1, 1)
        for face in bm.faces:
            index = SWATCH[colour(face) if callable(colour) else colour]
            uv = ((index % GRID + .5) / GRID, (index // GRID + .5) / GRID)
            added = self.bm.faces.new([verts[v] for v in face.verts])
            for loop in added.loops:
                loop[self.uv].uv = uv
        bm.free()

    def box(self, matrix, colour, bounds, bevel=0, segments=1):
        a0, a1, f0, f1, y0, y1 = bounds
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            a, y, f = v.co
            v.co = game(a0 + (a + .5) * (a1 - a0), y0 + (y + .5) * (y1 - y0), f0 + (f + .5) * (f1 - f0))
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        if bevel >= .025:
            # Clip the corners in the broad face of each stone or timber.
            axis = min(range(3), key=(a1-a0, f1-f0, y1-y0).__getitem__)
            edges = [e for e in bm.edges if abs(e.verts[1].co[axis] - e.verts[0].co[axis]) > 1e-5]
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=segments, affect='EDGES', clamp_overlap=True)
        self.take(bm, colour, matrix=matrix)

    def finish(self, material):
        bmesh.ops.triangulate(self.bm, faces=list(self.bm.faces))
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.data.materials.append(material)
        print(f'{self.name}: {len(mesh.polygons)} triangles', flush=True)
        return obj


def prism(bottom, top, *, close_bottom=True):
    """Two rings of (a, y, f), matched corner for corner."""
    bm = bmesh.new()
    n = len(top)
    lo, hi = ([bm.verts.new(game(*p)) for p in ring] for ring in (bottom, top))
    # A right-handed loop seen from outside the top of the prism.
    bm.faces.new(hi)
    if close_bottom:
        bm.faces.new(lo[::-1])
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([lo[i], lo[j], hi[j], hi[i]])
    if close_bottom:
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return bm


def stock(kit, matrix, colour, x, y, z, w, h, d, bevel=.025, segments=1):
    kit.box(matrix, colour, (x-w/2, x+w/2, z-d/2, z+d/2, y, y+h), bevel, segments)


def profile(kit, matrix, colour, points, f0, f1, bevel=.025):
    mid = sum((Vector(p) for p in points), Vector((0,0)))/len(points)
    outer = [Vector(p) for p in points]
    front = [p + (mid-p).normalized()*bevel for p in outer]
    piece = prism([(a,y,f0) for a,y in outer], [(a,y,f1) for a,y in front])
    kit.take(piece, colour, matrix=matrix)


def lathe(kit, matrix, rings, colour, segments=10, caps=True, inside=False):
    bm = bmesh.new()
    points = [[bm.verts.new((r * math.cos(t*math.tau/segments), r * math.sin(t*math.tau/segments), y))
               for t in range(segments)] for r, y in rings]
    for lo, hi in zip(points, points[1:]):
        for i in range(segments):
            j = (i + 1) % segments
            face = [lo[i], lo[j], hi[j], hi[i]]
            bm.faces.new(face[::-1] if inside else face)
    if caps:
        bm.faces.new(points[0][::-1])
        bm.faces.new(points[-1])
    kit.take(bm, colour, matrix=matrix)


def upright(bounds, clip, lean=(0,0), taper=1):
    a0,a1,f0,f1,y0,y1 = bounds
    clip = min(clip,(a1-a0)/3,(f1-f0)/3)
    outline = [(a0+clip,f0),(a0,f0+clip),(a0,f1-clip),(a0+clip,f1),
               (a1-clip,f1),(a1,f1-clip),(a1,f0+clip),(a1-clip,f0)]
    ac,fc = (a0+a1)/2,(f0+f1)/2
    return prism([(a,y0,f) for a,f in outline],
                 [(ac+(a-ac)*taper+lean[0],y1,fc+(f-fc)*taper+lean[1]) for a,f in outline])


def paving_block(kit, m, colour, l, r, edge, along_a, top):
    # Only the top and outside shoulder show above the bed's mortar.
    f0,f1 = edge
    corners = [(l,f0),(l,f1),(r,f1),(r,f0)]
    if not along_a:
        corners = [(f,a) for a,f in corners][::-1]
    mid_a,mid_f = (sum(p[j] for p in corners)/4 for j in (0,1))
    face = [(a+math.copysign(.027,mid_a-a),top,f+math.copysign(.027,mid_f-f)) for a,f in corners]
    kit.take(prism([(a,top-.062,f) for a,f in corners], face, close_bottom=False), colour, matrix=m)


def foundation(kit, m):
    for slab in [SHELL['plinth'], *SHELL['stairs']]:
        if slab is None:
            continue
        a0, a1, f0, f1, top = (slab[k] for k in ('a0', 'a1', 'f0', 'f1', 'top'))
        kit.box(m, 'plinth', (a0, a1, f0, f1, GROUND-.22, top-.035))
        # Large rim stones, with mortar below the joints. Every edge stays within the walked rectangle.
        for along_a in (True, False):
            lo, hi = (a0, a1) if along_a else (f0+.34, f1-.34)
            for side in (-1, 1):
                n = max(1, round((hi-lo)/1.2))
                for i in range(n):
                    l, r = lo+(hi-lo)*i/n+.013, lo+(hi-lo)*(i+1)/n-.013
                    edge = (f0, f0+.34) if side < 0 else (f1-.34, f1)
                    if not along_a:
                        edge = (a0, a0+.34) if side < 0 else (a1-.34, a1)
                    paving_block(kit,m,rng.choice(STONE),l,r,edge,along_a,top)
        if slab is SHELL['plinth']:
            # Broad landing slabs outside the door. The room's boards share the same floor level.
            front = HOUSE['d']/2
            for i in range(5):
                l = a0+.34+(a1-a0-.68)*i/5
                r = a0+.34+(a1-a0-.68)*(i+1)/5
                paving_block(kit,m,rng.choice(STONE),l+.013,r-.013,(front-.04,f1-.351),True,top)


STONE = ('sandstone', 'sandstone2', 'sandstone3')
WALL_LEAN = .025


def plaster(kit, m, bm, coat, base, top, gable=None, side=0):
    """Give the plaster enough vertices for the damp foot and the shade below the roof."""
    cuts = [((0,0,y),(0,0,1)) for y in (base+.055, base+.4)]
    if gable:
        width, peak = gable
        grade = (peak-top)/width
        cuts.extend([((0,0,0),(1,0,0)),
                     ((0,0,peak-.35),(-grade,0,1)), ((0,0,peak-.35),(grade,0,1))])
    else:
        cuts.append(((0,0,top-.35),(0,0,1)))
        cuts.append(((0,0,0),(0,1,0)))
    for point, normal in cuts:
        bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=.00001,
                             plane_co=point, plane_no=normal)

    def shade(co):
        a, f, y = co.x, -co.y, co.z
        ceiling = peak - grade*abs(a) if gable else top
        damp = min(1, max(0, (base+.4-y)/.345)) ** 1.35
        damp *= .88 + .12*math.cos(a*1.6 + f*.9)
        eaves = min(1, max(0, (y-ceiling+.35)/.35)) ** 1.4
        return tuple((1-damp*wet)*(1-eaves*shadow)
                     for wet, shadow in ((.42,.27),(.50,.30),(.53,.32))) + (1,)

    # Shade in the unleaned frame so the strip stays the same width on each face.
    shaded = {}
    for v in bm.verts:
        shaded[v] = shade(v.co)
        retreat = max(0, v.co.z-base)*WALL_LEAN
        a, f = v.co.x, -v.co.y
        if gable:
            # Keep the doorway jambs at their rule positions while drawing in the corners.
            a -= math.copysign(retreat * max(0, (abs(a)-2)/(width-2)), a)
        else:
            a -= side*retreat
        f -= math.copysign(retreat*min(1, abs(f)/2.7), f)
        v.co = game(a,v.co.z,f)
    kit.take(bm, coat, matrix=m, shade=shaded.__getitem__)


def facade(kit, m, w, d, base, top, ridge):
    # Explicit face divisions leave an open doorway and keep its surrounding plaster continuous.
    floor, eave = base-.17, top-.027
    peak = (.038,ridge-.138)
    lintel = next(wall for wall in SHELL['walls'] if wall['name'].endswith('-lintel'))
    l,r = (lintel['a']+side*lintel['ha'] for side in (-1,1))
    head = lintel['low']
    for side in (-1,1):
        bm = bmesh.new()
        layers = [{}, {}]

        def ring(corners, layer):
            verts = layers[layer]
            for a,y in corners:
                if (a,y) not in verts:
                    f = d-.3 if layer==0 else d
                    verts[a,y] = bm.verts.new(game(a,y,side*f))
            return [verts[p] for p in corners]

        if side == 1:
            faces = [
                [(-w,floor),(l,floor),(l,head),(-w,head)],
                [(r,floor),(w,floor),(w,head),(r,head)],
                [(-w,head),(l,head),(r,head),(w,head),(w,eave),(-w,eave)],
            ]
            outline = [(-w,floor),(l,floor),(l,head),(r,head),(r,floor),(w,floor),
                       (w,head),(w,eave),peak,(-w,eave),(-w,head)]
        else:
            faces = [[(-w,floor),(w,floor),(w,eave),(-w,eave)]]
            outline = [(-w,floor),(w,floor),(w,eave),peak,(-w,eave)]
        faces.append([(-w,eave),(w,eave),peak])
        for face in faces:
            bm.faces.new(ring(face,1))
            bm.faces.new(ring(face,0)[::-1])
        for i,p in enumerate(outline):
            q = outline[(i+1)%len(outline)]
            bm.faces.new([*ring([p,q],0),*ring([q,p],1)])
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

        def coat(face):
            return 'roomwash' if face.normal.y*side > .8 else 'wash'
        plaster(kit, m, bm, coat, base, eave, gable=(w, peak[1]))


def walls(kit, m):
    base, top, ridge = SHELL['door']['base'], SHELL['top'], SHELL['ridge']
    w, d = HOUSE['w']/2, HOUSE['d']/2
    for wall in SHELL['walls']:
        if not wall['name'].endswith('-side'):
            continue
        a, f, ha, hf, low, high = (wall[k] for k in ('a','f','ha','hf','low','high'))
        def coat(face):
            return 'roomwash' if face.normal.x*a < -.46 else 'wash'
        side = 1 if a > 0 else -1
        bm = upright((a-ha,a+ha,f-hf+.11,f+hf-.11,low,high),.103)
        plaster(kit, m, bm, coat, base, top, side=side)
    facade(kit,m,w,d,base,top,ridge)
    for side in (-1, 1):
        # Worn corner dressing: alternating long and short courses, firmly bedded in the plaster.
        for a in (-1, 1):
            for i in range(5):
                width, depth = (.60, .41) if i % 2 == 0 else (.43, .60)
                y = base+.026+i*.51
                retreat = (y-base)*WALL_LEAN
                x,z = w+.055-retreat,d+.055-retreat
                x0,z0 = x-width,z-depth
                outline = [(x0,z0),(x0,z-.049),(x0+.034,z),
                           (x-.086,z),(x,z-.073),(x,z0)]
                points = [(a*p,y,side*q) for p,q in outline]
                stone = prism(points, [(p,y+.461,q) for p,_,q in points])
                kit.take(stone,rng.choice(STONE),matrix=m)
    # Oak floor inside the shell, at the plinth's walked height. Subtle board joints.
    for i in range(10):
        width = (w*2-.34)/10
        stock(kit, m, rng.choice(('room', 'oak', 'room')), -w+.17+(i+.5)*width, base-.052,
              0, width-.015, .069, d*2-.28, .012)
    # Rough timber under the eaves and the rafters through it.
    for side in (-1, 1):
        stock(kit, m, 'beam', side*(w-.025), top-.30, 0, .23, .19, 6.25, .038)
        for f in (-2.74, -1.67, -.54, .53, 1.65, 2.75):
            stock(kit, m, 'oak', side*(w+.19), top-.51, f, .46, .18, .18, .018)


def doorway(kit, m):
    door = SHELL['door']
    a, base, f, half = door['a'], door['base'], door['f'], RULES['DOOR_W']/2
    # All the trim lies outside the rectangular entrance. The arc sits above its clear head.
    for s in (-1, 1):
        stock(kit, m, 'beam', a+s*(half+.048), base+.015, f+.005, .086, 2.2, .23, .015)
        for i in range(4):
            width = (.266, .306, .258, .283)[i]
            stock(kit, m, STONE[i % 3], a+s*(half+.097+width/2), base+.015+i*.55, f+.055,
                  width, .532, .31, .044)
    ri, ro, spring = half+.093, half+.392, base+2.18
    for i in range(7):
        p, q = math.pi*i/7+.012, math.pi*(i+1)/7-.012
        step = .065 if i == 3 else 0
        points = [(a+math.cos(t)*r, spring+math.sin(t)*(r-ri+.48))
                  for t, r in [(p, ri), (p, ro+step), (q, ro+step), (q, ri)]]
        profile(kit, m, STONE[i % 3], points, f-.071, f+.214+step/4, .035)
    stock(kit, m, 'limestone', a, base-.065, f+.006, 1.57, .088, .35, .026)


def window(kit, glass, m, a, y, f, yaw=0, scale=1):
    m = m @ place(a, y, f, yaw) @ Matrix.Diagonal((scale, scale, scale, 1))
    stock(kit, m, 'beam', 0, -.105, .041, 1.04, 1.19, .17, .044)
    inset_face(glass, [(-.40,0,.157),(.40,0,.157),(.40,.515,.157),(-.40,.515,.157)], 'glass2', m)
    inset_face(glass, [(-.40,.515,.157),(.40,.515,.157),(.40,1.,.157),(-.40,1.,.157)], 'glass', m)
    for s in (-1, 1):
        stock(kit, m, 'oak', s*.446, -.042, .151, .136, 1.09, .176, .027)
    for y0 in (-.064, .978):
        stock(kit, m, 'oak2', 0, y0, .154, .978, .128, .184, .027)
    stock(kit, m, 'oak2', 0, .026, .175, .064, .975, .084, .013)
    stock(kit, m, 'oak3', 0, .479, .18, .782, .075, .078, .013)
    stock(kit, m, 'limestone', 0, -.198, .105, 1.20, .149, .35, .049)
    stock(kit, m, 'sandstone2', 0, 1.09, .07, 1.10, .171, .24, .052)
    for s in (-1, 1):
        leaf = m @ place(s*.56, -.019, .15, s*.23)
        for i in range(3):
            stock(kit, leaf, ('oak', 'oak3', 'oak2')[i], s*(.072+i*.139), i*.011,
                  0, .132, 1.065-i*.018, .116, .019)
        for y0 in (.171, .771):
            stock(kit, leaf, 'oak', s*.21, y0, .067, .471, .125, .095, .023)


def roof_tile(side, a0, a1, tilt, f0, f1, lift, y_at, eave):
    bm = bmesh.new()
    ends = []
    for toe, f in ((a1,f0+.014),(a1+tilt,f1-.014)):
        # The two bevel segments turn the crown into a 14.5 cm nose.
        section = [(a0,lift-.092), (toe-.057,lift), (toe-.017,lift-.016),
                   (toe,lift-.048), (toe-.016,lift-.145)]
        ends.append([bm.verts.new(game(side*a,y_at(side*a,f,offset),f)) for a,offset in section])
    lo,hi = ends

    def face(verts):
        bm.faces.new(verts if side == 1 else verts[::-1])

    for i in range(4):
        face([lo[i],hi[i],hi[i+1],lo[i+1]])
    # The next course and the decking cover the tail. Only the rounded nose has exposed ends.
    face(lo[1:])
    face(hi[:0:-1])
    if eave:
        face([lo[-1],hi[-1],hi[0],lo[0]])
    return bm


def roofing(kit, m):
    # Take the roof run and rise from the walked boards.
    board = SHELL['boards'][0]
    run, reach = 2*board['hl'], board['hw']
    slope = math.tan(board['pose']['pitch'])
    ridge = board['pose']['y'] + board['hl']*slope
    def y_at(a, f, lift):
        sag = .156 * (1 - min(1, (f/reach)**2)) * max(0, 1-abs(a)/run)
        return ridge-slope*abs(a)-sag+lift

    for side in (-1, 1):
        # The continuous board under the tiles carries the height across joints and around the uneven eave.
        for step in range(4):
            f0, f1 = -reach+2*reach*step/4, -reach+2*reach*(step+1)/4
            corners = [(0, f0), (side*run, f0), (side*run, f1), (0, f1)]
            kit.take(prism([(a, y_at(a,f,-.185), f) for a,f in corners],
                           [(a, y_at(a,f,-.045), f) for a,f in corners]),
                     'underroof', matrix=m)
        # Five courses of chunky tiles: each course stands proud of the one above by a thick nose.
        rows = 5
        for row in range(rows):
            count = 5
            cuts = [-reach, *(-reach+2*reach*i/count+(.17 if row%2 else -.13)+rng.uniform(-.12,.12)
                              for i in range(1,count)), reach]
            for i, (f0, f1) in enumerate(zip(cuts, cuts[1:])):
                a0 = max(0, run*row/rows-.1)
                ragged = row == rows - 1
                a1 = run*(row+1)/rows + rng.uniform(-.067, .076)*(1.45 if ragged else .68) + .045
                tilt = rng.uniform(-.023, .023)
                lift = rng.uniform(.075,.11)
                tile = roof_tile(side, a0, a1, tilt, f0, f1, lift, y_at, ragged)
                kit.take(tile, rng.choice(('clay','clay2','clay2','clay3','clay4')), matrix=m)
        # Thick rake boards in the gable overhang, with their ends visible below the lowest tile row.
        for f in (-reach+.108, reach-.108):
            corners = [(0, f-.095), (side*(run+.015), f-.095), (side*(run+.015), f+.095), (0, f+.095)]
            kit.take(prism([(a, y_at(a,f,-.267), f) for a,f in corners],
                           [(a, y_at(a,f,-.124), f) for a,f in corners]), 'beam', matrix=m)
    # Each cap turns over the two slabs. The ridge's centre is visibly lower than both ends.
    for i in range(8):
        start, end = -reach+2*reach*i/8, -reach+2*reach*(i+1)/8
        section = [(-.28,-.103),(-.26,.063),(-.115,.077),(0,.082),
                   (.115,.077),(.26,.063),(.28,-.103),(0,-.141)]
        rings = [[(a,y_at(a,f,lift),f) for a,lift in section] for f in (start+.003,end-.003)]
        kit.take(prism(*rings), 'ridge' if i % 3 else 'clay4', matrix=m)


def chimney(kit, m):
    # The stack starts below the near slope. The tiles meet its tapered breast on all four sides.
    a, f = 1.51, 1.18
    flank = m @ place(a, SHELL['top']+.20, f)
    stack = upright((-.45,.45,-.45,.45,0,2.39),.083,(.029,.038),taper=.83)
    kit.take(stack, 'chimney', matrix=flank)
    cap = flank @ place(.029, 2.32, .038)
    ring = bmesh.new()
    rim = [(-.49,-.39),(-.39,-.49),(.39,-.49),(.49,-.39),
           (.49,.39),(.39,.49),(-.39,.49),(-.49,.39)]
    rings = [[ring.verts.new(game(a*size,y,f*size)) for a,f in rim]
             for size,y in ((.98,0),(1.05,.092),(.92,.233),(.53,.233),(.56,-.08))]
    for lo,hi in zip(rings,rings[1:]):
        for i in range(len(rim)):
            j = (i+1)%len(rim)
            ring.faces.new([lo[j],lo[i],hi[i],hi[j]])
    kit.take(ring,'sandstone2',matrix=cap)
    stock(kit, cap, 'beam', 0, -.14, 0, .54, .099, .56, .015)
    # Iron strap, elbow and peened bolts on the face that looks toward the square.
    stock(kit, flank, 'iron', .025, 1.47, .434, .17, .60, .105, .031)
    stock(kit, flank, 'iron', .025, 1.91, .661, .108, .111, .51, .022)
    for y in (1.55, 1.967):
        stock(kit, flank, 'brass-dark', .025, y, .493, .068, .063, .035, .012)
    stock(kit, flank, 'brass-dark', .025, 1.773, .902, .095, .148, .084, .022)
    bell = flank @ place(.025, 1.301, .902)
    lathe(kit, bell, [(.256,.024), (.219,.076), (.153,.185), (.127,.35), (.074,.435)], 'brass')
    lathe(kit, bell, [(.246,0), (.265,.024), (.251,.059)], 'brass-edge', caps=False)
    lathe(kit, bell, [(.246,0), (.143,.078), (.088,.203)], 'brass-dark', caps=False, inside=True)
    lathe(kit, bell, [(.031,-.115), (.06,-.084), (.06,-.042), (.029,-.009), (.029,.07)], 'brass-dark', 8)


def corner_grass(kit, m, base):
    grass = random.Random(81)
    for side in (-1, 1):
        bm = bmesh.new()
        for _ in range(9):
            a = side*(HOUSE['w']/2 + .20) + grass.uniform(-.10,.10)
            f = HOUSE['d']/2 + .19 + grass.uniform(-.12,.13)
            angle = grass.uniform(0,math.tau)
            dx, df = math.cos(angle), math.sin(angle)
            height, lean = grass.uniform(.09,.26), grass.uniform(.045,.125)
            y = base-.012
            blade = [bm.verts.new(game(x,y,z)) for x,z in ((a-df*.018,f+dx*.018), (a+df*.018,f-dx*.018))]
            blade.append(bm.verts.new(game(a+dx*lean,y+height,f+df*lean)))
            blade.append(bm.verts.new(game(a+dx*.041,y+height*.37,f+df*.041)))
            for i,j,k in ((0,1,3),(1,2,3),(2,0,3),(0,2,1)):
                bm.faces.new([blade[i],blade[j],blade[k]])
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.faces.index_update()
        kit.take(bm, lambda face: ('grass','grass2','grass3')[face.index%3], matrix=m)


def build_house(kit, glass):
    m = place(HOUSE['x'], 0, HOUSE['z'], HOUSE['yaw'])
    base = SHELL['door']['base']
    foundation(kit, m)
    walls(kit, m)
    doorway(kit, m)
    window(kit, glass, m, 1.15, base+1.19, HOUSE['d']/2-.045)
    window(kit, glass, m, HOUSE['w']/2-.045, base+1.24, .83, math.pi/2, scale=.83)
    gable = HOUSE['d']/2-(HOUSE['eave']+.75)*WALL_LEAN
    stock(kit, m, 'beam', .038, SHELL['top']+.48, gable+.03, .41, .54, .14, .033)
    for dx in (-.107,.061):
        stock(kit, m, 'oak2', dx, SHELL['top']+.51, gable+.11, .071, .47, .055, .015)
    roofing(kit, m)
    chimney(kit, m)
    corner_grass(kit, m, base)




def polar(r, angle, y):
    return (r*math.cos(angle), y, r*math.sin(angle))


def paving(kit, m):
    heights = [st['y'] for st in reversed(PAVING['steps'])]+[PAVING['y']]
    inner, middle = (st['r'] for st in reversed(PAVING['steps']))
    outer = SQUARE['r']
    # The three mortared terraces meet edge to edge. The risers extend below the lower paving.
    bands = [(0, inner), (inner, middle), (middle, outer)]
    mortar = bmesh.new()
    for level, ((r0, r1), y) in enumerate(zip(bands, heights)):
        top = y-.044
        for i in range(64):
            a, b = i*math.tau/64, (i+1)*math.tau/64
            corners = [(r0,a), (r0,b), (r1,b), (r1,a)] if r0 else [(0,a), (r1,b), (r1,a)]
            mortar.faces.new([mortar.verts.new(game(*polar(r,t,top))) for r,t in corners])
            edge = r0 or r1
            low = heights[0]-.28 if not r0 else heights[level-1]-.065
            if r0:
                points = [(edge,a,low),(edge,b,low),(edge,b,top),(edge,a,top)]
                mortar.faces.new([mortar.verts.new(game(*polar(r,t,h))) for r,t,h in points])
            if r1 == outer:
                points = [(r1,b,heights[0]-.28),(r1,a,heights[0]-.28),(r1,a,top),(r1,b,top)]
                mortar.faces.new([mortar.verts.new(game(*polar(r,t,h))) for r,t,h in points])
    kit.take(mortar, 'joint', matrix=m)
    # Running joints, broad stones, separate dressed kerbs. Faces stay flat and the corner bevel catches light.
    fire = RULES['FIRE_PLACE']['r']
    courses = [(fire,4.2,12,0), (4.2,5.92,18,0), (5.92,inner,22,0),
               (inner,middle,24,1), (middle,11.07,24,2), (11.07,outer-.54,30,2),
               (outer-.54,outer,32,2)]
    for row, (r0, r1, n, level) in enumerate(courses):
        kerb = row in (2,3,6)
        y = heights[level]
        phase = rng.random() * math.tau
        for i in range(n):
            a = phase+i*math.tau/n
            b = a+math.tau/n
            centre = (a+b)/2
            # One clipped corner at each end, with subtly uneven radial joints.
            gap = .026/r0
            skew = rng.uniform(-.04,.04)/r0
            inset = .025
            stone_inner = r0/math.cos(math.pi/n)+.006 if row in (3,4) else r0+inset
            corners = [(stone_inner,a+gap), (stone_inner,b-gap),
                       (r1-inset,b-gap+skew), (r1-inset,centre), (r1-inset,a+gap+skew)]
            top = y+rng.uniform(-.009,.006)
            shoulder = [polar(r,t,top-(.105 if kerb and (j<2 if row!=6 else j>=2) else .041))
                        for j,(r,t) in enumerate(corners)]
            face = [polar(r+(.026 if j<2 else -.035), t+(.026/r if j in (0,4) else -.026/r if j in (1,2) else 0),top)
                    for j,(r,t) in enumerate(corners)]
            bm = prism(shoulder, face, close_bottom=False)
            palette = ('setts','setts2') if kerb else ('paving','paving2','paving3','paving4')
            kit.take(bm, rng.choice(palette), matrix=m)


# Simplified from the journal's island: a broad meadow and its southern inlet, the west forest's bluffs,
# the cave's eastern spur and the north bay between two headlands. Split at the four diagonal bearings.
COAST = {
    'meadow': [(4.6,4.6),(4.2,5.2),(3.55,5.4),(3.2,6.28),(2.51,6.89),(1.52,7.0),(.92,6.54),
               (.27,6.47),(-.36,6.74),(-1.33,6.61),(-2.04,6.13),(-2.72,6.48),(-3.38,6.08),(-4.31,5.48),(-4.78,4.78)],
    'forest': [(-4.78,4.78),(-5.68,4.05),(-5.56,3.32),(-6.26,2.81),(-6.49,2.06),(-6.89,1.67),
               (-6.58,.83),(-7.05,.12),(-6.84,-.72),(-6.45,-1.1),(-6.45,-1.75),(-6.86,-2.31),(-6.14,-2.72),
               (-6.26,-3.54),(-5.62,-4.02),(-4.93,-4.93)],
    'shore': [(-4.93,-4.93),(-4.44,-5.54),(-3.46,-6.14),(-2.68,-6.5),(-2.43,-6.09),(-2.87,-5.59),
              (-2.3,-5.04),(-1.92,-4.24),(-1.26,-3.92),(-.79,-3.56),(.04,-3.63),(.91,-3.52),(1.74,-3.87),
              (2.28,-4.18),(2.82,-4.83),(2.61,-5.39),(3.05,-5.98),(3.62,-5.63),(4.1,-5.53),(4.69,-4.69)],
    'cave': [(4.69,-4.69),(5.45,-4.53),(5.54,-3.64),(6.23,-3.3),(6.88,-2.41),(6.64,-1.64),
             (7.12,-.91),(7.02,-.12),(6.36,.55),(6.44,1.18),(5.74,1.67),(5.73,2.33),(5.18,2.79),
             (5.42,3.26),(5.0,4.06),(4.6,4.6)],
}


def inset_face(kit, points, colour, m):
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new(game(*p)) for p in points])
    f.normal_update()
    if f.normal.z < 0:
        f.normal_flip()
    kit.take(bm, colour, matrix=m)


def inlay(kit, part, m):
    y = PAVING['steps'][-1]['y']+.011
    points = [Vector(p) for p in COAST[part]]
    # Shared endpoint tangents keep the quarters joined when the fire changes the colour of just one.
    whole = [Vector(p) for name in ('meadow','forest','shore','cave') for p in COAST[name][:-1]]
    left, right = [], []
    for i, p in enumerate(points):
        k = whole.index(p)
        along = (whole[(k+1)%len(whole)]-whole[k-1]).normalized()
        across = Vector((-along.y, along.x))
        w = .132+.024*math.sin(p.x*3+p.y*1.6)
        if i in (0,len(points)-1):
            w = .14
        left.append(p+across*w)
        right.append(p-across*w)
    for i in range(len(points)-1):
        a, b, c, d = left[i], right[i], right[i+1], left[i+1]
        inset_face(kit, [(p.x,y+.004,p.y) for p in (a,b,c,d)], 'inlay2', m)
    # The land itself in pale stone, from the coast in to the fire's rim: a broad shape that reads from the glide.
    for i in range(len(points)-1):
        a, b = points[i], points[i+1]
        inner = [Vector((q.x, q.y)) * (2.9 / max(q.length, 1e-6)) for q in (a, b)]
        inset_face(kit, [(p.x,y,p.y) for p in (a, b, inner[1], inner[0])], 'inlay', m)
    islets = {
        'shore': [(-.75,-5.98,.34,.20),(.22,-5.76,.48,.31),(1.1,-6.32,.27,.18)],
        'meadow': [(1.97,7.29,.29,.16),(-2.1,7.08,.17,.12)],
        'forest': [(-7.27,1.03,.23,.35)],
        'cave': [(7.01,2.63,.21,.29)],
    }
    for x,z,w,d in islets[part]:
        ring = [(x+w*math.cos(a*math.tau/6+.2), z+d*math.sin(a*math.tau/6+.2)) for a in range(6)]
        inset_face(kit, [(x,y,z) for x,z in ring], 'inlay', m)


def rgb(hex_colour):
    return tuple(int(hex_colour[j:j+2],16)/255 for j in (1,3,5))


def atlas():
    side = GRID*CELL
    pixels = [0.,0.,0.,1.] * side**2
    for i, hex_colour in enumerate(COLOURS.values()):
        row, col = divmod(i, GRID)
        c = [*rgb(hex_colour), 1.]
        for y in range(row*CELL,(row+1)*CELL):
            k = (y*side+col*CELL)*4
            pixels[k:k+4*CELL] = c*CELL
    image = bpy.data.images.new('HearthAtlas', side, side, alpha=False)
    image.pixels.foreach_set(pixels)
    image.pack()
    mat = bpy.data.materials.new('Hearth')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = .86
    tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image, tex.interpolation = image, 'Closest'
    mat.node_tree.nodes.active = tex
    mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def preview_colours():
    """Workbench shows one color source at a time. Bake the atlas and shade together after export."""
    def linear(x):
        return x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4

    palette = [tuple(map(linear, rgb(c))) for c in COLOURS.values()]
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        mesh = obj.data
        layer = mesh.color_attributes.new(name='Preview', type='FLOAT_COLOR', domain='CORNER')
        mesh.color_attributes.active_color = layer
        shade = mesh.color_attributes.get('Shade')
        uv = mesh.uv_layers.active.data
        material = mesh.materials[0]
        for i, loop in enumerate(mesh.loops):
            u,v = uv[i].uv
            swatch = palette[int(v*GRID)*GRID+int(u*GRID)] if material.use_nodes else material.diffuse_color[:3]
            tint = shade.data[loop.vertex_index].color if shade else (1,1,1)
            layer.data[i].color = (*(c*s for c,s in zip(swatch,tint)), 1)


def render_stills(mat, square, only_house):
    """A neutral yard and cold fire rim for scale. These pieces are for the two stills only."""
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = .74
    display = scene.display.shading
    display.light, display.studiolight_rotate_z = 'STUDIO', .46
    display.studio_light = 'paint.sl'
    display.color_type = 'VERTEX'
    display.show_shadows, display.show_cavity, display.show_object_outline = True, True, False
    display.cavity_type = 'WORLD'
    display.cavity_ridge_factor, display.cavity_valley_factor = .46, .62
    scene.display.shadow_shift = .18
    scene.display.shadow_focus = .6
    scene.display.light_direction = (.45,-.5,.73)
    display.background_type = 'WORLD'
    scene.world = bpy.data.worlds.new('Hearth sky')
    scene.world.color = (.29,.39,.57)
    scene.display.render_aa = '32'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.resolution_percentage = 100

    # The terrain in play is drawn by the game. Here it meets the paving at the same height.
    lawn = bpy.data.materials.new('Preview ground')
    lawn.diffuse_color = (.23,.26,.145,1)
    ground = Kit('Preview ground')
    r = SQUARE['r']-.025
    for i in range(96):
        a,b = i*math.tau/96,(i+1)*math.tau/96
        corners = [(r,a),(r,b),(85,b),(85,a)]
        ground.take(prism([polar(r,a,GROUND-.43) for r,a in corners],
                          [polar(r,a,GROUND-.012) for r,a in corners], close_bottom=False), 'joint', matrix=square)
    ground.finish(lawn)
    fire = RULES['FIRE_PLACE']
    rim = Kit('Preview fire rim')
    for i in range(15):
        ang = i*math.tau/15
        stock(rim, square @ place(fire['r']*.91*math.cos(ang),0,fire['r']*.91*math.sin(ang), -ang+math.pi/2),
              STONE[i%3], 0, PAVING['steps'][-1]['y']-.04, 0, .94, .53+(i%3)*.017, .54, .094)
    lathe(rim, square @ place(0,PAVING['steps'][-1]['y']+.004,0), [(2.1,0),(2.1,.012)], 'iron', 30)
    rim.finish(mat)
    preview_colours()

    camera = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    out = ROOT / '.local' / 'orchestrate' / 'isle-hearth'
    out.mkdir(parents=True, exist_ok=True)

    def shoot(name, eye, target, size):
        camera.location = eye
        camera.rotation_euler = (target-eye).to_track_quat('-Z','Y').to_euler()
        scene.render.resolution_x, scene.render.resolution_y = size
        scene.render.filepath = str(out / f'{name}.png')
        bpy.ops.render.render(write_still=True)

    m = place(HOUSE['x'],0,HOUSE['z'],HOUSE['yaw'])
    camera.data.lens = 47
    shoot('trace2-house' if only_house else 'trace1-house',
          m @ game(8.0,PAVING['y']+1.7,12.5), m @ game(.1,4.72,.25), (1440,1040))
    if only_house:
        return
    for name in ('House3','House3Glass'):
        bpy.data.objects[name].hide_render = True
    camera.data.type, camera.data.ortho_scale = 'ORTHO', 29.5
    shoot('trace1-paving', square @ game(0,34,.001), square @ game(0,0,0), (1260,1260))


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat = atlas()
    house, glass, stones = Kit('House3', shaded=True), Kit('House3Glass'), Kit('Paving')
    build_house(house, glass)
    square = place(SQUARE['x'],0,SQUARE['z'])
    paving(stones, square)
    house_triangles = sum(len(kit.finish(mat).data.polygons) for kit in (house,glass))
    paving_triangles = len(stones.finish(mat).data.polygons)
    for part in RULES['MAP_QUARTERS']:
        kit = Kit(f'Map{part.title()}')
        inlay(kit, part, square)
        paving_triangles += len(kit.finish(mat).data.polygons)
    print(f'House with glass: {house_triangles} triangles. Paving with inlay: {paving_triangles} triangles.', flush=True)
    assert house_triangles <= 4000 and paving_triangles <= 3300
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True,
                             export_vertex_color='NAME', export_vertex_color_name='Shade')
    assert OUT.stat().st_size < 1_000_000
    print(f'Wrote {OUT.name} ({OUT.stat().st_size:,} bytes)', flush=True)
    if '--stills' in sys.argv or '--house-still' in sys.argv:
        render_stills(mat, square, only_house='--house-still' in sys.argv)


if __name__ == '__main__':
    main()

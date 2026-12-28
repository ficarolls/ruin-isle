"""Build public/hearth.glb from the Hearth's walkable shell. Blender 5.1: -b -P tools/hearth.py.
Pass -- --stills for the eye-height cottage and the village from the glide,
-- --square-still for the props, or -- --people-stills for the villager strips.
Game uses x east, y up, z south. Blender uses x east, y north, z up.
"""
import json
import math
import random
import subprocess
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from finish_glb import finish_glb
from hearth_people import build_people, render_people

OUT = (Path(sys.argv[sys.argv.index('--output')+1]).resolve() if '--output' in sys.argv
       else ROOT / 'public' / 'hearth.glb')
RULES = json.loads(subprocess.run(
    ['node', '--input-type=module', '-e', """
      import { BACK_TREES, BENCH, BRIDGE_FOOT, FIGURES, FIRE_PLACE, GARDEN_BEDS, HOUSES, LOW_WALL, PAVING, SEATS, SQUARE, STALL, TREE, WELL, YARD_PROPS } from './src/levels/isle/hearth/village.js';
      import { DOOR_W, SHELLS, TOWER_SHELL } from './src/levels/isle/hearth/shell.js';
      import { GROUND } from './src/levels/isle/hearth/base.js';
      import { drawnBody } from './src/levels/isle/body.js';
      import { MAP_QUARTERS } from './src/view/stages/isle/hearth/blocks.js';
      const BRIDGE_GRADE = Array.from({ length: 16 }, (_, i) => {
        const a = (i + .4) * Math.PI / 8;
        return drawnBody(BRIDGE_FOOT.x + 6.6 * Math.cos(a), BRIDGE_FOOT.z + 6.6 * Math.sin(a)) - GROUND;
      });
      console.log(JSON.stringify({ BACK_TREES, BENCH, BRIDGE_FOOT, FIGURES, FIRE_PLACE, GARDEN_BEDS, HOUSES, LOW_WALL, PAVING, SEATS, SQUARE, STALL, TREE, WELL, YARD_PROPS,
        BRIDGE_GRADE, DOOR_W, SHELLS, TOWER_SHELL, GROUND, MAP_QUARTERS }));
    """], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
GROUND, SQUARE, PAVING = (RULES[k] for k in ('GROUND', 'SQUARE', 'PAVING'))

# sRGB swatches. The glass has its own two tones in the same atlas.
COLOURS = {
    'wash': '#aa9f8b', 'roomwash': '#a28b75', 'chimney': '#a39380',
    'sandstone': '#aa9183', 'sandstone2': '#bba18c', 'sandstone3': '#9d897d',
    'plinth': '#938077', 'limestone': '#c5ae91', 'room': '#826652',
    'oak': '#824b31', 'oak2': '#965d3c', 'oak3': '#a56a43', 'endgrain': '#b58255',
    'sage': '#666c52', 'sage2': '#7a8062', 'sage3': '#8a8e70',
    'blue': '#54636a', 'blue2': '#65757a', 'blue3': '#78888b',
    'beam': '#593b30', 'iron': '#4e4240',
    'clay': '#9d6057', 'clay2': '#a86a60', 'clay3': '#784a47', 'clay4': '#ad7469',
    'ridge': '#ad7265', 'underroof': '#694440',
    'brass': '#c58b35', 'brass-edge': '#e0a846', 'brass-dark': '#825125',
    'glass': '#f4be66', 'glass2': '#eaa458',
    'paving': '#706761', 'paving2': '#6b625c', 'paving3': '#766c65', 'paving4': '#7a706a',
    'setts': '#797069', 'setts2': '#726861', 'joint': '#554d49',
    'inlay': '#a89b84', 'inlay2': '#887865',
    'grass': '#626b40', 'grass2': '#7d804c', 'grass3': '#918653',
    'ash-stone': '#8c878b', 'cinder': '#3a302e', 'rope': '#b39671',
    'linen': '#e8d6af', 'indigo': '#586e83', 'rust': '#a6583f', 'gold-wool': '#d3a14c',
    'straw': '#d9b675', 'oat-wool': '#9c855e', 'olive-wool': '#798653', 'walnut': '#634833',
    'skin': '#ba8665', 'skin-light': '#d8a484', 'skin-dark': '#a57858',
    'bark': '#705240', 'bark-light': '#89674e', 'leaf-shadow': '#5b6537', 'leaf-sun': '#939152',
    'flower-rose': '#c7878b', 'soil': '#625047',
}
GRID, CELL = 8, 8
SWATCH = {name: i for i, name in enumerate(COLOURS)}
assert len(SWATCH) <= GRID**2


def game(x, y, z):
    return Vector((x, -z, y))


def place(x, y, z, yaw=0):
    return Matrix.Translation(game(x, y, z)) @ Matrix.Rotation(yaw, 4, 'Z')


def square_height(x, z):
    r = math.hypot(x-SQUARE['x'], z-SQUARE['z'])
    return next((step['y'] for step in reversed(PAVING['steps']) if r < step['r']), PAVING['y'])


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
            added.smooth = face.smooth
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


def lathe(kit, matrix, rings, colour, segments=10, caps=True, inside=False, smooth=False, wear=0):
    bm = bmesh.new()
    def point(r, y, row, i):
        t = i*math.tau/segments
        chip = wear * max(0,math.sin(i*2.18+1)*math.cos(row*.62+i*.69)-.21)
        return bm.verts.new(((r-chip)*math.cos(t),(r-chip)*math.sin(t),y))

    points = [[point(r,y,row,i) for i in range(segments)] for row,(r,y) in enumerate(rings)]
    for lo, hi in zip(points, points[1:]):
        for i in range(segments):
            j = (i + 1) % segments
            face = [lo[i], lo[j], hi[j], hi[i]]
            bm.faces.new(face[::-1] if inside else face).smooth = smooth
    if caps:
        bm.faces.new(points[0][::-1])
        bm.faces.new(points[-1])
    kit.take(bm, colour, matrix=matrix)


def loft(kit, m, rings, colour, sides=10, *, smooth=True, twist=0, ripple=0):
    """Closed stack of oval sections: (across, height, forward, half width, half depth)."""
    bm = bmesh.new()
    rows = []
    for j, (x,y,z,w,d) in enumerate(rings):
        row = []
        for i in range(sides):
            t = i*math.tau/sides+j*twist
            r = 1+ripple*math.sin(i*2.4+j*.58)
            row.append(bm.verts.new(game(x+w*r*math.cos(t),y,z+d*r*math.sin(t))))
        rows.append(row)
    for lo, hi in zip(rows, rows[1:]):
        for i in range(sides):
            j = (i+1)%sides
            bm.faces.new([lo[i], lo[j], hi[j], hi[i]]).smooth = smooth
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.faces.index_update()
    kit.take(bm, colour, matrix=m)


def oval(kit, m, colour, center, size, subdivisions=2, *, roughness=0, smooth=True, shade=None):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1)
    cx,cy,cz = center
    sx,sy,sz = size
    for vert in bm.verts:
        x,z,y = vert.co
        r = 1+roughness*math.sin(12*x+6*y-7*z)
        vert.co = game(cx+x*sx*r,cy+y*sy*r,cz-z*sz*r)
    for face in bm.faces:
        face.smooth = smooth
    bm.faces.index_update()
    kit.take(bm, colour, matrix=m, shade=shade)


def spar(kit, m, colour, a, b, ra, rb, sides=8, *, caps=True, smooth=False):
    start, end = game(*a), game(*b)
    delta = end-start
    axis = delta.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    frame = Matrix.Translation(start) @ axis
    lathe(kit, m @ frame if m is not None else frame, [(ra,0),(rb,delta.length)], colour, sides, caps=caps,smooth=smooth)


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


def foundation(kit, m, shell, rng):
    for slab in [shell['plinth'], *shell['stairs']]:
        if slab is None:
            continue
        a0, a1, f0, f1, top = (slab[k] for k in ('a0', 'a1', 'f0', 'f1', 'top'))
        kit.box(m, 'plinth', (a0, a1, f0, f1, GROUND-.22, top-.027))
        # Big capstones with mortar below their joints. Keep the tread tops within the walked rectangles.
        if slab is not shell['plinth']:
            for i in range(2):
                left = a0 + (a1-a0)*i/2
                right = a0 + (a1-a0)*(i+1)/2
                paving_block(kit, m, rng.choice(STONE), left+.01, right-.01, (f0, f1), True, top)
            continue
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
        front = shell['door']['f'] if shell.get('door') else f1-1.3
        for i in range(5):
            l = a0+.34+(a1-a0-.68)*i/5
            r = a0+.34+(a1-a0-.68)*(i+1)/5
            paving_block(kit,m,rng.choice(STONE),l+.013,r-.013,(front-.04,f1-.351),True,top)
        # On the high terraces, dress the vertical face one course at a time.
        rows = int((top-GROUND)/.48)
        for row in range(rows):
            y = top-.44*(row+1)
            for side in (-1, 1):
                for along_a in (True, False):
                    lo, hi = (a0, a1) if along_a else (f0+.09, f1-.09)
                    n = round((hi-lo)/1.65)
                    span = (hi-lo)/n
                    offset = .5 if row%2 else 0
                    cuts = [lo, *(lo+span*(i-offset) for i in range(1,n)), hi]
                    edge = (f0,f1) if along_a else (a0,a1)
                    face = (edge[0] if side < 0 else edge[1])+.012*side
                    for l, r in zip(cuts, cuts[1:]):
                        stone = bmesh.new()
                        outline = [(l+.025,y+.007),(r-.019,y),(r-.026,y+.398),(l+.018,y+.39)]
                        points = [(a,h,face) if along_a else (face,h,a) for a,h in outline]
                        if (side < 0) == along_a:
                            points.reverse()
                        stone.faces.new([stone.verts.new(game(*p)) for p in points])
                        kit.take(stone,rng.choice(STONE),matrix=m)


STONE = ('sandstone', 'sandstone2', 'sandstone3')
SHUTTERS = (('oak', 'oak2', 'oak3'), ('sage', 'sage2', 'sage3'), ('blue', 'blue2', 'blue3'))


def plaster(kit, m, bm, coat, base, top, lean, gable=None):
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
        retreat = min(.085, max(0, v.co.z-base)*lean)
        a, f = v.co.x, -v.co.y
        f -= math.copysign(retreat, f)
        v.co = game(a,v.co.z,f)
    kit.take(bm, coat, matrix=m, shade=shaded.__getitem__)


def facade(kit, m, w, d, base, top, ridge, lean, lintel=None, *, room=True):
    # Explicit face divisions leave an open doorway and keep its surrounding plaster continuous.
    floor, eave = base-.17, top
    peak = (0,ridge-.045) if ridge is not None else None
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

        if side == 1 and lintel:
            l,r = (lintel['a']+s*lintel['ha'] for s in (-1,1))
            head = lintel['low']
            faces = [
                [(-w,floor),(l,floor),(l,head),(-w,head)],
                [(r,floor),(w,floor),(w,head),(r,head)],
                [(-w,head),(l,head),(r,head),(w,head),(w,eave),(-w,eave)],
            ]
            outline = [(-w,floor),(l,floor),(l,head),(r,head),(r,floor),(w,floor),
                       (w,head),(w,eave),(-w,eave),(-w,head)]
        else:
            faces = [[(-w,floor),(w,floor),(w,eave),(-w,eave)]]
            outline = [(-w,floor),(w,floor),(w,eave),(-w,eave)]
        if peak:
            outline.insert(outline.index((w,eave))+1, peak)
            faces.append([(-w,eave),(w,eave),peak])
        for face in faces:
            bm.faces.new(ring(face,1))
            if room:
                bm.faces.new(ring(face,0)[::-1])
        if room:
            for i,p in enumerate(outline):
                q = outline[(i+1)%len(outline)]
                bm.faces.new([*ring([p,q],0),*ring([q,p],1)])
            bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        elif side == -1:
            for face in bm.faces:
                face.normal_flip()

        def coat(face):
            return 'roomwash' if face.normal.y*side > .8 else 'wash'
        plaster(kit, m, bm, coat, base, eave, lean, gable=(w, peak[1]) if peak else None)


def walls(kit, m, house, shell, base, lean, rng):
    top, ridge = shell['top'], shell['ridge']
    w, d = house['w']/2, house['d']/2
    lintel = next((wall for wall in shell['walls'] if wall['name'].endswith('-lintel')), None)
    room = bool(shell['door'])
    facade(kit,m,w,d,base,top,ridge if house['gable'] else None,lean,lintel,room=room)
    facade(kit,m @ place(0,0,0,math.pi/2),d,w,base,top,ridge if not house['gable'] else None,lean,room=room)
    for side in (-1, 1):
        # Worn corner dressing: alternating long and short courses, firmly bedded in the plaster.
        for a in (-1, 1):
            for i in range(min(4, round((top-base)/.51))):
                width, depth = (.60, .41) if i % 2 == 0 else (.43, .60)
                y = base+.026+i*.51
                retreat = min(.085,(y-base)*lean)
                x,z = w+.055-retreat,d+.055-retreat
                x0,z0 = x-width,z-depth
                outline = [(x0,z0),(x0,z-.049),(x0+.034,z),
                           (x-.086,z),(x,z-.073),(x,z0)]
                points = [(a*p,y,side*q) for p,q in outline]
                stone = prism(points, [(p,y+.461,q) for p,_,q in points], close_bottom=False)
                bmesh.ops.recalc_face_normals(stone, faces=list(stone.faces))
                kit.take(stone,rng.choice(STONE),matrix=m)
    # Oak floor inside the shell, at the plinth's walked height. Subtle board joints.
    if shell['door']:
        for i in range(6):
            width = (w*2-.34)/6
            stock(kit, m, rng.choice(('room', 'oak', 'room')), -w+.17+(i+.5)*width, base-.052,
                  0, width-.015, .069, d*2-.28, .012)
    # Rough timber under the eaves and the rafters through it.
    eaves = m if house['gable'] else m @ place(0,0,0,math.pi/2)
    cross, along = (w,d) if house['gable'] else (d,w)
    pitch = shell['boards'][0]['pose']['pitch']
    tail_reach = .20 if house['kind'] == 'shed' else .26
    tail_width = .64 if house['kind'] == 'shed' else .72
    for side in (-1, 1):
        stock(kit, eaves, 'beam', side*(cross-.025), top-.30, 0, .23, .19, 2*along+.25, .038)
        n = round(2*along)
        for i in range(n):
            f = (2*i/(n-1)-1)*(along-.25)
            tail = eaves @ place(side*(cross+tail_reach),top-math.tan(pitch)*tail_reach-.22,f)
            tail = tail @ Matrix.Rotation(side*pitch,4,'Y')
            stock(kit, tail, 'oak', 0, -.16, 0, tail_width, .18, .18, .018)


def doorway(kit, m, door, closed=False, scale=1):
    a, base, f, half = door['a'], door['base'], door['f'], RULES['DOOR_W']/2
    m = m @ place(a,base,f) @ Matrix.Diagonal((scale,scale,scale,1))
    a, base, f = 0, 0, 0
    # All the trim lies outside the rectangular entrance. The arc sits above its clear head.
    for s in (-1, 1):
        stock(kit, m, 'beam', a+s*(half+.048), base+.015, f+.005, .086, 2.2, .23, .015)
        for i in range(4):
            width = (.266, .306, .258, .283)[i]
            stock(kit, m, STONE[i % 3], a+s*(half+.097+width/2), base+.015+i*.55, f+.055,
                  width, .532, .31, .044 if not closed and i%2 == 0 else .019)
    ri, ro, spring = half+.093, half+.392, base+2.18
    for i in range(7):
        p, q = math.pi*i/7+.012, math.pi*(i+1)/7-.012
        step = .065 if i == 3 else 0
        points = [(a+math.cos(t)*r, spring+math.sin(t)*(r-ri+.48))
                  for t, r in [(p, ri), (p, ro+step), (q, ro+step), (q, ri)]]
        profile(kit, m, STONE[i % 3], points, f-.071, f+.214+step/4, .035)
    stock(kit, m, 'limestone', a, base-.065, f+.006, 1.57, .088, .35, .026)
    if closed:
        for i in range(5):
            x = (i-2)*.32
            head = 2.18+.48*math.sqrt(1-(x/.88)**2)
            stock(kit,m,('oak','oak2','oak')[i%3],x,.015,.074,.31,head,.116,.015)
        for y in (.38,1.70):
            stock(kit,m,'beam',0,y,.15,1.49,.13,.072,.015)
        stock(kit,m,'brass-dark',.54,1.04,.19,.098,.106,.081,.018)


def window(kit, glass, m, a, y, f, shutters, yaw=0, scale=1):
    m = m @ place(a, y, f, yaw) @ Matrix.Diagonal((scale, scale, scale, 1))
    inset_face(glass, [(-.40,0,.157),(.40,0,.157),(.40,.515,.157),(-.40,.515,.157)], 'glass2', m)
    inset_face(glass, [(-.40,.515,.157),(.40,.515,.157),(.40,1.,.157),(-.40,1.,.157)], 'glass', m)
    for s in (-1, 1):
        stock(kit, m, 'oak', s*.446, -.042, .151, .136, 1.09, .176, .018)
    for y0 in (-.064, .978):
        stock(kit, m, 'oak2', 0, y0, .154, .978, .128, .184, .018)
    stock(kit, m, 'oak2', 0, .026, .175, .064, .975, .084, .013)
    stock(kit, m, 'oak3', 0, .479, .18, .782, .075, .078, .013)
    stock(kit, m, 'limestone', 0, -.198, .105, 1.20, .149, .35, .022)
    stock(kit, m, 'sandstone2', 0, 1.09, .07, 1.10, .171, .24, .021)
    for s in (-1, 1):
        leaf = m @ place(s*.56, -.019, .15, s*.23)
        for i in range(3):
            stock(kit, leaf, shutters[i], s*(.072+i*.139), i*.011,
                  0, .132, 1.065-i*.018, .116, .019)
        for y0 in (.171, .771):
            stock(kit, leaf, shutters[0], s*.21, y0, .067, .471, .125, .095, .023)


FRONT_WINDOWS = {
    'cottage': [(1.15,1.19,1)],
    'shed': [(1.25,1.04,.64)],
    'long': [(-2.73,1.17,.87),(2.73,1.29,.79)],
    'tall': [(1.7,1.19,.83),(-1.22,3.79,.97),(1.23,3.87,.90)],
}


def front_windows(house):
    for a, y, size in FRONT_WINDOWS[house['kind']]:
        if house['kind'] == 'cottage' and not house['gable']:
            yield a, 1.12, .85
        else:
            yield a, y, size


def roof_tile(side, a0, a1, tilt, f0, f1, lift, y_at, eave):
    bm = bmesh.new()
    ends = []
    for toe, f in ((a1,f0+.014),(a1+tilt,f1-.014)):
        nose = .19 if eave else .142
        section = [(a0,-.012), (toe-.057,lift), (toe,lift-.051), (toe-.023,lift-nose)]
        ends.append([bm.verts.new(game(side*a,y_at(side*a,f,offset),f)) for a,offset in section])
    lo,hi = ends

    def face(verts):
        bm.faces.new(verts if side == 1 else verts[::-1])

    for i in range(len(lo)-1):
        face([lo[i],hi[i],hi[i+1],lo[i+1]])
    # The next course and the decking cover the tail. Only the rounded nose has exposed ends.
    face(lo[1:])
    face(hi[:0:-1])
    if eave:
        face([lo[-1],hi[-1],hi[0],lo[0]])
    return bm


def roofing(kit, m, house, shell, rng):
    # Take the roof run and rise from the walked boards.
    if not house['gable']:
        m = m @ place(0,0,0,math.pi/2)
    board = shell['boards'][0]
    run, reach = 2*board['hl'], board['hw']
    slope = math.tan(board['pose']['pitch'])
    ridge = board['pose']['y'] + board['hl']*slope
    belly = rng.uniform(.024,.049)
    palette = ('clay', 'clay', 'clay', 'clay2', 'clay2', 'clay2', 'clay4', 'clay3')

    def y_at(a, f, lift):
        sag = belly * (1 - min(1, (f/reach)**2)) * max(0, 1-abs(a)/run)
        return ridge-slope*abs(a)-sag+lift

    for side in (-1, 1):
        # The continuous board under the tiles carries the height across joints and around the uneven eave.
        corners = [(0,-reach), (side*run,-reach), (side*run,reach), (0,reach)]
        kit.take(prism([(a,y_at(a,f,-.195),f) for a,f in corners],
                       [(a,y_at(a,f,-.050),f) for a,f in corners]), 'underroof', matrix=m)
        # Five courses of chunky tiles: each course stands proud of the one above by a thick nose.
        rows = 4 if house['kind'] == 'shed' else 5
        count = max(4, round(2*reach/1.71))
        for row in range(rows):
            cuts = [-reach, *(-reach+2*reach*i/count+(.17 if row%2 else -.13)+rng.uniform(-.12,.12)
                              for i in range(1,count)), reach]
            for i, (f0, f1) in enumerate(zip(cuts, cuts[1:])):
                a0 = max(0, run*row/rows-.1)
                ragged = row == rows - 1
                a1 = run*(row+1)/rows + rng.uniform(.002,.051)*(1 if ragged else 1.3)
                tilt = rng.uniform(-.012, .012)
                lift = rng.uniform(.069,.092)
                tile = roof_tile(side, a0, a1, tilt, f0, f1, lift, y_at, ragged)
                kit.take(tile, rng.choice(palette), matrix=m)
        # Thick rake boards in the gable overhang, with their ends visible below the lowest tile row.
        for f in (-reach+.098, reach-.098):
            tip = side*(run+.025)
            corners = [(0,f-.126),(tip-side*.055,f-.126),(tip,f-.072),
                       (tip,f+.072),(tip-side*.055,f+.126),(0,f+.126)]
            kit.take(prism([(a, y_at(a,f,-.37), f) for a,f in corners],
                           [(a, y_at(a,f,-.097), f) for a,f in corners]), 'beam', matrix=m)
    # Each cap turns over the two slabs. The ridge's centre is visibly lower than both ends.
    caps = round(2*reach/1.28)
    for i in range(caps):
        start, end = -reach+2*reach*i/caps, -reach+2*reach*(i+1)/caps
        crown = .091+.10*slope
        section = [(-.28,-.103),(-.25,.067),(-.10,crown),(.10,crown),(.25,.067),(.28,-.103)]
        rings = [[(a,y_at(a,f,lift),f) for a,lift in section] for f in (start+.003,end-.003)]
        kit.take(prism(*rings), 'ridge' if i % 3 else 'clay4', matrix=m)


def chimney(kit, m, house, shell, rng):
    # The stack starts below the near slope. The tiles meet its tapered breast on all four sides.
    w, d = house['w']/2, house['d']/2
    a = w*rng.uniform(.49,.56) * (1 if house['gable'] else rng.choice((-1,1)))
    f = d*rng.uniform(.39,.50)
    ridge = shell['ridge']
    slope = math.tan(shell['boards'][0]['pose']['pitch'])
    roof = ridge-slope*abs(a if house['gable'] else f)
    size = 1.08 if house['kind'] == 'shed' else 1.5
    flank = m @ place(a,roof-1.08*size,f) @ Matrix.Diagonal((size,size,size,1))
    shift = (rng.uniform(-.065,.065),rng.uniform(-.062,.062))
    stack = upright((-.45,.45,-.45,.45,0,2.47),.083,shift,taper=.83)
    kit.take(stack, 'chimney', matrix=flank)
    cap = flank @ place(shift[0], 2.40, shift[1])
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
    stock(kit, flank, 'iron', .025, 1.47, .434, .17, .60, .105, .020)
    stock(kit, flank, 'iron', .025, 1.91, .661, .108, .111, .51, .022)
    for y in (1.55, 1.967):
        stock(kit, flank, 'brass-dark', .025, y, .493, .068, .063, .035, .012)
    stock(kit, flank, 'brass-dark', .025, 1.773, .902, .095, .148, .084, .022)
    bell = flank @ place(.025, 1.301, .902)
    lathe(kit, bell, [(.256,.024), (.211,.088), (.143,.213), (.074,.435)], 'brass', 8)
    lathe(kit, bell, [(.246,0), (.265,.024), (.251,.059)], 'brass-edge', 8, caps=False)
    lathe(kit, bell, [(.246,0), (.12,.128)], 'brass-dark', 8, caps=False, inside=True)
    lathe(kit, bell, [(.031,-.115), (.06,-.084), (.06,-.042), (.029,.07)], 'brass-dark', 6)


def corner_grass(kit, m, house, shell):
    grass = random.Random(81)
    for side in (-1, 1):
        bm = bmesh.new()
        for _ in range(9):
            plinth = shell['plinth']
            a = side*((plinth['a1'] if plinth else house['w']/2) + .20) + grass.uniform(-.06,.06)
            f = house['d']/2 + .19 + grass.uniform(-.12,.13)
            angle = grass.uniform(0,math.tau)
            dx, df = math.cos(angle), math.sin(angle)
            height, lean = grass.uniform(.09,.26), grass.uniform(.045,.125)
            y = GROUND-.012
            blade = [bm.verts.new(game(x,y,z)) for x,z in ((a-df*.018,f+dx*.018), (a+df*.018,f-dx*.018))]
            blade.append(bm.verts.new(game(a+dx*lean,y+height,f+df*lean)))
            blade.append(bm.verts.new(game(a+dx*.041,y+height*.37,f+df*.041)))
            for i,j,k in ((0,1,3),(1,2,3),(2,0,3),(0,2,1)):
                bm.faces.new([blade[i],blade[j],blade[k]])
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.faces.index_update()
        kit.take(bm, lambda face: ('grass','grass2','grass3')[face.index%3], matrix=m)


def build_house(kit, glass, house, shell, index):
    rng = random.Random(97+index*41)
    m = place(house['x'], 0, house['z'], house['yaw'])
    w, d = house['w']/2, house['d']/2
    base = GROUND+house['plinth']
    kind = house['kind']
    lean, shutters = rng.uniform(.017,.031), rng.choice(SHUTTERS)
    foundation(kit, m, shell, rng)
    walls(kit, m, house, shell, base, lean, rng)
    door = shell['door'] or {'a': -1.2 if kind == 'cottage' else -.57 if kind == 'shed' else 0,
                             'base': base, 'f': d}
    door_scale = {'shed': .65, 'cottage': 1 if house['gable'] else .78}.get(kind, 1)
    doorway(kit, m, door, closed=not shell['door'], scale=door_scale)
    for a, y, size in front_windows(house):
        window(kit, glass, m, a, base+y, d-min(.085,y*lean), shutters, scale=size)
    if kind == 'cottage':
        window(kit, glass, m, w-.045, base+1.24, .83, shutters, math.pi/2, scale=.83)
    if house['gable']:
        gable = d-.085
        stock(kit, m, 'beam', .038, shell['top']+.48, gable+.03, .41, .54, .14, .033)
        for dx in (-.107,.061):
            stock(kit, m, 'oak2', dx, shell['top']+.51, gable+.11, .071, .47, .055, .015)
    posts = [wall for wall in shell['walls'] if wall['name'].endswith('-post')]
    for post in posts:
        a, f, ha, hf, high = (post[k] for k in ('a','f','ha','hf','high'))
        stock(kit,m,'beam',a,base-.03,f,2*ha,high-base+.03,2*hf,.04)
        stock(kit,m,'oak',a,high-.15,(d+f)/2,.23,.19,f-d+.26,.019)
    if posts:
        stock(kit,m,'beam',0,posts[0]['high']-.13,posts[0]['f'],4.05,.23,.24,.036)
    roofing(kit, m, house, shell, rng)
    chimney(kit, m, house, shell, rng)
    if not shell['plinth']:
        corner_grass(kit, m, house, shell)




def build_tower(kit):
    shell = RULES['TOWER_SHELL']
    frame = shell['frame']
    m = place(frame['x'],0,frame['z'],frame['yaw'])
    rng = random.Random(187)
    foundation(kit,m,shell,rng)
    shaft, *posts = shell['walls']
    stone_base = shell['plinth']['top']
    floor, roof = (board['pose']['y'] for board in shell['boards'])
    half = shaft['ha']
    kit.take(upright((-half,half,-half,half,stone_base-.06,floor-.24),.072), 'chimney', matrix=m)
    for i in range(8):
        spacing = (floor-stone_base-.36)/8
        y = stone_base+.07+i*spacing
        length = .76 if i%2 else .55
        for a in (-1,1):
            for f in (-1,1):
                w, d = (length,.44) if (i+a*f)%2 else (.44,length)
                stock(kit,m,rng.choice(STONE),a*(half-w/2+.035),y,f*(half-d/2+.035),w,spacing-.035,d,.020)
    doorway(kit,m,{'a':0,'base':stone_base,'f':half},closed=True,scale=.91)
    for y in (stone_base+3.20,stone_base+4.65):
        stock(kit,m,'iron',0,y,half+.009,.18,.58,.031,.026)
        stock(kit,m,'sandstone2',0,y-.08,half+.037,.38,.082,.16,.026)
    for board in shell['boards']:
        a, f, y = board['hw'], board['hl'], board['pose']['y']
        stock(kit,m,'plinth',0,y-.43,0,2*a,.36,2*f,.045)
        stock(kit,m,'sandstone2',0,y-.22,0,2*a+.09,.22,2*f+.09,.038)
    for post in posts:
        a, f, hw = post['a'],post['f'],post['ha']
        stock(kit,m,'chimney',a,floor-.03,f,2*hw,roof-floor+.03,2*hw,.037)
        for y in (floor+.025,floor+1.06,roof-.85):
            stock(kit,m,'sandstone',a,y,f,2*hw+.11,.23,2*hw+.11,.039)
    # Shallow stone arches above the four open sides and a low rim on the roof.
    for yaw in (0,math.pi/2,math.pi,-math.pi/2):
        side = m @ place(0,0,0,yaw)
        for i in range(5):
            p, q = math.pi*i/5+.012, math.pi*(i+1)/5-.012
            points = [(math.cos(t)*r,roof-1.20+math.sin(t)*(.53+(r-1.32)))
                      for t,r in ((p,1.32),(p,1.69),(q,1.69),(q,1.32))]
            profile(kit,side,STONE[i%3],points,half-.47,half+.013,.024)
        stock(kit,side,'sandstone',0,roof,half-.095,2*half,.28,.19,.028)
        stock(kit,side,'sandstone2',half-.075,roof,half-.075,.39,.47,.39,.042)
    stock(kit,m,'beam',0,roof-1.48,0,2*half-.13,.34,.36,.045)
    stock(kit,m,'iron',0,roof-1.76,0,.24,.44,.22,.036)
    bell = m @ place(0,roof-3.14,0)
    lathe(kit,bell,[(.94,.06),(.83,.24),(.63,.48),(.54,.83),(.45,1.16),(.28,1.46)],'brass',20)
    lathe(kit,bell,[(.9,0),(.97,.065),(.94,.14)],'brass-edge',20,caps=False)
    lathe(kit,bell,[(.90,0),(.63,.22),(.37,.61)],'brass-dark',20,caps=False,inside=True)
    lathe(kit,bell,[(.075,-.39),(.17,-.30),(.19,-.19),(.09,-.065),(.075,.51)],'brass-dark',10)


def polar(r, angle, y):
    return (r*math.cos(angle), y, r*math.sin(angle))


def prop_frame(prop, y=None):
    x, z = prop['x'], prop['z']
    return place(x, square_height(x,z) if y is None else y, z, prop.get('yaw', 0))


def ring_course(kit, m, rng, outer, inner, low, high, count, phase, *, flat_front=None, colours=STONE):
    def point(r, t, y):
        x, _, z = polar(r,t,y)
        return game(x,y,z if flat_front is None else min(z,flat_front))

    for i in range(count):
        a = phase + i*math.tau/count
        b = a + math.tau/count
        turn = (a+b)/2 + rng.uniform(-.016,.016)
        gap = .034/outer
        corners = [(inner,a+gap),(inner,b-gap),(outer,b-gap),(outer,turn),(outer,a+gap)]
        top = high + rng.uniform(-.022,0)
        cut = min(.073,(outer-inner)*.19)
        centre = (a+b)/2
        bm = bmesh.new()
        rows = [[bm.verts.new(point(r,t,y)) for r,t in corners] for y in (low,top-cut)]
        rows.append([bm.verts.new(point(r+(cut if r==inner else -cut),
                                      t+(0 if j==3 else math.copysign(cut/r,centre-t)),top))
                     for j,(r,t) in enumerate(corners)])
        bm.faces.new(rows[-1])
        for lo,hi in zip(rows,rows[1:]):
            for j in range(len(corners)):
                k = (j+1)%len(corners)
                bm.faces.new([lo[j],lo[k],hi[k],hi[j]])
        # The course beds into the stone or floor below, so its underside is open.
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        kit.take(bm, rng.choice(colours), matrix=m)


def firepit(kit, rng):
    fire = RULES['FIRE_PLACE']
    base = square_height(fire['x'],fire['z'])
    m, r = prop_frame(fire, base), fire['r']
    ring_course(kit,m,rng,r,r-.63,-.065,fire['high']-base,15,.04)
    lathe(kit,m,[(r-.52,-.055),(r-.54,.024)],'cinder',24)
    for yaw, x, z, rise, length in [(.68,-.2,.03,.17,2.24),(-.74,.16,.05,.29,2.12),(1.5,.04,.2,.43,1.42)]:
        log = m @ place(x,rise,z,yaw)
        a, b = (-length/2,0,0),(length/2,.075,0)
        spar(kit,log,'cinder',a,b,.19,.16)
        spar(kit,log,'walnut',a,(-length/2+.03,.001,0),.133,.132)
        spar(kit,log,'iron',b,(length/2+.025,.077,0),.16,.132)
        spar(kit,log,'cinder',(.13,.03,.02),(.38,.2,.19),.10,.06,6)
    for _ in range(10):
        x, z = rng.uniform(-1.35,1.35),rng.uniform(-1.08,1.08)
        oval(kit,m,rng.choice(('iron','cinder','underroof')),(x,.044,z),
             (rng.uniform(.05,.13),rng.uniform(.04,.095),rng.uniform(.08,.14)),1,smooth=False)


def build_well(kit, rng):
    well = RULES['WELL']
    yaw = math.atan2(SQUARE['x']-well['x'],SQUARE['z']-well['z'])
    m = prop_frame(well) @ place(0,0,0,yaw)
    cap = GROUND+.9-square_height(well['x'],well['z'])
    for i in range(2):
        ring_course(kit,m,rng,well['r']-.035*(1-i),.84,-.07+i*.37,cap-.37*(1-i),10,i*.30,
                    flat_front=1.015+.025*i,colours=('paving','setts','paving2'))
    lathe(kit,m,[(.858,-.055),(.858,cap-.07)],'joint',20,caps=False,inside=True)
    lathe(kit,m,[(.86,-.054),(.0,-.012)],'iron',16,caps=False)
    # The shallow seat is tucked against the flattened face and inside the well's collision circle.
    for x in (-.39,.36):
        stock(kit,m,'beam',x,-.035,1.043,.16,.400,.173,.026)
    stock(kit,m,'oak',0,.342,1.015,1.02,.101,.144,.036)
    stock(kit,m,'oak2',0,.349,1.112,1.02,.090,.044,.025)
    for turn, y, width in [(.08,.12,.19),(1.,.09,.14),(2.56,.33,.14),(2.99,.13,.21),
                            (3.86,.10,.16),(4.57,.30,.16),(5.51,.12,.20),(5.95,.34,.13)]:
        x, _, z = polar(1.171,turn,y)
        patch = m @ place(x,y,min(1.018,z),-turn-math.pi/2)
        oval(kit,patch,'leaf-shadow',(0,0,0),(width,.095,.058),1,roughness=.19)
        if y > .2:
            oval(kit,patch,'grass2',(-.04,.053,.011),(width*.58,.06,.046),1,roughness=.18)
    for side in (-1,1):
        x = side*.91
        stock(kit,m,'walnut',x,cap-.12,0,.21,2.87-(cap-.12),.24,.036)
        stock(kit,m,'beam',x,cap+.05,0,.254,.105,.30,.028)
        spar(kit,m,'oak2',(x,2.33,-.69),(x,2.83,0),.085,.085,6)
        spar(kit,m,'oak2',(x,2.33,.69),(x,2.83,0),.085,.085,6)
    stock(kit,m,'beam',0,2.67,0,2.42,.19,.19,.032)
    # A small gabled canopy, with tiles lapping down from the ridge.
    roof = m @ place(0,0,0,math.pi/2)
    def pitch(a,f,offset):
        sag = .106 * max(0,1-(f/1.31)**2) * (1-.44*abs(a))
        return 2.98-.59*abs(a)-sag+offset

    for side in (-1,1):
        outline = [(0,-1.31),(side*.91,-1.31),(side*.91,1.31),(0,1.31)]
        kit.take(prism([(a,pitch(a,f,-.153),f) for a,f in outline],
                       [(a,pitch(a,f,-.105),f) for a,f in outline]),'underroof',matrix=roof)
        for row in range(2):
            start, end = (0,.47) if not row else (.39,.91)
            for j in range(7):
                left = (j-3)*.369+.035*row
                colour = rng.choice(('clay','clay2','clay3','clay4'))
                tile = roof_tile(side,start,end,rng.uniform(-.018,.018),left-.19,left+.19,.045,pitch,row==1)
                kit.take(tile,colour,matrix=roof)
    for j in range(5):
        ends = [(j-2.5)*.532+.006,(j-1.5)*.532-.006]
        section = [(-.19,-.095),(-.115,.056),(-.04,.102),(.04,.102),(.115,.056),(.19,-.095)]
        kit.take(prism(*[[(a,pitch(0,f,lift),f) for a,lift in section] for f in ends]),
                 'ridge' if j%2 else 'clay4',matrix=roof)
    spar(kit,m,'oak2',(-1.14,1.96,0),(1.14,1.96,0),.142,.135,10)
    for x in (-1.03,-.77,.77,1.03):
        spar(kit,m,'beam',(x-.039,1.96,0),(x+.039,1.96,0),.174,.174,10)
    for i in range(5):
        x = (i-2)*.049
        spar(kit,m,'rope',(x-.018,1.96,0),(x+.018,1.96,0),.165,.169,10)
    spar(kit,m,'iron',(1.135,1.96,0),(1.135,1.72,.16),.035,.033,6)
    spar(kit,m,'endgrain',(1.12,1.72,.16),(1.27,1.72,.16),.065,.058,8)
    bucket_x, bucket_z = -.52,.874
    spar(kit,m,'rope',(.085,1.99,.145),(-.31,1.48,.68),.024,.024,6)
    spar(kit,m,'rope',(-.31,1.48,.68),(bucket_x,cap+.448,bucket_z),.024,.022,6)
    bucket = m @ place(bucket_x,cap-.014,bucket_z)
    lathe(kit,bucket,[(.157,0),(.218,.32),(.191,.32),(.128,.045),(.0,.045)],'oak2',10,caps=False)
    for y, r in ((.05,.168),(.245,.208)):
        lathe(kit,bucket,[(r,y),(r+.008,y+.042)],'iron',10,caps=False)
    for side in (-1,1):
        spar(kit,bucket,'iron',(side*.205,.26,0),(side*.13,.42,0),.017,.017,6)
        spar(kit,bucket,'iron',(side*.13,.42,0),(0,.46,0),.017,.017,6)


def loaf(kit, m, x, y, z, scale=1):
    rows = [(x,y+h*scale,z,a*scale,f*scale)
            for h,a,f in [(0,.14,.09),(.052,.221,.132),(.134,.188,.116),(.189,.098,.064)]]
    loft(kit,m,rows,'straw',sides=7)
    for i in (-1,1):
        a = x+i*.062*scale
        inset_face(kit,[(a-.015*scale,y+.184*scale,z-.049*scale),
                        (a+.015*scale,y+.193*scale,z+.027*scale),
                        (a+.032*scale,y+.183*scale,z+.058*scale)],'endgrain',m)


def double_face(kit, m, points, colour, shade=None):
    # The atlas is shared with masonry, so give cloth and glass their backs in the mesh.
    for outline in (points, points[::-1]):
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(game(*p)) for p in outline])
        kit.take(bm,colour,matrix=m,shade=shade)


def build_stall(kit, rng):
    stall = RULES['STALL']
    m = prop_frame(stall)
    w, d = stall['w']/2, stall['d']/2
    counter = GROUND+stall['h']-square_height(stall['x'],stall['z'])
    for side in (-1,1):
        x = side*(w-.11)
        for f in (-d+.105,d-.105):
            top = 2.59 if f<0 else 2.26
            if f > 0:
                rings = [(-.08,.103),(.32,.103),(.39,.073),(.52,.098),
                         (top-.41,.086),(top-.30,.109),(top,.116)]
                loft(kit,m,[(x,y,f,r,r*.83) for y,r in rings],'walnut',sides=8,smooth=False,twist=.014)
            else:
                stock(kit,m,'walnut',x,-.08,f,.18,top+.08,.165,.03)
            stock(kit,m,'beam',x,-.02,f,.23,.17,.24,.035)
            stock(kit,m,'oak',x,top-.33,f,.246,.059,.212,.026)
        spar(kit,m,'beam',(x,2.27,-.49),(x,1.92,.48),.055,.064,6)
        spar(kit,m,'beam',(x,1.98,-.47),(x-side*.36,2.46,-.47),.063,.07,6)
    for f,y in ((-.53,2.52),(.55,2.15)):
        stock(kit,m,'oak',0,y,f,2*w,.13,.15,.041)
    for i in range(4):
        width = (2*d-.043)/4
        stock(kit,m,('oak','oak2','walnut','oak')[i],0,counter-.10,(i-1.5)*width,2*w,.10,width-.009,.03)
    for f in (-d+.07,d-.07):
        stock(kit,m,'beam',0,counter-.27,f,2*w-.12,.18,.10,.033)
    stock(kit,m,'oak2',0,.22,-.31,2*w-.22,.09,.42,.035)
    sections = [(-d-.10,2.66),(-.34,2.58),(.19,2.37),(d+.10,2.27)]
    for i in range(7):
        l,r = -w+2*w*i/7, -w+2*w*(i+1)/7
        colour = 'oat-wool' if i%2 == 0 else 'indigo'
        for (a,y),(b,h) in zip(sections,sections[1:]):
            double_face(kit,m,[(l,y,a),(r,y,a),(r,h,b),(l,h,b)],colour)
        # Rounded ends, with the cloth rolling a little outward along the hem.
        hem = [(l+(r-l)*t,2.15-drop,d+.112+drop*.56)
               for t,drop in [(1,0),(.91,.091),(.72,.146),(.48,.169),(.24,.145),(.07,.086),(0,0)]]
        double_face(kit,m,[(l,2.27,d+.10),(r,2.27,d+.10),*hem],colour)
    for side in (-1,1):
        edge = side*w
        # Return the stripes under both roof sides so they read from the landing.
        for i, ((a,y),(b,h)) in enumerate(zip(sections,sections[1:])):
            double_face(kit,m,[(edge,y,a),(edge,h,b),(edge,h-.24,b),
                               (edge+side*.04,(y+h)/2-.31,(a+b)/2),(edge,y-.24,a)],
                        'indigo' if i%2 == 0 else 'oat-wool')
    for x,z,r,h,c in [(-.92,-.23,.17,.32,'clay'),(-.57,-.26,.13,.23,'sage2'),
                      (.57,-.23,.16,.30,'setts'),(1.02,.08,.11,.17,'clay3')]:
        jar = m @ place(x,counter,z)
        lathe(kit,jar,[(r*.66,0),(r,.25*h),(r,.65*h),(r*.64,.86*h),(r*.68,h),
                        (r*.46,h),(r*.44,.82*h)],c,10,caps=False)
    basket = m @ place(-.53,counter,.215)
    lathe(kit,basket,[(.253,0),(.326,.15),(.350,.211),(.311,.224),(.282,.15),(.225,.041)],
          'oat-wool',12,caps=False)
    lathe(kit,basket,[(.330,.172),(.357,.188),(.356,.213),(.331,.235),(.310,.221)],
          'straw',12,caps=False)
    for i in range(12):
        t = i*math.tau/12
        spar(kit,basket,'endgrain',polar(.253,t,.015),polar(.341,t,.178),.018,.017,4,caps=False)
    for x,z,dy in [(-.15,.08,.14),(.115,.065,.13),(.006,-.127,.18)]:
        loaf(kit,basket @ place(x,dy,z,rng.uniform(-.3,.4)),0,0,0,rng.uniform(.72,.94))
    cheese = m @ place(.26,counter,.18,-.41)
    outline = [(0,0),*[(.216*math.cos(t),.216*math.sin(t)) for t in (1.,1.65,2.3,2.95,3.6,4.25,4.9,5.55)]]
    kit.take(prism([(x,.012,z) for x,z in outline],[(x,.146,z) for x,z in outline]),
             'gold-wool',matrix=cheese)
    kit.take(prism([(x,.141,z) for x,z in outline],[(x,.159,z) for x,z in outline]),
             'linen',matrix=cheese)
    for x,y,z,colour in [(.815,0,-.36,'rust'),(.815,0,-.15,'indigo'),(.83,.146,-.255,'sage3')]:
        bolt = m @ place(x,counter+.091+y,z,-.18)
        spar(kit,bolt,colour,(-.258,0,0),(.258,0,0),.089,.085,10)
        for end in (-1,1):
            spar(kit,bolt,'linen',(end*.257,0,0),(end*.266,0,0),.060,.058,10)
            spar(kit,bolt,'oat-wool',(end*.266,0,0),(end*.270,0,0),.032,.033,8,caps=False)
    sign = m @ place(.89,1.68,.53,.06)
    profile(kit,sign,'walnut',[(-.25,0),(.21,.014),(.275,.08),(.263,.33),(.205,.383),
                              (-.22,.36),(-.28,.301),(-.282,.064)],-.036,.044,.029)
    stock(kit,sign,'oak3',0,.063,.033,.443,.251,.037,.027)
    for x in (-.16,.16):
        spar(kit,sign,'rope',(x,.348,.01),(x,.495,-.02),.017,.017,5,caps=False)
        spar(kit,sign,'iron',(x,.302,.05),(x,.302,.061),.022,.022,6)
    m = m @ place(0,.31,-.28)
    for x in (-.54,-.18,.15,.47):
        loaf(kit,m,x,0,0,.65)


def old_tree(trunk, crown, tree):
    distant = 'scale' in tree
    scale = tree.get('scale', 1)
    tree_base = RULES['TREE']
    r, lo, hi = tree_base['r'], tree_base['crown']['y0'], tree_base['crown']['y1']
    m = prop_frame(tree, tree.get('y', GROUND)) @ Matrix.Diagonal((scale,scale,scale,1))
    sides = 7 if distant else 9
    bark = lambda face: 'bark-light' if face.index%sides in (1,4) else 'bark'
    loft(trunk,m,[(0,-.1,0,r*.94,r*.93),(-.018,.37,.02,r*.9,r*.86),
                  (.06,1.26,.035,.40,.35),(.06,2.24,-.10,.34,.33),
                  (-.12,lo,-.15,.31,.29),(-.39,4.12,-.17,.29,.26),
                  (-.66,5.27,.04,.24,.23),(-.85,6.12,.45,.16,.18)],
         bark,sides=sides,ripple=.1,twist=.11)
    roots = ((-1,.04,.05),(1,.06,-.09),(1,-.09,.17),(-1,-.04,-.18))
    for side, dy, dz in roots[:2] if distant else roots:
        loft(trunk,m,[(side*.29,.19,2*dz,.13,.09),(side*.24,.38,dz,.17,.18),
                      (side*.18,.85+dy,dz*.72,.14,.13),(side*.20,1.29+dy,.04,.07,.10)],
             bark,sides=7,ripple=.09,twist=.18)
    for x,z,y,sign in [(-1.66,-.61,5.86,-1),(1.91,.69,5.80,1),(.85,-1.66,6.30,1)]:
        loft(trunk,m,[(.02,3.0,-.15,.21,.19),(.35*sign,3.83,.12*z,.27,.22),(.57*x,4.90,.58*z,.19,.18),
                      (x,y,z,.13,.12),(x*1.18,y+.56,z*1.09,.065,.065)],bark,sides=5 if distant else 8,ripple=.11,twist=.13)
    # Five soft crowns, shaded from yellow olive at the top to a cool underside.
    centre = (lo+hi)/2
    for i,(x,y,z,w,h,d) in enumerate([(-1.46,-.04,.12,1.82,1.80,1.64), (1.49,-.20,.48,1.86,1.68,1.72),
                                       (.83,.57,-1.14,1.65,1.88,1.65), (-.55,1.02,-.52,1.74,1.74,1.67),
                                       (-.49,-.75,1.05,1.52,1.50,1.46)]):
        if distant and i == 4:
            continue
        def light(v):
            t = min(1,max(0,(v.co.z-centre-y+h)/(2*h)))
            return (.68+.32*t,.71+.29*t,.63+.37*t,1)

        leaves = 'leaf-shadow' if i==4 else 'leaf-sun' if i in (1,3) else 'grass2'
        oval(crown,m,leaves,(x,centre+y,z),(w,h,d),3 if not distant and i in (1,3) else 2,
             roughness=.05,shade=light)


def seats_bench_wall(kit, rng):
    for i, sit in enumerate(RULES['SEATS']):
        r, h = sit['r'], sit['h']
        m = prop_frame(sit, PAVING['steps'][-1]['y'])
        loft(kit,m,[(0,-.05,0,r*.94,r*.95),(0,.12,0,r,r),(.0,h-.043,0,r,r),
                    (.0,h,0,r*.94,r*.94)],STONE[i%3],sides=14,smooth=False,twist=.06,ripple=.016)
    bench = RULES['BENCH']
    m = prop_frame(bench,GROUND)
    for side in (-1,1):
        stock(kit,m,'beam',side*.87,-.065,0,.22,.57,.39,.035)
        stock(kit,m,'oak2',side*.87,.09,0,.31,.15,.42,.032)
    stock(kit,m,'oak',0,.22,-.02,1.78,.15,.15,.027)
    for i in range(3):
        stock(kit,m,('oak2','endgrain','oak3')[i],0,.46,(i-1)*.163,bench['w'],.14,.154,.043)
    wall = RULES['LOW_WALL']
    m = prop_frame(wall, GROUND)
    for i, cuts in enumerate([[-2,-1.24,-.43,.29,1.21,2],[-2,-1.56,-.76,.15,.95,1.56,2],
                               [-2,-1.13,-.28,.61,1.41,2]]):
        for l,r in zip(cuts,cuts[1:]):
            top = [.36,.625,wall['h']][i]
            stock(kit,m,rng.choice(STONE),(l+r)/2,[-.04,.33,.608][i],0,r-l-.023,
                  top-[-.04,.33,.608][i],wall['d']-(.044 if i==1 else 0),.046)
    cat = m @ place(.55,wall['h']-.02,.01,.10)
    oval(kit,cat,'chimney',(.04,.14,-.015),(.35,.165,.23),2)
    oval(kit,cat,'sandstone2',(-.249,.14,.025),(.15,.122,.139),2)
    oval(kit,cat,'sandstone',(-.326,.094,.111),(.095,.066,.064),1)
    for x in (-.32,-.22):
        ear = prism([(x-.060,.192,-.03),(x+.051,.195,-.03),(x,.193,.031)],
                    [(x-.026,.242,-.01),(x+.024,.24,-.01),(x-.027,.324,.001)])
        kit.take(ear,'chimney',matrix=cat)
    oval(kit,cat,'sandstone3',(-.13,.057,.166),(.19,.060,.068),2)
    for a,b in zip([(.27,.12,-.06),(.39,.108,.03),(.32,.085,.16),(.15,.078,.192)],
                   [(.39,.108,.03),(.32,.085,.16),(.15,.078,.192),(-.04,.062,.186)]):
        spar(kit,cat,'sandstone3',a,b,.054,.05,7)


def bridge_relief(kit, m, design, depth):
    def carve(outline, raised=.075):
        profile(kit,m,'sandstone2',outline,depth-.018,depth+raised,.023)
    # The reliefs stand a few centimetres proud of the recessed field.
    if design == 0:
        carve([(.222*math.cos(t*math.tau/12),.222*math.sin(t*math.tau/12)) for t in range(12)],.113)
        for i in range(8):
            a = i*math.tau/8
            carve([(r*math.cos(a+t),r*math.sin(a+t)) for r,t in [(.27,-.15),(.425,0),(.27,.15)]])
    elif design == 1:
        carve([(-.03,.442),(.176,.223),(.204,.067),(.277,.133),(.30,-.105),(.202,-.299),
               (.02,-.326),(-.191,-.29),(-.278,-.137),(-.253,.057),(-.158,-.014),(-.091,.121)],.121)
    elif design == 2:
        for off in (-.143,.139):
            ridge = [(-.43,-.020),(-.29,.108),(-.17,.122),(.012,.021),(.155,-.045),(.247,-.025),(.386,.090)]
            carve([(x,y+off+.042) for x,y in ridge]+[(x,y+off-.042) for x,y in ridge[::-1]])
    else:
        carve([(-.295,-.257),(-.272,-.029),(-.182,.162),(-.013,.279),(.323,.365),
               (.304,.124),(.187,-.098),(-.001,-.27),(-.18,-.304)],.122)
        profile(kit,m,'limestone',[(-.35,-.366),(-.310,-.376),(.222,.237),(.200,.220)],
                depth+.105,depth+.144,.009)


def bridge_drum(kit):
    foot = RULES['BRIDGE_FOOT']
    m = prop_frame(foot,GROUND)
    r, h = foot['r'], foot['h']
    # The outermost tread and cornice stay within the drum's walked radius.
    def tread(face):
        y = face.calc_center_median().z
        return 'sandstone2' if .325 < y < .51 else 'sandstone' if y > .71 else 'plinth'

    lathe(kit,m,[(r-.13,-2),(r,-.05),(r,.325),(r-.077,.434),(r-.39,.51),
                 (r-.39,.71),(r-.43,.787),(r-.60,.886)],tread,32,caps=False)
    shaft = r-.52
    lathe(kit,m,[(shaft,.80),(shaft,h-.52)],'sandstone3',16,caps=False)
    cornice = lambda face: 'limestone' if h-.29 < face.calc_center_median().z < h-.088 else 'sandstone2'
    lathe(kit,m,[(shaft-.14,h-.56),(r-.36,h-.50),(r-.29,h-.43),(r-.29,h-.347),
                 (r-.155,h-.255),(r,h-.219),(r,h-.091),(r-.12,h)],cornice,32,wear=.14)

    # Each alternate face has an octagonal moulding and a shallow panel cut into its centre.
    face_depth = shaft*math.cos(math.pi/16)
    for i in range(16):
        t = (i+.5)*math.tau/16
        panel = m @ place(*polar(face_depth,t,1.695),math.pi/2-t)
        if i%2:
            stock(kit,panel,'sandstone',0,-.63,.019,.29,1.24,.114,.032)
            continue
        outline = [(-1,-.56),(-1,.56),(-.85,.72),(.85,.72),(1,.56),(1,-.56),(.85,-.72),(-.85,-.72)]
        bm = bmesh.new()
        rims = [[bm.verts.new(game(x*scale,y*scale,front)) for x,y in outline]
                for scale,front in [(1.,-.024),(.959,.12),(.848,.12),(.779,.024)]]
        for outer, inner in zip(rims,rims[1:]):
            for j in range(len(outline)):
                k = (j+1)%len(outline)
                bm.faces.new([outer[k],outer[j],inner[j],inner[k]])
        kit.take(bm,lambda f: 'limestone' if abs(f.normal.y) > .99 else 'sandstone',matrix=panel)
        bridge_relief(kit,panel,i//2%4,.018)

    # Low moss follows the grade where the stone meets the island.
    for i, grade in enumerate(RULES['BRIDGE_GRADE']):
        if i in (2,6,11,14):
            continue
        t = (i+.4)*math.tau/16
        y = max(.03,grade+.05)
        radius = r-(.10 if y < .39 else .42 if y < .78 else .62)
        patch = m @ place(*polar(radius,t,y),math.pi/2-t)
        oval(kit,patch,'leaf-shadow',(0,-.018,0),(.59,.12,.083),1,roughness=.23)
        oval(kit,patch,'grass2',(.07,.045,-.011),(.38,.116,.060),1,roughness=.23)


def cord_between(kit, p, q, sag, colour):
    def point(t):
        x,y,z = (a+(b-a)*t for a,b in zip(p,q))
        return x,y-sag*4*t*(1-t),z

    n = math.ceil(math.hypot(q[0]-p[0],q[2]-p[2])/2.1)
    for i in range(n):
        spar(kit,None,colour,point(i/n),point((i+1)/n),.023,.023,5,caps=False)
    return point


def cloth(kit, m, width, drop, colour, shape, wave=0):
    # Rows share their folded section. The mast-side seam has weight zero for the shader.
    profiles = {'pennant': [(0,.5),(.53,.47),(1,.13)],
                'swallow': [(0,.5),(.58,.48),(1,.42)],
                'washing': [(0,.5),(.49,.53),(1,.47)]}
    rows = []
    for t, half in profiles[shape]:
        rows.append([(-width*half,-drop*t,0),
                     (0,-drop*t*(.83 if shape=='swallow' else 1),.1*t),
                     (width*half,-drop*t*(.97 if shape=='washing' else 1),wave*t)])
    weight = lambda v: (1+min(0,v.co.z)*.16/drop,1,1,1)
    for a,b in zip(rows,rows[1:]):
        for i in range(2):
            double_face(kit,m,[a[i],a[i+1],b[i+1],b[i]],colour,shade=weight)


def line_lantern(kit, m):
    spar(kit,m,'iron',(0,0,0),(0,-.23,0),.025,.022,4)
    stock(kit,m,'brass-dark',0,-.35,0,.33,.092,.33,.044)
    stock(kit,m,'brass',0,-.61,0,.30,.054,.30)
    for s in (-1,1):
        for t in (-1,1):
            stock(kit,m,'brass-dark',s*.128,-.59,t*.128,.027,.26,.027)
        for yaw in (0,math.pi/2):
            window = m @ place(0,0,0,yaw)
            double_face(kit,window,[(-.127,-.565,s*.121),(.127,-.565,s*.121),
                                    (.127,-.351,s*.121),(-.127,-.351,s*.121)],'glass',
                        shade=lambda v: (1,0,1,1))


def square_lines(props, flags, wash, lights, gold):
    poles = []
    # The pole bases share the stall, wall and well footprints. No new obstacle in the square.
    for name, offset, height in [('STALL',(-1.26,-.43),5.36),('LOW_WALL',(-1.61,0),5.87),('WELL',(-.91,0),5.32)]:
        prop = RULES[name]
        m = prop_frame(prop,GROUND)
        x,z = offset
        base = GROUND+.82 if name=='LOW_WALL' else GROUND+.25
        post = m @ place(x,0,z)
        lathe(props,post,[(.115,base-GROUND),(.101,1.35),(.075,height+.09)],'oak2',8)
        lathe(props,post,[(.12,height-.25),(.098,height-.17),(.101,height-.09)],'brass-dark',8)
        lathe(props,post,[(.083,height+.02),(.097,height+.105),(.052,height+.27),(.009,height+.35)],'brass',8)
        pos = post @ game(0,height-.16,0)
        poles.append((pos.x,pos.z,-pos.y))
    rng = random.Random(49)
    palette = ('linen','indigo','rust','linen','indigo')
    for i,(a,b) in enumerate(zip(poles,poles[1:])):
        line = cord_between(props,a,b,1.21+.23*i,'rope')
        count = round(math.hypot(b[0]-a[0],b[2]-a[2])/1.35)
        yaw = math.atan2(a[2]-b[2],b[0]-a[0])
        for j in range(1,count):
            t = j/count
            m = place(*line(t),yaw)
            cloth(flags,m,rng.uniform(.52,.72),rng.uniform(.46,.74),palette[(j+i)%len(palette)],
                  'swallow' if j%3 == 0 else 'pennant',rng.uniform(-.09,.11))
            if j%5 == 2:
                line_lantern(lights,place(*line(t+.39/count),yaw))
            cloth(gold,place(*line(t-.35/count),yaw),.29,.32,'gold-wool','pennant',.10)

    # A third line seen as one comes in by the south gap (houses 7 and 8, west of the fire, inside its picture), off the way.
    for i,j in [(2,3),(8,9),(7,8)]:
        a,b = (RULES['HOUSES'][k] for k in (i,j))
        ma,mb = (prop_frame(h,GROUND) for h in (a,b))
        # Lines start under the eaves near the inner corners of the houses.
        side_a = 1 if (ma.inverted() @ game(b['x'],GROUND,b['z'])).x > 0 else -1
        p = ma @ game(side_a*(a['w']/2-.17),a['plinth']+a['eave']-.2,a['d']/2+.10)
        q = mb @ game(-side_a*(b['w']/2-.17),b['plinth']+b['eave']-.2,b['d']/2+.10)
        line = cord_between(wash,(p.x,p.z,-p.y),(q.x,q.z,-q.y),.52,'rope')
        yaw = math.atan2(q.y-p.y,q.x-p.x)
        for t,w,drop,swatch in [(.2,.49,.49,'linen'),(.48,.85,.63,'blue3'),(.78,.62,.72,'linen')]:
            cloth(wash,place(*line(t),yaw),w,drop,swatch,'washing',.11)
    for i in (1,3,5,9):
        h = RULES['HOUSES'][i]
        a,y,s = next(front_windows(h))
        # Use the same front-window coordinates and lean as build_house().
        lean = random.Random(97+i*41).uniform(.017,.031)
        m = prop_frame(h,GROUND+h['plinth']) @ place(a,y,h['d']/2-min(.085,y*lean))
        for x,z,k in [(-.20,.205,.60),(.12,.221,.77)]:
            loaf(wash,m,x*s,-.056*s,z*s,k*s)


def blade(m, kit, rng, x, y, z, h):
    a = rng.uniform(0,math.tau)
    dx, dz = math.cos(a), math.sin(a)
    w = rng.uniform(.021,.044)
    lean = h*rng.uniform(.28,.70)
    double_face(kit,m,[(x-dz*w,y,z+dx*w),(x+dz*w,y,z-dx*w),(x+dx*lean,y+h,z+dz*lean)],
                rng.choice(('grass','grass2','grass3')))


def build_yard(kit, rng):
    for prop in RULES['YARD_PROPS']:
        name, w, d, h = (prop[k] for k in ('name','w','d','h'))
        m = prop_frame(prop, prop['y'])
        if name == 'woodpile':
            for a in (-w*.45,w*.45):
                stock(kit,m,'walnut',a,-.08,0,.115,h+.08,.16,.035)
            for row,count in enumerate((5,4,3)):
                for i in range(count):
                    a = (i-(count-1)/2)*.355
                    y = .105+row*.245+rng.uniform(-.025,.027)
                    f = rng.uniform(.38,.54)
                    r = rng.uniform(.139,.185)
                    start, end = (a,y,-f),(a+rng.uniform(-.048,.048),y+.073,f)
                    spar(kit,m,'bark',start,end,r,r*.91,6,caps=False)
                    axis = (game(*end)-game(*start)).to_track_quat('Z','Y').to_matrix().to_4x4()
                    cap = m @ place(*end) @ axis
                    lathe(kit,cap,[(r*.91,0),(.002,.003)],rng.choice(('oak3','endgrain')),6,caps=False)
        elif name == 'cart':
            for a in (-w*.44,w*.44):
                wheel = m @ place(a,.45,.17) @ Matrix.Rotation(math.pi/2,4,'Y')
                lathe(kit,wheel,[(.32,-.058),(.45,-.058),(.46,.038),(.32,.058),(.32,-.058)],
                      'walnut',9,caps=False)
                spar(kit,m,'iron',(a-.145,.45,.17),(a+.145,.45,.17),.115,.103,7)
                for i in range(6):
                    angle = i*math.tau/6
                    spar(kit,m,'oak2',(a,.45,.17),(a,.45+.36*math.cos(angle),.17+.36*math.sin(angle)),.048,.04,5,caps=False)
            for a in (-.49,-.165,.165,.49):
                stock(kit,m,'oak2',a,.48,.20,.315,.11,1.82,.019)
            for s in (-1,1):
                for y in (.60,.86):
                    stock(kit,m,'oak',s*.68,y,.20,.12,.23,1.98,.024)
                stock(kit,m,'beam',s*.62,.41,-.50,.12,.14,d-.91,.019)
                for f in (-.70,1.10):
                    stock(kit,m,'beam',s*.72,.43,f,.14,h-.43,.15,.025)
            for f in (-.70,1.10):
                stock(kit,m,'oak3',0,.59,f,1.34,.25,.12,.021)
        else:
            posts = [(-w*.47,0,-.04),(-.13,-.065,.043),(w*.46,.04,-.038)]
            for i,(x,z,lean) in enumerate(posts):
                stake = m @ place(x,0,z) @ Matrix.Rotation(lean*2,4,'Y')
                stock(kit,stake,'beam',0,-.14,0,.172,h+.09-.09*i,.20,.043)
            for height in (.34,.74):
                for i,((x,z,_),(ex,ez,_)) in enumerate(zip(posts,posts[1:])):
                    spar(kit,m,'oak2',(x,height+.043,z+.068),(ex,height+(-.09 if i==0 else .09),ez+.068),
                         .092,.084,4,caps=False)


def flowering(kit, m, rng, x, y, z, h, colour):
    blade(m,kit,rng,x,y,z,h*.73)
    dx, dz = rng.uniform(-.062,.062), rng.uniform(-.062,.062)
    double_face(kit,m,[(x-.012,y,z),(x+.012,y,z),(x+dx,y+h,z+dz)],'grass2')
    # A folded head around a straw-coloured heart, visible both from the landing and from above.
    x, y, z = x+dx, y+h, z+dz
    double_face(kit,m,[(x-.044,y+.025,z),(x,y,z-.039),(x+.044,y+.025,z),(x,y,z+.039)],colour)
    inset_face(kit,[(x-.021,y+.007,z),(x,y+.007,z-.021),(x+.021,y+.007,z),(x,y+.007,z+.021)],'straw',m)


def plantings(kit, rng):
    for house, shell in zip(RULES['HOUSES'],RULES['SHELLS']):
        if not (door := shell['door']):
            continue
        m = place(house['x'],0,house['z'],house['yaw'])
        tub = m @ place(door['a']+1.49,door['base'],door['f']+.61)
        lathe(kit,tub,[(.22,-.026),(.28,.225),(.252,.245),(.237,.19)],'oak2',8,caps=False)
        lathe(kit,tub,[(.254,.134),(.277,.148),(.28,.17)],'iron',8,caps=False)
        lathe(kit,tub,[(.242,.191),(.002,.191)],'soil',8,caps=False)
        for i,(x,z) in enumerate(((-.11,-.06),(.104,-.085),(.03,.093),(-.086,.103))):
            flowering(kit,tub,rng,x,.19,z,rng.uniform(.19,.28),'linen' if i%2 else 'flower-rose')
    for bed in RULES['GARDEN_BEDS']:
        m = prop_frame(bed, bed['y'])
        w,d = bed['w'],bed['d']
        stock(kit,m,'soil',0,-.075,0,w-.12,.23,d-.11,.034)
        for side in (-1,1):
            stock(kit,m,'oak',0,-.065,side*(d/2-.07),w,.225,.135,.025)
            stock(kit,m,'oak2',side*(w/2-.065),-.065,0,.13,.225,d-.12,.025)
        for f in (-d*.22,d*.22):
            for i in range(6):
                x = (i-2.5)*w/7
                z = f+rng.uniform(-.049,.049)
                if i%3:
                    flowering(kit,m,rng,x,.145,z,rng.uniform(.16,.3),'linen' if f>0 else 'flower-rose')
                else:
                    for _ in range(4):
                        blade(m,kit,rng,x,.145,z,rng.uniform(.17,.27))


def build_props(mat):
    props, crown = Kit('SquareProps'), Kit('TreeCrown', shaded=True)
    flags, wash, lights, gold = Kit('Pennants', shaded=True), Kit('Look2'), Kit('Look3', shaded=True), Kit('Look4')
    rng = random.Random(807)
    firepit(props,rng)
    build_well(props,rng)
    build_stall(props,rng)
    for tree in (RULES['TREE'], *RULES['BACK_TREES']):
        old_tree(props,crown,tree)
    seats_bench_wall(props,rng)
    bridge_drum(props)
    square_lines(props,flags,wash,lights,gold)
    build_yard(props,random.Random(377))
    plantings(wash,random.Random(640))
    return sum(len(kit.finish(mat).data.polygons) for kit in (props,crown,flags,wash,lights,gold))


def paving(kit, m):
    rng = random.Random(30)
    heights = [st['y'] for st in reversed(PAVING['steps'])]+[PAVING['y']]
    inner, middle = (st['r'] for st in reversed(PAVING['steps']))
    outer = SQUARE['r']
    # The three mortared terraces meet edge to edge. The risers extend below the lower paving.
    bands = [(0, inner), (inner, middle), (middle, outer)]
    mortar = bmesh.new()
    def verge_edge(t, y):
        rag = .5+.5*math.sin(9*t+.6)*math.cos(13*t)
        return (outer+.021+.14*rag,t,y-.062*rag)

    for level, ((r0, r1), y) in enumerate(zip(bands, heights)):
        top = y-.044
        for i in range(64):
            a, b = i*math.tau/64, (i+1)*math.tau/64
            far = [verge_edge(t,top) if r1 == outer else (r1,t,top) for t in (b,a)]
            corners = [(r0,a,top), (r0,b,top)] if r0 else [(0,a,top)]
            mortar.faces.new([mortar.verts.new(game(*polar(r,t,h))) for r,t,h in (corners+far)])
            edge = r0 or r1
            low = heights[0]-.28 if not r0 else heights[level-1]-.065
            if r0:
                points = [(edge,a,low),(edge,b,low),(edge,b,top),(edge,a,top)]
                mortar.faces.new([mortar.verts.new(game(*polar(r,t,h))) for r,t,h in points])
            if r1 == outer:
                points = [(radius,t,GROUND-.17) for radius,t,_ in far]
                points.extend(reversed(far))
                mortar.faces.new([mortar.verts.new(game(*polar(r,t,h))) for r,t,h in points])
    kit.take(mortar, 'joint', matrix=m)
    # The outer course has slumped into the verge. The bed still supports the walked edge through gaps in the stones.
    fire = RULES['FIRE_PLACE']['r']
    courses = [(fire,4.2,12,0), (4.2,5.92,18,0), (5.92,inner,22,0),
               (inner,middle,24,1), (middle,11.07,24,2), (11.07,outer-.54,30,2),
               (outer-.54,outer,32,2)]
    verge = random.Random(113)
    breaks = {2, 3, 11, 20, 26, 27}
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
            height = [top]*len(corners)
            palette = ('setts','setts2') if kerb else ('paving','paving2','paving3','paving4')
            colour = rng.choice(palette)
            if row == 6:
                if i in breaks or i % 3 == 1:
                    for _ in range(6 if i in breaks else 5):
                        r = outer-verge.uniform(-.075,.29)
                        t = (centre if i in breaks else a)+verge.uniform(-.018,.018)
                        x, y0, z = polar(r,t,y-.060)
                        blade(m,kit,verge,x,y0-.025,z,verge.uniform(.15,.31))
                if i in breaks:
                    continue
                shift = verge.uniform(-.13,.06)
                corners = [(r+(shift if j >= 2 else verge.uniform(-.07,.04)),t) for j,(r,t) in enumerate(corners)]
                drop = verge.uniform(.042,.104) if i % 4 != 0 else .006
                rock = verge.uniform(-.023,.023)
                height = [top-drop*.55+(rock if j==0 else -rock) if j<2 else top-drop+(j-3)*rock for j in range(5)]
            shoulder = [polar(r,t,height[j]-(.105 if kerb and (j<2 if row!=6 else j>=2) else .041))
                        for j,(r,t) in enumerate(corners)]
            face = [polar(r+(.026 if j<2 else -.035), t+(.026/r if j in (0,4) else -.026/r if j in (1,2) else 0),height[j])
                    for j,(r,t) in enumerate(corners)]
            bm = prism(shoulder, face, close_bottom=False)
            kit.take(bm, colour, matrix=m)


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


def inset_face(kit, points, colour, m, *, shade=None):
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new(game(*p)) for p in points])
    f.normal_update()
    if f.normal.z < 0:
        f.normal_flip()
    kit.take(bm, colour, matrix=m, shade=shade)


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
        inset_face(kit, [(p.x,y+.004,p.y) for p in (a,b,c,d)], 'inlay2', m, shade=lambda _: (1,0,1,1))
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


def preview_colours(atlas_material):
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
        shade = None if obj.name == 'Look3' or obj.name.startswith('Map') else mesh.color_attributes.get('Shade')
        uv = mesh.uv_layers.active.data
        material = mesh.materials[0]
        for i, loop in enumerate(mesh.loops):
            u,v = uv[i].uv
            swatch = palette[int(v*GRID)*GRID+int(u*GRID)] if material == atlas_material else material.diffuse_color[:3]
            tint = shade.data[loop.vertex_index].color if shade else (1,1,1)
            layer.data[i].color = (*(c*s for c,s in zip(swatch,tint)), 1)


def render_stills(mat, square, only_house, only_square=False):
    """Render the built square on a neutral yard, with the doors closed."""
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = .90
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
    lawn.diffuse_color = (.13,.145,.086,1)
    ground = Kit('Preview ground')
    r = SQUARE['r']-.025
    for i in range(96):
        a,b = i*math.tau/96,(i+1)*math.tau/96
        corners = [(r,a),(r,b),(85,b),(85,a)]
        ground.take(prism([polar(r,a,GROUND-.43) for r,a in corners],
                          [polar(r,a,GROUND-.012) for r,a in corners], close_bottom=False), 'joint', matrix=square)
    ground.finish(lawn)
    for obj in scene.objects:
        if obj.name.startswith('Look'):
            obj.hide_render = not only_square
        if obj.name.startswith('Villager'):
            obj.hide_render = obj.name.endswith('Awake') != only_square
    # Close the playable doorways for the still, as they are when the player arrives.
    doors = Kit('Preview doors')
    for house, shell in zip(RULES['HOUSES'],RULES['SHELLS']):
        if (door := shell['door']) is None:
            continue
        m = place(house['x'],0,house['z'],house['yaw'])
        a, base, f = (door[k] for k in ('a','base','f'))
        for i in range(6):
            stock(doors,m,('oak','oak2','oak')[i%3],a+(i-2.5)*RULES['DOOR_W']/6,
                  base+.012,f-.054,RULES['DOOR_W']/6-.014,2.177,.12,.012)
        for y in (.29,1.64):
            stock(doors,m,'beam',a,base+y,f+.03,1.42,.15,.062,.018)
        stock(doors,m,'brass-dark',a+.56,base+1.05,f+.057,.10,.11,.087,.018)
    doors.finish(mat)
    preview_colours(mat)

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

    if only_square:
        camera.data.lens = 21
        shoot('square-props', square @ game(2.1,GROUND+3.35,17.8),
              square @ game(-.4,GROUND+2.75,-2), (1440,900))
        return
    house = RULES['HOUSES'][3]
    m = place(house['x'],0,house['z'],house['yaw'])
    camera.data.lens = 45
    shoot('trace2-house', m @ game(6.8,PAVING['y']+1.7,14.2),
          m @ game(.0,GROUND+house['plinth']+2.95,.25), (1440,1040))
    if only_house:
        return
    camera.data.lens = 24
    shoot('trace2-village', square @ game(0,GROUND+40,34), square @ game(0,GROUND+2.1,-1), (1440,1100))


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat = atlas()
    house_triangles = 0
    for i, (house, shell) in enumerate(zip(RULES['HOUSES'], RULES['SHELLS'])):
        body, glass = Kit(f'House{i}', shaded=True), Kit(f'House{i}Glass')
        build_house(body, glass, house, shell, i)
        count = sum(len(kit.finish(mat).data.polygons) for kit in (body,glass))
        assert count <= 3500, (i,count)
        house_triangles += count
    tower = Kit('Tower')
    build_tower(tower)
    tower_triangles = len(tower.finish(mat).data.polygons)
    assert tower_triangles <= 3000
    square = place(SQUARE['x'],0,SQUARE['z'])
    stones = Kit('Paving')
    paving(stones, square)
    paving_triangles = len(stones.finish(mat).data.polygons)
    for part in RULES['MAP_QUARTERS']:
        kit = Kit(f'Map{part.title()}', shaded=True)
        inlay(kit, part, square)
        paving_triangles += len(kit.finish(mat).data.polygons)
    props_triangles = build_props(mat)
    assert props_triangles <= 18_000, props_triangles
    row, col = divmod(SWATCH['ash-stone'], GRID)
    ash_uv = ((col+.5)/GRID, (row+.5)/GRID)

    def person_placement(f):
        x,z = f['x'],f['z']
        return place(x,square_height(x,z),z,f['yaw']+(math.pi if f['name']=='away' else 0))

    people = build_people(mat,RULES['FIGURES'],Kit,loft,oval,spar,person_placement,ash_uv)
    people_triangles = 2*sum(len(awake.data.polygons) for _,awake,_ in people)
    total = house_triangles+tower_triangles+paving_triangles+props_triangles+people_triangles
    print(f'Village: {total} triangles, including {paving_triangles} for the paving and inlay.', flush=True)
    assert total < 64_000 and paving_triangles <= 3300
    with tempfile.TemporaryDirectory(dir=OUT.parent) as temp:
        export = Path(temp) / OUT.name
        bpy.ops.export_scene.gltf(filepath=str(export), export_format='GLB', export_yup=True,
                                 export_vertex_color='NAME', export_vertex_color_name='Shade')
        finish_glb(export, animated=False, position_bits=16)
        assert export.stat().st_size < 2_500_000
        OUT.write_bytes(export.read_bytes())
    print(f'Wrote {OUT.name} ({OUT.stat().st_size:,} bytes)', flush=True)
    if any(flag in sys.argv for flag in ('--stills','--house-still','--square-still')):
        render_stills(mat, square, only_house='--house-still' in sys.argv,
                      only_square='--square-still' in sys.argv)
    if '--people-stills' in sys.argv:
        render_people(people,preview_colours,mat,ROOT/'.local'/'orchestrate'/'isle-hearth')


if __name__ == '__main__':
    main()

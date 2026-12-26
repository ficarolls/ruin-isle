"""Five original villagers. Poses and tailoring are built in the square kit's local frame."""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector


class Sculpt:
    """Small figures in height-one units, facing local +forward."""

    def __init__(self, kit, loft, oval, spar):
        self.kit, self._loft, self._oval, self._spar = kit, loft, oval, spar

    def profile(self, colour, rings, sides=10, *, bands=None):
        sides = min(sides, 6 if len(rings) == 2 else 12 if sides == 16 else 9)
        swatch = colour if bands is None else lambda face: bands.get(face.index//sides,colour)
        self._loft(self.kit,None,rings,swatch,sides)

    def rounded(self, colour, centre, size, detail=1):
        self._oval(self.kit,None,colour,centre,size,detail)

    def line(self, colour, a, b, ra, rb, sides=7, *, soft=False):
        self._spar(self.kit,None,colour,a,b,ra,rb,sides,caps=not soft,smooth=soft)

    def bent_tube(self, colour, sections, *, cuff=None):
        bm = bmesh.new()
        centres = [Vector((p[0],-p[2],p[1])) for p,_ in sections]
        rows = []
        sides = 8
        for i, (centre, (_,r)) in enumerate(zip(centres,sections)):
            tangent = (centres[min(i+1,len(centres)-1)]-centres[max(i-1,0)]).normalized()
            cross = tangent.cross(Vector((1,0,0))).normalized()
            up = tangent.cross(cross)
            rows.append([bm.verts.new(centre+r*(cross*math.cos(a)+up*math.sin(a)))
                         for a in (j*math.tau/sides for j in range(sides))])
        cuff_faces = set()
        for i,(a,b) in enumerate(zip(rows,rows[1:])):
            for j in range(sides):
                k = (j+1)%sides
                face = bm.faces.new([a[j],a[k],b[k],b[j]])
                face.smooth = True
                if i == len(rows)-2:
                    cuff_faces.add(face)
        bm.faces.new(rows[0][::-1])
        cuff_faces.add(bm.faces.new(rows[-1]))
        self.kit.take(bm,lambda face: cuff if cuff and face in cuff_faces else colour)

    def sleeve(self, colour, cuff, skin, shoulder, elbow, wrist, size, reach=(0,-.01,.034)):
        r = size
        shoulder, elbow, wrist, reach = map(Vector,(shoulder,elbow,wrist,reach))
        self.bent_tube(colour,[(shoulder.lerp(elbow,-.20),r*.52),(shoulder.lerp(elbow,.06),r),
                               (shoulder.lerp(elbow,.70),r*.84),(elbow.lerp(wrist,.13),r*.78),
                               (wrist.lerp(elbow,.20),r*.58),(wrist,r*.52)],cuff=cuff)
        # Start inside the cuff, so the hand follows the wrist even when the child waves.
        self.bent_tube(skin,[(wrist-reach*.18,r*.26),(wrist+reach*.43,r*.40),
                             (wrist+reach*.91,r*.41),(wrist+reach*1.39,r*.21)])
        palm = wrist+reach*.91
        s = -.24 if wrist[0] > 0 else .24
        self.rounded(skin,(palm[0]+s*r,palm[1]+r*.22,palm[2]+r*.51),(r*.24,r*.25,r*.34),1)

    def ankle(self, cloth, x, z, knee, tiptoe=False):
        bottom = .035 if not tiptoe else .055
        self.line(cloth,(x,bottom+.01,z),knee,.039,.05)
        toe = (x,.005,z+.069,.035,.030) if tiptoe else (x,.005,z+.033,.049,.055)
        self.profile('walnut',[toe,(x,bottom,z+.012,.053,.073),(x,.079,z-.009,.049,.052),
                               (x,.105,z-.014,.045,.041)],8,bands={2:'beam'})

    def face(self, x, y, z, w, h, d, skin, brows='walnut', cheeks=True):
        self._loft(self.kit,None,[(x,y-h*.94,z+.012,w*.39,d*.45),(x,y-h*.69,z+.010,w*.79,d*.79),
                                  (x,y-h*.20,z+.004,w*.99,d),(x,y+h*.36,z,w*.97,d*.97),
                                  (x,y+h*.81,z-.008,w*.68,d*.70),(x,y+h*.97,z-.013,w*.32,d*.36)],skin,11)
        for s in (-1,1):
            xx = x+s*w*.39
            self.rounded('walnut',(xx,y+.006,z+d*.90),(.010,.012,.0068),1)
            self.line(brows,(xx-.014,y+.027,z+d*.86),(xx+.015,y+.029,z+d*.86),.0045,.004,5)
            if cheeks:
                self.rounded(skin,(x+s*w*.60,y-.027,z+d*.73),(w*.29,h*.23,d*.27),1)
        self.rounded(skin,(x,y-.016,z+d*.94),(w*.24,h*.26,d*.40))
        self.line('skin-dark',(x-w*.15,y-h*.47,z+d*.86),(x+w*.16,y-h*.47,z+d*.86),.0038,.003,5)

    def veil(self, colour, centre, sections, sides=12):
        """Cloth rims facing forward, from the opening round the face to the back of the head."""
        x,y,z = centre
        bm = bmesh.new()
        rows = []
        for w,h,dy,dz,drop in sections:
            row = []
            for i in range(sides):
                a = i*math.tau/sides
                lift = math.sin(a)
                row.append(bm.verts.new((x+w*math.cos(a),-(z+dz-.024*abs(math.cos(a))),
                                         y+dy+h*lift-drop*max(0,-lift)**4)))
            rows.append(row)
        for a,b in zip(rows,rows[1:]):
            for i in range(sides):
                j = (i+1)%sides
                bm.faces.new([a[i],a[j],b[j],b[i]]).smooth = True
        bm.faces.new(rows[-1])
        # The front edge is folded back under the textile.
        inner = [bm.verts.new(v.co.lerp(Vector((x,-z,y)),.14)) for v in rows[0]]
        for i in range(sides):
            j = (i+1)%sides
            bm.faces.new([rows[0][j],rows[0][i],inner[i],inner[j]]).smooth = True
        bm.normal_update()
        self.kit.take(bm,colour)


def warmer(p):
    for s in (-1,1):
        p.ankle('walnut',s*.073,-.021,(s*.078,.26,-.01))
    p.profile('oat-wool',[(0,.105,-.025,.165,.104),(0,.144,-.024,.202,.134),(0,.38,-.026,.198,.144),
                          (0,.49,-.016,.155,.108),(0,.61,.012,.192,.118),(0,.72,.046,.157,.093),
                          (0,.75,.055,.072,.065)],14,bands={0:'walnut'})
    # Rounded apron with a waistband, folded hem and two linen tapes.
    p.profile('rust',[(0,.205,.105,.121,.019),(0,.235,.122,.156,.045),(0,.39,.127,.145,.035),
                      (0,.485,.104,.139,.036),(0,.51,.104,.121,.027)],12,bands={0:'clay3'})
    p.profile('linen',[(0,.666,.064,.133,.098),(0,.696,.073,.127,.099),
                       (0,.75,.078,.084,.074),(0,.777,.085,.066,.061)],12)
    for s in (-1,1):
        p.line('rust',(s*.113,.691,.131),(s*.108,.495,.137),.015,.013,6)
        p.sleeve('linen','oat-wool','skin-light',(s*.157,.672,.062),(s*.180,.561,.149),
                 (s*.084,.58,.242),.075,(-s*.027,.007,.032))
    p.face(0,.813,.086,.079,.095,.076,'skin-light')
    p.veil('sage',(0,.819,.086),[(.077,.091,.004,.047,.028),(.101,.112,.004,.027,.046),
                                 (.109,.114,.008,-.030,.071),(.090,.092,.006,-.075,.083),
                                 (.048,.048,-.013,-.108,.065)],12)
    p.rounded('sage2',(-.043,.733,-.028),(.041,.035,.033))
    p.line('sage',(-.047,.723,-.034),(-.096,.667,-.057),.033,.022,7,soft=True)


def old(p):
    for s in (-1,1):
        p.ankle('sage',s*.064,-.045,(s*.06,.26,-.023))
    p.profile('olive-wool',[(0,.166,-.033,.133,.104),(0,.195,-.035,.143,.112),(0,.42,-.024,.122,.105),
                            (0,.56,.022,.134,.108),(0,.69,.084,.121,.097),(0,.738,.115,.064,.067)],12,
              bands={0:'oat-wool'})
    p.profile('linen',[(0,.649,.094,.111,.091),(0,.681,.108,.121,.099),(0,.733,.133,.078,.071)],12)
    p.face(0,.78,.15,.075,.078,.073,'skin','linen')
    p.rounded('linen',(0,.720,.204),(.058,.048,.034))
    p.rounded('linen',(0,.762,.218),(.061,.016,.016),1)
    p.profile('blue',[(0,.816,.136,.089,.083),(0,.85,.135,.099,.086),
                      (0,.907,.115,.082,.07),(-.017,.969,.068,.059,.052),(-.061,.943,-.005,.042,.035),
                      (-.079,.899,-.038,.024,.023)],12,bands={0:'blue3'})
    p.rounded('blue3',(-.08,.893,-.039),(.037,.036,.035),1)
    p.sleeve('olive-wool','oat-wool','skin',(-.117,.646,.09),(-.155,.527,.112),
             (-.114,.501,.267),.062)
    p.sleeve('olive-wool','oat-wool','skin',(.107,.647,.096),(.149,.489,.17),
             (.079,.463,.295),.062)
    p.line('oak2',(.077,.006,.317),(.081,.486,.319),.022,.023)
    p.line('oak2',(.081,.476,.319),(.048,.514,.330),.024,.024)
    p.line('endgrain',(.048,.514,.330),(.012,.508,.329),.023,.018)
    p.line('iron',(.077,.006,.317),(.077,.050,.317),.026,.024,7)


def child(p):
    p.ankle('oat-wool',-.073,-.04,(-.053,.325,-.03),True)
    p.ankle('oat-wool',.073,.024,(.044,.327,-.003),True)
    p.profile('olive-wool',[(0,.248,-.035,.149,.114),(0,.28,-.032,.156,.118),(0,.46,-.019,.122,.105),
                            (0,.56,-.025,.141,.097),(0,.65,-.031,.125,.090),(0,.69,-.007,.079,.069)],12,
              bands={0:'sage'})
    p.profile('linen',[(0,.619,-.016,.117,.098),(0,.654,-.003,.104,.103),(0,.683,.001,.095,.088)],12)
    p.face(0,.799,.045,.106,.110,.105,'skin-light',cheeks=False)
    p.veil('indigo',(0,.811,.068),[(.105,.126,0,.044,0),(.139,.156,.009,.029,.047),
                                    (.142,.158,.012,-.030,.053),(.106,.119,.014,-.086,.053),
                                    (.053,.062,.022,-.119,.01)])
    p.sleeve('olive-wool','sage','skin-light',(-.111,.579,-.005),(-.164,.46,-.023),
             (-.191,.405,.016),.065)
    p.sleeve('olive-wool','linen','skin-light',(.113,.585,.011),(.178,.569,.055),
             (.187,.657,.105),.064,(.002,.036,.013))
    p.rounded('straw',(0,.578,.087),(.017,.014,.013),1)


def heart(p):
    for s in (-1,1):
        p.ankle('blue',s*.055,0,(s*.053,.24,0))
    p.profile('indigo',[(0,.081,-.027,.130,.098),(0,.115,-.025,.164,.113),(0,.30,-.022,.139,.093),
                        (0,.475,-.008,.098,.076),(0,.500,-.006,.096,.078),(0,.579,.006,.096,.081),
                        (0,.685,.006,.127,.080),(0,.756,.004,.055,.056)],14,bands={0:'blue3',3:'linen'})
    p.sleeve('indigo','linen','skin-dark',(-.110,.667,0),(-.138,.538,.064),
             (.005,.64,.104),.053,(.038,.023,.016))
    p.sleeve('indigo','linen','skin-dark',(.108,.671,.001),(.148,.527,-.014),
             (.161,.446,.012),.052,(0,-.027,.013))
    p.face(.006,.839,.018,.067,.092,.063,'skin-dark',cheeks=False)
    p.veil('linen',(.002,.84,.022),[(.071,.095,0,.039,.015),(.087,.114,.004,.028,.056),
                                    (.096,.114,.006,-.015,.118),(.078,.096,.001,-.058,.139),
                                    (.041,.067,-.016,-.081,.106)])
    p.profile('oat-wool',[(0,.653,-.009,.115,.074),(0,.676,-.015,.126,.084),
                          (0,.727,-.009,.097,.074),(0,.769,.003,.070,.060)],12)
    p.rounded('linen',(-.065,.663,.068),(.025,.131,.019))
    p.rounded('straw',(.059,.701,.064),(.018,.019,.009),1)


def away(p):
    for s in (-1,1):
        p.ankle('walnut',s*.106,-.006,(s*.110,.31,-.009))
    p.profile('blue',[(0,.251,-.02,.183,.115),(0,.281,-.019,.212,.137),
                       (0,.424,-.01,.192,.130),(0,.459,-.01,.190,.133),
                       (0,.611,.003,.222,.142),(0,.725,-.008,.194,.126),(0,.767,-.002,.079,.064)],14,bands={2:'walnut'})
    p.sleeve('oat-wool','walnut','skin',(-.170,.682,0),(-.217,.526,.045),
             (-.095,.488,.154),.078)
    p.sleeve('oat-wool','walnut','skin',(.156,.668,0),(.221,.532,.028),
             (.211,.407,.073),.079,(0,-.025,.017))
    p.face(0,.819,.002,.088,.093,.079,'skin',cheeks=False)
    p.profile('walnut',[(0,.855,.002,.102,.096),(0,.862,-.008,.192,.157),
                        (0,.880,-.001,.203,.158),(0,.903,-.005,.109,.097),
                        (.006,.924,-.008,.104,.095),(.013,.968,-.016,.089,.089),
                        (.028,.986,-.017,.06,.064)],16,bands={3:'oat-wool'})
    # A rolled travelling cloak slung across the back with two leather straps.
    a, b = Vector((-.229,.695,-.145)),Vector((.228,.539,-.166))
    p.line('oat-wool',a,b,.089,.090,12)
    p.line('straw',a,a.lerp(b,.025),.077,.083,12)
    p.line('straw',b.lerp(a,.03),b,.082,.074,12)
    for t in (.21,.77):
        p.line('walnut',a.lerp(b,t),a.lerp(b,t+.065),.095,.095,10)
    p.line('walnut',(-.17,.697,-.071),(-.146,.714,.086),.024,.022)
    p.line('walnut',(-.146,.714,.086),(.085,.449,.132),.021,.020)
    p.rounded('brass-dark',(.043,.492,.134),(.028,.025,.016),1)


CAST = {'warmer': warmer, 'old': old, 'child': child, 'heart': heart, 'away': away}


def build_people(mat, figures, kit_factory, loft, oval, spar, placement, stone_uv):
    pairs = []
    for i, figure in enumerate(figures):
        name = f'Villager{i}'
        kit = kit_factory(name+'Awake')
        CAST[figure['name']](Sculpt(kit,loft,oval,spar))
        awake = kit.finish(mat)
        assert len(awake.data.polygons) <= 1800, name
        foot = min(v.co.z for v in awake.data.vertices)
        head = max(v.co.z for v in awake.data.vertices)
        scale = figure['tall']/(head-foot)
        reach = max(math.hypot(v.co.x,v.co.y) for v in awake.data.vertices)
        # Leave enough room inside the collider for the awake figure's shader sway.
        width = min(scale, (figure['r']-.03)/reach)
        for v in awake.data.vertices:
            v.co = (v.co.x*width,v.co.y*width,(v.co.z-foot)*scale)
        awake.matrix_world = placement(figure)
        stone = bpy.data.objects.new(name, awake.data.copy())
        for loop in stone.data.uv_layers.active.data:
            loop.uv = stone_uv
        bpy.context.scene.collection.objects.link(stone)
        stone.matrix_world = awake.matrix_world
        pairs.append((figure['name'],awake,stone))
    return pairs


def render_people(pairs, preview_colours, mat, out):
    """One shared scale for all five so height reads at a glance."""
    scene = bpy.data.scenes.new('Villager lineup')
    bpy.context.window.scene = scene
    for i, (name,awake,_) in enumerate(pairs):
        model = bpy.data.objects.new(name.title(),awake.data.copy())
        scene.collection.objects.link(model)
        model.location.x = (i-2)*1.27
        model.rotation_euler.z = math.radians({'warmer': -12, 'old': 19, 'child': -9, 'heart': 10, 'away': 151}[name])
    preview_colours(mat)
    camera = bpy.data.objects.new('Lineup Camera',bpy.data.cameras.new('Lineup Camera'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.location = (0,-9,1.22)
    camera.rotation_euler = (Vector((0,0,.925))-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.type, camera.data.ortho_scale = 'ORTHO', 6.58
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = (1600,500,100)
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.display.render_aa = '32'
    display = scene.display.shading
    scene.world = bpy.data.worlds.new('White backdrop')
    scene.world.color = (1,1,1)
    display.background_type = 'WORLD'
    display.show_shadows = display.show_cavity = display.show_object_outline = False
    display.light, display.color_type, display.single_color = 'FLAT','SINGLE',(0,0,0)
    out.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(out/'villagers-silhouette-2.png')
    bpy.ops.render.render(write_still=True)
    display.light, display.color_type, display.studio_light = 'STUDIO','VERTEX','paint.sl'
    display.show_cavity, display.cavity_type = True,'WORLD'
    display.cavity_ridge_factor, display.cavity_valley_factor = .66,.68
    scene.view_settings.exposure = .62
    scene.render.filepath = str(out/'villagers-awake-2.png')
    bpy.ops.render.render(write_still=True)

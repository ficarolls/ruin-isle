"""What the island's people and beasts share in Blender 5.1: load a rigged Tripo figure, thin it, pose it by a few
numbers with its feet held by IK, bake the clips to plain bone turns and write a GLB the game reads.

A model's own tool imports this (sys.path gets tools/) and calls, in order:

  fig = Figure(SOURCE, 'GrannyOdd', triangles=7600)
  fig.clip('Idle', 3, [(0, POSE), (.5, other)], loop=True)
  fig.write(OUT, 'granny', {'tall': 1.5})

Every figure is turned to look down +X, its left at +Y, z up, 1 tall, its feet on z = 0, as tools/shadow.py and
tools/watcher.py: src/lab/cast.js turns it to the game's +Z.
"""
import json
import math
import os
import struct
import subprocess

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

M = 'mixamorig:'
FPS = 30
SIDES = ('Left', 'Right')
FINGERS = ('Index', 'Middle', 'Ring', 'Pinky')
AXES = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}


class Figure:
    def __init__(self, source, name, triangles, legs=True, turn=None, swap_sides=False, prepare=None):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.scene.render.fps = FPS
        bpy.ops.import_scene.gltf(filepath=source)
        for o in list(bpy.data.objects):
            if o.name.startswith('Icosphere'):
                bpy.data.objects.remove(o)
        for action in list(bpy.data.actions):
            bpy.data.actions.remove(action)
        self.rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
        self.body = next(o for o in bpy.data.objects if o.type == 'MESH')
        self.rig.name, self.body.name, self.body.data.name = name, name + 'Body', name + 'Body'
        self.bones, self.pose = self.rig.data.bones, self.rig.pose.bones
        if swap_sides:
            self.swap_sides()
        self.face_ahead(turn)
        self.thin(triangles)
        if prepare:
            prepare(self)                                  # reshaping and painting, before the rest pose is read
        self.legs = legs and M + 'LeftFoot' in self.bones
        self.made, self.table, self.last, self.goals = [], {}, {}, {}
        for pb in self.pose:
            pb.rotation_mode = 'QUATERNION'
        if self.legs:
            for side in SIDES:
                goal = bpy.data.objects.new(side + 'Goal', None)
                self.scene.collection.objects.link(goal)
                goal.rotation_mode = 'QUATERNION'
                goal.matrix_world = self.rig.matrix_world @ self.bones[M + side + 'Foot'].matrix_local
                self.goals[side] = (goal, goal.location.copy(), goal.rotation_quaternion.copy())
                ik = self.pose[M + side + 'Leg'].constraints.new('IK')
                ik.target, ik.chain_count, ik.use_stretch = goal, 2, False
                self.pose[M + side + 'Foot'].constraints.new('COPY_ROTATION').target = goal
        for o in self.movers():
            o.animation_data_create()
        self.probes = {side: self.hand_points(side) for side in SIDES}
        self.waist = self.body_radius()
        import builtins
        builtins.FIG = self                              # a look script run after the tool (CAST_LOOK=1) poses from here

    # ------------------------------------------------------------ setting up
    def at(self, name):
        return self.rig.matrix_world @ self.bones[M + name].head_local

    def face_ahead(self, turn=None):
        """Tripo may hand a figure over looking down -X: turn it round its middle so it looks down +X. Tripo names
        the sides as the figure sees them, so looking down +X its left arm is at +Y; a figure whose rig is named the
        other way round says turn=False (or True) itself, after a look at it."""
        arm = self.bones.get(M + 'LeftArm')
        if turn if turn is not None else arm and arm.head_local.y < 0:
            half = Matrix.Rotation(math.pi, 4, 'Z')
            self.body.data.transform(half)
            bpy.context.view_layer.objects.active = self.rig
            bpy.ops.object.mode_set(mode='EDIT')
            for bone in self.rig.data.edit_bones:
                bone.transform(half)
            bpy.ops.object.mode_set(mode='OBJECT')
            print('TURNED to look down +X')

    def swap_sides(self):
        """Some rigs come with Left and Right named from the viewer's side: swap the names (the skin's groups follow)."""
        for things in (self.bones,):                   # Blender renames the skin's groups with their bones
            for b in things:
                if 'Left' in b.name:
                    b.name = b.name.replace('Left', '@')
            for b in things:
                if 'Right' in b.name:
                    b.name = b.name.replace('Right', 'Left')
            for b in things:
                if '@' in b.name:
                    b.name = b.name.replace('@', 'Right')
        print('SWAPPED Left and Right')

    def warp(self, move):
        """Moves every point of the body and every bone end by move(point, weights) -> point, where weights maps
        each bone name to its skin weight there (a bone end weighs 1 for its own bone)."""
        names = {g.index: g.name for g in self.body.vertex_groups}
        inv = self.body.matrix_world.inverted()
        for v in self.body.data.vertices:
            weights = {names[e.group]: e.weight for e in v.groups}
            v.co = inv @ move(self.body.matrix_world @ v.co, weights)
        bpy.context.view_layer.objects.active = self.rig
        bpy.ops.object.mode_set(mode='EDIT')
        inv = self.rig.matrix_world.inverted()
        for b in self.rig.data.edit_bones:
            parent = b.parent.name if b.parent else b.name
            head = move(self.rig.matrix_world @ b.head, {parent: 1.0} if parent != b.name else {b.name: 1.0})
            tail = move(self.rig.matrix_world @ b.tail, {b.name: 1.0})
            b.head, b.tail = inv @ head, inv @ tail
        bpy.ops.object.mode_set(mode='OBJECT')

    def thin(self, triangles):
        # Weld first: a scan comes split at its texture seams, and thinning pulls the two edges of a seam apart into
        # slits one sees light through.
        bm = bmesh.new()
        bm.from_mesh(self.body.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bm.to_mesh(self.body.data)
        bm.free()
        bpy.context.view_layer.objects.active = self.body
        now = sum(len(p.vertices) - 2 for p in self.body.data.polygons)
        if now > triangles:
            mod = self.body.modifiers.new('Thin', 'DECIMATE')
            mod.decimate_type, mod.ratio, mod.use_collapse_triangulate = 'COLLAPSE', triangles / now, True
            bpy.ops.object.modifier_move_to_index(modifier='Thin', index=0)
            bpy.ops.object.modifier_apply(modifier='Thin')
        print('TRIANGLES', now, '->', sum(len(p.vertices) - 2 for p in self.body.data.polygons))

    def hand_points(self, side):
        names = {g.index: g.name for g in self.body.vertex_groups}
        rest = (self.rig.matrix_world @ self.bones[M + side + 'Hand'].matrix_local).inverted()
        held = [self.body.matrix_world @ v.co for v in self.body.data.vertices
                if sum(e.weight for e in v.groups if names[e.group].startswith(M + side + 'Hand')) > .6]
        return [rest @ p for p in held[::max(1, len(held) // 120)]]

    def body_radius(self):
        """How far from the spine's upright line the body reaches round the hips, most of the way round."""
        names = {g.index: g.name for g in self.body.vertex_groups}
        spine = self.at('Spine')
        far = [math.hypot(p.x - spine.x, p.y - spine.y) for p in (self.body.matrix_world @ v.co for v in self.body.data.vertices
               if sum(e.weight for e in v.groups if names[e.group] in (M + 'Hips', M + 'Spine')) > .5)]
        return float(np.percentile(far, 55)) if far else .1

    def texture(self):
        return next(n for n in self.body.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE').image

    def movers(self):
        return (self.rig, *(g for g, *_ in self.goals.values()))

    # ------------------------------------------------------------ posing
    def turn(self, name, axis, degrees):
        pb = self.pose.get(M + name)
        if pb is None or not degrees:
            return
        head = pb.matrix.translation.copy()
        pb.matrix = Matrix.Translation(head) @ Matrix.Rotation(math.radians(degrees), 4, AXES[axis]) @ Matrix.Translation(-head) @ pb.matrix
        bpy.context.view_layer.update()

    def hand_low(self, side):
        m = self.rig.matrix_world @ self.pose[M + side + 'Hand'].matrix
        spine = self.rig.matrix_world @ self.pose[M + 'Spine'].head
        points = [m @ p for p in self.probes[side]]
        low = [math.hypot(p.x - spine.x, p.y - spine.y) for p in points if p.z < spine.z]     # beside the hips, not the belly
        return min(p.z for p in points), min(low) if low else 9

    def guard(self, floor=.01):
        """Hands stay above the ground and out of the hips: first the elbow bends, then the arm opens."""
        if 'CAST_NOGUARD' in os.environ:
            return
        for side, way in zip(SIDES, (1, -1)):
            for _ in range(14):
                low, off = self.hand_low(side)
                if low >= floor and off >= self.waist * .92:
                    break
                if low < floor:
                    self.turn(side + 'ForeArm', 'y', -6)
                if off < self.waist * .92:
                    self.turn(side + 'Arm', 'x', 4 * way)

    def key(self, frame, lean=4, neck=-2, twist=0, tilt=0, look=0, nod=0, left=(0, -20, 0), right=(0, -20, 0), elbows=(-12, -12),
            wrists=(0, 0), curl=(10, 10), thumbs=(0, 0), drop=.0, at=(0, 0), feet=((0, 0, 0), (0, 0, 0)), toes=(0, 0), knees=(0, 0),
            hips=.3, floor=.01, roll=(0, 0), lifts=(0, 0), guard=True):
        """One pose, all angles in degrees. lean: the back bends ahead; neck: the head bows; nod: the head alone tips
        ahead; twist: the chest turns to its left; tilt: leans to its right; look: the head turns left.
        left, right: (raise ahead, raise to the side, swing inward) of each upper arm from the A-pose; elbows bend
        the forearms up ahead; lifts bend them up to the side, for an arm held out sideways; roll turns each forearm about itself (palm up is +); wrists bend the hands back;
        curl closes the fingers; thumbs close the thumbs. drop: how low the hips go, at: where they move (ahead, left);
        feet: each foot's goal moved (ahead, left, up); toes: a heel lifted; knees: a knee turned out."""
        for pb in self.pose:
            pb.rotation_quaternion, pb.location = Quaternion(), Vector()
        bpy.context.view_layer.update()
        root = self.pose[M + 'Hips']
        m = root.matrix.copy()
        m.translation += Vector((at[0], at[1], -drop))
        root.matrix = m
        bpy.context.view_layer.update()
        if self.legs:
            for side, out, knee in zip(SIDES, (8, -8), knees):
                self.turn(side + 'UpLeg', 'z', out + knee * (1 if side == 'Left' else -1))
                self.turn(side + 'UpLeg', 'y', -12)
                self.turn(side + 'Leg', 'y', 22)
        self.turn('Hips', 'y', lean * hips)
        self.turn('Hips', 'z', twist * .25)
        self.turn('Hips', 'x', tilt * .2)
        for name, share in (('Spine', .3), ('Spine1', .3), ('Spine2', .2)):
            self.turn(name, 'y', lean * (1 - hips) / 3)
            self.turn(name, 'z', twist * share)
            self.turn(name, 'x', tilt * .27)
        for name in ('Neck', 'Head'):
            self.turn(name, 'y', neck / 2)
            self.turn(name, 'z', look / 2 - twist * .3)
            self.turn(name, 'x', -tilt * .3)
        self.turn('Head', 'y', nod)
        for side, arm, elbow, wrist, bend, thumb, spin, lift, way in zip(SIDES, (left, right), elbows, wrists, curl, thumbs, roll, lifts, (1, -1)):
            self.turn(side + 'Arm', 'x', arm[1] * way)
            self.turn(side + 'Arm', 'y', -arm[0])
            self.turn(side + 'Arm', 'z', -arm[2] * way)
            fore = self.pose[M + side + 'ForeArm']
            axis = (fore.tail - fore.head).normalized()
            if spin:
                head = fore.matrix.translation.copy()
                fore.matrix = Matrix.Translation(head) @ Matrix.Rotation(math.radians(spin * way), 4, axis) @ Matrix.Translation(-head) @ fore.matrix
                bpy.context.view_layer.update()
            self.turn(side + 'ForeArm', 'y', elbow)
            self.turn(side + 'ForeArm', 'x', lift * way)
            self.turn(side + 'Hand', 'y', wrist)
            for finger in FINGERS:
                for i in (1, 2, 3):
                    pb = self.pose.get(f'{M}{side}Hand{finger}{i}')
                    if pb:
                        self.bend(pb, bend)
            for i in (1, 2):
                pb = self.pose.get(f'{M}{side}HandThumb{i}')
                if pb:
                    self.bend(pb, thumb)
        if guard:
            self.guard(floor)
        for pb in self.pose:
            q = pb.rotation_quaternion.copy()
            if pb.name in self.last:
                q.make_compatible(self.last[pb.name])
            self.last[pb.name] = q
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=frame)
        root.keyframe_insert('location', frame=frame)
        for side, foot, toe in zip(SIDES, feet, toes):
            if side not in self.goals:
                continue
            goal, home, flat = self.goals[side]
            goal.location = home + Vector(foot)
            goal.rotation_quaternion = Quaternion((0, 1, 0), math.radians(toe)) @ flat
            goal.keyframe_insert('location', frame=frame)
            goal.keyframe_insert('rotation_quaternion', frame=frame)

    def bend(self, pb, degrees):
        """A finger joint closes about its own side axis, whichever way the bone lies."""
        if not degrees:
            return
        q = Quaternion((1, 0, 0), math.radians(degrees))
        pb.rotation_quaternion = pb.rotation_quaternion @ q
        bpy.context.view_layer.update()

    def clip(self, name, seconds, keys, loop=False, **blow):
        """keys: [(share of the clip, pose)]; a pose is the arguments of key(). blow: hit, done, end... for the table."""
        for o in self.movers():
            o.animation_data.action = bpy.data.actions.new(f'{name}-{o.name}')
        self.last.clear()
        frames = round(seconds * FPS)
        for share, p in keys:
            self.key(share * frames, **p)
        if loop and keys[-1][0] < 1:
            self.key(frames, **keys[0][1])
        floors = [(share * frames, p.get('floor', .01) if p.get('guard', True) else -9) for share, p in keys]
        rows = []
        for f in range(frames + 1):
            self.scene.frame_set(f)
            near = [fl for at, fl in floors if abs(at - f) <= max(2, frames * .08)]
            if not near or min(near) > -9:
                self.guard(min(near) if near else .01)
            rows.append({b.name: self.pose[b.name].matrix.copy() for b in self.bones})
        self.made.append((name, rows))
        if blow:
            self.table[name] = blow
        print('CLIP', name, frames + 1, 'frames')

    # ------------------------------------------------------------ writing
    def write(self, out, key, extras, texture=1024, quality=88, fingers=True, quantize=False, tolerance='0.0006'):
        if 'CAST_LOOK' in os.environ:                    # a look script goes on from the posed rig instead
            return
        order = []

        def walk(bone):
            order.append(bone)
            for child in bone.children:
                walk(child)

        for b in self.bones:
            if b.parent is None:
                walk(b)
        for pb in self.pose:
            for c in list(pb.constraints):
                pb.constraints.remove(c)
        for goal, *_ in self.goals.values():
            bpy.data.objects.remove(goal)
        for action in list(bpy.data.actions):
            bpy.data.actions.remove(action)
        rest = {b.name: (b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local.copy() for b in order}
        for name, rows in self.made:
            action = bpy.data.actions.new(name)
            self.rig.animation_data.action = action
            before = {}
            for f, row in enumerate(rows):
                for b in order:
                    if b.name.endswith(('_End', '4')):
                        continue
                    local = (row[b.parent.name].inverted() @ row[b.name]) if b.parent else row[b.name]
                    basis = rest[b.name].inverted() @ local
                    q = basis.to_quaternion()
                    if b.name in before:
                        q.make_compatible(before[b.name])
                    before[b.name] = q
                    self.pose[b.name].rotation_quaternion = q
                    self.pose[b.name].keyframe_insert('rotation_quaternion', frame=f)
                    if b.parent is None:
                        self.pose[b.name].location = basis.translation
                        self.pose[b.name].keyframe_insert('location', frame=f)
                    if b.name in getattr(self, 'scaled', ()):
                        self.pose[b.name].scale = basis.to_scale()
                        self.pose[b.name].keyframe_insert('scale', frame=f)
            action.use_fake_user = True
        self.rig.animation_data.action = None
        for pb in self.pose:
            pb.rotation_quaternion, pb.location = Quaternion(), Vector()
        for image in bpy.data.images:
            if image.size[0] > texture:
                image.scale(texture, texture)
        bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animation_mode='ACTIONS', export_force_sampling=True,
                                  export_image_format='JPEG', export_jpeg_quality=quality, export_apply=False, export_yup=True,
                                  export_attributes=True)
        data = open(out, 'rb').read()
        size = struct.unpack('<I', data[12:16])[0]
        gltf = json.loads(data[20:20 + size])
        for animation in gltf['animations']:
            def moving(name):
                # A small foe's fingers stay as they are: their turns would weigh more than its body.
                return not name.endswith(('_End', '4')) and (fingers or not any(f in name for f in (*FINGERS, 'Thumb')))
            keep = [c for c in animation['channels'] if c['target']['path'] == 'rotation' and moving(gltf['nodes'][c['target']['node']]['name'])
                    or c['target']['path'] == 'translation' and gltf['nodes'][c['target']['node']]['name'] in (M + 'Hips', 'Root')
                    or c['target']['path'] == 'scale' and gltf['nodes'][c['target']['node']]['name'] in getattr(self, 'scaled', ())]
            used = sorted({c['sampler'] for c in keep})
            animation['samplers'] = [animation['samplers'][i] for i in used]
            for c in keep:
                c['sampler'] = used.index(c['sampler'])
            animation['channels'] = keep
        gltf['scenes'][0]['extras'] = {key: {**extras, **({'blows': self.table} if self.table else {})}}
        text = json.dumps(gltf, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        tail = data[20 + size:]
        open(out, 'wb').write(struct.pack('<III', 0x46546C67, 2, 20 + len(text) + len(tail)) + struct.pack('<II', len(text), 0x4E4F534A) + text + tail)
        steps = [['weld'], ['resample', '--tolerance', tolerance], *([['quantize']] if quantize else []), ['prune', '--keep-attributes', 'true', '--keep-leaves', 'true']]
        for step, *more in steps:
            subprocess.run(f'npx --yes @gltf-transform/cli@4 {step} "{out}" "{out}" ' + ' '.join(more), shell=True, check=True)
        print('WROTE', out)


def but(p, **more):
    return {**p, **more}


def patch(fig, test, size=16, step=24):
    """The quietest square of the figure's texture whose mean colour passes `test(rgb)`: (u, v) of its middle and its
    half size in UV. A prop made here points its UVs there, so the body's one material draws it."""
    image = fig.texture()
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
    best = None
    for y in range(0, h - size, step):
        for x in range(0, w - size, step):
            square = pixels[y:y + size, x:x + size]
            mean = square.mean((0, 1))
            if test(mean):
                spread = float(square.std((0, 1)).sum())
                if best is None or spread < best[0]:
                    best = (spread, ((x + size / 2) / w, (y + size / 2) / h), size / w / 2)
    assert best, 'no patch of that colour'
    return best[1], best[2]


def prop(fig, name, build, bone, at, ahead, up=Vector((0, 0, 1))):
    """A prop made in bmesh by build(bm, uv_layer), its origin the grip and +Y along it, hung from `bone` at the
    world point `at` with +Y toward `ahead`. It draws with the body's material and starts hidden in the game."""
    import bmesh
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    build(bm, uv)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(fig.body.data.materials[0])
    o = bpy.data.objects.new(name, mesh)
    fig.scene.collection.objects.link(o)
    o.parent, o.parent_type, o.parent_bone = fig.rig, 'BONE', M + bone
    o.matrix_world = Matrix.Translation(at) @ Vector(ahead).normalized().to_track_quat('Y', 'Z').to_matrix().to_4x4()
    print('PROP', name, len(mesh.polygons), 'faces')
    return o


def paint(f, uv, centre, half):
    """Point every corner of face f at one quiet patch of colour."""
    for i, loop in enumerate(f.loops):
        loop[uv].uv = (centre[0] + half * .5 * math.cos(i * 2.1), centre[1] + half * .5 * math.sin(i * 2.1))


def gait(fig, name, seconds, stride, lift, lean, drop, swing, bob, sway, elbows, arms=(10, -18, 0), steps=16, **more):
    """A walk or run of planted feet: a foot on the ground moves back at one speed, so it cannot slide in the game."""
    keys = []
    for i in range(steps):
        t = i / steps
        feet, toes = [], []
        for phase in (0, .5):
            p = (t + phase) % 1
            if p < .5:
                x, z, toe = stride * (.5 - p * 2), 0, max(0, p - .38) / .12 * 22
            else:
                q = (p - .5) * 2
                s = q * q * (3 - 2 * q)
                x, z, toe = stride * (s - .5), lift * math.sin(math.pi * q) ** .8, 22 - 40 * q if q < .8 else -10 * (1 - q) / .2
            feet.append((x, 0, z))
            toes.append(toe)
        a = 2 * math.pi * t
        keys.append((t, dict(
            lean=lean + 2 * math.cos(2 * a), neck=-lean * .6 - 2 * math.cos(2 * a), twist=swing * .35 * math.cos(a), tilt=sway * math.sin(a),
            left=(arms[0] - swing * math.cos(a), arms[1], arms[2]), right=(arms[0] + swing * math.cos(a), arms[1], arms[2]),
            elbows=(elbows - 10 * math.cos(a), elbows + 10 * math.cos(a)),
            drop=drop + bob * math.cos(2 * a), at=(0, .015 * math.sin(a)), feet=feet, toes=toes, **more)))
    fig.clip(name, seconds, keys, loop=True)


def eye_marks(fig, test, ahead=.0, low=.0):
    """`_eyes`: 1 on the points of the face whose texture colour passes test(rgb), ahead of `ahead` and above `low`."""
    image = fig.texture()
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
    uv = fig.body.data.uv_layers.active.data
    mark = fig.body.data.attributes.new('_eyes', 'FLOAT', 'POINT')
    lit = set()
    for loop in fig.body.data.loops:
        u, v = uv[loop.index].uv
        if test(pixels[int(v % 1 * (h - 1)), int(u % 1 * (w - 1))]):
            lit.add(loop.vertex_index)
    count = 0
    for i, vert in enumerate(fig.body.data.vertices):
        p = fig.body.matrix_world @ vert.co
        on = float(i in lit and p.x > ahead and p.z > low)
        mark.data[i].value = on
        count += on
    print('EYES', int(count), 'points')


def heat_skin(body, rig, fill=True):
    """Weighs a body to a skeleton by Blender's bone heat; points it misses take their nearest neighbour's weights;
    then the weights are smoothed, limited to four bones a point and normalised."""
    from mathutils.kdtree import KDTree
    body.vertex_groups.clear()
    for mod in list(body.modifiers):
        if mod.type == 'ARMATURE':
            body.modifiers.remove(mod)
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    verts = body.data.vertices
    weighted = [v for v in verts if any(e.weight > .01 for e in v.groups)]
    if len(weighted) < len(verts) / 2:
        for group in body.vertex_groups:                  # what heat half found would pull on unrelated bones
            group.remove(range(len(verts)))
        nearest_skin(body, rig)
        weighted = list(verts)
    lonely = 0
    if fill and weighted:
        tree = KDTree(len(weighted))
        for i, v in enumerate(weighted):
            tree.insert(v.co, i)
        tree.balance()
        for v in verts:
            if not any(e.weight > .01 for e in v.groups):
                _, i, _ = tree.find(v.co)
                for e in weighted[i].groups:
                    body.vertex_groups[e.group].add([v.index], e.weight, 'REPLACE')
                lonely += 1
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=.6, repeat=3)
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    print('SKINNED', len(body.vertex_groups), 'bones,', lonely, 'points took a neighbour')


def nearest_skin(body, rig, soft=.04):
    """When bone heat finds no answer (closed stone shapes often): each point follows the bones nearest to it,
    sharing between two only within `soft` of the nearer, as stone blocks do."""
    from mathutils.geometry import intersect_point_line
    segs = []
    for b in rig.data.bones:
        head, tail = rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local
        segs.append((b.name, head, tail))
        if b.name not in body.vertex_groups:
            body.vertex_groups.new(name=b.name)
    for v in body.data.vertices:
        p = body.matrix_world @ v.co
        ds = []
        for name, head, tail in segs:
            q, t = intersect_point_line(p, head, tail)
            q = head if t < 0 else tail if t > 1 else q
            ds.append(((p - q).length, name))
        ds.sort()
        (d0, n0), (d1, n1) = ds[0], ds[1]
        share = max(0, 1 - (d1 - d0) / soft) * .5
        body.vertex_groups[n0].add([v.index], 1 - share, 'REPLACE')
        if share > 0:
            body.vertex_groups[n1].add([v.index], share, 'REPLACE')
    print('NEAREST SKIN: points follow their nearest bones')


def melt(body, triangles, voxel=.007):
    """Many thin overlapping shells become one closed skin; the texture follows by the nearest face."""
    source = body.copy()
    source.data = body.data.copy()
    bpy.context.scene.collection.objects.link(source)
    uv_name = body.data.uv_layers.active.name
    for mod in list(body.modifiers):
        body.modifiers.remove(mod)
    bpy.context.view_layer.objects.active = body
    m = body.modifiers.new('Melt', 'REMESH')
    m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', voxel, True
    bpy.ops.object.modifier_apply(modifier='Melt')
    t = body.modifiers.new('Thin', 'DECIMATE')
    t.ratio, t.use_collapse_triangulate = triangles / max(1, sum(len(p.vertices) - 2 for p in body.data.polygons)), True
    bpy.ops.object.modifier_apply(modifier='Thin')
    body.data.uv_layers.new(name=uv_name)
    d = body.modifiers.new('Paint', 'DATA_TRANSFER')
    d.object, d.use_loop_data, d.data_types_loops, d.loop_mapping = source, True, {'UV'}, 'POLYINTERP_NEAREST'
    bpy.ops.object.modifier_apply(modifier='Paint')
    if not body.data.materials:
        body.data.materials.append(source.data.materials[0])
    bpy.data.objects.remove(source)
    print('MELTED to', sum(len(p.vertices) - 2 for p in body.data.polygons), 'triangles')


class Rigged(Figure):
    """A figure whose skeleton is made here, not by Tripo: bones [(name, head, tail, parent)] in the figure's own
    units (looking down +X, 1 tall, feet on z = 0 after `normalise`). It is posed bone by bone: key(frame,
    turns={bone: (about x, about y, about z) in degrees, in the bone's own axes}, at=(dx, dy, dz) of the root)."""

    def __init__(self, source, name, triangles, bones, turn=0.0, prepare=None, melted=None, rigid=False):
        if isinstance(source, bpy.types.Object):          # a body built in this session (its groups name its bones)
            self.scene = bpy.context.scene
            self.scene.render.fps = FPS
            self.body = source
        else:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            self.scene = bpy.context.scene
            self.scene.render.fps = FPS
            bpy.ops.import_scene.gltf(filepath=source)
            for o in list(bpy.data.objects):
                if o.type != 'MESH' or o.name.startswith('Icosphere'):
                    bpy.data.objects.remove(o)
            for action in list(bpy.data.actions):
                bpy.data.actions.remove(action)
            self.body = next(o for o in bpy.data.objects if o.type == 'MESH')
        body = self.body
        body.parent = None
        if rigid != 'keep':                               # 'keep': the file's own groups already name its bones
            body.vertex_groups.clear()
        for mod in list(body.modifiers):
            body.modifiers.remove(mod)
        # Its own frame: turned to look down +X, feet on the ground, 1 tall.
        body.data.transform(body.matrix_world @ Matrix.Rotation(math.radians(turn), 4, 'Z'))
        body.matrix_world = Matrix()
        zs = [v.co.z for v in body.data.vertices]
        low, high = min(zs), max(zs)
        body.data.transform(Matrix.Scale(1 / (high - low), 4) @ Matrix.Translation((0, 0, -low)))
        body.name = body.data.name = name + 'Body'
        if melted:
            melt(body, melted)
        self.thin(triangles)
        if prepare:
            prepare(self)
        arm = bpy.data.armatures.new(name)
        self.rig = bpy.data.objects.new(name, arm)
        self.scene.collection.objects.link(self.rig)
        bpy.context.view_layer.objects.active = self.rig
        bpy.ops.object.mode_set(mode='EDIT')
        for bone, head, tail, parent in bones:
            b = arm.edit_bones.new(bone)
            b.head, b.tail = Vector(head), Vector(tail)
            if parent:
                b.parent = arm.edit_bones[parent]
        bpy.ops.object.mode_set(mode='OBJECT')
        self.bones, self.pose = self.rig.data.bones, self.rig.pose.bones
        if rigid:                                         # stone in blocks: each block on one bone, no soft bend
            body.parent = self.rig
            body.modifiers.new('Skin', 'ARMATURE').object = self.rig
            if rigid != 'keep':
                nearest_skin(body, self.rig, soft=.012)
        else:
            heat_skin(body, self.rig)
        for pb in self.pose:
            pb.rotation_mode = 'QUATERNION'
        self.legs, self.goals, self.made, self.table, self.last, self.scaled = False, {}, [], {}, {}, set()
        self.rig.animation_data_create()
        import builtins
        builtins.FIG = self

    def key(self, frame, turns=None, at=(0, 0, 0), scales=None):
        """scales: {bone: (across, along the bone, across)} grow a bone and all below it. turns: {bone: (about x, about y, about z)} in degrees about the WORLD axes through the bone's head, parents
        first: x is ahead (a turn about it rolls to the side), y to his left (+ tips the front down), z up (+ turns
        to his left). at: where the root moves."""
        for pb in self.pose:
            pb.rotation_quaternion, pb.location, pb.scale = Quaternion(), Vector(), Vector((1, 1, 1))
        root = self.pose[self.bones[0].name]
        # `at` is in the figure's own axes; a pose bone moves in its own, where the root's Y points up.
        root.location = self.bones[0].matrix_local.to_3x3().inverted() @ Vector(at)
        bpy.context.view_layer.update()
        turns = turns or {}
        for b in self.bones:                              # made parents first
            if b.name not in turns:
                continue
            pb = self.pose[b.name]
            head = pb.matrix.translation.copy()
            x, y, z = turns[b.name]
            spin = Matrix.Rotation(math.radians(z), 4, 'Z') @ Matrix.Rotation(math.radians(y), 4, 'Y') @ Matrix.Rotation(math.radians(x), 4, 'X')
            pb.matrix = Matrix.Translation(head) @ spin @ Matrix.Translation(-head) @ pb.matrix
            bpy.context.view_layer.update()
        # Sizes last, in each bone's own axes: turned first, a child never reads a parent's stretch as its own.
        for name, size in (scales or {}).items():
            self.pose[name].scale = Vector(size)
            self.scaled.add(name)
        bpy.context.view_layer.update()
        for pb in self.pose:
            q = pb.rotation_quaternion.copy()
            if pb.name in self.last:
                q.make_compatible(self.last[pb.name])
            self.last[pb.name] = q
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=frame)
            if pb.name in self.scaled:
                pb.keyframe_insert('scale', frame=frame)
        root.keyframe_insert('location', frame=frame)

    def guard(self, floor=.01):
        return

    def clip(self, name, seconds, keys, loop=False, **blow):
        self.rig.animation_data.action = bpy.data.actions.new(f'{name}-{self.rig.name}')
        self.last.clear()
        frames = round(seconds * FPS)
        for share, p in keys:
            self.key(share * frames, **p)
        if loop and keys[-1][0] < 1:
            self.key(frames, **keys[0][1])
        rows = []
        for f in range(frames + 1):
            self.scene.frame_set(f)
            rows.append({b.name: self.pose[b.name].matrix.copy() for b in self.bones})
        self.made.append((name, rows))
        if blow:
            self.table[name] = blow
        print('CLIP', name, frames + 1, 'frames')


def ruin_stone(fig, strength=1.0):
    """Warm, pinkish stone pixels keep their light and shade and lose their colour: the pale cool stone of the ruins.
    Moss, cloth, gold and eyes keep theirs (as tools/watcher.py does for the Watcher)."""
    image = fig.texture()
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = pixels[..., :3]
    top, low = rgb.max(-1), rgb.min(-1)
    sat = (top - low) / np.maximum(top, 1e-4)
    luma = rgb @ np.array([.3, .59, .11], dtype=np.float32)
    warm = (rgb[..., 0] >= rgb[..., 1] - .02) & (rgb[..., 2] >= rgb[..., 1] - .12)
    k = warm * np.clip((.45 - sat) / .12, 0, 1) * np.clip((luma - .2) / .1, 0, 1) * strength
    stone = (luma * 1.05)[..., None] * np.array([.97, .98, 1.0], dtype=np.float32)
    rgb[:] = rgb * (1 - k[..., None]) + np.clip(stone, 0, 1) * k[..., None]
    image.pixels[:] = pixels.ravel()
    image.update()
    print('STONE', round(float(k.mean()), 3), 'of the texture')


def calm(fig, factor=4, lift=None):
    """Big calm planes instead of speckle: the texture is shrunk and grown back smooth; lift(rgb) -> gain per pixel."""
    image = fig.texture()
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    small = pixels.reshape(h // factor, factor, w // factor, factor, 4).mean((1, 3))
    grown = np.repeat(np.repeat(small, factor, 0), factor, 1)
    for _ in range(2):                                    # soften the block edges the repeat leaves
        grown = (grown + np.roll(grown, 1, 0) + np.roll(grown, -1, 0) + np.roll(grown, 1, 1) + np.roll(grown, -1, 1)) / 5
    if lift:
        grown[..., :3] *= lift(grown[..., :3])[..., None]
    image.pixels[:] = np.clip(grown, 0, 1).ravel()
    image.update()
    print('CALM texture, 1 in', factor)

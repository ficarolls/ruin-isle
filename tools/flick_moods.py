"""Draws public/flick/<mood>.webp: Flick in each of his moods, 160 px, on nothing, for the lines he says (a caption
shows his mood; on Tavi's belt nobody sees his face). Runs inside Blender 5.1 on the built public/flick.glb:

  blender -b -P tools/flick_moods.py -- public/flick.glb public/flick

He is drawn as the game draws him: unlit fire from white-gold at his heart (`_heat`) to deep orange at his ends,
blue at the edges when Sad, his face's own pieces as they are, and a soft glow round him.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
MOODS = {'Idle': .25, 'Laugh': .25, 'Angry': .5, 'Scared': .25, 'Sad': .25, 'Proud': .25}
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=SOURCE)
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = bpy.data.objects['FlickBody']
bpy.data.objects.remove(bpy.data.objects['FlickAura'])


def fire(cool):
    """His fire as an emission: the texture's swirls, coloured by heat; the face's pieces keep their own colours."""
    m = body.data.materials[0]
    nt = m.node_tree
    tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    heat = nt.nodes.new('ShaderNodeAttribute')
    heat.attribute_name = '_HEAT'                         # the importer keeps the file's upper case
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (.42, .38, 1.2, 1) if cool else (1, .25, .02, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 1.0, (1, .93, .7, 1)
    mid = ramp.color_ramp.elements.new(.72)
    mid.color = (1, .62, .14, 1)
    nt.links.new(heat.outputs['Fac'], ramp.inputs['Fac'])
    glow = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(ramp.outputs['Color'], glow.inputs['Color'])
    glow.inputs['Strength'].default_value = 1.6
    plain = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(tex.outputs['Color'], plain.inputs['Color'])
    plain.inputs['Strength'].default_value = 1.0
    face = nt.nodes.new('ShaderNodeMath')
    face.operation = 'LESS_THAN'
    face.inputs[1].default_value = -.5
    nt.links.new(heat.outputs['Fac'], face.inputs[0])
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(face.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(glow.outputs['Emission'], mix.inputs[1])
    nt.links.new(plain.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])


scene.render.engine = 'BLENDER_EEVEE'
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 320
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('w')
scene.world.color = (0, 0, 0)
# A soft glow round him, as the game's bloom gives it.
scene.use_nodes = True
tree = scene.compositing_node_group if hasattr(scene, 'compositing_node_group') else scene.node_tree
if tree is None:
    tree = bpy.data.node_groups.new('Glow', 'CompositorNodeTree')
    scene.compositing_node_group = tree
for n in list(tree.nodes):
    tree.nodes.remove(n)
rl = tree.nodes.new('CompositorNodeRLayers')
glare = tree.nodes.new('CompositorNodeGlare')
for key, value in (('glare_type', 'FOG_GLOW'), ('quality', 'HIGH'), ('size', 7), ('threshold', .6)):
    try:
        setattr(glare, key, value)
    except (AttributeError, TypeError):
        pass
composite = tree.nodes.new('CompositorNodeComposite') if hasattr(bpy.types, 'CompositorNodeComposite') else tree.nodes.new('NodeGroupOutput')
try:
    tree.links.new(rl.outputs['Image'], glare.inputs['Image'])
    tree.links.new(glare.outputs[0], composite.inputs[0])
except (KeyError, IndexError):
    pass

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = 'ORTHO'
a = math.radians(28)                                     # a front quarter: his face and his outline both read
for mood, share in MOODS.items():
    for m in body.data.materials:
        m.use_nodes = True
    fire(mood == 'Sad')
    action = bpy.data.actions.get(mood)
    rig.animation_data_create()
    rig.animation_data.action = action
    start, end = action.frame_range
    scene.frame_set(round(start + (end - start) * share))
    dg = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(dg)
    pts = [ev.matrix_world @ v.co for v in ev.to_mesh().vertices]
    ev.to_mesh_clear()
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    middle, size = (lo + hi) / 2, max(hi - lo)
    cam.data.ortho_scale = size * 1.22
    # glTF is y up: he looks down -X... the importer turns him back to Blender's z up, looking down +X.
    cam.location = middle + Vector((math.cos(a), math.sin(a), .18)) * size * 3
    cam.rotation_euler = (math.radians(84), 0, a + math.radians(90))
    path = os.path.join(OUT, f'{mood.lower()}.png')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('DREW', mood, path)

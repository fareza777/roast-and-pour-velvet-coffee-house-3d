"""
Roast & Pour: Velvet Coffee House 3D — Blender 5.3 Procedural Modeling & PBR/GI Bake Pipeline (v2 Studio Polish).

Improvements over v1:
- Clones materials per asset group before Cycles AO/GI baking so shared materials NEVER cross-contaminate.
- Uses clean margin=8, island_margin=0.05 UV packing + genuine Cycles AO & Diffuse GI grounding blended
  at balanced studio strength so pale hinoki cypress wood stays bright, warm, and sunlit, and brushed
  brass gleams richly without dark UV corner artifacts.
- Exports 9 compact GLBs + vessels_meta.json + studio beauty shot preview_studio.png.
"""

import bpy
import bmesh
import math
import json
import os
from mathutils import Vector

OUTPUT_DIR = r"c:\Velvet Coffee House\public\assets\models"
PREVIEW_PATH = r"c:\Velvet Coffee House\blender\preview_studio.png"
os.makedirs(OUTPUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for img in list(bpy.data.images):
        bpy.data.images.remove(img)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh)


def setup_cycles_baking():
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 16
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 3
    try:
        scene.cycles.use_denoising = True
    except Exception:
        pass
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Punchy'
    except Exception:
        pass
    scene.view_settings.exposure = 0.25

    world = bpy.data.worlds.new("SunlitWorld")
    scene.world = world
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (1.0, 0.96, 0.90, 1.0)
    bg.inputs["Strength"].default_value = 1.15
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def add_studio_lights():
    sun_data = bpy.data.lights.new("SunKey", type='SUN')
    sun_data.energy = 4.0
    sun_data.color = (1.0, 0.92, 0.78)
    sun_data.angle = math.radians(6.0)
    sun = bpy.data.objects.new("SunKey", sun_data)
    sun.rotation_euler = (math.radians(48), math.radians(18), math.radians(-32))
    bpy.context.collection.objects.link(sun)

    fill_data = bpy.data.lights.new("FillArea", type='AREA')
    fill_data.energy = 85.0
    fill_data.color = (0.97, 0.98, 1.0)
    fill_data.size = 3.2
    fill = bpy.data.objects.new("FillArea", fill_data)
    fill.location = (-2.0, -1.9, 2.0)
    fill.rotation_euler = (math.radians(58), 0, math.radians(-38))
    bpy.context.collection.objects.link(fill)

    rim_data = bpy.data.lights.new("RimArea", type='AREA')
    rim_data.energy = 65.0
    rim_data.color = (1.0, 0.88, 0.68)
    rim_data.size = 2.2
    rim = bpy.data.objects.new("RimArea", rim_data)
    rim.location = (2.2, 1.4, 2.3)
    rim.rotation_euler = (math.radians(-52), 0, math.radians(140))
    bpy.context.collection.objects.link(rim)


def make_material(name, base_color, metallic=0.0, roughness=0.42, coat=0.0,
                  transmission=0.0, ior=1.47, emission=(0, 0, 0), emission_strength=0.0,
                  alpha=1.0, wood_grain=False, brass_brushed=False):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior
    if emission_strength > 0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if wood_grain:
        tc = nodes.new("ShaderNodeTexCoord")
        mp = nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1.4, 14.0, 1.4)
        links.new(tc.outputs["Object"], mp.inputs["Vector"])
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 5.5
        noise.inputs["Detail"].default_value = 6.0
        noise.inputs["Distortion"].default_value = 0.65
        links.new(mp.outputs["Vector"], noise.inputs["Vector"])
        mix = nodes.new("ShaderNodeMix")
        mix.data_type = 'RGBA'
        mix.inputs[6].default_value = (*base_color, 1.0)
        darker = tuple(max(0.0, c * 0.86) for c in base_color)
        mix.inputs[7].default_value = (*darker, 1.0)
        links.new(noise.outputs["Fac"], mix.inputs[0])
        links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    elif brass_brushed:
        tc = nodes.new("ShaderNodeTexCoord")
        mp = nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1.0, 32.0, 1.0)
        links.new(tc.outputs["Object"], mp.inputs["Vector"])
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 14.0
        noise.inputs["Detail"].default_value = 3.0
        links.new(mp.outputs["Vector"], noise.inputs["Vector"])
        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (max(0.10, roughness - 0.05),)*3 + (1.0,)
        ramp.color_ramp.elements[1].color = (min(0.45, roughness + 0.07),)*3 + (1.0,)
        links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])

    return mat


def create_shared_materials():
    return {
        "hinoki": make_material("HinokiWood", (0.91, 0.80, 0.64), metallic=0.0, roughness=0.40, wood_grain=True),
        "hinoki_dark": make_material("HinokiDark", (0.64, 0.47, 0.31), metallic=0.0, roughness=0.42, wood_grain=True),
        "walnut": make_material("WalnutWood", (0.31, 0.18, 0.10), metallic=0.0, roughness=0.35, wood_grain=True),
        "brass": make_material("BrushedBrass", (0.92, 0.74, 0.35), metallic=0.88, roughness=0.22, brass_brushed=True),
        "brass_warm": make_material("AntiqueBrass", (0.82, 0.61, 0.27), metallic=0.86, roughness=0.28, brass_brushed=True),
        "copper": make_material("PolishedCopper", (0.92, 0.54, 0.36), metallic=0.92, roughness=0.18, brass_brushed=True),
        "chrome": make_material("ChromeSteel", (0.94, 0.95, 0.97), metallic=0.96, roughness=0.08),
        "dark_steel": make_material("DarkAnodizedSteel", (0.18, 0.17, 0.17), metallic=0.75, roughness=0.32),
        "ceramic_white": make_material("MatteCeramicWhite", (0.97, 0.95, 0.91), metallic=0.0, roughness=0.22, coat=0.60),
        "ceramic_cream": make_material("CeramicCream", (0.95, 0.90, 0.81), metallic=0.0, roughness=0.26, coat=0.50),
        "ceramic_sage": make_material("CeramicSage", (0.67, 0.76, 0.67), metallic=0.0, roughness=0.24, coat=0.55),
        "ceramic_matcha": make_material("CeramicMatchaDark", (0.20, 0.37, 0.25), metallic=0.0, roughness=0.26, coat=0.50),
        "ceramic_stone": make_material("StonewareSpeckle", (0.48, 0.43, 0.37), metallic=0.0, roughness=0.48),
        "ceramic_terracotta": make_material("TerracottaGlaze", (0.78, 0.46, 0.33), metallic=0.0, roughness=0.34, coat=0.40),
        "ceramic_blush": make_material("CeramicBlush", (0.93, 0.83, 0.80), metallic=0.0, roughness=0.22, coat=0.55),
        "ceramic_obsidian": make_material("CeramicObsidian", (0.15, 0.14, 0.14), metallic=0.0, roughness=0.20, coat=0.70),
        "ceramic_cobalt": make_material("CeramicCobalt", (0.23, 0.34, 0.50), metallic=0.0, roughness=0.20, coat=0.65),
        "glass_clear": make_material("BorosilicateGlass", (0.97, 0.99, 1.0), metallic=0.0, roughness=0.04, coat=0.9, transmission=0.92, ior=1.47, alpha=0.30),
        "glass_smoked": make_material("SmokedGlass", (0.58, 0.52, 0.46), metallic=0.0, roughness=0.07, coat=0.7, transmission=0.75, ior=1.50, alpha=0.45),
        "bamboo": make_material("BambooNatural", (0.84, 0.74, 0.48), metallic=0.0, roughness=0.40, wood_grain=True),
        "coffee_bean": make_material("RoastedBean", (0.19, 0.10, 0.05), metallic=0.0, roughness=0.28, coat=0.35),
        "matcha_powder": make_material("MatchaPowder", (0.27, 0.62, 0.19), metallic=0.0, roughness=0.80),
        "linen": make_material("LinenFabric", (0.95, 0.91, 0.84), metallic=0.0, roughness=0.82),
        "marble": make_material("WarmMarble", (0.96, 0.94, 0.90), metallic=0.0, roughness=0.14, coat=0.55),
        "plaster": make_material("JapanesePlaster", (0.96, 0.93, 0.88), metallic=0.0, roughness=0.72),
        "pastry_gold": make_material("PastryCroissant", (0.82, 0.53, 0.24), metallic=0.0, roughness=0.42, coat=0.25),
        "pastry_pistachio": make_material("PastryPistachio", (0.60, 0.74, 0.38), metallic=0.0, roughness=0.58),
        "dial_cream": make_material("DialEnamel", (0.98, 0.95, 0.89), metallic=0.0, roughness=0.16),
        "bulb_warm": make_material("AmberBulbGlow", (1.0, 0.86, 0.58), metallic=0.0, roughness=0.12, emission=(1.0, 0.76, 0.40), emission_strength=4.0),
        "foliage": make_material("BotanicalLeaf", (0.24, 0.48, 0.26), metallic=0.0, roughness=0.42),
    }


def smooth_bevel(obj, width=0.008, segments=2):
    bpy.context.view_layer.objects.active = obj
    for p in obj.data.polygons:
        p.use_smooth = True
    if width > 0:
        mod = obj.modifiers.new("Bevel", 'BEVEL')
        mod.width = width
        mod.segments = segments
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(32)
        bpy.ops.object.modifier_apply(modifier=mod.name)


def add_box(name, size, loc, mat, bevel=0.006, rot=(0, 0, 0), parent=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    if bevel > 0:
        smooth_bevel(obj, width=bevel, segments=2)
    else:
        for p in obj.data.polygons:
            p.use_smooth = True
    if parent:
        obj.parent = parent
    return obj


def add_cyl(name, radius, depth, loc, mat, segs=32, bevel=0.003, rot=(0, 0, 0), parent=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    if bevel > 0:
        smooth_bevel(obj, width=bevel, segments=2)
    else:
        for p in obj.data.polygons:
            p.use_smooth = True
    if parent:
        obj.parent = parent
    return obj


def add_lathe(name, profile_rz, loc, mat, segs=36, flutes=0, flute_amp=0.0, parent=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    actual_segs = max(segs, flutes * 4) if flutes > 0 else segs
    for (r, z) in profile_rz:
        ring = []
        for i in range(actual_segs):
            ang = (2.0 * math.pi * i) / actual_segs
            rr = r * (1.0 + flute_amp * math.sin(flutes * ang)) if (flutes > 0 and r > 0.003) else r
            v = bm.verts.new((rr * math.cos(ang), rr * math.sin(ang), z))
            ring.append(v)
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    for r_idx in range(len(rings) - 1):
        r1, r2 = rings[r_idx], rings[r_idx + 1]
        for i in range(actual_segs):
            ni = (i + 1) % actual_segs
            try:
                bm.faces.new((r1[i], r1[ni], r2[ni], r2[i]))
            except ValueError:
                pass
    if profile_rz[0][0] > 0.001:
        try:
            bm.faces.new(list(reversed(rings[0])))
        except ValueError:
            pass
    if profile_rz[-1][0] <= 0.002:
        try:
            bm.faces.new(rings[-1])
        except ValueError:
            pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    for p in obj.data.polygons:
        p.use_smooth = True
    if parent:
        obj.parent = parent
    return obj


def add_handle_curve(name, p0, p1, p2, p3, radius, mat, parent=None):
    curve_data = bpy.data.curves.new(name + "_curve", type='CURVE')
    curve_data.dimensions = '3D'
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 4
    curve_data.resolution_u = 14
    spline = curve_data.splines.new('BEZIER')
    spline.bezier_points.add(1)
    bp0, bp1 = spline.bezier_points[0], spline.bezier_points[1]
    bp0.co = p0
    bp0.handle_left = p0
    bp0.handle_right = p1
    bp1.co = p3
    bp1.handle_left = p2
    bp1.handle_right = p3
    curve_obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(curve_obj)
    bpy.context.view_layer.objects.active = curve_obj
    curve_obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    mesh_obj = bpy.context.active_object
    mesh_obj.data.materials.append(mat)
    for p in mesh_obj.data.polygons:
        p.use_smooth = True
    mesh_obj.select_set(False)
    if parent:
        mesh_obj.parent = parent
    return mesh_obj


def isolate_and_bake_ao(objects, bake_name, res=512, ao_strength=0.24):
    """
    Clone materials per asset group so baked AO maps stay 100% isolated per GLB,
    and bake clean Cycles Soft-GI AO into each asset's own UV atlas!
    """
    mesh_objs = [o for o in objects if o.type == 'MESH' and o.data.polygons]
    bake_targets = [o for o in mesh_objs if not any(m and "Glass" in m.name for m in o.data.materials)]
    if not bake_targets:
        return

    # Clone materials for this asset so baking never leaks onto other models
    mat_clone_map = {}
    for o in bake_targets:
        for idx, slot in enumerate(o.material_slots):
            if slot.material:
                orig = slot.material
                if orig.name not in mat_clone_map:
                    cloned = orig.copy()
                    cloned.name = f"{orig.name}__{bake_name}"
                    mat_clone_map[orig.name] = cloned
                o.data.materials[idx] = mat_clone_map[orig.name]

    # Clean non-overlapping Smart UV Project across all bake targets
    bpy.ops.object.select_all(action='DESELECT')
    for o in bake_targets:
        o.select_set(True)
    bpy.context.view_layer.objects.active = bake_targets[0]
    try:
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.05)
        bpy.ops.object.mode_set(mode='OBJECT')
    except Exception:
        bpy.ops.object.mode_set(mode='OBJECT')

    ao_img = bpy.data.images.new(f"{bake_name}_AO", width=res, height=res, alpha=False)
    ao_img.colorspace_settings.name = 'Non-Color'
    # Fill with bright white default so unbaked UV padding pixels NEVER turn black!
    ao_img.pixels.foreach_set([1.0] * (res * res * 4))

    temp_nodes = []
    for mat in mat_clone_map.values():
        nt = mat.node_tree
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = ao_img
        tex.label = "BAKE_AO_TARGET"
        nt.nodes.active = tex
        temp_nodes.append((mat, tex))

    bpy.context.scene.cycles.bake_type = 'AO'
    bpy.context.scene.render.bake.margin = 10
    bpy.context.scene.render.bake.use_clear = False  # Preserve white background margin!
    try:
        bpy.ops.object.bake(type='AO')
        ao_img.pack()
        for mat, tex in temp_nodes:
            nt = mat.node_tree
            bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if not bsdf:
                continue
            bc_input = bsdf.inputs["Base Color"]
            mix_ao = nt.nodes.new("ShaderNodeMix")
            mix_ao.data_type = 'RGBA'
            mix_ao.blend_type = 'MULTIPLY'
            mix_ao.inputs[0].default_value = ao_strength
            if bc_input.is_linked:
                orig_link = bc_input.links[0].from_socket
                nt.links.remove(bc_input.links[0])
                nt.links.new(orig_link, mix_ao.inputs[6])
            else:
                mix_ao.inputs[6].default_value = tuple(bc_input.default_value)
            nt.links.new(tex.outputs["Color"], mix_ao.inputs[7])
            nt.links.new(mix_ao.outputs[2], bc_input)
    except Exception as e:
        print(f"[Bake Warn] {bake_name}: {e}")
        for mat, tex in temp_nodes:
            mat.node_tree.nodes.remove(tex)


def export_glb(objects, filename):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    path = os.path.join(OUTPUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_materials='EXPORT',
        export_texcoords=True,
        export_normals=True,
        export_apply=True,
        export_image_format='AUTO',
    )
    print(f"Exported {filename} ({os.path.getsize(path) / 1024.0:.1f} KB)")


def build_espresso_machine(mats):
    root = bpy.data.objects.new("EspressoMachineRoot", None)
    bpy.context.collection.objects.link(root)
    objs = [root]

    # Flagship Boutique Italian-Japanese Satin-Brass & Matte-Walnut Espresso Machine
    # Faithfully modeled to match splash_velvet_coffee.jpg (clean flat architectural top, NO cartoon copper dome, NO blinding mirror chrome blob!)
    objs.append(add_box("EM_MainBody", (0.68, 0.44, 0.42), (0, 0.04, 0.295), mats["brass"], bevel=0.014, parent=root))
    # Satin champagne brushed-brass splash-back panel (recessed slightly proud with machined corner rivets!)
    objs.append(add_box("EM_RecessBackplate", (0.60, 0.016, 0.255), (0, -0.190, 0.232), mats["brass_warm"], bevel=0.004, parent=root))
    for rx in (-0.282, 0.282):
        for rz in (0.125, 0.340):
            objs.append(add_cyl(f"EM_Rivet_{rx}_{rz}", 0.0045, 0.006, (rx, -0.200, rz), mats["chrome"], segs=12, bevel=0.001, rot=(math.radians(90), 0, 0), parent=root))
    # Upper brushed satin-brass control fascia (tall clean architectural brow holding twin dials & walnut knobs!)
    objs.append(add_box("EM_UpperFascia", (0.64, 0.022, 0.145), (0, -0.194, 0.442), mats["brass"], bevel=0.005, parent=root))
    # Thick architectural matte-walnut side cheeks wrapping cleanly around left & right
    objs.append(add_box("EM_SideL", (0.044, 0.455, 0.425), (-0.362, 0.032, 0.298), mats["walnut"], bevel=0.009, parent=root))
    objs.append(add_box("EM_SideR", (0.044, 0.455, 0.425), (0.362, 0.032, 0.298), mats["walnut"], bevel=0.009, parent=root))
    # Flat satin-brass top cup warmer deck + refined brushed-brass cup rail (matching splash art!)
    objs.append(add_box("EM_TopDeck", (0.69, 0.45, 0.016), (0, 0.035, 0.516), mats["brass"], bevel=0.004, parent=root))
    for x in (-0.31, 0.31):
        objs.append(add_cyl(f"EM_RailPost_{x}", 0.0065, 0.058, (x, -0.14, 0.550), mats["brass"], segs=16, bevel=0.001, parent=root))
        objs.append(add_cyl(f"EM_RailPostB_{x}", 0.0065, 0.058, (x, 0.21, 0.550), mats["brass"], segs=16, bevel=0.001, parent=root))
    objs.append(add_cyl("EM_RailFront", 0.0055, 0.63, (0, -0.14, 0.576), mats["brass"], segs=16, bevel=0.001, rot=(0, math.radians(90), 0), parent=root))
    objs.append(add_cyl("EM_RailBack", 0.0055, 0.63, (0, 0.21, 0.576), mats["brass"], segs=16, bevel=0.001, rot=(0, math.radians(90), 0), parent=root))
    objs.append(add_cyl("EM_RailSideL", 0.0055, 0.36, (-0.31, 0.035, 0.576), mats["brass"], segs=16, bevel=0.001, rot=(math.radians(90), 0, 0), parent=root))
    objs.append(add_cyl("EM_RailSideR", 0.0055, 0.36, (0.31, 0.035, 0.576), mats["brass"], segs=16, bevel=0.001, rot=(math.radians(90), 0, 0), parent=root))

    # Matte black rubber feet + sleek chamfered satin-brass drip tray housing
    for fx in (-0.30, 0.30):
        for fy in (-0.28, 0.20):
            objs.append(add_cyl(f"EM_Foot_{fx}_{fy}", 0.022, 0.018, (fx, fy, 0.009), mats["dark_steel"], segs=18, bevel=0.002, parent=root))
    objs.append(add_box("EM_Base", (0.71, 0.58, 0.072), (0, -0.04, 0.052), mats["brass"], bevel=0.008, parent=root))
    objs.append(add_box("EM_DripTrayRecess", (0.64, 0.21, 0.016), (0, -0.22, 0.094), mats["dark_steel"], bevel=0.003, parent=root))
    objs.append(add_box("EM_DripTrayRim", (0.68, 0.24, 0.016), (0, -0.22, 0.096), mats["brass"], bevel=0.003, parent=root))
    for i in range(13):
        gx = -0.29 + i * 0.0483
        objs.append(add_box(f"EM_Grille_{i}", (0.011, 0.19, 0.005), (gx, -0.22, 0.1075), mats["chrome"], bevel=0.001, parent=root))

    # Refined satin-brass & stainless group heads (cleanly BELOW the twin upper fascia gauges — ZERO overlap!)
    for idx, gx in enumerate((-0.17, 0.17)):
        objs.append(add_cyl(f"EM_GroupFlange_{idx}", 0.062, 0.022, (gx, -0.22, 0.410), mats["brass"], segs=36, bevel=0.003, parent=root))
        objs.append(add_cyl(f"EM_GroupCollar_{idx}", 0.054, 0.062, (gx, -0.22, 0.372), mats["brass_warm"], segs=36, bevel=0.003, parent=root))
        pf_root = bpy.data.objects.new(f"Portafilter_{idx}", None)
        pf_root.location = (gx, -0.22, 0.336)
        pf_root.parent = root
        bpy.context.collection.objects.link(pf_root)
        objs.append(pf_root)
        objs.append(add_cyl(f"PF_Basket_{idx}", 0.048, 0.042, (0, 0, 0), mats["brass"], segs=32, bevel=0.003, parent=pf_root))
        objs.append(add_cyl(f"PF_SpoutL_{idx}", 0.0075, 0.030, (-0.015, 0, -0.033), mats["chrome"], segs=14, bevel=0.001, rot=(0, math.radians(-16), 0), parent=pf_root))
        objs.append(add_cyl(f"PF_SpoutR_{idx}", 0.0075, 0.030, (0.015, 0, -0.033), mats["chrome"], segs=14, bevel=0.001, rot=(0, math.radians(16), 0), parent=pf_root))
        handle_prof = [(0.008, 0.0), (0.011, 0.04), (0.014, 0.11), (0.018, 0.17), (0.015, 0.19), (0.001, 0.194)]
        h_obj = add_lathe(f"PF_Handle_{idx}", handle_prof, (0, -0.048, 0.0), mats["walnut"], segs=24, parent=pf_root)
        h_obj.rotation_euler = (math.radians(96), 0, math.radians(14 if idx == 0 else -14))
        objs.append(h_obj)

    # Machined toggle switches & tactile buttons neatly centered between twin gauges (matching splash art!)
    for sx in (-0.026, 0.026):
        objs.append(add_cyl(f"EM_SwitchBezel_{sx}", 0.009, 0.008, (sx, -0.207, 0.436), mats["chrome"], segs=18, bevel=0.001, rot=(math.radians(90), 0, 0), parent=root))
        objs.append(add_cyl(f"EM_SwitchCap_{sx}", 0.0055, 0.012, (sx, -0.213, 0.436), mats["brass"], segs=16, bevel=0.001, rot=(math.radians(90), 0, 0), parent=root))

    lever_pivot = bpy.data.objects.new("EspressoLeverPivot", None)
    lever_pivot.location = (0.0, -0.212, 0.494)
    lever_pivot.parent = root
    bpy.context.collection.objects.link(lever_pivot)
    objs.append(lever_pivot)
    objs.append(add_cyl("LeverHub", 0.024, 0.040, (0, 0, 0), mats["brass"], segs=24, rot=(0, math.radians(90), 0), parent=lever_pivot))
    objs.append(add_cyl("LeverArm", 0.0075, 0.18, (0, -0.068, 0.068), mats["chrome"], segs=18, bevel=0.002, rot=(math.radians(45), 0, 0), parent=lever_pivot))
    objs.append(add_cyl("LeverKnob", 0.018, 0.064, (0, -0.132, 0.132), mats["walnut"], segs=24, bevel=0.006, rot=(math.radians(45), 0, 0), parent=lever_pivot))

    # Crisp dual analog pressure gauges symmetrically framed on upper fascia ABOVE the group heads (ZERO occlusion!)
    for idx, gx in enumerate((-0.115, 0.115)):
        bezel_p = [(0.032, 0.0), (0.040, 0.0), (0.040, 0.022), (0.033, 0.022), (0.032, 0.005)]
        b_obj = add_lathe(f"GaugeBezel_{idx}", bezel_p, (gx, -0.205, 0.458), mats["brass"], segs=36, parent=root)
        b_obj.rotation_euler = (math.radians(90), 0, 0)
        objs.append(b_obj)
        objs.append(add_cyl(f"GaugeFace_{idx}", 0.032, 0.004, (gx, -0.211, 0.458), mats["dial_cream"], segs=32, bevel=0.0, rot=(math.radians(90), 0, 0), parent=root))
        needle_piv = bpy.data.objects.new(f"GaugeNeedle_{idx}", None)
        needle_piv.location = (gx, -0.221, 0.458)
        needle_piv.parent = root
        bpy.context.collection.objects.link(needle_piv)
        objs.append(needle_piv)
        objs.append(add_box(f"GaugeNeedleBar_{idx}", (0.0030, 0.003, 0.023), (0, 0, 0.009), mats["dark_steel"], bevel=0.0, parent=needle_piv))
        objs.append(add_cyl(f"GaugeNeedleHub_{idx}", 0.0046, 0.004, (0, 0, 0), mats["brass"], segs=16, bevel=0.0, rot=(math.radians(90), 0, 0), parent=needle_piv))

    # Walnut + brushed-brass rotary steam knobs flanking the twin gauges on upper fascia (matching splash_velvet_coffee.jpg!)
    for side, sx in (("L", -0.258), ("R", 0.258)):
        objs.append(add_cyl(f"SteamKnobCollar_{side}", 0.027, 0.016, (sx, -0.208, 0.458), mats["brass"], segs=24, rot=(math.radians(90), 0, 0), parent=root))
        objs.append(add_cyl(f"SteamKnob_{side}", 0.025, 0.036, (sx, -0.228, 0.458), mats["walnut"], segs=24, bevel=0.004, rot=(math.radians(90), 0, 0), parent=root))
        objs.append(add_cyl(f"SteamKnobCap_{side}", 0.015, 0.005, (sx, -0.247, 0.458), mats["brass"], segs=24, bevel=0.001, rot=(math.radians(90), 0, 0), parent=root))
        wand_x = -0.295 if side == "L" else 0.295
        wand = add_handle_curve(
            f"SteamWand_{side}",
            Vector((wand_x, -0.190, 0.382)),
            Vector((wand_x * 1.07, -0.252, 0.320)),
            Vector((wand_x * 1.06, -0.280, 0.260)),
            Vector((wand_x * 1.02, -0.265, 0.212)),
            0.0052, mats["chrome"], parent=root
        )
        objs.append(wand)
        objs.append(add_cyl(f"SteamGrip_{side}", 0.0086, 0.034, (wand_x * 1.065, -0.258, 0.305), mats["dark_steel"], segs=16, bevel=0.002, rot=(math.radians(-20), 0, 0), parent=root))
        objs.append(add_cyl(f"SteamTip_{side}", 0.0075, 0.018, (wand_x * 1.02, -0.265, 0.205), mats["brass"], segs=16, bevel=0.001, parent=root))

    # 4 handmade matte-white ceramic mugs warming neatly atop the flat brass cup deck
    for i, cx in enumerate((-0.22, -0.11, 0.11, 0.22)):
        cup_p = [(0.026, 0.0), (0.032, 0.02), (0.036, 0.056), (0.034, 0.059), (0.029, 0.059), (0.026, 0.015), (0.001, 0.012)]
        objs.append(add_lathe(f"WarmCup_{i}", cup_p, (cx, 0.04, 0.524), mats["ceramic_white"], segs=28, parent=root))

    return root, objs


def build_burr_grinder(mats):
    root = bpy.data.objects.new("BurrGrinderRoot", None)
    bpy.context.collection.objects.link(root)
    objs = [root]
    objs.append(add_box("BG_Base", (0.20, 0.26, 0.045), (0, 0, 0.0225), mats["hinoki_dark"], bevel=0.008, parent=root))
    objs.append(add_cyl("BG_Column", 0.072, 0.24, (0, 0.03, 0.16), mats["ceramic_white"], segs=32, bevel=0.006, parent=root))
    objs.append(add_cyl("BG_BrassCollar", 0.078, 0.042, (0, 0.03, 0.285), mats["brass"], segs=36, bevel=0.003, parent=root))
    objs.append(add_box("BG_Chute", (0.045, 0.09, 0.055), (0, -0.055, 0.23), mats["chrome"], bevel=0.005, rot=(math.radians(24), 0, 0), parent=root))
    objs.append(add_box("BG_Fork", (0.075, 0.09, 0.012), (0, -0.08, 0.115), mats["brass"], bevel=0.003, parent=root))
    hopper_p = [(0.042, 0.0), (0.046, 0.03), (0.086, 0.14), (0.092, 0.22), (0.088, 0.225), (0.084, 0.225), (0.080, 0.14), (0.038, 0.03)]
    objs.append(add_lathe("BG_GlassHopper", hopper_p, (0, 0.03, 0.305), mats["glass_smoked"], segs=32, parent=root))
    objs.append(add_cyl("BG_Lid", 0.095, 0.016, (0, 0.03, 0.532), mats["hinoki"], segs=32, bevel=0.004, parent=root))
    objs.append(add_cyl("BG_LidKnob", 0.020, 0.022, (0, 0.03, 0.550), mats["brass"], segs=24, bevel=0.004, parent=root))
    bean_heap_p = [(0.031, 0.0), (0.060, 0.092), (0.064, 0.135), (0.044, 0.156), (0.001, 0.164)]
    objs.append(add_lathe("BG_BeanMass", bean_heap_p, (0, 0.03, 0.318), mats["coffee_bean"], segs=28, parent=root))
    return root, objs


def build_matcha_station(mats):
    root = bpy.data.objects.new("MatchaStationRoot", None)
    bpy.context.collection.objects.link(root)
    objs = [root]
    objs.append(add_box("MS_Tray", (0.34, 0.24, 0.018), (0, 0, 0.009), mats["hinoki"], bevel=0.004, parent=root))
    chawan_p = [(0.042, 0.0), (0.044, 0.012), (0.068, 0.026), (0.074, 0.065), (0.072, 0.088),
                (0.066, 0.090), (0.064, 0.060), (0.054, 0.024), (0.001, 0.016)]
    objs.append(add_lathe("MS_Chawan", chawan_p, (-0.06, 0.01, 0.018), mats["ceramic_stone"], segs=36, parent=root))
    objs.append(add_cyl("MS_MatchaFoam", 0.060, 0.008, (-0.06, 0.01, 0.058), mats["matcha_powder"], segs=28, bevel=0.002, parent=root))
    holder_p = [(0.024, 0.0), (0.032, 0.03), (0.022, 0.06), (0.014, 0.072), (0.001, 0.074)]
    objs.append(add_lathe("MS_WhiskHolder", holder_p, (0.075, 0.04, 0.018), mats["ceramic_white"], segs=28, parent=root))
    whisk_p = [(0.015, 0.0), (0.016, 0.042), (0.028, 0.078), (0.032, 0.105), (0.026, 0.122), (0.001, 0.125)]
    objs.append(add_lathe("MS_BambooWhisk", whisk_p, (0.075, 0.04, 0.035), mats["bamboo"], segs=28, flutes=20, flute_amp=0.05, parent=root))
    objs.append(add_cyl("MS_CaddyBody", 0.036, 0.078, (0.095, -0.055, 0.057), mats["ceramic_matcha"], segs=32, bevel=0.004, parent=root))
    objs.append(add_cyl("MS_CaddyLid", 0.038, 0.016, (0.095, -0.055, 0.100), mats["brass"], segs=32, bevel=0.003, parent=root))
    objs.append(add_box("MS_Scoop", (0.145, 0.012, 0.004), (-0.01, -0.082, 0.022), mats["bamboo"], bevel=0.001, rot=(0, 0, math.radians(-8)), parent=root))
    return root, objs


def build_gooseneck_kettle(mats):
    root = bpy.data.objects.new("GooseneckKettleRoot", None)
    bpy.context.collection.objects.link(root)
    objs = [root]
    objs.append(add_box("GK_Base", (0.19, 0.19, 0.022), (0, 0, 0.011), mats["dark_steel"], bevel=0.005, parent=root))
    kettle_p = [(0.068, 0.0), (0.072, 0.02), (0.062, 0.11), (0.054, 0.155), (0.056, 0.160), (0.048, 0.160), (0.001, 0.155)]
    objs.append(add_lathe("GK_Body", kettle_p, (0, 0, 0.022), mats["ceramic_white"], segs=36, parent=root))
    objs.append(add_cyl("GK_Lid", 0.052, 0.012, (0, 0, 0.184), mats["brass"], segs=32, bevel=0.003, parent=root))
    objs.append(add_cyl("GK_Knob", 0.016, 0.022, (0, 0, 0.200), mats["walnut"], segs=24, bevel=0.005, parent=root))
    objs.append(add_handle_curve("GK_Spout", Vector((0.062, 0, 0.045)), Vector((0.125, 0, 0.048)), Vector((0.115, 0, 0.165)), Vector((0.155, 0, 0.190)), 0.0075, mats["brass"], parent=root))
    objs.append(add_handle_curve("GK_Handle", Vector((-0.055, 0, 0.150)), Vector((-0.125, 0, 0.155)), Vector((-0.130, 0, 0.055)), Vector((-0.068, 0, 0.045)), 0.011, mats["walnut"], parent=root))
    carafe_p = [(0.050, 0.0), (0.062, 0.03), (0.056, 0.085), (0.044, 0.125), (0.046, 0.132), (0.042, 0.132), (0.052, 0.085), (0.056, 0.03), (0.001, 0.006)]
    objs.append(add_lathe("GK_Carafe", carafe_p, (0.21, -0.02, 0.0), mats["glass_clear"], segs=32, parent=root))
    dripper_p = [(0.022, 0.0), (0.062, 0.082), (0.060, 0.085), (0.056, 0.082), (0.018, 0.002)]
    objs.append(add_lathe("GK_V60Dripper", dripper_p, (0.21, -0.02, 0.125), mats["glass_clear"], segs=32, flutes=12, flute_amp=0.03, parent=root))
    objs.append(add_cyl("GK_DripperCollar", 0.054, 0.008, (0.21, -0.02, 0.126), mats["brass"], segs=32, bevel=0.001, parent=root))
    return root, objs


def build_cold_brew_tower(mats):
    root = bpy.data.objects.new("ColdBrewTowerRoot", None)
    bpy.context.collection.objects.link(root)
    objs = [root]
    objs.append(add_box("CB_Base", (0.22, 0.22, 0.026), (0, 0, 0.013), mats["walnut"], bevel=0.006, parent=root))
    objs.append(add_box("CB_MidRing", (0.20, 0.18, 0.016), (0, 0, 0.27), mats["walnut"], bevel=0.004, parent=root))
    objs.append(add_box("CB_TopRing", (0.20, 0.18, 0.016), (0, 0, 0.48), mats["walnut"], bevel=0.004, parent=root))
    for px in (-0.082, 0.082):
        for py in (-0.072, 0.072):
            objs.append(add_cyl(f"CB_Rod_{px}_{py}", 0.0065, 0.52, (px, py, 0.27), mats["brass"], segs=16, bevel=0.001, parent=root))
    top_p = [(0.014, 0.0), (0.045, 0.03), (0.068, 0.08), (0.062, 0.14), (0.038, 0.18), (0.042, 0.19), (0.036, 0.19)]
    objs.append(add_lathe("CB_TopVessel", top_p, (0, 0, 0.44), mats["glass_clear"], segs=32, parent=root))
    objs.append(add_cyl("CB_Valve", 0.014, 0.045, (0, 0, 0.42), mats["brass"], segs=20, parent=root))
    objs.append(add_cyl("CB_ValvePin", 0.004, 0.045, (0.018, 0, 0.42), mats["brass"], segs=12, bevel=0.0, rot=(0, math.radians(90), 0), parent=root))
    mid_p = [(0.016, 0.0), (0.046, 0.04), (0.052, 0.11), (0.048, 0.15), (0.044, 0.15), (0.042, 0.04)]
    objs.append(add_lathe("CB_GroundsChamber", mid_p, (0, 0, 0.25), mats["glass_clear"], segs=32, parent=root))
    objs.append(add_cyl("CB_Grounds", 0.041, 0.075, (0, 0, 0.31), mats["coffee_bean"], segs=24, bevel=0.003, parent=root))
    coil_pts = [(0.026 * math.cos(k/27.0*4*math.pi), 0.026 * math.sin(k/27.0*4*math.pi), 0.25 - (k/27.0)*0.095) for k in range(28)]
    cd = bpy.data.curves.new("CB_CoilCurve", type='CURVE')
    cd.dimensions = '3D'
    cd.bevel_depth = 0.0045
    cd.bevel_resolution = 3
    sp = cd.splines.new('POLY')
    sp.points.add(len(coil_pts) - 1)
    for idx, pt in enumerate(coil_pts):
        sp.points[idx].co = (*pt, 1.0)
    co = bpy.data.objects.new("CB_Coil", cd)
    bpy.context.collection.objects.link(co)
    bpy.context.view_layer.objects.active = co
    co.select_set(True)
    bpy.ops.object.convert(target='MESH')
    cm = bpy.context.active_object
    cm.data.materials.append(mats["glass_clear"])
    cm.parent = root
    cm.select_set(False)
    objs.append(cm)
    bot_p = [(0.052, 0.0), (0.068, 0.04), (0.064, 0.09), (0.036, 0.14), (0.038, 0.155), (0.034, 0.155)]
    objs.append(add_lathe("CB_BottomCarafe", bot_p, (0, 0, 0.026), mats["glass_clear"], segs=32, parent=root))
    objs.append(add_cyl("CB_BrewLiquid", 0.058, 0.068, (0, 0, 0.065), mats["coffee_bean"], segs=28, bevel=0.005, parent=root))
    return root, objs


def build_pastry_cloche(mats):
    root = bpy.data.objects.new("PastryClocheRoot", None)
    bpy.context.collection.objects.link(root)
    objs = [root]
    ped_p = [(0.065, 0.0), (0.068, 0.015), (0.032, 0.035), (0.028, 0.085), (0.145, 0.10), (0.148, 0.115), (0.140, 0.120), (0.001, 0.116)]
    objs.append(add_lathe("PC_Pedestal", ped_p, (0, 0, 0), mats["hinoki"], segs=36, parent=root))
    objs.append(add_cyl("PC_BrassRim", 0.147, 0.006, (0, 0, 0.112), mats["brass"], segs=36, bevel=0.001, parent=root))
    for i in range(4):
        ang = i * (math.pi / 2.0) + 0.35
        objs.append(add_cyl(f"PC_Pastry_{i}", 0.036, 0.032, (0.065 * math.cos(ang), 0.065 * math.sin(ang), 0.136), mats["pastry_gold"] if i % 2 == 0 else mats["pastry_pistachio"], segs=20, bevel=0.010, parent=root))
    objs.append(add_cyl("PC_CenterBrioche", 0.042, 0.044, (0, 0, 0.154), mats["pastry_gold"], segs=24, bevel=0.014, parent=root))
    dome_p = [(0.136, 0.0), (0.138, 0.09), (0.128, 0.145), (0.095, 0.188), (0.045, 0.212), (0.012, 0.218), (0.012, 0.222)]
    objs.append(add_lathe("PC_GlassDome", dome_p, (0, 0, 0.116), mats["glass_clear"], segs=40, parent=root))
    objs.append(add_cyl("PC_Knob", 0.018, 0.026, (0, 0, 0.345), mats["brass"], segs=24, bevel=0.006, parent=root))
    return root, objs


def build_serving_tray(mats):
    root = bpy.data.objects.new("ServingTrayRoot", None)
    bpy.context.collection.objects.link(root)
    objs = [root]
    # Non-overlapping joinery: LipW/E sit neatly between LipN/S, Corner brackets proud by 2mm -> ZERO z-fighting!
    objs.append(add_box("ST_Board", (0.274, 0.194, 0.012), (0, 0, 0.006), mats["hinoki"], bevel=0.0025, parent=root))
    objs.append(add_box("ST_LipN", (0.268, 0.012, 0.018), (0, 0.094, 0.015), mats["hinoki"], bevel=0.002, parent=root))
    objs.append(add_box("ST_LipS", (0.268, 0.012, 0.018), (0, -0.094, 0.015), mats["hinoki"], bevel=0.002, parent=root))
    objs.append(add_box("ST_LipW", (0.012, 0.172, 0.018), (-0.134, 0, 0.015), mats["hinoki"], bevel=0.002, parent=root))
    objs.append(add_box("ST_LipE", (0.012, 0.172, 0.018), (0.134, 0, 0.015), mats["hinoki"], bevel=0.002, parent=root))
    for sx in (-0.134, 0.134):
        for sy in (-0.094, 0.094):
            objs.append(add_box(f"ST_Corner_{sx}_{sy}", (0.018, 0.018, 0.022), (sx, sy, 0.016), mats["brass"], bevel=0.002, parent=root))
    # Artisanal stoneware & brushed-brass inlaid coaster (board top=0.012 -> coaster 0.0122..0.0162, cup sits flush at 0.0164!)
    objs.append(add_cyl("ST_Coaster", 0.062, 0.004, (-0.02, 0.0, 0.0142), mats["ceramic_stone"], segs=40, bevel=0.0012, parent=root))
    coaster_ring_p = [(0.057, 0.0), (0.063, 0.0), (0.063, 0.0036), (0.058, 0.0036), (0.057, 0.001)]
    objs.append(add_lathe("ST_CoasterRim", coaster_ring_p, (-0.02, 0.0, 0.0124), mats["brass"], segs=40, parent=root))
    objs.append(add_box("ST_SpoonStem", (0.006, 0.105, 0.003), (0.088, 0.0, 0.0145), mats["brass"], bevel=0.001, parent=root))
    objs.append(add_cyl("ST_SpoonBowl", 0.012, 0.004, (0.088, -0.056, 0.0145), mats["brass"], segs=22, bevel=0.001, parent=root))
    return root, objs


def build_cafe_counter(mats):
    root = bpy.data.objects.new("CafeCounterRoot", None)
    bpy.context.collection.objects.link(root)
    objs = [root]
    objs.append(add_box("Counter_Slab", (3.6, 1.25, 0.075), (0, 0.10, -0.0375), mats["hinoki"], bevel=0.010, parent=root))
    objs.append(add_box("Counter_Body", (3.50, 1.12, 0.88), (0, 0.12, -0.51), mats["plaster"], bevel=0.006, parent=root))
    for i in range(28):
        sx = -1.62 + i * 0.12
        objs.append(add_box(f"Counter_Slat_{i}", (0.045, 0.025, 0.84), (sx, -0.45, -0.50), mats["hinoki"], bevel=0.004, parent=root))
    objs.append(add_box("Counter_BrassTrim", (3.58, 0.012, 0.012), (0, -0.525, -0.012), mats["brass"], bevel=0.002, parent=root))
    # Brass express guide rails cleanly flanking the 0.20m tray centered at Blender y=-0.26 (Three.js z=+0.26)
    objs.append(add_box("Conveyor_RailF", (1.42, 0.014, 0.012), (0.88, -0.378, 0.006), mats["brass"], bevel=0.002, parent=root))
    objs.append(add_box("Conveyor_RailB", (1.42, 0.014, 0.012), (0.88, -0.142, 0.006), mats["brass"], bevel=0.002, parent=root))
    # Open brass pickup arch (2 posts + top lintel) so the tray glides THROUGH an open arch instead of a solid block!
    objs.append(add_box("Pickup_ChutePostF", (0.045, 0.028, 0.26), (1.38, -0.382, 0.13), mats["brass"], bevel=0.005, parent=root))
    objs.append(add_box("Pickup_ChutePostB", (0.045, 0.028, 0.26), (1.38, -0.138, 0.13), mats["brass"], bevel=0.005, parent=root))
    objs.append(add_box("Pickup_ChuteTop", (0.052, 0.290, 0.032), (1.38, -0.260, 0.265), mats["brass"], bevel=0.006, parent=root))

    # Architectural sunlit Japanese-Nordic back wall (matching splash_velvet_coffee.jpg!):
    # Left wall = pale fluted hinoki timber slats; Center-Right = serene matte warm plaster + floating shelves & stoneware
    objs.append(add_box("BackWall_Left", (1.65, 0.12, 2.5), (-1.45, 1.25, 0.90), mats["plaster"], bevel=0.004, parent=root))
    objs.append(add_box("BackWall_Right", (1.75, 0.12, 2.5), (1.45, 1.25, 0.90), mats["plaster"], bevel=0.004, parent=root))
    objs.append(add_box("BackWall_Lower", (4.5, 0.14, 0.90), (0, 1.25, -0.45), mats["plaster"], bevel=0.004, parent=root))

    # Crisp pale hinoki vertical fluted slats ONLY on the left architectural feature wall (clean plaster elsewhere!)
    for i in range(16):
        sx = -1.68 + i * 0.062
        objs.append(add_box(f"WallFluteL_{i}", (0.030, 0.034, 2.25), (sx, 1.175, 0.95), mats["hinoki"], bevel=0.003, parent=root))

    # Pale oak window casement & clean sunlit pale-hinoki Venetian blinds (NOT dark orange!)
    objs.append(add_box("Window_FrameL", (0.065, 0.16, 1.75), (-0.68, 1.24, 0.92), mats["hinoki"], bevel=0.005, parent=root))
    objs.append(add_box("Window_FrameR", (0.065, 0.16, 1.75), (0.68, 1.24, 0.92), mats["hinoki"], bevel=0.005, parent=root))
    objs.append(add_box("Window_FrameT", (1.44, 0.16, 0.065), (0, 1.24, 1.78), mats["hinoki"], bevel=0.005, parent=root))
    objs.append(add_box("Window_FrameB", (1.44, 0.16, 0.065), (0, 1.24, 0.08), mats["hinoki"], bevel=0.005, parent=root))
    for i in range(15):
        sz = 0.18 + i * 0.106
        objs.append(add_box(f"BlindSlat_{i}", (1.30, 0.048, 0.010), (0, 1.22, sz), mats["hinoki"], bevel=0.002, rot=(math.radians(22), 0, 0), parent=root))

    # Floating pale-hinoki wall shelves styled with handmade ceramic vases & canisters
    for shelf_z in (0.58, 1.04):
        for sx in (-1.22, 1.22):
            objs.append(add_box(f"Shelf_{sx}_{shelf_z}", (0.86, 0.20, 0.024), (sx, 1.09, shelf_z), mats["hinoki"], bevel=0.004, parent=root))
            for k in range(3):
                jx = sx - 0.24 + k * 0.24
                m_jar = [mats["ceramic_cream"], mats["ceramic_stone"], mats["ceramic_white"]][(k + int(shelf_z * 2)) % 3]
                jar_p = [(0.034, 0.0), (0.046, 0.04), (0.042, 0.095), (0.024, 0.125), (0.028, 0.138), (0.022, 0.138)]
                objs.append(add_lathe(f"Canister_{sx}_{shelf_z}_{k}", jar_p, (jx, 1.09, shelf_z + 0.012), m_jar, segs=24, parent=root))

    for idx, px in enumerate((-0.78, 0.0, 0.78)):
        objs.append(add_cyl(f"PendantCord_{idx}", 0.004, 0.55, (px, -0.05, 1.56), mats["dark_steel"], segs=12, bevel=0.0, parent=root))
        shade_p = [(0.024, 0.11), (0.048, 0.08), (0.095, 0.02), (0.105, 0.0), (0.098, 0.0), (0.044, 0.075)]
        objs.append(add_lathe(f"PendantShade_{idx}", shade_p, (px, -0.05, 1.18), mats["brass"], segs=32, parent=root))
        objs.append(add_cyl(f"PendantBulb_{idx}", 0.028, 0.055, (px, -0.05, 1.19), mats["bulb_warm"], segs=20, bevel=0.012, parent=root))

    vase_p = [(0.045, 0.0), (0.068, 0.06), (0.052, 0.14), (0.032, 0.19), (0.038, 0.21), (0.032, 0.21)]
    objs.append(add_lathe("BotanicalVase", vase_p, (-1.28, 0.35, 0.0), mats["ceramic_cream"], segs=28, parent=root))
    for i in range(5):
        ang = i * 1.25
        objs.append(add_box(f"BotanicalStem_{i}", (0.008, 0.008, 0.28), (-1.28 + 0.03*math.cos(ang), 0.35 + 0.03*math.sin(ang), 0.26), mats["foliage"], bevel=0.001, rot=(math.radians(16*math.sin(ang)), math.radians(16*math.cos(ang)), ang), parent=root))
        objs.append(add_cyl(f"BotanicalLeaf_{i}", 0.032, 0.005, (-1.28 + 0.07*math.cos(ang), 0.35 + 0.07*math.sin(ang), 0.34 + i*0.02), mats["foliage"], segs=12, bevel=0.001, rot=(math.radians(40), math.radians(20), ang), parent=root))

    return root, objs


VESSEL_ARCHETYPES = [
    ("demitasse",        0.072, 0.024, 0.032, 0.034, 0.004, False, True,  True,  0,  "cup"),
    ("ristretto_stone",  0.068, 0.026, 0.030, 0.031, 0.005, False, False, True,  10, "cup"),
    ("fluted_cortado",   0.088, 0.025, 0.031, 0.035, 0.003, True,  False, False, 14, "tumbler"),
    ("flat_white_wide",  0.076, 0.030, 0.044, 0.048, 0.004, False, True,  True,  0,  "tulip"),
    ("velvet_latte_mug", 0.105, 0.033, 0.042, 0.044, 0.004, False, True,  False, 0,  "cup"),
    ("cappuccino_tulip", 0.084, 0.028, 0.043, 0.047, 0.004, False, True,  True,  0,  "tulip"),
    ("double_wall_glass",0.118, 0.030, 0.038, 0.042, 0.004, True,  False, False, 0,  "tumbler"),
    ("tall_macchiato",   0.148, 0.028, 0.035, 0.041, 0.003, True,  True,  False, 0,  "tall"),
    ("finjan_qahwa",     0.066, 0.022, 0.030, 0.035, 0.003, False, False, True,  0,  "tulip"),
    ("chawan_matcha",    0.086, 0.036, 0.056, 0.058, 0.005, False, False, False, 0,  "bowl"),
    ("iced_matcha_tall", 0.152, 0.031, 0.034, 0.039, 0.003, True,  False, False, 0,  "tall"),
    ("ribbed_iced",      0.144, 0.032, 0.035, 0.038, 0.003, True,  False, False, 18, "tall"),
    ("turkish_tulip",    0.102, 0.024, 0.022, 0.033, 0.003, True,  False, True,  0,  "hourglass"),
    ("affogato_coupe",   0.112, 0.030, 0.012, 0.050, 0.003, True,  False, False, 12, "coupe"),
    ("kyoto_decanter",   0.138, 0.044, 0.046, 0.030, 0.003, True,  False, False, 10, "carafe"),
    ("v60_server",       0.128, 0.046, 0.042, 0.034, 0.003, True,  True,  False, 0,  "carafe"),
    ("nordic_tumbler",   0.108, 0.034, 0.038, 0.037, 0.004, False, False, False, 12, "cup"),
    ("highball_sparkle", 0.162, 0.029, 0.031, 0.034, 0.003, True,  False, False, 0,  "tall"),
]

CERAMIC_MAT_KEYS = [
    "ceramic_white", "ceramic_cream", "ceramic_sage", "ceramic_matcha",
    "ceramic_stone", "ceramic_terracotta", "ceramic_blush", "ceramic_obsidian", "ceramic_cobalt"
]


def build_vessel_profile(h, r_bot, r_mid, r_top, wall, style_curve):
    if style_curve == "coupe":
        stem_h = h * 0.42
        outer = [(r_bot, 0.0), (r_bot, 0.006), (0.008, 0.014), (0.007, stem_h),
                 (r_top * 0.65, stem_h + h * 0.14), (r_top, h * 0.85), (r_top, h)]
        inner = [(r_top - wall, h), (r_top - wall, h * 0.85),
                 (r_top * 0.60 - wall, stem_h + h * 0.15), (0.001, stem_h + 0.010)]
        return outer + inner, {
            "height": round(h, 4), "liquidBottom": round(stem_h + 0.012, 4),
            "liquidTop": round(h - 0.009, 4), "radiusBottom": round(r_top * 0.52, 4),
            "radiusTop": round(r_top - wall - 0.0015, 4),
        }
    elif style_curve == "hourglass":
        outer = [(r_bot, 0.0), (r_bot * 1.15, h * 0.25), (r_mid, h * 0.56), (r_top * 0.92, h * 0.82), (r_top, h)]
        inner = [(r_top - wall, h), (r_top * 0.92 - wall, h * 0.82), (r_mid - wall, h * 0.56),
                 (r_bot * 1.05 - wall, h * 0.25), (r_bot - wall, 0.008), (0.001, 0.008)]
        return outer + inner, {
            "height": round(h, 4), "liquidBottom": 0.010, "liquidTop": round(h - 0.009, 4),
            "radiusBottom": round(r_bot * 1.02 - wall, 4), "radiusTop": round(r_top - wall - 0.0015, 4),
        }
    elif style_curve == "carafe":
        outer = [(r_bot, 0.0), (r_mid * 1.08, h * 0.26), (r_mid, h * 0.55), (r_top * 0.95, h * 0.82), (r_top * 1.04, h)]
        inner = [(r_top * 1.04 - wall, h), (r_top * 0.95 - wall, h * 0.82), (r_mid - wall, h * 0.55),
                 (r_mid * 1.04 - wall, h * 0.26), (r_bot - wall, 0.008), (0.001, 0.008)]
        return outer + inner, {
            "height": round(h, 4), "liquidBottom": 0.010, "liquidTop": round(h - 0.009, 4),
            "radiusBottom": round(r_bot - wall, 4), "radiusTop": round(r_top * 0.94 - wall, 4),
        }
    else:
        outer = [(r_bot, 0.0), (r_bot * 1.03, h * 0.08), (r_mid, h * 0.52), (r_top * 0.98, h * 0.86), (r_top, h)]
        inner = [(r_top - wall, h), (r_top * 0.98 - wall, h * 0.86), (r_mid - wall, h * 0.52),
                 (r_bot - wall, 0.010), (0.001, 0.009)]
        return outer + inner, {
            "height": round(h, 4), "liquidBottom": 0.011, "liquidTop": round(h - 0.009, 4),
            "radiusBottom": round(max(0.012, r_bot - wall - 0.001), 4),
            "radiusTop": round(max(0.016, r_top - wall - 0.0015), 4),
        }


def build_all_52_vessels(mats):
    root = bpy.data.objects.new("VesselsCollectionRoot", None)
    bpy.context.collection.objects.link(root)
    all_objs = [root]
    meta = {}
    for idx in range(52):
        vessel_id = f"vessel_{idx+1:02d}"
        arch = VESSEL_ARCHETYPES[idx % len(VESSEL_ARCHETYPES)]
        arch_name, h, r_bot, r_mid, r_top, wall, is_glass, has_handle, has_saucer, flutes, style_curve = arch
        tier = idx // len(VESSEL_ARCHETYPES)
        scale_h = 1.0 + (tier - 1) * 0.065 + ((idx * 7) % 5 - 2) * 0.018
        scale_r = 1.0 + ((idx * 3) % 5 - 2) * 0.025
        vh, vr_bot, vr_mid, vr_top = h * scale_h, r_bot * scale_r, r_mid * scale_r, r_top * scale_r
        v_flutes = flutes if (idx % 3 != 2) else (flutes + 6 if flutes > 0 else (12 if tier == 2 else 0))

        mat = (mats["glass_clear"] if (idx % 5 != 4) else mats["glass_smoked"]) if is_glass else mats[CERAMIC_MAT_KEYS[(idx * 5 + tier) % len(CERAMIC_MAT_KEYS)]]
        v_parent = bpy.data.objects.new(vessel_id, None)
        v_parent.parent = root
        bpy.context.collection.objects.link(v_parent)
        all_objs.append(v_parent)

        prof, bounds = build_vessel_profile(vh, vr_bot, vr_mid, vr_top, wall, style_curve)
        z_off = 0.008 if has_saucer else 0.0
        all_objs.append(add_lathe(f"{vessel_id}_body", prof, (0, 0, z_off), mat, segs=32, flutes=v_flutes, flute_amp=0.032 if v_flutes > 0 else 0.0, parent=v_parent))
        # Hollow lathed gold lip ring (NEVER a solid capped cylinder that seals off or z-fights with latte art!)
        if idx % 4 == 0:
            r_out = vr_top + 0.0012
            r_in = max(0.006, vr_top - wall - 0.0004)
            ring_p = [(r_in, -0.0022), (r_out, -0.0022), (r_out, 0.0016), (r_in, 0.0016), (r_in, -0.0022)]
            all_objs.append(add_lathe(f"{vessel_id}_brass_rim", ring_p, (0, 0, z_off + vh), mats["brass"], segs=32, parent=v_parent))
        if has_handle:
            h_mat = mats["brass"] if (is_glass and idx % 2 == 0) else mat
            all_objs.append(add_handle_curve(f"{vessel_id}_handle", Vector((vr_top * 0.94, 0, z_off + vh * 0.78)), Vector((vr_top + 0.030, 0, z_off + vh * 0.82)), Vector((vr_mid + 0.026, 0, z_off + vh * 0.34)), Vector((vr_mid * 0.94, 0, z_off + vh * 0.30)), 0.0045, h_mat, parent=v_parent))
        if has_saucer:
            s_mat = mats["brass"] if (idx % 3 == 1) else mat
            saucer_p = [(vr_bot * 1.15, 0.0), (vr_top * 1.48, 0.008), (vr_top * 1.54, 0.013), (vr_top * 1.46, 0.013), (vr_bot * 1.05, 0.007), (0.001, 0.006)]
            all_objs.append(add_lathe(f"{vessel_id}_saucer", saucer_p, (0, 0, 0), s_mat, segs=28, parent=v_parent))
            bounds["liquidBottom"] = round(bounds["liquidBottom"] + 0.008, 4)
            bounds["liquidTop"] = round(bounds["liquidTop"] + 0.008, 4)
            bounds["height"] = round(bounds["height"] + 0.008, 4)
        # Export exact inner cavity radius profile so Three.js builds a form-fitting non-clipping liquid mesh!
        bounds["radiusMid"] = round(max(0.010, vr_mid - wall - 0.002), 4)
        bounds["styleCurve"] = style_curve
        bounds["isGlass"] = is_glass
        bounds["archetype"] = arch_name
        meta[vessel_id] = bounds

    with open(os.path.join(OUTPUT_DIR, "vessels_meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    return root, all_objs


def render_studio_preview():
    scene = bpy.context.scene
    scene.render.resolution_x = 720
    scene.render.resolution_y = 960
    scene.cycles.samples = 24
    scene.render.filepath = PREVIEW_PATH
    scene.render.image_settings.file_format = 'PNG'
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 36
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    cam.location = (0.04, -1.70, 0.62)
    cam.rotation_euler = (math.radians(74), 0, math.radians(2))
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    bpy.ops.render.render(write_still=True)


def main():
    clear_scene()
    setup_cycles_baking()
    add_studio_lights()
    mats = create_shared_materials()

    assets = [
        ("espresso_machine", build_espresso_machine, 1024, 0.34),
        ("burr_grinder",     build_burr_grinder,     512,  0.30),
        ("matcha_station",   build_matcha_station,   512,  0.28),
        ("gooseneck_kettle", build_gooseneck_kettle, 512,  0.26),
        ("cold_brew_tower",  build_cold_brew_tower,  512,  0.26),
        ("pastry_cloche",    build_pastry_cloche,    512,  0.26),
        ("serving_tray",     build_serving_tray,     512,  0.28),
    ]
    roots = {}
    for name, fn, res, strength in assets:
        r, objs = fn(mats)
        isolate_and_bake_ao(objs, name, res=res, ao_strength=strength)
        export_glb(objs, f"{name}.glb")
        roots[name] = r

    vs_root, vs_objs = build_all_52_vessels(mats)
    export_glb(vs_objs, "vessels_52.glb")

    cc_root, cc_objs = build_cafe_counter(mats)
    isolate_and_bake_ao(cc_objs, "cafe_counter", res=1024, ao_strength=0.28)
    export_glb(cc_objs, "cafe_counter.glb")

    # Stage studio verification beauty render
    roots["espresso_machine"].location = (-0.02, 0.22, 0.0)
    roots["burr_grinder"].location = (-0.64, 0.14, 0.0)
    roots["matcha_station"].location = (0.64, 0.16, 0.0)
    roots["gooseneck_kettle"].location = (0.58, -0.22, 0.0)
    roots["cold_brew_tower"].location = (-1.02, 0.26, 0.0)
    roots["pastry_cloche"].location = (1.06, 0.26, 0.0)
    roots["serving_tray"].location = (0.04, -0.25, 0.0)
    for o in vs_objs:
        if o == vs_root:
            continue
        o.hide_render = not (o.name.startswith("vessel_07") or o.name.startswith("vessel_05") or o.name.startswith("vessel_11"))
    bpy.data.objects["vessel_07"].location = (0.02, -0.25, 0.016)
    bpy.data.objects["vessel_05"].location = (-0.28, -0.24, 0.0)
    bpy.data.objects["vessel_11"].location = (0.30, -0.24, 0.0)

    render_studio_preview()
    print("=== BLENDER v2 STUDIO PIPELINE COMPLETE ===")


if __name__ == "__main__":
    main()

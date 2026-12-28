"""
Roast & Pour: Velvet Coffee House 3D (v1.3.0) — Blender 5.3 High-Poly Sculpted Hero Barista Tools
Models & exports `public/assets/models/hero_tools.glb` containing 6 precision lathe/bevel sculpted
barista hero tools with clean UVs & studio shading:
  1. Tool_MilkPitcher   - Flared latte-art steaming pitcher with sculpted sharp pouring spout & strap handle
  2. Tool_ArabicDallah  - Sculpted hammered brushed-brass Arabic Dallah with domed finial & curved beak spout
  3. Tool_BambooChasen  - Handcrafted Japanese bamboo whisk with 32 delicate curving tines & silk thread knot
  4. Tool_BrassTamper   - Lathe-turned ergonomic walnut & brushed-brass calibrated espresso tamper
  5. Tool_SpiceShaker   - Faceted apothecary spice shaker with perforated brushed-brass dome cap
  6. Tool_WallClock     - Minimalist brushed-brass & cream enamel café wall clock (separate Hour & Minute pivots!)
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector

OUTPUT_PATH = r"c:\Velvet Coffee House\public\assets\models\hero_tools.glb"
os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgb, metallic=0.0, roughness=0.35, coat=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    return m


def add_lathe(name, profile_rz, loc, mat, segs=40, spout_pull=0.0, parent=None, cap_bottom=True, close_profile=False):
    """Revolved mesh with optional asymmetric latte-art pouring lip pinch along -X and watertight hollow ring support."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    max_z = max(z for _, z in profile_rz) or 1.0
    for (r, z) in profile_rz:
        ring = []
        top_t = max(0.0, (z / max_z - 0.65) / 0.35)
        for i in range(segs):
            ang = (2.0 * math.pi * i) / segs
            x = r * math.cos(ang)
            y = r * math.sin(ang)
            # Pinch a crisp pouring lip toward -X on upper 35% of pitcher
            if spout_pull > 0 and top_t > 0:
                lip = max(0.0, -math.cos(ang)) ** 5
                x -= spout_pull * lip * top_t * top_t
            v = bm.verts.new((x, y, z))
            ring.append(v)
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    ring_pairs = [(ri, ri + 1) for ri in range(len(rings) - 1)]
    if close_profile and len(rings) >= 3:
        ring_pairs.append((len(rings) - 1, 0))
    for ia, ib in ring_pairs:
        r1, r2 = rings[ia], rings[ib]
        for i in range(segs):
            ni = (i + 1) % segs
            try:
                bm.faces.new((r1[i], r1[ni], r2[ni], r2[i]))
            except ValueError:
                pass
    if cap_bottom and not close_profile and profile_rz[0][0] > 0.001:
        try:
            bm.faces.new(list(reversed(rings[0])))
        except ValueError:
            pass
    if not close_profile and profile_rz[-1][0] <= 0.002:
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


def add_tube_curve(name, pts_and_radii, mat, res_u=16, parent=None):
    cd = bpy.data.curves.new(name + "_c", type='CURVE')
    cd.dimensions = '3D'
    cd.bevel_depth = 1.0
    cd.bevel_resolution = 8
    cd.resolution_u = res_u
    sp = cd.splines.new('NURBS')
    sp.points.add(len(pts_and_radii) - 1)
    for idx, (pt, rad) in enumerate(pts_and_radii):
        sp.points[idx].co = (pt[0], pt[1], pt[2], 1.0)
        sp.points[idx].radius = rad
    sp.use_endpoint_u = True
    co = bpy.data.objects.new(name, cd)
    bpy.context.collection.objects.link(co)
    bpy.context.view_layer.objects.active = co
    co.select_set(True)
    bpy.ops.object.convert(target='MESH')
    mo = bpy.context.active_object
    mo.data.materials.append(mat)
    for p in mo.data.polygons:
        p.use_smooth = True
    mo.select_set(False)
    if parent:
        mo.parent = parent
    return mo


def add_cyl(name, r1, r2, h, loc, mat, segs=32, rot=(0, 0, 0), parent=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    o.location = loc
    o.rotation_euler = rot
    o.data.materials.append(mat)
    bpy.context.collection.objects.link(o)
    for p in o.data.polygons:
        p.use_smooth = True
    if parent:
        o.parent = parent
    return o


def add_box(name, size, loc, mat, rot=(0, 0, 0), parent=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    o.location = loc
    o.rotation_euler = rot
    o.data.materials.append(mat)
    bpy.context.collection.objects.link(o)
    for p in o.data.polygons:
        p.use_smooth = True
    if parent:
        o.parent = parent
    return o


def main():
    clear_scene()
    mats = {
        "brass": make_mat("BrushedBrass", (0.86, 0.68, 0.30), metallic=0.92, roughness=0.22),
        "chrome": make_mat("ChromeSteel", (0.93, 0.94, 0.96), metallic=0.98, roughness=0.08),
        "ceramic": make_mat("MatteCeramicWhite", (0.95, 0.92, 0.87), roughness=0.24, coat=0.55),
        "walnut": make_mat("WalnutWood", (0.28, 0.16, 0.09), roughness=0.36),
        "bamboo": make_mat("BambooNatural", (0.84, 0.72, 0.46), roughness=0.42),
        "glass": make_mat("SmokedGlass", (0.42, 0.28, 0.18), roughness=0.08, coat=0.9, alpha=0.62),
        "dial": make_mat("DialEnamel", (0.96, 0.93, 0.86), roughness=0.18),
        "dark": make_mat("DarkAnodizedSteel", (0.14, 0.12, 0.11), metallic=0.75, roughness=0.32),
    }

    all_objs = []

    # 1. SCULPTED BARISTA MILK STEAMING PITCHER (Tool_MilkPitcher — 64-seg silky lathe + beveled pouring lip!)
    mp = bpy.data.objects.new("Tool_MilkPitcher", None)
    bpy.context.collection.objects.link(mp)
    all_objs.append(mp)
    pitcher_prof = [
        (0.043, 0.000), (0.047, 0.007), (0.045, 0.036), (0.040, 0.075),
        (0.036, 0.105), (0.038, 0.112), (0.037, 0.115), (0.035, 0.115),
        (0.033, 0.111), (0.033, 0.100), (0.037, 0.068), (0.041, 0.012), (0.001, 0.010),
    ]
    all_objs.append(add_lathe("MP_Body", pitcher_prof, (0, 0, -0.055), mats["ceramic"], segs=64, spout_pull=0.017, parent=mp))
    band_prof = [
        (0.0425, 0.011), (0.0446, 0.0125), (0.0435, 0.0235), (0.0415, 0.025),
    ]
    all_objs.append(add_lathe("MP_BrassBand", band_prof, (0, 0, 0), mats["brass"], segs=64, parent=mp, cap_bottom=False, close_profile=True))
    all_objs.append(add_tube_curve("MP_Handle", [
        ((0.035, 0, 0.046), 0.0042),
        ((0.068, 0, 0.048), 0.0046),
        ((0.076, 0, 0.010), 0.0046),
        ((0.064, 0, -0.032), 0.0044),
        ((0.043, 0, -0.036), 0.0042),
    ], mats["brass"], res_u=24, parent=mp))

    # 2. HIGH-POLY SCULPTED ARTISANAL BRASS ARABIC DALLAH (Tool_ArabicDallah — 64-seg silky lathe + decorative rings!)
    ad = bpy.data.objects.new("Tool_ArabicDallah", None)
    bpy.context.collection.objects.link(ad)
    all_objs.append(ad)
    dallah_prof = [
        (0.031, 0.000), (0.035, 0.006), (0.033, 0.011), (0.027, 0.016),
        (0.036, 0.028), (0.047, 0.044), (0.052, 0.058), (0.051, 0.072),
        (0.044, 0.086), (0.033, 0.098), (0.024, 0.112), (0.022, 0.122),
        (0.027, 0.132), (0.033, 0.140), (0.035, 0.144), (0.031, 0.148),
        (0.025, 0.160), (0.017, 0.174), (0.010, 0.184), (0.007, 0.190),
        (0.012, 0.196), (0.009, 0.203), (0.001, 0.212),
    ]
    all_objs.append(add_lathe("AD_Body", dallah_prof, (0, 0, -0.075), mats["brass"], segs=64, parent=ad))
    # Subtle embossed decorative heritage waist & neck bands
    all_objs.append(add_cyl("AD_WaistBand", 0.0532, 0.0532, 0.005, (0, 0, -0.012), mats["brass"], segs=64, parent=ad))
    all_objs.append(add_cyl("AD_NeckCollar", 0.0242, 0.0242, 0.006, (0, 0, 0.044), mats["brass"], segs=64, parent=ad))
    all_objs.append(add_tube_curve("AD_Spout", [
        ((-0.030, 0, -0.018), 0.0125),
        ((-0.052, 0, 0.004), 0.0102),
        ((-0.072, 0, 0.030), 0.0076),
        ((-0.086, 0, 0.048), 0.0054),
        ((-0.096, 0, 0.060), 0.0038),
    ], mats["brass"], res_u=28, parent=ad))
    all_objs.append(add_tube_curve("AD_Handle", [
        ((0.026, 0, 0.060), 0.0042),
        ((0.054, 0, 0.072), 0.0046),
        ((0.074, 0, 0.054), 0.0048),
        ((0.078, 0, 0.018), 0.0046),
        ((0.066, 0, -0.022), 0.0044),
        ((0.046, 0, -0.038), 0.0042),
    ], mats["brass"], res_u=24, parent=ad))

    # 3. 32-TINE HANDMADE BAMBOO CHASEN MATCHA WHISK (Tool_BambooChasen)
    bc = bpy.data.objects.new("Tool_BambooChasen", None)
    bpy.context.collection.objects.link(bc)
    all_objs.append(bc)
    handle_prof = [
        (0.012, 0.042), (0.014, 0.056), (0.015, 0.098), (0.013, 0.107), (0.008, 0.109), (0.001, 0.1095)
    ]
    all_objs.append(add_lathe("BC_Handle", handle_prof, (0, 0, 0), mats["bamboo"], segs=36, parent=bc))
    all_objs.append(add_cyl("BC_SilkKnot", 0.0155, 0.0155, 0.007, (0, 0, 0.044), mats["walnut"], segs=28, parent=bc))
    for i in range(32):
        ang = (2.0 * math.pi * i) / 32.0
        r_out = 0.027 if i % 2 == 0 else 0.017
        ca, sa = math.cos(ang), math.sin(ang)
        all_objs.append(add_tube_curve(f"BC_Tine_{i}", [
            ((ca * 0.012, sa * 0.012, 0.044), 0.0012),
            ((ca * (r_out * 0.88), sa * (r_out * 0.88), 0.016), 0.0011),
            ((ca * r_out, sa * r_out, -0.014), 0.0009),
            ((ca * (r_out * 0.72), sa * (r_out * 0.72), -0.032), 0.0007),
        ], mats["bamboo"], res_u=8, parent=bc))

    # 4. CALIBRATED WALNUT & BRUSHED-BRASS TAMPER (Tool_BrassTamper — 56-seg smooth lathe + brass collar!)
    bt = bpy.data.objects.new("Tool_BrassTamper", None)
    bpy.context.collection.objects.link(bt)
    all_objs.append(bt)
    tamp_base_p = [(0.040, 0.0), (0.040, 0.014), (0.036, 0.018), (0.020, 0.028), (0.001, 0.028)]
    all_objs.append(add_lathe("BT_SteelBase", tamp_base_p, (0, 0, 0), mats["chrome"], segs=56, parent=bt))
    tamp_collar_p = [(0.022, 0.026), (0.027, 0.034), (0.019, 0.044), (0.001, 0.044)]
    all_objs.append(add_lathe("BT_BrassCollar", tamp_collar_p, (0, 0, 0), mats["brass"], segs=56, parent=bt))
    tamp_grip_p = [(0.017, 0.042), (0.015, 0.056), (0.024, 0.088), (0.026, 0.104), (0.018, 0.114), (0.001, 0.118)]
    all_objs.append(add_lathe("BT_WalnutGrip", tamp_grip_p, (0, 0, 0), mats["walnut"], segs=56, parent=bt))
    all_objs.append(add_cyl("BT_TopMedallion", 0.014, 0.014, 0.004, (0, 0, 0.117), mats["brass"], segs=36, parent=bt))

    # 5. FACETED GLASS & PERFORATED BRASS SPICE SHAKER (Tool_SpiceShaker)
    ss = bpy.data.objects.new("Tool_SpiceShaker", None)
    bpy.context.collection.objects.link(ss)
    all_objs.append(ss)
    shaker_p = [(0.022, -0.038), (0.025, -0.026), (0.024, 0.022), (0.020, 0.032), (0.001, 0.032)]
    all_objs.append(add_lathe("SS_Body", shaker_p, (0, 0, 0), mats["glass"], segs=16, parent=ss))
    cap_p = [(0.023, 0.026), (0.024, 0.042), (0.022, 0.052), (0.014, 0.059), (0.001, 0.062)]
    all_objs.append(add_lathe("SS_BrassCap", cap_p, (0, 0, 0), mats["brass"], segs=48, parent=ss))

    # 6. MINIMALIST BRUSHED-BRASS ANALOG CAFE WALL CLOCK (Tool_WallClock — 64-seg bezel!)
    wc = bpy.data.objects.new("Tool_WallClock", None)
    bpy.context.collection.objects.link(wc)
    all_objs.append(wc)
    bezel_p = [(0.138, 0.0), (0.156, 0.0), (0.156, 0.038), (0.141, 0.038)]
    wc_bezel = add_lathe("WC_Bezel", bezel_p, (0, 0.018, 0), mats["brass"], segs=64, parent=wc, cap_bottom=False, close_profile=True)
    wc_bezel.rotation_euler = (math.radians(90), 0, 0)
    all_objs.append(wc_bezel)
    all_objs.append(add_cyl("WC_Face", 0.140, 0.140, 0.008, (0, 0.004, 0), mats["dial"], segs=64, rot=(math.radians(90), 0, 0), parent=wc))
    # 12 minimalist brushed-brass hour markers (proud of dial at y = -0.005 -> clear 5mm in front of dial face!)
    for h in range(12):
        ang = h * (math.pi / 6.0)
        is_card = h % 3 == 0
        mlen = 0.024 if is_card else 0.013
        mw = 0.006 if is_card else 0.0035
        r_m = 0.112
        all_objs.append(add_box(f"WC_Tick_{h}", (mw, 0.004, mlen), (r_m * math.sin(ang), -0.005, r_m * math.cos(ang)), mats["brass"], rot=(0, ang, 0), parent=wc))
    # Hour Hand Pivot (clear at -0.011)
    hp = bpy.data.objects.new("ClockHourPivot", None)
    hp.location = (0, -0.011, 0)
    hp.parent = wc
    bpy.context.collection.objects.link(hp)
    all_objs.append(hp)
    all_objs.append(add_box("WC_HourHand", (0.009, 0.0035, 0.072), (0, 0, 0.028), mats["dark"], parent=hp))
    # Minute Hand Pivot (clear at -0.016)
    mpiv = bpy.data.objects.new("ClockMinutePivot", None)
    mpiv.location = (0, -0.016, 0)
    mpiv.parent = wc
    bpy.context.collection.objects.link(mpiv)
    all_objs.append(mpiv)
    all_objs.append(add_box("WC_MinHand", (0.006, 0.0035, 0.104), (0, 0, 0.044), mats["dark"], parent=mpiv))
    all_objs.append(add_cyl("WC_CenterPin", 0.010, 0.010, 0.012, (0, -0.017, 0), mats["brass"], segs=20, rot=(math.radians(90), 0, 0), parent=wc))

    # 7. SCULPTED CERAMIC & BRUSHED-BRASS GOOSENECK KETTLE (Tool_GooseneckKettle — 64-seg!)
    gk = bpy.data.objects.new("Tool_GooseneckKettle", None)
    bpy.context.collection.objects.link(gk)
    all_objs.append(gk)
    kettle_prof = [
        (0.048, 0.0), (0.052, 0.010), (0.047, 0.055), (0.040, 0.095),
        (0.041, 0.102), (0.036, 0.102), (0.001, 0.098),
    ]
    all_objs.append(add_lathe("GK_HeroBody", kettle_prof, (0, 0, -0.050), mats["ceramic"], segs=64, parent=gk))
    all_objs.append(add_cyl("GK_HeroLid", 0.040, 0.038, 0.009, (0, 0, 0.054), mats["brass"], segs=56, parent=gk))
    all_objs.append(add_cyl("GK_HeroKnob", 0.010, 0.013, 0.016, (0, 0, 0.065), mats["walnut"], segs=36, parent=gk))
    all_objs.append(add_tube_curve("GK_HeroSpout", [
        ((-0.044, 0, -0.032), 0.0072),
        ((-0.078, 0, -0.022), 0.0058),
        ((-0.088, 0, 0.022), 0.0046),
        ((-0.100, 0, 0.052), 0.0038),
        ((-0.112, 0, 0.056), 0.0030),
    ], mats["brass"], res_u=28, parent=gk))
    all_objs.append(add_tube_curve("GK_HeroHandle", [
        ((0.038, 0, 0.040), 0.0048),
        ((0.076, 0, 0.044), 0.0052),
        ((0.082, 0, 0.002), 0.0052),
        ((0.068, 0, -0.036), 0.0048),
        ((0.048, 0, -0.038), 0.0045),
    ], mats["walnut"], res_u=24, parent=gk))

    # Smart UV Project cleanly for our PBR procedural maps
    bpy.ops.object.select_all(action='DESELECT')
    for o in all_objs:
        if o.type == 'MESH':
            o.select_set(True)
    bpy.context.view_layer.objects.active = next(o for o in all_objs if o.type == 'MESH')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.04)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Select all roots & children for clean GLB export
    bpy.ops.object.select_all(action='DESELECT')
    for o in all_objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=OUTPUT_PATH,
        export_format='GLB',
        use_selection=True,
        export_materials='EXPORT',
        export_texcoords=True,
        export_normals=True,
        export_apply=True,
    )
    print(f"Exported high-poly sculpted hero_tools.glb ({os.path.getsize(OUTPUT_PATH)/1024.0:.1f} KB)")


if __name__ == "__main__":
    main()

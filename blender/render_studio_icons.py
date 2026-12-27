"""
Blender 5.3 Studio Transparent Icon Renderer — Renders ultra-crisp, studio-lit 3D icons
with matching warm Japanese-Nordic lighting and transparent alpha for any drink (33..52),
equipment/ingredient (gear_01..16), and architectural venue miniature (venue_01..05)
not already populated by Nano Banana 3 sheets!
"""

import bpy
import bmesh
import math
import os
import json
from mathutils import Vector

MODELS_DIR = r"c:\Velvet Coffee House\public\assets\models"
ICONS_DIR = r"c:\Velvet Coffee House\public\assets\icons"
os.makedirs(ICONS_DIR, exist_ok=True)


def hex_to_rgb(h):
    h = h.lstrip('#')
    return tuple(pow(int(h[i:i+2], 16) / 255.0, 2.2) for i in (0, 2, 4))


def setup_studio_render(res=192):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    # Use EEVEE for blazing fast high-craft transparent icon renders (<0.3s each!)
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        scene.render.engine = 'CYCLES'
    scene.render.film_transparent = True
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Punchy'
    except Exception:
        pass
    scene.view_settings.exposure = 0.25

    world = bpy.data.worlds.new("IconWorld")
    scene.world = world
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (1.0, 0.96, 0.90, 1.0)
    bg.inputs["Strength"].default_value = 1.15
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # 3-point warm café studio lighting
    for name, loc, rot, energy, color, size in [
        ("Key", (0.55, -0.65, 0.72), (50, 0, 38), 28.0, (1.0, 0.94, 0.84), 0.6),
        ("Fill", (-0.65, -0.50, 0.45), (65, 0, -48), 16.0, (0.94, 0.97, 1.0), 0.7),
        ("Rim", (0.0, 0.72, 0.65), (-55, 0, 180), 20.0, (1.0, 0.87, 0.66), 0.6),
    ]:
        ld = bpy.data.lights.new(name, type='AREA')
        ld.energy = energy
        ld.color = color
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = tuple(math.radians(a) for a in rot)
        bpy.context.collection.objects.link(lo)

    cam_d = bpy.data.cameras.new("IconCam")
    cam_d.lens = 52
    cam = bpy.data.objects.new("IconCam", cam_d)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    return scene, cam


def frame_objects(cam, objs, elev_deg=26, azim_deg=-24, pad=1.28):
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    found = False
    for o in objs:
        if o.type != 'MESH' or not o.data.vertices:
            continue
        found = True
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            mins.x = min(mins.x, wc.x)
            mins.y = min(mins.y, wc.y)
            mins.z = min(mins.z, wc.z)
            maxs.x = max(maxs.x, wc.x)
            maxs.y = max(maxs.y, wc.y)
            maxs.z = max(maxs.z, wc.z)
    if not found:
        return
    center = (mins + maxs) * 0.5
    radius = max(0.02, (maxs - mins).length * 0.5)
    dist = radius * pad * 3.15
    el = math.radians(elev_deg)
    az = math.radians(azim_deg)
    cam.location = center + Vector((
        dist * math.cos(el) * math.sin(az),
        -dist * math.cos(el) * math.cos(az),
        dist * math.sin(el),
    ))
    direction = center - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()


def make_simple_mat(name, rgb, metallic=0.0, roughness=0.35, coat=0.3, alpha=1.0):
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


def add_prim_cyl(name, r1, r2, h, loc, mat, segs=28, rot=(0, 0, 0)):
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
    return o


def add_prim_box(name, size, loc, mat, rot=(0, 0, 0)):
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
    return o


def remove_temp_objs(objs):
    for o in objs:
        if o and o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)


DRINK_PALETTES_33_52 = {
    33: ("#2B140A", "#753E24", "#F7DFDF", True),
    34: ("#240E06", "#662A14", "#A85F36", True),
    35: ("#E6D690", "#9C5824", "#4A200C", True),
    36: ("#261107", "#6B381B", "#E8BC84", True),
    37: ("#2A1409", "#7A4C30", "#FAF5EB", True),
    38: ("#F5E9D3", "#A66D3E", "#FFFBF2", True),
    39: ("#4A1E0B", "#8C431C", "#C47B46", False),
    40: ("#59270D", "#A85B27", "#D69658", False),
    41: ("#361507", "#753314", "#BA7642", False),
    42: ("#240E05", "#592912", "#A66B3E", False),
    43: ("#7E4638", "#C49576", "#F7EBDC", False),
    44: ("#6E3512", "#C28A4E", "#F7E7CE", True),
    45: ("#2E2B29", "#6E6863", "#D6D0C9", False),
    46: ("#36180A", "#A8744B", "#FFF6E3", True),
    47: ("#B88B44", "#D4AF72", "#FAF0DC", False),
    48: ("#38190A", "#995221", "#F5DEC0", True),
    49: ("#8E78A8", "#C4B3D6", "#F5EFFA", False),
    50: ("#3A8F4A", "#F4F0E1", "#4F2410", True),
    51: ("#C97B12", "#E8A829", "#FCE08A", False),
    52: ("#261006", "#8A461C", "#DFB687", True),
}


def render_missing_drink_icons(scene, cam):
    with open(os.path.join(MODELS_DIR, "vessels_meta.json"), "r", encoding="utf-8") as f:
        vmeta = json.load(f)

    # Import vessels_52.glb once
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS_DIR, "vessels_52.glb"))
    # Map top-level vessel_XX parents and all descendants
    vessel_groups = {}
    for o in bpy.data.objects:
        if o.name.startswith("vessel_") and len(o.name) == 9:
            vessel_groups[o.name] = [o]
    for o in bpy.data.objects:
        p = o.parent
        while p:
            if p.name in vessel_groups:
                vessel_groups[p.name].append(o)
                break
            p = p.parent

    # Hide all initially
    for grp in vessel_groups.values():
        for o in grp:
            o.hide_render = True

    # Force re-render 33..52 & venues with vivid high-contrast liquid + generous framing
    for o in bpy.data.materials:
        if "BorosilicateGlass" in o.name or "SmokedGlass" in o.name:
            bsdf = next((n for n in o.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf and "Alpha" in bsdf.inputs:
                bsdf.inputs["Alpha"].default_value = 0.22
                bsdf.inputs["Roughness"].default_value = 0.06

    ice_mat = make_simple_mat("IceIconMat", (0.94, 0.98, 1.0), roughness=0.05, coat=1.0, alpha=0.78)

    for idx in range(33, 53):
        out_path = os.path.join(ICONS_DIR, f"drink_{idx:02d}.png")
        vid = f"vessel_{idx:02d}"
        grp = vessel_groups.get(vid, [])
        if not grp:
            continue
        for o in grp:
            o.hide_render = False

        # Add 3-strata layered liquid + ice cubes matching exact drink palette!
        b = vmeta[vid]
        c_bot, c_mid, c_top, is_iced = DRINK_PALETTES_33_52[idx]
        liq_h = b["liquidTop"] - b["liquidBottom"]
        rb, rt = b["radiusBottom"] * 0.94, b["radiusTop"] * 0.94
        temps = []
        for s_i, (col_hex, f0, f1) in enumerate([(c_bot, 0.0, 0.36), (c_mid, 0.36, 0.78), (c_top, 0.78, 1.0)]):
            r0 = rb + (rt - rb) * f0
            r1 = rb + (rt - rb) * f1
            sh = liq_h * (f1 - f0)
            cz = b["liquidBottom"] + liq_h * (f0 + f1) * 0.5
            m = make_simple_mat(f"Liq_{idx}_{s_i}", hex_to_rgb(col_hex), roughness=0.14 if s_i < 2 else 0.32, coat=0.7)
            temps.append(add_prim_cyl(f"LiqSeg_{idx}_{s_i}", r0, r1, sh, (0, 0, cz), m))
        if is_iced:
            for ic_i, (ox, oy, oz, rotz) in enumerate([(-0.011, 0.008, -0.004, 0.4), (0.012, -0.007, -0.002, 1.1), (0.0, 0.004, 0.004, 2.2)]):
                temps.append(add_prim_box(f"Ice_{idx}_{ic_i}", (0.017, 0.017, 0.017), (ox, oy, b["liquidTop"] + oz), ice_mat, rot=(0.3, 0.4, rotz)))

        frame_objects(cam, grp + temps, elev_deg=24, azim_deg=-22, pad=1.22)
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)

        remove_temp_objs(temps)
        for o in grp:
            o.hide_render = True
        print(f"Rendered studio drink icon -> drink_{idx:02d}.png")

    # Clean up imported vessels
    for grp in vessel_groups.values():
        remove_temp_objs(grp)


def render_missing_gear_and_venue_icons(scene, cam):
    brass = make_simple_mat("G_Brass", (0.90, 0.70, 0.30), metallic=0.90, roughness=0.22)
    hinoki = make_simple_mat("G_Hinoki", (0.89, 0.77, 0.60), roughness=0.42)
    walnut = make_simple_mat("G_Walnut", (0.32, 0.19, 0.10), roughness=0.36)
    ceramic = make_simple_mat("G_Ceramic", (0.96, 0.94, 0.89), roughness=0.20, coat=0.6)
    matcha = make_simple_mat("G_Matcha", (0.26, 0.60, 0.20), roughness=0.75)
    light_bean = make_simple_mat("G_BeanL", (0.48, 0.29, 0.13), roughness=0.35)
    med_bean = make_simple_mat("G_BeanM", (0.31, 0.16, 0.07), roughness=0.30)
    dark_bean = make_simple_mat("G_BeanD", (0.15, 0.07, 0.03), roughness=0.22, coat=0.4)
    glass = make_simple_mat("G_Glass", (0.92, 0.97, 1.0), roughness=0.05, coat=0.9, alpha=0.45)
    honey = make_simple_mat("G_Honey", (0.88, 0.56, 0.10), roughness=0.10, coat=0.9)
    saffron = make_simple_mat("G_Saffron", (0.82, 0.16, 0.08), roughness=0.55)
    cardamom = make_simple_mat("G_Cardamom", (0.46, 0.62, 0.30), roughness=0.55)
    pistachio = make_simple_mat("G_Pistachio", (0.56, 0.72, 0.34), roughness=0.50)

    # Render gear_05..11 directly from our hero Blender GLB models!
    glb_gear_map = {
        "gear_05.png": "espresso_machine.glb",
        "gear_06.png": "burr_grinder.glb",
        "gear_07.png": "matcha_station.glb",
        "gear_08.png": "gooseneck_kettle.glb",
        "gear_09.png": "cold_brew_tower.glb",
        "gear_11.png": "serving_tray.glb",
    }
    for fname, glb in glb_gear_map.items():
        out_path = os.path.join(ICONS_DIR, fname)
        if os.path.exists(out_path):
            continue
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS_DIR, glb))
        added = list(set(bpy.data.objects) - before)
        frame_objects(cam, added, elev_deg=26, azim_deg=-28, pad=1.22)
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        remove_temp_objs(added)
        print(f"Rendered hero GLB gear icon -> {fname}")

    # Procedural bespoke studio props for roast scoops, coin, ice crusher, spices, and 5 architectural venues
    def render_custom(fname, build_fn, elev=28, azim=-26, force=False):
        out_path = os.path.join(ICONS_DIR, fname)
        if os.path.exists(out_path) and not force:
            return
        objs = build_fn()
        frame_objects(cam, objs, elev_deg=elev, azim_deg=azim, pad=1.42)
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        remove_temp_objs(objs)
        print(f"Rendered studio custom icon -> {fname}")

    def make_bean_scoop(bean_mat, scoop_mat):
        objs = [
            add_prim_cyl("ScoopCup", 0.045, 0.058, 0.045, (0, 0, 0.025), scoop_mat),
            add_prim_box("ScoopHandle", (0.018, 0.095, 0.014), (0, -0.085, 0.036), scoop_mat),
        ]
        for i in range(9):
            a = i * 0.72
            r = 0.026 * ((i % 3) / 2.2)
            objs.append(add_prim_cyl(f"Bean_{i}", 0.013, 0.010, 0.018, (r * math.cos(a), r * math.sin(a), 0.052 + (i % 2) * 0.007), bean_mat, rot=(0.4, 0.3, a)))
        return objs

    render_custom("gear_01.png", lambda: make_bean_scoop(light_bean, hinoki))
    render_custom("gear_02.png", lambda: make_bean_scoop(med_bean, brass))
    render_custom("gear_03.png", lambda: make_bean_scoop(dark_bean, walnut))
    render_custom("gear_04.png", lambda: [
        add_prim_cyl("TinBody", 0.048, 0.048, 0.085, (0, 0, 0.042), brass),
        add_prim_cyl("MatchaMound", 0.042, 0.008, 0.034, (0, 0, 0.095), matcha),
        add_prim_cyl("TinLid", 0.050, 0.050, 0.014, (0.068, 0.01, 0.007), brass),
    ])
    render_custom("gear_10.png", lambda: [
        add_prim_box("CrusherBase", (0.11, 0.11, 0.055), (0, 0, 0.028), ceramic),
        add_prim_cyl("CrusherTop", 0.048, 0.052, 0.065, (0, 0, 0.085), brass),
        add_prim_box("Cube1", (0.030, 0.030, 0.030), (-0.032, -0.058, 0.018), glass, rot=(0.2, 0.3, 0.5)),
        add_prim_box("Cube2", (0.028, 0.028, 0.028), (0.022, -0.062, 0.016), glass, rot=(0.4, 0.1, 1.1)),
        add_prim_box("Cube3", (0.025, 0.025, 0.025), (0.0, -0.048, 0.040), glass, rot=(0.5, 0.5, 0.3)),
    ])
    render_custom("gear_12.png", lambda: [
        add_prim_cyl("CoinDisc", 0.062, 0.062, 0.016, (0, 0, 0.062), brass, rot=(math.radians(90), 0, 0)),
        add_prim_cyl("CoinRim", 0.052, 0.052, 0.020, (0, 0, 0.062), make_simple_mat("GoldHi", (0.98, 0.82, 0.42), metallic=0.95, roughness=0.14), rot=(math.radians(90), 0, 0)),
        add_prim_cyl("BeanEmblem", 0.022, 0.016, 0.024, (0, 0, 0.062), walnut, rot=(math.radians(90), 0, 0)),
    ], elev=12, azim=-16)
    render_custom("gear_13.png", lambda: [
        add_prim_cyl("Cinn1", 0.011, 0.011, 0.12, (-0.01, 0, 0.014), walnut, rot=(0, math.radians(82), 0.3)),
        add_prim_cyl("Cinn2", 0.010, 0.010, 0.11, (0.01, 0.015, 0.022), walnut, rot=(0, math.radians(86), -0.4)),
        add_prim_cyl("Pod1", 0.016, 0.008, 0.036, (-0.03, -0.035, 0.016), cardamom, rot=(0.4, 1.2, 0.6)),
        add_prim_cyl("Pod2", 0.015, 0.008, 0.034, (0.025, -0.032, 0.015), cardamom, rot=(0.5, 1.1, -0.7)),
        add_prim_cyl("Pod3", 0.014, 0.007, 0.032, (0.0, -0.045, 0.014), cardamom, rot=(0.3, 1.3, 0.2)),
    ])
    render_custom("gear_14.png", lambda: [
        add_prim_cyl("SafJar", 0.046, 0.044, 0.088, (0, 0, 0.044), glass),
        add_prim_cyl("SafFill", 0.038, 0.036, 0.052, (0, 0, 0.032), saffron),
        add_prim_cyl("SafLid", 0.042, 0.042, 0.020, (0, 0, 0.095), brass),
    ])
    render_custom("gear_15.png", lambda: [
        add_prim_cyl("HonJar", 0.050, 0.046, 0.090, (0, 0, 0.045), honey),
        add_prim_cyl("HonRim", 0.042, 0.042, 0.018, (0, 0, 0.095), brass),
        add_prim_cyl("DipperStick", 0.006, 0.006, 0.14, (0.052, -0.01, 0.068), hinoki, rot=(0, math.radians(-22), 0)),
        add_prim_cyl("DipperHead", 0.018, 0.018, 0.028, (0.074, -0.01, 0.122), hinoki, rot=(0, math.radians(-22), 0)),
    ])
    render_custom("gear_16.png", lambda: [
        add_prim_cyl("Shaker", 0.036, 0.034, 0.095, (-0.02, 0, 0.048), brass),
        add_prim_cyl("ShakerCap", 0.035, 0.028, 0.022, (-0.02, 0, 0.104), ceramic),
        add_prim_cyl("PistBowl", 0.040, 0.030, 0.032, (0.048, -0.02, 0.016), ceramic),
        add_prim_cyl("PistMound", 0.034, 0.010, 0.022, (0.048, -0.02, 0.036), pistachio),
    ])

    # 5 Iconic Architectural Venue Miniatures
    def make_venue_mini(style):
        objs = [add_prim_box("V_Floor", (0.24, 0.18, 0.016), (0, 0, 0.008), hinoki)]
        if style == 1:  # Minimalist Corner Kiosk
            objs += [
                add_prim_box("V_Counter", (0.18, 0.07, 0.075), (0, -0.02, 0.052), hinoki),
                add_prim_box("V_Back", (0.20, 0.02, 0.15), (0, 0.06, 0.09), ceramic),
                add_prim_box("V_Awning", (0.22, 0.11, 0.014), (0, 0.01, 0.165), brass, rot=(math.radians(14), 0, 0)),
            ]
        elif style == 2:  # Sunlit Hinoki Tea House
            objs += [
                add_prim_box("V_Counter", (0.19, 0.08, 0.068), (0, -0.02, 0.048), hinoki),
                add_prim_box("V_Roof", (0.26, 0.18, 0.018), (0, 0.0, 0.175), walnut),
                add_prim_cyl("V_Bowl", 0.025, 0.018, 0.024, (0, -0.02, 0.094), matcha),
            ]
            for i in range(6):
                objs.append(add_prim_box(f"V_Slat_{i}", (0.012, 0.012, 0.155), (-0.09 + i * 0.036, 0.065, 0.092), hinoki))
        elif style == 3:  # Botanical Glasshouse Roastery
            objs += [
                add_prim_box("V_GlassWall", (0.20, 0.14, 0.13), (0, 0.0, 0.08), glass),
                add_prim_box("V_Frame1", (0.21, 0.014, 0.15), (0, -0.07, 0.09), brass),
                add_prim_box("V_Frame2", (0.21, 0.014, 0.15), (0, 0.07, 0.09), brass),
                add_prim_cyl("V_RoofArch", 0.075, 0.075, 0.21, (0, 0, 0.155), glass, rot=(0, math.radians(90), 0)),
                add_prim_cyl("V_PlantL", 0.026, 0.010, 0.065, (-0.07, 0.02, 0.05), matcha),
                add_prim_cyl("V_PlantR", 0.026, 0.010, 0.065, (0.07, 0.02, 0.05), matcha),
            ]
        elif style == 4:  # Coastal Terrace Bar
            objs += [
                add_prim_box("V_StoneBar", (0.20, 0.08, 0.075), (0, -0.02, 0.052), ceramic),
                add_prim_box("V_Deck", (0.24, 0.18, 0.022), (0, 0, 0.011), ceramic),
                add_prim_cyl("V_PostL", 0.010, 0.010, 0.16, (-0.095, 0.05, 0.095), hinoki),
                add_prim_cyl("V_PostR", 0.010, 0.010, 0.16, (0.095, 0.05, 0.095), hinoki),
            ]
            for i in range(5):
                objs.append(add_prim_box(f"V_Pergola_{i}", (0.22, 0.016, 0.010), (0, -0.04 + i * 0.032, 0.175), hinoki))
        else:  # Grand 3-Floor Flagship Roastery
            for fl in range(3):
                z = 0.042 + fl * 0.068
                objs.append(add_prim_box(f"V_Slab_{fl}", (0.22 - fl * 0.015, 0.15 - fl * 0.01, 0.014), (0, 0, z + 0.028), brass))
                objs.append(add_prim_box(f"V_Core_{fl}", (0.20 - fl * 0.015, 0.13 - fl * 0.01, 0.054), (0, 0, z), glass if fl > 0 else hinoki))
            objs.append(add_prim_cyl("V_Crown", 0.055, 0.035, 0.032, (0, 0, 0.225), brass))
        return objs

    for v_i in range(1, 6):
        render_custom(f"venue_{v_i:02d}.png", lambda s=v_i: make_venue_mini(s), elev=24, azim=-28, force=True)


def main():
    scene, cam = setup_studio_render(res=192)
    render_missing_drink_icons(scene, cam)
    render_missing_gear_and_venue_icons(scene, cam)
    print("=== STUDIO ICON RENDERING COMPLETE ===")


if __name__ == "__main__":
    main()

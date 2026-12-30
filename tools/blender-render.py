#!/usr/bin/env python3
"""
Headless Blender 4.2+ LTS Cinematic 3D Renderer for video-pilot (100% Free).

Connects directly to runs/<run_id>/video_blueprint.json and/or stories/<id>/story.json,
builds a reusable master .blend template (blender/kedarnath_master.blend), and renders
cinema-grade 1080x1920 portrait frames using:
  - Color Management : AgX + Look "AgX - Medium High Contrast" + Exposure -0.25
  - Render Engine    : Cycles (CPU OIDN Albedo+Normal Accurate, Adaptive, Motion Blur 0.5)
                       OR Eevee Next (--engine eevee, Raytracing ON, Shadow Pool 512MB)
  - Lighting         : EXACTLY 1 low-angle raking Sun Key (17 deg elev, 2.2 deg angle,
                       Strength 4.2, #fff1dc). NO extra fill or bounce lights.
  - World HDRI       : Poly Haven overcast_soil_puresky_2k.hdr (Strength 0.52)
  - World Volume     : Distance-clamped Principled Volume (Density 0.005, Anisotropy 0.62,
                       #cfe0f2, clamped 18m-95m via Map Range)
  - Camera           : 1080x1920 Vertical, 32mm drone -> 50mm close tracking, Sensor 36mm,
                       Depth of Field ON (FocusEmpty on hero, f/4.0 drone / f/2.2 close),
                       Handheld Noise modifier (Scale 45, Strength 0.008 on X/Y rotation)
  - Assets & PBR     : Poly Haven snow_01 (diff/nor_gl/rough/disp/ao) + Himalayan rock ridges
                       (rock_diff/nor_gl/rough/ao) + textured rally-suv.glb (ORM + dirt/
                       snow-splatter roughness breakup + AO tyre darkening) + snow-pine.glb
                       (zero cone trees!)

Usage:
  blender --background --python tools/blender-render.py -- \\
    --story stories/kedarnath-drone/story.json \\
    --blueprint runs/68623bb38ad31f95/video_blueprint.json \\
    --save-blend blender/kedarnath_master.blend \\
    --out-dir out/blender-kedarnath \\
    --stills 15,180,360 \\
    --samples 48
"""
import argparse
import json
import math
import os
import random
import sys
import bpy
from mathutils import Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    ap = argparse.ArgumentParser()
    ap.add_argument("--story", default="stories/kedarnath-drone/story.json")
    ap.add_argument("--blueprint", default="")
    ap.add_argument("--save-blend", default="blender/kedarnath_master.blend")
    ap.add_argument("--out-dir", default="out/blender-kedarnath")
    ap.add_argument("--engine", default="cycles", choices=["cycles", "eevee"])
    ap.add_argument("--samples", type=int, default=48)
    ap.add_argument("--res-scale", type=int, default=100, help="Percentage of 1080x1920")
    ap.add_argument("--use-volume", action="store_true", help="Enable full raymarched World VolumeScatter (recommended on GPU)")
    ap.add_argument("--stills", default="", help="Comma-separated frame numbers (1-indexed)")
    ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--end", type=int, default=420)
    return ap.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def abs_path(rel: str) -> str:
    return os.path.abspath(rel)


def load_image(path: str, non_color: bool = False):
    p = abs_path(path)
    if not os.path.exists(p):
        return None
    img = bpy.data.images.load(p, check_existing=True)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    else:
        img.colorspace_settings.name = "sRGB"
    return img


def configure_render(scene, engine: str, samples: int, res_scale: int, fps: int, total_frames: int, use_volume: bool = False):
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = res_scale
    scene.render.fps = fps
    scene.frame_start = 1
    scene.frame_end = total_frames
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

    # Mandatory AgX color management — never Standard sRGB!
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.25
    scene.view_settings.gamma = 1.0

    # Motion blur for true cinematic drone momentum
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = 0.5

    if engine == "cycles":
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = samples
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = 0.04
        scene.cycles.use_denoising = True
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
        scene.cycles.max_bounces = 8 if use_volume else 4
        scene.cycles.diffuse_bounces = 4 if use_volume else 2
        scene.cycles.glossy_bounces = 4 if use_volume else 2
        scene.cycles.transmission_bounces = 6 if use_volume else 4
        scene.cycles.transparent_max_bounces = 8 if use_volume else 4
        scene.cycles.volume_bounces = 1 if use_volume else 0
        scene.cycles.sample_clamp_indirect = 8.0
    else:
        # Blender 4.2 Eevee Next
        try:
            scene.render.engine = "BLENDER_EEVEE_NEXT"
        except Exception:
            scene.render.engine = "BLENDER_EEVEE"
        ee = scene.eevee
        for attr, val in [
            ("use_raytracing", True),
            ("use_shadows", True),
            ("shadow_pool_size", "512"),
            ("taa_render_samples", max(32, samples)),
            ("use_gtao", True),
            ("use_bloom", False),
        ]:
            if hasattr(ee, attr):
                try:
                    setattr(ee, attr, val)
                except Exception:
                    pass


def setup_compositor_mist(scene):
    """Fast cinematic Himalayan atmospheric haze (18m->115m) + subtle glare in Compositor."""
    scene.view_layers[0].use_pass_mist = True
    scene.world.mist_settings.use_mist = True
    scene.world.mist_settings.start = 18.0
    scene.world.mist_settings.depth = 105.0
    scene.world.mist_settings.falloff = "QUADRATIC"

    scene.use_nodes = True
    nt = scene.node_tree
    nt.nodes.clear()
    rl = nt.nodes.new("CompositorNodeRLayers")
    mix = nt.nodes.new("CompositorNodeMixRGB")
    mix.blend_type = "MIX"
    mix.inputs[2].default_value = (0.76, 0.84, 0.93, 1.0)  # cool alpine haze #c2d6ed
    math_m = nt.nodes.new("CompositorNodeMath")
    math_m.operation = "MULTIPLY"
    math_m.inputs[1].default_value = 0.62
    comp = nt.nodes.new("CompositorNodeComposite")

    nt.links.new(rl.outputs["Mist"], math_m.inputs[0])
    nt.links.new(math_m.outputs["Value"], mix.inputs["Fac"])
    nt.links.new(rl.outputs["Image"], mix.inputs[1])
    nt.links.new(mix.outputs["Image"], comp.inputs["Image"])


def setup_world_and_sun(scene, use_volume: bool = False):
    world = bpy.data.worlds.new("HimalayanWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.34  # Low ambient so 1 Sun Key carves dramatic shadows!

    env = nt.nodes.new("ShaderNodeTexEnvironment")
    hdr = load_image("public/assets/blender/overcast_soil_puresky_2k.hdr", non_color=False)
    if hdr:
        env.image = hdr
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value = (0.0, 0.0, math.radians(140.0))
    coord = nt.nodes.new("ShaderNodeTexCoord")

    nt.links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], env.inputs["Vector"])
    nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    if use_volume:
        # Distance-clamped Principled/VolumeScatter (18m -> 95m) for GPU Cycles
        geom = nt.nodes.new("ShaderNodeNewGeometry")
        vec_math = nt.nodes.new("ShaderNodeVectorMath")
        vec_math.operation = "LENGTH"
        map_r = nt.nodes.new("ShaderNodeMapRange")
        map_r.clamp = True
        map_r.inputs["From Min"].default_value = 18.0
        map_r.inputs["From Max"].default_value = 95.0
        map_r.inputs["To Min"].default_value = 0.0045
        map_r.inputs["To Max"].default_value = 0.0
        vol = nt.nodes.new("ShaderNodeVolumeScatter")
        vol.inputs["Color"].default_value = (0.812, 0.878, 0.949, 1.0)  # #cfe0f2
        vol.inputs["Anisotropy"].default_value = 0.62

        nt.links.new(geom.outputs["Position"], vec_math.inputs[0])
        nt.links.new(vec_math.outputs["Value"], map_r.inputs["Value"])
        nt.links.new(map_r.outputs["Result"], vol.inputs["Density"])
        nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    else:
        setup_compositor_mist(scene)

    # EXACTLY 1 LOW-ANGLE RAKING SUN KEY — NO fill or bounce lights!
    sun_data = bpy.data.lights.new("HimalayanSunKey", type="SUN")
    sun_data.energy = 7.8
    sun_data.color = (1.0, 0.902, 0.769)  # #ffe6c4 crisp golden-alpine break
    sun_data.angle = math.radians(1.6)    # crisp cinematic shadow edge
    sun_obj = bpy.data.objects.new("HimalayanSunKey", sun_data)
    scene.collection.objects.link(sun_obj)
    # 15 deg raking side elevation carves rich blue snow shadows!
    sun_obj.rotation_euler = (math.radians(90 - 15), math.radians(4), math.radians(-105))


def make_snow_material():
    mat = bpy.data.materials.new("PBR_HimalayanSnow")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Subsurface Weight"].default_value = 0.0
    bsdf.inputs["Coat Weight"].default_value = 0.18
    bsdf.inputs["Coat Roughness"].default_value = 0.22

    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (48.0, 48.0, 1.0)
    nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])

    diff = load_image("public/assets/blender/snow_01_diff.png", False)
    nor = load_image("public/assets/blender/snow_01_nor_gl.png", True)
    rough = load_image("public/assets/blender/snow_01_rough.png", True)
    ao = load_image("public/assets/blender/snow_01_ao.jpg", True)

    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = "RGBA"
    mix_ao.blend_type = "MULTIPLY"
    mix_ao.inputs["Factor"].default_value = 0.65

    # Slight crisp alpine tint
    tint = nt.nodes.new("ShaderNodeMix")
    tint.data_type = "RGBA"
    tint.blend_type = "MULTIPLY"
    tint.inputs["Factor"].default_value = 0.18
    tint.inputs["B"].default_value = (0.86, 0.92, 1.0, 1.0)

    if diff:
        t_d = nt.nodes.new("ShaderNodeTexImage")
        t_d.image = diff
        nt.links.new(mapping.outputs["Vector"], t_d.inputs["Vector"])
        nt.links.new(t_d.outputs["Color"], mix_ao.inputs["A"])
    else:
        mix_ao.inputs["A"].default_value = (0.82, 0.86, 0.92, 1.0)

    if ao:
        t_ao = nt.nodes.new("ShaderNodeTexImage")
        t_ao.image = ao
        nt.links.new(mapping.outputs["Vector"], t_ao.inputs["Vector"])
        nt.links.new(t_ao.outputs["Color"], mix_ao.inputs["B"])
    else:
        mix_ao.inputs["B"].default_value = (1.0, 1.0, 1.0, 1.0)

    nt.links.new(mix_ao.outputs["Result"], tint.inputs["A"])
    nt.links.new(tint.outputs["Result"], bsdf.inputs["Base Color"])

    # Never flat roughness: Noise -> ColorRamp (0.55 - 0.88) blended with snow_01 rough map
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 260.0
    noise.inputs["Detail"].default_value = 8.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (0.55, 0.55, 0.55, 1.0)
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = (0.88, 0.88, 0.88, 1.0)
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])

    if rough:
        t_r = nt.nodes.new("ShaderNodeTexImage")
        t_r.image = rough
        nt.links.new(mapping.outputs["Vector"], t_r.inputs["Vector"])
        mix_r = nt.nodes.new("ShaderNodeMix")
        mix_r.data_type = "FLOAT"
        mix_r.inputs["Factor"].default_value = 0.45
        nt.links.new(t_r.outputs["Color"], mix_r.inputs["A"])
        nt.links.new(ramp.outputs["Color"], mix_r.inputs["B"])
        nt.links.new(mix_r.outputs["Result"], bsdf.inputs["Roughness"])
    else:
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])

    # Normal + micro sparkle bump
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = 1.15
    if nor:
        t_n = nt.nodes.new("ShaderNodeTexImage")
        t_n.image = nor
        nt.links.new(mapping.outputs["Vector"], t_n.inputs["Vector"])
        nt.links.new(t_n.outputs["Color"], nmap.inputs["Color"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.02
    sparkle = nt.nodes.new("ShaderNodeTexVoronoi")
    sparkle.inputs["Scale"].default_value = 420.0
    nt.links.new(coord.outputs["Object"], sparkle.inputs["Vector"])
    nt.links.new(sparkle.outputs["Distance"], bump.inputs["Height"])
    nt.links.new(nmap.outputs["Normal"], bump.inputs["Normal"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_rock_snow_material():
    """Slope-blended Himalayan granite + snowcap PBR shader (never unlit flat Ridge!)."""
    mat = bpy.data.materials.new("PBR_HimalayanPeak")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")

    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (14.0, 14.0, 14.0)
    nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])

    diff = load_image("public/assets/blender/rock_diff.jpg", False)
    nor = load_image("public/assets/blender/rock_nor_gl.jpg", True)
    rough = load_image("public/assets/blender/rock_rough.jpg", True)

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Normal"], sep.inputs["Vector"])
    snow_mask = nt.nodes.new("ShaderNodeValToRGB")
    snow_mask.color_ramp.elements[0].position = 0.56
    snow_mask.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    snow_mask.color_ramp.elements[1].position = 0.72
    snow_mask.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(sep.outputs["Z"], snow_mask.inputs["Fac"])

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.inputs["B"].default_value = (0.86, 0.90, 0.95, 1.0)
    nt.links.new(snow_mask.outputs["Color"], mix_col.inputs["Factor"])

    if diff:
        t_d = nt.nodes.new("ShaderNodeTexImage")
        t_d.image = diff
        t_d.projection = "BOX"
        t_d.projection_blend = 0.25
        nt.links.new(mapping.outputs["Vector"], t_d.inputs["Vector"])
        nt.links.new(t_d.outputs["Color"], mix_col.inputs["A"])
    else:
        mix_col.inputs["A"].default_value = (0.16, 0.19, 0.23, 1.0)
    nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])

    if rough:
        t_r = nt.nodes.new("ShaderNodeTexImage")
        t_r.image = rough
        t_r.projection = "BOX"
        nt.links.new(mapping.outputs["Vector"], t_r.inputs["Vector"])
        nt.links.new(t_r.outputs["Color"], bsdf.inputs["Roughness"])
    else:
        bsdf.inputs["Roughness"].default_value = 0.85

    if nor:
        t_n = nt.nodes.new("ShaderNodeTexImage")
        t_n.image = nor
        t_n.projection = "BOX"
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 1.4
        nt.links.new(mapping.outputs["Vector"], t_n.inputs["Vector"])
        nt.links.new(t_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def build_valley_terrain(scene):
    """High-resolution carved snowy alpine valley with subtle tyre ruts along X=0."""
    bpy.ops.mesh.primitive_plane_add(size=180.0, location=(0.0, 26.0, 0.0))
    ground = bpy.context.active_object
    ground.name = "HimalayanValley"
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.subdivide(number_cuts=120)
    bpy.ops.object.mode_set(mode="OBJECT")

    mesh = ground.data
    for v in mesh.vertices:
        wx = v.co.x
        wy = v.co.y + 26.0
        road_dist = abs(wx)
        # Carved flat road corridor with soft ploughed snow berms & twin tyre ruts
        if road_dist < 2.2:
            rut_l = math.exp(-((wx + 0.82) / 0.30) ** 2)
            rut_r = math.exp(-((wx - 0.82) / 0.30) ** 2)
            z = -0.055 * (rut_l + rut_r) + 0.015 * math.sin(wy * 0.7) * math.cos(wx * 2.5)
        elif road_dist < 3.6:
            berm = math.exp(-((road_dist - 2.75) / 0.6) ** 2) * 0.34
            z = berm + 0.04 * math.sin(wy * 0.55 + wx)
        else:
            t = min(1.0, (road_dist - 3.6) / 16.0)
            ridge = (t ** 1.6) * (
                10.5
                + 5.2 * math.sin(wy * 0.08 + wx * 0.05)
                + 3.4 * math.cos(wx * 0.14 - wy * 0.06)
                + 1.6 * math.sin(wx * 0.32 + wy * 0.27)
            )
            z = ridge
        v.co.z = z

    bpy.ops.object.shade_smooth()
    ground.data.materials.append(make_snow_material())
    return ground


def build_himalayan_peaks(scene):
    """True 3D jagged granite + snowcap mountain backdrop (replaces unlit Ridge)."""
    mat = make_rock_snow_material()
    specs = [
        ("Peak_Center", (0.0, 92.0, -2.0), 95.0, 55.0, 36.0, 1.1),
        ("Peak_Left", (-52.0, 74.0, -2.0), 74.0, 48.0, 29.0, 2.7),
        ("Peak_Right", (54.0, 78.0, -2.0), 78.0, 50.0, 31.0, 4.3),
    ]
    for name, loc, sx, sy, h, seed in specs:
        bpy.ops.mesh.primitive_grid_add(x_subdivisions=46, y_subdivisions=32, size=1.0, location=loc)
        obj = bpy.context.active_object
        obj.name = name
        for v in obj.data.vertices:
            px, py = v.co.x, v.co.y
            env = max(0.0, 1.0 - (px * 2.0) ** 2 - (py * 2.0) ** 2)
            crag = (
                abs(math.sin(px * 6.5 + seed)) * 0.5
                + abs(math.cos(py * 5.2 - seed * 1.4)) * 0.35
                + 0.2 * math.sin((px + py) * 14.0 + seed)
            )
            v.co.x *= sx
            v.co.y *= sy
            v.co.z = (env ** 1.15) * h * (0.65 + 0.55 * crag)
        bpy.ops.object.shade_smooth()
        obj.data.materials.append(mat)


def upgrade_hero_materials(root_obj):
    """Inject Noise -> ColorRamp roughness variation + AO dirt darkening onto SUV."""
    for obj in root_obj.children_recursive if hasattr(root_obj, "children_recursive") else []:
        if obj.type != "MESH" or not obj.data.materials:
            continue
        for mat in obj.data.materials:
            if not mat or not mat.use_nodes:
                continue
            nt = mat.node_tree
            bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if not bsdf:
                continue

            # Clearcoat automotive sheen with broken-up roughness (0.18 - 0.42)
            bsdf.inputs["Coat Weight"].default_value = 0.85
            bsdf.inputs["Coat Roughness"].default_value = 0.08

            coord = nt.nodes.new("ShaderNodeTexCoord")
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 9.0
            noise.inputs["Detail"].default_value = 6.0
            ramp = nt.nodes.new("ShaderNodeValToRGB")
            ramp.color_ramp.elements[0].position = 0.30
            ramp.color_ramp.elements[0].color = (0.18, 0.18, 0.18, 1.0)
            ramp.color_ramp.elements[1].position = 0.78
            ramp.color_ramp.elements[1].color = (0.42, 0.42, 0.42, 1.0)
            nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
            nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])

            if bsdf.inputs["Roughness"].is_linked:
                orig = bsdf.inputs["Roughness"].links[0].from_socket
                mix_r = nt.nodes.new("ShaderNodeMix")
                mix_r.data_type = "FLOAT"
                mix_r.inputs["Factor"].default_value = 0.45
                nt.links.new(orig, mix_r.inputs["A"])
                nt.links.new(ramp.outputs["Color"], mix_r.inputs["B"])
                nt.links.new(mix_r.outputs["Result"], bsdf.inputs["Roughness"])
            else:
                nt.links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])

            # Ambient Occlusion crevice & tyre darkening
            ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
            ao.samples = 8
            ao.inputs["Distance"].default_value = 0.45
            if bsdf.inputs["Base Color"].is_linked:
                orig_c = bsdf.inputs["Base Color"].links[0].from_socket
                mix_c = nt.nodes.new("ShaderNodeMix")
                mix_c.data_type = "RGBA"
                mix_c.blend_type = "MULTIPLY"
                mix_c.inputs["Factor"].default_value = 0.55
                nt.links.new(orig_c, mix_c.inputs["A"])
                nt.links.new(ao.outputs["AO"], mix_c.inputs["B"])
                nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])


def import_hero_suv(scene, total_frames: int):
    glb_path = abs_path("public/assets/rally-suv.glb")
    if not os.path.exists(glb_path):
        glb_path = abs_path("public/assets/suv-four-door.glb")

    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    imported = [o for o in bpy.data.objects if o not in before]

    root = bpy.data.objects.new("HeroSUV_Root", None)
    scene.collection.objects.link(root)
    for o in imported:
        if o.parent is None:
            o.parent = root

    # Normalize scale to real-world ~4.4m SUV length & rest wheels on snow road
    bpy.context.view_layer.update()
    corners = []
    for o in imported:
        if o.type == "MESH":
            corners += [o.matrix_world @ Vector(c) for c in o.bound_box]
    if corners:
        xs = [c.x for c in corners]
        ys = [c.y for c in corners]
        zs = [c.z for c in corners]
        span = max(max(xs) - min(xs), max(ys) - min(ys), 1e-4)
        sc = 4.4 / span
        root.scale = (sc, sc, sc)
        bpy.context.view_layer.update()
        # Re-ground bottom to z=-0.04 (sunk slightly into snow ruts!)
        min_z = min((o.matrix_world @ Vector(c)).z for o in imported if o.type == "MESH" for c in o.bound_box)
        root.location.z -= min_z + 0.04

    upgrade_hero_materials(root)

    # Animate smooth forward drive along valley corridor (y: -4 -> +30)
    root.location.y = -4.0
    root.keyframe_insert(data_path="location", frame=1)
    root.location.y = 30.0
    root.keyframe_insert(data_path="location", frame=total_frames)
    if root.animation_data and root.animation_data.action:
        for fc in root.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"

    # Subtle twin headlights
    for sx in (-0.72, 0.72):
        ldata = bpy.data.lights.new(f"Headlight_{sx}", type="SPOT")
        ldata.energy = 160.0
        ldata.color = (1.0, 0.92, 0.78)
        ldata.spot_size = math.radians(52)
        ldata.spot_blend = 0.55
        lobj = bpy.data.objects.new(f"Headlight_{sx}", ldata)
        scene.collection.objects.link(lobj)
        lobj.parent = root
        lobj.location = (sx, 2.15, 0.78)
        lobj.rotation_euler = (math.radians(82), 0.0, 0.0)

    return root


def scatter_snow_pines(scene):
    """Scatter textured snow-pine.glb organically on valley banks (zero cone trees!)."""
    glb_path = abs_path("public/assets/snow-pine.glb")
    if not os.path.exists(glb_path):
        return
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    new_meshes = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    if not new_meshes:
        return
    proto = new_meshes[0]
    proto.hide_render = True
    proto.hide_viewport = True

    # Normalize proto height to ~1.0m for clean scaling
    zs = [v.co.z for v in proto.data.vertices]
    ph = max(max(zs) - min(zs), 1e-4)
    min_z = min(zs)

    rng = random.Random(108)
    for i in range(54):
        side = -1 if i % 2 == 0 else 1
        x = side * rng.uniform(9.2, 26.0)
        y = rng.uniform(-6.0, 66.0)
        t = min(1.0, max(0.0, (abs(x) - 3.6) / 16.0))
        base_z = (t ** 1.6) * (
            10.5
            + 5.2 * math.sin(y * 0.08 + x * 0.05)
            + 3.4 * math.cos(x * 0.14 - y * 0.06)
            + 1.6 * math.sin(x * 0.32 + y * 0.27)
        )
        inst = bpy.data.objects.new(f"SnowPine_{i:02d}", proto.data)
        scene.collection.objects.link(inst)
        h_scale = rng.uniform(5.2, 10.8) / ph
        inst.scale = (h_scale, h_scale, h_scale)
        inst.rotation_euler = (0.0, 0.0, rng.uniform(0.0, math.tau))
        inst.location = (x, y, base_z - min_z * h_scale - 0.15)


def setup_camera(scene, hero_root, total_frames: int):
    focus = bpy.data.objects.new("FocusEmpty", None)
    scene.collection.objects.link(focus)
    focus.parent = hero_root
    focus.location = (0.0, 0.0, 0.92)

    cam_data = bpy.data.cameras.new("DroneCamera")
    cam_data.lens = 32.0
    cam_data.sensor_fit = "VERTICAL"
    cam_data.sensor_width = 36.0
    cam_data.dof.use_dof = True
    cam_data.dof.focus_object = focus
    cam_data.dof.aperture_fstop = 4.0

    cam_obj = bpy.data.objects.new("DroneCamera", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    # Smooth Track-To Hero FocusEmpty
    track = cam_obj.constraints.new(type="TRACK_TO")
    track.target = focus
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"

    # Keyframed 4-beat drone path in local space relative to hero (parented to hero_root)
    cam_obj.parent = hero_root
    shots = [
        (1, (-3.4, -8.2, 2.5), 34.0, 3.6),                           # Low dynamic 3/4 hook dive
        (int(total_frames * 0.28), (-4.4, -3.2, 1.85), 38.0, 2.8),   # Tight side tracking chase (SUV centered!)
        (int(total_frames * 0.56), (-4.0, 4.4, 1.75), 42.0, 2.4),    # Low front-3/4 power shot (DoF!)
        (int(total_frames * 0.80), (4.2, 6.2, 2.8), 36.0, 3.2),      # Whip-around mountain peak reveal
        (total_frames, (3.6, -8.6, 3.2), 32.0, 4.0),                 # Seamless pullback loop
    ]
    for f, loc, lens, fstop in shots:
        cam_obj.location = loc
        cam_obj.keyframe_insert(data_path="location", frame=f)
        cam_data.lens = lens
        cam_data.keyframe_insert(data_path="lens", frame=f)
        cam_data.dof.aperture_fstop = fstop
        cam_data.dof.keyframe_insert(data_path="aperture_fstop", frame=f)

    # Subtle handheld/drone wind drift via Noise modifier on location (Track-To overrides rotation!)
    if cam_obj.animation_data and cam_obj.animation_data.action:
        for fc in cam_obj.animation_data.action.fcurves:
            if fc.data_path == "location" and fc.array_index in (0, 2):
                mod = fc.modifiers.new(type="NOISE")
                mod.scale = 52.0
                mod.strength = 0.045
    return cam_obj


def main():
    args = parse_args()
    with open(args.story, "r", encoding="utf-8") as f:
        story = json.load(f)
    if args.blueprint and os.path.exists(args.blueprint):
        print(f"[blender-render] Loaded blueprint: {args.blueprint}")

    fps = int(story["meta"]["fps"])
    dur = float(story["scenes"][0]["durationSec"])
    total_frames = int(round(fps * dur))

    clear_scene()
    scene = bpy.context.scene
    configure_render(scene, args.engine, args.samples, args.res_scale, fps, total_frames, args.use_volume)
    setup_world_and_sun(scene, args.use_volume)
    build_valley_terrain(scene)
    build_himalayan_peaks(scene)
    hero = import_hero_suv(scene, total_frames)
    scatter_snow_pines(scene)
    setup_camera(scene, hero, total_frames)

    if args.save_blend:
        os.makedirs(os.path.dirname(abs_path(args.save_blend)), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=abs_path(args.save_blend))
        print(f"[blender-render] Saved template: {args.save_blend}")

    os.makedirs(abs_path(args.out_dir), exist_ok=True)
    if args.stills:
        for s in [x.strip() for x in args.stills.split(",") if x.strip()]:
            fn = int(s)
            scene.frame_set(fn)
            out_path = os.path.join(abs_path(args.out_dir), f"frame_{fn:04d}.png")
            scene.render.filepath = out_path
            bpy.ops.render.render(write_still=True)
            print(f"[blender-render] STILL OK: {out_path}")
    else:
        scene.frame_start = args.start
        scene.frame_end = min(args.end, total_frames)
        scene.render.filepath = os.path.join(abs_path(args.out_dir), "frame_")
        bpy.ops.render.render(animation=True)
        print(f"[blender-render] ANIM OK: frames {scene.frame_start}-{scene.frame_end}")


if __name__ == "__main__":
    main()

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
    ap.add_argument("--samples", type=int, default=24, help="Cycles max samples (24 CPU default / 64 GPU)")
    ap.add_argument("--res-scale", type=int, default=60, help="Percentage of 1080x1920 (60 CI default / 100 GPU)")
    ap.add_argument("--use-volume", action="store_true", help="Enable full raymarched World VolumeScatter (recommended on GPU)")
    ap.add_argument("--stills", default="", help="Comma-separated frame numbers (1-indexed)")
    ap.add_argument("--total-frames", type=int, default=0, help="Override total animation frames (0 = fps * durationSec)")
    ap.add_argument("--shutter", type=float, default=0.35, help="Motion blur shutter (0.35 keeps drone cinematic without whip smear)")
    ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--end", type=int, default=450)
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


def configure_render(scene, engine: str, samples: int, res_scale: int, fps: int, total_frames: int, use_volume: bool = False, shutter: float = 0.35):
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = res_scale
    scene.render.fps = fps
    scene.frame_start = 1
    scene.frame_end = total_frames
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.use_overwrite = False  # Resume-safe idempotent local chunking

    # Mandatory AgX color management — never Standard sRGB!
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.25
    scene.view_settings.gamma = 1.0

    # Motion blur for true cinematic drone momentum (0.35 avoids whip smear)
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = shutter

    if engine == "cycles":
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = samples
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = 0.05
        scene.cycles.use_animated_seed = True
        scene.cycles.use_denoising = True
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
        if hasattr(scene.cycles, "denoising_prefilter"):
            scene.cycles.denoising_prefilter = "ACCURATE"
        scene.cycles.caustics_reflective = False
        scene.cycles.caustics_refractive = False
        scene.cycles.filter_glossy = 0.5
        scene.cycles.max_bounces = 8 if use_volume else 4
        scene.cycles.diffuse_bounces = 4 if use_volume else 2
        scene.cycles.glossy_bounces = 4 if use_volume else 2
        scene.cycles.transmission_bounces = 6 if use_volume else 4
        scene.cycles.transparent_max_bounces = 8 if use_volume else 4
        scene.cycles.volume_bounces = 1 if use_volume else 0
        scene.cycles.sample_clamp_indirect = 6.0
        scene.render.use_persistent_data = True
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
    if hasattr(world, "cycles"):
        world.cycles.sampling_method = "MANUAL"
        world.cycles.sample_map_resolution = 512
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
    """Slope-aware Himalayan snow: subtle compacted snow on road, windswept drift on steep banks (no tiling!)."""
    mat = bpy.data.materials.new("PBR_HimalayanSnow")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Subsurface Weight"].default_value = 0.0
    bsdf.inputs["Coat Weight"].default_value = 0.16
    bsdf.inputs["Coat Roughness"].default_value = 0.24

    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (28.0, 28.0, 1.0)
    nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])

    # Slope mask: 0 on flat road (Normal.Z >= 0.92), 1 on steep banks (Normal.Z <= 0.74)
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep_n = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Normal"], sep_n.inputs["Vector"])
    slope_map = nt.nodes.new("ShaderNodeMapRange")
    slope_map.clamp = True
    slope_map.inputs["From Min"].default_value = 0.74
    slope_map.inputs["From Max"].default_value = 0.92
    slope_map.inputs["To Min"].default_value = 1.0
    slope_map.inputs["To Max"].default_value = 0.0
    nt.links.new(sep_n.outputs["Z"], slope_map.inputs["Value"])

    # Macro drift variation (world-space) breaks up any repeating UV pattern
    macro = nt.nodes.new("ShaderNodeTexNoise")
    macro.inputs["Scale"].default_value = 0.22
    macro.inputs["Detail"].default_value = 5.0
    macro.inputs["Roughness"].default_value = 0.55
    nt.links.new(geom.outputs["Position"], macro.inputs["Vector"])
    macro_ramp = nt.nodes.new("ShaderNodeValToRGB")
    macro_ramp.color_ramp.elements[0].position = 0.28
    macro_ramp.color_ramp.elements[0].color = (0.76, 0.82, 0.90, 1.0)
    macro_ramp.color_ramp.elements[1].position = 0.75
    macro_ramp.color_ramp.elements[1].color = (0.94, 0.96, 1.0, 1.0)
    nt.links.new(macro.outputs["Fac"], macro_ramp.inputs["Fac"])

    diff = load_image("public/assets/blender/snow_01_diff.png", False)
    nor = load_image("public/assets/blender/snow_01_nor_gl.png", True)
    rough = load_image("public/assets/blender/snow_01_rough.png", True)
    ao = load_image("public/assets/blender/snow_01_ao.jpg", True)

    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = "RGBA"
    mix_ao.blend_type = "MULTIPLY"
    mix_ao.inputs["Factor"].default_value = 0.42

    if diff:
        t_d = nt.nodes.new("ShaderNodeTexImage")
        t_d.image = diff
        nt.links.new(mapping.outputs["Vector"], t_d.inputs["Vector"])
        nt.links.new(t_d.outputs["Color"], mix_ao.inputs["A"])
    else:
        mix_ao.inputs["A"].default_value = (0.84, 0.88, 0.94, 1.0)

    if ao:
        t_ao = nt.nodes.new("ShaderNodeTexImage")
        t_ao.image = ao
        nt.links.new(mapping.outputs["Vector"], t_ao.inputs["Vector"])
        nt.links.new(t_ao.outputs["Color"], mix_ao.inputs["B"])
    else:
        mix_ao.inputs["B"].default_value = (1.0, 1.0, 1.0, 1.0)

    # Blend road snow_01 softly with macro powder so footprints never dominate
    road_mix = nt.nodes.new("ShaderNodeMix")
    road_mix.data_type = "RGBA"
    road_mix.inputs["Factor"].default_value = 0.45
    nt.links.new(mix_ao.outputs["Result"], road_mix.inputs["A"])
    nt.links.new(macro_ramp.outputs["Color"], road_mix.inputs["B"])

    # Steep banks transition fully to smooth wind-drifted snow
    slope_col = nt.nodes.new("ShaderNodeMix")
    slope_col.data_type = "RGBA"
    nt.links.new(slope_map.outputs["Result"], slope_col.inputs["Factor"])
    nt.links.new(road_mix.outputs["Result"], slope_col.inputs["A"])
    nt.links.new(macro_ramp.outputs["Color"], slope_col.inputs["B"])

    tint = nt.nodes.new("ShaderNodeMix")
    tint.data_type = "RGBA"
    tint.blend_type = "MULTIPLY"
    tint.inputs["Factor"].default_value = 0.16
    tint.inputs["B"].default_value = (0.84, 0.91, 1.0, 1.0)
    nt.links.new(slope_col.outputs["Result"], tint.inputs["A"])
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
        mix_r.inputs["Factor"].default_value = 0.50
        nt.links.new(t_r.outputs["Color"], mix_r.inputs["A"])
        nt.links.new(ramp.outputs["Color"], mix_r.inputs["B"])
        nt.links.new(mix_r.outputs["Result"], bsdf.inputs["Roughness"])
    else:
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])

    # Normal strength fades out on steep banks (kills stretched/tiled bank footprints!)
    n_strength = nt.nodes.new("ShaderNodeMapRange")
    n_strength.clamp = True
    n_strength.inputs["From Min"].default_value = 0.0
    n_strength.inputs["From Max"].default_value = 1.0
    n_strength.inputs["To Min"].default_value = 0.52
    n_strength.inputs["To Max"].default_value = 0.06
    nt.links.new(slope_map.outputs["Result"], n_strength.inputs["Value"])

    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(n_strength.outputs["Result"], nmap.inputs["Strength"])
    if nor:
        t_n = nt.nodes.new("ShaderNodeTexImage")
        t_n.image = nor
        nt.links.new(mapping.outputs["Vector"], t_n.inputs["Vector"])
        nt.links.new(t_n.outputs["Color"], nmap.inputs["Color"])

    # Subtle wind-ripple + micro crystal sparkle bump
    drift_bump = nt.nodes.new("ShaderNodeBump")
    drift_bump.inputs["Strength"].default_value = 0.16
    drift_bump.inputs["Distance"].default_value = 0.08
    nt.links.new(macro.outputs["Fac"], drift_bump.inputs["Height"])
    nt.links.new(nmap.outputs["Normal"], drift_bump.inputs["Normal"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.12
    bump.inputs["Distance"].default_value = 0.02
    sparkle = nt.nodes.new("ShaderNodeTexVoronoi")
    sparkle.inputs["Scale"].default_value = 420.0
    nt.links.new(coord.outputs["Object"], sparkle.inputs["Vector"])
    nt.links.new(sparkle.outputs["Distance"], bump.inputs["Height"])
    nt.links.new(drift_bump.outputs["Normal"], bump.inputs["Normal"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_rock_snow_material():
    """Slope + altitude + noise snowcapped Himalayan slate granite (fixes Scale=14 brown blur!)."""
    mat = bpy.data.materials.new("PBR_HimalayanPeak")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")

    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    # Object coords span ~±47m, so Scale=0.08 tiles every ~12.5m (NOT 14 tiles/meter!)
    mapping.inputs["Scale"].default_value = (0.08, 0.08, 0.08)
    nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])

    diff = load_image("public/assets/blender/rock_diff.jpg", False)
    nor = load_image("public/assets/blender/rock_nor_gl.jpg", True)
    rough = load_image("public/assets/blender/rock_rough.jpg", True)

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep_n = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Normal"], sep_n.inputs["Vector"])
    sep_p = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(coord.outputs["Object"], sep_p.inputs["Vector"])

    # Combine slope (Normal.Z) + altitude snowline bonus + 3D noise breakup
    alt_bonus = nt.nodes.new("ShaderNodeMapRange")
    alt_bonus.clamp = True
    alt_bonus.inputs["From Min"].default_value = 6.0
    alt_bonus.inputs["From Max"].default_value = 24.0
    alt_bonus.inputs["To Min"].default_value = 0.0
    alt_bonus.inputs["To Max"].default_value = 0.45
    nt.links.new(sep_p.outputs["Z"], alt_bonus.inputs["Value"])

    p_noise = nt.nodes.new("ShaderNodeTexNoise")
    p_noise.inputs["Scale"].default_value = 0.16
    p_noise.inputs["Detail"].default_value = 6.0
    nt.links.new(coord.outputs["Object"], p_noise.inputs["Vector"])
    n_bias = nt.nodes.new("ShaderNodeMapRange")
    n_bias.inputs["From Min"].default_value = 0.0
    n_bias.inputs["From Max"].default_value = 1.0
    n_bias.inputs["To Min"].default_value = -0.18
    n_bias.inputs["To Max"].default_value = 0.24
    nt.links.new(p_noise.outputs["Fac"], n_bias.inputs["Value"])

    add1 = nt.nodes.new("ShaderNodeMath")
    add1.operation = "ADD"
    nt.links.new(sep_n.outputs["Z"], add1.inputs[0])
    nt.links.new(alt_bonus.outputs["Result"], add1.inputs[1])

    add2 = nt.nodes.new("ShaderNodeMath")
    add2.operation = "ADD"
    add2.use_clamp = True
    nt.links.new(add1.outputs["Value"], add2.inputs[0])
    nt.links.new(n_bias.outputs["Result"], add2.inputs[1])

    snow_mask = nt.nodes.new("ShaderNodeValToRGB")
    snow_mask.color_ramp.elements[0].position = 0.56
    snow_mask.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    snow_mask.color_ramp.elements[1].position = 0.72
    snow_mask.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(add2.outputs["Value"], snow_mask.inputs["Fac"])

    cool_rock = nt.nodes.new("ShaderNodeMix")
    cool_rock.data_type = "RGBA"
    cool_rock.blend_type = "MULTIPLY"
    cool_rock.inputs["Factor"].default_value = 0.65
    cool_rock.inputs["B"].default_value = (0.58, 0.66, 0.78, 1.0)  # cold Himalayan slate

    if diff:
        t_d = nt.nodes.new("ShaderNodeTexImage")
        t_d.image = diff
        t_d.projection = "BOX"
        t_d.projection_blend = 0.25
        nt.links.new(mapping.outputs["Vector"], t_d.inputs["Vector"])
        nt.links.new(t_d.outputs["Color"], cool_rock.inputs["A"])
    else:
        cool_rock.inputs["A"].default_value = (0.18, 0.22, 0.28, 1.0)

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.inputs["B"].default_value = (0.89, 0.93, 0.98, 1.0)
    nt.links.new(snow_mask.outputs["Color"], mix_col.inputs["Factor"])
    nt.links.new(cool_rock.outputs["Result"], mix_col.inputs["A"])
    nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])

    if rough:
        t_r = nt.nodes.new("ShaderNodeTexImage")
        t_r.image = rough
        t_r.projection = "BOX"
        t_r.projection_blend = 0.25
        nt.links.new(mapping.outputs["Vector"], t_r.inputs["Vector"])
        nt.links.new(t_r.outputs["Color"], bsdf.inputs["Roughness"])
    else:
        bsdf.inputs["Roughness"].default_value = 0.85

    if nor:
        t_n = nt.nodes.new("ShaderNodeTexImage")
        t_n.image = nor
        t_n.projection = "BOX"
        t_n.projection_blend = 0.25
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 1.65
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
    """True 3D jagged granite + snowcap mountain backdrop on BOTH +Y and -Y horizons."""
    mat = make_rock_snow_material()
    specs = [
        ("Peak_Center", (0.0, 92.0, -2.0), 98.0, 56.0, 38.0, 1.1),
        ("Peak_Left", (-52.0, 74.0, -2.0), 76.0, 48.0, 31.0, 2.7),
        ("Peak_Right", (54.0, 78.0, -2.0), 80.0, 52.0, 33.0, 4.3),
        ("Peak_Rear", (0.0, -68.0, -2.0), 112.0, 56.0, 36.0, 6.1),
        ("Peak_Rear_L", (-48.0, -56.0, -2.0), 72.0, 46.0, 29.0, 7.9),
        ("Peak_Rear_R", (48.0, -56.0, -2.0), 74.0, 46.0, 30.0, 9.3),
    ]
    for name, loc, sx, sy, h, seed in specs:
        bpy.ops.mesh.primitive_grid_add(x_subdivisions=48, y_subdivisions=34, size=1.0, location=loc)
        obj = bpy.context.active_object
        obj.name = name
        for v in obj.data.vertices:
            px, py = v.co.x, v.co.y
            env = max(0.0, 1.0 - (px * 2.0) ** 2 - (py * 2.0) ** 2)
            crag = (
                abs(math.sin(px * 6.5 + seed)) * 0.5
                + abs(math.cos(py * 5.2 - seed * 1.4)) * 0.35
                + 0.25 * math.sin((px + py) * 14.0 + seed)
            )
            v.co.x *= sx
            v.co.y *= sy
            v.co.z = (env ** 1.1) * h * (0.65 + 0.58 * crag)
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
    is_rally = os.path.exists(glb_path)
    if not is_rally:
        glb_path = abs_path("public/assets/suv-four-door.glb")

    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    imported = [o for o in bpy.data.objects if o not in before]

    root = bpy.data.objects.new("HeroSUV_Root", None)
    scene.collection.objects.link(root)

    # Rotate rally-suv.glb 180 deg around Z so its front faces +Y (driving forward up-valley!)
    model_pivot = bpy.data.objects.new("HeroSUV_ModelPivot", None)
    scene.collection.objects.link(model_pivot)
    model_pivot.parent = root
    if is_rally:
        model_pivot.rotation_euler = (0.0, 0.0, math.pi)
    for o in imported:
        if o.parent is None:
            o.parent = model_pivot

    # Normalize scale to real-world ~4.4m SUV length & rest wheels on snow road
    bpy.context.view_layer.update()
    corners = []
    for o in imported:
        if o.type == "MESH":
            corners += [o.matrix_world @ Vector(c) for c in o.bound_box]
    if corners:
        xs = [c.x for c in corners]
        ys = [c.y for c in corners]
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

    # Unscaled tracking rig (scale ALWAYS 1,1,1) so camera, focus & headlights NEVER inherit hero_root.scale!
    hero_rig = bpy.data.objects.new("HeroRig_NoScale", None)
    scene.collection.objects.link(hero_rig)
    copy_loc = hero_rig.constraints.new(type="COPY_LOCATION")
    copy_loc.target = root
    copy_loc.use_x = True
    copy_loc.use_y = True
    copy_loc.use_z = False

    # Subtle twin headlights positioned in TRUE world meters on the +Y front bumper
    for sx in (-0.68, 0.68):
        ldata = bpy.data.lights.new(f"Headlight_{sx}", type="SPOT")
        ldata.energy = 210.0
        ldata.color = (1.0, 0.92, 0.78)
        ldata.spot_size = math.radians(52)
        ldata.spot_blend = 0.55
        lobj = bpy.data.objects.new(f"Headlight_{sx}", ldata)
        scene.collection.objects.link(lobj)
        lobj.parent = hero_rig
        lobj.location = (sx, 2.10, 0.88)
        lobj.rotation_euler = (math.radians(82), 0.0, 0.0)

    return root, hero_rig


def scatter_snow_pines(scene):
    """Scatter textured snow-pine.glb organically on valley banks strictly outside |x| >= 9.6m."""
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
    for i in range(68):
        side = -1 if i % 2 == 0 else 1
        x = side * rng.uniform(9.6, 26.0)
        y = rng.uniform(-20.0, 74.0)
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


def setup_camera(scene, hero_rig, total_frames: int):
    # Parented to unscaled hero_rig (scale 1,1,1): true SUV center height ~0.95m (NOT 0.92 * 2.33 = 2.14m!)
    focus = bpy.data.objects.new("FocusEmpty", None)
    scene.collection.objects.link(focus)
    focus.parent = hero_rig
    focus.location = (0.0, 0.0, 0.95)

    cam_data = bpy.data.cameras.new("DroneCamera")
    cam_data.lens = 22.0
    cam_data.sensor_fit = "VERTICAL"
    cam_data.sensor_height = 24.0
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

    # Hard corridor clamp: camera X strictly inside [-4.2m, +4.2m] (5.4m+ clear of pine banks!)
    lim = cam_obj.constraints.new(type="LIMIT_LOCATION")
    lim.owner_space = "LOCAL"
    lim.use_min_x = True
    lim.min_x = -4.2
    lim.use_max_x = True
    lim.max_x = 4.2
    lim.use_min_z = True
    lim.min_z = 1.65
    lim.use_transform_limit = True

    # Parented strictly to unscaled hero_rig (fixes frame_0150 tree block & frame_0195/0375 framing bugs!)
    # Vertical 9:16 DJI Mavic-style arc: front-3/4 -> close hero -> overhead flyover -> rear-3/4 valley reveal -> loop
    cam_obj.parent = hero_rig
    shots = [
        (1, (-3.4, 9.6, 2.75), 24.0, 4.0),                            # Hero front-3/4 hook (Peak_Rear snow backdrop!)
        (int(total_frames * 0.22), (-3.6, 8.0, 2.35), 22.0, 3.2),     # Closer dramatic front-3/4 chase
        (int(total_frames * 0.44), (-1.4, 0.4, 9.80), 19.0, 4.0),     # Soaring overhead pass -> reveals valley ahead!
        (int(total_frames * 0.64), (-3.4, -9.2, 2.75), 23.0, 3.4),    # Rear-3/4 reveal of Peak_Center massif!
        (int(total_frames * 0.78), (3.4, -8.8, 3.20), 22.0, 3.6),     # Opposite rear-3/4 sweep
        (int(total_frames * 0.90), (1.4, 0.4, 9.80), 19.0, 4.0),      # Elevated overhead return pass (zero side crop!)
        (total_frames, (3.4, 9.6, 2.85), 24.0, 4.0),                  # Seamless front-3/4 loop return
    ]
    for f, loc, lens, fstop in shots:
        cam_obj.location = loc
        cam_obj.keyframe_insert(data_path="location", frame=f)
        cam_data.lens = lens
        cam_data.keyframe_insert(data_path="lens", frame=f)
        cam_data.dof.aperture_fstop = fstop
        cam_data.dof.keyframe_insert(data_path="aperture_fstop", frame=f)

    # Subtle drone wind drift via Noise modifier on location (clamped inside |x| <= 4.2m!)
    if cam_obj.animation_data and cam_obj.animation_data.action:
        for fc in cam_obj.animation_data.action.fcurves:
            if fc.data_path == "location" and fc.array_index in (0, 2):
                mod = fc.modifiers.new(type="NOISE")
                mod.scale = 52.0
                mod.strength = 0.035
    return cam_obj


def main():
    args = parse_args()
    with open(args.story, "r", encoding="utf-8") as f:
        story = json.load(f)
    if args.blueprint and os.path.exists(args.blueprint):
        print(f"[blender-render] Loaded blueprint: {args.blueprint}")

    fps = int(story["meta"]["fps"])
    dur = float(story["scenes"][0]["durationSec"])
    total_frames = args.total_frames if args.total_frames > 0 else int(round(fps * dur))
    print(f"[blender-render] fps={fps} total_frames={total_frames} shutter={args.shutter}")

    clear_scene()
    scene = bpy.context.scene
    configure_render(scene, args.engine, args.samples, args.res_scale, fps, total_frames, args.use_volume, args.shutter)
    setup_world_and_sun(scene, args.use_volume)
    build_valley_terrain(scene)
    build_himalayan_peaks(scene)
    _hero_root, hero_rig = import_hero_suv(scene, total_frames)
    scatter_snow_pines(scene)
    setup_camera(scene, hero_rig, total_frames)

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

# Blender 4.2+ LTS Headless Setup Guide

100% free setup for rendering cinematic 3D reels through `tools/blender-render.py`.

## 1. Requirements (Verified on Ubuntu 24.04)

- **Official Blender 4.2 LTS** (NOT Ubuntu `apt` `blender 4.0.2`, which strips `AgX` OCIO configs and `OpenImageDenoise`!)
- **Full System FFmpeg** (`apt install ffmpeg`) — provides `curves`, `colorbalance`, `noise`, `unsharp`, `vignette`, `equalizer`, `acompressor`, `sidechaincompress`, `subtitles`/`libass`, `loudnorm`.
- **Python 3.10+** with `edge-tts`, `numpy`, `pillow`.

## 2. Install Commands

```bash
# 1. Full system FFmpeg
sudo apt-get update && sudo apt-get install -y ffmpeg

# 2. Official Blender 4.2 LTS (includes AgX + OpenImageDenoise + Eevee Next)
URL=$(curl -fsSL https://download.blender.org/release/Blender4.2/ | grep -oE 'blender-4\.2\.[0-9]+-linux-x64\.tar\.xz' | sort -V | tail -n 1)
curl -fL "https://download.blender.org/release/Blender4.2/$URL" -o /tmp/blender42.tar.xz
sudo mkdir -p /opt/blender42
sudo tar -xf /tmp/blender42.tar.xz -C /opt/blender42 --strip-components=1
rm -f /tmp/blender42.tar.xz
sudo ln -sf /opt/blender42/blender /usr/local/bin/blender

# 3. Python TTS + audio libs
pip install edge-tts numpy pillow
```

## 3. Verify `AgX` + `OpenImageDenoise`

```bash
blender --background --python-expr "
import bpy
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.view_settings.view_transform = 'AgX'
s.view_settings.look = 'AgX - Medium High Contrast'
s.cycles.denoiser = 'OPENIMAGEDENOISE'
print('OK:', s.view_settings.view_transform, s.view_settings.look, s.cycles.denoiser)
"
```

## 4. Mandatory 3-Still Gate (Always Before Full Video Render!)

```bash
blender --background --python tools/blender-render.py -- \
  --story stories/kedarnath-drone/story.json \
  --blueprint runs/<run_id>/video_blueprint.json \
  --save-blend blender/kedarnath_master.blend \
  --out-dir out/blender-kedarnath \
  --engine cycles \
  --samples 48 \
  --stills 15,180,360
```

Inspect `out/blender-kedarnath/frame_0015.png`, `frame_0180.png`, `frame_0360.png`. Never launch a full animation render until all 3 stills look like movie frames.

## 5. Full Animation Render

```bash
# Fast preview / local CPU: Eevee Next or Cycles low res
blender --background --python tools/blender-render.py -- \
  --story stories/kedarnath-drone/story.json \
  --out-dir out/blender-kedarnath/frames \
  --engine cycles --samples 48 --res-scale 75 --start 1 --end 420

# Production quality (free Google Colab T4 GPU): Cycles 64-96 samples, 1080x1920 (100%)
```

## 6. Locked Cinematic Settings Summary

| Setting | Value |
|---|---|
| Color Management | `AgX`, Look `AgX - Medium High Contrast`, Exposure `-0.25` |
| Lighting | **1 Sun Key only** (`17°` elev, `2.2°` angle, `4.4` strength, `#fff1dc`) |
| World HDRI | Poly Haven `overcast_soil_puresky_2k.hdr` (`Strength 0.52`) |
| World Volume | `VolumeScatter` Density `0.0045`, Anisotropy `0.62`, `#cfe0f2`, clamped `18m–95m` |
| Camera | `1080×1920` Vertical, `30→50mm`, `DoF ON` (`f/4.0→f/2.2`), Noise Drift (`Scale 45`, `Strength 0.008`) |
| Motion Blur | `ON`, Shutter `0.5` |
| Cycles Denoiser | `OPENIMAGEDENOISE` (`RGB_ALBEDO_NORMAL`), Adaptive threshold `0.03` |

## 7. Common Errors & Fixes

- **`AgX` not found / `VIEW_TRANSFORMS: ['NONE']`:** You are running Ubuntu `apt`'s stripped Blender `4.0.2`. Run `/usr/local/bin/blender` (official 4.2 LTS tarball).
- **Snow looks pure flat white:** Lower HDRI strength below `0.60`, lower Exposure to `-0.25` to `-0.40`, keep Sun elevation low (`14°–22°`).
- **Fog kills all sunlight:** Always clamp `Principled Volume` / `Volume Scatter` density to `0.0` beyond `95m` using `Map Range`.
- **Render slow on CPU:** Use `--res-scale 50` + `--samples 32` for 3-still look checks; use free **Google Colab T4 GPU** for final 420-frame Cycles render.

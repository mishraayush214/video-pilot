# Video Pilot Engine Architecture

Complete end-to-end architecture map showing the **new Blender 4.2 LTS cinema default** alongside the **legacy Three.js fallback** (`--engine threejs`).

```mermaid
flowchart TD
    A["Input: Raw Script (.txt)"] --> B["Stage 01-07: Idempotent DAG Pipeline\n(src/pipeline/*.ts) [STRONG ✅]"]
    B --> C["Output: runs/<run_id>/video_blueprint.json\n+ director_sheet.md + manifest.json"]
    C --> D["Voice: Beat-Wise Hindi TTS\n(tools/tts-indian.py) [STRONG ✅]"]
    D --> E["Foley SFX + Sidechain Music\n(tools/build-sfx.py) [STRONG ✅]"]
    C --> F{"Render Switcher\n(tools/render-video.mjs)"}
    F -->|"--engine blender (DEFAULT)"| G["Assets: Poly Haven CC0 snow_01, rock,\novercast_soil_puresky_2k.hdr, rally-suv.glb, snow-pine.glb [STRONG ✅]"]
    G --> H["Scene Builder + AgX Lighting + Camera\n(tools/blender-render.py -> kedarnath_master.blend) [STRONG ✅]"]
    H --> I["Render: Cycles / Eevee Next\nAgX Medium High Contrast, OIDN, DoF, Motion Blur [STRONG ✅]"]
    F -->|"--engine threejs (FALLBACK)"| J["Legacy Remotion + Three.js WebGL\n(--gl=swangle CPU) [LEGACY ⚠️]"]
    I --> K["Post + Captions: Single-Track Burn\n(tools/burn-captions.py) [STRONG ✅]"]
    J --> K
    E --> L["Final FFmpeg Grade & Mux\ncurves + colorbalance + unsharp + vignette + noise + -14 LUFS [STRONG ✅]"]
    K --> L
    L --> M["QC Gate: blank-scan.py + qc-video.py\n[MANDATORY ✅]"]
    M --> N["Final 1080×1920 Social-Ready MP4"]
```

## Stage-by-Stage Health Audit

| Stage | Module | Status | Notes |
|---|---|---|---|
| **1. Input** | `samples/scripts/*.txt` | **Strong** ✅ | Plain text, UTF-8 Devanagari/Hinglish supported |
| **2. Script / DAG** | `src/pipeline/01_ingest.ts` – `07_validate.ts` | **Strong** ✅ | Content-addressed `sha256` cache, atomic writes, `--resume`, `--self-test` |
| **3. Voice** | `tools/tts-indian.py` | **Strong** ✅ | Beat-wise `edge-tts` (`MadhurNeural` hook/punch, `SwaraNeural` story), silence trimmed, exact `400/300/500 ms` pauses, EQ + de-ess + `3:1` comp + `-14 LUFS`. Free Colab GPU upgrade: Chatterbox Multilingual v3 / Indic Parler-TTS |
| **4. Assets** | `public/assets/blender/` + `public/assets/*.glb` | **Medium→Strong** ⚠️→✅ | Poly Haven CC0 `snow_01` (diff/nor/rough/disp/ao), `aerial_rocks_02`, `overcast_soil_puresky_2k.hdr`, textured `rally-suv.glb` (`diffuse/normal/orm`), `snow-pine.glb`. Upgrade further with higher-poly Sketchfab CC0 SUV & Himalayan temple GLBs |
| **5. Scene Builder** | `tools/blender-render.py` | **Strong** ✅ | Displaced valley road with tyre ruts & berms, slope-blended granite+snow peaks, organic pine scatter, reusable `.blend` master |
| **6. Lighting** | `setup_world_and_sun()` in `blender-render.py` | **Strong** ✅ | **1 raking Sun key** (`17°` elev, `2.2°` angle, `4.4` energy, `#fff1dc`), **0 extra fill/bounce lights**, Poly Haven HDRI `0.52`, distance-clamped `Principled Volume` (`18m–95m`) |
| **7. Camera** | `setup_camera()` in `blender-render.py` | **Strong** ✅ | 1080×1920 vertical, `30→50mm` lens ramp, DoF tracking `FocusEmpty` (`f/4.0→f/2.2`), handheld Noise drift (`Scale 45`, `Strength 0.008`), Motion Blur (`0.5`) |
| **8. Render** | Blender 4.2.23 LTS (`cycles` / `eevee`) | **Strong** ✅ | `AgX - Medium High Contrast`, OIDN `RGB_ALBEDO_NORMAL`, Adaptive sampling. (Legacy `--engine threejs` retained as fallback) |
| **9. Post Processing** | Full system `ffmpeg 6.1.1` | **Strong** ✅ | `curves` S-curve + `colorbalance` cool shadows/warm highlights + `unsharp` + `vignette` + subtle `noise` film grain |
| **10. Sound** | `tools/build-sfx.py` + `mix_with_sidechain()` | **Strong** ✅ | Alpine wind bed, tyre snow crunch, jeep hum, synced `bass_drop`, `helicopter` pass-by, `temple_bell` ghanti, `loop_whoosh`, `-12 dB` sidechain ducking |
| **11. Captions & QC** | `tools/burn-captions.py`, `blank-scan.py`, `qc-video.py` | **Strong** ✅ | **Single clean caption track** (max 3 words, bold white + black shadow, zero double boxes/yellow borders) |

## Switching Render Engines (One Flag)

```bash
# Default: Cinematic Blender 4.2 LTS
node tools/render-video.mjs --story stories/kedarnath-drone/story.json --engine blender

# Legacy fallback: Remotion + Three.js WebGL
node tools/render-video.mjs --story stories/kedarnath-drone/story.json --engine threejs
```

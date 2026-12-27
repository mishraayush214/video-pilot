#!/usr/bin/env python3
"""Voice step: story.json narration -> Kokoro wav per scene + timings.json.
Kokoro-82M Apache-2.0, Hindi male hm_omega, local CPU, zero spend.
Usage: python3 tools/voice.py stories/kashmir-jeep/story.json [outdir]
If kokoro package/model is unavailable, exits with exact error (no fake audio).
Scene duration in story.json is a target; timings.json records measured
duration so render can fit-voice from actual audio.
"""
import json, os, sys, wave

def main():
    story_path = sys.argv[1]
    outdir = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(story_path), "audio")
    story = json.load(open(story_path))
    if story["voice"].get("overrideFile"):
        print(json.dumps({"override": story["voice"]["overrideFile"], "note": "supplied voice, measure with ffprobe"}))
        return
    # kokoro-onnx route (proven in Gandhi test): model+voices files via env or ./kokoro/
    model = os.environ.get("KOKORO_MODEL", "kokoro/kokoro-v1.0.onnx")
    voices = os.environ.get("KOKORO_VOICES", "kokoro/voices-v1.0.bin")
    pylibs = os.environ.get("KOKORO_PYLIBS")
    if pylibs: sys.path.insert(0, pylibs)
    try:
        from kokoro_onnx import Kokoro
        k = Kokoro(model, voices)
    except Exception as e:
        print(f"ERROR kokoro unavailable: {type(e).__name__}: {e}", file=sys.stderr)
        sys.exit(2)
    os.makedirs(outdir, exist_ok=True)
    timings = []
    for scene in story["scenes"]:
        import numpy as np
        audio, sr = k.create(scene["narration"], voice=story["voice"]["voice"],
                             speed=story["voice"]["speed"], lang="hi")
        audio = np.asarray(audio, dtype="float32")
        path = os.path.join(outdir, f"{scene['id']}.wav")
        pcm = (np.clip(audio, -1, 1) * 32767).astype("<i2")
        with wave.open(path, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())
        timings.append({"scene": scene["id"], "file": path, "durationSec": round(len(audio) / sr, 3),
                        "targetSec": scene["durationSec"]})
    json.dump(timings, open(os.path.join(outdir, "timings.json"), "w"), indent=2)
    print(json.dumps(timings, indent=2))

if __name__ == "__main__":
    main()

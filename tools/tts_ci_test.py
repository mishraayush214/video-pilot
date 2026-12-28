#!/usr/bin/env python3
"""Chatterbox Multilingual V3 Hindi CI test. Default voice only (public repo:
never commit a personal reference clip). Times every generation."""
import argparse, inspect, json, os, resource, time
from pathlib import Path

LINES = [
    ("line1", "दोस्तों, आज हम एक ऐसे राज़ की बात करेंगे, जो सालों तक छिपा रहा।"),
    ("line2", "लेकिन असली ट्विस्ट तो इसके बाद आया, और सब हैरान रह गए।"),
]

def rss_gb():
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6  # KB -> GB (Linux)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", default="out")
    args = ap.parse_args()
    out = Path(args.out_dir); out.mkdir(parents=True, exist_ok=True)
    manifest = {"model": "ChatterboxMultilingualTTS t3_model=v3 language_id=hi",
                "watermark": "PerTh (upstream, every output)", "runs": []}

    import torch
    torch.set_num_threads(4)
    manifest["torch"] = torch.__version__
    import torchaudio as ta
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS

    t0 = time.time()
    model = ChatterboxMultilingualTTS.from_pretrained(device="cpu", t3_model="v3")
    manifest["load_seconds"] = round(time.time() - t0, 1)
    manifest["rss_gb_after_load"] = round(rss_gb(), 2)
    print(f"loaded in {manifest['load_seconds']}s rss={manifest['rss_gb_after_load']}GB", flush=True)

    supported = set(inspect.signature(model.generate).parameters)
    manifest["generate_params"] = sorted(supported)
    ex_b = float(os.environ.get("EXAGGERATION_B", "0.7"))
    jobs = [(LINES[0][0] + "_ex0.5", LINES[0][1], 0.5),
            (LINES[0][0] + f"_ex{ex_b}", LINES[0][1], ex_b),
            (LINES[1][0] + "_ex0.5", LINES[1][1], 0.5)]

    for name, text, ex in jobs:
        kw = {"language_id": "hi"}
        if "exaggeration" in supported: kw["exaggeration"] = ex
        if "cfg_weight" in supported: kw["cfg_weight"] = 0.5
        t0 = time.time()
        wav = model.generate(text, **kw)
        secs = round(time.time() - t0, 1)
        path = out / f"{name}.wav"
        ta.save(str(path), wav, model.sr)
        dur = round(wav.shape[-1] / model.sr, 2)
        manifest["runs"].append({"file": path.name, "text": text, "kwargs": kw,
            "gen_seconds": secs, "audio_seconds": dur,
            "rtf": round(secs / dur, 2) if dur else None,
            "rss_gb_peak": round(rss_gb(), 2)})
        print(manifest["runs"][-1], flush=True)
        (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()

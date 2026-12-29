#!/usr/bin/env python3
"""Chatterbox Multilingual V3 Hindi narration for all stories (CI, CPU).
MIT licence, default voice only, PerTh watermark on every output (upstream).
Reads narrationTts from stories/*/story.json, writes out/narration-<id>.wav"""
import json, os, time
from pathlib import Path
import torch, torchaudio as ta
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
torch.set_num_threads(4)
out=Path("out"); out.mkdir(exist_ok=True)
t0=time.time(); model=ChatterboxMultilingualTTS.from_pretrained(device="cpu",t3_model="v3")
manifest={"model":"ChatterboxMultilingualTTS v3 hi ex0.6 v27","licence":"MIT","watermark":"PerTh","load_seconds":round(time.time()-t0,1),"runs":[]}
for sid in ["mountain-jeep","night-bazaar"]:  # v27 narration redo + nayi story
    s=json.load(open(f"stories/{sid}/story.json")); text=s["scenes"][0]["narrationTts"]
    t0=time.time(); wav=model.generate(text,language_id="hi",exaggeration=0.6,cfg_weight=0.5)
    p=out/f"narration-{sid}.wav"; ta.save(str(p),wav,model.sr)
    manifest["runs"].append({"story":sid,"text":text,"gen_seconds":round(time.time()-t0,1),"audio_seconds":round(wav.shape[-1]/model.sr,2),"sr":model.sr})
    print(manifest["runs"][-1],flush=True)
    json.dump(manifest,open(out/"narration-manifest.json","w"),ensure_ascii=False,indent=2)

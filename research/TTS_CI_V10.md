# TTS CI V10 — Chatterbox Hindi vs SPRINGLab F5-Hindi: exact GitHub Actions try plan

Date: 2026-12-28. **Research + draft only.** Nothing downloaded (>50 MB: none), nothing
installed, no spending, no Muse video generation, `.github/workflows` NOT edited,
nothing pushed. Local sandbox at check: 7.8 GiB RAM total, ~196 MiB available — local
run is out; that is the whole reason for the CI route.

## Verdict (plain)

**FEASIBLE on CI, Chatterbox first — with three non-obvious conditions.**
1. **Install Chatterbox from GitHub source, not PyPI.** PyPI `chatterbox-tts` latest is
   0.1.7 (2026-03-26) and does **not** know `t3_model="v3"` — pip alone silently gives
   Multilingual **V2**. V3 code landed on GitHub master 2026-05-01 (PR #516, merge
   `3f35dfc`) and was never released to PyPI (secondary, corroborated by the PR thread).
2. **Pre-install CPU-only torch, or disk dies.** Default Linux PyPI torch pulls CUDA +
   NVIDIA wheels (several GB). Runner storage is officially **14 GB**. CPU torch first
   keeps the whole job ≈6–7 GB (estimate, see budget below).
3. **Pin `setuptools<81`.** `resemble-perth` imports `pkg_resources`, removed in
   setuptools 82+; upstream does not declare this, and failure surfaces later as a
   confusing `TypeError: 'NoneType' object is not callable` at model load (secondary).

**F5-Hindi is technically smaller/easier on hardware but blocked on voice handling:**
it *requires* a reference clip + exact transcript (no built-in voice). In a **public**
repo, committing a consented reference wav makes that voice publicly cloneable, and
the artifact/log route has the same exposure. Until Navya/Aayush decide how a reference
voice may be stored, F5 test = **hold**. Chatterbox has a default voice, so its first
test needs no one's voice committed anywhere.

## Verified facts

### GitHub Actions runner (primary: GitHub Docs, crawled 2026-12-28)
- Public repo, `ubuntu-24.04`/`ubuntu-latest`: **4 CPU, 16 GB RAM, 14 GB SSD, free and
  unlimited** for standard runners. Private repo same label: only 2 CPU / 8 GB.
  → **Precondition: confirm the repo is public before dispatch** (memory says
  mishraayush214/video-pilot is public; re-verify at run time — if private, RAM/CPU
  halve and minutes draw from included usage; plan still fits RAM-wise but slower).
- Job timeout default/max on hosted runners: 360 min (6 h) — secondary corroboration;
  draft sets 120 min explicitly.
- `workflow_dispatch` + `actions/upload-artifact` (retention-days, default 90; draft
  uses 7) is standard, technically sound. Model is downloaded inside the job from HF
  and dies with the runner; only wavs + manifest become artifacts. Nothing model-sized
  is committed. Artifact storage on public repos: wavs are a few MB — negligible.

### Chatterbox Multilingual V3 (primary: HF model card README, crawled 2026-12-11)
- **Licence MIT** (card metadata `license: mit`); Hindi (`hi`) in supported list;
  dedicated Hindi finetune `ResembleAI/Chatterbox-Multilingual-hi` exists in the
  Single Language Pack — **but its loading API is NOT documented in the card**
  (no `from_pretrained` example for the pack). Draft therefore tests **general V3 with
  `language_id="hi"`**, whose API is documented. Hindi-pack loading = UNVERIFIED,
  do not guess it in YAML.
- 500M params; `exaggeration` (0.5 default, ~0.7 expressive) + `cfg_weight` controls;
  reference clip optional (`audio_prompt_path`), default voice otherwise; reference
  language should match target tag, else set `cfg_weight=0`.
- **PerTh watermark on every output** (primary) — imperceptible, survives MP3/editing.
  Channel implication: output is detectable as synthetic; not a quality blocker.
- **Retired research since Aug 2026, unmaintained** (v9 + secondary). Code/weights
  stay MIT; no fixes coming. Pin everything; expect to own breakage.
- Size: V3 T3 file ≈2.14 GB + S3Gen ≈1.06 GB + ve 5.7 MB + conds/tokenizer ≈
  **3.2 GB download** (secondary file listings; v9's ~3.2 GB agrees). Whole HF repo is
  13.9 GB (all variants) — the loader must fetch only its files; if a future code
  change snapshot-downloads everything, disk fails. Watch first-run log.
- Deps (0.1.7 pins, secondary): `torch==2.6.0`, `torchaudio==2.6.0`,
  `diffusers==0.29.0`, `transformers==5.2.0`, `safetensors==0.5.3`, `librosa==0.11.0`,
  `numpy<2.0.0` (py<3.13), `resemble-perth`, `s3tokenizer`, `conformer`. Python ≥3.10,
  developed/tested on **3.11** (primary README) → draft pins 3.11.
- CPU time evidence (all secondary, none on a 4-vCPU CI runner): multilingual on
  Ryzen 9 desktop ≈40–60 s per clip (clip length unspecified); community ONNX q4
  4-thread RTF ≈14.5 (i.e. ~145 s per 10 s audio — different runtime, pessimistic
  bound). **Honest expectation for PyTorch fp32 on 4 vCPU: minutes per short line,
  exact figure UNVERIFIED until this job measures it.** That is why the draft does
  only 3 generations and times each one.
- RAM: fp32 weights 3.2 GB; peak RSS estimate 4–6 GB (UNVERIFIED) → fits 16 GB public
  runner comfortably; would be tight-but-possible on 8 GB private.

### SPRINGLab F5-Hindi-24KHz (primary: F5 shared-model list, crawled 2026-12-28)
- **Licence cc-by-4.0** (commercial OK **with attribution** — channel description/
  credits must carry it). Distinct from official F5-TTS base weights (cc-by-nc-4.0 =
  FAIL): the draft must override checkpoint+vocab, or the CLI default downloads the
  NC base. F5 code itself MIT.
- Hindi-only, F5 Small config exactly: `{"dim":768,"depth":18,"heads":12,"ff_mult":2,
  "text_dim":512,"text_mask_padding":False,"conv_layers":4,"pe_attn_head":1}`;
  files `model_2500000.safetensors` + `vocab.txt` under `SPRINGLab/F5-Hindi-24KHz`;
  trained on IndicTTS Hi + IndicVoices-R Hi. ~151–158M params (secondary) →
  checkpoint ≈0.6 GB fp32 arithmetic; secondary listings say 1.1–1.2 GB — **exact
  size still UNVERIFIED** (may include EMA/optimizer remnants).
- Plus Vocos vocoder `charactr/vocos-mel-24khz` ≈54 MB, MIT (secondary) — auto-fetched
  by `load_vocoder`. No watermark known (none documented — UNVERIFIED, not a claim).
- Install: `pip install f5-tts` (primary README; Python ≥3.10, example 3.11; ffmpeg
  recommended). Deps include torch/torchaudio/transformers/vocos/pydub (primary code
  imports); a CPU-only fork reports upstream CPU bugs (`torch.xpu` AttributeError,
  bitsandbytes) on older versions — current-version CPU behaviour UNVERIFIED.
- **Reference voice mandatory**: ref audio (ideally <12 s clean) + exact ref transcript;
  empty ref_text triggers an ASR download (extra model — avoid). No emotion dial;
  expressiveness only via reference delivery. CPU evidence (secondary, base model):
  several× slower than realtime; 10 s audio ≈60–120 s on 16-core CPU for IndicF5-class;
  Hindi Small should be faster, figure UNVERIFIED.
- Hinglish code-switch quality: UNVERIFIED for both models. Test lines below are
  Devanagari with English words in Devanagari script — safest assumption per v9.

## Disk / time budget for the draft job (estimates marked)

| Item | Size |
|---|---|
| CPU torch 2.6.0 + torchaudio (wheel+installed) | ~1 GB (est.) |
| Other deps installed (transformers, diffusers, librosa, …) | ~1–1.5 GB (est.) |
| Chatterbox V3 files | ~3.2 GB |
| pip cache | disabled in draft (`--no-cache-dir`) |
| **Total** | **≈5.5–6.5 GB of 14 GB** ✅ |
| If CUDA torch sneaks in | +5–8 GB → likely disk-full ❌ (guard step prints `df -h`) |

Time: install ~3–8 min (est.), model download 3.2 GB ~1–5 min (est.), 3 generations
unknown — budget 120 min timeout, per-generation timing in manifest decides v11 scope
(e.g. whether a full 8–12 min narration is one CI job or many).

## Risks / plain caveats
- Retired upstream + source install = pin commit; draft pins `@3f35dfc` (V3 merge).
  Later master may fix/break things — changing the pin is a deliberate decision.
  Note: `@3f35dfc` predates the Single Language Pack release; general V3 Hindi is in.
- `generate()` kwargs for the multilingual class (`exaggeration`, `cfg_weight`,
  `audio_prompt_path`) are documented in tips/English example, not in a multilingual
  signature — script inspects the signature and only passes supported kwargs, and
  records what it actually passed. No silent fake parameters.
- Public repo = workflow file, logs, and artifacts are public. Test lines are generic;
  **never commit a personal reference voice** for either model without explicit decision.
- First run is the measurement: if generation #1 exceeds ~25 min or RSS >12 GB,
  cancel and rethink (ONNX q4 / F5 / laptop GPU) instead of burning 2 h.
- Licence notes are research, not legal advice; re-read MIT/CC-BY text before monetising.

---

## DRAFT — do not commit without approval

### 1) `.github/workflows/tts-ci-test.yml` (separate file, manual only)

```yaml
name: tts-ci-test
on:
  workflow_dispatch:
    inputs:
      exaggeration:
        description: "Chatterbox exaggeration for line 1 variant B"
        default: "0.7"
        required: true
permissions:
  contents: read
concurrency:
  group: tts-ci-test
  cancel-in-progress: false
jobs:
  chatterbox-hindi:
    runs-on: ubuntu-24.04        # public repo: 4 CPU / 16 GB RAM / 14 GB SSD, free
    timeout-minutes: 120
    env:
      HF_HOME: ${{ github.workspace }}/.hf-cache
      TOKENIZERS_PARALLELISM: "false"
      OMP_NUM_THREADS: "4"
      MKL_NUM_THREADS: "4"
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11"
      - name: Runner facts (disk guard)
        run: |
          nproc; free -h; df -h /
          python --version
      - name: Install CPU torch first (prevents CUDA wheel disk blow-up)
        run: |
          python -m pip install --no-cache-dir --upgrade pip "setuptools<81" wheel
          python -m pip install --no-cache-dir \
            --index-url https://download.pytorch.org/whl/cpu \
            "torch==2.6.0+cpu" "torchaudio==2.6.0+cpu"
      - name: Install Chatterbox from source (PyPI 0.1.7 has no V3)
        run: |
          python -m pip install --no-cache-dir \
            "git+https://github.com/resemble-ai/chatterbox.git@3f35dfc"
          python -c "import torch; print(torch.__version__, torch.cuda.is_available())"
          df -h /
      - name: Generate Hindi test lines (default voice, no reference clip)
        env:
          EXAGGERATION_B: ${{ inputs.exaggeration }}
        run: |
          mkdir -p out
          python tools/tts_ci_test.py --out-dir out 2>&1 | tee out/run.log
      - name: Upload wavs + manifest (model is NOT uploaded/committed)
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: tts-ci-test-${{ github.run_number }}
          path: out/
          retention-days: 7
          if-no-files-found: warn
```

### 2) `tools/tts_ci_test.py`

```python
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
```

### 3) F5-Hindi variant (only after reference-voice handling is decided)

Same workflow skeleton; replace install + script:
- Install: CPU torch as above (version per f5-tts requirements at run time — verify,
  do not assume 2.6.0), then `pip install --no-cache-dir f5-tts`, ffmpeg via apt.
- Script core (API from primary F5 inference code): `load_vocoder("vocos", device="cpu")`,
  `load_model(DiT, arch_dict_from_shared_list, ckpt_file, mel_spec_type="vocos",
  vocab_file=vocab_file, device="cpu")` with ckpt/vocab fetched via `hf_hub_download`
  from `SPRINGLab/F5-Hindi-24KHz`; `preprocess_ref_audio_text(ref, ref_text)` then
  `infer_process(..., nfe_step=16)` for a first speed test (32 = default quality).
  **Never** run the CLI defaults — they pull the cc-by-nc base checkpoint.
- Attribution line for CC-BY-4.0 must ship with any published audio.

## Sources (verbatim URLs from search results)
Primary:
- https://docs.github.com/en/actions/reference/runners/github-hosted-runners
- https://huggingface.co/ResembleAI/chatterbox/blob/main/README.md
- https://huggingface.co/SPRINGLab/SPRING_F5/blob/main/f5_tts/infer/SHARED.md
- https://github.com/SWivid/F5-TTS
- https://pypi.org/project/chatterbox-tts/
- https://github.com/resemble-ai/chatterbox/pull/516
Secondary (sizes, pins, CPU timings, setuptools trap):
- https://myvoiceclones.com/articles/chatterbox-multilingual-v3-voice-cloning/index.html
- https://cloudgpu.app/guides/how-to-run-chatterbox-tts-on-a-cloud-gpu
- https://pypi.org/project/videopython-chatterbox/0.1.7.post2/
- https://savrn.com/models/chatterbox
- https://deepwiki.com/filliptm/ComfyUI_Fill-ChatterBox/2.2-system-requirements
- https://github.com/ankitson/chatterbox.cpp
- https://forgepc.co.uk/picks/best-f5-tts-language-models-2026
- https://github.com/Raxephion/F5TTS-CPU_ONLY-WebUI
- https://huggingface.co/audiojs/vocos-mel-24khz

## UNVERIFIED list (plain)
- Chatterbox V3 exact peak RAM + seconds/line on 4-vCPU CI; Hindi-pack loading API;
  multilingual `generate()` signature at pinned commit (script self-checks).
- F5-Hindi exact checkpoint bytes; current f5-tts CPU-only install health; quality.
- Hinglish quality of both; whether Navya's ear rates either above Kokoro.

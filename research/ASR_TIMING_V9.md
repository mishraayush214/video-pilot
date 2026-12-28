# ASR word-level caption timing — feasibility (v9 research, 2026-12-28)

## Plain verdict

**YES — free/local ASR word timing is feasible in this sandbox, and it is already
proven on the real narration files, not just on paper.**

Smallest usable option = **Vosk + `vosk-model-small-hi-0.22`** (Hindi-specific):

- Total download measured here: **~50 MB** (vosk wheel 7.2 MB + deps <2 MB +
  model zip 42.3 MiB). Well under the ~200 MB limit.
- Licence: toolkit **Apache-2.0**, Hindi small model **Apache-2.0** (official
  model list). Free, commercial use allowed, no API key, no spending.
- Runtime measured here: model load 0.43 s, decode **~1.0 s per 10 s clip** on
  this CPU (4 cores). No GPU needed.
- Accuracy on our 3 clean TTS narrations: **word count exact on all 3**
  (23/23, 22/22, 24/24), only 5 word substitutions in 69 words
  (boat→बोर्ड ×2, kahan→कहा, horn→और, last phisli→फैसले).
- With grammar-constrained decoding (pass the known narration vocabulary),
  tested on city-road + mountain-jeep: **every word correct**, timings
  essentially unchanged. This is the recommended mode, because we already
  know the script — ASR is only needed for *when*, not *what*.

So caption timing can move from energy segmentation
(`tools/caption-timing.py`, chunk starts inside a speech segment are still
proportional) to real per-word ASR starts, with energy timing kept as fallback
if the ASR word count ever mismatches the narration word count.

No Muse video generation used. No money spent. Install was done only in a
throwaway venv under `/tmp` (`/tmp/asr-venv`, model in `/tmp/`); nothing was
installed into the repo or system Python. `/tmp` is tmpfs, so it will not
survive a restart — re-install commands are at the end.

## 1. Local environment (measured 2026-12-28)

| Item | Measured |
|---|---|
| Python | 3.12.3 (`/usr/bin/python3`) |
| pip | 24.0, PyPI reachable (`pip index versions faster-whisper` → 1.2.1, `vosk` → 0.3.45) |
| ffmpeg | present (`/usr/bin/ffmpeg`) |
| ASR pre-installed | **none** — no `whisper`/`whisper-cpp`/`vosk-transcriber` binaries, no whisper/vosk/torch/ctranslate2/onnx packages in system pip (confirms v8 report) |
| CPU | 4 cores, x86_64 Linux |
| RAM | 7.8 GiB total, only ~0.5–1.0 GiB available at check time (other work running) — small models only are safe |
| Disk | home/workspace: 143 GB free. **`/tmp` is a 512 MB tmpfs** — a venv+model there must stay small; Vosk setup used ~170 MB of it (venv 48 MB + model unzipped 79 MB + zip 43 MB) |
| Narration files | `public/audio/{mountain-jeep,river-boat,city-road}/narration.wav`, each exactly 10.0 s, 24 kHz mono PCM (Vosk wants 16 kHz → resample with ffmpeg, trivial) |
| Network quirk | pip downloads work but the proxy drops connections often (`ProxyError ... RemoteDisconnected` retries on almost every file). Small downloads succeed with retries; a several-hundred-MB dependency tree is painful here. Vosk install took ~32 s, model zip ~19 s at ~2.3 MB/s. |

## 2. Options researched (licence + size from primary sources)

### A. Vosk + Hindi small model — RECOMMENDED, tested

- Official model list: https://alphacephei.com/vosk/models.html
  - `vosk-model-small-hi-0.22` — **42M**, WER **20.89 (IITM Challenge) /
    24.72 (MUCS Challenge)**, licence **Apache 2.0**, "Lightweight model for Hindi".
  - `vosk-model-hi-0.22` (big) — 1.5 Gb, WER 13.11–14.85, Apache 2.0. Too big
    for `/tmp` and unnecessary for timing; not needed.
  - Same page: small models ~50 MB, ~300 MB runtime memory, run on
    Raspberry Pi/phones; most small models allow **dynamic vocabulary
    reconfiguration** (this is what makes grammar-constrained decoding possible).
- Toolkit: https://github.com/alphacep/vosk-api — Apache License 2.0, Hindi in
  the supported-language list, models ~50 MB.
- Model download (used here, worked):
  https://alphacephei.com/vosk/models/vosk-model-small-hi-0.22.zip
  (42.3 MiB zip, 79 MB unzipped — measured).
- Word timestamps: `KaldiRecognizer.SetWords(True)` → each word has
  `start`, `end`, `conf`, `word` (Devanagari). Verified by running it, below.
- pip: `vosk==0.3.45` wheel **7.2 MB** (measured in dry-run and install);
  deps are tiny (cffi, requests, tqdm, srt, websockets).

### B. faster-whisper (Whisper via CTranslate2) — feasible but heavier, Hindi-weak at small sizes

- Repo: https://github.com/SYSTRAN/faster-whisper/tree/ae1e6d9883fdae52359e64be3c2121b5c7ab0cc1
  — MIT licence; `word_timestamps=True` gives per-word start/end (README
  "Word-level timestamps" section); Python ≥3.9; model auto-downloads from
  Hugging Face Hub on first load; CPU int8 supported.
- Model download sizes (CTranslate2 conversions): tiny ≈75.5 MB
  (`model.bin`, see https://huggingface.co/Systran/faster-whisper-tiny.en/tree/main
  — 78.1 MB total for tiny.en; multilingual tiny is the same class),
  base ≈145 MB, small ≈466–488 MB.
- Hidden cost = Python dependency tree: `ctranslate2`, `onnxruntime`, `av`
  (PyAV, bundles FFmpeg), `tokenizers`, `huggingface_hub`, `tqdm`. A
  `pip install --dry-run faster-whisper` here did **not finish within 60 s**
  (proxy retries; tokenizers 3.4 MB, hf_xet 4.4 MB seen, the big native wheels
  ctranslate2/onnxruntime/av still pending). Realistic total download for
  tiny ≈ 75 MB model + well over 100 MB of wheels, installed footprint
  several hundred MB — risky in the 512 MB `/tmp`, and slow through this proxy.
  (One secondary source measured 572 MB of Python packages for a tiny setup;
  treat exact total as unverified, but it is clearly ≫ Vosk's ~50 MB.)
- Hindi accuracy: Whisper is multilingual (Hindi included, code+weights MIT),
  but small sizes are weak for Hindi/Hinglish — secondary sources consistently
  say Hindi becomes reasonable from `small` upward, and even `small` Hindi WER
  is high (one fine-tune report: base whisper-small Hindi WER 48.26% on
  conversational Hindi, https://huggingface.co/joshuavinith/whisper-small-hindi).
  `small` = ~488 MB model alone → over budget here. `tiny`/`base` Hindi word
  *recognition* would likely be worse than Vosk-Hindi; word *timings* from
  Whisper are also known-approximate (derived from cross-attention DTW).
- Verdict: possible in workspace disk (143 GB free) if ever needed, but not
  the smallest, and not better for this job. Not installed (would exceed the
  ~200 MB "install without asking" limit once deps are counted).

### C. whisper.cpp — small binary, same Whisper Hindi weakness, needs a build

- Repo: https://github.com/ggml-org/whisper.cpp — MIT licence (code and
  OpenAI weights both MIT).
- Official disk/RAM table (https://raw.githubusercontent.com/ggml-org/whisper.cpp/296b0c7c88a73a98b657e919cd74aba98de9e018/README.md):
  tiny 75 MiB / ~273 MB RAM, base 142 MiB / ~388 MB, small 466 MiB / ~852 MB.
  Quantized ggml variants are smaller (tiny-q5_1 ≈32 MB, base-q5_1 ≈60 MB,
  small-q5_1 ≈190 MB per the HF model listing).
- No binary present locally; would need clone + CMake build (compiler
  availability not checked) or a Docker image. Word-level output exists
  (`--max-len 1` / DTW options) but inherits Whisper tiny/base Hindi weakness.
- Verdict: viable fallback, more moving parts than Vosk for worse Hindi.

### D. OpenAI openai-whisper (original) — not recommended here

- MIT code+weights, Hindi supported, sizes tiny 39M / base 74M / small 244M
  params. But it pulls in PyTorch (multi-GB) and is the slowest CPU option
  (faster-whisper README benchmark: small on CPU 10m31s vs faster-whisper
  int8 2m04s for 13 min audio). No reason to use it over B/C.

### E. NVIDIA Parakeet TDT — no Hindi, ruled out

- `parakeet-tdt-0.6b-v3`: 600M params, CC-BY-4.0, but supported languages are
  25 European languages only (`bg cs da de el en es et fi fr hr hu it lt lv mt
  nl pl pt ro ru sk sl sv uk`) — **Hindi not supported**
  (https://huggingface.co/cstr/parakeet-tdt-0.6b-v3-GGUF). Also ~467 MB even
  quantized. Out.

## 3. Judgement: smallest usable model for 10 s Hindi clips on this CPU

**Vosk `vosk-model-small-hi-0.22`** — and it is not close:

- It is the only option that is Hindi-*specific* at small size; Whisper
  tiny/base spend their capacity on 99 languages.
- Total footprint ~50 MB download / ~127 MB installed (venv+model), ~300 MB
  RAM, ~1 s decode per 10 s clip (measured). Fits `/tmp`, fits the low
  available RAM, installs through the flaky proxy in under a minute.
- Published WER 20.89–24.72 is for real-world challenge audio; on our clean
  single-voice TTS narration it performed far better (below). And since the
  narration text is known in advance, recognition errors barely matter:
  we map ASR word *i* → narration word *i* by order, and grammar mode can
  force the vocabulary to the script's words.
- Expected runtime in pipeline: ~1.5 s per story (load once, decode 10 s),
  negligible next to render time. For 8–12 min final videos: ~1–1.5 min
  decode at the same rate (~0.1× realtime), still fine.

## 4. Actual test performed (2026-12-28, this sandbox)

Setup (all under `/tmp`, nothing in repo/system):

```bash
python3 -m venv /tmp/asr-venv
/tmp/asr-venv/bin/pip install --no-cache-dir vosk==0.3.45   # wheel 7.2 MB
curl -L -o /tmp/vosk-model-small-hi-0.22.zip \
  https://alphacephei.com/vosk/models/vosk-model-small-hi-0.22.zip  # 42.3 MiB
cd /tmp && python3 -m zipfile -e vosk-model-small-hi-0.22.zip .     # 79 MB
ffmpeg -i public/audio/<story>/narration.wav -ar 16000 -ac 1 /tmp/<story>-16k.wav
# KaldiRecognizer(model, 16000); rec.SetWords(True); feed 4000-frame chunks
```

Results (model load 0.43 s; decode 0.94–1.01 s per 10 s clip):

| Story | Ref words | ASR words | Word errors | Twist word: energy vs ASR start |
|---|---|---|---|---|
| mountain-jeep | 23 | 23 | 1 (phisli→फैसले, last word) | Steering 6.26 → **6.24** |
| river-boat | 22 | 22 | 3 (boat→बोर्ड ×2, kahan→कहा) | Phir 6.42 → **6.39** |
| city-road | 24 | 24 | 1 (horn→और) | Signal 7.30 → **7.29** |

Full ASR output, mountain-jeep (others same format, in test log):

```
REF : Gulmarg mein jeep phisli, phir? Tyre ghumte rahe, jeep badhi nahi.
      Saamne barf hi barf thi. Steering ulta ghumaya! Jeep nikli, phir phisli?
ASR : गुलमर्ग में जीप फिसली फिर टायर घूमते रहे जीप बढ़ी नहीं सामने बर्फ ही
      बर्फ थी स्टीयरिंग उल्टा घुमाया जीप निकली फिर फैसले
  0.09-0.60 गुलमर्ग   0.60-0.78 में      0.81-1.11 जीप     1.14-1.59 फिसली
  1.80-2.01 फिर       2.01-2.49 टायर    2.49-2.91 घूमते   2.91-3.24 रहे
  3.48-3.81 जीप       3.81-4.11 बढ़ी    4.11-4.44 नहीं    4.65-5.10 सामने
  5.13-5.37 बर्फ      5.37-5.49 ही      5.49-5.76 बर्फ    5.76-6.03 थी
  6.24-6.78 स्टीयरिंग 6.81-7.11 उल्टा   7.11-7.68 घुमाया  7.89-8.22 जीप
  8.22-8.58 निकली    8.65-8.88 फिर     8.91-9.33 फैसले
```

river-boat ASR: `वाराणसी सुबह पाँच बजे बोर्ड कहा धुंध में किनारा दिखा नहीं बोर्ड
धीरे बढ़ती रही फिर घंटी बजी रास्ता मिला कल फिर` (22 words, 0.00–9.03 s;
note "5" correctly heard as पाँच).
city-road ASR: `दिल्ली सात बजे गाड़ी क्यों भागी सिग्नल लाल था और बजता रहा गाड़ी
वहीं खड़ी सब परेशान थे सिग्नल हरा सब निकले कल फिर` (24 words, 0.09–9.48 s;
"7" → सात).

Grammar-constrained re-test (vocabulary = known narration words in Devanagari,
passed as JSON to `KaldiRecognizer`): city-road 24/24 words correct including
हॉर्न at 3.81 s; mountain-jeep 23/23 correct including final फिसली at 8.91 s.
Timings moved ≤0.03 s vs unconstrained.

### ASR vs current energy timing — how much does it actually change?

Chunk-start differences (energy `captionChunkStarts` minus ASR first-word
start), per story: mountain-jeep max |diff| **0.16 s** (Tyre chunk: energy
2.17 vs ASR 2.01), river-boat max **0.13 s** (baje chunk), city-road max
**0.12 s** (kal phir chunk). Twist-word starts agree within 0.03 s (twists
sit at segment starts, where energy timing is already exact).

Honest read: on these clean, pause-separated 10 s clips, energy timing is
already good; ASR fixes the within-segment proportional guessing, worth up to
~0.16 s per chunk here, and matters more as narration gets longer/faster with
fewer pauses (8–12 min finals), where segment-proportional error grows and
the hand-built `SEGMENT_WORDS` grouping table in `caption-timing.py` does not
scale. ASR also removes the manual per-story grouping table entirely.

## 5. Recommended integration (for parent decision — not done here)

1. Vendor the setup as a pipeline tool, e.g. `tools/asr-timing.py`:
   resample narration to 16 kHz → Vosk `SetWords(True)` → if ASR word count
   == narration word count, write per-word starts (and chunk starts derived
   from them) into `story.json`; else fall back to energy timing and warn.
2. Prefer grammar mode: build the Devanagari vocabulary from the narration
   (needs a Roman→Devanagari word map per story, incl. digits 5→पाँच,
   7→सात, and English words like steering→स्टीयरिंग, boat, signal, horn).
   That map is small per story but is new manual data — or run unconstrained
   first (already exact word count on all 3 stories) and only use grammar
   mode if count mismatches. Unconstrained-first is simpler; recommend that.
3. Where to keep the model long-term: `/tmp` is tmpfs (512 MB, wiped on
   restart). For repeatable builds, put venv+model under workspace
   (143 GB free) — but that is a ~127 MB addition to the workspace/repo
   area, so it needs a parent decision (gitignore it; do not commit the model).
   Re-download is only ~50 MB / ~1 min, so "download on demand, cache in
   workspace" is also fine.
4. Keep `caption-timing.py` energy method as the no-ASR fallback and as a
   cross-check (twist start agreement within ~0.05 s = sanity pass).

Exact re-install commands (free, ~50 MB total download):

```bash
python3 -m venv /tmp/asr-venv
/tmp/asr-venv/bin/pip install --no-cache-dir vosk==0.3.45
curl -L -o /tmp/vosk-model-small-hi-0.22.zip https://alphacephei.com/vosk/models/vosk-model-small-hi-0.22.zip
cd /tmp && python3 -m zipfile -e vosk-model-small-hi-0.22.zip .
```

## Caveats

- Tested only on clean Kokoro TTS narration, one male Hindi voice, 10 s.
  Real/noisy/multi-voice audio will be worse (published WER ~21–25); the
  word-count-match guard + energy fallback covers that.
- ASR output is Devanagari; captions stay Roman Hinglish — mapping is by
  word order/count, not by matching text. If a future narration merges/splits
  words in speech (e.g. numbers, "8–12"), count mismatch → fallback or
  grammar mode.
- Word start/end are model estimates (frame-level), not sample-exact;
  agreement with energy segment starts within 0.01–0.03 s on twists suggests
  they are accurate to a few hundredths of a second on this audio.
- faster-whisper/whisper.cpp Hindi quality claims above are from secondary
  sources (marked as such); they were not installed/tested because Vosk
  already meets the need at a fraction of the size, and faster-whisper's
  full footprint exceeds the ~200 MB no-ask limit.

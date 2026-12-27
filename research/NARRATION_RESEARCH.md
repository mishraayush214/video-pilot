# Narration Research — free Hindi voice (2026-12-28)

Research only. No build changed. Free-only, no paid, no Muse video generation.
Context: Navya rated engine v4 narration -1000. Current code read:
`tools/audio.py` (Kokoro-82M ONNX, `hm_omega`, speed 1.0, `lang='hi'`).

## TL;DR — ranked recommendation

| Rank | Route | Licence (commercial) | Sandbox CPU? | Verdict |
|---|---|---|---|---|
| 1 — implement now | **Kokoro-82M, fixed input** (Devanagari TTS text, speed 0.92, pauses, no squeeze, loudnorm) | Apache-2.0 | Yes, proven locally, RTF ~0.6 | Only route that works today in this sandbox. Fixes the actual -1000 cause (below). Quality ceiling is real: Hindi voices are grade C. |
| 2 — best-quality trial | **Chatterbox Multilingual-Hindi** (dedicated Hindi finetune, Resemble AI) | MIT | **Not reliably in this sandbox now** (see §4) | Highest likely quality + emotion control. Needs an isolated batch trial when RAM is free / on a bigger machine. Do not make it the default pipeline until a sample passes Navya's ear. |
| 3 — trial if gated access OK | **IndicF5** (AI4Bharat) | MIT, gated download, clone only with permission | Borderline: 1.4 GB weights, CPU slow (~30 s/sentence claimed) | Native Indic training (1,417 h claimed). Needs a consented reference clip + exact transcript. Gated = Navya/HF account must accept terms; cannot be done silently. |
| 4 | **Indic Parler-TTS** (AI4Bharat), Hindi speakers Rohit/Divya | Apache-2.0, gated | No: 0.94 B, ~3.8 GB fp32 weights, CPU slow | Good native option on GPU; not this sandbox. |
| 5 | **Veena** (Maya Research) | Apache-2.0 | No: 3 B, ~12 GB RAM on CPU claimed, GPU model | Native Hindi/Hinglish code-mix, but hardware-infeasible here. |
| Excluded | Piper `hi_IN-pratham` (CC-BY-NC-SA), Meta MMS-TTS Hindi (CC-BY-NC), XTTS-v2 (Coqui non-commercial), F5-TTS base (CC-BY-NC), Edge-TTS (no commercial grant found), ElevenLabs (paid), Muse video (banned) | — | — | Do not use for a monetisable channel. |

**Honest limit:** I cannot listen. All local claims below are measured
(phonemes, duration, peak, RMS, silence, LUFS, RTF). Which voice *sounds*
best is Navya's ear test on the samples in `voice-samples/` — suggested
order in §6.

---

## 1. Why v4 sounded worst — three stacked bugs in `tools/audio.py`

### Bug A (fatal): Roman Hinglish text fed to the Hindi phonemizer
Stories store narration in Roman Hinglish
(`"Barf gir rahi thi, aur jeep pahadon ke beech aage badh rahi thi..."`)
and `audio.py` passes it verbatim with `lang='hi'`. Kokoro's Hindi G2P is
espeak-ng `hi`, which expects **Devanagari**. Measured phonemes locally
(kokoro-onnx 0.7.0, bundled espeak-ng):

```
ROMAN input : (en)bˈɑːf ɡˈɜː ɹˈɑːhaɪ θˈaɪ, (en)ˈɔː dʒˈiːp pˈahadən kˈiː bˈiːtʃ
              ˈɑːdʒ bˈad ɹˈɑːhaɪ θˈaɪ. ... lˈɛkɪn sˈafɑː ɹˈʌknɪ wˈɑːlə nˈɑːhaɪ θˈɑː
DEVANAGARI  : bˈʌrf ɡˈɪɾ ɾˌəhi tʰi, ɔːɾ ɟˈiːp pəhˈaːr.õ keː bˈiːc ˈaːɡeː
              bˈʌr.h ɾˌəhi tʰi ... lˈeːkɪn sˈʌfəɾ ɾˈʊknˌeː ʋˈaːlaː nˈʌhĩ tʰaː
```

Roman input is literally mispronounced English: *barf→"baaf", gir→"guh",
rahi→"raa-hai", thi→"thai", aage→"aaj", badh→"bad", rukne→"rukni"*.
That alone explains -1000. The words can stay conversational Hinglish —
the **script** must be Devanagari. Captions stay Roman (separate field).

### Bug B (fatal): pitch-shifting squeeze to fit scene duration
```python
if len(audio) > total:  # "gentle time-compress by resampling"
    audio = np.interp(...)   # linear resample = speed AND pitch up
```
Roman text also runs long: measured **11.63 s** for the Kashmir line at
speed 1.0 vs **8.36 s** for the same line in Devanagari (+39%). Squeezing
11.63 s into a 10 s scene raises pitch **+16% ≈ +2.6 semitones** — chipmunk/
robotic. Never resample-squeeze. Cut words, extend the scene, or at most
pitch-preserving `atempo` ≤ 1.05.

### Bug C: no finishing
All scenes joined into one `create()` call; silence padded only at the end;
no peak normalisation (measured peaks 0.88–1.12 — `hf_beta` and the
`...`/`!` variant **clip** above 1.0 before `write_wav` hard-clips them);
no loudness target (raw ≈ -17.5 LUFS, TP ≈ -0.7 dB); music/SFX not actually
ducked despite the comment.

## 2. Kokoro Hindi voices — what actually exists

`hm_alpha` / `hm_beta` **do not exist**. Kokoro v1.0 Hindi = exactly 4
voices (verified in local `voices-v1.0.bin` via `get_voices()` and upstream
catalogue): `hf_alpha`, `hf_beta`, `hm_omega`, `hm_psi` — all **overall
grade C**, target quality B, trained on "MM minutes" (10–100 min) each,
total Hindi data "H hours" (1–10 h). Hindi is a thin language in Kokoro;
English voices (grade A/B, hundreds of hours) are not comparable evidence.
Licence: Apache-2.0 (commercial OK). Note espeak-ng itself is GPL-3.0 —
fine for generating audio files; relevant only if shipping the phonemizer
inside a distributed product.

Measured locally (same Devanagari line, speed 0.92, 24 kHz):

| Voice | Dur | Peak | RMS | Silence | Note |
|---|---|---|---|---|---|
| `hm_omega` | 8.96 s | 0.922 | -17.0 dBFS | 22% | Balanced; current voice, keep as default |
| `hm_psi` | 9.34 s | 0.879 | -18.7 dBFS | 27% | Quieter, slower, more pauses |
| `hf_alpha` | 8.58 s | 0.884 | -16.0 dBFS | 20% | Loudest/clearest by level |
| `hf_beta` | 7.74 s | **1.117 clip** | -17.5 dBFS | 14% | Fastest (186 wpm), clips — avoid, or gain-stage |
| blend 50/50 omega+psi | 9.34 s | 0.834 | -17.8 dBFS | 25% | Style vectors average; valid new voice |
| blend 70/30 omega+psi | 9.77 s* | 0.910 | -17.4 dBFS | 26% | *Hinglish test line; A/B candidate |

Voice blending is supported by kokoro-onnx (`voice=` accepts an ndarray
style vector, shape `(510,1,256)` — verified locally).

## 3. Kokoro tuning — exact settings to implement

```python
# story.json: keep Roman for captions, add Devanagari for TTS
#   "narration":    "Sochho, raat ke do baje the. Train station par ruki..."
#   "narrationTts": "सोचो, रात के दो बजे थे. ट्रेन स्टेशन पर रुकी, और एक आदमी चुपचाप उतर गया."
audio, sr = k.create(
    scene_tts_text,               # Devanagari, per scene (not all scenes joined)
    voice="hm_omega",             # A/B: 0.7*hm_omega + 0.3*hm_psi style blend
    speed=0.92,                   # 1.0 measured 172 wpm (brisk); 0.92 ≈ 161; 0.85 ≈ 151 (draggy risk)
    lang="hi",
    sentence_pause=0.40,          # kokoro-onnx 0.7.0 params; defaults 0.25/0.10 feel rushed
    clause_pause=0.15,
)
```

Script-writing rules (each measured or phoneme-verified):
- **Devanagari always for TTS.** Conversational Hinglish *words*, Hindi
  *script*: सोचो, ट्रेन, स्टेशन, बैग, जीप, लेकिन, मतलब, फिर क्या हुआ.
  No shuddh Hindi (Navya's rule), no Roman, no Latin English words.
- **Use `.` not `।`** in TTS text: the danda is stripped by the phonemizer
  (absent from phoneme output), so the sentence pause never triggers;
  `.` survives and pauses. Captions unaffected.
- Commas = breath. Short sentences, ~8–14 words. `?` sparingly for lift.
  `...`/`—`/`!` only for suspense beats (measured longer + peak clip risk).
- Numbers spelled as spoken Devanagari words (दो बजे, उन्नीस सौ अड़तालीस),
  never digits. Nukta where spoken: बर्फ़, सफ़र, ज़रूरी, ख़बर.
- **Duration budget:** at speed 0.92, ≈150–160 Hindi words/min including
  pauses → a 10 s scene fits **max ~22–24 words**, target voice 8.5–9.2 s
  with 0.3–0.5 s head/tail. Over budget = cut words or lengthen scene.
  Never squeeze (Bug B). Pitch-preserving `atempo` hard cap 1.05.
- Synthesise **per scene/sentence**, trim leading silence to ~0.05 s
  (measured lead 0.02–0.04 s already), insert exact silence between
  sentences if chunking (0.35–0.45 s) instead of trusting model pauses.
- **Finishing (tested, sample 14):** peak-normalise to -1.5 dBTP, then
  `ffmpeg -af "highpass=f=70,acompressor=threshold=-18dB:ratio=3:attack=5:release=120:makeup=2,loudnorm=I=-16:TP=-1.5:LRA=7"`
  → measured -16.5 LUFS / TP -1.5 (raw was -17.6 LUFS / TP -0.77).
  Music ducked ≥ -18 dB under narration, SFX below that.
- RTF measured 0.57–0.79 on this sandbox (1.5 CPU): a 10 s line ≈ 6 s
  generation. Model files 311 MB + voices 27 MB, already on disk.

Expected result: correct pronunciation + natural pace + clean levels.
It will still sound like a grade-C Hindi voice — intelligible and decent,
not ElevenLabs-class emotion. That ceiling is why rank 2 exists.

## 4. Chatterbox Hindi — quality vs sandbox feasibility

- **What:** Resemble AI Chatterbox Multilingual (0.5 B, 23 languages incl.
  Hindi) + dedicated single-language Hindi finetune
  (`ResembleAI/Chatterbox-Multilingual-hi`, `t3_hi.safetensors`).
  **MIT licence** — commercial use allowed. Emotion control via
  `exaggeration` (default 0.5; community Hindi notes: neutral 0.5,
  happy 1.1, angry 1.4, sad 0.4), `cfg_weight` ~0.3–0.5 (lower = less
  reference-accent pull / slower speaker), `temperature` 0.8. Devanagari
  input required; Roman Hinglish breaks accent (same lesson as Kokoro).
  Outputs carry Resemble's PerTh watermark (inaudible; disclose if asked).
  Upstream repo reported retired/archived Aug 2026 — weights stay MIT,
  but no fixes/support. Community note: default params occasionally miss
  EOS and loop — cap tokens/duration and retry.
- **Size/RAM:** Hindi pack ≈ **3.2 GB** on disk (`t3_hi` fp32 2.14 GB +
  S3Gen ~1.0 GB + voice encoder/tokenizer). Community CPU reports:
  ~4 GB RAM, ~60 s to generate a 10 s clip on a normal CPU; a community
  INT8 quantisation claims T3 0.65 GB / total RAM ~1.9 GB (unverified
  third-party weights — hash/trust check required before use).
- **This sandbox, measured now:** 7.8 GB total RAM but only **~0.7 GB
  available** (shared host), 1.5 CPU, Python 3.12.3, **no torch installed**.
  Chatterbox needs torch + a multi-GB download; reports also flag
  Python 3.12 torch/torchaudio install friction (3.11 recommended).
  **Verdict: not feasible reliably here today** — high OOM risk, and even
  if it loads, expect minutes per 10 s line at 1.5 CPU. Feasible as an
  isolated batch trial only when the host is idle/RAM is freed, or on any
  machine with ≥8 GB free RAM (GPU makes it ~6x faster). A reference voice
  clip (consented) is the normal way to set the speaker; whether the
  built-in default voice is good enough for Hindi is **unverified** —
  first trial must answer that before any pipeline commitment.

## 5. Other licence-clean options (evidence summary)

- **IndicF5** (AI4Bharat, IIT Madras): MIT, gated; 0.35 B, 1.4 GB fp32;
  11 Indic languages; zero-shot clone from 5–12 s reference + exact
  transcript; clone only with permission; CPU works but slow
  (~30 s/sentence claimed). Best native-training pedigree per GB.
  Blocker: gated HF terms + a consented reference voice.
- **Indic Parler-TTS** (AI4Bharat): Apache-2.0, gated; 0.94 B; 69 named
  speakers (Hindi: Rohit, Divya, Aman, Rani), voice steered by English
  description ("Rohit's voice, clear, moderate pace, close-up recording");
  published Hindi native-speaker score ~83–85. GPU-oriented; CPU slow.
  Open question in its discussions re training-data conditions on
  commercial output — unanswered; note the risk.
- **Veena** (Maya Research): Apache-2.0; 3 B Llama + SNAC 24 kHz; Hindi/
  English/Hinglish code-mix, 4 voices (kavya, agastya, maitri, vinaya);
  GPU model (sub-80 ms on H100 claims), CPU ~12 GB RAM claimed. Infeasible
  here, attractive if a GPU ever exists.
- **Qwen3-TTS** (Alibaba): Apache-2.0 but official 10 languages **exclude
  Hindi**; community Hindi finetunes exist (licence/data provenance varies,
  one trained on an Edge-TTS voice — licence-tainted, avoid). Not a clean
  default.
- **Excluded on licence:** Piper Hindi pratham CC-BY-NC-SA-4.0 (other Piper
  Hindi voices' licences unclear/IIT terms — not clean); MMS-TTS Hindi
  CC-BY-NC-4.0; XTTS-v2 Coqui non-commercial; F5-TTS base CC-BY-NC;
  Edge-TTS — no Microsoft commercial grant for monetised video found;
  community Kokoro Hindi finetunes trained on ElevenLabs/Fish synthetic
  data — provenance/licence risk, avoid.

## 6. Local samples (`voice-samples/`, all 24 kHz mono WAV)

Same Kashmir line unless noted. Suggested Navya A/B order:
**01 (current, Roman) → 03 (fixed) → 10 (Hinglish story line) → 14 (mastered) → 13 (blend) → 06 (female)**.

| File | What | Dur | Peak | RMS | Silence |
|---|---|---|---|---|---|
| 01_CURRENT_roman_hm_omega_s1.0 | Current bug reproduced | 11.63 s | 0.913 | -17.4 | 21% |
| 02_deva_hm_omega_s1.0 | Devanagari only fix | 8.36 s | 0.927 | -17.0 | 20% |
| 03_deva_hm_omega_s0.92 | **Recommended base** | 8.96 s | 0.922 | -17.0 | 22% |
| 04_deva_hm_omega_s0.85 | Slower option | 9.56 s | 0.910 | -17.0 | 22% |
| 05_deva_hm_psi_s0.92 | Male alt | 9.34 s | 0.879 | -18.7 | 27% |
| 06_deva_hf_alpha_s0.92 | Female alt | 8.58 s | 0.884 | -16.0 | 20% |
| 07_deva_hf_beta_s0.92 | Female, clips | 7.74 s | 1.117 | -17.5 | 14% |
| 08_deva_dot_hm_omega_s0.92 | `.` vs `।` | 8.90 s | 0.938 | -17.0 | 22% |
| 09_deva_pause_hm_omega_s0.92 | `...`/`,`/`—`/`!` + pauses 0.45/0.18 | 9.45 s | 1.004 | -17.0 | 24% |
| 10_hinglish_deva_hm_omega_s0.92 | Story-style Hinglish-in-Devanagari | 9.60 s | 0.914 | -16.9 | 24% |
| 11_hinglish_deva_hm_psi_s0.92 | Same, psi | 9.92 s | 0.929 | -18.6 | 28% |
| 12_deva_blend_omega_psi_s0.92 | 50/50 blend | 9.34 s | 0.834 | -17.8 | 25% |
| 13_hinglish_blend70_30_s0.92 | 70/30 blend | 9.77 s | 0.910 | -17.4 | 26% |
| 14_hinglish_..._MASTERED | 10 + comp/loudnorm -16 LUFS | 9.60 s | TP -1.5 | -16.5 LUFS | — |

## 7. Implementation order for the builder

1. Add `narrationTts` (Devanagari) beside Roman `narration` in story schema;
   fail loudly if TTS text contains Latin letters.
2. Per-scene synthesis, settings in §3; delete the resample-squeeze;
   duration-budget check with word count; `atempo` cap 1.05 or error.
3. Peak-normalise + loudnorm chain (§3); duck music/SFX for real.
4. Ship one 10 s A/B to Navya (01 vs 03/10/14) before rebuilding videos.
5. Separately, when RAM allows: Chatterbox-Hindi isolated trial
   (Devanagari, `exaggeration=0.6`, `cfg_weight=0.4`, `temperature=0.8`,
   duration cap + EOS-loop retry), same line as sample 10, ear-test vs 14.
   IndicF5 only if Navya accepts gated HF terms + provides/approves a
   consented reference voice.

## Sources

- Kokoro voices/grades/Hindi data: https://replicate.com/jaaari/kokoro-82m ·
  https://www.murmurtts.com/blog/kokoro-voices-list-guide
- Kokoro tuning/blending/pauses: https://tech.anujsadani.in/narrate-writing-kokoro/ ·
  https://audiobook.tools/kokoro-tts
- Hinglish G2P routing (Devanagari→Hindi G2P): https://huggingface.co/BH-Builds/goonj-1-82M/blob/main/README.md
- Chatterbox Hindi size/params/licence: https://huggingface.co/Bbkblo/chatterbox-hi-q8-q4-mnn ·
  https://catalog.axforge.ai/models/chatterbox-multilingual-hi/ ·
  https://build.nvidia.com/resembleai/chatterbox-multilingual-tts/modelcard ·
  https://cyberax.com/ai-playbook/models/chatterbox
- Hindi TTS licence/hardware comparison: https://www.sonexlabs.com/blog/best-open-source-hindi-tts ·
  https://cyberfreezedev.com/blog/self-hosted-text-to-speech ·
  https://cyberfreezedev.com/blog/text-to-speech-indian-languages ·
  https://bolcho.pro/blog/on-prem-speech-to-text-tts-indian-languages/
- Indic Parler speakers/gated: https://liveweights.com/blog/indic-parler-tts-online
- IndicF5 size/CPU/reference: https://github.com/hrshx3o5o6/indic-voice-cloning/blob/HEAD/README.md ·
  https://corehu.com/run/ai4bharat--indicf5
- Veena: https://huggingface.co/maya-research/Veena/blob/main/README.md
- Piper Hindi licence: https://github.com/vedant7007/in2fit/blob/HEAD/docs/decisions/0019-piper-voices-through-sherpa-onnx.md
- Qwen3-TTS languages: https://duowave.live/models/qwen3-tts
- Edge-TTS commercial: https://learn.microsoft.com/en-us/answers/questions/6102333/is-microsoft-edge-tts-permitted-for-commercial-use
- Local measurements: this sandbox, 2026-12-28 (kokoro-onnx 0.7.0, ffmpeg loudnorm).

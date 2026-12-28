# TTS Bake-off V9 — Free Hindi/Hinglish Expressive Narration

Date: 2026-12-28. Research only. Nothing downloaded, nothing installed, no spending, no Muse video generation.

## Rules applied (hard gates)

1. **Free-only** — ek rupya bhi nahi, voice included.
2. **Monetised channel legal** — non-commercial licences (CC-BY-NC, CC-BY-NC-SA, CPML, research-only) = **FAIL**, chahe model kitna bhi achha ho.
3. **Hindi (Devanagari) verified** from primary docs/repo/model card where possible; secondary-only claims marked.
4. **Local CPU in small Linux sandbox** — this sandbox measured 2026-12-28: **4 cores, 7.8 GiB total RAM, only ~0.8 GiB available at check time**, 143 GB free disk. Matlab: 3B-class models practically out; 0.35–0.5B models borderline-but-tryable if RAM free ho; speed unverified until actual test.
5. **Emotion/expressiveness > Kokoro-82M hm_omega** (current, Apache-2.0, grade-C emotion ceiling — given context, not re-verified here).

Navya ne jo "free ElevenLabs alternative on GitHub, people call best" mention kiya tha — naam confirm nahi ho sakta. Us description par sabse zyada fit **Chatterbox** hai (Resemble AI khud ElevenLabs se benchmark claim karta hai, MIT). Dusre mashhoor candidates Fish Speech / XTTS-v2 licence mein fail hote hain (neeche dekho).

## Ranked shortlist — actually tryable (free + legal + CPU-feasible)

### #1 Chatterbox Multilingual V3 (+ Hindi Single-Language Pack) — TRY FIRST
- **Licence: MIT** — verified primary repo (GitHub repo license MIT; README: code archive under MIT, no paid tier). Commercial/channel use allowed.
- **Hindi: verified primary** — supported languages list mein Hindi (hi); alag dedicated Hindi finetune `ResembleAI/Chatterbox-Multilingual-hi` Single Language Pack mein.
- **Emotion control: verified primary** — `exaggeration` parameter (default 0.5, dramatic ke liye ~0.7+), `cfg_weight` pacing control. Ye Kokoro se seedha upar hai: emotion dial hai, sirf voice preset nahi.
- **Size:** 500M params (primary). Download size primary docs mein nahi mila; secondary reports: V3 checkpoint files ~3.21 GB total, memory ~3.69 GB (UNVERIFIED primary). Community ONNX q4 package: ~1.55 GB download, ~2.2 GB peak RAM, CPU par slower-than-realtime (secondary, 32-core test — hamare 4-core sandbox par aur slow hoga, UNVERIFIED).
- **Install (jab approve ho):** `pip install chatterbox-tts`, device="cpu" supported in README example.
- **Caveats:** (a) **Retired research since Aug 2026, no maintenance/support** (primary README) — code chalega, updates nahi aayenge. (b) Har output par **PerTh watermark** (primary) — channel ke liye problem nahi, bas jaankari. (c) Voice cloning reference clip se hota hai — sirf apni/consented voice use karni hai; bina prompt ke default voice bhi README example mein hai. (d) Hinglish code-switch quality UNVERIFIED — test mein check karna hoga. (e) Hindi pack ka exact download size UNVERIFIED.

### #2 IndicF5 (AI4Bharat) — TRY SECOND (agar consented reference voice available hai)
- **Licence: MIT** (model card metadata + multiple secondary confirmations) — commercial allowed. **Condition:** gated download, aur card ki shart — sirf wahi voice clone karo jiske liye explicit permission hai.
- **Hindi: verified** — 11 Indian languages incl. Hindi, Devanagari input examples model card par.
- **Emotion:** explicit emotion dial NAHI hai; emotion reference clip ke style se transfer hota hai. Matlab expressive reference recording = expressive output. Kokoro se behtar potential, lekin control indirect hai.
- **Size:** 0.35B params, ~1.4 GB F32 checkpoint (secondary, HF metadata based). CPU inference "realistic for occasional clips" (secondary) — speed hamare sandbox par UNVERIFIED.
- **Install (jab approve ho):** `pip install git+https://github.com/ai4bharat/IndicF5.git` + gated HF access accept karna hoga.
- **Caveats:** reference clip + uska exact transcript chahiye. Secondary reports mein Hindi long-paragraph word-skipping aur numbers/dates garble hone ki complaints hain (UNVERIFIED by us) — chunking + numbers ko words mein likhna padega. AI4Bharat ab Indic-Speak recommend karta hai, IndicF5 maintenance slow lagta hai (secondary).

### Close #3 Indic Parler-TTS (AI4Bharat) — built-in voice chahiye toh
- **Licence: Apache 2.0** — verified model card (mirror byte-identical to original, licence copy included). Commercial allowed. Original repo gated hai (terms accept).
- **Hindi: verified primary card** — 21 languages incl. Hindi, Devanagari prompt example card par. Hindi recommended speakers: **Rohit, Divya** (69 voices total). **Cloning nahi chahiye** — channel voice consistency ke liye ye plus hai.
- **Emotion:** caption se expressivity/pitch/pace control verified; LEKIN **official emotion prompts sirf 10 languages mein hain aur Hindi unmein NAHI hai** — Hindi emotion "exists but not extensively tested" (card ke words). Ye bada caveat hai.
- **Size:** 938M params, 3.8 GB safetensors download (secondary/HF metadata). CPU code path card mein hai (`device="cpu"`) lekin speed/RAM primary docs mein nahi — 7.8 GiB sandbox mein fp32 load tight hoga, generation slow hona expected, UNVERIFIED.
- Isiliye #3: legal + built-in voice best, lekin size aur Hindi-emotion uncertainty.

### Also legal + small, quality unknown: SPRINGLab F5-Hindi-24KHz
- **Licence: CC-BY-4.0** (attribution ke saath commercial allowed) — F5 shared-models list + card, secondary confirmations. Dhyaan: ye official F5-TTS base se alag hai (wo CC-BY-NC = FAIL).
- Hindi-only, F5 Small config ~151M params (secondary), download size reports conflict karte hain (~0.6 GB arithmetic vs 1.1–1.2 GB secondary listings) — **UNVERIFIED exact size**.
- Emotion sirf reference-clip transfer se; quality/expressiveness vs Kokoro UNVERIFIED. Chhota hai isliye sasta test candidate, lekin IndicF5 (MIT, bada training) zyada promising lagta hai.

## Baaki candidates — kyun nahi

| Model | Hindi | Licence | Size/CPU | Verdict |
|---|---|---|---|---|
| XTTS-v2 (Coqui) | Haan (17 lang) | **CPML non-commercial only, outputs bhi** | ~1.87 GB weights | **FAIL licence** — monetised channel par use nahi ho sakta, commercial licence dene wali company band |
| F5-TTS official base/v1 | Nahi (zh+en) | **CC-BY-NC-4.0 weights** (code MIT) | 335M, 1.35 GB | **FAIL licence + no Hindi** |
| MMS-TTS Hindi (Meta) | Haan | **CC-BY-NC 4.0** | 36M, ~291 MB | **FAIL licence** |
| Fish Speech S2-Pro | ~80 lang claim | **Research/non-commercial licence** | 4B, 24 GB GPU | **FAIL licence + hardware** |
| Fish Drama 3 | Hindi/Hinglish claim | Community licence: commercial sirf <$500k revenue, conditions | 35B MoE, 48 GB GPU | **FAIL hardware** (sandbox impossible), licence conditional |
| Piper Hindi (pratham/priyamvada) | Haan | Engine GPL-3.0; **Hindi voice dataset CC-BY-NC-SA 4.0**, weights/output terms unclear, clarification thread open | ~63 MB/voice, CPU fast | **FAIL/treat as non-commercial** jab tak authoritative clarification na mile; emotion bhi Kokoro-class hi hai |
| Dia / Dia2 (Nari Labs) | **Nahi, English only** (primary repo) | Apache 2.0 | 1.6B, GPU ~10 GB VRAM | **FAIL Hindi** |
| CosyVoice 3 | **Nahi** (9 lang, Hindi nahi) | Apache 2.0 (weights terms par kuch secondary doubt) | 0.5B, ~5 GB files | **FAIL Hindi** |
| Qwen3-TTS | **Officially nahi** (10 lang) | Apache 2.0 | 0.6B/1.7B | Official Hindi nahi; community Hindi finetunes exist (Apache claim) lekin quality/consent UNVERIFIED, Hinglish untrained — abhi nahi |
| Orpheus 3B Hindi | Research-preview Hindi checkpoint | Apache 2.0 claim, lekin Llama-3.2 derivative terms + gated — ambiguity secondary reports mein | 3B | **FAIL CPU** + licence ambiguity + research-grade |
| StyleTTS2 (original) | Nahi — English PL-BERT, dusri language ke liye train karna padega | MIT code | — | Hindi pretrained nahi; Kokoro khud isi architecture ka derivative hai, matlab ye "upgrade" nahi |
| Veena (Maya Research) | Haan, Hindi+English code-mix verified card | Apache 2.0 verified card | 3B, card khud kehta hai GPU chahiye, CPU significantly slower | Legal + Hinglish-native, lekin **sandbox CPU par impractical**; future GPU/laptop option ke roop mein note karo |
| Indic-Speak (Bodhan AI) | Haan, Hindi production tier, style/emotion labels | **Indic Open Model License v1.0** — commercial free with conditions (credit, same-licence derivatives, hosting-as-service par written sign-off, 500M MAU/$250M par alag licence) + Llama-3.2 upstream terms | 3.78B params bf16 (~7.6 GB weights arithmetic), gated | Quality promising (AI4Bharat ki current recommendation) lekin **sandbox CPU impossible** aur style control card khud "preview-quality, not consistent" kehta hai |

## Recommendation (next step, approval ke baad hi)

1. **Pehle Chatterbox Multilingual V3 / Hindi pack** ka chhota CPU test: 3–4 Hinglish lines, exaggeration 0.5 vs 0.7, time + peak RAM measure. Download ~3.2 GB (secondary figure) — approval chahiye, is research mein kuch download nahi kiya.
2. **Phir IndicF5** agar Navya/Aayush ki consented reference recording mil sake; warna **Indic Parler-TTS Rohit voice** caption-expressivity test.
3. Teeno mein Hinglish code-switch (Roman script input vs Devanagari mein English words) alag se test karna — kisi ke liye bhi Hinglish quality verified NAHI hai. Script ko Devanagari mein rakhna sabse safe assumption hai.
4. Kokoro tab tak fallback rahe — legal hai, CPU-light hai, bas emotion ceiling hai.

## Unverified list (plainly)

- Chatterbox Hindi pack exact download size, hamare 4-core sandbox par speed, Hinglish quality.
- IndicF5/Parler CPU speed aur peak RAM is sandbox par; Parler Hindi emotion quality.
- SPRINGLab F5-Hindi exact download size aur quality.
- Koi bhi model Navya ke kaan par Kokoro se behtar lagega ya nahi — ye listening test se hi pata chalega, research se nahi.
- Licence summaries research hain, legal advice nahi; monetisation se pehle chosen model ka licence text ek baar phir padhna.

## Sources (verbatim URLs from search results)

Primary / model cards:
- https://github.com/resemble-ai/chatterbox
- https://huggingface.co/ResembleAI/chatterbox/blob/main/README.md
- https://huggingface.co/Stingy37/indic-parler-tts-mirror
- https://huggingface.co/maya-research/Veena
- https://huggingface.co/bodhan-ai/indic-speak/blob/main/README.md
- https://github.com/nari-labs/dia
- https://github.com/fishaudio/fish-speech
- https://github.com/yl4579/styletts2
- https://huggingface.co/Aditya02/IndicF5/blob/main/README.md
- https://huggingface.co/rhasspy/piper-voices/discussions/115

Secondary (licence/size/hardware cross-checks):
- https://www.sonexlabs.com/blog/best-open-source-hindi-tts
- https://setuproll.com/how-to/lai-29-run-indicf5-locally
- https://forgepc.co.uk/picks/best-f5-tts-language-models-2026
- https://money-lab.app/blog/can-you-use-f5-tts-commercially-licence-checkpoints-voice-cloning-2026
- https://ai-game.dev/packages/aigd.tts-chatterbox-multilingual-v3
- https://ai-opensource.com/models/chatterbox/
- https://www.openspeech.dev/models/xtts-v2
- https://nivantlabs.com/blog/ai-tools-fish-speech/
- https://forgepc.co.uk/versus/fish-speech-vs-chatterbox
- https://freakyjolly.com/piper-tts-local/
- https://www.agentropic.ai/blog/local-models/piper-tts/
- https://huggingface.co/dhammagift/pali-tts
- https://terryl.in/en/blog/cosyvoice-3-voice-cloning
- https://duowave.live/models/orpheus
- https://indiaaistartups.com/blog/open-source-ai-models-indian-languages

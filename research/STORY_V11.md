# STORY V11 — Viral Reel Compare + Perfect Story (Pilot Loop v11)

Date: 2026-12-28 | Free only | Muse VIDEO banned | story.json EDIT NAHI kiya — parent karega
Padha: stories/mountain-jeep, river-boat, city-road story.json (v9 narration) + engine-v9 frames teeno sheet + VIRAL_REEL_RESEARCH.md + SCRIPT_RESEARCH.md

## 0. Timing rule (Chatterbox measured, task se)
Sample: 11 words = 4.28s (ex0.5) / 3.84s (ex0.7) → **2.6–2.9 words/sec**.
10s me max ~24 words safe. Neeche teeno script **22–23 words** rakhe hain:
- 22 words → bolna 7.6–8.5s + pause ~0.7s = **8.3–9.2s** ✅
- 23 words → bolna 7.9–8.8s + pause ~0.7s = **8.6–9.5s** ✅
- Voice ~9.3–9.6s par khatam, last 0.4–0.7s loop-hold (gaadi/boat motion chalti rahe, black/fade nahi).
- Numbers (6/5/7) Devanagari TTS me shabd me likhe (छह/पाँच/सात) — word count same rehta hai.
- Twist teeno me word 15–16 par hai → **~5.5–6.0s** par padega (dusra hook, VIRAL_REEL_RESEARCH §1/§8).

---

## 1. Viral compare — v9 frames vs viral bar (honest)

| Cheez | Viral bar | v9 me asal me dikha | V11 fix |
|---|---|---|---|
| Hook 0–1s | Bada subject + motion + bada hook text, open-loop sawaal | Hook text hai par lamba (4–5 shabd, 2 line), ~2.4s tak screen par; subject bada hai (jeep/city) par river me boat chhoti, beech me khoyi hui | Hook text 3–4 shabd, sirf 0–2s; pehle 3 bole hue shabd hi hook ("Ruko! Gulmarg, subah…") |
| Narration = visual? | Jo bolo wo dikhe, payoff visible ho | **City: "signal laal/hara, sab pareshan" — frame me signal hi nahi, dusri gaadi hi nahi, ek akeli SUV hai. River: "Varanasi, ghanti baji" — frame me pine forest + speedboat hai, ghat/mandir/dhundh kuch nahi. "Boat kahan?" jabki boat saamne dikh rahi hai** | Script ab wahi bolta hai jo engine dikha sakta hai; jo nahi dikhta (signal, suraj, dhundh) wo environment fix list me hai — bina uske wo line mat chalao |
| Emotion | Ek feeling, flip ho (darr→relief) | Koi insaan/feeling nahi: "barf hi barf thi", "boat dheere badhti rahi" = scenery report. Yahi "narration cheap" ki jad hai — voice se pehle script khaali tha | Har script me dil-wali line: "dil ruk gaya / dil ghabra gaya / dil pareshan" + ghar/akeli feeling |
| Twist ~6s | Naya visual + naya sawaal-jawab | Mountain me steering-ulta hai (acha), river/city me twist sirf awaaz me hai (ghanti/signal dikhta nahi) | Twist = visible action: steering ulta + jeep nikli / suraj nikla + kinara dikha / signal hara + gaadi bhaag nikli |
| Loop ending | Last line pehli line me ghule | "phir phisli? / kal phir?" — loop hai par kamzor, "kal phir?" teeno me same = copy-paste lagta hai | Har ending apne hook se bandhi: "Phir phislegi?→Ruko! phisli" / "Kal phir akeli?→akeli kyun?" / "Kal phir rukegi?→ruki kyun?" |
| Frame fullness | Hero bada, layers, khaali hissa kam | Mountain: neeche aadha frame khaali barf. River: boat chhoti, upar ped hi ped. City: sadak khaali, andhera zyada | Neeche environment fix per story |
| Captions | 2–4 shabd, bade, beech me, 1 highlight | Chunking sahi, highlight sahi, par size chhota (phone par arm-length par mushkil) | Size bada karo (VIRAL §4: ~60–80px), chunk wahi rakho jo neeche diye hain |

**Sach:** script perfect karne se narration ka aadha masla hal hoga. Dusra aadha voice delivery hai (flat TTS) — Chatterbox ex0.7 par punctuation wale pause ("...", "—", "!") hi emotion laayenge. Script akele "viral" nahi karega jab tak §5 wale visual mismatch fix na hon.

---

## 2. mountain-jeep — V11 (darr → relief)
**Roman (captions):**
> Ruko! Gulmarg, subah 6 baje — jeep phisli, dil ruk gaya! Tyre ghumte rahe, jeep hili nahi. Steering ulta... jeep nikli! Phir phislegi?

**Devanagari (TTS):**
> रुको! गुलमर्ग, सुबह छह बजे — जीप फिसली, दिल रुक गया! टायर घूमते रहे, जीप हिली नहीं। स्टीयरिंग उल्टा... जीप निकली! फिर फिसलेगी?

- **Words: 22** → est. 8.3–9.2s ✅
- Hook 0–1s: "Ruko!" (direct address, thumb-stop) + jagah+time turant. Hook text: `RUKO! JEEP PHISLI!`
- Twist ~5.5s (word 15): "Steering ulta..." — pause ke baad "jeep nikli!" payoff. SFX: tyre-phisalne ki awaaz hook par, engine-zor twist par.
- Loop: "Phir phislegi?" → replay par "Ruko! … jeep phisli" — sawaal ka jawab loop khud deta hai.
- Caption chunks: `Ruko!` / `Gulmarg, subah` / `6 baje —` / `jeep PHISLI,` / `dil ruk gaya!` / `tyre ghumte rahe,` / `jeep hili NAHI.` / `steering ULTA...` / `jeep NIKLI!` / `phir phislegi?`
- captionKeywords: `["phisli", "nahi", "ulta", "nikli"]`
- Purane se fark: "phisli, phir?" (khaali) → "dil ruk gaya" (feeling); "saamne barf hi barf thi" (filler, visual repeat) hata diya; time add (specificity).

## 3. river-boat — V11 (akelapan → sukoon)
**Roman (captions):**
> Subah 5 baje, Varanasi mein boat akeli kyun? Dhundh mein kinara gayab, dil ghabra gaya. Phir suraj nikla... kinara dikha! Kal phir akeli?

**Devanagari (TTS):**
> सुबह पाँच बजे, वाराणसी में बोट अकेली क्यों? धुंध में किनारा गायब, दिल घबरा गया। फिर सूरज निकला... किनारा दिखा! कल फिर अकेली?

- **Words: 23** → est. 8.6–9.5s ✅
- Hook 0–1s: time pehle shabd me + "akeli kyun?" open loop. Hook text: `SUBAH 5 BAJE, AKELI KYUN?`
- Twist ~5.8s (word 16): "Phir suraj nikla..." — **ghanti hata di** kyunki ghanti dikhti nahi thi; suraj/kinara lighting-change se dikh sakta hai. Ghanti sirf halki SFX background me rakho, script me nahi.
- Loop: "Kal phir akeli?" → "Subah 5 baje… akeli kyun?" seedha judta hai.
- Caption chunks: `subah 5 baje,` / `Varanasi mein` / `boat AKELI kyun?` / `dhundh mein` / `kinara GAYAB,` / `dil ghabra gaya.` / `phir SURAJ nikla...` / `kinara DIKHA!` / `kal phir akeli?`
- captionKeywords: `["akeli", "gayab", "suraj", "dikha"]`
- Purane se fark: "boat kahan?" (boat dikh rahi thi, jhootha sawaal) → "akeli kyun?" (sach + feeling); "dheere badhti rahi" filler hata.

## 4. city-road — V11 (pareshani → ghar ki bhaag)
**Roman (captions):**
> Delhi, shaam 7 baje — gaadi ruki kyun? Horn bajta raha, ghar door, dil pareshan. Phir signal hara... gaadi bhaag nikli! Kal phir rukegi?

**Devanagari (TTS):**
> दिल्ली, शाम सात बजे — गाड़ी रुकी क्यों? हॉर्न बजता रहा, घर दूर, दिल परेशान। फिर सिग्नल हरा... गाड़ी भाग निकली! कल फिर रुकेगी?

- **Words: 23** → est. 8.6–9.5s ✅
- Hook 0–1s: jagah+time + "ruki kyun?" — purana "kyun bhaagi?" visual se ulta tha (gaadi khadi/slow dikh rahi thi), ab hook visual se match karta hai. Hook text: `DELHI 7 BAJE: RUKI KYUN?`
- Twist ~5.5s (word 15): "Phir signal hara..." + gaadi ki speed badhna = visible payoff. SFX: horn beech me, twist par engine + horn band.
- Loop: "Kal phir rukegi?" → "gaadi ruki kyun?"
- Caption chunks: `Delhi, shaam` / `7 baje —` / `gaadi RUKI kyun?` / `horn bajta raha,` / `ghar door,` / `dil PARESHAN.` / `phir signal HARA...` / `gaadi BHAAG nikli!` / `kal phir rukegi?`
- captionKeywords: `["ruki", "pareshan", "hara", "bhaag"]`
- Purane se fark: "sab pareshan the" hata (frame me "sab" hai hi nahi) → "dil pareshan" (ek feeling, jhooth nahi); "ghar door" relatable wajah add.

---

## 5. Environment fix — script tabhi sach hoga jab ye dikhe (parent/build ke liye)
1. **mountain-jeep:** neeche ka khaali barf-foreground kam karo (camera neeche/jeep bada), tyre close-up twist se pehle, barf udti hui (particles) phisalne par. Ye teeno me sabse taiyaar hai.
2. **river-boat (sabse bada mismatch):** pine forest ≠ Varanasi. Ya to ghat ki seedhi + mandir silhouette + asal dhundh (fog badhao) + lakdi wali naav, ya jagah ka naam badal ke pahadi jheel kar do. Speedboat model "akeli boat subah" wali feeling ke ulta hai. Suraj-nikalna twist par lighting dawn→golden badlo, kinara reveal karo. **Bina iske script mat chalao — viewer pehle frame me pakad lega.**
3. **city-road:** signal prop lazmi hai (laal→hara twist par, camera me dikhe), 2–3 dusri gaadiyaan ya kam se kam headlights, gaadi twist se pehle asal me ruki/slow aur baad me tez. Andhera halka kam, building lights zyada.
4. Teeno: hook text sirf 0–2s, captions bade, SFX hook+twist par (VIRAL §7), end frame = start jaisi composition (loop seam).

## 6. Parent ke liye ready fields (story.json me ye daalna hai, maine nahi daala)
```json
mountain-jeep: narration="Ruko! Gulmarg, subah 6 baje — jeep phisli, dil ruk gaya! Tyre ghumte rahe, jeep hili nahi. Steering ulta... jeep nikli! Phir phislegi?"
  narrationTts="रुको! गुलमर्ग, सुबह छह बजे — जीप फिसली, दिल रुक गया! टायर घूमते रहे, जीप हिली नहीं। स्टीयरिंग उल्टा... जीप निकली! फिर फिसलेगी?"
  hookText="RUKO! JEEP PHISLI!"  captionKeywords=["phisli","nahi","ulta","nikli"]
river-boat: narration="Subah 5 baje, Varanasi mein boat akeli kyun? Dhundh mein kinara gayab, dil ghabra gaya. Phir suraj nikla... kinara dikha! Kal phir akeli?"
  narrationTts="सुबह पाँच बजे, वाराणसी में बोट अकेली क्यों? धुंध में किनारा गायब, दिल घबरा गया। फिर सूरज निकला... किनारा दिखा! कल फिर अकेली?"
  hookText="SUBAH 5 BAJE, AKELI KYUN?"  captionKeywords=["akeli","gayab","suraj","dikha"]
city-road: narration="Delhi, shaam 7 baje — gaadi ruki kyun? Horn bajta raha, ghar door, dil pareshan. Phir signal hara... gaadi bhaag nikli! Kal phir rukegi?"
  narrationTts="दिल्ली, शाम सात बजे — गाड़ी रुकी क्यों? हॉर्न बजता रहा, घर दूर, दिल परेशान। फिर सिग्नल हरा... गाड़ी भाग निकली! कल फिर रुकेगी?"
  hookText="DELHI 7 BAJE: RUKI KYUN?"  captionKeywords=["ruki","pareshan","hara","bhaag"]
```
Note: captionChunkStarts / voiceEndSec naye TTS ke baad ASR se dobara nikaalne padenge — purane timing copy mat karo.

## 7. Industry-ready honest judgement
- **Script structure: industry bar par hai** — 1s hook, specific jagah+time, emotion flip, ~6s visible twist, loop ending, 22–23 words (timing safe), normal Hinglish, shuddh shabd zero. Ye hissa ready hai.
- **Video abhi viral-ready NAHI hai.** Wajah script nahi: (1) river/city me script jo bolta hai wo frame me hai hi nahi (ghat/dhundh/signal/traffic), (2) koi insaan/character nahi — faceless me vehicle hi hero hai, use aur bada/close chahiye, (3) voice delivery flat rahi to ache shabd bhi cheap lagenge — Chatterbox ex0.7 + SFX + music ducking se test karke Navya ko sunao, bina sune "perfect" mat bolo.
- Teeno me mountain-jeep sabse kareeb hai; river-boat sabse door. Pehle mountain ko is script se bana ke dikhao, phir baaki do environment fix ke baad.

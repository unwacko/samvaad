# Samvaad: voice order logging for India's field sales reps

**Bolo, order ho gaya.** A sales rep holds one button and says the order in Hindi, Hinglish or English. Samvaad turns that sentence into a structured, saved order, with no forms and no typing.

| | |
|---|---|
| **Live demo** | **https://samvaad-xba4.onrender.com** (open on a phone in Chrome, allow the mic, hold the button and speak) |
| **Run locally** | `docker compose up --build` → http://localhost:3000 (boots with no keys) |
| **Theme** | Livelihoods and small business (Wispr Flow "Build for Bharat" hackathon, Round 2) |
| **What's inside** | A JS SDK for React Native + Web (`src/`), the backend API and the web demo (`server/`) |

> The demo runs on Render's free plan. If it has been idle, the first load can take about 50 seconds while the server wakes up.

---

## The problem

India has more than 12 million kirana shops (a commonly quoted estimate). They're served by lakhs of field sales reps who each visit 25 to 40 shops a day. At every shop they record a multi-item order. Their company apps are built around forms: pick the shop, search the product, type the quantity, choose the payment type, then repeat for each item.

In a crowded shop, one-handed, typing in a language they rarely type, reps skip the app. They write in notebooks or send themselves WhatsApp voice notes, then re-enter everything at night. Orders get lost, quantities go wrong, credit (*udhaar*) terms are forgotten, and managers see the data a day late.

## Why voice is the product

- **One sentence carries every field.** *"Sharma Traders ko 50 packet Maggi aur 20 Parle-G, payment udhaar"* is the shop, two items, two quantities and the payment terms, said in about 5 seconds. The same order takes 6+ steps in a form.
- **Reps already say it out loud** to the shopkeeper. Samvaad listens to what they would say anyway.
- **Code-mixed speech is the real input.** Hindi and English mix mid-sentence, and product names come out in Devanagari or Roman script. Samvaad normalises all of it.
- **Hands and eyes stay free.** The screen is only for confirming, never for data entry.

## Demo flow

1. Open the [live demo](https://samvaad-xba4.onrender.com) and hold **[ Hold to talk ]**.
2. Say: *"Sharma Traders ko pachas packet Maggi aur bees Parle-G, payment udhaar."*
3. Let go. A card shows **Sharma Traders · Maggi × 50 · Parle-G × 20 · credit**, and the order is added to *Today's orders*.
4. Try *"Singh Brothers visit done"* (logs a visit) or *"Open Patel Kirana"*.
5. If it isn't sure what you meant, it shows choices ("Kaunsa wala?") instead of saving a wrong order.
6. No mic? Tap any line under **Try saying** to preview the same flow.

**Verified on the live deployment:** a real Hindi recording was transcribed as `50 मैगी पैकेट्स, 2 नॉर पैकेट्स, पेमेंट बाद में` and came back as:

```json
{ "intent": "log_order",
  "params": { "items": [{ "product": "Maggi", "qty": 50 }, { "product": "Noor", "qty": 2 }], "payment": "pending" },
  "confidence": 0.9 }
```

Notice "Noor": Knorr was misheard. That's exactly the accuracy risk we describe below, and it's why we keep a confirmation step.

## How it works

```
Phone mic ──► Samvaad SDK ──► POST /process ──► ffmpeg → 16 kHz WAV
 (web / RN)    records audio                    ├─► Sarvam STT (Hindi, Hinglish, English)
                                                └─► Claude Haiku: transcript + your intent schema → JSON
App ◄── onIntent({ name, params, confidence, rawTranscript }) ◄──┘
```

- **Speech to text:** [Sarvam AI](https://www.sarvam.ai/), which is built for Indian languages and code-mixed speech.
- **Intent extraction:** Claude Haiku with a prompt tuned for Hinglish. It turns `udhaar` / `baad mein` into credit and `abhi` / `naqd` into cash, and writes Devanagari names in English (`मैगी` becomes `Maggi`).
- **Schema-driven:** the app declares its intents (`log_order`, `mark_visit`, …) and the model fills only those. Any field-sales app can reuse it.
- **Low confidence (below 0.6):** nothing is saved, and the user picks from suggestions.

## Use the SDK in your own app (about 10 lines)

```js
import { VoiceSDK, VoiceButton } from '@sociovate/samvaad'

VoiceSDK.init({
  apiKey: process.env.SAMVAAD_API_KEY,          // the API_KEY of your server
  apiUrl: 'https://your-samvaad-server.example.com',
  language: 'hinglish',                          // 'hinglish' | 'hi-IN' | 'en-IN'
  intents: [{ name: 'log_order', description: 'Sales rep logs an order at a shop',
    params: [{ name: 'shop_name', type: 'string' }, { name: 'items', type: 'array' },
             { name: 'payment', type: 'string', nullable: true }] }],
})

VoiceSDK.onIntent(intent => saveOrder(intent.params))
// <VoiceButton />  (web and React Native)
```

<details>
<summary>Full SDK reference</summary>

### `VoiceSDK.init(config)`

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `apiKey` | string | yes | | Your server's `API_KEY` |
| `apiUrl` | string | yes | | Your deployed Samvaad server URL |
| `language` | string | yes | | `'hinglish'` \| `'hi-IN'` \| `'en-IN'` |
| `intents` | array | yes | | Intent schema definitions |
| `hints` | string[] | no | `[]` | Speech-to-text hint words (product and shop names) |
| `confidenceThreshold` | number | no | `0.6` | Minimum confidence to fire an intent |
| `maxRetries` | number | no | `3` | Network retry count |
| `retryDelay` | number | no | `1000` | Base ms between retries |
| `timeout` | number | no | `30000` | Request timeout in ms |

### Callbacks

```js
VoiceSDK.onIntent(intent => { /* intent.name, intent.params, intent.confidence, intent.rawTranscript */ })
VoiceSDK.onError(error => { /* error.code, error.message */ })
VoiceSDK.onLoading(state => { /* 'recording' | 'processing' */ })
```

### `VoiceButton` props

| Prop | Type | Description |
|---|---|---|
| `screen` | string | Optional screen name for logging |
| `disabled` | bool | Disable the button |
| `style` | object | Custom styles |
| `onPress` / `onRelease` | function | Press and release hooks |

### Platforms
- **Web:** MediaRecorder (Chrome, Firefox, Safari 14.1+)
- **React Native:** `expo-av` (add `expo-av` and `expo-haptics`)

### Error codes

| Code | Cause |
|---|---|
| `AUDIO_ERROR` | Mic permission denied or recording failed |
| `NETWORK_ERROR` | Server unreachable after retries |
| `TIMEOUT` | Request exceeded the timeout |
| `API_ERROR` | Server returned 4xx/5xx |
| `INVALID_CONFIG` | `init()` not called or invalid config |

</details>

## Run it yourself

**Docker (recommended).** This starts without any secret keys:

```bash
docker compose up --build
# open http://localhost:3000
```

With no keys, the UI shows a **Key not set** notice and the sample orders still work. For live voice, copy `.env.example` to `.env`, set `SARVAM_API_KEY` and `ANTHROPIC_API_KEY`, and restart.

**Without Docker** (needs Node 20+ and ffmpeg):

```bash
cd server && cp ../.env.example .env && npm install && npm start
```

**Deploy:** on Render, choose New → Blueprint and pick this repo. `render.yaml` builds `server/` with Docker. Enter the two keys when asked.

| Env var | Required for | Notes |
|---|---|---|
| `SARVAM_API_KEY` | live voice | Speech to text |
| `ANTHROPIC_API_KEY` | live voice | Intent extraction (Claude Haiku) |
| `API_KEY` | production | Bearer secret for `/process`. **Always set it on a public deployment.** |
| `DEMO_ENABLED` | | `false` turns off the public demo page and `/demo/process` |
| `RATE_LIMIT_PER_MIN`, `DAILY_REQUEST_CAP`, `MAX_AUDIO_SECONDS` | | Cost guards |

## API

| Route | Auth | Purpose |
|---|---|---|
| `GET /health` | none | Status, plus whether the keys are configured |
| `POST /process` | `Bearer API_KEY` | multipart: `audio`, `schema` (JSON), `language`, optional `context` (hint words) |
| `POST /demo/process` | none | Same as `/process`. The server adds the key, so none reaches the browser. Rate-limited. |

## Repo map

```
src/                   SDK: index.js (VoiceSDK, useVoice), api-client.js, audio-recorder.js (web WAV),
                       rn-audio-recorder.js (expo-av), VoiceButton.web.js / .native.js, clarification-ui.js
server/src/            index.js (Express routes), sarvam.js (STT), intent.js (Claude prompt),
                       convert.js (ffmpeg), limits.js (rate limit and size caps)
server/public/         Web demo: index.html + samvaad.js (browser bundle of src/, `npm run build:demo`)
docker-compose.yml     One-command local run          render.yaml   One-click Render deploy
```

## Safety, cost and privacy

- **Keys:** no keys are in git. Keys live only in server environment variables and never reach the browser.
- **Cost guards:** a per-IP rate limit, a daily request cap, audio trimmed to 30 s, and caps on schema and hint sizes. The live demo is capped at 300 requests a day.
- **Privacy:** nothing is stored unless you set the Supabase variables. Demo orders are kept only in the browser's `localStorage`.

## Limits and risks

- **Accuracy in noisy shops** is the main risk. Accents vary and brand names get misheard ("Knorr" became "Noor" above). Mitigations: hint words, a confidence threshold, clarification choices and a confirmation card. Planned: a product catalogue with phonetic matching.
- **Dependencies:** Sarvam and Anthropic APIs, mobile data (an offline queue is planned) and mic permission.
- **Go-to-market:** companies buy sales tools, not reps, so Samvaad ships as an SDK that existing field-sales apps can embed.

## What's next

1. A spoken read-back and voice correction ("haan" to confirm, "Maggi 40 kar do" to change one line).
2. Product and shop catalogue matching for misheard names, plus asking for missing fields by voice.
3. Marathi (`mr-IN`) and more Indian languages.
4. An offline queue with sync, and a live manager view.
5. **Pilot:** 10 to 20 reps at one distributor for 2 weeks. Targets: ≥70% of orders captured at the shop, under 15 s per order and ≥85% confirmed without correction. These are goals, not results yet.

---

Built by team **Naturally Dumb** for the Wispr Flow × Scaler *Build for Bharat* hackathon.

<div align="center">

<a href="https://way-finder-bhopal.vercel.app"><img src="docs/banner.jpg" alt="Way Finder Bhopal — indoor navigation for hospitals, in your own language" width="100%"></a>

<br>

[![Open the app](https://img.shields.io/badge/▶%20%20Open%20the%20app-way--finder--bhopal.vercel.app/app-2563eb?style=for-the-badge)](https://way-finder-bhopal.vercel.app/app/)
[![Landing page](https://img.shields.io/badge/🌐%20%20Landing%20page-way--finder--bhopal.vercel.app-0f172a?style=for-the-badge)](https://way-finder-bhopal.vercel.app)
[![Gemma 4](https://img.shields.io/badge/🤖%20%20How%20Gemma%204%20is%20used-read%20below-7c3aed?style=for-the-badge)](#gemma-4-inside)
[![Gemini API](https://img.shields.io/badge/✨%20%20Best%20use%20of%20the%20Gemini%20API-read%20below-4285f4?style=for-the-badge)](#best-use-of-the-google-gemini-api)

[![Tests](https://img.shields.io/badge/tests-111-22c55e?logo=vitest&logoColor=white)](tests)
[![Offline](https://img.shields.io/badge/routing-100%25%20offline-0f172a)](src/engine)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](tsconfig.json)
[![Three.js](https://img.shields.io/badge/3D-Three.js-000?logo=threedotjs&logoColor=white)](src/map3d)
[![Vercel](https://img.shields.io/badge/deployed-Vercel-000?logo=vercel&logoColor=white)](https://way-finder-bhopal.vercel.app)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<br>

<img src="docs/screenshots/3d-real.jpg" alt="Demo City Hospital in the 3D Real view, with a live route from Registration" width="100%">
<sub>Demo City Hospital · 4 floors · 194 places · the route from Registration drawn on the 3D model</sub>

</div>

<br>

## What it does

Walk into a large hospital and the first problem is finding the department. Way Finder Bhopal fixes that: a QR code on the wall tells the app where you stand, you say where you need to go — in whatever language you think in — and a route appears on a map of the building and walks you there step by step. Routing runs in the browser, so it works on a cheap phone with no signal.

<br>

## The landing page

The site opens on a scroll-driven story: a translucent 3D model of the hospital, and as you scroll, a patient's journey plays out on it — scan the QR, ask in Hinglish, cross a floor, hit a broken lift and get re-routed. Every number on screen (metres, minutes, the 0.50 ms recompute) is computed live in the page by the same routing engine the app uses.

<p align="center"><img src="docs/screenshots/landing-story.jpg" alt="Landing page story step: Lift broken? Rerouted — the route recomputes around Lift A on the 3D model" width="100%"></p>
<p align="center"><sub>Step 4 of the story — tap "lift not working" and the route re-plans by the stairs, in half a millisecond</sub></p>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/landing.jpg" alt="Landing page, light theme"></td>
    <td width="50%"><img src="docs/screenshots/landing-dark.jpg" alt="Landing page, dark theme"></td>
  </tr>
  <tr>
    <td align="center"><sub>Light theme</sub></td>
    <td align="center"><sub>Dark theme — follows the system, or toggle it; <b>Open app</b> drops you into the app</sub></td>
  </tr>
</table>

<br>

## How it works

```mermaid
flowchart LR
    QR([QR on the wall]) -->|"#spot-id"| HERE[You are here]
    HERE --> ASK["Ask: 'blood bank kahan hai?'<br>type · speak · photo of the parchi"]
    ASK --> G[Gemma 4 → place id]
    G --> ROUTE["Dijkstra over the building graph<br>stairs · lifts · step-free"]
    ROUTE --> MAP[2D / 3D map + turn-by-turn, read aloud]
```

**1. You are here.** Every QR encodes a spot (`…/app/#GF-REG`); the app opens already knowing your position. No QR nearby? Say it (*"main 203 mein hoon"*) or photograph the sign on the wall.

**2. Ask in your own words.** Type, speak, tap a chip, or photograph the OPD slip. The **AI** badge means Gemma is on; without it the local search still works.

<p align="center"><img src="docs/screenshots/ask.jpg" alt="Home: search box, mic, parchi-photo button, quick chips" width="100%"></p>

**3. Route.** Dijkstra over the building graph — corridors, doors, stairs, lifts — with step-free mode, "lift not working" re-planning and avoid-crowds based on the hospital's usual busy hours.

**4. Follow.** Turn-by-turn steps, each with a 3D preview and *Read aloud*. Say "way ahead is blocked" and it re-plans.

<p align="center"><img src="docs/screenshots/navigating.jpg" alt="Turn-by-turn navigation with a 3D preview of the next turn" width="100%"></p>

<br>

## Gemma 4 inside

Routing, maps and search never touch a model — they run in the browser. Gemma 4 does exactly the three things a rule-based matcher cannot: understand a person, read a slip, read a sign.

```mermaid
sequenceDiagram
    participant V as Visitor
    participant A as App (browser)
    participant F as api/ (function)
    participant G as Gemma 4
    V->>A: "papa ICU mein hain, unse milna hai"
    A->>F: POST /api/ask {siteId, query, startId, lang}
    F->>F: prompt = place list + site rules + where the visitor stands
    F->>G: generateContent (JSON schema, temperature 0)
    G-->>F: {destination_id, start_id, reply_en, reply_hi}
    F->>F: check the ids exist in this building
    F-->>A: validated JSON
    A->>A: route with Dijkstra (offline), draw map, read reply aloud
```

### What Gemma does

| | Endpoint | Input | Gemma returns | Where you see it |
|---|---|---|---|---|
| **Understand the request** | `POST /api/ask` | Free text in Hindi, Hinglish or English — spelling mistakes, reasons, someone else's problem (*"report leni hai"*, *"khoon chahiye"*, *"papa ICU mein hain"*) | `destination_id`, and `start_id` if the sentence also says where they are (*"I am in 301, I need to go to 202"*); a one-line reply in English and spoken Hindi | The search box. The reply is shown and read aloud, and the route appears |
| **Read the parchi** | `POST /api/slip` | A photo of the OPD slip, prescription or test request — printed or handwritten | The one place the patient should go now, the department words it read, and the same two-language reply | The document button next to the mic. Nothing personal from the slip is kept or repeated |
| **Read the sign on the wall** | `POST /api/locate` | A photo of a room sign, door plate or corridor board | `node_id` of where the visitor stands, with `high / medium / low` confidence and the text it read | *Where am I* → *Choose a photo*, when there is no QR nearby |

<p align="center"><img src="docs/screenshots/whereami.jpg" alt="Where am I: say where you are, or photograph the nearest board" width="100%"></p>

Every answer is **structured JSON validated with Zod**, and every id Gemma names is checked against the building graph before use — the model can only point at rooms that exist. If the answer does not fit the schema, the app falls back to offline search instead of guessing.

What the API returns (the `/api/ask` answer is a real one from the [live site](https://way-finder-bhopal.vercel.app/app/)):

```jsonc
// POST /api/ask  {"query":"blood bank kahan hai","startId":"GF-REG","lang":"hi"}
{ "destination_id": "101", "start_id": "GF-REG",
  "reply_en": "Blood Bank is on the First Floor. The route is on your screen.",
  "reply_hi": "ब्लड बैंक (रक्त कोष) पहली मंज़िल पर है। रास्ता स्क्रीन पर है।" }

// POST /api/slip  {"image":"data:image/jpeg;base64,..."}
{ "destination_id": "GF-REG", "text_read": "Registration Desk",
  "reply_en": "The Registration desk is on the Ground Floor. The route is on your screen.",
  "reply_hi": "रजिस्ट्रेशन डेस्क ग्राउंड फ्लोर पर है। रास्ता स्क्रीन पर है।" }
```

### How the prompt is built

- **The whole building goes in the prompt** — every place as `id | English name | floor`, plus the spots a visitor can stand at. English names only: Devanagari costs several tokens a letter and the model maps Hindi requests to English names fine, so the prompt stays small and fast.
- **Per-building rules live in the data.** `site.json` carries an `aiRules` block in plain language — *"blood chahiye" means the Blood Bank, donating blood means 117, "dawai" means the pharmacy, "bharti" means admissions* — so a hospital teaches the model its own vocabulary without a deploy.
- **Where the visitor stands** is in the prompt, so *"toilet"* picks the closest one on their floor.
- **Privacy rules are part of the prompt**: for slips and signs, Gemma is told not to copy any name, age, phone, address or registration number into any field.
- **Tone rules too**: one or two short sentences, the way a kind hospital volunteer would say it — floor and block, "the route is on your screen", no turn-by-turn in prose (the app does that), and a short *"ghabraiye nahi"* if the person sounds worried.

### Two ways to run the same model

| | Hosted | Local |
|---|---|---|
| Model | `gemma-4-26b-a4b-it` on the Gemini API | `gemma4:e2b-it-qat` through Ollama (fits in 8 GB RAM) |
| Switch | set `GEMINI_API_KEY` | leave it unset; optionally `OLLAMA_URL`, `GEMMA_MODEL` |
| Used for | the [live site](https://way-finder-bhopal.vercel.app) on Vercel | the demo laptop, with no internet at all |

Same request both ways: one user message, an optional image, a JSON schema for the answer, `temperature 0`, thinking off on Ollama. A one-off `500` is retried once; a `429` switches the page to offline search at once.

### When there is no model

`GET /api/status` tells the page whether a key is configured. Without one, the **AI** badge and the two photo buttons hide and nothing else changes: text search runs through the local phrase matcher, which handles Hindi, Hinglish and English spellings — it just does not understand intent the way the model does. Every call is rate-limited per IP and times out rather than hang.

<br>

## Best use of the Google Gemini API

The live site runs **Gemma 4 (`gemma-4-26b-a4b-it`) through the Gemini API**: one `generateContent` endpoint, one key, and three jobs that a rule-based matcher can't do. Everything else (maps, routing, search) runs in the browser, so the API is used only where it adds something.

| Job | App endpoint | What is sent to the Gemini API | Real answer from the live site |
|---|---|---|---|
| Understand what a visitor says | `POST /api/ask` | Text: the building's place list, its `aiRules`, where the visitor stands, their words | *"doctor ne blood test karwane bola hai"* → `G-09` Sample Collection, with replies in English and Hindi |
| Read an OPD slip | `POST /api/slip` | The same prompt style plus the photo as `inlineData` | The demo X-Ray slip → `G-08`, `text_read: "X-Ray, Room G-08"`; the patient's name, age and OPD number were left out |
| Read a sign on the wall | `POST /api/locate` | A photo of a room sign or corridor board | The node id where the visitor stands, with a confidence level |

**How the API is used**

- **One request shape for text and photos.** `contents[0].parts` holds the prompt and, for photos, an `inlineData` image part. One server function (`geminiChat` in [`api/_lib.ts`](api/_lib.ts)) serves all three endpoints.
- **Answers are data, not prose.** Each endpoint has a Zod schema. `z.toJSONSchema` turns it into the JSON schema that goes in the prompt, and the reply is parsed and checked against the same Zod schema. Every id is then checked against the building graph, so the model can only name rooms that exist. A reply that doesn't fit is dropped and the app falls back to offline search.
- **Same question, same answer.** `temperature: 0`, and a short output budget (`maxOutputTokens: 2048`).
- **Thinking is kept out of the answer.** Gemma 4 on the Gemini API thinks first; parts flagged `thought` are dropped before parsing, and stray ```` ```json ```` fences are stripped.
- **Failures are planned for.** A `5xx` from Google is retried once. Text calls time out at 60 s and photo calls at 90 s. When a visitor closes the page, their request's abort signal cancels the Gemini call too, so no answer is generated for nobody.
- **The key never reaches the browser.** It is read from a Vercel secret and sent as the `x-goog-api-key` header from the server function. The live JavaScript was checked and contains no key.
- **Spend stays bounded.** Each IP address gets 20 text questions and 8 photos a minute. The phone shrinks photos before upload (1600 px for slips, 1280 px for signs), and the server refuses anything over 4 MB.
- **Privacy is part of the prompt.** For slips and signs Gemma is told not to copy any name, age, phone, address or registration number into any field. Nothing is stored, and only a place id from this building comes back.
- **A small prompt.** Place names go in English only; the whole hospital (194 places plus rules) is about 4.1k tokens.
- **The same request works offline.** Without `GEMINI_API_KEY` the identical prompt and schema go to Gemma 4 on Ollama on a laptop. With neither, the AI badge and photo buttons hide and the local phrase matcher answers.

<br>

## Screens

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/hindi.jpg" alt="Whole interface in Hindi"></td>
    <td width="50%"><img src="docs/screenshots/home.jpg" alt="Route on the 2D floor plan"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Hindi</b> — every label, step and place name, one tap to switch</sub></td>
    <td align="center"><sub><b>2D plan</b> — the fallback for phones without WebGL; <b>3D</b> and <b>Real</b> (with photos) are the other two views</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/floors.jpg" alt="Floor maps: what is on each of the four floors"></td>
    <td><img src="docs/screenshots/first-floor.jpg" alt="First floor in 3D"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Floor maps</b> — four floors, 194 places; routes cross floors by lift or stairs</sub></td>
    <td align="center"><sub><b>First Floor</b> — blood bank, labs, CT, billing, the skywalk</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/places.jpg" alt="Places directory"></td>
    <td><img src="docs/screenshots/emergency.jpg" alt="Emergency screen"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Places</b> — the directory, by category</sub></td>
    <td align="center"><sub><b>Emergency</b> — one tap to the nearest exit or ward</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile.png" alt="Mobile home" width="30%">&nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/mobile-nav.png" alt="Mobile navigation" width="30%">
</p>
<p align="center"><sub>On a phone — where it is actually used</sub></p>

<br>

## Features

| | |
|---|---|
| **Multi-floor routing** | Lifts and stairs are part of the graph; one continuous route from Gate 3 to a third-floor ward |
| **Step-free mode** | One toggle for wheelchair and stretcher friendly routes |
| **Lift out of order** | Mark a lift as not working and every route re-plans around it |
| **Avoid crowds** | The building ships its usual busy hours; routes steer around the 10 am registration rush |
| **Voice in and out** | Speak the destination, hear each step read back |
| **2D · 3D · Real** | Flat plan, 3D model, or the photo of the place |
| **Hindi / English** | Full UI translation, including place names and step text |
| **Works offline** | Routing runs in the browser; a service worker caches the building data |
| **Emergency** | One tap to the nearest exit or emergency ward |
| **No install** | A URL. Opens in any phone browser |

<br>

## Run it

```bash
npm install
npm run dev        # http://localhost:5173  (landing)  ·  /app/  (the app)
npm test           # 111 tests
npm run build
```

Copy `.env.example` to `.env` and set `GEMINI_API_KEY` for the Gemma features; without it everything else still runs.

**Deploy:** `vercel deploy --prod` (the `api/` handlers run as Vercel functions). Set `GEMINI_API_KEY` on the host.

<br>

## Add your own building

Drop a `site.json` in `public/sites/<id>/`, add the id to `SITE_IDS` in `src/data/loadSites.ts`, and import the file into `RAW` in `api/_lib.ts` so Gemma knows the building too. `points` + `walks` form the walking graph, each place attaches to it through `via`, and `aiRules` is where you teach Gemma the building's vocabulary. The loader validates the file on startup and names anything missing. `tools/gen_hospital.py` generates the demo hospital and is a good starting point; `tools/qrsheet.py` prints the QR codes.

<br>

## Built with

TypeScript · Vite · Three.js · Web Speech API · Service Worker · Vitest · Zod · Gemma 4 (Gemini API or Ollama) — no UI framework, so it stays fast on low-end phones.

## License

[MIT](LICENSE)

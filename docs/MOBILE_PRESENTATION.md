# Present StudyPrep in a phone layout from a laptop

## Fast path: use the live preview

The **StudyPrep mobile presentation** preview is the current working-tree web build. Open its live preview in a new browser tab, then use Chrome's device emulator:

1. Open DevTools with **F12** (or **Ctrl+Shift+I** on Windows/Linux; **Cmd+Option+I** on macOS).
2. Turn on the device toolbar with **Ctrl+Shift+M** (Windows/Linux) or **Cmd+Shift+M** (macOS).
3. Choose **Responsive** or a phone preset such as **Pixel 7** or **iPhone 14**. A viewport around **390 × 844** is a good presentation size.
4. Set zoom to **100%**, refresh once, and use **F11** for a clean, full-screen laptop presentation.

The preview's same-origin `/api/*` proxy forwards requests to the hosted Render API, so browser CORS does not block the live services. It does not contain or expose a Gemini key.

## Run the same presentation from a laptop checkout

Requirements: Node.js 24, npm, and an internet connection. In the project root:

**macOS/Linux**

```sh
EXPO_PUBLIC_API_URL=. VERCEL=1 npm run export:web
PORT=4180 node scripts/mobile-presentation-server.cjs
```

**Windows PowerShell**

```powershell
$env:EXPO_PUBLIC_API_URL = "."
$env:VERCEL = "1"
npm run export:web
$env:PORT = "4180"
node scripts/mobile-presentation-server.cjs
```

Then open **http://localhost:4180** and enable Chrome's device toolbar as above. Stop the server with **Ctrl+C**. If port 4180 is busy, choose another free port using `PORT=4181` (PowerShell: `$env:PORT = "4181"`). `EXPO_PUBLIC_API_URL=.` makes the client call the same-origin proxy; the proxy forwards only `/api/*` to `https://dcit26-reactnative-project.onrender.com` and removes the browser `Origin` header. No MongoDB URI or Gemini secret is put in the client.

For a different API host, set `STUDYPREP_API_ORIGIN` before starting the server. Use a staging API if you have one; the default is the live Render service.

## Service status and limits

- **Render:** `GET /api/health` currently returns `{"status":"ok","service":"studyprep-api"}`. The presentation proxy reaches that endpoint successfully.
- **MongoDB:** The API starts only after it connects to MongoDB and ensures its indexes; the healthy response is evidence of API startup after that initialization. Health alone does not prove account registration, saving, or syncing, so use a disposable test account for those workflows.
- **Gemini:** A real Gemini request has **not** been verified. The health route does not report whether `GEMINI_API_KEY` is configured, and no Gemini key is in the workspace. Keep the key in the Render API environment only—never in this Expo client or a Vercel client variable. To test it during rehearsal, sign in with an eligible demo account, select only synthetic text, accept the in-app Gemini/free-tier disclosure, and submit once. The request requires the adult/professional-use attestation and may consume provider quota. Do not use private notes, student data, real credentials, or confidential material.
- **Local CORS:** Direct browser calls from `http://localhost:8081` to the current Render API are not allowed by its CORS response. Use this presentation proxy rather than pointing the Expo browser build directly at Render. The stable Vercel origin is allowlisted, but its deployed client may not contain the latest local changes.

For a safe demo, use synthetic content and accounts, sign out after the presentation, and avoid recording passwords, API keys, account email, or private material.

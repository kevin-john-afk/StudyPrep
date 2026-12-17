# StudyPrep

StudyPrep turns your own notes and work or study documents into material you can actually practice with: notes, summaries, flashcards, and quizzes. Import a PDF, a Word file, a PowerPoint, or a picture, fix the text it reads, then study what it builds on iOS, Android, or in a browser.

It's built for adult learners, including adult university students and working professionals.

**The AI part is optional.** The Gemini workflow needs a signed-in cloud account with a self-attested 18+ professional or business use attestation, because Google's free tier doesn't fit a consumer or under-18 AI client. Everything else works without an account, without a network, and without a key.

## What you need first

- Node.js 20.16 or newer, plus npm.
- Docker Desktop or Docker Engine with the Compose plugin. That runs MongoDB and the API.
- Android SDK and an emulator for Android builds. iOS builds need macOS and Xcode.
- Optional: a Gemini API key. Without one, the AI endpoint returns a clear configuration error and the rest of the app still works.

## Gotchas, before you spend time debugging

- **Expo Go can't read PDF text or run automatic picture reading on mobile.** Those need a development build (`npm run android`, or `npm run ios` on macOS). Expo Go can still open the other screens.
- **Import limits:** 10 MB per file, 100 PDF pages, 100 slides, 100,000 characters. Password-protected files, older `.doc`/`.ppt`, scanned PDFs, and pictures embedded in Office files often have no readable text.
- **Automatic picture reading is a rough draft.** In a small browser test it read 13 of 57 handwritten words correctly, about 22%. Correct every word before you rely on it. Handwriting accuracy on phones and tablets hasn't been tested.
- **Import suggestions are rule-based, not AI.** They use simple text rules on the device and can miss the point. Check them against your source.
- **This is an assessed prototype, not production infrastructure.** The limitations section at the bottom lists what that means.

## The four workflows

1. **Import, choose, study.** Pick a PDF, Word file, PowerPoint, PNG, or JPG. StudyPrep reads the text on the device. For pictures you can type it yourself or try automatic reading, then fix anything it got wrong and choose summaries, reviewer notes, flashcards, or quiz questions. Preview and edit before saving.
2. **Create, save, practice, maintain.** Write notes, summaries, reviewers, quizzes, or cards. Quick-start multiple-choice, identification, and true/false quizzes. Save locally, and optionally consent to syncing text materials to the API and MongoDB. Study with feedback, rename a material, or delete it with confirmation. Cloud CRUD is owner-scoped.
3. **Pick text, agree, AI quiz, check, save.** Open a saved note, highlight the passage you want, confirm the exact text, read the Gemini data notice, and agree before anything is sent. Gemini suggests five multiple-choice questions. Edit them, then save if you want them.
4. **Invite, accept, share progress.** Sign in to get a private invite code, send and accept friend requests, mark a built-in lesson finished, and see accepted friends' profiles and finished lessons. There's no public directory and no email search.

The app also ships built-in study lessons, elementary math activities, vocabulary activities backed by a third-party dictionary API, and friend invites with friend-only profile views.

## Privacy, plainly

- Source images and PDFs are read on your device. They're never uploaded to the API or to Gemini.
- Your full profile, picture, and finished-lesson list are visible only to accepted friends. A pending request reveals just the sender's display name so the recipient can decide, and no picture or progress.
- You never auto-submit a whole note. You highlight a passage, confirm it, and consent per request. The client sends only `selectedText`, a selection assertion, and that consent to the StudyPrep API.
- The Gemini key stays on the server. StudyPrep doesn't store the passage you send. Quiz suggestions are saved only if you review them and press Save.
- Syncing to a cloud account is a separate choice, and the app says so before you turn it on. Notes, quizzes, and cards get copied to the configured StudyPrep API and MongoDB. Source files stay local. Neither local nor cloud records are encrypted by this app.
- Google's current free-tier terms allow prompts and responses to be used to improve Google products, including human review. **Don't send personal, confidential, or sensitive text.** Google also requires API users to be 18 or older and frames API use as professional or business use. The app and API require an adult-professional attestation, and it's self-attested, not verified. Don't offer the Gemini feature to under-18 users or as a general consumer service. Check the [current Gemini API terms](https://ai.google.dev/gemini-api/terms) and [model pricing and availability](https://aistudio.google.com/docs/models/gemini-3.8-flash) before you enable it, since both can change.

## Stack

- **Client:** Expo SDK 53, React 19, React Native 0.79, React Native Web, AsyncStorage, Expo DocumentPicker and FileSystem.
- **On-device file reading:** `fflate` for Word and PowerPoint, PDF.js on web and `expo-pdf-text-extract` on mobile for PDFs, ML Kit and Apple Vision on mobile with optional Tesseract.js in the browser for pictures. All of it runs on the device and none of it goes to Gemini.
- **API and data:** Node.js 20+, Express 5, Mongoose, MongoDB 7 through Docker Compose, Zod validation, bcrypt password hashing, JWT sessions, Helmet, a CORS allowlist, and rate limits.
- **Generative AI:** Google Gemini Interactions API, default model `gemini-3.8-flash`, called only from the API server. Structured JSON output is validated before it reaches the client.

## Local setup

```sh
git clone https://github.com/Axistence99/DCIT26-ReactNative-Project.git
cd DCIT26-ReactNative-Project
npm ci
cp .env.example .env
cp server/.env.example server/.env
```

Open `server/.env` and replace `JWT_SECRET` with at least 32 random characters. If you need a value:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Keep a real Gemini key in `server/.env` only. Never put it in the Expo `.env`, in `EXPO_PUBLIC_*`, in mobile source, in Git, or in a screenshot. You can leave `GEMINI_API_KEY` blank for local-only work.

Start the backend and MongoDB:

```sh
docker compose up --build -d
curl http://localhost:4000/api/health
```

The API and MongoDB host ports bind to `127.0.0.1` by default. The database volume survives `docker compose down` and a restart. **`docker compose down -v` deletes the database volume.** Don't expose this development database or API to the internet.

If you want a synthetic demo account and some sample data:

```sh
# In server/.env, change DEMO_EMAIL and DEMO_PASSWORD first.
docker compose exec api npm run seed
```

The seed creates only synthetic process-training notes and a sample quiz. The credentials are the values in `server/.env`. They're for local demos and shouldn't be reused in a public deployment.

### Run the client

The root `.env` holds only the client-visible API URL and the Docker port bindings. Nothing there is a secret.

- Web and iOS simulator: `EXPO_PUBLIC_API_URL=http://localhost:4000`
- Android emulator: `EXPO_PUBLIC_API_URL=http://10.0.2.2:4000`
- Physical device on a trusted network: set `API_BIND_ADDRESS=0.0.0.0` in the root `.env`, point the client at your computer's LAN IP, and restrict access with a firewall.

Then:

```sh
npm start
```

Pick web, Android, or iOS from Expo. `npm run web` goes straight to React Native Web.

### Install it on a phone as a PWA

The production web export ships a web app manifest, install icons, and offline app-shell caching, and the PWA bootstrap registers the service worker as soon as the script runs instead of waiting for `load`.

When StudyPrep opens in a supported mobile browser and isn't installed yet, it shows install help shortly after launch. On Android Chrome the native install sheet only opens after Chrome exposes `navigator.install()` or `beforeinstallprompt` and the user taps **Install app**. Chrome decides whether that direct action is available. When it isn't, the dialog points at Chrome's **⋮ → Add to home screen → Install** flow. If Chrome doesn't offer an **Install** choice at all, StudyPrep can't force the native sheet on that visit. Other Android browsers have their own menus and aren't promised the Chrome sheet. iOS doesn't expose a direct web install prompt, so the dialog explains **Share → Add to Home Screen → Add**.

Dismissing a direct install option snoozes the prompt for 30 days. Dismissing the Chrome menu fallback doesn't block a later direct prompt. Serve over HTTPS before you test installation. The result is a browser-installed PWA, not an APK or an App Store download; use the Android APK steps below when you need a native package. The app shell reopens offline once cached, but account updates, dictionary lookups, and imports that need reading files the browser hasn't stored still need internet.

## Commands and verification

| Command | Purpose |
| --- | --- |
| `npm start` | Start Expo after preparing the local web picture-reading and PDF files. |
| `npm run web` | Start Expo for React Native Web. |
| `npm run android` / `npm run ios` | Build and run a native development app. |
| `npm run export:web` | Prepare the picture-reading and PDF files, export the static web app, then add the PWA manifest, install metadata, offline app-shell cache, and phone icons into the ignored `dist/`. |
| `npm test --prefix server` | Run the API, validation, AI-contract, and edge-case tests. No Gemini calls are made. |
| `npm run test:learning-drafts` | Check the on-device suggestions for summaries, reviewer notes, flashcards, quiz types, and text that's too short. |
| `TEST_MONGODB_URI=mongodb://127.0.0.1:27017/studyprep-test npm test --prefix server` | Also run the MongoDB integration test against a **disposable test database**. It drops that database before and after the test. |
| `bash scripts/compose-smoke-test.sh` | Check the running Compose API and database, owner isolation, CRUD, and persistence across a container restart. It creates synthetic accounts and material; see the cleanup notes in `docs/COMPOSE_SMOKE_TEST.md`. |
| `npm audit --prefix server` | Review backend dependency advisories. |
| `npm audit` | Review Expo and client dependency advisories. |

The API suite uses in-memory model adapters for route contracts, and the optional MongoDB test exercises real Mongoose persistence. The AI suite uses deterministic fixtures and mocks, so it doesn't stand in for real model output. To send five synthetic, non-personal passages to Gemini, opt in explicitly and set a server key:

```sh
cd server
ALLOW_GEMINI_TEST_DATA=true npm run eval:live
```

The live script prints results and doesn't save them to MongoDB. Don't use real notes as test data on the free tier. See [`docs/TESTING.md`](docs/TESTING.md) and [`docs/AI_WORKFLOW.md`](docs/AI_WORKFLOW.md).

There are also `npm run test:*` guards for the client (`test:about`, `test:desktop`, `test:resilient-screens`, `test:home-social`, `test:material-quiz`, `test:daily-challenge`, `test:my-materials-field`). They read source files and assert invariants instead of rendering components, so they catch regressions without a browser or emulator.

## Where your data lives

- Local materials sit in AsyncStorage under `@prepcrux/materials-v1`. Quiz practice scores are in-session only. Malformed local storage is preserved rather than wiped.
- With cloud sync on, text notes, cards, and quizzes go to MongoDB scoped to your account. Create, update, and delete operations queue while offline and sync later. Separate per-account device caches stop one account's cloud materials from being pushed into another.
- The API covers registration, login, materials CRUD, a health check, and `POST /api/ai/quiz`. See [`docs/API.md`](docs/API.md) and [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md).
- Passwords are hashed with bcrypt. Access tokens live in device or browser AsyncStorage, which this app doesn't encrypt. Password reset by one-time email code is implemented but needs SMTP configured on the API host. Email verification, MFA, and account deletion aren't implemented.

### Importing files and reading pictures

Supported files are PDF, Word (`.docx`), PowerPoint (`.pptx`), PNG, JPG, and JPEG, up to 10 MB. Text is read on your device and the original file is never uploaded. For pictures, mobile tries automatic reading; in a browser you can type the words or choose **Try automatic text reading**.

Watch out for scanned PDFs and pictures inside Office files, which often have no readable text. Take a picture of the page and import that instead. Password-protected files and older `.doc`/`.ppt` files aren't supported. Limits are 100 PDF pages, 100 slides, and 100,000 characters.

See [`OCR_TESTING.md`](OCR_TESTING.md) for the technical test details on picture reading.

### Dictionary

Vocabulary fetches English entries from `https://freedictionaryapi.com/api/v1/entries/en/{word}` for curated words only, and it needs internet access. Definitions render as text and are attributed in the app to Wiktionary contributors under CC BY-SA 4.0. This isn't a Merriam-Webster word-of-the-day service.

## Deploying

### GitHub Pages (web only)

`.github/workflows/pages.yml` builds the static client and publishes it, so every push to `main` redeploys. Turn it on once: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

- Live URL for this repository: `https://axistence99.github.io/DCIT26-ReactNative-Project/`
- Set the Actions variable `EXPO_PUBLIC_API_URL` to the hosted API base URL, with no `/api` suffix. Leave it unset and local study features still work, but cloud account features stay unavailable.
- Pages can only serve static files. It can't host Express or MongoDB.

The Expo base path comes from `app.config.js`: Pages exports use `/DCIT26-ReactNative-Project`, Vercel exports use `/`. The repository name has to match that path, which it does here.

### Vercel (static PWA)

`vercel.json` runs `npm ci`, builds with `npm run export:web`, and publishes `dist`. Set Vercel's `EXPO_PUBLIC_API_URL` to the hosted API base URL, again with no `/api` suffix. Vercel only serves the static PWA; the Express API and MongoDB Atlas live elsewhere.

### The API and database

The hosted API is `https://dcit26-reactnative-project.onrender.com`, and its `/api/health` endpoint has returned `status: ok`.

- Set `CLIENT_ORIGINS` on the host to the exact web origins you use, comma separated: `https://studyprep-pwa.vercel.app` is always allowed, and add `https://axistence99.github.io` for Pages. Use exact origins, not wildcards.
- Set `TRUST_PROXY=1` behind Render so IP-based rate limits see the forwarded client IP. Don't use `true`.
- Keep `JWT_SECRET`, `MONGODB_URI`, SMTP credentials, and any `GEMINI_API_KEY` in the API host environment only. Never ship them to a client, GitHub Pages, or app source.
- Configure the host's `SMTP_*` variables from `server/.env.example` to enable email password recovery.
- Don't expose the local MongoDB service.

### Android APK for a class demo (no Play Console account)

You can share a directly installable APK through Expo Application Services (EAS) without a Google Play Console account. This repo has a `preview` APK profile in `eas.json` and keeps the stable application ID `com.prepcrux.studyprep`.

```sh
npm install --global eas-cli
eas login
eas update:configure
eas build --platform android --profile preview
```

`expo-updates` is already installed and the `preview` profile routes builds to the `preview` update channel. `eas update:configure` still needs to link the app to a project in your Expo account and write its project ID, update URL, and runtime version into `app.json`; that authenticated step hasn't been completed here. Once you're signed in and configured, EAS sets up app signing and returns an APK build URL.

Sideloading can be blocked by device management policies, and some unverified-developer flows add a 24-hour delay, so test on the actual phone first. Keep the same package ID and signing credentials for later APKs or they won't install as updates. The `preview` profile auto-increments the build number.

For JS, UI, copy, styling, and asset changes after the first build:

```sh
eas update --channel preview --message "Describe the change"
```

Native code, dependency, permission, or Expo SDK changes need a new APK. The installed app usually downloads an update and applies it on a later launch.

## Known limitations

- **No live Gemini run here.** No real key was supplied, so the provider call and real-model accuracy haven't been measured. The opt-in evaluator and key setup are documented.
- **The deployed API and Pages site can lag the repo.** Deploy the server changes and rebuild the Pages client before testing cloud features such as profile pictures, friend requests, and finished lessons. API health only proves startup and database connectivity, not registration, profile or friend sync, or AI flows. Run a synthetic end-to-end cloud test.
- **Docker Compose wasn't available in the build sandbox.** The server suite runs 45 tests, with 44 passing and one MongoDB integration test skipping when `TEST_MONGODB_URI` isn't set. Rerun it plus the Compose smoke test locally.
- **Web and Android bundle exports pass.** The Android export is not a signed or installable APK. An earlier simulated browser run passed before the friend and profile changes, so run a current browser pass and check on real devices before release.
- **The Render and Atlas backend is a demo.** Password reset needs SMTP. Email verification isn't included. Local storage isn't encrypted, age and use gating is self-attested, and rate limits are in memory. Add age assurance, durable rate limiting, monitoring and backups, and a privacy and security review before production.
- **`npm audit` on 2026-11-26 reports 19 client vulnerabilities** (17 moderate, 1 high, 1 critical) and none on the server. The Metro compatibility patch for `image-size@2.0.3` doesn't fix the remaining Expo SDK 53 advisories. See [`SECURITY.md`](SECURITY.md).

## Docs and submission evidence

- [`PROJECT_PROGRESSION.md`](PROJECT_PROGRESSION.md) and the root `Week 1` to `Week 4` folders: milestone notes and screenshots. Week 4 is reserved and empty until the final app is ready.
- [`docs/PROJECT_REPORT.docx`](docs/PROJECT_REPORT.docx): formatted report generated from [`docs/PROJECT_REPORT.md`](docs/PROJECT_REPORT.md). Rebuild it with `python scripts/build-project-report.py`.
- [`docs/USER_FLOWS.md`](docs/USER_FLOWS.md) and `docs/design/`: workflows, architecture, and wireframe evidence.
- [`docs/AI_WORKFLOW.md`](docs/AI_WORKFLOW.md), [`docs/API.md`](docs/API.md), [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md): implementation documentation.
- [`docs/TESTING.md`](docs/TESTING.md): current test status and the ten-case AI test log.
- [`docs/COMPOSE_SMOKE_TEST.md`](docs/COMPOSE_SMOKE_TEST.md): local Compose CRUD and persistence smoke test.
- [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md): a five to seven minute demo sequence with fallbacks.
- [`docs/TEAM_EVIDENCE_TEMPLATE.xlsx`](docs/TEAM_EVIDENCE_TEMPLATE.xlsx): blank role, contribution, and peer-rating workbook.

## Layout of the code

`App.js` is the entry point and holds the navigation shell. Everything else lives under `src/`, grouped by what a file does:

- `src/screens/`: full screens such as `SettingsScreen.js`, `StudyDashboard.js`, `MyMaterials.js`.
- `src/components/`: reusable UI such as `AppIcon.js`, `FlipCard.js`, `PwaInstallControl.js`.
- `src/lib/`: plain JavaScript and the platform-split document helpers (`extractPdfText.web.js`, `extractPdfText.native.js`, and friends).
- `src/theme/`: colour and spacing tokens plus the theme runtime.
- `src/hooks/`: `responsive.js`, `useReducedMotion.js`.
- `src/config/` and `src/data/`: hand-edited data and shipped static content.

`src/README.md` has the rules of thumb for adding files.

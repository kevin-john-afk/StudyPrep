# StudyPrep demo script (5–7 minutes)

## Prepare before the demo

```sh
npm ci
cp .env.example .env
cp server/.env.example server/.env
# Replace JWT_SECRET in server/.env; leave GEMINI_API_KEY blank unless an approved live demo is planned.
docker compose up --build -d
curl --fail http://localhost:4000/api/health
# Optional synthetic seed; use only on the local Compose database.
docker compose exec api npm run seed
npm start
```

Set the root `.env` API URL for the target: `http://localhost:4000` for web/iOS simulator, `http://10.0.2.2:4000` for the Android emulator, or the trusted computer LAN IP for a physical device. For the hosted demo, use `https://dcit26-reactnative-project.onrender.com` as `EXPO_PUBLIC_API_URL` (base URL only) in the client build and check `/api/health` before presenting. The current published Pages bundle includes that base URL, but its client and the hosted API predate the profile/friend/finished-lecture changes in this workspace; deploy the backend and rebuild Pages before demoing those flows. The health check confirms API/database startup but does not prove account sync works; use only synthetic test accounts/materials. Make sure no private work/student notes, real API keys, email accounts, or confidential data are visible in the screen recording.

If no MongoDB or API is available, still demonstrate the local import/manual workflow; state clearly that cloud is unavailable. If no Gemini key is available, do not imply that a mock quiz came from Gemini. Use a locally authored quiz instead. For a live model demo, use only fictional, non-sensitive professional-process text and first show the free-tier notice.

## Demo flow

### 1. Import and correct text locally (about 90 seconds)

1. Open **My materials** and choose **Import PDF, Word, PowerPoint, or image**.
2. Select a small synthetic file. Show the text StudyPrep reads on the device and explain that the original file is never uploaded. Saved materials can be stored in a connected StudyPrep account.
3. For a picture, type a few words yourself or choose **Try automatic text reading**. Explain that automatic reading may get words wrong, especially handwriting, so it must be checked.
4. Correct any text mistakes. Choose any combination of Summary, Reviewer, Flashcards, Multiple choice, Identification, and True/False; preview the suggestions and create the selected materials.
5. Open the notes, cards, and quiz from the collection. Explain that StudyPrep makes simple suggestions from the text on this device, not Gemini answers. Check and edit them before studying.

Use a short fictional passage such as an equipment handover procedure. The tracked seed notes are also synthetic process examples.

### 2. Create, study, and maintain a material (about 90 seconds)

1. Use the create grid to make a Summary or Reviewer, then try a Multiple Choice, Identification, or True/False quiz shortcut. Show that quiz types can be changed or mixed in the editor.
2. Save, then open the quiz; answer one question and show the feedback/explanation.
3. Use the title-edit action and save the renamed title.
4. If cloud is enabled, open account settings and show that the account is connected. Explain that the user separately consents before initial sync and that materials are account-scoped. Do not use a public demo account/password.
5. Optionally demonstrate delete confirmation with a temporary synthetic item.

### 3. Explain AI consent and review (about 90–150 seconds)

1. Open a saved note and choose **Generate AI quiz from selected text**.
2. Highlight only a fictional passage and press **Confirm only this selection**.
3. Show **Text to be sent** and the 18+/professional-use gate, Google free-tier product-improvement/human-review disclosure, and sensitive-data warning.
4. Check the per-request consent. Point out that the request schema has only the confirmed text and consent flags; no image/PDF/attachment or full note is sent.
5. If a key is configured, generate the quiz and review all five questions, options, correct answers, and explanations against the note. Edit one field before saving.
6. If Gemini is not configured or the live call fails, show the friendly fallback and make a quiz manually. Do not substitute the Playwright mock response or call it a live model result.

### 4. Invite a friend and share limited progress (about 90 seconds)

Run the updated client and API locally, or use a deployment that has both new feature changes. Use two synthetic accounts in separate browser profiles/devices; never use real personal profiles or email addresses in a recording.

1. On account A, open **Profile & settings**, set a synthetic display name, and upload a non-personal avatar. Open **Friends & shared progress** and copy the private invite code.
2. On account B, enter the code and send a request. Return to account A and show that the request is still pending; only the requester's display name/date are shown, not the profile picture or progress.
3. Accept the request explicitly. Open the accepted friend’s profile and point out the limited fields: display name, picture, and finished built-in lessons only. Email, custom notes/materials, and quiz answers are not shown.
4. On account A, open a built-in lesson summary and manually mark it finished. Check Progress, then refresh account B’s friend profile to show the server-synced lesson/date. Optionally mark the lesson unfinished and confirm it disappears after sync.
5. Explain that signed-in offline changes queue for sync; guest changes remain on that device and are not visible to friends until linked to an account and synced.

### 5. Wrap up (30 seconds)

Summarize that files are read on the device, study suggestions can be checked and edited, saved materials can be stored in the user's account, and sharing with a friend requires acceptance. Gemini is optional and only receives text the user chooses and agrees to send. The project is an assessment prototype, not a production-ready service.

## Optional verification before/after the demo

- `npm run test:learning-drafts`
- `npm test --prefix server`
- `TEST_MONGODB_URI=mongodb://127.0.0.1:27017/studyprep-test npm test --prefix server` (uses/drops the named disposable database)
- `bash scripts/compose-smoke-test.sh` (creates synthetic test accounts; see `COMPOSE_SMOKE_TEST.md`)
- `npm run export:web`
- `cd server && ALLOW_GEMINI_TEST_DATA=true npm run eval:live` only after a key is configured and all five passages are confirmed synthetic/non-sensitive.

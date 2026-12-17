# StudyPrep: on-device study materials with optional, consent-based AI quiz help

**Course / section:** **\*\*\*\***\_\_\_\_**\*\*\*\***  
**Team members:** Complete the blank workbook in [`TEAM_EVIDENCE_TEMPLATE.xlsx`](TEAM_EVIDENCE_TEMPLATE.xlsx)  
**Submission date:** **\*\*\*\***\_\_\_\_**\*\*\*\***  
**Application track:** Track B — Expo React Native

---

## 1. Executive summary

StudyPrep is a cross-platform Expo/React Native app that helps people turn notes, documents, and pictures into study materials. It supports adult learners, including adult students and working professionals; it is **not a student-only product**. Four main flows are implemented in the workspace: (1) import a file, check and correct the words StudyPrep reads, then choose study materials; (2) make, save, and practice notes, quizzes, and flashcards; (3) choose words for an AI quiz, agree before sending them, then check and edit the suggested questions; and (4) invite a friend, accept the request, and share a limited profile and finished built-in lessons. The new profile and friendship API changes still need deployment before the hosted app can use them.

Most study work happens on the device. StudyPrep reads files and pictures there and makes simple suggestions from the text. The original file is not uploaded. If a user connects an account, saved notes, cards, and quizzes can also be stored online. Gemini is separate: it only receives text the user selects and agrees to send for an AI quiz. Those questions are suggestions, not guaranteed answers, and the user can check and edit them before saving. The technical implementation uses a Node/Express API, MongoDB, authentication, validation, and rate limits for optional account features.

**Current verification (2026-11-26):** the latest Expo web export and Android JavaScript bundle export succeeded after the clearer import and picture-reading copy was added; the Android export is not a signed APK. The server suite passed 40 tests and skipped one expanded MongoDB integration test because `TEST_MONGODB_URI` was not set; the focused study-suggestion suite passes 4/4. In-memory API tests cover account-scoped profile pictures, invite requests/acceptance, friend-only profiles, email privacy, completion allowlisting, and unfriend behavior. The expanded MongoDB integration and a current browser workflow have not been run. The published Pages client and deployed API predate the account profile, friend, and finished-lesson changes; deploy the API and rebuild Pages before testing those cloud features. The old API health check verified startup/database connectivity only, not these flows. A real Gemini call was not run because no provider key was supplied. Docker Compose and native device builds still require local verification.

## 2. Problem, users, and goals

Learners often have course notes, training documents, slides, photographs, or handwritten notes that are hard to review and turn into useful practice. StudyPrep brings importing, checking and correcting text, making study materials, and practice together in one mobile-friendly app. Users can optionally keep saved text materials in a connected account.

The intended audience includes **adult university learners, adult students at CvSU, and adult working professionals**. AI eligibility is a separate and narrower gate: Google's current Gemini API terms require API users to be at least 18, prohibit clients directed to or likely accessed by under-18s, and describe API use as professional/business rather than consumer use. Therefore the Gemini-backed workflow requires self-attested 18+ status and professional/business learning use. It must not be presented as a consumer/under-18 service. Local/manual features remain usable without Gemini. The account attestation is not independently age-verified; this is a known release limitation, not a claim of formal age assurance.

### Objectives

1. Support at least three end-to-end study workflows in a cross-platform Expo app.
2. Keep file reading, text correction, study materials, and manual study tools available on the device without internet.
3. Provide meaningful authenticated CRUD backed by MongoDB.
4. Integrate relevant generative AI with provider disclosure, data minimization, per-request consent, output validation, and human review.
5. Document architecture, data/API contracts, test status, risks, fallbacks, and verifiable team evidence.

## 3. Product design and workflows

The app uses a compact, phone-first design with clear back buttons, labeled forms, and one main action per screen. Import guidance now uses plain language: it explains that files are read on the device, saved materials may be stored in a connected account, Gemini is a separate choice, and computer-made study suggestions can be wrong. The welcome and study-materials headers use the official app icon from `assets/icon.png`; star/asterisk/sparkle decorations were removed. The live Pages bundle includes the API base URL, but its client and deployed backend predate the account-profile, friend-invite, and finished-lesson features in this workspace. Wireframes and diagrams are in `docs/design/`; earlier mocked-browser screenshots are in `docs/screenshots/`. They show earlier interface states, not the new social screens or a live Gemini result. The wireframes are retrospective implementation evidence, not a claim of separate user research or Figma prototype authorship.

### Workflow A — Import a file, check its text, and study

```text
My Materials → choose a PDF, Word/PowerPoint file, or picture
→ StudyPrep reads text on the device → check and correct it
→ choose summaries, reviewer notes, flashcards, or quiz questions
→ preview and edit suggestions → save and study
```

PDF, Word, and PowerPoint text is read on the device. For pictures, mobile devices try automatic reading; the web version starts with a text box so the user can type, and offers a separate button to try automatic reading. The original file is never uploaded. If an account is connected, saved notes, cards, and quizzes can also be stored online. A small web test read only 13 of 57 handwritten words correctly, so automatic picture reading is a rough starting point; check and correct it, especially for handwriting. Mobile handwriting accuracy has not been tested; see [`../OCR_TESTING.md`](../OCR_TESTING.md).

StudyPrep's imported summaries, flashcards, and quiz questions are suggestions made on the device using simple text rules, not Gemini. They can be wrong or miss important details. The user can choose several types, preview and edit the results, and save only the selected materials. Summary and Reviewer are saved as notes; multiple quiz types can be combined into one quiz.

### Workflow B — Create, save, practice, and update materials

```text
Create notes, cards, or a quiz → save on this device
→ optionally connect an account for an online copy
→ read, flip cards, or answer questions → rename or delete
```

The app saves work on the device first. If the user connects an account and agrees, saved materials can also be stored online; offline changes wait until the device reconnects. Original photos and PDF files are not copied. Quiz scores appear during the practice session but are not saved as a history. Local account data uses the device storage and is not encrypted by this app.

### Workflow C — Choose words for an AI quiz

```text
Open a saved note → highlight words → check the exact text
→ read the privacy notice and agree to send it
→ Gemini suggests five questions → review and edit → save and study
```

The notice explains that Google may use free-tier prompts/responses to improve its products or have human reviewers read them; it warns users not to send personal, sensitive, or confidential text. Only the words the user selects and agrees to send are used for the request; the full note and original file are not sent. StudyPrep does not save that selected passage. Gemini's questions are suggestions, so the user must check and correct them before saving. Nothing is saved until the user chooses Save.

## 4. Architecture and implementation

The system has four primary components (see [`design/architecture.svg`](design/architecture.svg)):

1. **Expo React Native client:** the app runs on web and mobile; it saves work on the device first and reads file/picture text there. The technical name for picture-reading is OCR.
2. **Express API:** Node.js, Express, JWT auth, bcrypt password hashing, Helmet, CORS allowlist, in-memory rate limits, and strict Zod schemas. It exposes account, health, material CRUD, and selected-text quiz endpoints.
3. **MongoDB:** Docker Compose runs a local database with a persistent named volume. Mongoose `User` and `Material` collections are indexed; material queries include the authenticated owner.
4. **Gemini:** the API server holds the Gemini key and calls the Interactions API with structured JSON response formatting. Provider output is checked for exactly five questions and four distinct options per question before it is returned.

### Data model

`User` stores an email, bcrypt hash, created/updated timestamps, and adult-professional attestation. It does not collect DOB. `Material` stores owner ID, client material ID, kind, title, and either note text, cards, or quiz questions, with timestamps. A compound unique index on owner and material ID prevents duplicate records per account while allowing independent local IDs across users. See [`DATA_MODEL.md`](DATA_MODEL.md).

### API summary

- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET/POST /api/materials`, `GET/PUT/PATCH/DELETE /api/materials/:id`
- `POST /api/ai/quiz`

All material routes require bearer auth and enforce ownership. Strict schemas limit size and quiz structure. AI input requires 80–8,000 characters plus explicit selection/consent flags. The endpoint does not accept attachments. See [`API.md`](API.md) for exact examples/status behavior.

## 5. AI design, privacy, and validation

The AI feature helps users who want quiz questions from text they choose in a saved note; it is not a general chatbot. Gemini suggests five multiple-choice questions. The server asks it to stay close to the chosen text, ignore instructions inside that text, and say when there is not enough information. Users must check the questions before saving. The technical safeguards are described below and in [`AI_WORKFLOW.md`](AI_WORKFLOW.md).

The default model is `gemini-3.8-flash`, configured server-side. Google's current documentation lists a free tier, but actual quotas, eligibility, and terms may change. For free-tier service, Google may use prompts/responses to improve products and human reviewers may process them. The warning therefore discourages personal, sensitive, or confidential input. The API key is never included in the app bundle. The AI request is not persisted by StudyPrep; generated output is saved only after review. A provider timeout cannot guarantee the request was never received, and this is explained in the AI workflow documentation.

The user must be self-attested 18+ and use Gemini for professional/business learning. Because the app cannot independently verify age, public deployment to a broader audience would require more robust eligibility controls or disabling the AI feature. Current provider terms and API-key guidance are linked in [`AI_WORKFLOW.md`](AI_WORKFLOW.md).

### Offline and error fallback

When the internet, server, or Gemini is unavailable, users can still import files, type or correct text, make their own study materials, and use simple suggestions prepared on the device. Those suggestions are not Gemini answers and may be wrong, so they should be checked against the file. Error messages explain what to do next without revealing private text or technical server details.

## 6. Testing and evidence

The latest server run passes **40 unit/route/AI-contract/social-privacy tests**; the expanded MongoDB integration test is skipped because no `TEST_MONGODB_URI` was configured. The in-memory tests cover account-scoped avatars, invite-code requests/acceptance, accepted-friend profile visibility, email privacy, allow-listed completion tracking, and unfriend behavior. An earlier run with temporary MongoDB 7.0.14 exercised registration/login, material persistence, list/title update, account isolation, and deletion; it predates the friend and profile changes. The current focused client-generator suite passes **4/4** tests, including selected outputs, mixed quiz types, and insufficient source behavior. Run the expanded integration test against a disposable database; it drops that named test database before and after execution. Never point it at demo or production data.

An earlier Playwright Chromium smoke test ran the exported web app against a temporary mocked API. It passed account registration/attestations, note sync, selected-text consent/request, review and save of an editable AI quiz, quiz feedback/explanation, and rename, with no browser errors. It confirmed that the mock request body contained exactly three fields and the 394-character synthetic passage the user had selected. The browser smoke has not been rerun after the selectable import outputs or new profile/friend UI. **This was not a live Gemini call or real Mongo end-to-end browser test.** The expanded Mongoose integration test for avatar/friend/completion behavior has not yet run because no disposable `TEST_MONGODB_URI` was set.

Ten AI test cases cover valid input, missing consent, empty/too short/too long text, forbidden attachment fields, valid five-question output, wrong question count, duplicate options, and insufficient content. These are deterministic validator/fixture checks, not actual model outputs. The live evaluation script requires a Gemini key and explicit synthetic-test opt-in. No key was supplied, so **actual Gemini results and model quality remain unverified**. See [`TESTING.md`](TESTING.md) for the exact actual-result table and evidence.

The latest Expo web export and Android JavaScript bundle export succeeded, including the profile/friend changes; Android export is not a signed APK. The GitHub Pages deployment and hosted Render API predate these changes. The published Pages bundle includes the Render API base URL, but cloud profile/friend/completion behavior requires the updated API deployment and a new Pages client build. The server dependency audit has previously reported zero advisories; root client advisories are documented in `SECURITY.md` and should be re-audited before release. The old API health endpoint verifies startup/database connectivity only, not the new routes. A current browser workflow and full cloud account/friend smoke test remain pending. Existing screenshots use synthetic data and mocked API/AI responses, not live Gemini output.

## 7. Risks, fixes, and limitations

| Risk / limitation                                                                     | Mitigation or current status                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Free-tier provider data review/product improvement                                    | Clear per-request disclosure and consent; warn against sensitive content; send only explicit selection; no automatic full-note or file uploads.                                                                                                         |
| Gemini terms require adult professional use; self-attestation is not age verification | Restrict AI route/UI to an attested adult professional account; document no under-18/consumer targeting; keep as a prototype and add stronger assurance or disable before broad deployment.                                                             |
| AI quiz suggestions may be wrong                                                    | Ask Gemini to use only the selected text, check the returned question format, let the user edit every field, and require review before saving. Real-world answer accuracy has not been measured.                                                         |
| Picture text may be read incorrectly                                                  | Web imports start with typing; automatic picture reading is optional and editable. A small handwriting test read about 22% of words correctly, so check every word. Mobile handwriting accuracy is not verified.                                  |
| Credential/data exposure                                                              | Gemini/JWT secrets are server-only; `.env` ignored; `.env.example` safe. Client tokens/materials use unencrypted AsyncStorage; production secure storage and encryption are outstanding.                                                                |
| Unauthorized material access                                                          | JWT auth and owner-scoped Mongoose queries; integration test checked cross-account access returns 404.                                                                                                                                                  |
| Social profile privacy / abuse                                                       | Invite codes, acceptance, and accepted-friend checks gate profile/completion access; email/custom material data are not returned. Blocking/reporting and per-account social abuse controls remain future work.                                             |
| API abuse / cost                                                                      | Input bounds, in-memory IP rate limits, server key isolation, no provider call on invalid consent; durable limits and account-level quotas are still needed before production.                                                                        |
| Local Mongo prototype is insecure if exposed                                          | Compose port binds to loopback and remains local-only. The hosted API connects to MongoDB Atlas and passes health checks, but the exact Atlas access-list entries are unconfirmed; keep access limited to the required service ranges. Add monitoring, backups, retention controls, and review before production. |
| Expo/client transitive advisories                                                     | Server audit clean; the 2026-11-26 root audit reports 17 moderate, 1 high, and 1 critical vulnerability in the Expo SDK 53 client/tooling tree. The `image-size@2.0.3` Metro compatibility patch fixes asset bundling but does not clear these advisories. Review `SECURITY.md` and plan a supported SDK upgrade. |
| Native build/runtime unverified                                                       | Web and Android JavaScript bundle exports pass; older browser smoke predates profile/friend UI. Run a current browser workflow plus installable Android/iOS builds and device/screen-reader checks locally.                                                |
| Live Gemini and Docker Compose not verified in this environment                       | No key/Docker available. Mongoose persistence passed against temporary Mongo; run Compose locally and opt-in synthetic Gemini evaluation before marking final evidence complete.                                                                        |

## 8. Setup and demonstration

Prerequisites: Node.js 20.16+, npm, Docker/Compose; Android SDK for Android build, macOS/Xcode for iOS. Clone the repository, install with `npm ci`, copy `.env.example` to `.env`, and `server/.env.example` to `server/.env`. Set a unique 32+ character JWT secret; optionally add a Gemini key only to server `.env`. Start with `docker compose up --build -d`, check `/api/health`, optionally run the synthetic seed script, and start Expo with `npm start`. Choose web, Android, or iOS. The README contains exact emulator/device URL instructions and test commands.

For a safe demo, use made-up notes about an equipment handover or fictional process. Show how to import a file, check the text, and review the on-device study suggestions. If showing the AI quiz, explain the free-tier warning, use only fictional text, and check/edit the suggested questions before saving. If no Gemini key is available, demonstrate the on-device and manual tools instead.

## 9. Conclusion and future work

StudyPrep lets people make and study materials on their device, optionally keep saved materials in an account, request an AI quiz from selected and approved text, and share only a limited profile and finished built-in lessons with accepted friends. The interface uses the official app icon and simple privacy/accuracy guidance. The Render API and MongoDB Atlas backend pass the health check, but the deployed API and Pages app predate the profile, friend, and finished-lesson changes. The current Pages bundle includes the API address; deploy the updated server and rebuild/redeploy the client before testing these features online. EAS Preview needs its own API address. Next steps are cloud sign-up/friend tests, the Docker Compose check, an opt-in Gemini test using made-up text, native build/device checks, and completion of the team workbook. Before production, the project also needs stronger age checks, encrypted storage, reliable account recovery, abuse controls, monitoring, retention rules, accessibility/device testing, and legal/security review.

---

## Appendix A — Reproduction and evidence index

- Setup and commands: [`../README.md`](../README.md)
- API/data/AI contracts: [`API.md`](API.md), [`DATA_MODEL.md`](DATA_MODEL.md), [`AI_WORKFLOW.md`](AI_WORKFLOW.md)
- Tests and actual results: [`TESTING.md`](TESTING.md), [`../server/test/`](../server/test/)
- Docker Compose CRUD/persistence smoke test: [`COMPOSE_SMOKE_TEST.md`](COMPOSE_SMOKE_TEST.md)
- User flows and screenshots: [`USER_FLOWS.md`](USER_FLOWS.md), [`screenshots/`](screenshots/)
- Wireframes and diagrams: [`design/`](design/)
- File and picture text-reading tests: [`../OCR_TESTING.md`](../OCR_TESTING.md)
- Security findings: [`../SECURITY.md`](../SECURITY.md)
- Fillable team contribution/peer evidence: [`TEAM_EVIDENCE_TEMPLATE.xlsx`](TEAM_EVIDENCE_TEMPLATE.xlsx)

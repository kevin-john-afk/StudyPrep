# StudyPrep test evidence

**Status date:** 2026-11-26. Test data is synthetic. No real student/work notes, credentials, images, or PDFs were sent to Gemini.

## Summary

| Area                                    | Result            | Evidence / limitation                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Expo web export                         | PASS              | `npm run export:web` completed on 2026-11-26 after the profile/friend features and clearer import guidance; output in ignored `dist/`.                                                                                                                                                                                                     |
| Expo Android bundle export               | PASS              | `npx expo export --platform android` completed on 2026-11-26 after the clearer import guidance; this bundles JavaScript, not a signed/installable APK.                                                                                                                                                                                      |
| On-device study-suggestion tests         | PASS              | `npm run test:learning-drafts`: four checks for summaries, reviewer notes, selected study materials, flashcards, quiz types, and text that is too short.                                                                                                                                                                                  |
| API, validation, social/privacy tests   | PASS              | `npm test --prefix server`: 43 pass, 1 MongoDB integration test skipped when `TEST_MONGODB_URI` is unset. Friend-code, request approval, privacy, avatar access, completion allowlist, unfriend, and route-validation behavior use an in-memory model adapter; no provider calls.                                                          |
| Hosted API + Atlas health               | PASS — health only | The previous `https://dcit26-reactnative-project.onrender.com/api/health` check returned `{"status":"ok","service":"studyprep-api"}`; it predates the new profile/friend routes and does not prove registration, profile/friend sync, or AI flows.                                                                                     |
| GitHub Pages UI deployment               | NOT DEPLOYED       | The published client bundle embeds the hosted API base URL, but the current client and API deployment predate this profile/friend feature. Deploy the API and rebuild/redeploy Pages before testing cloud profile, friend, and completion flows.                                                                                              |
| MongoDB + Mongoose integration          | NOT RUN            | The expanded Mongo integration test covers account CRUD, avatar binary storage, friend request/acceptance, and shared completion, but was skipped because no `TEST_MONGODB_URI` was set. Run it against a disposable database; Docker Compose also needs a local smoke test.                                                                   |
| Browser workflow smoke                  | NOT RUN            | The earlier Playwright run covered previous workflows, not the new friends UI or completion controls. Run a current browser workflow with synthetic accounts after deploying the API; this does **not** validate real Gemini output or a native device build.                                                                                  |
| File and picture-text checks             | PASS with caveats | Earlier smoke checks passed Word/PowerPoint/PDF import limits and the manual-first picture-text flow. The latest web/Android exports include the plain-language updates; a new interactive browser test was not run. See `OCR_TESTING.md` for technical details.                     |
| Live Gemini output                      | NOT RUN           | No API key was supplied. Use the opt-in synthetic evaluator after confirming terms and adding a server key.                                                                                                                                                                                                                               |
| Native Android/iOS build/device         | NOT RUN           | Bundle export succeeded, but installing the app still requires a local Android SDK/emulator or macOS/Xcode.                                                                                                                                                                                                                              |

## Ten AI contract / edge cases

The tests in `server/test/live-cases.test.js` run with deterministic inputs and output fixtures. “Actual” is the observed validator/test result, not a claim that Gemini itself produced the output. These cases check the request guardrails and model-output contract; a separate live model evaluation is still required.

| ID    | Synthetic case                                                      | Expected                                            | Actual                  | Result |
| ----- | ------------------------------------------------------------------- | --------------------------------------------------- | ----------------------- | ------ |
| AI-01 | Valid process text with per-request consent                         | Accept text-only request                            | `true` (accepted)       | PASS   |
| AI-02 | Consent missing/false                                               | Reject before provider call                         | `false` (rejected)      | PASS   |
| AI-03 | Empty selected text                                                 | Reject                                              | `false` (rejected)      | PASS   |
| AI-04 | Selection shorter than 80 characters                                | Reject                                              | `false` (rejected)      | PASS   |
| AI-05 | Selection exceeds 8,000 characters                                  | Reject                                              | `false` (rejected)      | PASS   |
| AI-06 | Attachment field added to body                                      | Reject extra property; no image/PDF path            | `false` (rejected)      | PASS   |
| AI-07 | Valid structured response with five questions/four distinct choices | Accept and map answer index to StudyPrep quiz shape | `5` questions validated | PASS   |
| AI-08 | Model returns only four questions                                   | Fail closed with output validation error            | `AI_OUTPUT_INVALID`     | PASS   |
| AI-09 | Model returns duplicate options                                     | Fail closed                                         | `AI_OUTPUT_INVALID`     | PASS   |
| AI-10 | Model returns `insufficient` with no questions                      | Show safe insufficient-content fallback             | `AI_INSUFFICIENT_TEXT`  | PASS   |

Additional AI service tests cover absent server key (no network call), provider 429, network failure, malformed JSON, both Interactions response shapes, untrusted passage instructions, prompts to vary questions and ignore document metadata, and rejection of obvious fill-in-the-blank stems. They use stub responses and do not verify real Gemini behavior.

### Opt-in live model evaluation

Five fictional professional-process passages cover procedural content, short-but-factual text, numbered steps, prompt-injection-like source text, and safety process content. Run only with synthetic text:

```sh
cd server
ALLOW_GEMINI_TEST_DATA=true npm run eval:live
```

This sends five synthetic passages to the configured free-tier model and prints the actual structured outputs in the terminal. It does not write them to MongoDB. Review every output for factual grounding. Record the model, timestamp, actual outputs, and any corrections below after running it:

- Model/version: **\*\***\*\***\*\***\_\_**\*\***\*\***\*\***
- Date / evaluator: \***\*\*\*\*\*\*\***\_\_\_\***\*\*\*\*\*\*\***
- Five outputs reviewed: \***\*\*\*\*\***\_\_\***\*\*\*\*\***
- Corrections / failures: \***\*\*\*\*\***\_\***\*\*\*\*\***
- Evidence file/link: \***\*\*\*\*\*\*\***\_\***\*\*\*\*\*\*\***

**Current actual live result:** Not run; no `GEMINI_API_KEY` was provided during this implementation. Do not mark the live-model evaluation complete until the opt-in run succeeds and output quality is reviewed.

## Functional workflow test log

The browser smoke used a synthetic account `adult.professional@example.test`, a mock server, and fake quiz output. It verified:

1. Registration required cloud-sync consent plus adult/professional attestation.
2. A notes record saved locally and was sent through the API sync route.
3. The user explicitly selected and confirmed a synthetic passage. The captured body had exactly `selectedText`, `onlySelectedText`, and `consentToGeminiFreeTier`; the selected text matched the confirmed selection.
4. The mock quiz appeared in the editable quiz form and was saved only after the user selected Save.
5. Practice feedback and explanation rendered.
6. A title edit persisted through the API.

Screenshots are in `docs/screenshots/`. These show the UI and boundary flow, not a live provider response.

## Picture text-reading and file-import evidence

- In a small browser test, automatic reading got 13 of 57 handwritten words right (about 22%). Treat it as a rough starting point and check every word; typing the text yourself is recommended for handwriting. The technical name for this picture-reading feature is OCR.
- Handwriting accuracy on phones/tablets has not been measured. Clearly printed words may work better, but check the result before saving.
- Importer protections tested: 10 MB file-size cap, 100 PDF pages, 100 slides, 100,000 characters, malformed/encrypted ZIP rejection, relationship-ordered PPTX text, and decompression bounds.

## Reproduction commands

```sh
npm run export:web
npm test --prefix server
# Optional, destructive only to the named disposable test DB:
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/studyprep-test npm test --prefix server
```

The Mongo test drops the database named by `TEST_MONGODB_URI` before and after execution. Never point it at user/demo data.

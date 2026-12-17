# AI workflow: selected-note passage to editable quiz

## User task and output

The AI quiz feature uses only words the user chooses in a saved note and agrees to send. Gemini suggests five multiple-choice questions to save the user from writing every question by hand. The suggestions may be wrong: check and edit each question, choice, answer, and explanation before saving or studying.

## Eligibility and consent gates

The Google free-tier API is restricted in StudyPrep to accounts that attest to being at least 18 and to professional/business learning use. The account form states that Gemini must not be used as a consumer or under-18 feature. The attestation is self-reported, not identity/age verified.

For every AI request, the user must:

1. Open a saved notes record.
2. Highlight the desired passage in the source-note selector. No selection is preselected.
3. Press **Confirm only this selection** and inspect the exact text under **Text to be sent**.
4. Check the explicit free-tier consent box for that request.
5. Press **Generate 5-question AI quiz**.
6. Check and edit Gemini's suggested questions. Save only when you are happy with them.

The UI says Google may use free-tier inputs/outputs to improve products and human reviewers may process them. It warns against personal, confidential, or sensitive text and links the provider terms. The client sends no account email, note ID/title, file bytes, image, or PDF to Gemini. It posts only the confirmed string and consent assertions to the StudyPrep API. The API schema is `.strict()` and rejects any extra file/attachment fields.

## Request and processing

```text
Saved note in AsyncStorage/Mongo
        │ user highlights and confirms substring
        ▼
Expo TextInput selection range → exact selectedText string
        │ explicit free-tier checkbox + signed adult-professional account
        ▼
POST /api/ai/quiz (HTTPS in production; local HTTP only for Compose dev)
        │ Zod: 80–8,000 chars, two consent flags, strict keys; rate limit
        ▼
Express API builds a task prompt; no request-body logging or storage
        │ x-goog-api-key stays on server
        ▼
Gemini Interactions API · default gemini-3.8-flash
        │ structured JSON response
        ▼
Server validates five questions/four distinct choices/answer index
        │ returns quiz only; source passage is not returned/stored
        ▼
Editable Expo quiz form → user reviews → Save → local + optional MongoDB
```

The prompt treats the selected passage as untrusted reference data, tells the model not to follow embedded instructions, and forbids outside facts. It bans fill-in-the-blank/cloze prompts and asks for five distinct, complete multiple-choice questions using at least four supported approaches (such as explaining an idea, cause and effect, comparing or ordering steps, applying a rule, or connecting details). It also tells Gemini to ignore file/deck titles, creator credits, dates, slide/page numbers, repeated headers/footers, and other document boilerplate; headings may give context but should not become quiz facts by themselves. If the selection is mostly metadata or lacks enough content, Gemini should return `insufficient`. The model has no tools/search grounding enabled. The server rejects obvious blank-style stems before they reach the quiz editor.

The server asks for this output shape:

```json
{
  "status": "ok",
  "title": "Handover review",
  "questions": [
    {
      "prompt": "What does the incoming operator verify?",
      "options": [
        "Equipment status",
        "Personal address",
        "Next year's budget",
        "A new purchase order"
      ],
      "correctIndex": 0,
      "explanation": "The passage says the incoming operator confirms current status."
    }
  ]
}
```

Exactly five questions are required for `status: "ok"`; each needs four distinct options, a valid correct index, and a bounded explanation. Server-side validation rejects malformed, duplicate, incomplete, and explicitly fill-in-the-blank output; the user can retry or edit a quiz on the device. An insufficient-content response becomes a `422` with a local/manual fallback message.

## Provider and data-handling facts

- Provider: Google Gemini API; model default: `gemini-3.8-flash`, configured in `server/.env` as `GEMINI_MODEL`.
- API: current Interactions REST endpoint `https://generativelanguage.googleapis.com/v1beta/interactions` with `x-goog-api-key` server header and structured JSON response format.
- Cost: the official model page currently lists a free tier for this model. Free quotas/availability may change; check [pricing/model availability](https://aistudio.google.com/docs/models/gemini-3.8-flash) before enabling. The free tier is not privacy-free.
- Terms: Google's current [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms) require 18+, prohibit API clients directed to or likely accessed by under-18s, and describe API use as professional/business rather than consumer. For unpaid services, content may be used to improve Google products and may be processed by human reviewers. Do not submit personal, confidential, or sensitive information.
- Key: configured only on the API server (`server/.env`), never in Expo or `EXPO_PUBLIC_*`. See Google's [API-key security guidance](https://aistudio.google.com/docs/api-key).
- Retention in StudyPrep: selected passage is not written to MongoDB or server logs. Generated quiz enters local material storage only after user save; if signed in, it syncs to the user's MongoDB account.

## Failure handling and offline fallback

| Failure                                          | User-facing behavior / fallback                                                                                  |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| API URL/key not configured                       | Gemini isn't available; make a quiz yourself or use StudyPrep's simple on-device flashcard and quiz suggestions.  |
| User under 18 or no professional-use attestation | AI route/account blocked; local functions remain available.                                                      |
| No text/too short/too long                       | Validation rejects the request; select 80–8,000 characters.                                                      |
| No explicit selection/consent                    | Generate button stays disabled; backend also rejects missing flags.                                              |
| Image/PDF/extra request field                    | Strict schema rejects the request; attachments are never forwarded.                                              |
| Provider 429/quota                               | Friendly retry message; manual/local fallback.                                                                   |
| Network timeout/unavailable                      | Friendly retry message; note remains local. A timeout cannot guarantee the provider did not receive the request. |
| Malformed JSON, duplicate options, wrong count   | Server rejects the output; user can retry or make/edit a manual quiz.                                            |
| AI quiz suggestion is wrong                      | Gemini's questions can be edited and are not saved until review. The user checks them against the note.         |

## Evaluation status

Ten contract/edge cases run with deterministic fixtures in `server/test/live-cases.test.js`; they evaluate input gating and output validation, **not real-model factual accuracy**. Service tests also check that the prompt requests varied full questions and that obvious cloze stems are rejected. A separate opt-in script sends five synthetic passages to Gemini after `ALLOW_GEMINI_TEST_DATA=true` and a server key are set. No key was supplied for this project work, so live model outputs and accuracy have **not** yet been evaluated. See [`TESTING.md`](TESTING.md).

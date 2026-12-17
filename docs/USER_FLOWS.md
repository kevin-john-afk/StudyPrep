# StudyPrep user flows and design evidence

## Intended audience

StudyPrep is not limited to university students. It is designed for adult learners, including working professionals, adult students, and people preparing for work-related learning. The Gemini workflow is narrower: it is available only to accounts attesting to be at least 18 and to professional/business learning use, in line with the provider terms. Local/manual tools do not call Gemini.

## Current visual identity

The welcome and study-materials headers use the official app icon at the top left (`assets/icon.png`). The welcome illustration keeps a simple paper-and-lines motif; star, asterisk, and sparkle glyph decorations have been removed. This note describes the current implementation, not a separate Figma prototype.

## Workflow 1 — Import a file, check the text, and study

```text
Home → Your materials → choose a PDF, Word file, PowerPoint, or picture
→ StudyPrep reads text on this device → check and correct the words
→ choose summaries, reviewer notes, flashcards, or quiz questions
→ preview and edit suggestions → save and study
```

- The original file stays on this device and is not uploaded. If you connect a StudyPrep account, the notes, cards, or quizzes you save can also be stored in that account.
- For pictures, you can type the words yourself or try automatic text reading. The automatic reading may get words wrong, especially handwriting; check it against the picture.
- You can choose several kinds of study materials at once. Summaries and reviewers are notes; selected quiz questions are combined into one quiz.
- StudyPrep makes simple suggestions from the text on this device, not from Gemini. They may be wrong or miss important ideas, so check each one against your file before studying.
- Nothing is sent to Gemini from this import screen. Gemini is a separate option; it only receives text you choose and agree to send for an AI quiz.

## Workflow 2 — Create, save, and study materials

```text
Your materials → create notes, a summary, reviewer notes, a quiz, or flashcards
→ save on this device → optionally connect an account to keep an online copy
→ open a saved item → read, flip cards, or answer questions
→ rename or delete when needed
```

- Your work is saved on this device first. If you connect an account, saved notes, cards, and quizzes can also be stored online and kept up to date when you're back online.
- The app asks before copying existing materials to an account. The original photos and PDF files are not included.
- Quiz scores are only shown during that practice session; they are not saved as a history.

## Workflow 3 — Ask Gemini to suggest a quiz

```text
Open a saved note → choose the AI quiz option
→ highlight the words to use → check the text to be sent
→ read the privacy notice and agree for this request
→ Gemini suggests five questions → check and edit them
→ save only when you're happy with the result
```

Only the words you select and agree to send are used for the AI quiz; the whole note and original file are not sent. Gemini suggestions are not guaranteed to be correct. If Gemini or the internet is unavailable, you can make your own quiz or use StudyPrep's simple on-device suggestions. Nothing is saved until you choose Save.

## Workflow 4 — Invite friends and share finished built-in lessons

```text
Home account button → Profile & settings → Friends & shared progress
→ share your private invite code / enter another person's code
→ sender waits for acceptance → recipient accepts or declines
→ open an accepted friend's profile → view display name, picture, and finished built-in lessons

Built-in lesson summary → tap **Mark as finished** → saved on this device and, when signed in, sent to your account when online
→ accepted friends can see the lesson name and date after it is saved to your account
```

- Friend discovery is invite-code-only; there is no public directory or email search. A pending request reveals the sender's display name/date for review, but never their picture or progress; it grants no profile access. Mutual friendship requires acceptance.
- You choose when to mark a built-in lesson finished and can undo it later. Only these built-in lessons—not your own notes or quiz answers—can be shared.
- Accepted friends see display name, profile picture, and completed built-in lesson names/dates. Email, custom study materials/notes, quiz answers, study time, and streaks are not exposed or tracked.

## Screen map

```text
Welcome
└── Study materials
    ├── Your materials
    │   ├── Collection (empty/loading/ready/error)
    │   ├── Create notes / summaries / reviewers / quiz shortcuts / flashcards
    │   ├── Import preview → check and correct text → choose and edit study suggestions
    │   ├── Note detail → AI selection/consent → editable AI quiz
    │   ├── Quiz detail (multiple choice, identification, true or false) → feedback → result
    │   ├── Flashcard detail → flip / previous / next
    │   ├── Rename / delete-confirmation
    │   └── Cloud account: register/sign in/sync/sign out
    ├── Profile & settings
    │   ├── Account display name and picture
    │   └── Friends: invite code, requests, accepted-friend profile/completions
    ├── Progress: saved materials and completed built-in lectures
    ├── Vocabulary
    ├── Sample study units
    └── Elementary Mathematics
```

## Wireframe evidence (low fidelity)

The SVG files are editable vector wireframes/diagrams, not production screenshots:

- [`design/wireframe-materials.svg`](design/wireframe-materials.svg) — library and creation form.
- [`design/wireframe-ai-selection.svg`](design/wireframe-ai-selection.svg) — selection/consent/review path.
- [`design/architecture.svg`](design/architecture.svg) — client/API/database/provider boundaries.
- [`design/user-flow.svg`](design/user-flow.svg) — four end-to-end flows, including invite acceptance and shared built-in lesson progress.

## Functional screenshots

These are Playwright Chromium screenshots from a browser smoke test using **synthetic material and a mocked API/AI response**. They demonstrate UI states/layout and data-boundary behavior, not a live Gemini response or device-native runtime.

1. [`screenshots/material-library.png`](screenshots/material-library.png) — local collection and optional cloud account status.
2. [`screenshots/ai-selection-consent.png`](screenshots/ai-selection-consent.png) — a highlighted synthetic passage and exact text selected for the request.
3. [`screenshots/ai-quiz-editor.png`](screenshots/ai-quiz-editor.png) — returned mock quiz in the editable review form.

## Usability and accessibility choices

- One primary action per screen; clear back navigation; a compact portrait layout that also works on web.
- Field labels are programmatic accessibility labels. Buttons expose accessibility roles/states; selections and validation errors use visible text. Quiz feedback uses a live region.
- Import progress, loading, errors, empty collections, picture-reading warnings, AI consent, quiz review, and offline options are shown in the app.
- Motion is brief and respects reduced-motion preference. Generated questions remain editable and never silently replace notes.

## Design limitations

The prototype uses an existing StudyPrep visual system and screen implementation; wireframes are retrospective evidence of the shipped client, not a claim that a separate Figma prototype was authored. Real learner usability testing and native screen-reader/device review remain to be completed.

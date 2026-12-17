# Security policy

**Last reviewed:** 2026-11-26

**Project:** StudyPrep Expo/React Native client, Node/Express API, MongoDB, optional Gemini API

## Scope and trust boundaries

StudyPrep has three data boundaries:

1. **Device/browser storage:** notes, cards, quizzes, import text, and cached account sessions use AsyncStorage. This is local but not encrypted by the app.
2. **StudyPrep API/MongoDB:** after explicit account connection/sync consent, text-based materials are sent to the configured API and stored in MongoDB. Imported study-source images/PDFs are not uploaded. A signed-in user can select a profile picture and share a private invite code; a friend request requires acceptance. Only an accepted friend can open the full friend profile, including picture and allow-listed built-in lessons the user explicitly marked finished. A pending-request recipient sees only the sender's display name to review the request, not the picture or progress. Email, custom materials/notes, quiz answers, and study time are not exposed. The API uses account-scoped Mongo queries.
3. **Google Gemini free tier:** after a user selects and confirms one passage and provides explicit per-request consent, the server sends only that plain-text passage to Gemini. The server does not log or persist the selected passage. The user must save the generated quiz for it to be stored in materials.

This is an academic prototype and source/dependency review, not a penetration test or production security certification. GitHub settings, cloud deployments, host firewall, user devices, and any real API key were not inspected.

## Security controls implemented

- No real credentials are committed. Root `.env` and `server/.env` are ignored; only safe `.env.example` files are tracked. `EXPO_PUBLIC_*` values are public client configuration and must never contain secrets.
- The API refuses to start with a JWT secret shorter than 32 characters. The Gemini key is read only in the Node server environment and never placed in the Expo client.
- Passwords are hashed with bcrypt. JWTs expire; protected routes require a bearer token. Materials are filtered by authenticated `ownerId`; get/update/delete cannot access another account's record. Friend profiles require a stored, accepted friendship; invite codes never grant access by themselves.
- Zod schemas validate/limit account, material, quiz, friend-invite, and AI inputs. Friend codes are exact-length and normalized; lecture completion accepts only a fixed built-in lesson allowlist. The AI request schema is strict and accepts only selected text plus two consent assertions; extra fields (including image/PDF/file fields) are rejected. Body size, note/quiz lengths, question counts, option counts, and unique options are bounded/validated.
- Helmet, an explicit CORS origin allowlist, strict JSON parsing plus a size-limited raw image parser for profile avatars, image signature checks, and in-memory auth/profile/friend-invitation/AI rate limits are enabled. Friend-request creation is capped at twelve per IP per hour. Unhandled error logs intentionally omit request bodies, note text, passwords, tokens, and provider responses.
- AI quiz suggestions are checked before the app shows them. If Gemini is unavailable, users can make a quiz themselves or use simple study suggestions prepared from their text on the device. All suggestions should be checked before studying.
- MongoDB is not authenticated in the classroom Compose configuration, but its published host port is loopback-bound by default and the API uses the private Compose network. Do not expose it or the prototype API publicly.
- `.gitignore` excludes local environment files, signing keys, generated OCR/PDF assets, build output, and local evaluation output.

## Gemini-specific constraints and disclosures

Google's current Gemini API Additional Terms require API users to be 18+ and state that API clients must not be directed to or likely accessed by under-18s. The terms describe API use as professional/business use, not consumer use. Free-tier input/output may be used to improve Google products and may be read/annotated by human reviewers; Google says not to submit sensitive, confidential, or personal information. See [Gemini API terms](https://ai.google.dev/gemini-api/terms), [model pricing](https://aistudio.google.com/docs/models/gemini-3.8-flash), and [API key security](https://aistudio.google.com/docs/api-key).

The UI and API require an account attestation and per-request free-tier consent; the account stores only a boolean attestation, not date of birth. This is **self-attested, not age-verified**, and does not guarantee provider-policy compliance for public deployment. Keep the Gemini-backed feature restricted to eligible adult professional/business use; do not offer it as a consumer or under-18 feature. If the product audience or provider terms change, disable Gemini until the policy is re-reviewed. Do not use real personal, confidential, sensitive, or private course/work records in free-tier prompts.

The API sends no file object, image, PDF, account email, or material ID to Gemini. The request accepts only `selectedText`, `onlySelectedText: true`, and `consentToGeminiFreeTier: true`; the server strict schema rejects extra properties. The source passage is not saved to MongoDB by the API, but Google may process it under the unpaid-service terms. Timeouts do not prove that a request was never received by Google.

## Prototype limitations / production gates

- AsyncStorage is not encrypted; JWT tokens are stored there. Use platform secure storage and encrypted/backed-up data before production.
- Age/business eligibility is an attestation only. No email verification, password reset, MFA, account deletion, abuse review, or robust age assurance is implemented. Friend controls currently allow request accept/decline/cancel and unfriend; blocking/reporting and per-account social abuse controls are not implemented.
- Rate limits are process-local and reset on restart. A multi-instance deployment needs durable per-account limits, abuse monitoring, and quota/cost controls.
- Compose MongoDB has no authentication/TLS/backup setup and is intended for trusted local use only. The hosted API is connected to MongoDB Atlas and its health endpoint is healthy, but the exact Atlas access-list entries have not been confirmed. Keep network access limited to the service's required outbound ranges; do not rely on an unrestricted rule. This is not a production-hardened service. Production requires hardened networking, secrets management, encryption/backups, monitoring, retention/deletion controls, and a privacy review.
- The Render API at `https://dcit26-reactnative-project.onrender.com` returned a healthy `/api/health` response after connecting to Atlas. This verifies service startup/database connectivity only; sign-up, cloud sync, and AI user flows have not been fully smoke-tested.
- No real Gemini key was supplied in this environment. Mocked AI contract tests pass, but real model accuracy and provider error behavior remain unverified until the documented opt-in evaluation is run.
- Docker Compose was unavailable in the sandbox; a temporary MongoDB integration test passed, but run Compose on the assessment machine.
- The native build/device runtime is not verified. The latest web export passes.

## Dependency audit

- `npm audit --prefix server` returned **0 vulnerabilities** after updating Zod in the checked server lockfile.
- The latest root `npm audit` (2026-11-26) reports **19 vulnerabilities: 17 moderate, 1 high, and 1 critical** across the Expo SDK 53 client/tooling dependency tree. The server audit reports zero advisories. The `image-size@2.0.3` override and `patches/metro+0.82.5.patch` keep Metro's asset parser compatible with the fixed dependency, but do **not** remove the remaining advisories. A supported Expo SDK migration is a major upgrade and needs separate platform/build verification. Re-run `npm audit` before release and address the critical and high advisories first.
- The production API dependency audit reports zero advisories. A successful export does not clear the remaining client tooling advisories or replace a device/platform review.

## Required environment values

- `server/.env`: `JWT_SECRET` (required, >=32 random characters), `MONGODB_URI` (Compose default), `GEMINI_API_KEY` (optional/server-only), `GEMINI_MODEL`, `CLIENT_ORIGINS`, and demo-only seed values.
- Root `.env`: `EXPO_PUBLIC_API_URL` (not secret), and optional host port bind addresses.

## Reporting a vulnerability

Do not publish exploit details, credentials, or personal data in a public issue. Use a private GitHub security advisory/reporting channel if enabled; otherwise contact the maintainers privately and ask for a secure disclosure channel. Revoke/rotate any exposed secret immediately and review affected Git history and deployment settings.

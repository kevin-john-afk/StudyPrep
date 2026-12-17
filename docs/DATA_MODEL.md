# StudyPrep data model

MongoDB is local in the default project setup (`studyprep-mongo-data` Docker volume). Mongoose schemas and indexes live in `server/src/models.js`.

## Collections

### `studyprepusers`

| Field                       | Type                        | Purpose                                                                                 |
| --------------------------- | --------------------------- | --------------------------------------------------------------------------------------- |
| `_id`                       | ObjectId                    | Internal owner identifier.                                                              |
| `email`                     | String, lowercase, unique   | Account sign-in.                                                                        |
| `passwordHash`              | String, excluded by default | bcrypt password hash; the plaintext password is never stored.                           |
| `adultProfessionalAttested` | Boolean                     | Self-attestation for 18+ professional/business Gemini eligibility. No DOB is collected. |
| `displayName`               | Optional String, max 32     | Account profile name; omitted from the UI as `Learner` until the user sets one.          |
| `friendCode`                | String, excluded by default | Unique private 10-character invite code; returned only to its owner.                     |
| `avatarData`                | Buffer, excluded by default | Optional optimized JPEG/PNG/WebP avatar, max 512 KB; owner or accepted friend only.       |
| `avatarContentType`         | String, excluded by default | Validated image MIME type for the avatar.                                               |
| `avatarUpdatedAt`           | Date                        | Last profile-picture upload time.                                                       |
| `completedLectures`         | Array `{lessonId,completedAt}` | Explicitly marked completion of allow-listed built-in lectures; no custom content or scores. |
| `createdAt`, `updatedAt`    | Date                        | Mongoose timestamps.                                                                    |

Indexes: unique `{ email: 1 }` and unique sparse `{ friendCode: 1 }`. Friend codes are high-entropy invitation identifiers, not passwords; sending one creates a pending request only.

### `studyprepfriendships`

| Field | Type | Purpose |
| --- | --- | --- |
| `lowUserId`, `highUserId` | ObjectId references | Canonically ordered account pair so only one request/relationship can exist per pair. |
| `requesterId` | ObjectId reference | Identifies which user sent the pending request. |
| `status` | `pending` or `accepted` | Friend-profile access is allowed only when accepted. |
| `respondedAt`, timestamps | Date | Records acceptance time and relationship changes. |

Indexes: unique `{ lowUserId: 1, highUserId: 1 }` plus per-side status/update indexes for friend and request lists.

The account system is intentionally minimal for the classroom prototype; it does not verify email, independently verify age, or offer account deletion. Friend discovery is invite-code-only; user email is never returned to another account.

### `studyprepmaterials`

| Field                    | Type                                                                  | Purpose                                        |
| ------------------------ | --------------------------------------------------------------------- | ---------------------------------------------- |
| `_id`                    | ObjectId                                                              | MongoDB internal ID.                           |
| `ownerId`                | ObjectId reference                                                    | Account ownership; queries include this field. |
| `materialId`             | String                                                                | Stable client-generated identifier.            |
| `kind`                   | Enum                                                                  | `notes`, `flashcards`, or `quiz`.              |
| `noteType`               | Optional enum                                                         | For notes: `notes`, `summary`, or `reviewer`.  |
| `title`                  | String                                                                | User-visible title, max 120 characters.        |
| `notes`                  | String                                                                | Notes-only content, max 100,000 characters.    |
| `cards`                  | Array of `{front, back}`                                              | Flashcard deck.                                |
| `questions`              | Array of `{type, prompt, options, correctIndex, answer, explanation}` | Quiz items: multiple-choice, identification, or true/false; T/F uses `["True", "False"]`. |
| `createdAt`, `updatedAt` | Date                                                                  | Mongoose timestamps.                           |

Indexes: unique `{ ownerId, materialId }` and `{ ownerId, updatedAt: -1 }`. A compound unique key lets separate users have independent local IDs while preventing duplicates within an account.

## Client/local data

- `@prepcrux/materials-v1`: active local collection, using the existing StudyPrep resource shapes.
- `@studyprep/session-v1`: bearer token and account summary (AsyncStorage, not encrypted).
- `@studyprep/profile-name-v1`: locally cached display name; signed-in changes sync to the account profile.
- `@studyprep/profile-avatar-cache-v1:<userId>`: cached account avatar data URL, separated by user ID.
- `@studyprep/completed-lectures-v1:<userId-or-device>`: local cache of explicit built-in lesson completions, isolated by account or guest device state.
- `@studyprep/completed-lectures-pending-v1:<userId>`: account-scoped completion add/remove operations queued when the API is offline and replayed after it returns.
- `@studyprep/cloud-owner-v1`: account currently associated with the device collection.
- `@studyprep/materials-for-user-v1:<userId>`: per-account local cache to prevent cross-account material uploads when switching accounts.
- `@studyprep/cloud-ops-v1:<userId>`: queued offline `put`/`delete` operations, scoped by account.

The app asks before connecting/syncing. On first connection it uploads device-only material records after consent; remote copies are pulled afterward. On an account switch, the previous local collection is cached under the previous account and the new account loads its own cache. When signed in, create/update/delete operations use the API immediately or queue locally if offline.

## Data flow and retention

1. Imported study-file bytes and previews exist only in the local picker/cache/browser session. They are never posted to the API. A separately selected profile picture is resized/optimized and sent to the authenticated profile endpoint; its bytes are returned only to the owner or an accepted friend. Friend lookup uses private invite codes, not email search or a public directory.
2. Edited material text can be stored in device AsyncStorage. If the user opts into cloud sync, text-based materials are copied to their configured MongoDB.
3. Built-in lesson completion is stored as an allow-listed lesson ID and timestamp. Only an accepted friend can read those titles and dates; quiz answers, custom materials, and email are not included.
4. For AI, the client extracts the confirmed selection from a saved note and sends only that passage plus consent booleans to `POST /api/ai/quiz`.
5. The API validates the request and calls Gemini. It does not store or log the passage. The user's saved output contains the quiz, not the source passage.
6. Google may process free-tier prompt/response content under its current terms; do not use personal, sensitive, or confidential content.

The app has no automated cloud deletion/backup policy. Deleting a material removes its Mongo record and local copy when the API is online; queued deletes replay when it reconnects. Local and Mongo data are not encrypted by app-level encryption. The Docker volume persists until explicitly removed (`docker compose down -v` destroys it).

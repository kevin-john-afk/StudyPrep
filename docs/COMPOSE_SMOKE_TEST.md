# Docker Compose smoke test

This manual smoke test validates the actual Compose MongoDB and API deployment, including a container restart. Use only a local development database. The script creates two disposable synthetic accounts and a note, then removes the note. It does not call Gemini or send any real study material.

## Prerequisites

1. Docker Engine/Desktop with the Compose plugin is running.
2. Copy the root `.env.example` to `.env` and `server/.env.example` to `server/.env`.
3. Replace `JWT_SECRET` in `server/.env` with at least 32 random characters.
4. From the repository root, start the services:

```sh
docker compose up --build -d
docker compose ps
curl --fail http://localhost:4000/api/health
```

The expected health JSON is `{"status":"ok","service":"studyprep-api"}`. Both services should be healthy. The API starts only after it connects to the MongoDB service.

## CRUD, owner isolation, and persistence check

Run the optional script from the repository root:

```sh
bash scripts/compose-smoke-test.sh
```

It will:

1. Register two uniquely named synthetic adult-professional accounts.
2. Create and list a notes material through the first account.
3. Rename the material and read it back.
4. Confirm the second account receives `404` for the first account's material.
5. Restart both Compose containers and confirm MongoDB retained the note.
6. Delete the test note.

The synthetic test accounts remain in the local MongoDB database. To remove the test database after testing, stop Compose and use `docker compose down -v`; this destroys **all** local database contents, including demo data. If you want to keep other data, remove only the two named test users and their records in MongoDB after confirming their email addresses.

## Evidence to record

Do not claim this test passed until it has actually run on the assessment machine. Record:

- Date / machine: [fill in]
- `docker compose ps` healthy: [fill in]
- Health endpoint response: [fill in]
- CRUD / owner isolation / restart result: [fill in]
- Docker, Compose, Node, Mongo versions: [fill in]
- Evidence/log location: [fill in]

The implementation sandbox did not include Docker Compose; the Mongoose integration test was run against a temporary MongoDB server instead. This local Compose smoke test remains a release/submission check.

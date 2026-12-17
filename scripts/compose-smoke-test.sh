#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${STUDYPREP_API_URL:-http://localhost:4000}"
STAMP="$(date +%s)-$RANDOM"
PASSWORD="${STUDYPREP_SMOKE_PASSWORD:-SyntheticSmoke!2026}"
EMAIL_ONE="smoke-one-${STAMP}@example.test"
EMAIL_TWO="smoke-two-${STAMP}@example.test"
MATERIAL_ID="smoke-${STAMP}"

if [[ "${#PASSWORD}" -lt 12 ]]; then
  echo "STUDYPREP_SMOKE_PASSWORD must be at least 12 characters." >&2
  exit 2
fi

json_value() {
  node -e 'let s="";process.stdin.setEncoding("utf8");process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{try{const x=JSON.parse(s);const keys=process.argv.slice(1);let v=x;for(const k of keys)v=v?.[k];if(typeof v!=="string")process.exit(3);process.stdout.write(v)}catch{process.exit(4)}})' "$@"
}

wait_for_health() {
  for attempt in $(seq 1 40); do
    if curl --fail --silent --show-error "$BASE_URL/api/health" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  echo "API did not become healthy at $BASE_URL/api/health" >&2
  return 1
}

register() {
  local email="$1"
  local response
  response="$(curl --fail --silent --show-error \
    -H 'Content-Type: application/json' \
    -d "{\"email\":\"$email\",\"password\":\"$PASSWORD\",\"adultProfessionalAttested\":true}" \
    "$BASE_URL/api/auth/register")"
  json_value token <<<"$response"
}

assert_status() {
  local expected="$1"
  shift
  local actual
  actual="$(curl --silent --show-error -o /tmp/studyprep-smoke-response.json -w '%{http_code}' "$@")"
  if [[ "$actual" != "$expected" ]]; then
    echo "Expected HTTP $expected, got $actual: $(cat /tmp/studyprep-smoke-response.json)" >&2
    return 1
  fi
}

wait_for_health
TOKEN_ONE="$(register "$EMAIL_ONE")"
TOKEN_TWO="$(register "$EMAIL_TWO")"
AUTH_ONE="Authorization: Bearer $TOKEN_ONE"
AUTH_TWO="Authorization: Bearer $TOKEN_TWO"

curl --fail --silent --show-error \
  -X PUT "$BASE_URL/api/materials/$MATERIAL_ID" \
  -H "$AUTH_ONE" -H 'Content-Type: application/json' \
  -d "{\"id\":\"$MATERIAL_ID\",\"kind\":\"notes\",\"title\":\"Compose smoke note\",\"notes\":\"Synthetic persistence test only.\"}" >/dev/null

LIST="$(curl --fail --silent --show-error -H "$AUTH_ONE" "$BASE_URL/api/materials")"
if ! grep -q "$MATERIAL_ID" <<<"$LIST"; then
  echo "Created material was not returned by list." >&2
  exit 1
fi

curl --fail --silent --show-error \
  -X PATCH "$BASE_URL/api/materials/$MATERIAL_ID" \
  -H "$AUTH_ONE" -H 'Content-Type: application/json' \
  -d '{"title":"Compose smoke renamed"}' >/dev/null

assert_status 404 -H "$AUTH_TWO" "$BASE_URL/api/materials/$MATERIAL_ID"

echo "Restarting MongoDB and API to check durable persistence..."
docker compose restart mongo api >/dev/null
wait_for_health

RELOADED="$(curl --fail --silent --show-error -H "$AUTH_ONE" "$BASE_URL/api/materials/$MATERIAL_ID")"
if ! grep -q 'Compose smoke renamed' <<<"$RELOADED"; then
  echo "Material was not preserved with the updated title after container restart." >&2
  exit 1
fi

assert_status 204 -X DELETE -H "$AUTH_ONE" "$BASE_URL/api/materials/$MATERIAL_ID"

echo "PASS: account registration, create/list/update, cross-account 404, Mongo persistence across container restart, and delete."
echo "Synthetic accounts retained for local cleanup: $EMAIL_ONE ; $EMAIL_TWO"
echo "No AI calls were made. Remove only these test accounts if preserving other Compose data."

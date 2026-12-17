const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const path = require("node:path");

const read = (...parts) => readFileSync(path.join(__dirname, "..", ...parts), "utf8");

const friendsScreen = read("src", "screens", "FriendsScreen.js");
const serverApp = read("server", "src", "app.js");
const dashboard = read("src", "screens", "StudyDashboard.js");
const studyPrepApi = read("src", "lib", "studyPrepApi.js");

test("the friend list renders each accepted friend's picture", () => {
  assert.match(
    friendsScreen,
    /<FriendAvatar\s+picture=\{friend\.avatarDataUrl\}\s+name=\{friend\.displayName\}/,
  );
});

test("accepted-friend summaries carry the avatar and pending requests do not", () => {
  assert.match(
    serverApp,
    /if \(includeCompletionCount\) \{\s*\/\/ Accepted friends can see the picture; pending requests stay limited to a\s*\/\/ display name\.\s*Object\.assign\(summary, toAvatarJson\(user\)\);/,
  );
  assert.match(
    serverApp,
    /const fields = includeCompletionCount\s*\?\s*"displayName completedLectures avatarUpdatedAt \+avatarData \+avatarContentType"\s*:\s*"displayName";/,
  );
});

test("the friend profile payload still exposes the same avatar helper", () => {
  assert.match(serverApp, /function toAvatarJson\(user\)/);
  assert.match(serverApp, /\.\.\.toAvatarJson\(user\),/);
});

test("the cached discovery never ends a load, it only paints early", () => {
  assert.match(dashboard, /never to end the load/);
  assert.doesNotMatch(dashboard, /checkedRecently|cachedIsToday/);
  assert.match(dashboard, /checkedAt: Date\.now\(\)/);
});

test("the feed request retries once with a cache-busting query and a timeout", () => {
  assert.match(dashboard, /const APOD_REQUEST_TIMEOUT_MS = 12000;/);
  assert.match(dashboard, /new AbortController\(\)/);
  assert.match(dashboard, /if \(attempt === 0\) return requestApodFeed\(1\);/);
  assert.match(dashboard, /cache: 'no-store'/);
});

test("the featured discovery refreshes on a new day, on reconnect, and on foreground", () => {
  assert.match(dashboard, /window\.addEventListener\('online', requestDiscoveryRefresh\)/);
  assert.match(dashboard, /document\.addEventListener\('visibilitychange', handleVisibilityChange\)/);
  assert.match(dashboard, /\}, \[recentUnit\?\.id, wordDate, discoveryRefreshTick\]\);/);
});

test("the discovery meta shows NASA's own date and no cache wording", () => {
  assert.match(dashboard, /const discoveryIsToday = featuredDiscovery\?\.date === localDateKey;/);
  assert.match(dashboard, /`NASA APOD · \$\{featuredDiscovery\.date\}`/);
  assert.doesNotMatch(dashboard, /SAVED COPY|LATEST AVAILABLE/);
  assert.match(dashboard, /const discoveryCheckedLabel = discoveryCheckedAt/);
});

test("friend profile fetching stays available to the client", () => {
  assert.match(studyPrepApi, /export async function getFriendProfile/);
});

test("a discovery dated before today offers a manual re-check", () => {
  assert.match(dashboard, /Check again for today's featured discovery/);
  assert.match(dashboard, /setDiscoveryRefreshTick\(\(tick\) => tick \+ 1\)/);
  assert.match(dashboard, /NASA adds a new picture in the afternoon, Philippine/);
  assert.match(dashboard, /\$\{discoveryCheckedLabel\}/);
});

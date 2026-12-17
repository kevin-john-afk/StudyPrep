const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const path = require("node:path");

const read = (...parts) => readFileSync(path.join(__dirname, "..", ...parts), "utf8");

const settings = read("src", "screens", "SettingsScreen.js");
const dashboard = read("src", "screens", "StudyDashboard.js");
const app = read("App.js");

test("the settings column stops at 720px on desktop", () => {
  assert.match(settings, /maxWidth: layout\.desktop \? 720 : layout\.contentMaxWidth/);
});

test("developer rows become a two-column grid on desktop", () => {
  assert.match(settings, /developerListDesktop: \{ flexDirection: 'row', flexWrap: 'wrap'/);
  assert.match(settings, /developerRowDesktop: \{ width: '48%'/);
  assert.match(settings, /layout\.desktop && styles\.developerRowDesktop/);
});

test("the tab bar is capped and centred on desktop instead of stretching", () => {
  assert.match(dashboard, /export function BottomNavigation\(\{ active, onNavigate, desktop = false \}\)/);
  assert.match(dashboard, /bottomNavDesktop: \{[\s\S]*?maxWidth: 560/);
  assert.match(dashboard, /bottomNavDesktop: \{[\s\S]*?marginHorizontal: 'auto'/);
  assert.match(app, /desktop=\{layout\.desktop\}/);
});

test("desktop styles change size and spacing only, never colour", () => {
  const colourKey = /(^|[^a-zA-Z])(color|backgroundColor|borderColor|shadowColor|tintColor):/;
  const desktopStyles = [...settings.matchAll(/^\s{2}(\w+Desktop):\s*\{([^\n]*)\},?$/gm)];
  assert.ok(desktopStyles.length >= 10, `expected desktop style entries, found ${desktopStyles.length}`);
  for (const [, name, body] of desktopStyles) {
    assert.ok(!colourKey.test(body), `${name} sets a colour: ${body.trim()}`);
  }
  const dashboardDesktop = [...dashboard.matchAll(/^\s{2}(bottomNavDesktop):\s*\{([\s\S]*?)\n  \},/gm)];
  for (const [, name, body] of dashboardDesktop) {
    assert.ok(!colourKey.test(body), `${name} sets a colour: ${body.trim()}`);
    assert.ok(!/#[0-9a-fA-F]{3,8}/.test(body), `${name} contains a hex colour`);
  }
});

test("phone widths are untouched by the desktop rules", () => {
  // Every desktop override has to be gated, so a phone layout never sees it.
  const ungated = [...settings.matchAll(/styles\.(\w+Desktop)\b(?!\s*\])/g)]
    .map((match) => match[1])
    .filter((name) => !new RegExp(`layout\\.desktop && styles\\.${name}`).test(settings));
  assert.deepEqual(ungated, [], `desktop styles used without the desktop gate: ${ungated.join(", ")}`);
});

test("a short but wide window keeps the full dashboard instead of compact mode", () => {
  assert.match(
    dashboard,
    /layout\.width < 720 \|\| \(layout\.height < 780 && !layout\.desktop\)/,
  );
  assert.match(dashboard, /const shortDashboard = compactDashboard && layout\.height < 720/);
});

test("the discovery image gets real height on desktop", () => {
  assert.match(dashboard, /dailyArtDesktop: \{ height: 156 \}/);
  assert.match(dashboard, /layout\.desktop && styles\.dailyArtDesktop/);
});

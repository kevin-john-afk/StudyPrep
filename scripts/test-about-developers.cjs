const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const path = require("node:path");

const read = (...parts) => readFileSync(path.join(__dirname, "..", ...parts), "utf8");

const settings = read("src", "screens", "SettingsScreen.js");
const developers = read("src", "config", "developers.js");

const entries = [...developers.matchAll(/\{\s*name:\s*'([^']+)',\s*roles:\s*\[([^\]]*)\]([\s\S]*?)\},?\n/g)].map(
  (match) => ({
    name: match[1],
    roles: [...match[2].matchAll(/'([^']+)'/g)].map((role) => role[1]),
    photo: /photo:\s*require\('[^']+'\)/.exec(match[3])?.[0] ?? '',
  }),
);

const rolesOf = (name) => entries.find((entry) => entry.name === name)?.roles ?? [];

test("every team member is listed once", () => {
  assert.ok(entries.length >= 5, `expected the team, found ${entries.length}`);
  const names = entries.map((entry) => entry.name);
  assert.equal(new Set(names).size, names.length, "duplicate names in DEVELOPERS");
  assert.ok(names.every((name) => name.trim().length > 1));
});

test("the settings screen renders the credits from one source of truth", () => {
  assert.match(settings, /from '[^']*developers'/);
  assert.match(settings, /\{DEVELOPERS\.map\(\(developer, index\) => \(/);
  assert.match(settings, /About the developers/);
  assert.match(settings, /developerInitials\(developer\.name\)/);
  assert.match(settings, /key=\{developer\.name\}/);
});

test("Aleksis Ong leads the project, the build and the pitch", () => {
  const roles = rolesOf("Aleksis Ong");
  for (const expected of ["Project Leader", "Lead Developer", "Pitch Lead"]) {
    assert.ok(roles.includes(expected), `missing ${expected}; roles: ${roles.join(", ")}`);
  }
  assert.ok(!roles.includes("Group leader"), `stale role; roles: ${roles.join(", ")}`);
});

test("Ciara and Eloisa are credited for documentation", () => {
  for (const name of ["Ciara Fhe Mendoza", "Eloisa Coralde"]) {
    assert.ok(rolesOf(name).includes("Documentation"), `${name} roles: ${rolesOf(name).join(", ")}`);
  }
});

test("Francisco, Katrina and Kevin are credited as UX/UI designers", () => {
  for (const name of ["Francisco Rashaun", "Katrina Elise Encabo", "Kevin John"]) {
    assert.ok(rolesOf(name).includes("UX/UI Designer"), `${name} roles: ${rolesOf(name).join(", ")}`);
  }
  for (const name of ["Aleksis Ong", "Ciara Fhe Mendoza", "Eloisa Coralde", "Florenzoe Estacion"]) {
    assert.ok(!rolesOf(name).includes("UX/UI Designer"), `${name} should not be a designer`);
  }
});

test("Florenzoe Estacion is credited as a developer", () => {
  assert.ok(
    rolesOf("Florenzoe Estacion").includes("Developer"),
    `roles: ${rolesOf("Florenzoe Estacion").join(", ")}`,
  );
});

test("the team is labelled app testers, except the leader", () => {
  const others = entries.filter((entry) => entry.name !== "Aleksis Ong");
  const missing = others.filter((entry) => !entry.roles.includes("App tester")).map((e) => e.name);
  assert.deepEqual(missing, [], `missing the app tester label: ${missing.join(", ")}`);
  assert.ok(
    !rolesOf("Aleksis Ong").includes("App tester"),
    `Aleksis should carry only his leadership roles: ${rolesOf("Aleksis Ong").join(", ")}`,
  );
});

test("roles are joined for display and an empty list renders nothing", () => {
  assert.match(settings, /\{developer\.roles\.join\(' · '\)\}/);
  assert.match(settings, /\{developer\.roles\.length \? \(/);
});

test("the GitHub button is gone from the section", () => {
  assert.doesNotMatch(settings, /View the project on GitHub/);
  assert.doesNotMatch(settings, /repoButton|PROJECT\.repoUrl/);
  assert.doesNotMatch(developers, /repoUrl/);
});

test("the credits icon exists in the icon set", () => {
  const icons = read("src", "components", "AppIcon.js");
  const used = [...settings.matchAll(/<AppIcon name="([^"]+)"/g)].map((match) => match[1]);
  const registered = new Set(
    [...icons.matchAll(/^\s*(?:'([^']+)'|([A-Za-z][\w-]*)):\s*[A-Z]/gm)].map(
      (match) => match[1] || match[2],
    ),
  );
  const missing = used.filter((name) => !registered.has(name));
  assert.deepEqual(missing, [], `icon names not registered in AppIcon: ${missing.join(", ")}`);
});

test("a member with a photo shows it instead of initials", () => {
  const withPhoto = entries.filter((entry) => entry.photo);
  assert.ok(withPhoto.length >= 1, "expected at least one member photo");
  assert.match(withPhoto[0].photo, /require\('\.\.\/\.\.\/assets\/developers\/[a-z-]+\.jpg'\)/);
  assert.match(settings, /\{developer\.photo \? \(/);
  assert.match(settings, /styles\.developerPhoto/);
  assert.match(settings, /accessibilityIgnoresInvertColors/);
});

test("every referenced developer photo exists on disk", () => {
  const { existsSync } = require("node:fs");
  for (const entry of entries) {
    const relative = /require\('([^']+)'\)/.exec(entry.photo)?.[1];
    if (!relative) continue;
    const onDisk = path.join(__dirname, "..", "src", "config", relative);
    assert.ok(existsSync(onDisk), `${entry.name} photo missing: ${relative}`);
  }
});

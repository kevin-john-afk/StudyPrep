const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const path = require("node:path");

const read = (...parts) => readFileSync(path.join(__dirname, "..", ...parts), "utf8");

const appSource = read("App.js");
const entranceSource = read("src", "screens", "Entrance.js");
const myMaterialsSource = read("src", "screens", "MyMaterials.js");
const boundarySource = read("src", "components", "AppErrorBoundary.js");
const bootGuardSource = read("public", "pwa-boot-guard.js");
const postprocessSource = read("scripts", "postprocess-pwa.cjs");
const serviceWorkerSource = read("public", "service-worker.js");
const offlinePageSource = read("public", "offline.html");

test("the app root is wrapped in the error boundary", () => {
  assert.match(appSource, /import AppErrorBoundary from '\.\/src\/(?:[a-z]+\/)?AppErrorBoundary';/);
  assert.match(appSource, /export default function App\(\) \{\s*return \(\s*<AppErrorBoundary>/);
});

test("the error boundary shows a recovery screen with the error message", () => {
  assert.match(boundarySource, /static getDerivedStateFromError/);
  assert.match(boundarySource, /componentDidCatch/);
  assert.match(boundarySource, /This screen could not load/);
  assert.match(boundarySource, /Go back and try again/);
  assert.match(boundarySource, /Reload StudyPrep/);
});

test("the error boundary avoids the themed wrappers so it cannot fail the same way", () => {
  assert.doesNotMatch(boundarySource, /from "\.\/ThemeRuntime"/);
  assert.match(boundarySource, /from "react-native"/);
});

test("web entrants are never left at opacity 0 while waiting for an animation", () => {
  assert.match(entranceSource, /Platform\.OS !== 'web'/);
  assert.match(entranceSource, /new Animated\.Value\(animationsEnabled \? 0 : 1\)/);
  assert.match(entranceSource, /progress\.setValue\(1\)/);
});

test("the cloud account screen tolerates an unexpected stored session shape", () => {
  // The "Account connected" branch must require an email before reading it.
  assert.match(myMaterialsSource, /\{session\?\.user\?\.email \? \(/);
  assert.match(
    myMaterialsSource,
    /session\?\.user\?\.email \? \(\s*<>\s*<Text style=\{styles\.heading\}>Account connected<\/Text>/,
  );
});

test("the boot guard renders recovery UI when the app root stays empty", () => {
  assert.match(bootGuardSource, /studyprep-boot-guard/);
  assert.match(bootGuardSource, /StudyPrep did not finish loading/);
  assert.match(bootGuardSource, /Reload StudyPrep/);
  assert.match(bootGuardSource, /Reset cached app and reload/);
  assert.match(bootGuardSource, /APP_START_TIMEOUT_MS/);
  assert.match(bootGuardSource, /MutationObserver/);
  assert.match(bootGuardSource, /unregister\(\)/);
});

test("the PWA export ships the boot guard before the app bundle", () => {
  assert.match(postprocessSource, /precacheFiles\.add\("pwa-boot-guard\.js"\)/);
  assert.match(postprocessSource, /<script src="\$\{publicUrl\("pwa-boot-guard\.js"\)\}"><\/script>/);
});

test("an offline navigation falls back to a readable page, never an empty one", () => {
  assert.match(serviceWorkerSource, /OFFLINE_URL/);
  assert.match(serviceWorkerSource, /cache\.match\(OFFLINE_URL\)/);
  assert.match(serviceWorkerSource, /status: 503/);
  assert.doesNotMatch(serviceWorkerSource, /Response\.error\(\)/);
  assert.match(offlinePageSource, /You’re offline/);
  assert.match(offlinePageSource, /id="retry"/);
  assert.match(postprocessSource, /"offline\.html"/);
});

test("the recovery screen mentions offline when the device is offline", () => {
  assert.match(bootGuardSource, /navigator\.onLine === false/);
  assert.match(bootGuardSource, /Turn Wi-Fi or mobile data back on/);
});

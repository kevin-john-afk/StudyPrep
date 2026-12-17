const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const outputDirectory = path.join(projectRoot, "dist");
const config = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "app.json"), "utf8"),
);
const rawBaseUrl =
  process.env.VERCEL === "1"
    ? "/"
    : config.expo?.experiments?.baseUrl || "";
const baseDirectory = rawBaseUrl.replace(/^\/+|\/+$/g, "");
const basePath = baseDirectory ? `/${baseDirectory}/` : "/";
const indexPath = path.join(outputDirectory, "index.html");
const templatePath = path.join(projectRoot, "public", "service-worker.js");

if (!fs.existsSync(indexPath)) {
  throw new Error("PWA post-processing requires dist/index.html. Run the web export first.");
}

function listFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    return entry.isDirectory() ? listFiles(entryPath) : [entryPath];
  });
}

function toPosixRelative(filePath) {
  return path.relative(outputDirectory, filePath).split(path.sep).join("/");
}

const requiredFiles = [
  "index.html",
  "manifest.json",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-512-maskable.png",
  "offline.html",
];
for (const relativePath of requiredFiles) {
  if (!fs.existsSync(path.join(outputDirectory, relativePath))) {
    throw new Error(`Missing required PWA export file: ${relativePath}`);
  }
}

const precacheFiles = new Set(requiredFiles);
const faviconPath = path.join(outputDirectory, "favicon.ico");
if (fs.existsSync(faviconPath)) precacheFiles.add("favicon.ico");
// The boot guard must survive offline starts and stale-shell updates.
const bootGuardPath = path.join(outputDirectory, "pwa-boot-guard.js");
if (!fs.existsSync(bootGuardPath)) {
  throw new Error("Missing required PWA export file: pwa-boot-guard.js");
}
precacheFiles.add("pwa-boot-guard.js");

for (const filePath of listFiles(path.join(outputDirectory, "_expo", "static", "js", "web"))) {
  if (filePath.endsWith(".js")) precacheFiles.add(toPosixRelative(filePath));
}
for (const filePath of listFiles(path.join(outputDirectory, "assets"))) {
  precacheFiles.add(toPosixRelative(filePath));
}

const sortedFiles = [...precacheFiles].sort();
for (const relativePath of sortedFiles) {
  if (!fs.existsSync(path.join(outputDirectory, relativePath))) {
    throw new Error(`PWA precache file does not exist: ${relativePath}`);
  }
}

const headStart = "<!-- StudyPrep PWA metadata:start -->";
const headEnd = "<!-- StudyPrep PWA metadata:end -->";
const bodyStart = "<!-- StudyPrep PWA registration:start -->";
const bodyEnd = "<!-- StudyPrep PWA registration:end -->";
const themeRuntimeStyles = [
  '<style id="studyprep-theme-runtime">',
  'html[data-theme="dark"],html[data-theme="dark"] body,html[data-theme="dark"] #root{background-color:#050505;color-scheme:dark}',
  'html[data-theme="light"]{color-scheme:light}',
  'html.studyprep-theme-ready #root,html.studyprep-theme-ready #root *{transition:background-color 160ms ease,color 160ms ease,border-color 160ms ease,outline-color 160ms ease,box-shadow 160ms ease,fill 160ms ease,stroke 160ms ease}',
  '@media(prefers-reduced-motion:reduce){html.studyprep-theme-ready #root,html.studyprep-theme-ready #root *{transition:none!important}}',
  '</style>',
].join("\n    ");
const themeBootstrapScript = [
  '<script id="studyprep-theme-bootstrap">',
  '(()=>{let stored=null;try{stored=window.localStorage.getItem("studyprep.themeMode.v1")}catch{}const mode=["light","dark","system"].includes(stored)?stored:"light";let prefersDark=false;try{prefersDark=window.matchMedia("(prefers-color-scheme: dark)").matches}catch{}const dark=mode==="dark"||(mode==="system"&&prefersDark);const theme=dark?"dark":"light";const root=document.documentElement;root.dataset.theme=theme;root.dataset.themeMode=mode;root.classList.add("studyprep-theme-ready");root.style.colorScheme=theme;root.style.backgroundColor=dark?"#050505":"#eeeaf5";const color=document.querySelector("meta[name=theme-color]");if(color)color.content=dark?"#050505":"#5030c6";const status=document.querySelector("meta[name=apple-mobile-web-app-status-bar-style]");if(status)status.content=dark?"black-translucent":"default"})();',
  '</script>',
].join("\n    ");
let html = fs.readFileSync(indexPath, "utf8");
function stripPwaBlock(source, startMarker, endMarker) {
  let result = source;
  let startIndex = result.indexOf(startMarker);
  while (startIndex !== -1) {
    let cleanStart = startIndex;
    while (cleanStart > 0 && /\s/.test(result[cleanStart - 1])) cleanStart -= 1;
    let cleanEnd = result.indexOf(endMarker, startIndex);
    if (cleanEnd === -1) throw new Error(`Missing PWA marker: ${endMarker}`);
    cleanEnd += endMarker.length;
    while (cleanEnd < result.length && /\s/.test(result[cleanEnd])) cleanEnd += 1;
    result = `${result.slice(0, cleanStart)}${result.slice(cleanEnd)}`;
    startIndex = result.indexOf(startMarker);
  }
  return result;
}
html = stripPwaBlock(html, headStart, headEnd);
html = stripPwaBlock(html, bodyStart, bodyEnd);

const buildHash = crypto.createHash("sha256");
for (const relativePath of sortedFiles) {
  buildHash.update(relativePath);
  buildHash.update("\0");
  buildHash.update(
    relativePath === "index.html"
      ? html.replace(/>\s+</g, "><")
      : fs.readFileSync(path.join(outputDirectory, relativePath)),
  );
}
buildHash.update(themeRuntimeStyles);
buildHash.update(themeBootstrapScript);
const cacheVersion = buildHash.digest("hex").slice(0, 12);

let serviceWorker = fs.readFileSync(templatePath, "utf8");
if (
  !serviceWorker.includes("__PWA_CACHE_VERSION__") ||
  !serviceWorker.includes("__PWA_PRECACHE_FILES__")
) {
  throw new Error("PWA service-worker template is missing its build placeholders.");
}
serviceWorker = serviceWorker
  .replaceAll("__PWA_CACHE_VERSION__", cacheVersion)
  .replace("__PWA_PRECACHE_FILES__", JSON.stringify(sortedFiles.map((file) => `./${file}`), null, 2));
fs.writeFileSync(path.join(outputDirectory, "service-worker.js"), serviceWorker);

const publicUrl = (relativePath) => `${basePath}${relativePath}`;
const headTags = [
  headStart,
  '<meta name="description" content="Create, save, and study your own notes, flashcards, and quizzes." />',
  '<meta name="theme-color" content="#5030c6" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-title" content="StudyPrep" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default" />',
  `<link rel="manifest" href="${publicUrl("manifest.json")}" />`,
  `<link rel="apple-touch-icon" sizes="180x180" href="${publicUrl("icons/apple-touch-icon.png")}" />`,
  themeRuntimeStyles,
  themeBootstrapScript,
  // Runs before the app bundle so a failed or blank start is still recoverable.
  `<script src="${publicUrl("pwa-boot-guard.js")}"></script>`,
  headEnd,
].join("\n    ");
if (!html.includes("</head>")) throw new Error("Could not find </head> in the web export.");
html = html.replace("</head>", `\n    ${headTags}\n  </head>`);

const registerScript = [
  bodyStart,
  `<script src="${publicUrl("pwa-register.js")}" defer></script>`,
  bodyEnd,
].join("\n  ");
if (!html.includes("</body>")) throw new Error("Could not find </body> in the web export.");
html = html.replace("</body>", `\n  ${registerScript}\n</body>`);
fs.writeFileSync(indexPath, html);

console.log(
  `Prepared StudyPrep PWA: ${sortedFiles.length} precached files, scope ${basePath}, cache ${cacheVersion}.`,
);

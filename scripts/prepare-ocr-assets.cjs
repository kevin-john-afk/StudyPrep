const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const publicOcrDirectory = path.join(projectRoot, "public", "ocr");
const coreDirectory = path.join(publicOcrDirectory, "core");
const languageDirectory = path.join(publicOcrDirectory, "lang");
const corePackage = path.join(projectRoot, "node_modules", "tesseract.js-core");
const languageModel = path.join(
  projectRoot,
  "node_modules",
  "@tesseract.js-data",
  "eng",
  "4.0.0_best_int",
  "eng.traineddata.gz",
);
const coreFiles = [
  "tesseract-core-relaxedsimd-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js",
  "tesseract-core-lstm.wasm.js",
];

function copyRequired(source, destination) {
  if (!fs.existsSync(source)) {
    throw new Error(
      `Missing local OCR asset: ${path.relative(projectRoot, source)}`,
    );
  }
  fs.copyFileSync(source, destination);
}

fs.rmSync(publicOcrDirectory, { recursive: true, force: true });
fs.mkdirSync(coreDirectory, { recursive: true });
fs.mkdirSync(languageDirectory, { recursive: true });

copyRequired(
  path.join(
    projectRoot,
    "node_modules",
    "tesseract.js",
    "dist",
    "worker.min.js",
  ),
  path.join(publicOcrDirectory, "worker.min.js"),
);
for (const file of coreFiles) {
  copyRequired(path.join(corePackage, file), path.join(coreDirectory, file));
}
copyRequired(languageModel, path.join(languageDirectory, "eng.traineddata.gz"));

console.log(
  "Prepared same-origin Tesseract.js worker, WASM cores, and English OCR model.",
);

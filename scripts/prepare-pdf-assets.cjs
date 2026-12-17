const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const pdfPackage = path.join(projectRoot, "node_modules", "pdfjs-dist");
const publicDirectory = path.join(projectRoot, "public");
const assets = [
  ["build/pdf.worker.min.mjs", "pdf.worker.min.mjs"],
  ["cmaps", "pdf-cmaps"],
  ["standard_fonts", "pdf-standard-fonts"],
];

fs.mkdirSync(publicDirectory, { recursive: true });
for (const [sourceRelativePath, destinationName] of assets) {
  const source = path.join(pdfPackage, sourceRelativePath);
  const destination = path.join(publicDirectory, destinationName);
  if (!fs.existsSync(source)) {
    throw new Error(`Missing PDF.js asset: ${sourceRelativePath}`);
  }
  fs.cpSync(source, destination, { recursive: true, force: true });
}

console.log("Prepared local PDF.js worker and text resources.");

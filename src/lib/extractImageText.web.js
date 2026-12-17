function getAssetUrl(relativePath) {
  if (typeof document === "undefined") {
    throw new Error("Browser image OCR is unavailable outside a web browser.");
  }
  return new URL(relativePath, document.baseURI).toString();
}

export default async function extractImageText(
  asset,
  maxFileBytes,
  onProgress,
) {
  const imageFile = asset?.file;
  const size = Number.isFinite(imageFile?.size) ? imageFile.size : asset?.size;
  if (Number.isFinite(size) && size > maxFileBytes) {
    throw new Error("Files must be 10 MB or smaller.");
  }
  if (!imageFile || typeof imageFile.arrayBuffer !== "function") {
    throw new Error(
      "The browser did not provide a readable image file. Please choose it again.",
    );
  }
  if (typeof Worker === "undefined" || typeof WebAssembly === "undefined") {
    throw new Error("This browser does not support local image OCR.");
  }

  let worker;
  try {
    const { createWorker } = await import("tesseract.js");
    worker = await createWorker("eng", 1, {
      workerPath: getAssetUrl("ocr/worker.min.js"),
      corePath: getAssetUrl("ocr/core/"),
      langPath: getAssetUrl("ocr/lang/"),
      workerBlobURL: false,
      gzip: true,
      logger: (progress) => {
        if (typeof onProgress === "function") onProgress(progress);
      },
    });

    const { data } = await worker.recognize(imageFile);
    return typeof data?.text === "string" ? data.text : "";
  } finally {
    if (worker) await worker.terminate().catch(() => {});
  }
}

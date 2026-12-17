import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/build/pdf.mjs";

export default async function extractPdfText({
  bytes,
  maxPages,
  maxCharacters,
}) {
  if (typeof document === "undefined") {
    throw new Error("PDF text extraction is only available in a web browser.");
  }

  const baseUri = document.baseURI;
  GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", baseUri).href;

  const loadingTask = getDocument({
    data: bytes,
    cMapUrl: new URL("pdf-cmaps/", baseUri).href,
    cMapPacked: true,
    standardFontDataUrl: new URL("pdf-standard-fonts/", baseUri).href,
    useWorkerFetch: false,
    useWasm: false,
    isEvalSupported: false,
  });

  let pdf;
  try {
    pdf = await loadingTask.promise;
    if (pdf.numPages > maxPages) {
      throw new Error(`PDFs over ${maxPages} pages are not supported yet.`);
    }

    const pageTexts = [];
    let characterCount = 0;
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .filter((item) => typeof item.str === "string")
        .map((item) => `${item.str}${item.hasEOL ? "\n" : " "}`)
        .join("")
        .replace(/[ \t]+\n/g, "\n")
        .trim();

      characterCount += pageText.length;
      if (characterCount > maxCharacters) {
        throw new Error(
          `Documents with over ${maxCharacters.toLocaleString()} text characters are not supported yet.`,
        );
      }
      if (pageText) pageTexts.push(pageText);
    }

    return pageTexts.join("\n\n");
  } finally {
    if (pdf) {
      await pdf.destroy();
    } else {
      await loadingTask.destroy();
    }
  }
}

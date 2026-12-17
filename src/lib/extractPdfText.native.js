export default async function extractPdfText({ asset, maxPages }) {
  const { extractText, getPageCount, isAvailable } = await import(
    "expo-pdf-text-extract"
  );

  if (!isAvailable()) {
    throw new Error(
      "PDF import on iOS and Android needs a development build; it is not available in Expo Go.",
    );
  }
  if (!asset.uri) throw new Error("The selected PDF has no readable location.");

  const pageCount = await getPageCount(asset.uri);
  if (pageCount > maxPages) {
    throw new Error(`PDFs over ${maxPages} pages are not supported yet.`);
  }

  return extractText(asset.uri);
}

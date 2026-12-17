export default async function extractImageText(asset, maxFileBytes) {
  const fileSize = asset?.file?.size;
  let size =
    Number.isFinite(fileSize) && fileSize >= 0 ? fileSize : asset?.size;
  if (!asset?.uri)
    throw new Error("The selected image has no readable location.");
  if (!Number.isFinite(size) || size <= 0) {
    try {
      const { getInfoAsync } = await import("expo-file-system");
      const info = await getInfoAsync(asset.uri);
      size = info.size;
    } catch {
      throw new Error(
        "Could not verify the image size. Choose a local PNG or JPG copy.",
      );
    }
  }
  if (!Number.isFinite(size) || size < 0) {
    throw new Error(
      "Could not verify the image size. Choose a local PNG or JPG copy.",
    );
  }
  if (size === 0) throw new Error("The selected image is empty.");
  if (size > maxFileBytes) throw new Error("Files must be 10 MB or smaller.");

  const { extractTextFromImage, isSupported } = await import(
    "expo-text-extractor"
  );
  if (!isSupported) {
    throw new Error("Native image OCR is not available in this build.");
  }

  const textBlocks = await extractTextFromImage(asset.uri);
  return Array.isArray(textBlocks) ? textBlocks.join("\n") : "";
}

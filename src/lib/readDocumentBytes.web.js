import { toByteArray } from "base64-js";

export default async function readDocumentBytes(asset) {
  if (asset.file && typeof asset.file.arrayBuffer === "function") {
    return new Uint8Array(await asset.file.arrayBuffer());
  }

  if (typeof asset.base64 === "string") {
    return toByteArray(asset.base64);
  }

  if (typeof asset.uri === "string" && asset.uri) {
    const response = await fetch(asset.uri);
    if (!response.ok) throw new Error("Could not read the selected file.");
    return new Uint8Array(await response.arrayBuffer());
  }

  throw new Error("The browser did not provide readable file data.");
}

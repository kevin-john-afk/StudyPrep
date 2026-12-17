import { EncodingType, readAsStringAsync } from "expo-file-system";
import { toByteArray } from "base64-js";

export default async function readDocumentBytes(asset) {
  if (!asset.uri)
    throw new Error("The selected file has no readable location.");

  const base64 = await readAsStringAsync(asset.uri, {
    encoding: EncodingType.Base64,
  });
  return toByteArray(base64);
}

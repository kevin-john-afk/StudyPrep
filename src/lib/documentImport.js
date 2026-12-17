import { inflateSync, strFromU8 } from "fflate";
import extractImageText from './extractImageText.web';
import extractPdfText from './extractPdfText.web';
import readDocumentBytes from './readDocumentBytes.web';

export const DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/png",
  "image/jpeg",
];
export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_IMPORT_TEXT_CHARACTERS = 100_000;
export const MAX_IMPORT_PDF_PAGES = 100;

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg"]);
const SUPPORTED_EXTENSIONS = new Set([
  "pdf",
  "docx",
  "pptx",
  ...IMAGE_EXTENSIONS,
]);
const MAX_ZIP_ENTRIES = 5000;
const MAX_OFFICE_SLIDES = 100;
const MAX_OFFICE_XML_ENTRY_BYTES = 2 * 1024 * 1024;
const MAX_OFFICE_XML_TOTAL_BYTES = 8 * 1024 * 1024;
const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const LOCAL_FILE_SIGNATURE = 0x04034b50;

export class DocumentImportError extends Error {
  constructor(message) {
    super(message);
    this.name = "DocumentImportError";
  }
}

export async function extractDocumentText(
  asset,
  { onProgress, useImageOcr = true } = {},
) {
  if (!asset || typeof asset.name !== "string") {
    throw new DocumentImportError(
      "The selected file did not include a filename.",
    );
  }

  const extension = asset.name.split(".").pop().toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(extension)) {
    throw new DocumentImportError(
      "Choose a PDF, DOCX, PPTX, PNG, or JPG file.",
    );
  }

  // Prefer the underlying File size because picker metadata may be stale or missing.
  const fileSize = asset.file?.size;
  const declaredSize =
    Number.isFinite(fileSize) && fileSize >= 0 ? fileSize : asset.size;
  if (Number.isFinite(declaredSize) && declaredSize > MAX_IMPORT_FILE_BYTES) {
    throw new DocumentImportError("Files must be 10 MB or smaller.");
  }

  const isImage = IMAGE_EXTENSIONS.has(extension);
  let extractedText;
  if (isImage && useImageOcr) {
    try {
      extractedText = await extractImageText(
        asset,
        MAX_IMPORT_FILE_BYTES,
        onProgress,
      );
    } catch (error) {
      const message = typeof error?.message === "string" ? error.message : "";
      if (
        message.includes("10 MB") ||
        message.includes("verify the image size")
      ) {
        throw new DocumentImportError(message);
      }
      if (
        /development build|native module|ExpoTextExtractor|native image OCR.*not available/i.test(
          message,
        )
      ) {
        throw new DocumentImportError(
          "Image OCR on iOS and Android needs a development build; it is not available in Expo Go.",
        );
      }
      throw new DocumentImportError(
        "Could not recognize text in this image. Try a clear, well-lit, in-focus photo with the writing filling more of the frame.",
      );
    }
  } else if (isImage) {
    extractedText = "";
  } else {
    let bytes;
    try {
      bytes = await readDocumentBytes(asset);
    } catch {
      throw new DocumentImportError(
        "Could not read the selected file. Please try another copy.",
      );
    }

    if (!bytes.length)
      throw new DocumentImportError("The selected file is empty.");
    if (bytes.length > MAX_IMPORT_FILE_BYTES) {
      throw new DocumentImportError("Files must be 10 MB or smaller.");
    }

    if (extension === "pdf") {
      const header = strFromU8(bytes.subarray(0, Math.min(bytes.length, 1024)));
      if (!header.includes("%PDF-")) {
        throw new DocumentImportError(
          "This file does not appear to be a valid PDF.",
        );
      }

      try {
        extractedText = await extractPdfText({
          asset,
          bytes,
          maxPages: MAX_IMPORT_PDF_PAGES,
          maxCharacters: MAX_IMPORT_TEXT_CHARACTERS,
        });
      } catch (error) {
        const message = typeof error?.message === "string" ? error.message : "";
        if (message.includes("development build")) {
          throw new DocumentImportError(message);
        }
        if (message.includes("over ") && message.includes("pages")) {
          throw new DocumentImportError(message);
        }
        if (message.includes("over ") && message.includes("text characters")) {
          throw new DocumentImportError(message);
        }
        if (
          error?.code === "PASSWORD_REQUIRED" ||
          error?.code === "INCORRECT_PASSWORD"
        ) {
          throw new DocumentImportError(
            "Password-protected PDFs are not supported yet.",
          );
        }
        throw new DocumentImportError(
          "Could not extract text from this PDF. It may be damaged, password-protected, or scanned as images.",
        );
      }
    } else {
      if (!isZipFile(bytes)) {
        throw new DocumentImportError(
          `This file does not appear to be a valid ${extension.toUpperCase()} document.`,
        );
      }

      try {
        extractedText =
          extension === "docx"
            ? extractDocxText(bytes)
            : extractPptxText(bytes);
      } catch (error) {
        if (error instanceof DocumentImportError) throw error;
        throw new DocumentImportError(
          `Could not extract text from this ${extension.toUpperCase()} document. It may be damaged or unsupported.`,
        );
      }
    }
  }

  const text = normalizeExtractedText(extractedText);
  if (!text && !isImage) {
    throw new DocumentImportError(
      "No readable text was found. Scanned or image-only pages in PDFs and Office files are not OCRed; upload a PNG or JPG page image instead.",
    );
  }
  if (text.length > MAX_IMPORT_TEXT_CHARACTERS) {
    throw new DocumentImportError(
      `Documents with over ${MAX_IMPORT_TEXT_CHARACTERS.toLocaleString()} text characters are not supported yet.`,
    );
  }

  return {
    text,
    format: extension === "jpeg" ? "JPEG" : extension.toUpperCase(),
    wasOcr: isImage && useImageOcr && Boolean(text),
    needsManualTranscription: isImage && (!useImageOcr || !text),
  };
}

function normalizeExtractedText(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isZipFile(bytes) {
  return (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    [0x03, 0x05, 0x07].includes(bytes[2])
  );
}

function createZipReader(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const endOffset = findEndOfCentralDirectory(view);
  if (endOffset < 0)
    throw new DocumentImportError("The Office document archive is incomplete.");

  const diskNumber = view.getUint16(endOffset + 4, true);
  const centralDirectoryDisk = view.getUint16(endOffset + 6, true);
  const entryCountOnDisk = view.getUint16(endOffset + 8, true);
  const entryCount = view.getUint16(endOffset + 10, true);
  const directorySize = view.getUint32(endOffset + 12, true);
  const directoryOffset = view.getUint32(endOffset + 16, true);
  const directoryEnd = directoryOffset + directorySize;
  const commentLength = view.getUint16(endOffset + 20, true);

  if (
    diskNumber !== 0 ||
    centralDirectoryDisk !== 0 ||
    entryCountOnDisk !== entryCount ||
    entryCount === 0xffff ||
    directorySize === 0xffffffff ||
    directoryOffset === 0xffffffff
  ) {
    throw new DocumentImportError(
      "This Office document uses an unsupported archive format.",
    );
  }
  if (entryCount > MAX_ZIP_ENTRIES || directoryEnd > endOffset) {
    throw new DocumentImportError(
      "This Office document contains too many or invalid archive entries.",
    );
  }
  if (endOffset + 22 + commentLength > bytes.length) {
    throw new DocumentImportError("The Office document archive is incomplete.");
  }

  const entries = new Map();
  let position = directoryOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (
      position + 46 > directoryEnd ||
      view.getUint32(position, true) !== CENTRAL_DIRECTORY_SIGNATURE
    ) {
      throw new DocumentImportError("The Office document archive is invalid.");
    }

    const flags = view.getUint16(position + 8, true);
    const method = view.getUint16(position + 10, true);
    const compressedSize = view.getUint32(position + 20, true);
    const uncompressedSize = view.getUint32(position + 24, true);
    const filenameLength = view.getUint16(position + 28, true);
    const extraLength = view.getUint16(position + 30, true);
    const entryCommentLength = view.getUint16(position + 32, true);
    const entryDisk = view.getUint16(position + 34, true);
    const localHeaderOffset = view.getUint32(position + 42, true);
    const filenameStart = position + 46;
    const entryEnd =
      filenameStart + filenameLength + extraLength + entryCommentLength;

    if (
      entryEnd > directoryEnd ||
      entryDisk !== 0 ||
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localHeaderOffset === 0xffffffff
    ) {
      throw new DocumentImportError(
        "This Office document uses an unsupported archive entry.",
      );
    }

    const name = strFromU8(
      bytes.subarray(filenameStart, filenameStart + filenameLength),
    ).replace(/\\/g, "/");
    if (name && !name.endsWith("/")) {
      if (entries.has(name))
        throw new DocumentImportError(
          "The Office document has duplicate archive entries.",
        );
      entries.set(name, {
        name,
        flags,
        method,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      });
    }
    position = entryEnd;
  }

  let totalXmlBytes = 0;
  return {
    has: (name) => entries.has(name),
    names: () => [...entries.keys()],
    readText(name) {
      const entry = entries.get(name);
      if (!entry) return null;
      // Check declared expansion limits before allocating the decompressed buffer.
      if (entry.uncompressedSize > MAX_OFFICE_XML_ENTRY_BYTES) {
        throw new DocumentImportError(
          "An Office document text section is too large to import safely.",
        );
      }
      totalXmlBytes += entry.uncompressedSize;
      if (totalXmlBytes > MAX_OFFICE_XML_TOTAL_BYTES) {
        throw new DocumentImportError(
          "The Office document contains too much text data to import safely.",
        );
      }

      const localOffset = entry.localHeaderOffset;
      if (
        localOffset + 30 > directoryOffset ||
        view.getUint32(localOffset, true) !== LOCAL_FILE_SIGNATURE ||
        entry.flags & 0x2041
      ) {
        throw new DocumentImportError(
          "The Office document contains an encrypted or invalid text section.",
        );
      }

      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const localNameStart = localOffset + 30;
      const compressedStart =
        localNameStart + localNameLength + localExtraLength;
      const compressedEnd = compressedStart + entry.compressedSize;
      if (compressedEnd > directoryOffset || compressedStart > compressedEnd) {
        throw new DocumentImportError(
          "The Office document contains an incomplete text section.",
        );
      }

      const localName = strFromU8(
        bytes.subarray(localNameStart, localNameStart + localNameLength),
      ).replace(/\\/g, "/");
      if (localName !== entry.name) {
        throw new DocumentImportError(
          "The Office document contains an invalid archive path.",
        );
      }

      const compressed = bytes.subarray(compressedStart, compressedEnd);
      let content;
      if (entry.method === 0) {
        content = compressed;
      } else if (entry.method === 8) {
        content = inflateSync(compressed, {
          out: new Uint8Array(entry.uncompressedSize + 1),
        });
      } else {
        throw new DocumentImportError(
          "This Office document uses an unsupported compression method.",
        );
      }
      if (content.length !== entry.uncompressedSize) {
        throw new DocumentImportError(
          "An Office document text section is damaged.",
        );
      }

      return strFromU8(content);
    },
  };
}

function findEndOfCentralDirectory(view) {
  if (view.byteLength < 22) return -1;

  const minimumOffset = Math.max(0, view.byteLength - 65_557);
  for (
    let offset = view.byteLength - 22;
    offset >= minimumOffset;
    offset -= 1
  ) {
    if (view.getUint32(offset, true) !== EOCD_SIGNATURE) continue;

    const commentLength = view.getUint16(offset + 20, true);
    if (offset + 22 + commentLength === view.byteLength) return offset;
  }
  return -1;
}

function extractDocxText(bytes) {
  const archive = createZipReader(bytes);
  const documentXml = archive.readText("word/document.xml");
  if (!documentXml)
    throw new DocumentImportError(
      "The DOCX file has no readable document text.",
    );
  return extractXmlParagraphs(documentXml, "w").join("\n");
}

function extractPptxText(bytes) {
  const archive = createZipReader(bytes);
  let slidePaths = getPresentationSlidePaths(archive);
  if (slidePaths.length === 0) {
    slidePaths = archive
      .names()
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((left, right) => getSlideNumber(left) - getSlideNumber(right));
  }
  if (slidePaths.length === 0) {
    throw new DocumentImportError("The PPTX file has no readable slides.");
  }
  if (slidePaths.length > MAX_OFFICE_SLIDES) {
    throw new DocumentImportError(
      `Presentations over ${MAX_OFFICE_SLIDES} slides are not supported yet.`,
    );
  }

  return slidePaths
    .map((path, index) => {
      const slideXml = archive.readText(path);
      const paragraphs = slideXml ? extractXmlParagraphs(slideXml, "a") : [];
      return paragraphs.length
        ? `Slide ${index + 1}\n${paragraphs.join("\n")}`
        : "";
    })
    .filter(Boolean)
    .join("\n\n");
}

function getPresentationSlidePaths(archive) {
  const presentationXml = archive.readText("ppt/presentation.xml");
  const relationshipsXml = archive.readText("ppt/_rels/presentation.xml.rels");
  if (!presentationXml || !relationshipsXml) return [];

  const relationshipMap = new Map();
  const relationshipTags =
    relationshipsXml.match(/<Relationship\b[^>]*\/?\s*>/gi) || [];
  for (const tag of relationshipTags) {
    const id = readXmlAttribute(tag, "Id");
    const target = readXmlAttribute(tag, "Target");
    const targetMode = readXmlAttribute(tag, "TargetMode");
    if (id && target && targetMode !== "External") {
      relationshipMap.set(
        id,
        resolvePackagePath("ppt/presentation.xml", target),
      );
    }
  }

  const slideTags = presentationXml.match(/<p:sldId\b[^>]*\/?\s*>/gi) || [];
  const orderedPaths = slideTags
    .map((tag) => relationshipMap.get(readXmlAttribute(tag, "r:id")))
    .filter((path) => path && archive.has(path));

  return [...new Set(orderedPaths)];
}

function resolvePackagePath(sourcePath, target) {
  const pathParts = target.startsWith("/")
    ? target.slice(1).split("/")
    : [...sourcePath.split("/").slice(0, -1), ...target.split("/")];
  const resolvedParts = [];
  for (const part of pathParts) {
    if (!part || part === ".") continue;
    if (part === "..") resolvedParts.pop();
    else resolvedParts.push(part);
  }
  return resolvedParts.join("/");
}

function getSlideNumber(path) {
  return Number(path.match(/slide(\d+)\.xml$/i)?.[1] || 0);
}

function readXmlAttribute(tag, name) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = tag.match(
    new RegExp(`\\b${escapedName}\\s*=\\s*(["'])(.*?)\\1`, "i"),
  );
  return match ? decodeXmlEntities(match[2]) : null;
}

function extractXmlParagraphs(xml, prefix) {
  const paragraphPattern = new RegExp(
    `<${prefix}:p\\b[^>]*>([\\s\\S]*?)<\\/${prefix}:p>`,
    "gi",
  );
  const textPattern = new RegExp(
    `<${prefix}:t\\b[^>]*>([\\s\\S]*?)<\\/${prefix}:t>`,
    "gi",
  );
  const tabPattern = new RegExp(`<${prefix}:tab\\b[^>]*/?>`, "gi");
  const lineBreakPattern = new RegExp(`<${prefix}:br\\b[^>]*/?>`, "gi");
  const paragraphs = [];
  let paragraphMatch;

  while ((paragraphMatch = paragraphPattern.exec(xml)) !== null) {
    const paragraphXml = paragraphMatch[1]
      .replace(tabPattern, "\t")
      .replace(lineBreakPattern, "\n");
    let paragraphText = "";
    let textMatch;
    textPattern.lastIndex = 0;
    while ((textMatch = textPattern.exec(paragraphXml)) !== null) {
      paragraphText += decodeXmlEntities(textMatch[1]);
    }
    paragraphText = paragraphText.replace(/[ \t]+/g, " ").trim();
    if (paragraphText) paragraphs.push(paragraphText);
  }

  return paragraphs;
}

function decodeXmlEntities(value) {
  return value.replace(
    /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
    (entity, code) => {
      if (code[0] !== "#") {
        return {
          amp: "&",
          lt: "<",
          gt: ">",
          quot: '"',
          apos: "'",
        }[code.toLowerCase()];
      }

      const number =
        code[1].toLowerCase() === "x"
          ? Number.parseInt(code.slice(2), 16)
          : Number.parseInt(code.slice(1), 10);
      if (!Number.isInteger(number) || number < 0 || number > 0x10ffff)
        return entity;
      try {
        return String.fromCodePoint(number);
      } catch {
        return entity;
      }
    },
  );
}

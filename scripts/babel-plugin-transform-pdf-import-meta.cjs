module.exports = function transformPdfImportMeta({ types: t }) {
  return {
    name: "transform-pdfjs-node-import-meta-for-expo-web",
    visitor: {
      MemberExpression(path) {
        const filename = path.hub.file.opts.filename || "";
        // Keep the workaround scoped to PDF.js so other modules retain import.meta.url.
        if (!filename.includes("pdfjs-dist")) return;

        const { object, property, computed } = path.node;
        if (
          !computed &&
          t.isIdentifier(property, { name: "url" }) &&
          t.isMetaProperty(object) &&
          t.isIdentifier(object.meta, { name: "import" }) &&
          t.isIdentifier(object.property, { name: "meta" })
        ) {
          // PDF.js only uses import.meta.url in its Node canvas fallback, which Expo Web does not use.
          path.replaceWith(t.stringLiteral(""));
        }
      },
    },
  };
};

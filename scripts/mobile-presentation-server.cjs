const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { Readable } = require("node:stream");

const webRoot = path.resolve(
  process.env.STUDYPREP_WEB_ROOT || path.join(__dirname, "..", "dist"),
);
const apiOrigin = new URL(
  process.env.STUDYPREP_API_ORIGIN ||
    "https://dcit26-reactnative-project.onrender.com",
);
const port = Number(process.env.PORT || 4173);
const hopByHopHeaders = new Set([
  "connection",
  "content-length",
  "host",
  "keep-alive",
  "origin",
  "referer",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "forwarded",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
]);
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

function sendText(response, status, message) {
  response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  response.end(message);
}

function getRequestPath(request) {
  try {
    return decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    return null;
  }
}

function serveStaticFile(request, response) {
  const pathname = getRequestPath(request);
  if (!pathname) return sendText(response, 400, "Invalid path");

  const requestedPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.resolve(webRoot, `.${requestedPath}`);
  if (filePath !== webRoot && !filePath.startsWith(`${webRoot}${path.sep}`)) {
    return sendText(response, 403, "Forbidden");
  }

  let targetPath = filePath;
  try {
    if (fs.statSync(targetPath).isDirectory()) targetPath = path.join(targetPath, "index.html");
    if (!fs.statSync(targetPath).isFile()) throw new Error("Not a file");
  } catch {
    if (path.extname(pathname)) return sendText(response, 404, "Not found");
    targetPath = path.join(webRoot, "index.html");
    if (!fs.existsSync(targetPath)) return sendText(response, 404, "Not found");
  }

  response.writeHead(200, {
    "Cache-Control": "no-cache",
    "Content-Length": fs.statSync(targetPath).size,
    "Content-Type": mimeTypes[path.extname(targetPath).toLowerCase()] || "application/octet-stream",
  });
  if (request.method === "HEAD") return response.end();
  fs.createReadStream(targetPath).pipe(response);
}

async function proxyApiRequest(request, response) {
  const targetUrl = new URL(request.url, apiOrigin);
  const headers = {};
  for (const [name, value] of Object.entries(request.headers)) {
    if (hopByHopHeaders.has(name.toLowerCase()) || value === undefined) continue;
    headers[name] = value;
  }

  const hasBody =
    !["GET", "HEAD"].includes(request.method) &&
    (Number(request.headers["content-length"] || 0) > 0 ||
      Boolean(request.headers["transfer-encoding"]));
  const init = {
    method: request.method,
    headers,
    ...(hasBody
      ? { body: Readable.toWeb(request), duplex: "half" }
      : {}),
  };

  try {
    const upstream = await fetch(targetUrl, init);
    const responseHeaders = {};
    for (const [name, value] of upstream.headers) {
      if (hopByHopHeaders.has(name.toLowerCase())) continue;
      responseHeaders[name] = value;
    }
    response.writeHead(upstream.status, responseHeaders);
    if (request.method === "HEAD" || !upstream.body) return response.end();
    Readable.fromWeb(upstream.body).pipe(response);
  } catch {
    if (!response.headersSent) {
      response.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
      response.end(
        JSON.stringify({
          error: {
            code: "PRESENTATION_PROXY_UNAVAILABLE",
            message: "The hosted StudyPrep API could not be reached.",
          },
        }),
      );
    } else {
      response.destroy();
    }
  }
}

if (!fs.existsSync(path.join(webRoot, "index.html"))) {
  console.error(`Web export not found in ${webRoot}. Export the app before starting this server.`);
  process.exit(1);
}

const server = http.createServer((request, response) => {
  const pathname = getRequestPath(request);
  if (!pathname) return sendText(response, 400, "Invalid path");
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return proxyApiRequest(request, response);
  }
  return serveStaticFile(request, response);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Mobile presentation preview listening on 0.0.0.0:${port}.`);
  console.log(`Static app: ${webRoot}`);
  console.log(`API proxy: same-origin /api/* → ${apiOrigin.origin}`);
});

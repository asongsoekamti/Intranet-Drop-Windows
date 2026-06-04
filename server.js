#!/usr/bin/env node
/**
 * Idea and script by Andreas Hagi (instagram.com/hagiandreas)
 *
 * Intranet Drop — lightweight LAN file hub (no upload size limit).
 * Passwordless by default. Pure Node.js, zero dependencies.
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");
const { pipeline } = require("stream/promises");

/** File <= limit dibaca ke buffer dulu (stabil untuk client LAN / file kecil) */
const BUFFER_UPLOAD_MAX = 64 * 1024 * 1024;

/** Upload chunk (IDM-style, multi-koneksi + resume) */
const chunkUploads = new Map(); // uploadId -> { abs, partPath, manifestPath, manifest }
const PART_SUFFIX = ".intranetpart";
const MANIFEST_SUFFIX = ".intranetpart.json";

const HOST = process.env.HOST || "0.0.0.0";
const CONFIG_PATH = path.join(__dirname, "config.json");
const DEFAULT_STORAGE = path.join(__dirname, "storage");
const DEFAULT_PORT = 8080;
const PUBLIC = path.join(__dirname, "public");

const activeUploads = new Map();

function readConfigFile() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
    }
  } catch (_) {}
  return {};
}

function validatePortNumber(value, silent) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1024 || n > 65535) {
    const msg = "Port harus bilangan bulat antara 1024 dan 65535";
    if (silent) return DEFAULT_PORT;
    throw new Error(msg);
  }
  return n;
}

function loadInitialConfig() {
  const file = readConfigFile();
  const port = process.env.PORT
    ? validatePortNumber(process.env.PORT, true)
    : file.port
      ? validatePortNumber(file.port, true)
      : DEFAULT_PORT;
  const storage = process.env.STORAGE
    ? path.resolve(process.env.STORAGE)
    : file.storage
      ? path.resolve(file.storage)
      : DEFAULT_STORAGE;
  return { port, storage };
}

function writeConfigFile(updates) {
  const current = readConfigFile();
  const next = { ...current };
  if (updates.storage != null) next.storage = path.resolve(updates.storage);
  if (updates.port != null) next.port = validatePortNumber(updates.port);
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2) + "\n", "utf8");
  return next;
}

const initial = loadInitialConfig();
let PORT = initial.port;
let ROOT = initial.storage;
ensureRoot();

function ensureRoot() {
  if (!fs.existsSync(ROOT)) fs.mkdirSync(ROOT, { recursive: true });
}

function getRoot() {
  return ROOT;
}

function getPort() {
  return PORT;
}

function applyStorage(absPath) {
  ROOT = absPath;
  ensureRoot();
  writeConfigFile({ storage: absPath, port: getPort() });
}

function validateStoragePath(input) {
  if (!input || typeof input !== "string") throw new Error("Path wajib diisi");
  const resolved = path.resolve(input.trim());
  const root = path.parse(resolved).root;
  if (!root || resolved === root) throw new Error("Path tidak valid");
  fs.mkdirSync(resolved, { recursive: true });
  fs.accessSync(resolved, fs.constants.W_OK);
  return resolved;
}

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, PUT, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    ...extra,
  };
}

function send(res, status, body, headers = {}) {
  const isString = typeof body === "string";
  const data = isString ? body : JSON.stringify(body);
  const ct =
    headers["Content-Type"] ||
    (isString ? "text/plain; charset=utf-8" : "application/json; charset=utf-8");
  const { "Content-Type": _ct, ...rest } = headers;
  res.writeHead(status, { ...corsHeaders(), "Content-Type": ct, ...rest });
  res.end(data);
}

async function readBodyBuffer(req, maxBytes) {
  const chunks = [];
  let len = 0;
  for await (const chunk of req) {
    len += chunk.length;
    if (len > maxBytes) throw new Error("Body too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, len);
}

async function handleFileUpload(req, res, rel, uploadId) {
  if (!rel || !String(rel).trim()) {
    return send(res, 400, { error: "Nama file tidak valid" });
  }
  const abs = safeResolve(rel);
  if (!abs) return send(res, 400, { error: "Invalid path" });

  const dir = path.dirname(abs);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${abs}.upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const entry = { id: uploadId, tmp, abs, rel, stream: null, cleaned: false };
  if (uploadId) activeUploads.set(uploadId, entry);

  const contentLength = parseInt(req.headers["content-length"], 10);
  const useBuffer =
    Number.isFinite(contentLength) &&
    contentLength >= 0 &&
    contentLength <= BUFFER_UPLOAD_MAX;

  try {
    if (useBuffer) {
      const buf = await readBodyBuffer(req, BUFFER_UPLOAD_MAX + 1);
      fs.writeFileSync(tmp, buf);
    } else {
      const stream = fs.createWriteStream(tmp);
      entry.stream = stream;
      await pipeline(req, stream);
    }

    if (fs.existsSync(abs)) fs.unlinkSync(abs);
    fs.renameSync(tmp, abs);
    entry.cleaned = true;
    if (uploadId) activeUploads.delete(uploadId);
    send(res, 201, { ok: true, path: rel }, { Connection: "close" });
  } catch (e) {
    cleanupUpload(entry);
    if (!res.writableEnded) {
      send(res, 500, { error: e.message || "Upload gagal" }, { Connection: "close" });
    }
  }
}

// ---- Upload chunk (multi-koneksi + resume) ----
function beginChunkUpload({ rel, size, chunkSize, fileKey }) {
  const abs = safeResolve(rel);
  if (!abs) throw new Error("Path tidak valid");
  if (!Number.isFinite(size) || size < 0) throw new Error("Ukuran file tidak valid");
  const cs = Number(chunkSize) > 0 ? Math.floor(Number(chunkSize)) : 4 * 1024 * 1024;
  const chunkCount = Math.max(1, Math.ceil(size / cs));
  const uploadId = crypto.createHash("sha1").update(abs + "|" + fileKey).digest("hex");
  const partPath = abs + PART_SUFFIX;
  const manifestPath = abs + MANIFEST_SUFFIX;

  fs.mkdirSync(path.dirname(abs), { recursive: true });

  let manifest = null;
  if (fs.existsSync(manifestPath) && fs.existsSync(partPath)) {
    try {
      const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      if (m.fileKey === fileKey && m.size === size && m.chunkSize === cs) manifest = m;
    } catch (_) {}
  }
  if (!manifest) {
    try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch (_) {}
    const fd = fs.openSync(partPath, "w");
    try { if (size > 0) fs.ftruncateSync(fd, size); } finally { fs.closeSync(fd); }
    manifest = {
      fileKey, rel, size, chunkSize: cs, chunkCount,
      received: new Array(chunkCount).fill(false), createdAt: Date.now(),
    };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
  }
  chunkUploads.set(uploadId, { abs, partPath, manifestPath, manifest });

  const received = [];
  manifest.received.forEach((v, i) => { if (v) received.push(i); });
  return { uploadId, chunkSize: cs, chunkCount, received };
}

function chunkByteLen(manifest, index) {
  const offset = index * manifest.chunkSize;
  return Math.min(manifest.chunkSize, manifest.size - offset);
}

async function writeUploadChunk(uploadId, index, req, res) {
  const entry = chunkUploads.get(uploadId);
  if (!entry) return send(res, 409, { error: "Sesi upload tidak ada — mulai ulang" });
  const { manifest, partPath, manifestPath } = entry;
  if (!Number.isInteger(index) || index < 0 || index >= manifest.chunkCount) {
    return send(res, 400, { error: "Index chunk tidak valid" });
  }
  const offset = index * manifest.chunkSize;
  const expected = chunkByteLen(manifest, index);
  try {
    const buf = await readBodyBuffer(req, manifest.chunkSize + 4096);
    if (buf.length !== expected) {
      return send(res, 400, { error: `Ukuran chunk salah (${buf.length} != ${expected})` });
    }
    const fd = fs.openSync(partPath, "r+");
    try { fs.writeSync(fd, buf, 0, buf.length, offset); } finally { fs.closeSync(fd); }
    manifest.received[index] = true;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    const remaining = manifest.received.filter((v) => !v).length;
    send(res, 200, { ok: true, index, remaining }, { Connection: "close" });
  } catch (e) {
    send(res, 500, { error: e.message || "Gagal menulis chunk" }, { Connection: "close" });
  }
}

function finishChunkUpload(uploadId) {
  const entry = chunkUploads.get(uploadId);
  if (!entry) throw new Error("Sesi upload tidak ada");
  const { manifest, partPath, manifestPath, abs } = entry;
  const missing = [];
  manifest.received.forEach((v, i) => { if (!v) missing.push(i); });
  if (missing.length) {
    const err = new Error(`Masih ada ${missing.length} chunk belum lengkap`);
    err.missing = missing;
    throw err;
  }
  if (fs.existsSync(abs)) fs.unlinkSync(abs);
  fs.renameSync(partPath, abs);
  try { fs.unlinkSync(manifestPath); } catch (_) {}
  chunkUploads.delete(uploadId);
  return { ok: true, path: manifest.rel };
}

function abortChunkUpload(uploadId) {
  const entry = chunkUploads.get(uploadId);
  if (!entry) return;
  try { if (fs.existsSync(entry.partPath)) fs.unlinkSync(entry.partPath); } catch (_) {}
  try { if (fs.existsSync(entry.manifestPath)) fs.unlinkSync(entry.manifestPath); } catch (_) {}
  chunkUploads.delete(uploadId);
}

/** Folder di dalam storage (path kosong = root storage) */
function resolveStorageDir(rel) {
  const root = getRoot();
  const decoded = decodeURIComponent(rel || "").replace(/\\/g, "/");
  const trimmed = decoded.replace(/^\/+|\/+$/g, "");
  if (!trimmed || trimmed === ".") return root;
  const cleaned = path.normalize(trimmed).replace(/^(\.\.(\/|\\|$))+/, "");
  if (!cleaned || cleaned === "." || cleaned.endsWith("/") || cleaned.endsWith("\\")) {
    return null;
  }
  const full = path.resolve(root, cleaned);
  const relToRoot = path.relative(root, full);
  if (!relToRoot || relToRoot.startsWith("..") || path.isAbsolute(relToRoot)) {
    return null;
  }
  if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) return null;
  return full;
}

/** File atau subpath file di dalam storage */
function safeResolve(rel) {
  const root = getRoot();
  const decoded = decodeURIComponent(rel || "").replace(/\\/g, "/");
  const trimmed = decoded.replace(/^\/+|\/+$/g, "");
  if (!trimmed || trimmed === ".") return null;
  const cleaned = path.normalize(trimmed).replace(/^(\.\.(\/|\\|$))+/, "");
  if (!cleaned || cleaned === "." || cleaned.endsWith("/") || cleaned.endsWith("\\")) {
    return null;
  }
  const full = path.resolve(root, cleaned);
  const relToRoot = path.relative(root, full);
  if (!relToRoot || relToRoot.startsWith("..") || path.isAbsolute(relToRoot)) {
    return null;
  }
  return full;
}

function listDir(absDir) {
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  return entries
    .filter(
      (e) =>
        !e.name.startsWith(".") &&
        !e.name.endsWith(PART_SUFFIX) &&
        !e.name.endsWith(MANIFEST_SUFFIX) &&
        !e.name.includes(".upload-")
    )
    .map((e) => {
      const full = path.join(absDir, e.name);
      const st = fs.statSync(full);
      return {
        name: e.name,
        isDirectory: e.isDirectory(),
        size: e.isDirectory() ? null : st.size,
        modified: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });
}

function diskInfo() {
  try {
    const st = fs.statfsSync ? fs.statfsSync(getRoot()) : null;
    if (st && typeof st.bavail === "number") {
      return { free: st.bavail * st.bsize, total: st.blocks * st.bsize };
    }
  } catch (_) {}
  return null;
}

function serveStatic(req, res) {
  const urlPath = req.url.split("?")[0];
  let rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\//, "");
  let filePath = path.join(PUBLIC, rel);
  if (!filePath.startsWith(PUBLIC)) return send(res, 403, "Forbidden");
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    const routes = {
      "/admin": "admin.html",
      "/index-of": "index-of.html",
      "/browse": "index-of.html",
    };
    const key = urlPath.endsWith("/") ? urlPath.slice(0, -1) : urlPath;
    filePath = path.join(PUBLIC, routes[key] || "index.html");
  }
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
  };
  res.writeHead(200, {
    ...corsHeaders(),
    "Content-Type": types[ext] || "application/octet-stream",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    Pragma: "no-cache",
    Expires: "0",
  });
  fs.createReadStream(filePath).pipe(res);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 1e6) {
        reject(new Error("Body too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function cleanupUpload(entry, { abort = true } = {}) {
  if (!entry || entry.cleaned) return;
  entry.cleaned = true;
  if (abort) entry.aborted = true;
  try {
    entry.stream?.destroy();
  } catch (_) {}
  try {
    if (entry.tmp && fs.existsSync(entry.tmp)) fs.unlinkSync(entry.tmp);
  } catch (_) {}
  if (entry.id) activeUploads.delete(entry.id);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }

  if (pathname.startsWith("/api/")) {
    if (pathname === "/api/info" && req.method === "GET") {
      return send(res, 200, {
        name: "Intranet Drop",
        storage: getRoot(),
        defaultStorage: DEFAULT_STORAGE,
        port: getPort(),
        defaultPort: DEFAULT_PORT,
        passwordless: true,
        activeUploads: activeUploads.size,
        disk: diskInfo(),
      });
    }

    if (pathname === "/api/settings" && req.method === "GET") {
      return send(res, 200, {
        storage: getRoot(),
        defaultStorage: DEFAULT_STORAGE,
        port: getPort(),
        defaultPort: DEFAULT_PORT,
        host: HOST,
        configFile: CONFIG_PATH,
        passwordless: true,
        disk: diskInfo(),
      });
    }

    if (pathname === "/api/settings" && req.method === "POST") {
      const body = JSON.parse(await parseBody(req));
      try {
        const messages = [];
        let newPort = getPort();

        if (body.storage != null && body.storage !== "") {
          const next = validateStoragePath(body.storage);
          applyStorage(next);
          messages.push("Lokasi penyimpanan diperbarui.");
        }

        if (body.port != null && body.port !== "") {
          newPort = validatePortNumber(body.port);
          writeConfigFile({ storage: getRoot(), port: newPort });
          const oldPort = getPort();
          if (newPort !== oldPort) {
            await switchPort(newPort);
            messages.push(
              `Port diubah ${oldPort} → ${newPort}. Jalankan allow-firewall.bat lagi jika laptop lain tidak bisa akses.`
            );
          } else {
            messages.push("Port disimpan.");
          }
        } else if (body.storage != null) {
          writeConfigFile({ storage: getRoot(), port: getPort() });
        }

        if (!messages.length) {
          return send(res, 400, { error: "Tidak ada perubahan (isi storage atau port)" });
        }

        return send(res, 200, {
          ok: true,
          storage: getRoot(),
          port: getPort(),
          message: messages.join(" "),
        });
      } catch (e) {
        const msg = e.code === "EADDRINUSE"
          ? `Port ${body.port} sudah dipakai program lain`
          : e.message;
        return send(res, 400, { error: msg });
      }
    }

    if (pathname === "/api/list" && req.method === "GET") {
      const rel = url.searchParams.get("path") || "";
      const abs = resolveStorageDir(rel);
      if (!abs) return send(res, 400, { error: "Invalid path" });
      return send(res, 200, { path: rel, storage: getRoot(), entries: listDir(abs) });
    }

    if (pathname === "/api/download" && req.method === "GET") {
      const rel = url.searchParams.get("path") || "";
      const abs = safeResolve(rel);
      if (!abs || !fs.existsSync(abs)) return send(res, 404, { error: "Not found" });
      const st = fs.statSync(abs);
      if (st.isDirectory()) return send(res, 400, { error: "Cannot download folder" });
      const name = path.basename(abs);
      res.writeHead(200, {
        ...corsHeaders(),
        "Content-Type": "application/octet-stream",
        "Content-Length": st.size,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
        Connection: "close",
      });
      fs.createReadStream(abs).pipe(res);
      return;
    }

    if (pathname === "/api/mkdir" && req.method === "POST") {
      const body = JSON.parse(await parseBody(req));
      const abs = safeResolve(body.path);
      if (!abs) return send(res, 400, { error: "Invalid path" });
      fs.mkdirSync(abs, { recursive: false });
      return send(res, 201, { ok: true });
    }

    if (pathname === "/api/delete" && req.method === "POST") {
      const body = JSON.parse(await parseBody(req));
      const abs = safeResolve(body.path);
      const root = getRoot();
      if (!abs || abs === root) return send(res, 400, { error: "Invalid path" });
      if (!fs.existsSync(abs)) return send(res, 404, { error: "Not found" });
      const st = fs.statSync(abs);
      if (st.isDirectory()) fs.rmSync(abs, { recursive: true, force: true });
      else fs.unlinkSync(abs);
      return send(res, 200, { ok: true });
    }

    if (pathname === "/api/upload/begin" && req.method === "POST") {
      try {
        const body = JSON.parse(await parseBody(req));
        const info = beginChunkUpload({
          rel: body.path,
          size: Number(body.size),
          chunkSize: Number(body.chunkSize),
          fileKey: String(body.fileKey || ""),
        });
        return send(res, 200, info);
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }

    if (pathname === "/api/upload/chunk" && req.method === "PUT") {
      const id = url.searchParams.get("id") || "";
      const index = parseInt(url.searchParams.get("index"), 10);
      await writeUploadChunk(id, index, req, res);
      return;
    }

    if (pathname === "/api/upload/finish" && req.method === "POST") {
      try {
        const body = JSON.parse(await parseBody(req));
        return send(res, 200, finishChunkUpload(body.id));
      } catch (e) {
        return send(res, 400, { error: e.message, missing: e.missing });
      }
    }

    if (pathname === "/api/upload/status" && req.method === "GET") {
      const id = url.searchParams.get("id") || "";
      const entry = chunkUploads.get(id);
      if (!entry) return send(res, 404, { error: "not found" });
      const received = [];
      entry.manifest.received.forEach((v, i) => { if (v) received.push(i); });
      return send(res, 200, { received, chunkCount: entry.manifest.chunkCount });
    }

    // Upload satu-request (kompatibilitas / file kecil)
    if (
      pathname === "/api/upload" &&
      (req.method === "PUT" || req.method === "POST")
    ) {
      const rel = url.searchParams.get("path") || "";
      const uploadId = url.searchParams.get("id") || "";
      await handleFileUpload(req, res, rel, uploadId);
      return;
    }

    if (pathname === "/api/upload/abort" && req.method === "POST") {
      const body = JSON.parse(await parseBody(req));
      if (body.id) {
        const entry = activeUploads.get(body.id);
        if (entry) cleanupUpload(entry);
        abortChunkUpload(body.id);
      }
      return send(res, 200, { ok: true });
    }

    return send(res, 404, { error: "Not found" });
  }

  if (pathname.startsWith("/dl/") && req.method === "GET") {
    let rel = pathname.slice(4).replace(/^\//, "");
    try {
      rel = decodeURIComponent(rel);
    } catch {
      return send(res, 400, "Bad path");
    }
    const abs = safeResolve(rel);
    if (!abs || !fs.existsSync(abs)) return send(res, 404, "Not found");
    const st = fs.statSync(abs);
    if (st.isDirectory()) return send(res, 400, "Cannot download folder");
    const name = path.basename(abs);
    res.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Content-Length": st.size,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
    });
    fs.createReadStream(abs).pipe(res);
    return;
  }

  if (req.method === "GET" && !pathname.startsWith("/api")) {
    return serveStatic(req, res);
  }

  send(res, 404, "Not found");
});

server.requestTimeout = 0;
server.headersTimeout = 0;
server.timeout = 0;

function logStartup() {
  console.log("");
  console.log("  Intranet Drop — LAN file hub (passwordless)");
  console.log("  ───────────────────────────────────────────");
  console.log(`  Local:   http://127.0.0.1:${getPort()}`);
  console.log(`  Admin:   http://127.0.0.1:${getPort()}/admin`);
  console.log(`  Index:   http://127.0.0.1:${getPort()}/index-of`);
  console.log(`  Storage: ${getRoot()}`);
  console.log(`  Config:  ${CONFIG_PATH}`);
  console.log("");
  console.log("  Share on LAN: http://<IP-PC-ANDA>:" + getPort());
  console.log("");
}

function switchPort(newPort) {
  return new Promise((resolve, reject) => {
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }
    const onListenError = (e) => reject(e);
    server.close((err) => {
      if (err) return reject(err);
      server.once("error", onListenError);
      server.listen(newPort, HOST, () => {
        server.removeListener("error", onListenError);
        PORT = newPort;
        logStartup();
        resolve();
      });
    });
  });
}

function failStartup(err) {
  console.error("");
  console.error("  GAGAL memulai server:", err.message);
  if (err.code === "EADDRINUSE") {
    console.error(`  Port ${getPort()} sudah dipakai program lain.`);
    console.error("  Tutup proses lain atau ubah port di config.json /admin");
  }
  console.error("");
  console.error("  Tekan Enter untuk keluar...");
  try {
    process.stdin.setRawMode?.(false);
    process.stdin.resume();
    process.stdin.on("data", () => process.exit(1));
  } catch {
    setTimeout(() => process.exit(1), 30000);
  }
}

server.on("error", failStartup);

server.listen(PORT, HOST, () => {
  writeConfigFile({ storage: getRoot(), port: getPort() });
  logStartup();
});

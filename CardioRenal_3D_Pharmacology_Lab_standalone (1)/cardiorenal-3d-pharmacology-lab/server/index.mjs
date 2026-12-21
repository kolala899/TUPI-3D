// Minimal production server: serves the built app from dist/ and proxies the
// AI tutor to Google Gemini with the API key kept server-side.
//   GEMINI_API_KEY=...  [GEMINI_MODEL=gemini-flash-latest]  [PORT=8080]  npm start
// No dependencies beyond Node >= 20.
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "dist");
const PORT = Number(process.env.PORT || 8080);
const KEY = process.env.GEMINI_API_KEY || process.env.API_KEY || "";
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";
const MAX_BODY = 200_000; // bytes per request
const RATE = { windowMs: 60_000, max: Number(process.env.AI_RATE_PER_MIN || 20) };
const hits = new Map();

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2",
};

const textOf = (c) => (typeof c === "string" ? c : (c || []).map((b) => b.text || "").join("\n"));
const toGemini = (p) => ({
  ...(p.system ? { systemInstruction: { parts: [{ text: String(p.system) }] } } : {}),
  contents: (p.messages || []).slice(-50).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: textOf(m.content).slice(0, 100_000) }],
  })),
  generationConfig: { maxOutputTokens: Math.min(8192, Math.max(256, (Number(p.max_tokens) || 1024) * 2)), temperature: 0.6 },
});

function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < RATE.windowMs);
  arr.push(now); hits.set(ip, arr);
  return arr.length > RATE.max;
}

async function handleAI(req, res) {
  if (!KEY) { res.writeHead(503, { "Content-Type": "text/plain" }); return res.end("GEMINI_API_KEY is not set on the server."); }
  const ip = req.headers["x-forwarded-for"]?.toString().split(",")[0].trim() || req.socket.remoteAddress || "?";
  if (limited(ip)) { res.writeHead(429, { "Content-Type": "text/plain" }); return res.end("Too many AI requests; wait a minute."); }
  let body = "";
  for await (const c of req) { body += c; if (body.length > MAX_BODY) { res.writeHead(413); return res.end(); } }
  let p;
  try { p = JSON.parse(body); } catch { res.writeHead(400); return res.end("Bad JSON"); }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse`;
  const up = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY }, body: JSON.stringify(toGemini(p)) });
  if (!up.ok || !up.body) { res.writeHead(up.status || 502, { "Content-Type": "text/plain" }); return res.end((await up.text()).slice(0, 500)); }
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  const reader = up.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      try {
        const j = JSON.parse(line.slice(5));
        const t = (j.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("");
        if (t) res.write(`data: ${JSON.stringify({ text: t })}\n\n`);
      } catch { /* partial line */ }
    }
  }
  res.write("data: [DONE]\n\n");
  res.end();
}

async function serveStatic(req, res) {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  let file = join(ROOT, path);
  try { if ((await stat(file)).isDirectory()) file = join(file, "index.html"); } catch { file = join(ROOT, "index.html"); }
  try {
    const data = await readFile(file);
    res.writeHead(200, {
      "Content-Type": TYPES[extname(file)] || "application/octet-stream",
      "Cache-Control": file.endsWith("index.html") ? "no-cache" : "public, max-age=31536000, immutable",
    });
    res.end(data);
  } catch { res.writeHead(404); res.end("Not found: run `npm run build` first."); }
}

http.createServer((req, res) => {
  if (req.url?.startsWith("/api/ai")) {
    if (req.method !== "POST") { res.writeHead(405); return res.end(); }
    return handleAI(req, res).catch((e) => { try { res.writeHead(500); res.end(String(e?.message || e)); } catch { /* closed */ } });
  }
  if (req.url === "/healthz") { res.writeHead(200); return res.end("ok"); }
  return serveStatic(req, res);
}).listen(PORT, () =>
  console.log(`CardioRenal 3D Pharmacology Lab on http://localhost:${PORT}  (AI ${KEY ? "enabled, model " + MODEL : "disabled: set GEMINI_API_KEY"})`));

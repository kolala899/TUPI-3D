// AI tutor / scenario writer, standalone edition (Google Gemini).
//
// Keeps the original call shape (anthropicComplete / anthropicStream) so the
// app code is unchanged. Order of attempts:
//   1. POST /api/ai   — the bundled Node server (server/index.mjs) holds the key
//                        server-side. Use this for any public deployment.
//   2. Direct Gemini  — only if a key was injected at build time
//                        (GEMINI_API_KEY; this is what Google AI Studio's preview
//                        does). Never ship a build with a baked-in key publicly.
// If neither is available, the call throws and the UI shows "tutor unavailable";
// the simulator, 3D body, built-in cases and pharmacology window still work.
export interface AIMessage { role: "user" | "assistant"; content: string | Array<{ type: string; text?: string }> }
export interface AIParams { messages: AIMessage[]; system?: string; max_tokens?: number; model?: string; temperature?: number }
export interface AIResult { content: Array<{ type: "text"; text: string }> }

declare const __GEMINI_KEY__: string;
declare const __GEMINI_MODEL__: string;
const BUILD_KEY: string = typeof __GEMINI_KEY__ !== "undefined" ? __GEMINI_KEY__ : "";
const MODEL: string = (typeof __GEMINI_MODEL__ !== "undefined" && __GEMINI_MODEL__) || "gemini-flash-latest";

const textOf = (c: AIMessage["content"]) => typeof c === "string" ? c : c.map((b) => b.text ?? "").join("\n");

export function toGeminiBody(p: AIParams) {
  return {
    ...(p.system ? { systemInstruction: { parts: [{ text: p.system }] } } : {}),
    contents: p.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: textOf(m.content) }] })),
    generationConfig: { maxOutputTokens: Math.min(8192, Math.max(256, (p.max_tokens ?? 1024) * 2)), temperature: p.temperature ?? 0.6 },
  };
}

async function readSSE(res: Response, onChunk: (t: string) => void): Promise<string> {
  const reader = res.body!.getReader(); const dec = new TextDecoder();
  let buf = "", full = "";
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim(); if (!data || data === "[DONE]") continue;
      try {
        const j = JSON.parse(data);
        const t = j.text ?? (j.candidates?.[0]?.content?.parts ?? []).map((x: any) => x.text ?? "").join("");
        if (t) { full += t; onChunk(t); }
        if (j.error) throw new Error(j.error);
      } catch (e) { if (e instanceof Error && e.message && !e.message.startsWith("Unexpected")) throw e; }
    }
  }
  return full;
}

async function viaServer(p: AIParams, onChunk: (t: string) => void): Promise<string | null> {
  let res: Response;
  try { res = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) }); }
  catch { return null; }
  if (res.status === 404 || res.status === 405 || !res.headers.get("content-type")?.includes("event-stream")) {
    if (res.ok || res.status === 404 || res.status === 405) return null;
  }
  if (!res.ok) throw new Error(`AI server error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return readSSE(res, onChunk);
}

async function viaDirect(p: AIParams, onChunk: (t: string) => void): Promise<string> {
  if (!BUILD_KEY) throw new Error("AI is not configured. Run the bundled server with GEMINI_API_KEY set (see README).");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse&key=${encodeURIComponent(BUILD_KEY)}`;
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(toGeminiBody(p)) });
  if (!res.ok) throw new Error(`Gemini error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return readSSE(res, onChunk);
}

export async function anthropicStream(p: AIParams, onChunk: (t: string) => void): Promise<AIResult> {
  const s = await viaServer(p, onChunk);
  const text = s ?? await viaDirect(p, onChunk);
  return { content: [{ type: "text", text }] };
}
export async function anthropicComplete(p: AIParams): Promise<AIResult> {
  return anthropicStream(p, () => {});
}

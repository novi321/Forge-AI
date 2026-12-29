import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 10000;

app.use(cors());
app.use(express.json({ limit: "12mb" }));
app.use(express.static(path.join(__dirname, "public")));

const GEMINI_KEYS = (process.env.GEMINI_KEYS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const GROQ_API_KEY = (process.env.GROQ_API_KEY || "").trim();
const PIXABAY_API_KEY = (process.env.PIXABAY_API_KEY || "").trim();

let keyCursor = 0;
function nextGeminiKey() {
  if (!GEMINI_KEYS.length) return null;
  const k = GEMINI_KEYS[keyCursor % GEMINI_KEYS.length];
  keyCursor = (keyCursor + 1) % GEMINI_KEYS.length;
  return k;
}

function toGeminiContents(history = [], prompt = "", images = []) {
  const contents = [];
  for (const m of history.slice(-8)) {
    contents.push({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: String(m.text || "") }]
    });
  }
  const parts = [{ text: String(prompt || "") }];
  for (const img of images || []) {
    if (img?.data && img?.mimeType) {
      parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
    }
  }
  contents.push({ role: "user", parts });
  return contents;
}

async function callGeminiStream(apiKey, contents, signal) {
  const model = "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents }),
    signal
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    const err = new Error(`Gemini ${res.status}: ${errText.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return res;
}

async function callGroqFallback(history = [], prompt = "", signal) {
  if (!GROQ_API_KEY) throw new Error("Groq key not configured");
  const messages = [
    ...history.slice(-8).map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.text || "")
    })),
    { role: "user", content: String(prompt || "") }
  ];
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_API_KEY}`
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages,
      stream: true
    }),
    signal
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Groq ${res.status}: ${errText.slice(0, 200)}`);
  }
  return res;
}

app.post("/api/chat/stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  req.on("close", () => controller.abort());

  const { prompt = "", history = [], images = [], preferGroq = false } = req.body || {};
  const contents = toGeminiContents(history, prompt, images);

  const sendChunk = (delta) => res.write(`data: ${JSON.stringify({ delta })}\n\n`);

  try {
    let usedFallback = false;

    if (!preferGroq && GEMINI_KEYS.length) {
      const attempts = Math.min(GEMINI_KEYS.length, 7);
      for (let i = 0; i < attempts; i++) {
        const key = nextGeminiKey();
        try {
          const gRes = await callGeminiStream(key, contents, controller.signal);
          const reader = gRes.body.getReader();
          const decoder = new TextDecoder();
          let buf = "";
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split("\n");
            buf = lines.pop() || "";
            for (const line of lines) {
              if (!line.startsWith("data: ")) continue;
              const raw = line.slice(6).trim();
              if (!raw || raw === "[DONE]") continue;
              try {
                const json = JSON.parse(raw);
                const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
                if (text) sendChunk(text);
              } catch {}
            }
          }
          usedFallback = false;
          break;
        } catch (err) {
          if (i === attempts - 1) usedFallback = true;
        }
      }
    } else {
      usedFallback = true;
    }

    if (usedFallback) {
      const qRes = await callGroqFallback(history, prompt, controller.signal);
      const reader = qRes.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (raw === "[DONE]") continue;
          try {
            const json = JSON.parse(raw);
            const delta = json?.choices?.[0]?.delta?.content || "";
            if (delta) sendChunk(delta);
          } catch {}
        }
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: err.message || "Upstream error" })}\n\n`);
    res.end();
  } finally {
    clearTimeout(timeout);
  }
});

app.get("/api/media", async (req, res) => {
  if (!PIXABAY_API_KEY) return res.status(400).json({ error: "PIXABAY_API_KEY missing" });
  const q = String(req.query.q || "study").slice(0, 80);
  const url = `https://pixabay.com/api/?key=${encodeURIComponent(PIXABAY_API_KEY)}&q=${encodeURIComponent(q)}&image_type=photo&per_page=8&safesearch=true`;
  const r = await fetch(url);
  const data = await r.json();
  res.json(data);
});

app.get("/healthz", (_, res) => res.status(200).send("ok"));

app.listen(PORT, () => console.log(`Forge server listening on :${PORT}`));

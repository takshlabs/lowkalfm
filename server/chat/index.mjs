import { handleChat } from "./service.mjs";
import { createRoomStore } from "./sanity-store.mjs";

export async function serveChat(req, res, config = process.env, local = false) {
  const origin = config.VERCEL_ENV === "production" ? "https://lowkalfm.in" : (local ? "http://" : "https://") + req.headers.host;
  const token = config.LOWKAL_CHAT_WRITE_TOKEN || config.SANITY_API_WRITE_TOKEN;
  const project = config.NEXT_PUBLIC_SANITY_PROJECT_ID;
  const dataset = config.NEXT_PUBLIC_SANITY_DATASET || "production";
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 8192) { res.writeHead(413).end(); return; }
    chunks.push(chunk);
  }
  const request = new Request(origin + "/api/chat", {
    method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined
  });
  const response = await handleChat(request, {
    origin, secret: token && project ? token : undefined,
    address: String(req.headers["x-vercel-forwarded-for"] || req.socket.remoteAddress || "unknown").split(",")[0].trim(),
    store: createRoomStore({ project, dataset, token })
  });
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(await response.text());
}

export default function handler(req, res) { return serveChat(req, res); }

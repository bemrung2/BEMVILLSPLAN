#!/usr/bin/env node
/*
 * 내 컴퓨터에서 통째로 돌려 보기 — 화면과 API를 한 번에. 의존성은 @anthropic-ai/sdk 하나뿐이다.
 *
 *   node dev.js                         http://localhost:3000  (AI 키가 없으면 기본 단어장으로)
 *   ANTHROPIC_API_KEY=... node dev.js   진짜 AI로 채점
 *   SIM_MOCK=1 node dev.js              AI 흉내 — 'AI가 켜진 화면'만 시험할 때
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const PORT = Number(process.env.PORT) || 3000;

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  let rel = decodeURIComponent(url.pathname);
  if (rel.indexOf("..") >= 0) { res.statusCode = 400; return res.end(); }

  if (rel.indexOf("/api/") === 0) {
    const file = path.join(__dirname, rel + ".js");
    if (path.basename(file)[0] === "_" || !fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
    try { return await require(file)(req, res); }
    catch (e) { res.statusCode = 500; return res.end(String(e.stack || e)); }
  }

  if (rel === "/") rel = "/index.html";
  const file = path.join(__dirname, rel);
  const type = TYPES[path.extname(file)];
  if (!type || !/^\/(index\.html|app\.js|manifest\.webmanifest|(ui|sim|style|icons)\/[\w.-]+)$/.test(rel) || !fs.existsSync(file)) {
    res.statusCode = 404; return res.end("not found");
  }
  res.setHeader("content-type", type + (type.indexOf("image/") === 0 ? "" : "; charset=utf-8"));
  res.setHeader("cache-control", "no-store");
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log("BEMVILLSPLAN  http://localhost:" + PORT +
  (process.env.SIM_MOCK === "1" ? "  (AI 흉내)" : process.env.ANTHROPIC_API_KEY ? "  (AI 켜짐)" : "  (기본 단어장)")));

/* AI 유사도 — 숨긴 단어와 힌트가 얼마나 가까운지 Claude가 잰다. 문제와 봉투 단어도 여기서 낸다.
 *
 *   GET  /api/sim                      AI가 켜져 있나 { ok, ai, model }
 *   POST /api/sim { op: "score",   target, words[] }   → { scores: { 단어: 0–100 } }
 *   POST /api/sim { op: "problem", avoid[] }           → { problem: { w, a[], hints[{w,s}] } }
 *   POST /api/sim { op: "nearest", target, avoid[] }   → { nearest: { w, s } }  95%를 못 넘긴 단계의 공개
 *   POST /api/sim { op: "words",   n, avoid[] }        → { words[] }
 *
 * 켜는 법: Vercel 환경 변수 ANTHROPIC_API_KEY. 모델은 SIM_MODEL로 바꿀 수 있다(기본 claude-opus-5-5).
 * 키가 없으면 { ai: false }를 돌려주고, 화면은 기본 단어장으로 돌아간다.
 * SIM_MOCK=1이면 키 없이 흉내만 낸다 — 로컬에서 화면을 시험할 때만 쓴다(dev.js).
 *
 * 같은 짝은 같은 점수여야 한다. 이 함수가 살아 있는 동안은 메모리에 기억하고,
 * 브라우저도 한 번 받은 점수를 기억한다(sim/score.js). */
const { score: mockScore, problem: mockProblem, words: mockWords, nearest: mockNearest } = require("./_mock.js");

const MODEL = process.env.SIM_MODEL || "claude-opus-5-5";

/* 채점의 잣대. 바뀌지 않는 글이라 프롬프트 캐시에 얹는다 — 날짜 같은 바뀌는 값을 넣지 않는다. */
const SYSTEM = `너는 한국어 단어 게임 'AI 유사도'의 채점관이자 출제자다. 넷플릭스 '데블스 플랜' 시즌 3의 '히든 워드'를 옮긴 게임이다.
게임: 출제자가 숨긴 단어를 정하고 힌트 단어(한글 명사)를 낸다. 힌트마다 숨긴 단어와의 유사도(0–100, 소수 한 자리)가 공개되고, 다른 사람들은 그 숫자를 보고 숨긴 단어를 맞힌다.
95 이상인 힌트가 나오면 그 단계의 힌트가 끝난다. 10개 안에 95를 넘지 못하면 숨긴 단어와 가장 유사한 단어가 대신 공개된다 — 그래서 출제자는 95를 넘기되 가장 헷갈리는 말로 넘기려 한다.

## 유사도 잣대 (0–100, 소수 한 자리)
단어 임베딩 언어 모델이 재는 '가까움'처럼 매긴다. 뜻이 같은 말만 높은 것이 아니다. 같은 틀에 들어가는 말(같은 갈래의 이웃, 맞선 짝)도 아주 높다. 같은 문장에 자주 함께 나올 뿐인 말은 생각보다 낮다.
- 95–99.9: 숨긴 단어와 가장 가까운 열 남짓한 말.
  · 같은 뜻 · 거의 같은 말 (가장 높다, 97–99.9): 바다–해양 98.6, 책–도서 98.2, 결혼–혼인 98.0, 친구–벗 97.9
  · 같은 갈래의 이웃 (95–96.5): 고양이–강아지 95.6, 커피–홍차 95.2, 축구–야구 95.4, 라면–국수 95.6, 바다–호수 95.2
  · 맞선 짝 (95–96): 전쟁–평화 95.2, 겨울–여름 95.6, 불–물 95.2, 달–해 95.4
  · 다른 뜻 (95–95.5): 사과–사죄 95.1, 꿈–희망 95.4
  · 대표적인 부분 · 바로 붙은 말 (95.5–97): 바다–파도 96.3, 피아노–건반 96.0, 열쇠–자물쇠 96.1
- 90–94.9: 아주 가까운 말. 바다–바닷가 93.0, 사랑–연인 90.4, 기차–선로 93.4
- 80–89.9: 같은 장면에 떠오르는 말. 바다–수평선 88.3, 바다–갯벌 85.4, 커피–카페 89.4
- 65–79.9: 한 단계 건너 이어지는 말. 바다–고래 75.5, 바다–소금 71.1, 커피–아침 64.9
- 45–64.9: 느슨한 연상. 바다–휴가 63.5, 바다–하늘 61.9, 사랑–노래 56.4
- 0–44.9: 거의 상관없는 말. 바다–연필 21.3, 사랑–계산기 12.8
- 숨긴 단어에 뜻이 여럿이면 가장 흔한 뜻이 기준이고, 다른 뜻과 맞는 힌트도 95 안팎을 줄 수 있다.
- 숨긴 단어가 그대로 들어간 합성어는 뜻에 따라 매긴다. 예) 사랑–첫사랑 93.1
- 명사가 아니거나 뜻을 알 수 없는 글자는 0.
- 같은 짝에는 언제나 같은 점수를 준다. 소수 한 자리까지만 적는다.

## 출제 규칙
- 숨긴 단어는 누구나 아는 한국어 일상 명사(한글 1–4글자). 고유명사 · 외래어 상표 · 너무 전문적인 말 · 불쾌한 말은 쓰지 않는다.
- 힌트 단어도 한글 명사만. 숨긴 단어가 그대로 들어간 말은 힌트 목록에 넣지 않는다.
- 같은 답으로 칠 말(별칭)은 정말 같은 대상을 가리키는 말만 적는다(휴대폰: 핸드폰 · 휴대전화).`;

const SCORE_SCHEMA = {
  type: "object",
  properties: {
    scores: {
      type: "array",
      items: {
        type: "object",
        properties: { word: { type: "string" }, score: { type: "number" } },
        required: ["word", "score"],
        additionalProperties: false
      }
    }
  },
  required: ["scores"],
  additionalProperties: false
};

const PROBLEM_SCHEMA = {
  type: "object",
  properties: {
    word: { type: "string" },
    aliases: { type: "array", items: { type: "string" } },
    hints: SCORE_SCHEMA.properties.scores
  },
  required: ["word", "aliases", "hints"],
  additionalProperties: false
};

const NEAREST_SCHEMA = {
  type: "object",
  properties: { word: { type: "string" }, score: { type: "number" } },
  required: ["word", "score"],
  additionalProperties: false
};

const WORDS_SCHEMA = {
  type: "object",
  properties: { words: { type: "array", items: { type: "string" } } },
  required: ["words"],
  additionalProperties: false
};

/* ---------- 들어오는 것 다듬기 ---------- */
const HANGUL = /^[가-힣]{1,12}$/;
function clean(w){ return String(w == null ? "" : w).normalize("NFC").replace(/\s+/g, "").trim(); }
function cleanList(list, max){
  const out = [];
  (Array.isArray(list) ? list : []).forEach((w) => {
    const c = clean(w);
    if (HANGUL.test(c) && out.indexOf(c) < 0 && out.length < max) out.push(c);
  });
  return out;
}
/* 소수 한 자리 */
function clamp(n){ return Math.max(0, Math.min(100, Math.round((Number(n) || 0) * 10) / 10)); }

/* ---------- 같은 짝은 같은 점수 ---------- */
const memo = new Map();
function remember(target, word, s){
  if (memo.size > 20000) memo.delete(memo.keys().next().value);
  memo.set(target + "|" + word, s);
}

/* ---------- 지나치게 자주 부르는 곳 막기 (함수 하나의 메모리 안에서만) ---------- */
const hits = new Map();
function tooMany(req){
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.delete(hits.keys().next().value);
  return list.length > 40;
}

/* ---------- Claude ---------- */
let client = null;
function claude(){
  if (client) return client;
  const sdk = require("@anthropic-ai/sdk");
  const Anthropic = sdk.Anthropic || sdk.default || sdk;
  client = new Anthropic();
  return client;
}

async function ask(task, schema, maxTokens){
  const Anthropic = require("@anthropic-ai/sdk").Anthropic;
  let msg;
  try {
    msg = await claude().beta.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      /* 거절되면 서버가 알맞은 모델로 다시 돌린다 */
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: task }]
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error("AI 키가 올바르지 않습니다.");
    if (e instanceof Anthropic.RateLimitError) throw new Error("AI가 잠시 바쁩니다. 조금 뒤에 다시 해 주세요.");
    if (e instanceof Anthropic.APIError) throw new Error("AI가 답하지 못했습니다 (" + e.status + ").");
    throw e;
  }
  if (msg.stop_reason === "refusal") throw new Error("AI가 이 단어는 다루지 않습니다.");
  if (msg.stop_reason === "max_tokens") throw new Error("AI의 답이 너무 길어 끊겼습니다.");
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text);
}

async function score(target, words){
  const out = {};
  const need = [];
  words.forEach((w) => {
    if (w === target){ out[w] = 100; return; }
    const m = memo.get(target + "|" + w);
    if (m != null) out[w] = m; else need.push(w);
  });
  if (!need.length) return out;
  const got = await ask(
    `숨긴 단어: ${target}\n아래 단어들 각각과 숨긴 단어의 유사도를 잣대대로 매겨라. 받은 단어를 그대로 word에 적는다.\n` +
    need.map((w) => "- " + w).join("\n"),
    SCORE_SCHEMA, 2000
  );
  (got.scores || []).forEach((r) => {
    const w = clean(r.word);
    if (need.indexOf(w) < 0) return;
    out[w] = clamp(r.score);
    remember(target, w, out[w]);
  });
  return out;
}

async function problem(avoid){
  const got = await ask(
    "새 문제를 하나 내라.\n" +
    (avoid.length ? "다음 단어는 숨긴 단어로 쓰지 마라: " + avoid.join(", ") + "\n" : "") +
    "힌트는 정확히 26개. 출제자가 단계마다 하나씩 95를 넘길 수 있어야 한다. 유사도가 이렇게 퍼지게: " +
    "95–99.9 다섯 개(같은 뜻 한두 개, 그리고 이웃 · 맞선 짝 · 다른 뜻처럼 답이 여럿 떠오르는 헷갈리는 말 서너 개), " +
    "90–94.9 네 개, 80–89.9 다섯 개, 65–79.9 여섯 개, 45–64.9 여섯 개. " +
    "힌트끼리 겹치지 않게, 맞히는 사람이 단계별로 좁혀 갈 수 있게 다양한 방향(종류 · 장면 · 쓰임 · 느낌)에서 고른다.",
    PROBLEM_SCHEMA, 6000
  );
  const w = clean(got.word);
  if (!HANGUL.test(w)) throw new Error("AI가 낸 문제가 올바르지 않습니다.");
  const seen = {};
  const hints = [];
  (got.hints || []).forEach((h) => {
    const hw = clean(h.word);
    if (!HANGUL.test(hw) || seen[hw] || hw === w) return;
    seen[hw] = true;
    const s = clamp(h.score);
    hints.push({ w: hw, s });
    remember(w, hw, s);
  });
  hints.sort((a, b) => b.s - a.s);
  return { w, a: cleanList(got.aliases, 4).filter((x) => x !== w), hints };
}

/* 95를 넘지 못한 단계에서 공개할 '숨긴 단어와 가장 가까운 말' */
async function nearest(target, avoid){
  const got = await ask(
    `숨긴 단어: ${target}\n이 단어와 유사도가 가장 높은 한글 명사 하나를 골라 그 유사도와 함께 적어라. ` +
    "숨긴 단어 자신, 같은 답으로 칠 말, 숨긴 단어가 그대로 들어간 말은 뺀다." +
    (avoid.length ? " 다음 단어도 뺀다: " + avoid.join(", ") : ""),
    NEAREST_SCHEMA, 800
  );
  const w = clean(got.word);
  if (!HANGUL.test(w) || w === target || w.indexOf(target) >= 0 || avoid.indexOf(w) >= 0) throw new Error("AI가 가장 가까운 말을 고르지 못했습니다.");
  const m = memo.get(target + "|" + w);
  const s = m != null ? m : clamp(got.score);
  remember(target, w, s);
  return { w, s };
}

async function words(n, avoid){
  const got = await ask(
    `숨긴 단어로 쓸 일상 명사 ${n}개를 골라라. 서로 다른 분야에서(사물 · 자연 · 장소 · 음식 · 사람 · 감정 · 개념이 섞이게), ` +
    "힌트로 돌려 말하기 좋은 말로. " + (avoid.length ? "다음 단어는 빼라: " + avoid.join(", ") : ""),
    WORDS_SCHEMA, 1500
  );
  return cleanList(got.words, n + 10).filter((w) => avoid.indexOf(w) < 0).slice(0, n);
}

/* ---------- 문 ---------- */
function send(res, code, body){
  res.statusCode = code;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

async function readBody(req){
  if (req.body) return typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

module.exports = async function handler(req, res){
  const mock = process.env.SIM_MOCK === "1";
  const live = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

  if (req.method === "GET"){
    return send(res, 200, {
      ok: true,
      ai: live || mock,
      model: live ? MODEL : (mock ? "mock" : ""),
      why: live || mock ? "" : "AI 키(ANTHROPIC_API_KEY)가 설정되지 않았습니다."
    });
  }
  if (req.method !== "POST") return send(res, 405, { ok: false, error: "GET이나 POST로 불러 주세요." });
  if (!live && !mock) return send(res, 503, { ok: false, error: "AI 키가 설정되지 않았습니다." });
  if (tooMany(req)) return send(res, 429, { ok: false, error: "너무 자주 불렀습니다. 잠시 뒤에 다시 해 주세요." });

  let body;
  try { body = await readBody(req); } catch (e) { return send(res, 400, { ok: false, error: "본문을 읽지 못했습니다." }); }

  try {
    if (body.op === "score"){
      const target = clean(body.target);
      const list = cleanList(body.words, 12);
      if (!HANGUL.test(target) || !list.length) return send(res, 400, { ok: false, error: "숨긴 단어와 힌트를 한글로 보내 주세요." });
      const scores = mock ? mockScore(target, list) : await score(target, list);
      return send(res, 200, { ok: true, scores });
    }
    if (body.op === "problem"){
      const avoid = cleanList(body.avoid, 80);
      return send(res, 200, { ok: true, problem: mock ? mockProblem(avoid) : await problem(avoid) });
    }
    if (body.op === "nearest"){
      const target = clean(body.target);
      const avoid = cleanList(body.avoid, 60);
      if (!HANGUL.test(target)) return send(res, 400, { ok: false, error: "숨긴 단어를 한글로 보내 주세요." });
      return send(res, 200, { ok: true, nearest: mock ? mockNearest(target, avoid) : await nearest(target, avoid) });
    }
    if (body.op === "words"){
      const n = Math.max(1, Math.min(40, Number(body.n) || 5));
      const avoid = cleanList(body.avoid, 120);
      return send(res, 200, { ok: true, words: mock ? mockWords(n, avoid) : await words(n, avoid) });
    }
    return send(res, 400, { ok: false, error: "알 수 없는 요청입니다." });
  } catch (e) {
    /* 서버가 말한 까닭을 그대로 화면에 띄운다 — 뭉뚱그리면 아무도 고칠 수 없다 */
    return send(res, 502, { ok: false, error: e && e.message ? e.message : "AI가 답하지 못했습니다." });
  }
};

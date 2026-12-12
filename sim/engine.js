/* AI 유사도 게임의 규칙. 화면을 모른다 — 숫자와 판정만 다룬다.
 *
 * 한 판의 모양 (방송의 '히든 워드'와 같은 뼈대):
 *   · 라운드 2개. 라운드마다 모든 플레이어가 한 번씩 출제자가 된다. 2라운드는 승점이 두 배다.
 *   · 각자 봉투에서 단어 5개를 받아 하나를 숨긴 단어로 고른다(2라운드는 남은 4개에서).
 *   · 출제자의 차례는 최대 3단계. 한 단계에 힌트(한글 명사)를 10개까지 낸다.
 *     힌트마다 숨긴 단어와의 유사도가 공개되고, 95% 이상이 나오면 그 단계의 힌트는 바로 끝난다.
 *     95%를 넘지 못한 채 끝나면(힌트 10개 · 시간 끝) AI가 숨긴 단어와 가장 유사한 말을 대신 공개한다.
 *     그 말은 거의 정답이나 다름없다 — 그래서 출제자는 어떻게든 95%를 넘기되, 가장 헷갈리는 말로 넘기려 한다.
 *   · 단계가 끝나면 출제자를 뺀 모두가 한 번씩 답한다(피스 하나로 한 번 더).
 *     맞힌 사람은 저마다 1점(2라운드 2점)을 얻고 출제자의 차례가 끝난다.
 *     아무도 못 맞히면 출제자가 단계만큼(1 · 2 · 3점, 2라운드는 2 · 4 · 6점) 얻고 다음 단계로.
 */
import { bank } from "./words.js";

export var RULES = {
  rounds: 2,
  stages: 3,
  maxHints: 10,
  cut: 95,
  minutes: 15,
  envelope: 5,
  minPlayers: 2,
  maxPlayers: 8
};

export function mult(round){ return round >= 2 ? 2 : 1; }
/* 아무도 못 맞혔을 때 출제자가 얻는 점수 */
export function setterPoints(stage, round){ return stage * mult(round); }
/* 맞힌 사람 한 명이 얻는 점수 */
export function guessPoints(round){ return mult(round); }

/* 띄어쓰기 · 문장 부호는 답을 가르지 않는다 */
export function norm(s){
  return String(s == null ? "" : s).normalize("NFC").replace(/[\s.,!?~'"`·:;\-_()[\]{}]/g, "").toLowerCase();
}

export function isAnswer(problem, guess){
  var g = norm(guess);
  if (!g) return false;
  if (g === norm(problem.w)) return true;
  return (problem.a || []).some(function(x){ return norm(x) === g; });
}

/* 힌트로 낼 수 있는 말인가. 안 되면 그 까닭을, 되면 빈 글자를 돌려준다. */
export function hintProblem(problem, word, used){
  var w = norm(word);
  if (!w) return "힌트를 적어 주세요.";
  if (!/^[가-힣]+$/.test(w)) return "힌트는 한글 명사만 낼 수 있습니다.";
  if (w.length > 12) return "힌트가 너무 깁니다.";
  if (isAnswer(problem, w)) return "숨긴 단어는 힌트로 낼 수 없습니다.";
  if (w.indexOf(norm(problem.w)) >= 0) return "숨긴 단어가 들어간 말은 힌트로 낼 수 없습니다.";
  if ((used || []).some(function(h){ return norm(h.w) === w; })) return "이미 낸 힌트입니다.";
  return "";
}

/* 유사도의 온도 — 화면의 색이 여기서 정해진다 */
export function heat(s){
  if (s == null) return "none";
  if (s >= RULES.cut) return "hit";
  if (s >= 90) return "hot";
  if (s >= 80) return "warm";
  if (s >= 65) return "mild";
  return "cold";
}

/* 유사도는 소수 한 자리 — 방송처럼 96.5%. 같은 짝은 언제나 같은 값이어야 하므로 여기서만 반올림한다. */
export function round1(n){
  var v = Math.round(Number(n) * 10) / 10;
  return Math.max(0, Math.min(100, isFinite(v) ? v : 0));
}

export function topOf(hints){
  var best = null;
  (hints || []).forEach(function(h){ if (h.s != null && (!best || h.s > best.s)) best = h; });
  return best;
}

function shuffle(list, rnd){
  var a = list.slice();
  for (var i = a.length - 1; i > 0; i--){
    var j = Math.floor((rnd || Math.random)() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
export { shuffle };

/* ---------- 혼자 풀기: AI 출제자가 단계마다 낼 힌트 ----------
   AI는 좋은 출제자처럼 둔다. 단계마다 몇 개를 돌려 말하며 떠보다가 95%를 넘는 말로 단계를 끝낸다 —
   95%를 못 넘기면 가장 가까운 말이 공개되어 버리기 때문이다. 95%를 넘는 말은 헷갈리는 것부터 쓴다:
   1단계는 이웃 · 맞선 짝 · 다른 뜻처럼 여러 답이 떠오르는 95%, 3단계로 갈수록 뜻이 같은 95%.
   떠보는 힌트도 단계마다 가까워진다. 95%를 넘는 말이 바닥나면 규칙대로 가장 가까운 말이 공개된다. */
var PROBE = [
  { lo: 45, hi: 85, n: [3, 4] },   /* 1단계: 멀찍이 */
  { lo: 75, hi: 92, n: [2, 3] },   /* 2단계: 한 장면 */
  { lo: 86, hi: 95, n: [1, 2] }    /* 3단계: 바로 옆 */
];

export function usableHints(problem){
  var key = norm(problem.w);
  return problem.hints.filter(function(h){
    var w = norm(h.w);
    return w && w.indexOf(key) < 0 && !isAnswer(problem, w);
  });
}

/* 아직 안 쓴 95% 이상 — 헷갈리는 것(낮은 것)부터 */
function hitsLeft(pool){
  return pool.filter(function(h){ return h.s >= RULES.cut; }).sort(function(a, b){ return a.s - b.s; });
}

/* 한 단계의 계획: [떠보는 힌트들…, 95%를 넘는 힌트] · 넘는 말이 없으면 떠보는 힌트만(뒤에 공개가 붙는다) */
export function stagePlan(problem, stage, used){
  var taken = {};
  (used || []).forEach(function(h){ taken[norm(h.w)] = true; });
  var pool = usableHints(problem).filter(function(h){ return !taken[norm(h.w)]; });
  var hits = hitsLeft(pool);
  /* 1단계는 가장 헷갈리는 것, 3단계는 남은 것 중 가장 뻔한 것, 그 사이는 고르게 */
  var at = Math.round((hits.length - 1) * (Math.min(stage, RULES.stages) - 1) / (RULES.stages - 1));
  var hit = hits.length ? hits[at] : null;
  var band = PROBE[Math.min(stage, 3) - 1];
  var n = band.n[0] + Math.floor(Math.random() * (band.n[1] - band.n[0] + 1));
  var soft = pool.filter(function(h){ return h.s < RULES.cut; });
  var inBand = shuffle(soft.filter(function(h){ return h.s >= band.lo && h.s < band.hi; }));
  var probe = inBand.slice(0, hit ? n : Math.max(n, 5));
  if (probe.length < n){
    var more = shuffle(soft.filter(function(h){ return probe.indexOf(h) < 0 && h.s < band.lo; }));
    probe = probe.concat(more.slice(0, n - probe.length));
  }
  /* 떠볼수록 조금씩 다가가는 모양으로 */
  probe.sort(function(a, b){ return a.s - b.s; });
  return hit ? probe.concat([hit]) : probe;
}

/* 95%를 못 넘긴 단계에서 AI가 공개하는 '가장 가까운 말' — 단어장에서. 이미 나온 말 · 숨긴 단어가 들어간 말은 빼고. */
export function nearestFromList(problem, used){
  var taken = {};
  (used || []).forEach(function(h){ taken[norm(h.w)] = true; });
  var pool = usableHints(problem).filter(function(h){ return !taken[norm(h.w)]; });
  return topOf(pool);
}

/* ---------- 기본 단어장에서 문제 고르기 ---------- */
export function pickProblems(n, avoid){
  var skip = {};
  (avoid || []).forEach(function(w){ skip[w] = true; });
  var list = bank();
  var fresh = shuffle(list.filter(function(p){ return !skip[p.w]; }));
  if (fresh.length < n) fresh = fresh.concat(shuffle(list.filter(function(p){ return skip[p.w]; })));
  return fresh.slice(0, n);
}

/* 봉투 — 플레이어마다 서로 겹치지 않는 단어 5개 */
export function dealEnvelopes(count, words){
  var pool = shuffle(words);
  var out = [];
  for (var i = 0; i < count; i++) out.push(pool.slice(i * RULES.envelope, (i + 1) * RULES.envelope));
  return out;
}

/* 받침이 있으면 앞, 없으면 뒤 — '바다를' · '사랑을' */
export function josa(word, withB, without){
  var c = String(word).trim().slice(-1).charCodeAt(0) - 0xAC00;
  if (!(c >= 0 && c < 11172)) return withB + "(" + without + ")";
  return c % 28 ? withB : without;
}

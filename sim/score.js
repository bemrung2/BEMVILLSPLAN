/* 유사도는 어디서 오나.
 *
 *   1. 같은 말이면 100.
 *   2. 서버의 AI(api/sim.js)가 닿으면 AI가 잰다 — 같은 짝은 이 기기가 기억해서 다시 묻지 않는다.
 *      한 번 매긴 점수가 판마다 달라지면 안 되기 때문이다.
 *   3. AI가 닿지 않으면 기본 단어장(words.js)에 적힌 점수를 쓴다.
 *   4. 그것도 없으면 모른다(null) — 지어내지 않는다. 화면은 "잴 수 없음"이라고 말한다.
 *
 * 혼자 풀기의 기본 문제는 힌트가 단어장에서 오므로, 오답의 유사도만 여기서 묻는다. */
import { bankEntry } from "./words.js";
import { norm, isAnswer, round1, nearestFromList } from "./engine.js";

var KEY = "bvp.sim.v2";   /* v2: 소수 한 자리 · 새 잣대 (v1의 정수 점수는 버린다) */
var mem = null;
function cache(){
  if (mem) return mem;
  try{ mem = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; }catch(e){ mem = {}; }
  return mem;
}
function save(){
  try{
    var keys = Object.keys(mem);
    /* 너무 커지면 오래된 절반을 덜어 낸다 */
    if (keys.length > 4000) keys.slice(0, 2000).forEach(function(k){ delete mem[k]; });
    localStorage.setItem(KEY, JSON.stringify(mem));
  }catch(e){ /* 사생활 보호 모드 */ }
}
function pairKey(a, b){ return norm(a) + "|" + norm(b); }

async function call(body, ms){
  var ctl = typeof AbortController === "function" ? new AbortController() : null;
  var timer = ctl ? setTimeout(function(){ ctl.abort(); }, ms || 20000) : null;
  try{
    var res = await fetch("api/sim", {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: ctl ? ctl.signal : undefined
    });
    var data = await res.json().catch(function(){ return null; });
    if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
    return data;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export var Sim = {
  /* null: 아직 모름 · true: AI가 잰다 · false: 단어장만 */
  online: null,
  model: "",
  why: "",
  listeners: [],

  onChange(fn){ this.listeners.push(fn); },
  set(v, why){
    var was = this.online;
    this.online = v;
    this.why = why || "";
    if (was !== v) this.listeners.forEach(function(fn){ try{ fn(v); }catch(e){} });
  },

  async check(){
    try{
      var d = await call(null, 6000);
      this.model = d.model || "";
      this.set(!!d.ai, d.ai ? "" : (d.why || "AI 키가 설정되지 않았습니다."));
    }catch(e){
      this.set(false, "AI 서버에 닿지 않습니다.");
    }
    return this.online;
  },

  known(target, word){
    var c = cache()[pairKey(target, word)];
    if (c != null) return c;
    var e = bankEntry(target);
    if (!e) return null;
    var w = norm(word);
    for (var i = 0; i < e.hints.length; i++) if (norm(e.hints[i].w) === w) return e.hints[i].s;
    return null;
  },

  /* problem: { w, a } · words: [단어] → { 단어: 점수 | null } */
  async score(problem, words){
    var out = {}, ask = [];
    var c = cache();
    words.forEach(function(w){
      if (isAnswer(problem, w)){ out[w] = 100; return; }
      var hit = c[pairKey(problem.w, w)];
      if (hit != null){ out[w] = hit; return; }
      ask.push(w);
    });
    if (ask.length && this.online !== false){
      try{
        var d = await call({ op: "score", target: problem.w, words: ask });
        ask.forEach(function(w){
          var s = d.scores ? d.scores[w] : null;
          if (typeof s === "number"){ s = round1(s); out[w] = s; c[pairKey(problem.w, w)] = s; }
        });
        save();
        if (this.online !== true) this.set(true);
      }catch(e){
        this.set(false, "AI 서버에 닿지 않습니다.");
      }
    }
    var self = this;
    words.forEach(function(w){ if (!(w in out)) out[w] = self.known(problem.w, w); });
    return out;
  },

  /* AI가 새 문제를 낸다: { w, a, hints:[{w,s}] } — 안 되면 null */
  async problem(avoid){
    if (this.online === false) return null;
    try{
      var d = await call({ op: "problem", avoid: (avoid || []).slice(-60) }, 45000);
      var p = d.problem;
      if (!p || !p.w || !p.hints || p.hints.length < 12) return null;
      var c = cache();
      p.hints.forEach(function(h){ h.s = round1(h.s); c[pairKey(p.w, h.w)] = h.s; });
      save();
      p.src = "ai";
      return p;
    }catch(e){
      return null;
    }
  },

  /* 95%를 넘지 못한 단계에서 공개할 '숨긴 단어와 가장 가까운 말' → { w, s } | null
     AI가 닿으면 AI가 고르고, 아니면 단어장(또는 AI가 낸 문제의 힌트 목록)에서 가장 높은 말. */
  async nearest(problem, used){
    var skip = (used || []).map(function(h){ return h.w; });
    if (this.online !== false){
      try{
        var d = await call({ op: "nearest", target: problem.w, avoid: skip.slice(-40) });
        var n = d.nearest;
        if (n && n.w && typeof n.s === "number" && !isAnswer(problem, n.w) && norm(n.w).indexOf(norm(problem.w)) < 0 &&
            skip.map(norm).indexOf(norm(n.w)) < 0){
          n.s = round1(n.s);
          cache()[pairKey(problem.w, n.w)] = n.s;
          save();
          return { w: n.w, s: n.s };
        }
      }catch(e){ /* 단어장으로 */ }
    }
    var list = problem.hints && problem.hints.length ? problem : bankEntry(problem.w);
    return list ? nearestFromList(list, used) : null;
  },

  /* AI가 봉투에 넣을 단어를 고른다 — 안 되면 null */
  async words(n, avoid){
    if (this.online === false) return null;
    try{
      var d = await call({ op: "words", n: n, avoid: (avoid || []).slice(-80) }, 30000);
      return Array.isArray(d.words) && d.words.length >= n ? d.words.slice(0, n) : null;
    }catch(e){
      return null;
    }
  }
};

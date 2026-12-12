/* SIM_MOCK=1일 때 AI 대신 대답하는 흉내. 로컬에서 'AI가 켜진 화면'을 시험할 때만 쓴다 — 배포에서는 켜지 않는다.
 * 점수는 기본 단어장(sim/words.js)에 있으면 그것, 없으면 두 단어의 글자로 정해지는 고정된 값이다(뜻과는 상관없다). */
const fs = require("fs");
const path = require("path");

let entries = null;
function bank(){
  if (entries) return entries;
  const src = fs.readFileSync(path.join(__dirname, "..", "sim", "words.js"), "utf8");
  entries = [];
  const re = /\{ w: "([^"]+)",(?: a: \[([^\]]*)\],)? h: "([^"]+)" \}/g;
  let m;
  while ((m = re.exec(src))){
    const hints = m[3].split(",").map((p) => {
      const i = p.lastIndexOf(" ");
      return { w: p.slice(0, i).trim(), s: Number(p.slice(i + 1)) };
    });
    const a = m[2] ? m[2].split(",").map((x) => x.replace(/"/g, "").trim()).filter(Boolean) : [];
    entries.push({ w: m[1], a, hints });
  }
  return entries;
}

function fake(a, b){
  let h = 7;
  const s = a + "|" + b;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  let shared = 0;
  for (const ch of new Set(a)) if (b.indexOf(ch) >= 0) shared++;
  return Math.min(92, 8 + (h % 40) + shared * 18);
}

exports.score = function(target, words){
  const e = bank().find((x) => x.w === target);
  const out = {};
  words.forEach((w) => {
    if (w === target || (e && e.a.indexOf(w) >= 0)){ out[w] = 100; return; }
    const hit = e && e.hints.find((h) => h.w === w);
    out[w] = hit ? hit.s : fake(target, w);
  });
  return out;
};

exports.problem = function(avoid){
  const list = bank().filter((x) => avoid.indexOf(x.w) < 0);
  const e = (list.length ? list : bank())[Math.floor(Math.random() * (list.length || bank().length))];
  return { w: e.w, a: e.a, hints: e.hints.slice().sort((x, y) => y.s - x.s) };
};

exports.words = function(n, avoid){
  const pool = bank().map((x) => x.w).filter((w) => avoid.indexOf(w) < 0).sort(() => Math.random() - 0.5);
  return pool.slice(0, n);
};

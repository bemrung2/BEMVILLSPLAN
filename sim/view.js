/* 여러 화면이 같이 쓰는 조각 — 머리 줄, 단계 표시, 힌트 판, 차례 넘기기, 규칙. */
import { el, esc, icon, ripple } from "../ui/dom.js";
import { sheetShell, showOverlay } from "../ui/sheet.js";
import { RULES, heat, setterPoints, guessPoints, topOf } from "./engine.js";

/* 플레이어의 색 — 토큰에서만 온다. 이웃한 자리끼리 비슷한 색이 붙지 않게 늘어놓았다. */
export var PLAYER_TONES = ["--c-air", "--c-food", "--c-stay", "--c-shop", "--c-free", "--c-sight", "--brand-2", "--c-move"];
export function tone(i){ return "var(" + PLAYER_TONES[i % PLAYER_TONES.length] + ")"; }

export function avatar(name, i, size){
  var ch = String(name || "?").trim().charAt(0) || "?";
  return '<span class="avatar' + (size ? " " + size : "") + '" style="--p:' + tone(i) + '" aria-hidden="true">' + esc(ch) + '</span>';
}

/* 게임 화면의 머리. 왼쪽 단추 하나, 가운데 지금 어디인지, 오른쪽에 점수 같은 것. */
export function playTop(opts){
  var top = el('<header class="play-top">' +
    '<button class="icon-btn play-x" type="button" aria-label="' + esc(opts.leftLabel || "그만하기") + '">' + icon(opts.leftIcon || "x") + '</button>' +
    '<div class="play-where"><b></b><small></small></div>' +
    '<div class="play-right"></div>' +
  '</header>');
  top.querySelector("b").textContent = opts.title || "";
  var small = top.querySelector("small");
  if (opts.sub) small.innerHTML = opts.sub; else small.remove();
  if (opts.right) top.querySelector(".play-right").appendChild(opts.right);
  ripple(top.querySelector(".play-x"), opts.onLeft);
  return top;
}

/* 단계 셋. 지난 단계 · 지금 단계 · 남은 단계가 한눈에 — 그 단계에서 못 맞히면 출제자가 얻는 점수가 함께 적힌다. */
export function stepper(stage, round, setterName, done){
  var wrap = el('<ol class="stepper" aria-label="단계"></ol>');
  for (var s = 1; s <= RULES.stages; s++){
    var state = s < stage || (done && s === stage) ? "past" : s === stage ? "now" : "next";
    var li = el('<li class="step ' + state + '"' + (state === "now" ? ' aria-current="step"' : '') + '>' +
      '<span class="step-bar"></span>' +
      '<span class="step-txt"><b>' + s + '단계</b><small>' + esc(setterName) + ' +' + setterPoints(s, round) + '</small></span>' +
    '</li>');
    wrap.appendChild(li);
  }
  return wrap;
}

/* ---------- 힌트 판 ---------- */
export function pct(s){ return s == null ? "—" : String(s); }

export function hintRow(h, n, opts){
  opts = opts || {};
  var t = heat(h.s);
  var row = el('<li class="hrow h-' + t + (opts.top ? " top" : "") + (opts.fresh ? " fresh" : "") + '">' +
    '<span class="hrow-n mono">' + n + '</span>' +
    '<span class="hrow-w"></span>' +
    '<span class="hrow-bar" aria-hidden="true"><i></i></span>' +
    '<span class="hrow-s mono"><b>' + (opts.fresh ? "0" : pct(h.s)) + '</b>' + (h.s == null ? '' : '<small>%</small>') + '</span>' +
  '</li>');
  var w = row.querySelector(".hrow-w");
  w.textContent = h.w;
  if (t === "hit") w.insertAdjacentHTML("beforeend", '<em class="hit-tag">95% 돌파</em>');
  else if (opts.top) w.insertAdjacentHTML("beforeend", '<em class="top-tag">최고</em>');
  if (h.s == null) w.insertAdjacentHTML("beforeend", '<em class="none-tag">잴 수 없음</em>');
  var bar = row.querySelector(".hrow-bar i");
  if (opts.fresh){
    bar.style.width = "0%";
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ bar.style.width = (h.s || 0) + "%"; }); });
    countUp(row.querySelector(".hrow-s b"), h.s || 0);
  } else {
    bar.style.width = (h.s || 0) + "%";
  }
  return row;
}

function countUp(node, to){
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !to){ node.textContent = pct(to); return; }
  var t0 = performance.now(), dur = 640;
  function step(t){
    var k = Math.min(1, (t - t0) / dur);
    var e = 1 - Math.pow(1 - k, 3);
    node.textContent = String(Math.round(to * e));
    if (k < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

/* hints: [{w, s, stage}] · 단계가 바뀌는 자리에 얇은 구분 줄. 단계가 95% 없이 끝났으면 그 단계의 최고를 짚는다. */
export function hintList(hints, opts){
  opts = opts || {};
  var list = el('<ol class="hlist"></ol>');
  var closed = opts.closedStages || {};
  var tops = {};
  Object.keys(closed).forEach(function(st){
    var mine = hints.filter(function(h){ return String(h.stage) === String(st); });
    if (!mine.some(function(h){ return h.s >= RULES.cut; })){
      var t = topOf(mine);
      if (t) tops[st] = t;
    }
  });
  var last = 0;
  hints.forEach(function(h, i){
    if (h.stage !== last && hints.length){
      if (last || opts.showFirstStage) list.appendChild(el('<li class="hsep"><span>' + h.stage + '단계</span></li>'));
      last = h.stage;
    }
    list.appendChild(hintRow(h, i + 1, { top: tops[h.stage] === h, fresh: opts.freshIndex === i }));
  });
  return list;
}

export function thinkingRow(label){
  return el('<li class="hrow thinking"><span class="hrow-n mono">·</span><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="think-txt">' + esc(label) + '</span></li>');
}

/* 힌트 판 카드 — 머리에는 몇 개째인지와 지금까지의 최고 */
export function boardCard(hints, opts){
  opts = opts || {};
  var stageHints = hints.filter(function(h){ return h.stage === opts.stage; });
  var best = topOf(hints);
  var card = el('<section class="card board">' +
    '<div class="card-head"><h3>힌트</h3>' +
      (opts.stage ? '<span class="board-n mono">' + stageHints.length + ' / ' + RULES.maxHints + '</span>' : '') +
      '<span class="board-best' + (best ? " h-" + heat(best.s) : "") + '">' + (best ? '최고 <b class="mono">' + pct(best.s) + '%</b>' : '') + '</span>' +
    '</div>' +
  '</section>');
  if (!hints.length && !opts.thinking){
    card.appendChild(el('<p class="card-empty board-empty">' + esc(opts.empty || "아직 힌트가 없습니다.") + '</p>'));
  }
  var list = hintList(hints, opts);
  if (opts.thinking) list.appendChild(thinkingRow(opts.thinking));
  card.appendChild(list);
  return card;
}

/* ---------- 숨긴 단어 공개 ---------- */
export function revealCard(problem, opts){
  opts = opts || {};
  var word = String(problem.w);
  var letters = Array.prototype.map.call(word, function(ch, i){
    return '<span style="animation-delay:' + (120 + i * 90) + 'ms">' + esc(ch) + '</span>';
  }).join("");
  var card = el('<section class="reveal ' + (opts.tone || "") + '">' +
    '<p class="reveal-k">' + esc(opts.kicker || "숨긴 단어") + '</p>' +
    '<p class="reveal-w" aria-label="' + esc(word) + '">' + letters + '</p>' +
    (problem.a && problem.a.length ? '<p class="reveal-a">같은 답 · ' + problem.a.map(esc).join(" · ") + '</p>' : '') +
  '</section>');
  if (opts.extra) card.appendChild(opts.extra);
  return card;
}

/* ---------- 차례 넘기기 ---------- */
/* 휴대폰 한 대를 돌려 쓴다. 비밀이 화면에 뜨기 전에는 언제나 이 화면을 거친다. */
export function handoff(view, opts){
  var wrap = el('<div class="handoff">' +
    '<div class="ho-card">' +
      (opts.player ? avatar(opts.player.name, opts.player.i, "xl") : '<span class="ho-ic">' + icon(opts.icon || "hand") + '</span>') +
      '<p class="ho-k">' + esc(opts.kicker || "") + '</p>' +
      '<h2 class="ho-t"></h2>' +
      '<p class="ho-b"></p>' +
      '<button class="btn btn-primary ho-go" type="button">' + esc(opts.go || "준비됐습니다") + icon("go") + '</button>' +
    '</div>' +
  '</div>');
  wrap.querySelector(".ho-t").textContent = opts.title;
  var b = wrap.querySelector(".ho-b");
  if (opts.body) b.textContent = opts.body; else b.remove();
  if (!opts.kicker) wrap.querySelector(".ho-k").remove();
  ripple(wrap.querySelector(".ho-go"), opts.onGo);
  if (opts.top) view.appendChild(opts.top);
  view.appendChild(wrap);
  return wrap;
}

/* 누르고 있는 동안만 보이는 비밀 */
export function peekBar(word, label){
  var bar = el('<button class="peek" type="button" aria-label="누르고 있으면 숨긴 단어가 보입니다">' +
    '<span class="peek-k">' + icon("eyeoff") + esc(label || "내 단어") + '</span>' +
    '<span class="peek-w"><span class="peek-mask">' + "●".repeat(Math.max(2, String(word).length)) + '</span><span class="peek-real"></span></span>' +
    '<span class="peek-hint">누르고 있기</span>' +
  '</button>');
  bar.querySelector(".peek-real").textContent = word;
  function on(e){ e.preventDefault(); bar.classList.add("on"); }
  function off(){ bar.classList.remove("on"); }
  bar.addEventListener("pointerdown", on);
  ["pointerup", "pointercancel", "pointerleave", "blur"].forEach(function(ev){ bar.addEventListener(ev, off); });
  bar.addEventListener("contextmenu", function(e){ e.preventDefault(); });
  bar.addEventListener("keydown", function(e){ if (e.key === " " || e.key === "Enter"){ e.preventDefault(); bar.classList.add("on"); } });
  bar.addEventListener("keyup", off);
  return bar;
}

/* ---------- 규칙 ---------- */
export function rulesList(){
  var steps = [
    ["mail", "봉투에서 단어 5개를 받아 하나를 숨깁니다.", "2라운드에서는 남은 4개 중에서 고릅니다."],
    ["spark", "출제자는 힌트를 한 단계에 10개까지 냅니다.", "한글 명사만 됩니다. 힌트마다 숨긴 단어와의 유사도가 AI로 공개됩니다."],
    ["bolt", "95%를 넘는 힌트가 나오면 그 단계의 힌트는 끝납니다.", "넘지 못하면 그 단계에서 가장 높았던 힌트를 짚어 줍니다."],
    ["target", "출제자를 뺀 모두가 한 번씩 답합니다.", "피스 하나로 답을 하나 더 낼 수 있습니다."],
    ["trophy", "맞히면 1점, 아무도 못 맞히면 출제자가 단계만큼.", "1 · 2 · 3단계에 1 · 2 · 3점. 2라운드는 모든 점수가 두 배입니다."]
  ];
  var ol = el('<ol class="rules"></ol>');
  steps.forEach(function(s, i){
    ol.appendChild(el('<li><span class="rules-ic">' + icon(s[0]) + '</span><span class="rules-t"><b>' + esc(s[1]) + '</b><small>' + esc(s[2]) + '</small></span></li>'));
  });
  return ol;
}

export function pointsTable(){
  var rows = '<tr><th scope="row">못 맞히면 출제자</th>' + [1, 2, 3].map(function(s){ return '<td>+' + setterPoints(s, 1) + '<small>+' + setterPoints(s, 2) + '</small></td>'; }).join("") + '</tr>' +
    '<tr><th scope="row">맞힌 사람</th>' + [1, 2, 3].map(function(){ return '<td>+' + guessPoints(1) + '<small>+' + guessPoints(2) + '</small></td>'; }).join("") + '</tr>';
  return el('<table class="ptable"><thead><tr><th></th><th>1단계</th><th>2단계</th><th>3단계</th></tr></thead><tbody>' + rows + '</tbody>' +
    '<caption>작은 숫자는 2라운드</caption></table>');
}

export function openRules(){
  var s = sheetShell("규칙", "AI 유사도");
  s.querySelector(".sheet-foot").remove();
  var body = s.querySelector(".sheet-body");
  body.appendChild(rulesList());
  body.appendChild(pointsTable());
  body.appendChild(el('<p class="rules-note">유사도는 두 단어의 뜻이 얼마나 겹치는지입니다. 함께 자주 쓰일 뿐인 말보다 뜻이 비슷한 말이 높게 나옵니다.</p>'));
  showOverlay(s);
}

/* 점수 알약: "나 3 : 2 AI" */
export function scorePair(a, b, la, lb){
  return el('<div class="score-pair" aria-label="' + esc(la) + ' ' + a + '점, ' + esc(lb) + ' ' + b + '점">' +
    '<span class="sp-l">' + esc(la) + '</span><b class="mono">' + a + '</b><i>:</i><b class="mono">' + b + '</b><span class="sp-l">' + esc(lb) + '</span>' +
  '</div>');
}

export function gemPill(n){
  return el('<span class="gem-pill' + (n ? "" : " none") + '" title="피스 ' + n + '개">' + icon("gem") + '<b class="mono">' + n + '</b></span>');
}

/* 같이 하기 — 휴대폰 한 대를 돌려 가며 2–8명이 출제하고 맞힌다.
 *
 * 흐름(phase):
 *   setup → order(출제 순서 추첨) → env-cover ⇄ env(봉투에서 숨길 단어 고르기, 한 사람씩)
 *   → round(라운드 시작) → setter-cover → hint(출제자가 힌트를 낸다)
 *   → hint-end → guess-cover ⇄ guess(나머지가 한 사람씩 답한다) → judge → result
 *   → 다음 단계(setter-cover) · 다음 출제자 · 2라운드 봉투 · final
 *
 * 비밀이 화면에 뜨기 전에는 언제나 '차례 넘기기' 화면(handoff)을 거친다.
 * 새로고침하면 그 단계의 차례 넘기기 화면부터 다시 보인다(비밀이 그대로 드러나지 않게).
 * 진행은 이 기기에 남는다(bvp.party.v1). */
import { el, esc, icon, ripple, toast, toastDone } from "../ui/dom.js";
import { openAskDialog, sheetShell, showOverlay, closeTop, flag, pickRow } from "../ui/sheet.js";
import { RULES, hintProblem, isAnswer, setterPoints, guessPoints, shuffle, dealEnvelopes, josa, norm, topOf } from "./engine.js";
import { bank, bankEntry } from "./words.js";
import { Sim } from "./score.js";
import { playTop, stepper, boardCard, revealCard, handoff, peekBar, avatar, tone, gemPill, openRules, pct } from "./view.js";

var KEY = "bvp.party.v1";
var nav = null;
export function wireParty(n){ nav = n; }

export function loadParty(){
  try{ var g = JSON.parse(localStorage.getItem(KEY) || "null"); return g && g.v === 1 ? g : null; }catch(e){ return null; }
}
function save(){ try{ localStorage.setItem(KEY, JSON.stringify(game)); }catch(e){} }
export function clearParty(){ try{ localStorage.removeItem(KEY); }catch(e){} }

/* 점수와 진행만 지우고 사람과 설정은 남긴다 */
export function resetParty(){
  var g = blankGame(loadParty());
  try{ localStorage.setItem(KEY, JSON.stringify(g)); }catch(e){}
}

export function partyProgress(g){
  if (!g || g.phase === "setup" || g.phase === "final") return "";
  return g.round + "라운드 · " + g.players.length + "명";
}

function blankGame(prev){
  var names = prev ? prev.players.map(function(p){ return p.name; }) : ["", "", "", ""];
  return {
    v: 1, phase: "setup",
    players: names.map(function(n, i){ return { name: n, i: i, score: 0, pieces: 0, env: [], pick: [] }; }),
    opts: prev ? prev.opts : { pieces: 1, timer: 15, src: "bank" },
    order: [], round: 1, turn: 0, stage: 1, hints: [], deadline: null,
    envAt: 0, q: null, result: null, log: []
  };
}

var view = null;
var game = null;
var tick = null;
var busy = false;
var fresh = -1;
export function stopParty(){ clearInterval(tick); tick = null; busy = false; }

export function renderParty(v, fresh){
  view = v;
  game = fresh ? null : loadParty();
  if (!game){ game = blankGame(loadParty()); save(); }
  stopParty();
  /* 비밀이 보이는 화면에서 새로고침했다면 차례 넘기기부터 */
  if (game.phase === "env") game.phase = "env-cover";
  if (game.phase === "guess") game.phase = "guess-cover";
  paint();
}

function go(phase){
  game.phase = phase;
  /* 공개 화면을 지난 알림이 가리지 않게 */
  if (phase === "result" || phase === "final"){ var t = document.getElementById("toast"); if (t) t.classList.remove("show"); }
  save();
  paint();
  window.scrollTo(0, 0);
}

function setterIdx(){ return game.order[game.turn]; }
function setter(){ return game.players[setterIdx()]; }
function problemOf(p, round){
  var w = p.pick[round - 1];
  return bankEntry(w) || { w: w, a: [], hints: [] };
}
function curProblem(){ return problemOf(setter(), game.round); }
function nameOf(p){ return p.name || ("플레이어 " + (p.i + 1)); }

/* ---------- 그리기 ---------- */
function paint(){
  if (!view) return;
  clearInterval(tick); tick = null;
  view.innerHTML = "";
  var f = PHASES[game.phase] || PHASES.setup;
  f();
}

var PHASES = {
  setup: paintSetup,
  order: paintOrder,
  "env-cover": paintEnvCover,
  env: paintEnv,
  round: paintRound,
  "setter-cover": paintSetterCover,
  hint: paintHint,
  "hint-end": paintHintEnd,
  "guess-cover": paintGuessCover,
  guess: paintGuess,
  judge: paintJudge,
  result: paintResult,
  final: paintFinal
};

function top(title, sub, right){
  return playTop({ title: title, sub: sub, right: right, leftIcon: "list", leftLabel: "점수판", onLeft: openBoard });
}
function where(){
  return game.round + "라운드" + (game.round === 2 ? ' <span class="x2">×2</span>' : '');
}

/* ---------- 준비 ---------- */
function paintSetup(){
  var wrap = el('<div class="pad setup"></div>');
  var head = el('<div class="hero-top"><button class="icon-btn hero-back" type="button" aria-label="뒤로">' + icon("back") + '</button>' +
    '<div class="hero-id"><h1 class="hero-title">같이 하기</h1></div>' +
    '<button class="icon-btn" type="button" aria-label="규칙">' + icon("book") + '</button></div>');
  ripple(head.querySelector(".hero-back"), function(){ nav.go("/sim"); });
  ripple(head.querySelectorAll(".icon-btn")[1], openRules);
  wrap.appendChild(head);
  wrap.appendChild(el('<p class="hero-lead">휴대폰 한 대를 돌려 가며 출제하고 맞힙니다.</p>'));

  /* 플레이어 */
  var pc = el('<section class="card players"><div class="card-head"><h3>플레이어</h3><span class="card-n mono">' + game.players.length + '명</span></div><div class="prow-list"></div></section>');
  var list = pc.querySelector(".prow-list");
  game.players.forEach(function(p, i){
    var row = el('<div class="prow">' + avatar(p.name || String(i + 1), i) +
      '<input class="prow-in" type="text" maxlength="8" autocomplete="off" spellcheck="false" placeholder="플레이어 ' + (i + 1) + '" aria-label="플레이어 ' + (i + 1) + ' 이름">' +
      '<button class="icon-btn prow-x" type="button" aria-label="빼기">' + icon("minus") + '</button></div>');
    var input = row.querySelector("input");
    input.value = p.name;
    input.addEventListener("input", function(){
      p.name = input.value.trim();
      row.querySelector(".avatar").textContent = (p.name || String(i + 1)).charAt(0);
      save();
    });
    var x = row.querySelector(".prow-x");
    if (game.players.length <= RULES.minPlayers) x.disabled = true;
    ripple(x, function(){
      if (game.players.length <= RULES.minPlayers) return;
      game.players.splice(i, 1);
      game.players.forEach(function(q, k){ q.i = k; });
      save(); paint();
    });
    list.appendChild(row);
  });
  if (game.players.length < RULES.maxPlayers){
    var add = el('<button class="addcard in-card" type="button">' + icon("plus") + '플레이어 추가</button>');
    ripple(add, function(){
      game.players.push({ name: "", i: game.players.length, score: 0, pieces: 0, env: [], pick: [] });
      save(); paint();
      var ins = view.querySelectorAll(".prow-in");
      ins[ins.length - 1].focus();
    });
    pc.appendChild(add);
  }
  wrap.appendChild(pc);

  /* 설정 */
  var oc = el('<section class="card opts"><div class="card-head"><h3>설정</h3></div></section>');
  function fld(label, row, hint){
    var f = el('<div class="fld"><label></label></div>');
    f.querySelector("label").textContent = label;
    f.appendChild(row);
    if (hint) f.appendChild(el('<p class="fld-hint">' + esc(hint) + '</p>'));
    oc.appendChild(f);
  }
  fld("처음에 받는 피스", pickRow([0, 1, 2, 3].map(function(n){ return { value: n, label: n + "개" }; }), game.opts.pieces, function(v){ game.opts.pieces = v; save(); }));
  fld("단계마다 힌트 시간", pickRow([{ value: 15, label: "15분" }, { value: 5, label: "5분" }, { value: 0, label: "제한 없음" }], game.opts.timer, function(v){ game.opts.timer = v; save(); }));
  var ai = Sim.online === true;
  if (!ai && game.opts.src === "ai") game.opts.src = "bank";
  fld("봉투 단어", pickRow([{ value: "bank", label: "기본 단어장" }, { value: "ai", label: "AI가 고르기", disabled: !ai }], game.opts.src, function(v){ game.opts.src = v; save(); }),
    ai ? "" : "AI가 꺼져 있어 기본 단어장의 단어로 냅니다. 힌트도 단어장에 있는 말만 잴 수 있습니다.");
  wrap.appendChild(oc);

  var start = el('<button class="btn btn-primary wide" type="button">' + icon("dice") + '출제 순서 정하기</button>');
  ripple(start, startGame);
  wrap.appendChild(start);
  view.appendChild(wrap);
}

async function startGame(){
  if (busy) return;
  var names = game.players.map(function(p){ return nameOf(p); });
  var dup = names.filter(function(n, i){ return names.indexOf(n) !== i; })[0];
  if (dup) return toast("‘" + dup + "’ 이름이 겹칩니다. 다르게 적어 주세요.", true);
  var need = game.players.length * RULES.envelope;
  var words = null;
  busy = true;
  if (game.opts.src === "ai"){
    var btn = view.querySelector(".btn.wide");
    if (btn){ btn.disabled = true; btn.innerHTML = '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>AI가 단어를 고르는 중'; }
    words = await Sim.words(need, []);
    if (!words) toast("AI가 단어를 고르지 못해 기본 단어장으로 냅니다.");
  }
  busy = false;
  if (!words) words = shuffle(bank().map(function(e){ return e.w; })).slice(0, need);
  var envs = dealEnvelopes(game.players.length, words);
  game.players.forEach(function(p, i){
    p.name = nameOf(p);
    p.score = 0; p.pieces = game.opts.pieces; p.env = envs[i]; p.pick = [];
  });
  game.order = shuffle(game.players.map(function(p){ return p.i; }));
  game.round = 1; game.turn = 0; game.stage = 1; game.hints = []; game.log = []; game.envAt = 0;
  go("order");
}

function paintOrder(){
  var wrap = el('<div class="pad stage-screen"></div>');
  wrap.appendChild(el('<div class="splash"><span class="splash-ic">' + icon("dice") + '</span><p class="splash-k">추첨</p><h2>출제 순서</h2></div>'));
  var card = el('<section class="card order"></section>');
  game.order.forEach(function(pi, k){
    var p = game.players[pi];
    var row = el('<div class="orow" style="animation-delay:' + (k * 90) + 'ms"><span class="orow-n mono">' + (k + 1) + '</span>' + avatar(p.name, p.i) + '<b></b></div>');
    row.querySelector("b").textContent = p.name;
    card.appendChild(row);
  });
  wrap.appendChild(card);
  var acts = el('<div class="result-acts">' +
    '<button class="btn btn-primary" type="button">' + icon("mail") + '봉투 나눠주기</button>' +
    '<button class="btn btn-quiet" type="button">' + icon("refresh") + '다시 뽑기</button></div>');
  ripple(acts.children[0], function(){ game.envAt = 0; go("env-cover"); });
  ripple(acts.children[1], function(){ game.order = shuffle(game.order); save(); paint(); });
  wrap.appendChild(acts);
  view.appendChild(wrap);
}

/* ---------- 봉투 ---------- */
function envPlayer(){ return game.players[game.order[game.envAt]]; }

function paintEnvCover(){
  var p = envPlayer();
  handoff(view, {
    top: top("봉투", where()),
    player: p, kicker: game.round + "라운드 봉투 · " + (game.envAt + 1) + "/" + game.players.length,
    title: p.name + "님 차례입니다",
    body: game.round === 1 ? "봉투의 단어 5개 중 하나를 숨깁니다. 다른 사람은 화면을 보지 말아 주세요." : "1라운드에 쓰지 않은 4개 중 하나를 숨깁니다. 다른 사람은 화면을 보지 말아 주세요.",
    go: "봉투 열기",
    onGo: function(){ go("env"); }
  });
}

function paintEnv(){
  var p = envPlayer();
  var chosen = null;
  view.appendChild(top("봉투", where()));
  var wrap = el('<div class="pad env"></div>');
  wrap.appendChild(el('<div class="env-head">' + avatar(p.name, p.i) + '<div><b></b><small>숨길 단어 하나를 고르세요</small></div></div>'));
  wrap.querySelector(".env-head b").textContent = p.name + "님의 봉투";
  var grid = el('<div class="env-grid" role="radiogroup" aria-label="봉투의 단어"></div>');
  p.env.forEach(function(w, k){
    var used = game.round === 2 && p.pick[0] === w;
    var t = el('<button class="env-tile tile" type="button" role="radio" aria-checked="false" style="animation-delay:' + (k * 70) + 'ms"><span class="env-w"></span>' +
      (used ? '<small>1라운드</small>' : '') + '</button>');
    t.querySelector(".env-w").textContent = w;
    if (used){ t.disabled = true; t.classList.add("used"); }
    ripple(t, function(){
      chosen = w;
      Array.prototype.forEach.call(grid.children, function(c){ c.setAttribute("aria-checked", String(c === t)); });
      ok.disabled = false;
      ok.querySelector("span").textContent = "‘" + w + "’" + josa(w, "을", "를") + " 숨기기";
    });
    grid.appendChild(t);
  });
  wrap.appendChild(grid);
  var ok = el('<button class="btn btn-primary wide" type="button" disabled>' + icon("eyeoff") + '<span>숨길 단어를 고르세요</span></button>');
  ripple(ok, function(){
    if (!chosen) return;
    p.pick[game.round - 1] = chosen;
    game.envAt++;
    if (game.envAt < game.players.length){ toastDone("숨겼습니다. 휴대폰을 다음 사람에게 건네주세요."); go("env-cover"); }
    else go("round");
  });
  wrap.appendChild(ok);
  view.appendChild(wrap);
}

/* ---------- 라운드 ---------- */
function paintRound(){
  var wrap = el('<div class="pad stage-screen"></div>');
  wrap.appendChild(el('<div class="splash big"><span class="splash-ic">' + icon(game.round === 2 ? "bolt" : "flag") + '</span>' +
    '<p class="splash-k">' + (game.round === 2 ? "승점 2배" : "모두 단어를 숨겼습니다") + '</p><h2>' + game.round + '라운드</h2></div>'));
  var card = el('<section class="card order"><div class="card-head"><h3>출제 순서</h3></div></section>');
  game.order.forEach(function(pi, k){
    var p = game.players[pi];
    var row = el('<div class="orow"><span class="orow-n mono">' + (k + 1) + '</span>' + avatar(p.name, p.i) + '<b></b><span class="orow-s mono">' + p.score + '점</span></div>');
    row.querySelector("b").textContent = p.name;
    card.appendChild(row);
  });
  wrap.appendChild(card);
  var b = el('<button class="btn btn-primary wide" type="button">시작' + icon("go") + '</button>');
  ripple(b, function(){ game.turn = 0; game.stage = 1; game.hints = []; go("setter-cover"); });
  wrap.appendChild(b);
  view.appendChild(wrap);
}

/* ---------- 출제자의 힌트 ---------- */
function paintSetterCover(){
  var p = setter();
  handoff(view, {
    top: top(game.round + "라운드", (game.turn + 1) + "/" + game.order.length + "번째 출제자"),
    player: p, kicker: "출제자 · " + game.stage + "단계",
    title: p.name + "님이 출제합니다",
    body: game.stage === 1 ? "휴대폰을 잡아 주세요. 힌트와 유사도는 모두가 함께 봅니다." : "아무도 맞히지 못했습니다. " + game.stage + "단계 힌트를 이어서 냅니다.",
    go: game.stage + "단계 시작",
    onGo: function(){
      game.deadline = game.opts.timer ? Date.now() + game.opts.timer * 60000 : null;
      go("hint");
    }
  });
}

function stageHints(){ return game.hints.filter(function(h){ return h.stage === game.stage && !h.reveal; }); }
function stageHit(){ return stageHints().some(function(h){ return h.s >= RULES.cut; }); }
function closedStages(upto){ var c = {}; for (var s = 1; s <= upto; s++) c[s] = true; return c; }

function timerPill(){
  if (!game.deadline) return null;
  var pill = el('<span class="timer mono" role="timer">' + icon("clock") + '<b></b></span>');
  function upd(){
    var left = Math.max(0, game.deadline - Date.now());
    var m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
    pill.querySelector("b").textContent = m + ":" + (s < 10 ? "0" : "") + s;
    pill.classList.toggle("low", left < 60000);
    if (left <= 0 && game.phase === "hint" && !busy){
      clearInterval(tick); tick = null;
      toast("시간이 다 됐습니다.");
      revealThenEnd();
    }
  }
  upd();
  tick = setInterval(upd, 1000);
  return pill;
}

function paintHint(){
  var p = setter();
  var prob = curProblem();
  view.appendChild(top(game.round + "라운드 · " + p.name, (game.turn + 1) + "/" + game.order.length + "번째 출제자", timerPill()));
  var main = el('<main class="play"></main>');
  main.appendChild(stepper(game.stage, game.round, p.name));
  main.appendChild(peekBar(prob.w, "숨긴 단어"));
  main.appendChild(boardCard(game.hints, {
    stage: game.stage, closedStages: closedStages(game.stage - 1), freshIndex: fresh,
    empty: "첫 힌트를 내 주세요.", thinking: busy === "reveal" ? "95%를 넘지 못했습니다 · AI가 가장 가까운 말을 찾는 중" : busy === true ? "AI가 유사도를 재는 중" : ""
  }));
  fresh = -1;
  view.appendChild(main);

  var n = stageHints().length;
  var form = el('<form class="ask" autocomplete="off">' +
    '<div class="ask-row"><input id="hint-in" class="ask-in" type="text" enterkeyhint="send" maxlength="12" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="힌트 단어 (한글 명사)" aria-label="힌트">' +
    '<button class="ask-go" type="submit" aria-label="힌트 내기">' + icon("send") + '</button></div>' +
    '<div class="ask-meta"><span><b class="mono">' + n + '</b> / ' + RULES.maxHints + ' · 95%를 넘겨야 끝납니다</span>' +
    '<button class="quietbtn ask-end" type="button"' + (n ? '' : ' disabled') + '>힌트 마치기' + icon("go") + '</button></div>' +
  '</form>');
  form.addEventListener("submit", function(e){ e.preventDefault(); addHint(form.querySelector("input")); });
  ripple(form.querySelector(".ask-end"), function(){
    if (!stageHints().length) return;
    openAskDialog({ title: "힌트를 마치시겠습니까?", body: "아직 95%를 넘지 못했습니다. 마치면 AI가 숨긴 단어와 가장 가까운 말을 대신 공개합니다.", okLabel: "마치기", danger: true }, revealThenEnd);
  });
  var d = el('<div class="dock"><div class="dock-in"></div></div>');
  d.firstChild.appendChild(form);
  view.appendChild(d);
  if (busy) form.querySelector("input").disabled = true;
  scrollToFresh();
}

async function addHint(input){
  if (busy) return;
  var word = norm(input.value);
  var prob = curProblem();
  var why = hintProblem(prob, word, game.hints);
  if (why) return flag(input, why);
  busy = true;
  paint();
  var got = await Sim.score(prob, [word]);
  busy = false;
  var s = got[word];
  if (s == null){
    paint();
    var inp = view.querySelector("#hint-in");
    if (inp){ inp.value = word; }
    toast(Sim.online === false ? "AI가 꺼져 있어 이 말의 유사도를 잴 수 없습니다. 다른 말을 내 주세요." : "유사도를 재지 못했습니다. 다시 내 주세요.", true);
    return;
  }
  game.hints.push({ w: word, s: s, stage: game.stage });
  fresh = game.hints.length - 1;
  save();
  if (s >= RULES.cut){
    busy = "hold";
    paint();
    setTimeout(function(){ busy = false; endHints(); }, 1500);
    return;
  }
  if (stageHints().length >= RULES.maxHints){
    paint();
    setTimeout(revealThenEnd, 900);
    return;
  }
  paint();
  var next = view.querySelector("#hint-in");
  if (next) next.focus();
}

function scrollToFresh(){
  var last = view.querySelector(".hrow.fresh, .hrow.thinking");
  if (!last) return;
  var r = last.getBoundingClientRect();
  var dockH = (view.querySelector(".dock") || { offsetHeight: 0 }).offsetHeight;
  if (r.bottom > innerHeight - dockH - 8) window.scrollBy({ top: r.bottom - (innerHeight - dockH - 24), behavior: "smooth" });
}

/* 95%를 넘지 못한 채 끝나는 단계 — 규칙대로 AI가 숨긴 단어와 가장 가까운 말을 공개한다 */
async function revealThenEnd(){
  if (game.phase !== "hint" || stageHit()) return endHints();
  if (game.hints.some(function(h){ return h.stage === game.stage && h.reveal; })) return endHints();
  var g = game;
  busy = "reveal";
  paint();
  var n = await Sim.nearest(curProblem(), game.hints);
  busy = false;
  if (game !== g || game.phase !== "hint") return;
  if (n){
    game.hints.push({ w: n.w, s: n.s, stage: game.stage, reveal: true });
    fresh = game.hints.length - 1;
    save();
    paint();
    await new Promise(function(r){ setTimeout(r, 1700); });
    if (game !== g || game.phase !== "hint") return;
  } else {
    toast("AI에 닿지 않아 가장 가까운 말을 공개하지 못했습니다.", true);
  }
  endHints();
}

function endHints(){
  if (game.phase !== "hint") return;
  game.deadline = null;
  go("hint-end");
}

function paintHintEnd(){
  var p = setter();
  var mine = stageHints();
  var hit = mine.filter(function(h){ return h.s >= RULES.cut; })[0];
  var shown = game.hints.filter(function(h){ return h.stage === game.stage && h.reveal; })[0];
  view.appendChild(top(game.round + "라운드 · " + p.name, game.stage + "단계 힌트 끝"));
  var main = el('<main class="play"></main>');
  main.appendChild(stepper(game.stage, game.round, p.name));
  var call = el('<section class="callout ' + (hit ? "hit" : shown ? "shown" : "") + '">' +
    '<span class="callout-ic">' + icon(hit ? "bolt" : shown ? "eye" : "target") + '</span>' +
    '<div><b></b><small></small></div></section>');
  call.querySelector("b").textContent = hit ? "95%를 넘겼습니다" : shown ? "95%를 넘지 못했습니다" : game.stage + "단계 힌트가 끝났습니다";
  call.querySelector("small").textContent = hit ? "‘" + hit.w + "’ " + pct(hit.s) + "% — 힌트는 여기까지입니다." :
    shown ? "AI가 숨긴 단어와 가장 가까운 말 ‘" + shown.w + "’(" + pct(shown.s) + "%)" + josa(shown.w, "을", "를") + " 공개했습니다." : "";
  main.appendChild(call);
  main.appendChild(boardCard(game.hints, { stage: game.stage, closedStages: closedStages(game.stage) }));
  view.appendChild(main);
  var others = guessers();
  var d = el('<div class="dock"><div class="dock-in"><div class="verdict">' +
    '<p class="verdict-t">' + icon("people") + '<span>이제 ' + esc(p.name) + '님을 뺀 <b>' + others.length + '명</b>이 한 사람씩 답합니다</span></p>' +
    '<div class="verdict-acts"><button class="btn btn-primary" type="button">맞히기 시작' + icon("go") + '</button></div></div></div></div>');
  ripple(d.querySelector(".btn"), function(){
    game.q = { list: others, at: 0, answers: {} };
    go("guess-cover");
  });
  view.appendChild(d);
}

/* 출제자 다음 자리부터 한 바퀴 */
function guessers(){
  var s = setterIdx();
  var at = game.order.indexOf(s);
  var out = [];
  for (var k = 1; k < game.order.length; k++) out.push(game.order[(at + k) % game.order.length]);
  return out;
}

/* ---------- 답하기 ---------- */
function guesser(){ return game.players[game.q.list[game.q.at]]; }

function paintGuessCover(){
  var p = guesser();
  handoff(view, {
    top: top(game.round + "라운드 · " + setter().name, game.stage + "단계 답하기"),
    player: p, kicker: "답할 차례 · " + (game.q.at + 1) + "/" + game.q.list.length,
    title: p.name + "님 차례입니다",
    body: "다른 사람은 화면을 보지 말아 주세요.",
    go: "답 적기",
    onGo: function(){ go("guess"); }
  });
}

function paintGuess(){
  var p = guesser();
  var s = setter();
  view.appendChild(top(game.round + "라운드 · " + s.name, game.stage + "단계 답하기"));
  var main = el('<main class="play"></main>');
  main.appendChild(el('<div class="who-bar">' + avatar(p.name, p.i) + '<b></b>' +
    '<span class="who-stake">맞히면 <b>+' + guessPoints(game.round) + '</b></span></div>'));
  main.querySelector(".who-bar > b").textContent = p.name + "님의 답";
  main.appendChild(boardCard(game.hints, { stage: game.stage, closedStages: closedStages(game.stage) }));
  view.appendChild(main);

  var can = p.pieces > 0;
  var form = el('<form class="ask" autocomplete="off">' +
    '<div class="ask-row"><input class="ask-in g1" type="text" enterkeyhint="done" maxlength="12" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="숨긴 단어는 무엇일까요?" aria-label="답">' +
    '<button class="ask-go" type="submit" aria-label="제출">' + icon("check") + '</button></div>' +
    '<div class="ask-row extra" hidden><input class="ask-in g2" type="text" maxlength="12" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="피스로 내는 두 번째 답" aria-label="두 번째 답"></div>' +
    '<div class="ask-meta">' +
      (can ? '<button class="quietbtn ask-piece" type="button" aria-pressed="false">' + icon("gem") + '피스 쓰고 하나 더 <small class="mono">' + p.pieces + '</small></button>'
           : '<span class="muted">' + icon("gem") + ' 피스 없음</span>') +
      '<button class="quietbtn ask-pass" type="button">모르겠습니다</button></div>' +
  '</form>');
  var extra = form.querySelector(".extra");
  if (can){
    var pb = form.querySelector(".ask-piece");
    ripple(pb, function(){
      var on = extra.hidden;
      extra.hidden = !on;
      pb.setAttribute("aria-pressed", String(on));
      if (on) form.querySelector(".g2").focus();
    });
  }
  function done(list){
    game.q.answers[p.i] = list;
    if (list.length > 1) p.pieces--;
    game.q.at++;
    if (game.q.at < game.q.list.length){ toastDone("적었습니다. 다음 사람에게 건네주세요."); go("guess-cover"); }
    else go("judge");
  }
  form.addEventListener("submit", function(e){
    e.preventDefault();
    var a = form.querySelector(".g1"), b = form.querySelector(".g2");
    var list = [];
    [a, extra.hidden ? null : b].forEach(function(inp){
      if (!inp) return;
      var v = inp.value.trim();
      if (v && list.indexOf(v) < 0) list.push(v);
    });
    if (!list.length) return flag(a, "답을 적어 주세요.");
    if (list.some(function(v){ return !/^[가-힣\s]+$/.test(v); })) return flag(a, "답은 한글로 적어 주세요.");
    done(list);
  });
  ripple(form.querySelector(".ask-pass"), function(){ done([]); });
  var d = el('<div class="dock"><div class="dock-in"></div></div>');
  d.firstChild.appendChild(form);
  view.appendChild(d);
}

/* ---------- 판정 ---------- */
function paintJudge(){
  var wrap = el('<div class="pad stage-screen"></div>');
  wrap.appendChild(el('<div class="splash"><span class="splash-ic">' + icon("eye") + '</span><p class="splash-k">' + game.stage + '단계</p><h2>모두 답했습니다</h2></div>'));
  wrap.appendChild(el('<p class="hero-lead center">휴대폰을 모두가 볼 수 있는 곳에 두고 결과를 공개해 주세요.</p>'));
  var b = el('<button class="btn btn-primary wide" type="button">' + icon("eye") + '결과 공개</button>');
  ripple(b, judge);
  wrap.appendChild(b);
  view.appendChild(wrap);
}

async function judge(){
  if (busy) return;
  var prob = curProblem();
  var winners = [];
  var wrongs = [];
  game.q.list.forEach(function(pi){
    var list = game.q.answers[pi] || [];
    if (list.some(function(a){ return isAnswer(prob, a); })) winners.push(pi);
    else list.forEach(function(a){ if (wrongs.indexOf(a) < 0) wrongs.push(a); });
  });
  var s = setter();
  var res = { winners: winners, stage: game.stage, scores: {}, gp: 0, sp: 0 };
  if (winners.length){
    res.gp = guessPoints(game.round);
    winners.forEach(function(pi){ game.players[pi].score += res.gp; });
  } else {
    res.sp = setterPoints(game.stage, game.round);
    s.score += res.sp;
  }
  res.open = winners.length > 0 || game.stage >= RULES.stages;
  /* 단어가 공개될 때만 오답의 유사도를 보여 준다 — 다음 단계를 앞둔 출제자의 단어를 더 흘리지 않게 */
  if (res.open && wrongs.length){
    busy = true;
    var btn = view.querySelector(".btn.wide");
    if (btn){ btn.disabled = true; btn.innerHTML = '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>오답의 유사도를 재는 중'; }
    res.scores = await Sim.score(prob, wrongs);
    busy = false;
  }
  /* 출제자가 이 단어로 얻은 점수는 단어가 공개될 때 한 줄로 남긴다 */
  if (res.open){
    game.log.push({ round: game.round, setter: setterIdx(), w: prob.w, stage: game.stage, winners: winners, sp: (game.spAcc || 0) + res.sp });
    game.spAcc = 0;
  } else {
    game.spAcc = (game.spAcc || 0) + res.sp;
  }
  game.result = res;
  go("result");
}

function paintResult(){
  var res = game.result;
  var s = setter();
  var prob = curProblem();
  view.appendChild(top(game.round + "라운드 · " + s.name, game.stage + "단계 결과"));
  var main = el('<main class="play"></main>');
  if (res.open) main.appendChild(revealCard(prob, { tone: res.winners.length ? "good" : "", kicker: s.name + "님의 숨긴 단어" }));
  else main.appendChild(el('<section class="callout"><span class="callout-ic">' + icon("eyeoff") + '</span><div><b>아무도 맞히지 못했습니다</b><small>단어는 아직 숨겨져 있습니다.</small></div></section>'));

  var card = el('<section class="card answers"><div class="card-head"><h3>답</h3></div></section>');
  game.q.list.forEach(function(pi){
    var p = game.players[pi];
    var list = game.q.answers[pi] || [];
    var won = res.winners.indexOf(pi) >= 0;
    var row = el('<div class="arow' + (won ? " won" : "") + '">' + avatar(p.name, p.i) +
      '<div class="arow-b"><b></b><span class="arow-list"></span></div>' +
      '<span class="arow-p mono">' + (won ? "+" + res.gp : "") + '</span></div>');
    row.querySelector("b").textContent = p.name;
    var al = row.querySelector(".arow-list");
    if (!list.length) al.appendChild(el('<span class="ans none">답하지 않음</span>'));
    list.forEach(function(a, k){
      var ok = isAnswer(prob, a);
      var sc = res.scores[a];
      var chip = el('<span class="ans ' + (ok ? "ok" : "no") + '">' + icon(ok ? "check" : "x") + '<i></i>' +
        (!ok && res.open && sc != null ? '<small class="mono">' + pct(sc) + '%</small>' : '') +
        (k === 1 ? '<em>' + icon("gem") + '</em>' : '') + '</span>');
      chip.querySelector("i").textContent = a;
      al.appendChild(chip);
    });
    card.appendChild(row);
  });
  main.appendChild(card);
  view.appendChild(main);

  var last = game.turn + 1 >= game.order.length;
  var label, next;
  if (!res.open){
    label = (game.stage + 1) + "단계로";
    next = function(){ game.stage++; go("setter-cover"); };
  } else if (!last){
    label = "다음 출제자 · " + game.players[game.order[game.turn + 1]].name;
    next = function(){ game.turn++; game.stage = 1; game.hints = []; game.spAcc = 0; go("setter-cover"); };
  } else if (game.round < RULES.rounds){
    label = "2라운드 봉투 열기";
    next = function(){ game.round = 2; game.turn = 0; game.stage = 1; game.hints = []; game.envAt = 0; game.spAcc = 0; go("env-cover"); };
  } else {
    label = "최종 결과";
    next = function(){ go("final"); };
  }
  var msg = res.winners.length
    ? res.winners.map(function(pi){ return esc(game.players[pi].name); }).join(" · ") + ' <b>+' + res.gp + '</b>'
    : esc(s.name) + '님 <b>+' + res.sp + '</b>' + (res.open ? ' · 끝까지 지켰습니다' : '');
  var d = el('<div class="dock"><div class="dock-in"><div class="verdict ' + (res.winners.length ? "good" : "") + '">' +
    '<p class="verdict-t">' + icon(res.winners.length ? "check" : "flag") + '<span>' + msg + '</span></p>' +
    '<div class="verdict-acts"><button class="btn btn-primary" type="button"></button></div></div></div></div>');
  var b = d.querySelector(".btn");
  b.innerHTML = esc(label) + icon("go");
  ripple(b, next);
  view.appendChild(d);
}

/* ---------- 끝 ---------- */
function ranking(){
  return game.players.slice().sort(function(a, b){ return b.score - a.score || a.i - b.i; });
}

function paintFinal(){
  var rank = ranking();
  var wrap = el('<div class="pad result"></div>');
  var podium = el('<div class="podium"></div>');
  [1, 0, 2].forEach(function(k){
    var p = rank[k];
    if (!p) return;
    var place = rank.filter(function(q){ return q.score > p.score; }).length + 1;
    var col = el('<div class="pod p' + (k + 1) + '" style="--p:' + tone(p.i) + '">' +
      (place === 1 ? '<span class="pod-crown">' + icon("crown") + '</span>' : '') +
      avatar(p.name, p.i, k === 0 ? "xl" : "lg") + '<b></b><span class="pod-s mono">' + p.score + '점</span>' +
      '<span class="pod-bar"><i class="mono">' + place + '</i></span></div>');
    col.querySelector("b").textContent = p.name;
    podium.appendChild(col);
  });
  wrap.appendChild(el('<div class="splash"><p class="splash-k">최종 결과</p><h2></h2></div>'));
  wrap.querySelector(".splash h2").textContent = rank[0].name + "님 우승";
  wrap.appendChild(podium);

  var card = el('<section class="card ranks"><div class="card-head"><h3>순위</h3></div></section>');
  rank.forEach(function(p){
    var place = rank.filter(function(q){ return q.score > p.score; }).length + 1;
    var row = el('<div class="orow"><span class="orow-n mono">' + place + '</span>' + avatar(p.name, p.i) + '<b></b>' +
      (p.pieces ? '<span class="orow-g">' + icon("gem") + p.pieces + '</span>' : '') + '<span class="orow-s mono">' + p.score + '점</span></div>');
    row.querySelector("b").textContent = p.name;
    card.appendChild(row);
  });
  wrap.appendChild(card);

  if (game.log.length){
    var lc = el('<section class="card log"><div class="card-head"><h3>숨긴 단어</h3></div></section>');
    game.log.forEach(function(l){
      var p = game.players[l.setter];
      var row = el('<div class="logrow"><span class="logrow-n mono">' + l.round + 'R</span>' +
        '<span class="logrow-w"><b></b><small></small></span>' +
        '<span class="logrow-r ' + (l.winners.length ? "ok" : "no") + '">' + (l.winners.length ? l.stage + "단계 정답" : "끝까지 지킴") + '</span></div>');
      row.querySelector("b").textContent = l.w;
      row.querySelector("small").textContent = p.name + (l.winners.length ? " · 맞힌 사람 " + l.winners.map(function(pi){ return game.players[pi].name; }).join(", ") : "");
      lc.appendChild(row);
    });
    wrap.appendChild(lc);
  }

  var acts = el('<div class="result-acts">' +
    '<button class="btn btn-primary" type="button">' + icon("refresh") + '같은 사람들로 다시</button>' +
    '<button class="btn btn-quiet" type="button">게임으로 돌아가기</button></div>');
  ripple(acts.children[0], function(){ game = blankGame(game); save(); paint(); window.scrollTo(0, 0); });
  ripple(acts.children[1], function(){ nav.go("/sim"); });
  wrap.appendChild(acts);
  view.appendChild(wrap);
}

/* ---------- 점수판 ---------- */
function openBoard(){
  var sh = sheetShell("점수판", game.phase === "setup" ? "" : game.round + "라운드" + (game.round === 2 ? " · 승점 2배" : ""));
  var body = sh.querySelector(".sheet-body");
  var foot = sh.querySelector(".sheet-foot");
  function fill(){
    body.innerHTML = "";
    ranking().forEach(function(p){
      var row = el('<div class="sbrow">' + avatar(p.name, p.i) + '<b></b>' + gemPill(p.pieces).outerHTML +
        '<span class="sb-adj"><button class="icon-btn sm" type="button" aria-label="1점 빼기">' + icon("minus") + '</button>' +
        '<span class="sb-s mono">' + p.score + '</span>' +
        '<button class="icon-btn sm" type="button" aria-label="1점 더하기">' + icon("plus") + '</button></span></div>');
      row.querySelector("b").textContent = p.name;
      var bs = row.querySelectorAll(".sb-adj .icon-btn");
      ripple(bs[0], function(){ p.score--; save(); fill(); });
      ripple(bs[1], function(){ p.score++; save(); fill(); });
      body.appendChild(row);
    });
    body.appendChild(el('<p class="fld-hint center">점수는 진행하는 사람이 고칠 수 있습니다.</p>'));
    var leave = el('<div class="sb-leave"><button class="linkbtn" type="button">' + icon("back") + '잠시 나가기 · 진행은 남습니다</button></div>');
    ripple(leave.firstChild, function(){ closeTop(sh); nav.go("/sim"); });
    body.appendChild(leave);
  }
  fill();
  foot.innerHTML = "";
  var rules = el('<button class="btn btn-quiet" type="button">' + icon("book") + '규칙</button>');
  var end = el('<button class="btn btn-danger" type="button">게임 끝내기</button>');
  ripple(rules, function(){ openRules(); });
  ripple(end, function(){
    openAskDialog({ title: "게임을 끝내시겠습니까?", body: "점수와 진행이 지워집니다.", okLabel: "끝내기", danger: true }, function(){
      closeTop(sh);
      stopParty();
      game = blankGame(game);
      save();
      nav.go("/sim");
    });
  });
  foot.appendChild(rules);
  foot.appendChild(end);
  showOverlay(sh);
}

/* 혼자 풀기 — AI가 출제자, 내가 맞히는 사람.
 *
 * 한 판은 2라운드 × 문제 3개. 2라운드는 승점이 두 배다.
 * 문제마다 최대 3단계: AI가 힌트를 하나씩 공개하고(95%를 넘으면 그 단계는 끝), 단계가 끝나면 내가 답한다.
 * 맞히면 내가 1점(2라운드 2점). 틀리면 AI가 단계만큼 얻고 다음 단계로 — 3단계까지 못 맞히면 정답이 공개된다.
 * 피스는 한 판에 2개, 한 단계에 하나까지 — 틀린 직후에 쓰면 그 단계에서 한 번 더 답할 수 있다.
 *
 * 진행은 이 기기에 남는다(bvp.solo.v1) — 새로고침해도 보던 자리로 돌아온다. */
import { el, esc, icon, ripple, toast } from "../ui/dom.js";
import { openAskDialog, flag } from "../ui/sheet.js";
import { RULES, isAnswer, stagePlan, nearestFromList, pickProblems, setterPoints, guessPoints, mult, usableHints, josa, norm } from "./engine.js";
import { Sim } from "./score.js";
import { playTop, stepper, boardCard, revealCard, scorePair, gemPill, pct } from "./view.js";

var KEY = "bvp.solo.v1";
var STATS = "bvp.solo.stats.v1";
export var PER_ROUND = 3;
export var TOTAL = PER_ROUND * RULES.rounds;
var PIECES = 2;

var nav = null;
export function wireSolo(n){ nav = n; }

/* ---------- 저장 ---------- */
export function loadSolo(){
  try{ var g = JSON.parse(localStorage.getItem(KEY) || "null"); return g && g.v === 1 ? g : null; }catch(e){ return null; }
}
function save(g){ try{ localStorage.setItem(KEY, JSON.stringify(g)); }catch(e){} }
export function clearSolo(){ try{ localStorage.removeItem(KEY); }catch(e){} }

export function soloStats(){
  try{ return JSON.parse(localStorage.getItem(STATS) || "null") || { played: 0, won: 0, best: null, recent: [] }; }
  catch(e){ return { played: 0, won: 0, best: null, recent: [] }; }
}
function record(g){
  var st = soloStats();
  st.played++;
  if (g.me > g.ai) st.won++;
  var diff = g.me - g.ai;
  if (st.best == null || diff > st.best.diff) st.best = { me: g.me, ai: g.ai, diff: diff };
  st.recent = (st.recent || []).concat(g.problems.map(function(p){ return p.w; })).slice(-60);
  try{ localStorage.setItem(STATS, JSON.stringify(st)); }catch(e){}
}

/* ---------- 새 판 ---------- */
export function newSolo(src){
  var g = {
    v: 1, src: src === "ai" ? "ai" : "bank",
    problems: pickProblems(TOTAL, soloStats().recent),
    i: 0, stage: 1, hints: [], plan: [], shown: 0, guesses: [], extra: false,
    pieces: PIECES, me: 0, ai: 0, log: [], phase: "start"
  };
  save(g);
  return g;
}

function roundOf(g){ return g.i < PER_ROUND ? 1 : 2; }
function problem(g){ return g.problems[g.i]; }
/* 지금 문제의 기록 한 줄 — 단계를 넘겨도 한 줄에 쌓는다 */
function entry(g){
  var p = problem(g);
  var last = g.log[g.log.length - 1];
  if (last && last.w === p.w && !last.done) return last;
  var e = { w: p.w, stage: g.stage, me: 0, ai: 0 };
  g.log.push(e);
  return e;
}

/* ---------- 흐름 ---------- */
var timer = null;
var busy = false;
var fresh = -1;
export function stopSolo(){ clearTimeout(timer); timer = null; busy = false; lull = ""; }

var view = null;
var game = null;

export function renderSolo(v){
  view = v;
  game = loadSolo();
  if (!game){ nav.set("/sim"); return; }
  stopSolo();
  if (game.phase === "start" || game.phase === "making") return startProblem();
  if (game.phase === "hints") return paint(), schedule(600);
  paint();
}

/* AI 모드면 문제를 그때그때 AI에게 받는다 — 안 되면 단어장 문제 그대로 */
async function startProblem(){
  var g = game;
  g.stage = 1; g.hints = []; g.guesses = []; g.extra = false;
  if (g.src === "ai" && !problem(g).ai){
    g.phase = "making";
    paint();
    var avoid = soloStats().recent.concat(g.problems.map(function(p){ return p.w; }));
    var p = await Sim.problem(avoid);
    if (game !== g) return;
    if (p && usableHints(p).length >= 14){ p.ai = true; g.problems[g.i] = p; }
    else {
      g.problems[g.i].ai = true;   /* 다시 묻지 않는다 */
      toast("AI가 문제를 내지 못해 기본 문제로 이어 갑니다.");
    }
  }
  startStage();
}

function startStage(){
  var g = game;
  g.plan = stagePlan(problem(g), g.stage, g.hints);
  g.shown = 0;
  g.extra = false;
  g.phase = "hints";
  save(g);
  paint();
  schedule(900);
}

function schedule(ms){
  clearTimeout(timer);
  timer = setTimeout(revealNext, ms);
}

/* 한 단계의 힌트가 끝나는 두 길: 95%를 넘는 힌트(잠깐 빛나고 끝) · 끝내 못 넘김(AI가 가장 가까운 말을 공개) */
var lull = "";
function stageHints(g){ return g.hints.filter(function(x){ return x.stage === g.stage && !x.reveal; }); }
function stageHit(g){ return stageHints(g).some(function(x){ return x.s >= RULES.cut; }); }
function stageRevealed(g){ return g.hints.some(function(x){ return x.stage === g.stage && x.reveal; }); }

function addReveal(g){
  var n = nearestFromList(problem(g), g.hints);
  if (!n) return false;
  g.hints.push({ w: n.w, s: n.s, stage: g.stage, reveal: true });
  return true;
}

function revealNext(){
  var g = game;
  if (!g || g.phase !== "hints") return;
  var h = g.plan[g.shown];
  if (!h || stageHit(g)) return finishStage();
  g.hints.push({ w: h.w, s: h.s, stage: g.stage });
  g.shown++;
  fresh = g.hints.length - 1;
  save(g);
  if (h.s >= RULES.cut){
    lull = "hit";
    paint();
    clearTimeout(timer);
    timer = setTimeout(endHints, 1500);
    return;
  }
  if (g.shown >= g.plan.length || stageHints(g).length >= RULES.maxHints){
    lull = "reveal";
    paint();
    clearTimeout(timer);
    timer = setTimeout(finishStage, 1400);
    return;
  }
  paint();
  schedule(1150 + Math.random() * 450);
}

function finishStage(){
  var g = game;
  clearTimeout(timer);
  if (!stageHit(g) && !stageRevealed(g) && addReveal(g)){
    fresh = g.hints.length - 1;
    lull = "shown";
    save(g);
    paint();
    timer = setTimeout(endHints, 1700);
    return;
  }
  endHints();
}

function revealAll(){
  var g = game;
  clearTimeout(timer);
  while (g.phase === "hints" && !stageHit(g)){
    var h = g.plan[g.shown];
    if (!h) break;
    g.hints.push({ w: h.w, s: h.s, stage: g.stage });
    g.shown++;
  }
  if (!stageHit(g) && !stageRevealed(g)) addReveal(g);
  fresh = -1;
  endHints();
}

function endHints(){
  var g = game;
  clearTimeout(timer);
  lull = "";
  g.phase = "guess";
  save(g);
  paint();
  var input = view.querySelector("#solo-guess");
  if (input && matchMedia("(pointer: fine)").matches) input.focus();
}

async function submit(input){
  if (busy) return;
  var g = game;
  var word = String(input.value || "").trim();
  if (!word) return flag(input, "답을 적어 주세요.");
  if (!/^[가-힣\s]+$/.test(word)) return flag(input, "답은 한글로 적어 주세요.");
  if (g.guesses.some(function(x){ return x.stage === g.stage && norm(x.w) === norm(word); })) return flag(input, "이미 낸 답입니다.");
  var p = problem(g);
  if (isAnswer(p, word)){
    var pts = guessPoints(roundOf(g));
    g.me += pts;
    g.guesses.push({ w: word, s: 100, stage: g.stage, ok: true });
    var e = entry(g);
    e.me += pts; e.stage = g.stage;
    g.phase = "right";
    save(g);
    paint();
    return;
  }
  busy = true;
  input.disabled = true;
  var got = await Sim.score(p, [word]);
  busy = false;
  if (game !== g) return;
  g.guesses.push({ w: word, s: got[word], stage: g.stage, ok: false });
  g.phase = "wrong";
  save(g);
  paint();
}

function usePiece(){
  var g = game;
  if (g.pieces <= 0 || g.extra) return;
  g.pieces--;
  g.extra = true;
  g.phase = "guess";
  save(g);
  paint();
  var input = view.querySelector("#solo-guess");
  if (input) input.focus();
}

/* 이 단계는 놓쳤다 — AI가 단계만큼 가져간다 */
function giveStage(){
  var g = game;
  var pts = setterPoints(g.stage, roundOf(g));
  g.ai += pts;
  var e = entry(g);
  e.ai += pts; e.stage = g.stage;
  if (g.stage < RULES.stages){
    g.stage++;
    startStage();
    return;
  }
  e.miss = true;
  g.phase = "miss";
  save(g);
  paint();
}

function nextProblem(){
  var g = game;
  if (g.log.length) g.log[g.log.length - 1].done = true;
  if (g.i + 1 >= TOTAL){
    g.phase = "done";
    save(g);
    record(g);
    paint();
    window.scrollTo(0, 0);
    return;
  }
  g.i++;
  g.phase = "start";
  save(g);
  window.scrollTo(0, 0);
  startProblem();
}

function quit(){
  if (game && game.phase === "done"){ nav.go("/sim"); return; }
  openAskDialog({ title: "그만하시겠습니까?", body: "진행은 이 기기에 남아, 게임 화면에서 이어서 할 수 있습니다.", okLabel: "그만하기" }, function(){
    stopSolo();
    nav.go("/sim");
  });
}

/* ---------- 그리기 ---------- */
function paint(){
  var g = game;
  if (!view) return;
  view.innerHTML = "";
  if (g.phase === "done") return paintDone();

  var round = roundOf(g);
  var right = el('<div class="top-stats"></div>');
  right.appendChild(scorePair(g.me, g.ai, "나", "AI"));
  right.appendChild(gemPill(g.pieces));
  view.appendChild(playTop({
    title: round + "라운드 · 문제 " + ((g.i % PER_ROUND) + 1) + "/" + PER_ROUND,
    sub: round === 2 ? '<span class="x2">승점 2배</span>' : '출제자 AI',
    right: right,
    onLeft: quit
  }));

  var main = el('<main class="play"></main>');
  view.appendChild(main);

  if (g.phase === "making"){
    main.appendChild(stepper(1, round, "AI"));
    main.appendChild(boardCard([], { stage: 1, thinking: "AI가 문제를 내는 중" }));
    view.appendChild(dock('<div class="dock-status">' + dotsHtml() + '<span>새 문제를 받는 중입니다</span></div>'));
    return;
  }

  var p = problem(g);
  var over = g.phase === "right" || g.phase === "miss";
  main.appendChild(stepper(g.stage, round, "AI", over));

  if (over){
    main.appendChild(revealCard(p, {
      tone: g.phase === "right" ? "good" : "",
      kicker: g.phase === "right" ? "정답" : "숨긴 단어",
      extra: closeWords(p, g.hints)
    }));
  }

  var closed = {};
  for (var s = 1; s < g.stage; s++) closed[s] = true;
  if (g.phase !== "hints") closed[g.stage] = true;
  main.appendChild(boardCard(g.hints, {
    stage: g.stage, closedStages: closed, freshIndex: fresh,
    thinking: g.phase !== "hints" || lull === "hit" || lull === "shown" ? "" :
      lull === "reveal" ? "95%를 넘지 못했습니다 · AI가 가장 가까운 말을 공개합니다" : "AI가 힌트를 고르는 중",
    empty: "아직 힌트가 없습니다."
  }));
  fresh = -1;

  if (g.guesses.length){
    var gw = el('<section class="mine"><p class="mine-k">내 답</p><div class="mine-row"></div></section>');
    g.guesses.forEach(function(x){
      var chip = el('<span class="mine-chip ' + (x.ok ? "ok" : "no") + '">' + icon(x.ok ? "check" : "x") + '<b></b>' +
        (x.ok ? '' : '<small class="mono">' + (x.s == null ? "—" : pct(x.s) + "%") + '</small>') + '</span>');
      chip.querySelector("b").textContent = x.w;
      gw.querySelector(".mine-row").appendChild(chip);
    });
    main.appendChild(gw);
  }

  view.appendChild(dockFor(g, p, round));

  /* 새 힌트가 화면 밖이면 따라 내려간다 */
  var last = view.querySelector(".hrow.fresh, .hrow.thinking");
  if (last){
    var r = last.getBoundingClientRect();
    var dockH = (view.querySelector(".dock") || { offsetHeight: 0 }).offsetHeight;
    if (r.bottom > innerHeight - dockH - 8) window.scrollBy({ top: r.bottom - (innerHeight - dockH - 24), behavior: "smooth" });
  }
}

function dotsHtml(){ return '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>'; }

function dock(inner){
  var d = el('<div class="dock"><div class="dock-in"></div></div>');
  if (typeof inner === "string") d.firstChild.innerHTML = inner; else d.firstChild.appendChild(inner);
  return d;
}

function dockFor(g, p, round){
  var stake = setterPoints(g.stage, round);

  if (g.phase === "hints"){
    var n = stageHints(g).length;
    var d = dock('<div class="dock-status">' + dotsHtml() + '<span>' + g.stage + '단계 힌트 <b class="mono">' + n + '</b>개째</span>' +
      '<button class="quietbtn dock-skip" type="button">한꺼번에 보기' + icon("go") + '</button></div>');
    ripple(d.querySelector(".dock-skip"), revealAll);
    return d;
  }

  if (g.phase === "guess"){
    var form = el('<form class="ask" autocomplete="off">' +
      '<div class="ask-row"><input id="solo-guess" class="ask-in" type="text" inputmode="text" enterkeyhint="send" maxlength="12" ' +
        'autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="숨긴 단어는 무엇일까요?" aria-label="정답">' +
      '<button class="ask-go" type="submit" aria-label="제출">' + icon("send") + '</button></div>' +
      '<div class="ask-meta"><span>' + (g.extra ? '<b class="gem-on">' + icon("gem") + '피스로 한 번 더</b> · ' : '') +
        '맞히면 <b>+' + guessPoints(round) + '</b> · 틀리면 AI <b>+' + stake + '</b></span>' +
        '<button class="quietbtn ask-pass" type="button">넘기기</button></div>' +
    '</form>');
    form.addEventListener("submit", function(e){ e.preventDefault(); submit(form.querySelector("input")); });
    ripple(form.querySelector(".ask-pass"), giveStage);
    return dock(form);
  }

  if (g.phase === "wrong"){
    var last = g.guesses[g.guesses.length - 1];
    var canPiece = g.pieces > 0 && !g.extra;
    var box = el('<div class="verdict bad">' +
      '<p class="verdict-t">' + icon("x") + '<span><b></b>' + josa(last.w, "은", "는") + ' 아닙니다' +
        (last.s == null ? '' : ' · 유사도 <b class="mono">' + pct(last.s) + '%</b>') + '</span></p>' +
      '<div class="verdict-acts">' +
        (canPiece ? '<button class="btn btn-quiet v-piece" type="button">' + icon("gem") + '한 번 더 <small class="mono">' + g.pieces + '</small></button>' : '') +
        '<button class="btn btn-primary v-next" type="button">' + (g.stage < RULES.stages ? (g.stage + 1) + '단계로' : '정답 보기') +
          ' <small>AI +' + stake + '</small></button>' +
      '</div></div>');
    box.querySelector(".verdict-t b").textContent = "‘" + last.w + "’";
    if (canPiece) ripple(box.querySelector(".v-piece"), usePiece);
    ripple(box.querySelector(".v-next"), giveStage);
    return dock(box);
  }

  if (g.phase === "right" || g.phase === "miss"){
    var lastLog = g.log[g.log.length - 1] || { me: 0, ai: 0 };
    var ok = g.phase === "right";
    var end = g.i + 1 >= TOTAL;
    var roundEnd = g.i + 1 === PER_ROUND;
    var v = el('<div class="verdict ' + (ok ? "good" : "") + '">' +
      '<p class="verdict-t">' + icon(ok ? "check" : "flag") + '<span>' +
        (ok ? g.stage + '단계에서 맞혔습니다 · <b>+' + lastLog.me + '점</b>' : '이번 문제는 AI가 <b>' + lastLog.ai + '점</b>을 가져갑니다') +
      '</span></p>' +
      '<div class="verdict-acts"><button class="btn btn-primary v-next" type="button">' +
        (end ? "결과 보기" : roundEnd ? "2라운드로 · 승점 2배" : "다음 문제") + icon("go") + '</button></div>' +
    '</div>');
    ripple(v.querySelector(".v-next"), nextProblem);
    return dock(v);
  }
  return dock("");
}

/* 공개된 뒤에는 AI가 준비해 두었던 가까운 말을 몇 개 보여 준다 — 다음 판의 감을 잡게 */
function closeWords(p, shown){
  var seen = {};
  shown.forEach(function(h){ seen[norm(h.w)] = true; });
  var near = usableHints(p).filter(function(h){ return !seen[norm(h.w)]; }).slice(0, 4);
  if (!near.length) return null;
  var line = el('<p class="reveal-near">못 본 가까운 말 <span></span></p>');
  line.querySelector("span").innerHTML = near.map(function(h){ return esc(h.w) + ' <b class="mono">' + pct(h.s) + '</b>'; }).join(" · ");
  return line;
}

function paintDone(){
  var g = game;
  var win = g.me > g.ai, draw = g.me === g.ai;
  var wrap = el('<div class="result pad">' +
    '<div class="result-hero ' + (win ? "win" : draw ? "draw" : "lose") + '">' +
      '<span class="result-ic">' + icon(win ? "trophy" : draw ? "flag" : "spark") + '</span>' +
      '<h2>' + (win ? "AI를 이겼습니다" : draw ? "비겼습니다" : "AI가 이겼습니다") + '</h2>' +
      '<div class="result-score"><span><small>나</small><b class="mono">' + g.me + '</b></span><i>:</i><span><small>AI</small><b class="mono">' + g.ai + '</b></span></div>' +
    '</div>' +
  '</div>');
  var card = el('<section class="card log"><div class="card-head"><h3>문제 ' + TOTAL + '개</h3></div></section>');
  g.problems.forEach(function(p, i){
    var l = g.log.filter(function(x){ return x.w === p.w; })[0] || { me: 0, ai: 0, stage: 0 };
    var row = el('<div class="logrow">' +
      '<span class="logrow-n mono">' + (i + 1) + '</span>' +
      '<span class="logrow-w"><b></b><small>' + (i < PER_ROUND ? "1라운드" : "2라운드 · ×2") + '</small></span>' +
      '<span class="logrow-r ' + (l.me ? "ok" : "no") + '">' + (l.me ? l.stage + "단계 정답" : "놓침") + '</span>' +
      '<span class="logrow-p mono">' + (l.me ? "+" + l.me + (l.ai ? '<small>AI +' + l.ai + '</small>' : '') : "AI +" + l.ai) + '</span>' +
    '</div>');
    row.querySelector("b").textContent = p.w;
    card.appendChild(row);
  });
  wrap.appendChild(card);
  var acts = el('<div class="result-acts">' +
    '<button class="btn btn-primary r-again" type="button">' + icon("refresh") + '한 판 더</button>' +
    '<button class="btn btn-quiet r-out" type="button">게임으로 돌아가기</button>' +
  '</div>');
  ripple(acts.querySelector(".r-again"), function(){ newSolo(g.src); renderSolo(view); });
  ripple(acts.querySelector(".r-out"), function(){ nav.go("/sim"); });
  wrap.appendChild(acts);
  view.appendChild(wrap);
}

export function soloProgress(g){
  if (!g || g.phase === "done") return "";
  return (g.i < PER_ROUND ? "1라운드" : "2라운드") + " · 문제 " + ((g.i % PER_ROUND) + 1) + "/" + PER_ROUND + " · " + g.me + " : " + g.ai;
}
export { mult };

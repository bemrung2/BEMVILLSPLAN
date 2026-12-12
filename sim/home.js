/* 첫 화면(게임 고르기)과 AI 유사도의 로비.
 *
 *   "#/"      게임 목록 — 지금은 AI 유사도 하나
 *   "#/sim"   AI 유사도: 혼자 풀기 · 같이 하기 · 규칙 · 기록 */
import { el, esc, icon, ripple } from "../ui/dom.js";
import { openAskDialog } from "../ui/sheet.js";
import { themeButton } from "../ui/theme.js";
import { brandMark, buildStamp } from "../ui/shell.js";
import { Sim } from "./score.js";
import { hintRow, rulesList, pointsTable, openRules, avatar } from "./view.js";
import { loadSolo, clearSolo, newSolo, soloStats, soloProgress, TOTAL } from "./solo.js";
import { loadParty, resetParty, partyProgress } from "./party.js";

var nav = null;
export function wireHome(n){ nav = n; }

/* AI가 켜졌는지 — 알약 하나로 말한다 */
function aiPill(){
  var on = Sim.online;
  var cls = on === true ? "on" : on === false ? "off" : "wait";
  var label = on === true ? "AI 채점" : on === false ? "단어장 모드" : "AI 확인 중";
  return '<span class="ai-pill ' + cls + '"><i></i>' + label + '</span>';
}

/* ---------- 첫 화면 ---------- */
export function renderHome(view){
  view.innerHTML = "";
  var wrap = el('<div class="pad home"></div>');
  var head = el('<div class="page-head"><div class="page-title">' + brandMark() + '</div></div>');
  head.appendChild(themeButton(function(){ renderHome(view); }));
  wrap.appendChild(head);
  wrap.appendChild(el('<p class="home-lead">데블스플랜 같은 두뇌 게임의 문제를 냅니다.</p>'));

  /* 게임 카드: 이름 · 한 줄 · 작은 힌트 판 미리보기 */
  var card = el('<button class="game-card t-sim" type="button">' +
    '<span class="gc-top"><span class="gc-ic">' + icon("spark") + '</span>' +
      '<span class="gc-id"><b>AI 유사도</b><small>히든 워드</small></span>' + aiPill() + '</span>' +
    '<span class="gc-lead">힌트마다 매겨지는 AI 유사도만 보고 숨긴 단어를 맞힙니다.</span>' +
    '<span class="gc-board"><span class="gc-hidden"><i>?</i><i>?</i></span><ol class="hlist mini"></ol></span>' +
    '<span class="gc-foot"><span class="gc-tags"><span>혼자 · AI 출제</span><span>2–8명</span></span><span class="gc-go">' + icon("go") + '</span></span>' +
  '</button>');
  var mini = card.querySelector(".hlist");
  [{ w: "하늘", s: 61.9 }, { w: "갯벌", s: 85.4 }, { w: "바닷가", s: 93.0 }, { w: "호수", s: 95.2 }].forEach(function(h, i){
    mini.appendChild(hintRow(h, i + 1, {}));
  });
  var going = soloProgress(loadSolo()) || partyProgress(loadParty());
  if (going) card.querySelector(".gc-tags").insertAdjacentHTML("afterbegin", '<span class="going">이어서 하기</span>');
  ripple(card, function(){ nav.go("/sim"); });
  wrap.appendChild(card);

  wrap.appendChild(el('<div class="game-card soon" aria-disabled="true"><span class="gc-ic">' + icon("plus") + '</span><span>다음 게임을 준비하고 있습니다.</span></div>'));
  wrap.appendChild(buildStamp());
  view.appendChild(wrap);
}

/* ---------- AI 유사도 로비 ---------- */
export function renderLobby(view){
  view.innerHTML = "";
  var wrap = el('<div class="pad lobby"></div>');
  var head = el('<div class="hero-top"><button class="icon-btn hero-back" type="button" aria-label="뒤로">' + icon("back") + '</button>' +
    '<div class="hero-id"><h1 class="hero-title">AI 유사도</h1>' + aiPill() + '</div>' +
    '<button class="icon-btn" type="button" aria-label="규칙">' + icon("book") + '</button></div>');
  ripple(head.querySelector(".hero-back"), function(){ nav.go("/"); });
  ripple(head.querySelectorAll(".icon-btn")[1], openRules);
  wrap.appendChild(head);
  wrap.appendChild(el('<p class="hero-lead">데블스 플랜 시즌 3의 ‘히든 워드’를 옮겼습니다.</p>'));
  view.appendChild(wrap);

  view.appendChild(soloCard(view));
  view.appendChild(partyCard());

  var rules = el('<section class="card t-rules"><div class="card-head"><h3>규칙</h3></div></section>');
  rules.appendChild(rulesList());
  rules.appendChild(pointsTable());
  view.appendChild(rules);

  var st = soloStats();
  var rec = el('<section class="card t-rec"><div class="card-head"><h3>혼자 풀기 기록</h3></div></section>');
  if (!st.played){
    rec.appendChild(el('<p class="card-empty">아직 기록이 없습니다.</p>'));
  } else {
    var best = st.best ? st.best.me + " : " + st.best.ai : "—";
    rec.appendChild(el('<div class="stats">' +
      '<span><b class="mono">' + st.played + '</b><small>판</small></span>' +
      '<span><b class="mono">' + st.won + '</b><small>이김</small></span>' +
      '<span><b class="mono">' + Math.round(st.won / st.played * 100) + '%</b><small>승률</small></span>' +
      '<span><b class="mono">' + best + '</b><small>최고 점수</small></span>' +
    '</div>'));
  }
  view.appendChild(rec);

  if (Sim.online === false){
    view.appendChild(el('<p class="ai-note">' + icon("alert") + '<span>' + esc(Sim.why || "AI가 꺼져 있습니다.") +
      ' 기본 단어장 48문제로 진행합니다.</span></p>'));
  } else if (Sim.online === true && Sim.model){
    view.appendChild(el('<p class="ai-note on">' + icon("spark") + '<span>유사도는 Claude가 잽니다.</span></p>'));
  }
  view.appendChild(buildStamp());
}

/* 혼자 풀기 — 이어서 하기가 있으면 그것이 먼저 */
var soloSrc = "bank";
function soloCard(view){
  var saved = loadSolo();
  var going = soloProgress(saved);
  var card = el('<section class="card mode t-solo">' +
    '<div class="mode-top"><span class="mode-ic">' + icon("user") + '</span>' +
      '<div class="mode-id"><h2>혼자 풀기</h2><p>AI가 출제하고 내가 맞힙니다 · 문제 ' + TOTAL + '개</p></div></div>' +
  '</section>');
  if (going){
    var cont = el('<div class="mode-going"><span class="going-dot"></span><span>' + esc(going) + '</span></div>');
    card.appendChild(cont);
    var acts = el('<div class="mode-acts">' +
      '<button class="btn btn-primary" type="button">이어서 하기' + icon("go") + '</button>' +
      '<button class="btn btn-quiet sm" type="button">새로 시작</button></div>');
    ripple(acts.children[0], function(){ nav.go("/sim/solo"); });
    ripple(acts.children[1], function(){
      openAskDialog({ title: "새로 시작하시겠습니까?", body: "하던 판은 지워집니다.", okLabel: "새로 시작" }, function(){
        clearSolo();
        renderLobby(view);
      });
    });
    card.appendChild(acts);
    return card;
  }
  if (Sim.online !== true) soloSrc = "bank";
  var src = el('<div class="seg" role="radiogroup" aria-label="출제 방식">' +
    '<button type="button" role="radio" data-v="bank"><b>기본 문제</b><small>바로 시작</small></button>' +
    '<button type="button" role="radio" data-v="ai"><b>AI 새 문제</b><small>' + (Sim.online === true ? "문제마다 새로 냅니다" : "AI가 꺼져 있습니다") + '</small></button>' +
  '</div>');
  Array.prototype.forEach.call(src.children, function(b){
    var v = b.getAttribute("data-v");
    b.setAttribute("aria-checked", String(v === soloSrc));
    if (v === "ai" && Sim.online !== true) b.disabled = true;
    ripple(b, function(){
      soloSrc = v;
      Array.prototype.forEach.call(src.children, function(c){ c.setAttribute("aria-checked", String(c === b)); });
    });
  });
  card.appendChild(src);
  var go = el('<div class="mode-acts"><button class="btn btn-primary" type="button">시작' + icon("go") + '</button></div>');
  ripple(go.firstChild, function(){ newSolo(soloSrc); nav.go("/sim/solo"); });
  card.appendChild(go);
  return card;
}

function partyCard(){
  var saved = loadParty();
  var going = partyProgress(saved);
  var card = el('<section class="card mode t-party">' +
    '<div class="mode-top"><span class="mode-ic">' + icon("people") + '</span>' +
      '<div class="mode-id"><h2>같이 하기</h2><p>휴대폰 한 대를 돌려 가며 · 2–8명</p></div></div>' +
  '</section>');
  if (going){
    card.appendChild(el('<div class="mode-going"><span class="going-dot"></span><span>' + esc(going) + '</span>' +
      '<span class="mode-faces">' + saved.players.slice(0, 5).map(function(p, i){ return avatar(p.name, i, "sm"); }).join("") + '</span></div>'));
  }
  var acts = el('<div class="mode-acts"><button class="btn btn-primary" type="button">' + (going ? "이어서 하기" : "플레이어 정하기") + icon("go") + '</button></div>');
  ripple(acts.firstChild, function(){ nav.go("/sim/party"); });
  if (going){
    var fresh = el('<button class="btn btn-quiet sm" type="button">새로 시작</button>');
    ripple(fresh, function(){
      openAskDialog({ title: "새로 시작하시겠습니까?", body: "점수와 진행이 지워집니다. 플레이어 이름은 남습니다.", okLabel: "새로 시작" }, function(){
        resetParty();
        nav.go("/sim/party");
      });
    });
    acts.appendChild(fresh);
  }
  card.appendChild(acts);
  return card;
}

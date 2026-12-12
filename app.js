/* BEMVILLSPLAN — 데블스 플랜 같은 두뇌 게임의 문제를 내는 곳.
 *
 *   ui/    어느 화면이든 쓰는 부품: 창 · 아이콘 · 알림 · 주소 · 밝기
 *   sim/   AI 유사도(히든 워드): 규칙 · 단어장 · 채점 · 화면
 *   api/   서버 함수: Claude가 유사도를 잰다 (api/sim.js)
 *
 *   "#/"            게임 목록
 *   "#/sim"         AI 유사도 로비
 *   "#/sim/solo"    혼자 풀기 (AI가 출제)
 *   "#/sim/party"   같이 하기 (휴대폰 한 대를 돌려 가며) */
import { Theme } from "./ui/theme.js";
import { Router } from "./ui/router.js";
import { closeOverlay } from "./ui/sheet.js";
import { Sim } from "./sim/score.js";
import { renderHome, renderLobby, wireHome } from "./sim/home.js";
import { renderSolo, stopSolo, wireSolo, loadSolo } from "./sim/solo.js";
import { renderParty, stopParty, wireParty } from "./sim/party.js";

var view = null;
var wasOn = "";
/* 깊이가 깊은 화면으로 가면 오른쪽에서, 얕은 화면으로 오면 왼쪽에서 */
var DEPTH = { home: 0, lobby: 1, solo: 2, party: 2 };

function slide(next){
  if (next === wasOn) return;
  var back = wasOn && DEPTH[next] < DEPTH[wasOn];
  var first = !wasOn;
  wasOn = next;
  document.body.setAttribute("data-screen", next);
  if (first) return;
  window.scrollTo(0, 0);
  view.classList.remove("slide-in", "slide-back");
  void view.offsetWidth;
  view.classList.add(back ? "slide-back" : "slide-in");
  view.addEventListener("animationend", function off(){
    view.classList.remove("slide-in", "slide-back");
    view.removeEventListener("animationend", off);
  });
}

function route(path, segs){
  closeOverlay();
  stopSolo();
  stopParty();
  if (segs[0] === "sim" && segs[1] === "solo"){
    if (!loadSolo()){ Router.set("/sim"); return; }
    slide("solo");
    renderSolo(view);
    return;
  }
  if (segs[0] === "sim" && segs[1] === "party"){
    slide("party");
    renderParty(view);
    return;
  }
  if (segs[0] === "sim"){
    slide("lobby");
    renderLobby(view);
    return;
  }
  if (path !== "/" && path !== ""){ Router.set("/"); return; }
  slide("home");
  renderHome(view);
}

(function start(){
  Theme.apply();
  view = document.getElementById("view");
  var nav = {
    go: function(p){ Router.go(p); },
    set: function(p){ Router.set(p); }
  };
  wireHome(nav);
  wireSolo(nav);
  wireParty(nav);
  /* AI가 켜졌는지는 기다리지 않는다 — 알게 되면 첫 화면과 로비만 다시 그린다 */
  Sim.onChange(function(){
    if (wasOn === "home") renderHome(view);
    else if (wasOn === "lobby") renderLobby(view);
  });
  Sim.check();
  if (!location.hash){
    var r = Router.remembered();
    if (r && r !== "/") history.replaceState(null, "", "#" + r);
  }
  Router.start(route);
})();

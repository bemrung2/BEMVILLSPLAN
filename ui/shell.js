/* 앱의 이름표와 맨 아래 한 줄. */
import { el } from "./dom.js";

export var BUILD = "2026.12.12 · r1";

/* 이름은 BEMVILLSPLAN. 앞은 글자색 그대로, 뒤는 색으로 — BEMTRIP · BEMESTATE와 같은 꼴이다.
   index.html의 기다리는 화면에도 같은 글자가 적혀 있다. */
export function brandMark(){
  return '<h1 class="brand"><span class="brand-a">BEM</span><span class="brand-b">VILLSPLAN</span></h1>';
}

export function buildStamp(){
  return el('<p class="build-stamp mono">build ' + BUILD + '</p>');
}

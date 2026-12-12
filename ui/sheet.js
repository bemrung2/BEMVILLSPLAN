/* 창 — 아래에서 올라오는 시트와 가운데 뜨는 작은 창. BEMTRIP · BEMESTATE의 것과 같은 몸짓이다:
   바탕은 옅어지며 깔리고, 시트는 밑에서 올라오고, 가운데 창은 살짝 커지며 선다.
   닫을 때는 .leaving을 붙여 170ms 뒤에 치운다 — 노드를 직접 지우지 않는다. */
import { el, esc, icon, ripple, toast } from "./dom.js";

var overlay = null;
function host(){
  return overlay || (overlay = document.getElementById("overlay"));
}
var LEAVE_MS = 170;
function open(){
  return Array.prototype.filter.call(host().children, function(n){ return !n._leaving; });
}
/* 창이 떠 있는 동안 뒤의 화면은 구르지 않는다. 알림도 창의 단추를 가리지 않게 올라선다. */
function lock(){ document.documentElement.classList.toggle("modal-open", open().length > 0); }
function leave(node){
  if (!node || node._leaving) return;
  node._leaving = true;
  node.classList.add("leaving");
  lock();
  setTimeout(function(){ if (node.parentNode) node.parentNode.removeChild(node); }, LEAVE_MS);
}
export function closeOverlay(){ Array.prototype.slice.call(host().children).forEach(leave); }
export function showOverlay(node){ host().appendChild(node); lock(); }
/* 창 위에 창을 띄울 때는 그 하나만 닫는다 */
export function closeTop(node){ leave(node); }
export function anyOpen(){ return open().length > 0; }

/* Esc는 맨 위의 창 하나를 닫는다 */
document.addEventListener("keydown", function(e){
  if (e.key !== "Escape") return;
  var top = open().pop();
  if (!top) return;
  e.preventDefault();
  if (top._shut) top._shut(); else leave(top);
});

/* 비어 있거나 틀린 칸은 그 칸이 말한다 — 테두리가 붉어지고 한 번 흔들린다. 다시 적기 시작하면 풀린다. */
export function flag(input, said){
  if (said) toast(said, true);
  if (!input) return;
  input.classList.remove("bad");
  void input.offsetWidth;
  input.classList.add("bad");
  if (input.focus) input.focus();
  function clear(){ input.classList.remove("bad"); input.removeEventListener("input", clear); }
  input.addEventListener("input", clear);
}

/* 묻는 창. 두 단추가 반씩 나눠 선다 — 하려는 일은 색으로, 물러서는 일은 옅은 면으로. */
export function openAskDialog(opts, onYes, onNo){
  var scrim = el('<div class="scrim mid"><div class="dialog ask" role="alertdialog" aria-modal="true">' +
    '<h3>' + esc(opts.title) + '</h3>' +
    (opts.body ? '<p class="dialog-body">' + esc(opts.body) + '</p>' : '') +
    '<div class="dialog-actions"><span class="spacer"></span>' +
      '<button class="btn-text" data-a="no">' + esc(opts.noLabel || "취소") + '</button>' +
      '<button class="btn-text ' + (opts.danger ? "danger" : "go") + '" data-a="yes">' + esc(opts.okLabel || "확인") + '</button>' +
    '</div></div></div>');
  function no(){ closeTop(scrim); if (onNo) onNo(); }
  scrim._shut = no;
  scrim.querySelector('[data-a="no"]').addEventListener("click", no);
  scrim.addEventListener("click", function(e){ if (e.target === scrim) no(); });
  scrim.querySelector('[data-a="yes"]').addEventListener("click", function(){
    closeTop(scrim);
    onYes();
  });
  showOverlay(scrim);
}

/* 아래에서 올라오는 시트. 손잡이와 제목 줄을 끌어내리면 닫힌다. */
export function sheetShell(title, sub){
  var s = el(
    '<div class="scrim"><div class="sheet" role="dialog" aria-modal="true">' +
      '<div class="sheet-grip"></div>' +
      '<div class="sheet-head"><div style="flex:1;min-width:0">' +
        '<p class="sheet-title">' + esc(title) + '</p>' +
        (sub ? '<p class="sheet-sub">' + esc(sub) + '</p>' : '') +
      '</div><button class="icon-btn" data-x type="button" aria-label="닫기">' + icon("x") + '</button></div>' +
      '<div class="sheet-body"></div>' +
      '<div class="sheet-foot"></div>' +
    '</div></div>'
  );
  s._shut = function(){ closeTop(s); };
  ripple(s.querySelector("[data-x]"), function(){ s._shut(); });
  s.addEventListener("click", function(e){ if (e.target === s) s._shut(); });
  dragToClose(s);
  return s;
}

function dragToClose(scrim){
  var sheet = scrim.querySelector(".sheet");
  var from = null, dy = 0;
  function down(e){
    if (e.target.closest("button, input, textarea, a")) return;
    from = e.clientY; dy = 0;
    sheet.style.transition = "none";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }
  function move(e){
    if (from === null) return;
    dy = Math.max(0, e.clientY - from);
    sheet.style.transform = "translateY(" + dy + "px)";
  }
  function up(){
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    if (from === null) return;
    from = null;
    sheet.style.transition = "transform 220ms cubic-bezier(0.2, 0, 0, 1)";
    sheet.style.transform = "";
    if (dy > 90) scrim._shut();
  }
  [scrim.querySelector(".sheet-grip"), scrim.querySelector(".sheet-head")].forEach(function(n){
    n.style.touchAction = "none";
    n.addEventListener("pointerdown", down);
  });
}

/* 하나만 고르는 알약 줄. 고른 것을 다시 눌러도 그대로다(비울 수 없는 값). */
export function pickRow(options, value, onPick){
  var row = el('<div class="pickrow" role="group"></div>');
  options.forEach(function(o){
    var b = el('<button class="pick" type="button" aria-pressed="' + (o.value === value) + '"></button>');
    b.textContent = o.label;
    if (o.disabled){ b.disabled = true; b.classList.add("off"); }
    ripple(b, function(){
      Array.prototype.forEach.call(row.children, function(c){ c.setAttribute("aria-pressed", String(c === b)); });
      onPick(o.value);
    });
    row.appendChild(b);
  });
  return row;
}

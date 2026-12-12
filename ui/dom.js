/* The building blocks every screen is made of — BEMTRIP · BEMESTATE와 같은 부품이다. */

export function el(html){
  var t = document.createElement("template");
  t.innerHTML = String(html).trim();
  return t.content.firstElementChild;
}

var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function esc(s){
  return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return ESC[c]; });
}

export function uid(prefix){
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export var ICONS = {
  back: '<polyline points="14 5 7 12 14 19"/>',
  go: '<polyline points="10 5 17 12 10 19"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
  check: '<polyline points="5 12.5 10 17 19 7"/>',
  x: '<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>',
  undo: '<polyline points="9 14 4 9 9 4"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  alert: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="7.6" x2="12" y2="13"/><circle cx="12" cy="16.3" r="0.7" fill="currentColor"/>',
  trash: '<polyline points="5 7 19 7"/><path d="M8 7V5a1.6 1.6 0 0 1 1.6-1.6h4.8A1.6 1.6 0 0 1 16 5v2"/><path d="M6.6 7l.8 12.2A1.6 1.6 0 0 0 9 20.7h6a1.6 1.6 0 0 0 1.6-1.5L17.4 7"/>',
  edit: '<path d="M14.5 5.5l4 4L7 21H3v-4L14.5 5.5z"/><line x1="13" y1="7" x2="17" y2="11"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><line x1="12" y1="2.5" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="21.5"/><line x1="2.5" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="21.5" y2="12"/><line x1="5.3" y1="5.3" x2="7" y2="7"/><line x1="17" y1="17" x2="18.7" y2="18.7"/><line x1="5.3" y1="18.7" x2="7" y2="17"/><line x1="17" y1="7" x2="18.7" y2="5.3"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  clock: '<circle cx="12" cy="13" r="8"/><polyline points="12 9 12 13 15 15"/><line x1="9.5" y1="2.8" x2="14.5" y2="2.8"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M16 5.6a3.2 3.2 0 0 1 0 4.8"/><path d="M17.5 14.2A5.5 5.5 0 0 1 20.5 19"/>',
  user: '<circle cx="12" cy="8.2" r="3.6"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  /* AI — 반짝이 셋. 별은 같은 굵기의 네 꼭지로 그린다 */
  spark: '<path d="M10 3.5l1.6 4.4a2 2 0 0 0 1.2 1.2L17.2 10.7l-4.4 1.6a2 2 0 0 0-1.2 1.2L10 17.9l-1.6-4.4a2 2 0 0 0-1.2-1.2L2.8 10.7l4.4-1.6a2 2 0 0 0 1.2-1.2z"/><path d="M18 14.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/><path d="M18.3 3.2l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z"/>',
  trophy: '<path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6H4.5a3 3 0 0 0 3 4"/><path d="M16.5 6h3a3 3 0 0 1-3 4"/><line x1="12" y1="13.5" x2="12" y2="17"/><path d="M8.5 20.5h7l-.7-3.5H9.2z"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.2"/><polyline points="3.6 6.6 12 13 20.4 6.6"/>',
  eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeoff: '<path d="M10 5.7a9.4 9.4 0 0 1 2-.2c6 0 9.5 6.5 9.5 6.5a16.6 16.6 0 0 1-2.4 3.2"/><path d="M6.4 7.2C3.9 8.9 2.5 12 2.5 12s3.5 6.5 9.5 6.5a9 9 0 0 0 4.6-1.2"/><path d="M9.9 9.9a2.8 2.8 0 0 0 4 4"/><line x1="3.5" y1="3.5" x2="20.5" y2="20.5"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4.5h11l-2 4 2 4H5"/>',
  /* 피스 — 깎은 보석 */
  gem: '<path d="M7 4.5h10l3.5 4.8L12 20 3.5 9.3z"/><path d="M3.5 9.3h17"/><path d="M9.6 9.3 12 20l2.4-10.7"/><path d="M7 4.5l2.6 4.8L12 4.5l2.4 4.8L17 4.5"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="8.6" cy="8.6" r="1" fill="currentColor"/><circle cx="15.4" cy="8.6" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="8.6" cy="15.4" r="1" fill="currentColor"/><circle cx="15.4" cy="15.4" r="1" fill="currentColor"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z"/>',
  send: '<path d="M4 12 20 4l-5.5 16-3-6.5z"/><line x1="11.5" y1="13.5" x2="20" y2="4"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><polyline points="19.5 4 19.5 8.5 15 8.5"/>',
  crown: '<path d="M4 18h16l1-10-5 4-4-7-4 7-5-4z"/><line x1="4" y1="21" x2="20" y2="21"/>',
  bolt: '<path d="M13 2.8 5 13.5h6l-1 7.7 8-10.7h-6z"/>',
  list: '<line x1="9" y1="7" x2="20" y2="7"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="17" x2="20" y2="17"/><circle cx="4.8" cy="7" r=".8" fill="currentColor"/><circle cx="4.8" cy="12" r=".8" fill="currentColor"/><circle cx="4.8" cy="17" r=".8" fill="currentColor"/>',
  hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12"/><path d="M11 11V4.5a1.5 1.5 0 0 1 3 0V12"/><path d="M14 11.5V6a1.5 1.5 0 0 1 3 0v7.5c0 4-2.5 7-6.2 7-2.4 0-3.9-1.1-5.3-3.2L3.8 14.6a1.5 1.5 0 0 1 2.4-1.8L8 15"/>'
};

export function icon(name, cls){
  return '<svg class="icon' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (ICONS[name] || "") + "</svg>";
}

/* A press spreads from where the finger actually landed, and the action runs
   on click. Acting on pointerdown would re-render under the finger and let the
   trailing click hit whatever replaced it — one tap, two screens. */
export function ripple(node, handler){
  node.classList.add("rip");
  node.addEventListener("pointerdown", function(e){
    if (e.button && e.button !== 0) return;
    var box = node.getBoundingClientRect();
    var size = Math.max(box.width, box.height) * 2.2;
    var ink = document.createElement("span");
    ink.className = "ink";
    ink.style.width = ink.style.height = size + "px";
    ink.style.left = (e.clientX - box.left - size / 2) + "px";
    ink.style.top = (e.clientY - box.top - size / 2) + "px";
    node.appendChild(ink);
    var done = false;
    function off(){
      if (done) return;
      done = true;
      ink.classList.add("out");
      setTimeout(function(){ ink.remove(); }, 320);
    }
    ["pointerup", "pointercancel", "pointerleave"].forEach(function(ev){
      node.addEventListener(ev, off, { once: true });
    });
    setTimeout(off, 1200);
  });
  if (handler) node.addEventListener("click", handler);
  return node;
}

/* kept for nodes that cannot host an ink layer (an <input> overlay, say) */
export function tap(node, handler){
  node.addEventListener("click", handler);
  return node;
}

var toastTimer = null, toastHold = 0;
/* `hold` is for a message that must not be buried by whatever the caller says
   next — a refusal, told after the action that seemed to succeed. */
export function toast(msg, hold){
  var now = Date.now();
  if (!hold && now < toastHold) return;
  toastHold = hold ? now + 2600 : 0;
  show(msg, null, null, 2600, "warn");
}

/* 지운 직후의 몇 초. 그 사이에 누르면 지우기 전으로 돌아간다 —
   "정말 지울까요"를 먼저 묻는 것보다 이쪽이 손이 덜 간다. */
/* 됐다는 말 — 고쳤다, 더했다, 옮겼다. 초록 체크가 앞에 선다. 거절이나 부탁은 toast()로. */
export function toastDone(msg){
  if (Date.now() < toastHold) return;
  toastHold = 0;
  show(msg, null, null, 2600, "done");
}

/* kind는 무엇을 했는지 — "delete"(기본)면 휴지통, "edit"이면 초록 체크가 앞에 선다. */
export function toastUndo(msg, undo, kind){
  toastHold = 0;
  show(msg, "되돌리기", undo, 4000, kind === "edit" ? "edit" : "delete");
}

function show(msg, label, run, ms, kind){
  var t = document.getElementById("toast");
  if (!t) return;
  t.innerHTML = "";
  t.className = "toast " + (kind || "plain");
  if (kind) t.appendChild(el('<span class="toast-ic" aria-hidden="true">' +
    icon(kind === "delete" ? "trash" : kind === "warn" ? "alert" : "check") + '</span>'));
  t.appendChild(el('<span class="toast-msg"></span>')).textContent = msg;
  if (label){
    var b = el('<button class="toast-do" type="button">' + icon("undo") + '<span></span></button>');
    b.querySelector("span").textContent = label;
    b.addEventListener("click", function(){
      t.classList.remove("show");
      clearTimeout(toastTimer);
      if (run) run();
    });
    t.appendChild(b);
    t.appendChild(el('<span class="toast-bar" aria-hidden="true" style="animation-duration:' + ms + 'ms"></span>'));
  }
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ t.classList.remove("show"); }, ms);
}

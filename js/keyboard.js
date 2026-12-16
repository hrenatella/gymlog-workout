// GYM LOG: клавиатура iOS на экране тренировки и панель выбора усилия над клавиатурой.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.
// Загружается после workout.js: использует его состояние (activePopoverKey) и функции (selectRepModifier, hideActivePopoverDOM).

// Keyboard (iOS): when a field would end up under the keyboard, iOS shifts the WHOLE screen up on its own and does not
// report it (no visualViewport events), so the bars jump around and the top of the card becomes unreachable.
// So we do it first: on tap we scroll the card ourselves until the field already stands above the keyboard
// with a gap, and only then give the field focus (without the browser's own scrolling). iOS then has nothing to shift.
const KEYBOARD_MIN_PX = 80;       // smaller changes of the visual viewport are not a keyboard
const KEYBOARD_GUESS_PX = 355;    // iPhone keyboard incl. the arrows bar (tuned on the device); used until the real height is visible
const KEYBOARD_MEASURED_TRIM_PX = 15;  // measured 370 on the iPhone - guess 355 (see getKeyboardHeight)
const KEYBOARD_GAP_PX = 75;       // gap between the bottom of the field's row and the effort panel (room for one more row)
const KEYBOARD_VISIBLE_MARGIN_PX = 8;
const NOTE_KEYBOARD_GAP_PX = 30;   // the note of the day: gap between its container and the (raw, as iOS reports it) keyboard top
const NOTE_GLIDE_MS = 260;         // the card glides up to the note instead of jumping
const KEYBOARD_SETTLE_MS = 150;
const KEYBOARD_SCROLL_MS = 450;   // how long a smooth scroll is considered to be running
const KEYBOARD_RELEASE_MS = 380;  // how long the card scrolls back after the keyboard closes
const EFFORT_PANEL_MARGIN = -2;   // panel bottom edge relative to the keyboard top (the layout of the rows does not depend on it)
const EFFORT_PANEL_BLOCK = 50;    // room reserved for the panel above the keyboard when placing rows
const EFFORT_PANEL_SIDE_PX = 14;  // side margin of the panel (the popover under the +/- buttons has the same width)
const EFFORT_PANEL_DELAY_MS = 200; // appears after the keyboard has come up

let keyboardBaseInner = window.innerHeight;   // window height without a keyboard
let keyboardScrollAnim = null;
let keyboardReleaseTimer = 0;
let noteGlideUntil = 0;       // while the content glides (transform), nothing is measured or placed again
let keyboardPlaced = null;   // where the card was put when the field got the focus: { el, slide, top }; typing returns to exactly that

// The keyboard of a text field (the note) is not the one of a number field. The last measured height of each kind is remembered
// (also between launches) and used as the expectation until the real one is reported, so the card is placed right at once.
const KB_MEMORY_KEY = 'gymlog-kb-heights';
let kbMemory = {};
try { kbMemory = JSON.parse(localStorage.getItem(KB_MEMORY_KEY)) || {}; } catch (e) { kbMemory = {}; }
let kbFocusAt = 0;
function kbKindOf(el) { return el && el.tagName === 'TEXTAREA' ? 'text' : 'num'; }
function rememberKeyboardHeight() {
  const el = getFocusedSlideField();
  const k = getMeasuredKeyboardHeight();
  if (!el || k < KEYBOARD_MIN_PX || performance.now() - kbFocusAt < 500) return;
  const kind = kbKindOf(el);
  if (kbMemory[kind] === k) return;
  kbMemory[kind] = k;
  try { localStorage.setItem(KB_MEMORY_KEY, JSON.stringify(kbMemory)); } catch (e) { /* not important */ }
}

function getMeasuredKeyboardHeight() {
  const vv = window.visualViewport;
  if (!vv) return 0;
  return Math.max(0, keyboardBaseInner - (vv.offsetTop + vv.height));
}

// While the keyboard height is only a guess, the visual viewport may be panned by iOS (offsetTop > 0): the layout
// coordinates of everything are then offsetTop higher than what is seen on the screen. This is the correction.
function getVisualPanOffset() {
  if (getMeasuredKeyboardHeight() >= KEYBOARD_MIN_PX) return 0;   // a measured height already includes offsetTop
  const vv = window.visualViewport;
  return vv && vv.offsetTop > 0 ? vv.offsetTop : 0;
}
// The measured height (visualViewport, it arrives ~100 ms after the first focus) is what iOS reports for the keyboard with its
// arrows bar: 370 px on the user's iPhone, while the layout was tuned with KEYBOARD_GUESS_PX = 355. The difference is
// subtracted, so that the gaps are the same before and after the measurement arrives.
// The effort panel is pinned to the raw keyboard height (what iOS reports; the guess is brought to the same scale)
// `el` is the field the card is being placed for: on a tap it is not focused yet, so its keyboard (the text one for the note, the number one
// for the rows) is taken from the memory, not from whatever keyboard is up right now
function expectedKeyboard(el) {
  const target = el || getFocusedSlideField();
  const remembered = kbMemory[kbKindOf(target)];
  if (!remembered) return 0;
  const k = getMeasuredKeyboardHeight();
  const cur = getFocusedSlideField();
  // nothing measured yet / just after a focus change / the field is of another kind than the keyboard that is up
  if (k < KEYBOARD_MIN_PX || performance.now() - kbFocusAt < 450 || (cur && target && kbKindOf(cur) !== kbKindOf(target))) return remembered;
  return 0;
}
function getPanelKeyboardHeight(el) {
  const exp = expectedKeyboard(el);
  if (exp) return exp;
  const k = getMeasuredKeyboardHeight();
  return k >= KEYBOARD_MIN_PX ? k : KEYBOARD_GUESS_PX + KEYBOARD_MEASURED_TRIM_PX;
}
function getKeyboardHeight(el) {
  const exp = expectedKeyboard(el);
  if (exp) return exp - KEYBOARD_MEASURED_TRIM_PX;
  const k = getMeasuredKeyboardHeight();
  return k >= KEYBOARD_MIN_PX ? k - KEYBOARD_MEASURED_TRIM_PX : KEYBOARD_GUESS_PX;
}

function getFocusedSlideField() {
  const el = document.activeElement;
  if (!el || !el.matches || !el.matches('input, textarea')) return null;
  return el.closest('.swipe-slide') ? el : null;
}

function cancelKeyboardScroll() {
  if (!keyboardScrollAnim) return;
  clearTimeout(keyboardScrollAnim.timer);
  const { slide } = keyboardScrollAnim;
  keyboardScrollAnim = null;
  slide.scrollTo({ top: slide.scrollTop, behavior: 'instant' }); // stops a smooth scroll that is still running
}

// The browser's own smooth scroll (runs off the main thread). Only this function differs from the hand-made version;
// the placing logic around it is unchanged.
function animateKeyboardScroll(slide, delta) {
  cancelKeyboardScroll();
  const target = slide.scrollTop + delta;
  if (!('scrollBehavior' in document.documentElement.style)) {
    slide.scrollTop = target;
    return;
  }
  const anim = keyboardScrollAnim = { slide, timer: 0 };
  anim.timer = setTimeout(() => { if (keyboardScrollAnim === anim) keyboardScrollAnim = null; }, KEYBOARD_SCROLL_MS);
  slide.scrollTo({ top: target, behavior: 'smooth' });
}

// ---- Effort panel pinned to the top edge of the keyboard (draft rows only; the plan row has none) ----
const FIELD_ID_RE = /^input-([wr])-(.+)-(\d+|plan)$/;
let effortPanel = null;
let effortPanelTimer = 0;

function parseFieldId(el) {
  const m = el && el.id ? FIELD_ID_RE.exec(el.id) : null;
  return m ? { field: m[1], exId: m[2], setIdx: m[3] } : null;
}

function isDraftFieldEl(el) {
  const f = parseFieldId(el);
  return !!f && f.setIdx !== 'plan';
}

function ensureEffortPanel() {
  if (effortPanel) return effortPanel;
  effortPanel = document.createElement('div');
  effortPanel.id = 'effort-panel';
  effortPanel.className = 'hidden grid grid-cols-4 gap-1.5 bg-card/95 backdrop-blur-md border border-white/20 p-1.5 rounded-2xl shadow-2xl';
  effortPanel.style.cssText = `position:fixed;left:${EFFORT_PANEL_SIDE_PX}px;right:${EFFORT_PANEL_SIDE_PX}px;z-index:90`;
  effortPanel.innerHTML = REP_MODIFIERS.map(m =>
    `<button type="button" data-mod-id="${m.id}" class="mod-choice-btn py-1.5 px-1 rounded-xl text-xs font-bold border text-center transition whitespace-nowrap">${m.label}</button>`
  ).join('');
  // taps on the panel must not take the focus from the field (the keyboard stays)
  ['touchstart', 'mousedown'].forEach(evt => effortPanel.addEventListener(evt, e => {
    e.preventDefault();
    const btn = e.target.closest('button[data-mod-id]');
    const f = parseFieldId(getFocusedSlideField());
    if (btn && f && f.setIdx !== 'plan') selectRepModifier(f.exId, parseInt(f.setIdx, 10), btn.dataset.modId);
  }, { passive: false }));
  document.body.appendChild(effortPanel);
  return effortPanel;
}

function hideEffortPanel() {
  clearTimeout(effortPanelTimer);
  effortPanelTimer = 0;
  if (effortPanel) effortPanel.classList.add('hidden');
}

function paintEffortPanel() {
  if (!effortPanel || effortPanel.classList.contains('hidden')) return;
  const f = parseFieldId(getFocusedSlideField());
  const ex = f && appState.exercises[f.exId];
  const set = ex && f.setIdx !== 'plan' ? ex.draftSets[parseInt(f.setIdx, 10)] : null;
  if (!set) return;
  effortPanel.style.bottom = `${getPanelKeyboardHeight() + EFFORT_PANEL_MARGIN - getVisualPanOffset()}px`;
  effortPanel.querySelectorAll('button').forEach(btn => {
    const meta = getModifierMeta(btn.dataset.modId);
    btn.className = `mod-choice-btn py-1.5 px-1 rounded-xl text-xs font-bold border text-center transition ${set.mod === btn.dataset.modId ? meta.activeBg : meta.idleBg} whitespace-nowrap`;
  });
}

function refreshEffortPanel(el) {
  // not together with the popover that the +/- buttons show under a row
  if (!isDraftFieldEl(el) || activePopoverKey) { hideEffortPanel(); return; }
  const panel = ensureEffortPanel();
  panel.style.bottom = `${getPanelKeyboardHeight() + EFFORT_PANEL_MARGIN - getVisualPanOffset()}px`;
  if (!panel.classList.contains('hidden')) { paintEffortPanel(); return; }   // already visible: just update
  if (effortPanelTimer) return;                                              // already waiting
  effortPanelTimer = setTimeout(() => {
    effortPanelTimer = 0;
    const f = getFocusedSlideField();
    if (f && isDraftFieldEl(f) && !activePopoverKey) {
      panel.classList.remove('hidden');
      paintEffortPanel();
    }
  }, EFFORT_PANEL_DELAY_MS);
}

// The scroll to the note field is instant (iOS must see the field above the keyboard when it gets the focus), but the content
// is moved back visually with a transform and glides to its place: the screen does not jump
function glideSlideContent(slide, distance) {
  const kids = Array.from(slide.children);
  // The native text caret does not follow a CSS transform (it would fly to the final place at once): hidden while gliding
  const field = getFocusedSlideField();
  if (field) {
    field.style.caretColor = 'transparent';
    setTimeout(() => { field.style.caretColor = ''; }, NOTE_GLIDE_MS + 40);
  }
  kids.forEach(k => { k.style.transition = 'none'; k.style.transform = `translateY(${distance}px)`; });
  void slide.offsetHeight;
  kids.forEach(k => { k.style.transition = `transform ${NOTE_GLIDE_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)`; k.style.transform = ''; });
  noteGlideUntil = performance.now() + NOTE_GLIDE_MS + 40;
  setTimeout(() => kids.forEach(k => { k.style.transition = ''; }), NOTE_GLIDE_MS + 60);
}

// Puts the bottom of the field's row exactly KEYBOARD_GAP_PX above the keyboard (scrolling the card either way).
// The last row needs no gap below it: it stands where the row before it would stand (so the gap is one row smaller).
function placeFieldAboveKeyboard(el, force = false, instant = false) {
  if (keyboardReleaseTimer) { clearTimeout(keyboardReleaseTimer); keyboardReleaseTimer = 0; }
  if (keyboardScrollAnim) {
    if (keyboardPlaced && keyboardPlaced.el === el) return; // already moving to its place
    cancelKeyboardScroll();                                 // another field got the focus: its own place counts
  }
  if (noteGlideUntil > performance.now() && keyboardPlaced && keyboardPlaced.el === el) return; // the note is gliding to its place
  const slide = el.closest('.swipe-slide');
  const kb = getKeyboardHeight(el);
  const pan = getVisualPanOffset();
  const baseLimit = window.innerHeight - kb - EFFORT_PANEL_BLOCK - KEYBOARD_GAP_PX + pan;   // the panel's place is always reserved

  // How much lower the last row may stand than the others (one row step)
  const rows = Array.from(slide.querySelectorAll('[style*="--ui-input-row-h"]')).filter(r => r.offsetParent !== null);
  const last = rows.length - 1;
  const lastShift = last >= 1 ? rows[last].getBoundingClientRect().bottom - rows[last - 1].getBoundingClientRect().bottom : 0;
  const limit = baseLimit + (last >= 1 && rows[last].contains(el) ? lastShift : 0);

  // Scroll room below the card: the same for every field (so the whole card can be scrolled while the keyboard is up),
  // just enough for the LAST row to rise to its line, and no more
  // The note container under the card is content too: it gives that much scroll room by itself (so the room for a row stays the same);
  // when the note field itself is focused, the whole room is needed to lift it above the keyboard
  const noteBox = slide.querySelector('[data-day-note-box]');
  const belowCard = noteBox && !noteBox.contains(el) ? noteBox.offsetHeight + 10 : 0;
  let bottom = el.parentElement.getBoundingClientRect().bottom;   // measured first: the padding below may depend on it
  // A row that would sit under the keyboard makes iOS shift the screen: bring it into the visible zone at once first
  // The note container is measured against the raw keyboard height (it has no gap of its own: iOS would nudge the screen)
  const inNote = !!el.closest('[data-day-note-box]');
  const visibleEdge = inNote
    ? window.innerHeight - getPanelKeyboardHeight(el) - NOTE_KEYBOARD_GAP_PX + pan
    : window.innerHeight - kb - KEYBOARD_VISIBLE_MARGIN_PX + pan;
  slide.classList.add('kb-scroll');
  let pad = Math.max(0, slide.getBoundingClientRect().bottom - (baseLimit + lastShift) - 20 - belowCard);
  if (inNote) {
    // The note must be able to rise exactly to its line: the scroll room has to cover the way up (the usual room is meant for the rows)
    // the real height of the content (scrollHeight is never less than the visible height, so it cannot be used for a short card)
    const lastKid = slide.lastElementChild;
    const contentH = lastKid ? lastKid.getBoundingClientRect().bottom - slide.getBoundingClientRect().top + slide.scrollTop : 0;
    pad = Math.max(pad, slide.scrollTop + (bottom - visibleEdge) + slide.clientHeight - contentH);
  }
  slide.style.paddingBottom = `${pad}px`;
  bottom = el.parentElement.getBoundingClientRect().bottom;   // the card may have been clamped by the new room

  const record = top => { keyboardPlaced = { el, slide, top: Math.max(0, Math.min(top, slide.scrollHeight - slide.clientHeight)) }; };
  if (window.kbLogHook) window.kbLogHook(`  place: bottom${Math.round(bottom)} edge${Math.round(visibleEdge)} kb${Math.round(kb)} panelKb${Math.round(getPanelKeyboardHeight(el))} noteBox${noteBox ? Math.round(noteBox.offsetHeight) : '-'} inNote${inNote} slideBottom${Math.round(slide.getBoundingClientRect().bottom)} ch${slide.clientHeight}`);
  // The note field stands exactly at its line (the card may also move down: a bigger gap left by another field is not wanted)
  if (bottom > visibleEdge || (inNote && bottom < visibleEdge - 1.5)) {
    const before = slide.scrollTop;
    slide.scrollTop += bottom - visibleEdge;
    bottom = el.parentElement.getBoundingClientRect().bottom; // the real position (the card may not scroll that far)
    if (inNote && slide.scrollTop !== before) {
      record(slide.scrollTop);
      glideSlideContent(slide, slide.scrollTop - before);
    }
  }
  if (!isDraftFieldEl(el) && !force) { record(slide.scrollTop); return; } // the plan row stays where it is (no panel for it): only kept above the keyboard
  const delta = bottom - limit; // >0: content up, <0: content down
  if (Math.abs(delta) < 1.5) { record(slide.scrollTop); return; }
  if (instant) { slide.scrollTop += delta; record(slide.scrollTop); return; } // the browser's own scroll-to-caret would cancel a smooth scroll
  record(slide.scrollTop + delta);
  animateKeyboardScroll(slide, delta);
}

// Keyboard closed: first scroll the card smoothly to where it will stand without the extra room below, and only then
// remove that room (removing it at once would make the card jump).
function releaseKeyboardSpace() {
  keyboardPlaced = null;
  cancelKeyboardScroll();
  hideEffortPanel();
  if (keyboardReleaseTimer) return;
  const slides = Array.from(document.querySelectorAll('.swipe-slide')).filter(s => s.style.paddingBottom || s.classList.contains('kb-scroll'));
  if (!slides.length) return;
  let wait = 0;
  slides.forEach(slide => {
    const pad = parseFloat(slide.style.paddingBottom) || 0;
    const target = Math.max(0, slide.scrollHeight - pad - slide.clientHeight);
    if (slide.scrollTop > target + 1) {
      slide.scrollTo({ top: target, behavior: 'smooth' });
      wait = KEYBOARD_RELEASE_MS;
    }
  });
  const clear = () => {
    keyboardReleaseTimer = 0;
    if (getFocusedSlideField()) return;
    slides.forEach(slide => {
      slide.classList.remove('kb-scroll');
      if (slide.style.paddingBottom) slide.style.paddingBottom = '';
    });
  };
  if (!wait) { clear(); return; }
  keyboardReleaseTimer = setTimeout(clear, wait);
}

function syncKeyboardState() {
  const el = getFocusedSlideField();
  if (!el) {
    const vv = window.visualViewport;
    if (!(vv && vv.height < keyboardBaseInner - KEYBOARD_MIN_PX)) keyboardBaseInner = window.innerHeight;
    document.body.classList.remove('kb-open');
    releaseKeyboardSpace();
    return;
  }
  document.body.classList.add('kb-open');
  placeFieldAboveKeyboard(el);
  refreshEffortPanel(el);
}

(function setupKeyboardHandling() {
  const fieldOf = t => (t && t.matches && t.matches('input, textarea') && t.closest('.swipe-slide')) ? t : null;
  let timer = null;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(syncKeyboardState, KEYBOARD_SETTLE_MS); };

  const vv = window.visualViewport;
  if (vv) {
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
  }
  document.addEventListener('focusin', () => {
    const el = getFocusedSlideField();
    kbFocusAt = performance.now();
    if (el) document.body.classList.add('kb-open');
    setTimeout(rememberKeyboardHeight, 700);
    if (activePopoverKey) hideActivePopoverDOM(); // the +/- popover gives way to the keyboard panel
    if (el) { placeFieldAboveKeyboard(el); refreshEffortPanel(el); } // also when jumping between fields with the keyboard's arrows
    schedule();
  });
  document.addEventListener('focusout', () => setTimeout(syncKeyboardState, 100));

  // The card was dragged away (the keyboard is still up) and the user starts typing: the card scrolls back,
  // so the field stands in its place above the keyboard again. Without typing nothing is moved.
  const bringBackOnTyping = () => {
    const el = getFocusedSlideField();
    if (!el || keyboardScrollAnim) return;
    const slide = el.closest('.swipe-slide');
    // back to exactly the place the card had when the field got the focus (the same for draft rows and the plan row)
    if (keyboardPlaced && keyboardPlaced.el === el && keyboardPlaced.slide === slide) {
      if (Math.abs(slide.scrollTop - keyboardPlaced.top) > 1.5) slide.scrollTop = keyboardPlaced.top;
      return;
    }
    if (isDraftFieldEl(el)) placeFieldAboveKeyboard(el, false, true);
  };
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key && e.key.length > 1 && e.key !== 'Backspace') return; // arrows, Tab, Enter... are not input
    bringBackOnTyping();
  }, true);
  document.addEventListener('beforeinput', e => { if (e.inputType && /^(insert|delete)/.test(e.inputType)) bringBackOnTyping(); }, true);

  // Tap on a field: place first, then focus without the browser's own scroll
  const focusPlaced = el => { placeFieldAboveKeyboard(el); el.focus({ preventScroll: true }); refreshEffortPanel(el); };
  let tap = null;
  document.addEventListener('touchstart', e => {
    cancelKeyboardScroll(); // a finger on the screen stops our animation
    const el = fieldOf(e.target);
    tap = el ? { el, x: e.touches[0].clientX, y: e.touches[0].clientY, moved: false } : null;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (tap && (Math.abs(e.touches[0].clientX - tap.x) > 8 || Math.abs(e.touches[0].clientY - tap.y) > 8)) tap.moved = true;
  }, { passive: true });
  document.addEventListener('touchcancel', () => { tap = null; });
  document.addEventListener('touchend', e => {
    const t = tap;
    tap = null;
    if (!t || t.moved) return;
    e.preventDefault(); // cancels the native focus, after which iOS would shift the screen
    focusPlaced(t.el);
  }, { passive: false });
  // The same for a mouse (desktop browser)
  document.addEventListener('mousedown', e => {
    const el = fieldOf(e.target);
    if (!el) return;
    e.preventDefault();
    focusPlaced(el);
  });
})();

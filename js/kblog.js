// TEMPORARY diagnostic overlay for the keyboard / note behaviour (remove js/kblog.js, its <script> and its sw.js entry afterwards).
// Shows a time line (ms since the last focus change) on the screen; it never touches the layout (fixed, pointer-events none).
(function () {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;pointer-events:none;background:rgba(0,0,0,.82);color:#9f9;font:7.5px/1.2 ui-monospace,Menlo,monospace;padding:calc(env(safe-area-inset-top) + 2px) 4px 2px;white-space:pre;overflow:hidden;max-height:46vh';
  document.body.appendChild(box);
  const lines = [];
  let t0 = performance.now();
  const MAX = 40;
  const r = n => (n === null || n === undefined || isNaN(n)) ? '-' : Math.round(n * 10) / 10;
  function log(msg) {
    lines.push(String(Math.round(performance.now() - t0)).padStart(5) + ' ' + msg);
    while (lines.length > MAX) lines.shift();
    box.textContent = lines.join('\n');
  }
  function snap() {
    const vv = window.visualViewport;
    const a = document.activeElement;
    const slide = a && a.closest && a.closest('.swipe-slide') || document.querySelector('.swipe-slide');
    const nb = slide && slide.querySelector('[data-day-note-box]');
    const kind = a && a.tagName === 'TEXTAREA' ? 'T' : (a && a.id ? a.id.replace(/^input-/, '').slice(0, 4) : '?');
    return {
      kind,
      vvh: vv ? vv.height : 0, off: vv ? vv.offsetTop : 0, ih: window.innerHeight, wy: window.scrollY,
      kb: typeof getMeasuredKeyboardHeight === 'function' ? getMeasuredKeyboardHeight() : 0,
      st: slide ? slide.scrollTop : 0, pad: slide ? parseFloat(slide.style.paddingBottom) || 0 : 0,
      sh: slide ? slide.scrollHeight : 0,
      car: (document.getElementById('exercise-carousel') || {}).scrollTop, de: document.scrollingElement ? document.scrollingElement.scrollTop : 0,
      stop: slide ? slide.getBoundingClientRect().top : 0, sbot: slide ? slide.getBoundingClientRect().bottom : 0, bt: document.body.getBoundingClientRect().top,
      nbb: nb ? nb.getBoundingClientRect().bottom : null,
      fb: a && a.parentElement && a.matches && a.matches('input,textarea') ? a.parentElement.getBoundingClientRect().bottom : null,
    };
  }
  const fmt = s => `${s.kind} kb${r(s.kb)} vv${r(s.vvh)}/${r(s.off)} ih${r(s.ih)} wy${r(s.wy)} st${r(s.st)} pad${r(s.pad)} sh${r(s.sh)} car${r(s.car)} de${r(s.de)} bt${r(s.bt)} slide${r(s.stop)}-${r(s.sbot)} note${r(s.nbb)} fld${r(s.fb)}`;

  let last = '';
  let sampling = 0;
  function sample() {
    const s = snap();
    const key = [s.vvh, s.off, s.wy, s.st, s.pad, s.nbb, s.fb, s.car, s.de, s.bt, s.stop, s.sbot].map(r).join();
    if (key !== last) { last = key; log('~ ' + fmt(s)); }
    if (performance.now() - sampling < 1500) requestAnimationFrame(sample);
  }
  function startSampling() {
    const was = performance.now() - sampling < 1500;
    sampling = performance.now();
    if (!was) requestAnimationFrame(sample);
  }
  document.addEventListener('focusin', () => { t0 = performance.now(); lines.push('------'); log('focusin ' + fmt(snap())); startSampling(); }, true);
  document.addEventListener('focusout', () => { log('focusout ' + fmt(snap())); startSampling(); }, true);
  if (window.visualViewport) {
    ['resize', 'scroll'].forEach(n => visualViewport.addEventListener(n, () => { log('vv.' + n + ' ' + fmt(snap())); startSampling(); }));
  }
  window.addEventListener('scroll', () => { log('window.scroll y=' + r(window.scrollY)); }, true);

  // what our own code does
  ['placeFieldAboveKeyboard', 'glideSlideContent', 'releaseKeyboardSpace'].forEach(name => {
    const orig = window[name];
    if (typeof orig !== 'function') return;
    window[name] = function (...args) {
      const before = snap();
      const res = orig.apply(this, args);
      const after = snap();
      log(`>${name.replace('placeFieldAboveKeyboard', 'place').replace('glideSlideContent', 'glide').replace('releaseKeyboardSpace', 'release')}${name === 'glideSlideContent' ? '(' + r(args[1]) + ')' : ''} st ${r(before.st)}->${r(after.st)} pad ${r(before.pad)}->${r(after.pad)} getKb${typeof getKeyboardHeight === 'function' ? r(getKeyboardHeight()) : ''} mem${JSON.stringify(typeof kbMemory !== 'undefined' ? kbMemory : {})}`);
      return res;
    };
  });
  window.kbLogHook = log;
  log('kblog ready ' + window.innerWidth + 'x' + window.innerHeight);
})();

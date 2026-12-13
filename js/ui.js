// GYM LOG: общие элементы интерфейса: тосты, диалог подтверждения, вкладки, CSS-переменные.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

let confirmCallback = null;

function applyDevSettingsToCSS() {
  const s = appState.devSettings || getDefaultDevSettings();
  const root = document.documentElement.style;
  root.setProperty('--ui-top-offset', `${s.topOffset}px`);
  root.setProperty('--ui-bottom-offset', `${s.bottomOffset}px`);
  root.setProperty('--ui-nav-height', `${s.navHeight}px`);
  root.setProperty('--ui-title-size', `${s.titleFontSize}px`);
  root.setProperty('--ui-goal-size', `${s.goalFontSize}px`);
  root.setProperty('--ui-note-size', `${s.noteFontSize}px`);
  root.setProperty('--ui-input-row-h', `${s.inputRowHeight}px`);
  root.setProperty('--ui-table-row-h', `${s.tableRowHeight}px`);

  const gearBtn = document.getElementById('header-gear-btn');
  if (gearBtn) {
    gearBtn.classList.toggle('hidden', !s.showGear);
  }

  const toggleSwitch = document.getElementById('gear-toggle-switch');
  const toggleKnob = document.getElementById('gear-toggle-knob');
  if (toggleSwitch && toggleKnob) {
    if (s.showGear) {
      toggleSwitch.classList.remove('bg-elevated');
      toggleSwitch.classList.add('bg-lime');
      toggleKnob.classList.add('translate-x-5', 'bg-black');
      toggleKnob.classList.remove('bg-white');
    } else {
      toggleSwitch.classList.add('bg-elevated');
      toggleSwitch.classList.remove('bg-lime');
      toggleKnob.classList.remove('translate-x-5', 'bg-black');
      toggleKnob.classList.add('bg-white');
    }
  }
}

// Toast Helper
let toastTimeout = null;

function showToast(message) {
  const toast = document.getElementById('toast');
  const text = document.getElementById('toast-text');
  text.textContent = message;
  toast.classList.remove('hidden', 'toast-enter');
  void toast.offsetWidth;
  toast.classList.add('toast-enter');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.add('hidden'), 2000);
}

function switchTab(tabName) {
  ['workout', 'charts', 'programs'].forEach(t => {
    const el = document.getElementById(`tab-${t}`);
    const nav = document.getElementById(`nav-${t}`);
    if (t === tabName) {
      el.classList.remove('hidden');
      nav.classList.remove('text-gray-400');
      nav.classList.add('text-lime');
    } else {
      el.classList.add('hidden');
      nav.classList.remove('text-lime');
      nav.classList.add('text-gray-400');
    }
  });

  if (tabName === 'workout') renderWorkoutScreen();
  else if (tabName === 'charts') initChartsScreen(getCurrentWorkoutExerciseId());
  else if (tabName === 'programs') renderProgramsScreen();
}

function autoResizeTextarea(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 'px';
}

// Confirm Modal Helpers
function openConfirmDialog(title, desc, onConfirm) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-desc').textContent = desc;
  confirmCallback = onConfirm;
  document.getElementById('confirm-modal').classList.remove('hidden');
}

function closeConfirmModal() {
  document.getElementById('confirm-modal').classList.add('hidden');
  confirmCallback = null;
}

document.getElementById('confirm-ok-btn').addEventListener('click', () => {
  if (typeof confirmCallback === 'function') confirmCallback();
  closeConfirmModal();
});


// A horizontal swipe on an element: onSwipe(+1) for a swipe to the left (next), onSwipe(-1) to the right (previous).
// Only clearly horizontal moves count, so vertical scrolling and taps are not affected.
function attachHorizontalSwipe(el, onSwipe) {
  if (!el) return;
  let startX = 0;
  let startY = 0;
  let tracking = false;
  el.addEventListener('touchstart', e => {
    tracking = !!(e.touches && e.touches.length === 1);
    if (tracking) {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }
  }, { passive: true });
  el.addEventListener('touchend', e => {
    if (!tracking || !e.changedTouches || e.changedTouches.length !== 1) return;
    tracking = false;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) onSwipe(dx < 0 ? 1 : -1);
  }, { passive: true });
  el.addEventListener('touchcancel', () => { tracking = false; }, { passive: true });
}

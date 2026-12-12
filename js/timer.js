// GYM LOG: таймер отдыха.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

// Timer State
let timerDefaultSeconds = 120;

let timerRemainingSeconds = 120;

let timerMenuOpen = false;

let timerEndTimestamp = null;

let timerInterval = null;

let timerRunning = false;

function getTimerAlertMessage() {
  const custom = appState.devSettings && appState.devSettings.timerAlertText;
  return (custom && custom.trim()) ? custom.trim() : 'Отдых окончен! Пора на следующий подход';
}

function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    try {
      Notification.requestPermission();
    } catch (e) {}
  }
}

function formatSeconds(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateTimerUI() {
  const display = document.getElementById('header-timer-display');
  const pill = document.getElementById('timer-pill-btn');
  display.textContent = formatSeconds(timerRemainingSeconds);

  if (timerRunning) {
    pill.classList.add('border-lime', 'bg-lime/15');
    display.classList.add('text-lime');
  } else {
    pill.classList.remove('border-lime', 'bg-lime/15');
    display.classList.remove('text-lime');
  }

  // Highlight the currently selected duration in the menu
  document.querySelectorAll('.timer-menu-item').forEach(btn => {
    const active = parseInt(btn.dataset.minutes, 10) * 60 === timerDefaultSeconds;
    btn.className = `timer-menu-item h-10 rounded-xl border text-sm font-bold ${active
      ? 'bg-lime/20 border-lime text-lime'
      : 'bg-elevated border-white/10 text-gray-200'}`;
  });
}

function setTimerMenu(open) {
  timerMenuOpen = open;
  document.getElementById('timer-menu').classList.toggle('hidden', !open);
}

// Idle: opens/closes the menu. Running: stops the timer and resets it to the chosen duration.
function handleTimerPillClick() {
  if (timerRunning) {
    stopTimerInterval();
    timerRemainingSeconds = timerDefaultSeconds;
    persistTimerState();
    setTimerMenu(false);
    updateTimerUI();
    if (appState.devSettings.timerShortcutEnabled) showToast('Уведомление уже запланировано в Командах и придёт');
    return;
  }
  setTimerMenu(!timerMenuOpen);
}

function startTimerWithMinutes(minutes) {
  stopTimerInterval();
  timerDefaultSeconds = minutes * 60;
  timerRemainingSeconds = timerDefaultSeconds;
  setTimerMenu(false);
  startTimer();
  runTimerShortcut(timerDefaultSeconds); // must stay inside the tap handler: iOS only opens other apps from a user gesture
}

// Asks the Shortcuts app to run the user's shortcut with the number of seconds as its input.
// The shortcut waits and shows the notification, so it arrives even when this app is closed.
function getTimerShortcutURL(seconds) {
  const s = appState.devSettings || {};
  const name = (s.timerShortcutName || '').trim();
  if (!s.timerShortcutEnabled || !name) return '';
  return `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${seconds}`;
}

function runTimerShortcut(seconds) {
  const url = getTimerShortcutURL(seconds);
  if (url) window.location.href = url;
}

// Saves the running timer (end time + length), or clears it
function persistTimerState() {
  if (!appState.devSettings) return;
  appState.devSettings.timerSeconds = timerDefaultSeconds;
  appState.devSettings.timerEndAt = timerRunning && timerEndTimestamp ? timerEndTimestamp : 0;
  saveDevSettings();
}

// After a reload, or when the app comes back to the screen: continue the countdown from the saved end time
function restoreTimerState() {
  const s = appState.devSettings || {};
  if (s.timerSeconds > 0) timerDefaultSeconds = s.timerSeconds;
  if (timerRunning) {
    // still running in memory: just refresh from the clock (the page may have been asleep)
    const left = Math.ceil((timerEndTimestamp - Date.now()) / 1000);
    if (left <= 0) finishTimer(false);
    else { timerRemainingSeconds = left; updateTimerUI(); }
    return;
  }
  if (s.timerEndAt > Date.now()) {
    timerRemainingSeconds = Math.ceil((s.timerEndAt - Date.now()) / 1000);
    startTimerCountdown(s.timerEndAt);
  } else {
    timerRemainingSeconds = timerDefaultSeconds;
    if (s.timerEndAt) persistTimerState(); // it ended while we were away: clear it
    updateTimerUI();
  }
}

function finishTimer(alert) {
  stopTimerInterval();
  timerRemainingSeconds = timerDefaultSeconds;
  persistTimerState();
  updateTimerUI();
  if (alert) playTimerFinishAlert();
}

function startTimer() {
  requestNotificationPermission();
  if (timerRemainingSeconds <= 0) timerRemainingSeconds = timerDefaultSeconds;
  startTimerCountdown(Date.now() + timerRemainingSeconds * 1000);
}

function startTimerCountdown(endTimestamp) {
  if (timerInterval) clearInterval(timerInterval);
  timerEndTimestamp = endTimestamp;
  timerRunning = true;
  timerInterval = setInterval(() => {
    const left = Math.ceil((timerEndTimestamp - Date.now()) / 1000);
    timerRemainingSeconds = Math.max(0, left);
    updateTimerUI();
    // With the shortcut on, the notification comes from Shortcuts; otherwise the in-app alert plays
    if (timerRemainingSeconds <= 0) finishTimer(!(appState.devSettings && appState.devSettings.timerShortcutEnabled));
  }, 250);
  persistTimerState();
  updateTimerUI();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && appState.devSettings) restoreTimerState();
});

// Close the timer menu when tapping anywhere outside it
document.addEventListener('pointerdown', (e) => {
  if (!timerMenuOpen) return;
  if (e.target.closest('#timer-menu') || e.target.closest('#timer-pill-btn')) return;
  setTimerMenu(false);
});

function stopTimerInterval() {
  timerRunning = false;
  timerEndTimestamp = null;
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function playTimerFinishAlert() {
  try {
    if (navigator.vibrate) navigator.vibrate([250, 100, 250]);

    // Send System Browser Notification with default system sound
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('GYM LOG', {
        body: getTimerAlertMessage(),
        tag: 'gymlog-rest-timer'
      });
    }
  } catch (e) {}
}

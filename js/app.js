// GYM LOG: запуск приложения и системные жесты.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

// Block iOS Safari pinch-zoom gestures
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

document.addEventListener('touchmove', (e) => {
  if (e.touches && e.touches.length > 1) e.preventDefault();
}, { passive: false });

// Initialize App
window.addEventListener('DOMContentLoaded', async () => {
  updateTimerUI();
  await initStorage();
  applyDevSettingsToCSS();
  restoreTimerState();
  renderWorkoutScreen();
  maybeShowBackupReminder();
});

// Offline mode: the service worker keeps all files of the app in its cache
if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(e => console.error('Service worker не зарегистрирован:', e));
  });
  // A new version has been downloaded and took over: it is used from the next launch
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) showToast('Обновление загружено: перезапустите приложение');
  });
}

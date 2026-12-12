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
});

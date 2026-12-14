// GYM LOG: настройки интерфейса, резервные копии, сброс данных.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

function openProgramsSettingsModal() {
  applyDevSettingsToCSS();
  updateBackupStatus();
  document.getElementById('programs-settings-modal').classList.remove('hidden');
}

function closeProgramsSettingsModal() {
  document.getElementById('programs-settings-modal').classList.add('hidden');
}

function toggleGearVisibility() {
  appState.devSettings.showGear = !appState.devSettings.showGear;
  saveDevSettings();
  applyDevSettingsToCSS();
}

function openDevSettingsModal() {
  const s = appState.devSettings;
  document.getElementById('dev-alert-text-input').value = s.timerAlertText !== undefined ? s.timerAlertText : 'Отдых окончен! Пора на следующий подход';

  document.getElementById('dev-shortcut-toggle').checked = !!s.timerShortcutEnabled;
  document.getElementById('dev-shortcut-name-input').value = s.timerShortcutName || '';

  const slidersConfig = [
    { key: 'topOffset', label: 'Верхний отступ экрана', min: 0, max: 60, unit: 'px' },
    { key: 'bottomOffset', label: 'Нижний отступ панели', min: 0, max: 34, unit: 'px' },
    { key: 'titleFontSize', label: 'Размер заголовка упражнения', min: 18, max: 34, unit: 'px' },
    { key: 'goalFontSize', label: 'Размер текста «Цель»', min: 10, max: 18, unit: 'px' },
    { key: 'noteFontSize', label: 'Размер шрифта заметки', min: 10, max: 20, unit: 'px' },
    { key: 'inputRowHeight', label: 'Высота строки подходов', min: 48, max: 76, unit: 'px' },
    { key: 'tableRowHeight', label: 'Высота ряда таблицы', min: 26, max: 48, unit: 'px' },
    { key: 'navHeight', label: 'Высота нижней панели', min: 34, max: 64, unit: 'px' }
  ];

  document.getElementById('dev-sliders-container').innerHTML = slidersConfig.map(item => `
        <div class="bg-elevated/70 p-3 rounded-2xl border border-white/10">
          <div class="flex items-center justify-between text-xs mb-1.5">
            <span class="font-semibold text-gray-300">${item.label}</span>
            <span id="slider-val-${item.key}" class="font-mono font-bold text-lime">${s[item.key]}${item.unit}</span>
          </div>
          <input type="range" min="${item.min}" max="${item.max}" value="${s[item.key]}"
            oninput="updateDevSetting('${item.key}', Number(this.value)); document.getElementById('slider-val-${item.key}').textContent = this.value + '${item.unit}'"
            class="w-full accent-[#CCFF00]" />
        </div>
      `).join('');

  document.getElementById('dev-modal').classList.remove('hidden');
}

function closeDevSettingsModal() {
  document.getElementById('dev-modal').classList.add('hidden');
}

function updateDevSetting(key, val) {
  appState.devSettings[key] = val;
  saveDevSettings();
  applyDevSettingsToCSS();
  if (key === 'timerAlertText' || key === 'timerShortcutEnabled' || key === 'timerShortcutName') return; // read only when the timer runs
  if (document.getElementById('tab-workout').classList.contains('hidden')) return;
  if (key === 'titleFontSize') {
    renderWorkoutScreen(); // title size is computed in JS
    return;
  }
  // Everything else goes through CSS variables: only re-measure the layout
  requestAnimationFrame(() => {
    document.querySelectorAll('.auto-grow-note').forEach(autoResizeTextarea);
    updateSlideScrollLock();
    updateTableScrollContainment();
  });
}

function resetDevSettings() {
  const keepGear = appState.devSettings.showGear;
  const keepBackupAt = appState.devSettings.lastBackupAt;
  const keepRemindedAt = appState.devSettings.backupRemindedAt;
  appState.devSettings = normalizeDevSettings({ showGear: keepGear, lastBackupAt: keepBackupAt, backupRemindedAt: keepRemindedAt });
  saveDevSettings();
  applyDevSettingsToCSS();
  openDevSettingsModal();
  if (!document.getElementById('tab-workout').classList.contains('hidden')) {
    renderWorkoutScreen();
  }
  showToast('Размеры сброшены');
}

function exportDevSettingsJSON() {
  const blob = new Blob([JSON.stringify(appState.devSettings, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gymlog-dev-settings-${getTodayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Настройки интерфейса скачаны');
}

function importDevSettingsJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const parsed = JSON.parse(e.target.result);
      const source = parsed && parsed.devSettings ? parsed.devSettings : parsed;
      if (!source || typeof source !== 'object' || Array.isArray(source)) {
        throw new Error('Invalid devSettings format');
      }
      appState.devSettings = normalizeDevSettings(source);
      saveDevSettings();
      applyDevSettingsToCSS();
      openDevSettingsModal();
      if (!document.getElementById('tab-workout').classList.contains('hidden')) {
        renderWorkoutScreen();
      }
      showToast('Настройки интерфейса загружены');
    } catch (err) {
      showToast('Ошибка: неверный файл настроек');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function updateBackupStatus() {
  const el = document.getElementById('backup-status');
  if (!el) return;
  const st = getBackupStatus();
  el.textContent = st.text;
  el.className = `text-xs font-semibold mb-3 ${st.stale ? 'text-amber-400' : 'text-gray-400'}`;
}

function markBackupDone() {
  appState.devSettings.lastBackupAt = Date.now();
  saveDevSettings();
  updateBackupStatus();
  updateBackupDot();
}

// The yellow dot over the plan button: tap = the reminder to save a copy
function updateBackupDot() {
  const dot = document.getElementById('backup-dot');
  if (dot) dot.classList.toggle('hidden', !isBackupDue());
}

function openBackupReminder() {
  document.getElementById('backup-reminder-text').textContent =
    `${getBackupStatus().text}. Данные хранятся только на этом телефоне: сохраните копию в «Файлы» или отправьте себе.`;
  document.getElementById('backup-reminder-modal').classList.remove('hidden');
}

// remember: the reminder counts as shown (the next one comes in a month); the dot stays until a copy is saved
function closeBackupReminder(remember = true) {
  document.getElementById('backup-reminder-modal').classList.add('hidden');
  if (remember) {
    appState.devSettings.backupRemindedAt = Date.now();
    saveDevSettings();
  }
}

function backupReminderSave() {
  closeBackupReminder(true);
  exportBackupJSON();
}

// Once at launch
function maybeShowBackupReminder() {
  if (shouldShowBackupReminder()) openBackupReminder();
}

function downloadBlobFile(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Opens the system share sheet (Save to Files / AirDrop / Telegram...), falls back to a plain download
async function exportBackupJSON() {
  const json = JSON.stringify(buildWorkoutOnlyPayload(appState), null, 2);
  const fileName = `gymlog-backup-${getTodayISO()}.json`;
  const blob = new Blob([json], { type: 'application/json' });

  try {
    if (navigator.share && navigator.canShare) {
      const file = new File([blob], fileName, { type: 'application/json' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'GYM LOG: резервная копия' });
        markBackupDone();
        showToast('Резервная копия сохранена');
        return;
      }
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return; // the person closed the share sheet
    console.error('Share не удался, скачиваем файл:', e);
  }

  downloadBlobFile(blob, fileName);
  markBackupDone();
  showToast('Резервная копия скачана');
}

function importBackupJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || !parsed.exercises || !Array.isArray(parsed.splits)) {
        throw new Error('Invalid format');
      }
      migrateState(parsed);
      // Preserve current devSettings independently from imported workouts JSON
      const currentDevSettings = appState.devSettings;
      parsed.devSettings = currentDevSettings;
      appState = parsed;
      saveState();
      applyDevSettingsToCSS();
      renderProgramsScreen();
      showToast('База тренировок загружена');
    } catch (err) {
      showToast('Ошибка: неверный файл JSON');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function confirmResetAll() {
  openConfirmDialog('Удалить все данные?', 'Все тренировки, упражнения и история будут удалены безвозвратно. Настройки интерфейса сохранятся.', () => {
    const currentDevSettings = appState.devSettings;
    appState = createEmptyState();
    appState.devSettings = currentDevSettings;
    currentSlideIndex = 0;
    saveState();
    flushSave();
    applyDevSettingsToCSS();
    renderProgramsScreen();
    renderWorkoutScreen();
    showToast('Все данные удалены');
  });
}

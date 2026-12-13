// GYM LOG: константы, список модификаторов, значения настроек по умолчанию.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

const STORAGE_KEY = 'gymlog_pwa_v2';

const DEV_SETTINGS_KEY = 'gymlog_dev_settings_v1';

// Rep Difficulty Modifiers (Swapped: Отказ = Red, Не дожал = Orange)
const REP_MODIFIERS = [
  {
    id: 'failure',
    label: 'Отказ',
    colorClass: 'text-red-400',
    idleBg: 'bg-red-500/15 text-red-400 border-red-500/30',
    activeBg: 'bg-red-500/35 text-red-200 border-red-400 ring-1 ring-red-400/50'
  },
  {
    id: 'fail',
    label: 'Не дожал',
    colorClass: 'text-orange-400',
    idleBg: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    activeBg: 'bg-orange-500/35 text-orange-200 border-orange-400 ring-1 ring-orange-400/50'
  },
  {
    id: 'rir1',
    label: '1 запас',
    colorClass: 'text-yellow-400',
    idleBg: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
    activeBg: 'bg-yellow-500/35 text-yellow-200 border-yellow-400 ring-1 ring-yellow-400/50'
  },
  {
    id: 'rir2',
    label: '2+ запас',
    colorClass: 'text-emerald-400',
    idleBg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    activeBg: 'bg-emerald-500/35 text-emerald-200 border-emerald-400 ring-1 ring-emerald-400/50'
  }
];

function getModifierMeta(modId) {
  return REP_MODIFIERS.find(m => m.id === modId) || REP_MODIFIERS[2]; // default: 1 запас (yellow)
}

function getDefaultDevSettings() {
  return {
    showGear: false,
    lastBackupAt: 0,
    timerAlertText: 'Отдых окончен! Пора на следующий подход',
    timerShortcutEnabled: false,       // ask the iOS Shortcuts app to send the end-of-rest notification
    timerShortcutName: 'Таймер отдыха', // name of that shortcut
    timerEndAt: 0,                     // when the running rest timer ends (ms), so it survives a reload
    kbDebug: false,                    // on-screen log of the keyboard placement (diagnostics)
    timerSeconds: 120,                 // the chosen rest length
    titleFontSize: 24,
    goalFontSize: 13,
    noteFontSize: 13,
    navHeight: 57,
    inputRowHeight: 50,
    tableRowHeight: 34,
    topOffset: 28,
    bottomOffset: 8
  };
}

// State
const IDB_NAME = 'gymlog_idb_v1';

const IDB_STORE = 'app_state';

const SCHEMA_VERSION = 1;

const MAX_SETS = 10;

const DEFAULT_STEP_W = 2.5;

const SAVE_DEBOUNCE_MS = 400;

// Periods are counted back from TODAY (not from the last workout)
const PERIOD_DAYS = { '1m': 30, '3m': 90, '6m': 180, '1y': 365 };

const BACKUP_STALE_DAYS = 14;

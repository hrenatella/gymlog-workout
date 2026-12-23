// GYM LOG: константы, список модификаторов, значения настроек по умолчанию.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

const STORAGE_KEY = 'gymlog_pwa_v2';

const DEV_SETTINGS_KEY = 'gymlog_dev_settings_v1';

// Effort modifiers, from the hardest to the easiest. The default is "0 запас" (orange).
// Colours: failure red, 0 in reserve orange, "didn't finish" yellow, 1 in reserve yellow-green, 2+ in reserve deeper green.
const DEFAULT_MODIFIER_ID = 'rir0';
const REP_MODIFIERS = [
  {
    id: 'failure',
    label: 'Отказ',
    colorClass: 'text-red-400',
    idleBg: 'bg-red-500/15 text-red-400 border-red-500/30',
    activeBg: 'bg-red-500/35 text-red-200 border-red-400 ring-1 ring-red-400/50'
  },
  {
    id: 'rir0',
    label: '0 запас',
    colorClass: 'text-orange-400',
    idleBg: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    activeBg: 'bg-orange-500/35 text-orange-200 border-orange-400 ring-1 ring-orange-400/50'
  },
  {
    id: 'fail',
    label: 'Не дожал',
    colorClass: 'text-yellow-400',
    idleBg: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
    activeBg: 'bg-yellow-500/35 text-yellow-200 border-yellow-400 ring-1 ring-yellow-400/50'
  },
  {
    id: 'rir1',
    label: '1 запас',
    colorClass: 'text-[#a3e635]',
    idleBg: 'bg-[#a3e635]/15 text-[#a3e635] border-[#a3e635]/30',
    activeBg: 'bg-[#a3e635]/35 text-[#ecfccb] border-[#a3e635] ring-1 ring-[#a3e635]/50'
  },
  {
    id: 'rir2',
    label: '2+ запас',
    colorClass: 'text-[#10b981]',
    idleBg: 'bg-[#10b981]/15 text-[#10b981] border-[#10b981]/30',
    activeBg: 'bg-[#10b981]/35 text-[#d1fae5] border-[#10b981] ring-1 ring-[#10b981]/50'
  }
];

function getModifierMeta(modId) {
  return REP_MODIFIERS.find(m => m.id === modId) || REP_MODIFIERS.find(m => m.id === DEFAULT_MODIFIER_ID);
}

function getDefaultDevSettings() {
  return {
    showGear: false,
    lastBackupAt: 0,
    backupRemindedAt: 0,               // when the reminder to save a copy was last shown (ms)
    timerAlertText: 'Отдых окончен! Пора на следующий подход',
    timerShortcutEnabled: false,       // ask the iOS Shortcuts app to send the end-of-rest notification
    timerShortcutName: 'Таймер отдыха', // name of that shortcut
    timerEndAt: 0,                     // when the running rest timer ends (ms), so it survives a reload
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

// A copy older than this is "stale": the yellow dot over the plan button lights up and a reminder shows up once per this period
const BACKUP_STALE_DAYS = 30;

// Muscle groups of an exercise (for the weekly volume); an exercise without a group counts as "Без группы"
const MUSCLE_GROUPS = [
  { id: 'chest', label: 'Грудь' },
  { id: 'back', label: 'Спина' },
  { id: 'shoulders', label: 'Плечи' },
  { id: 'biceps', label: 'Бицепс' },
  { id: 'triceps', label: 'Трицепс' },
  { id: 'legs', label: 'Ноги' },
  { id: 'core', label: 'Пресс' },
  { id: 'other', label: 'Другое' }
];
const NO_MUSCLE_LABEL = 'Без группы';

// An unknown / removed group id counts as "no group"
function normalizeMuscle(id) {
  return MUSCLE_GROUPS.some(g => g.id === id) ? id : '';
}

function getMuscleLabel(id) {
  const m = MUSCLE_GROUPS.find(g => g.id === id);
  return m ? m.label : NO_MUSCLE_LABEL;
}

const MONTH_NAMES = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTH_NAMES_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WEEKDAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

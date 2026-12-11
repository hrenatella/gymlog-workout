// GYM LOG: IndexedDB, состояние приложения, миграции, отложенное сохранение.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

let idbInstance = null;

let storageReady = false; // writes are blocked until the initial read has succeeded

let saveTimer = null;

let dirtyState = false;

let dirtyDev = false;

let saveErrorShown = false;

let appState = createEmptyState();

function openAppIDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      return reject(new Error('IndexedDB not supported'));
    }
    if (idbInstance) return resolve(idbInstance);
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = (e) => {
      idbInstance = e.target.result;
      resolve(idbInstance);
    };
    req.onerror = () => reject(req.error);
  });
}

async function idbGetByKey(key) {
  const db = await openAppIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function idbSetByKey(key, valueObj) {
  const db = await openAppIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const req = store.put(JSON.parse(JSON.stringify(valueObj)), key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function normalizeDevSettings(obj) {
  const merged = { ...getDefaultDevSettings(), ...(obj && typeof obj === 'object' ? obj : {}) };
  delete merged.customDate; // removed feature
  delete merged.timerBtnHeight; // timer presets row was removed
  return merged;
}

function createEmptyState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    updatedAt: 0,
    activeSplitId: '',
    exercises: {},
    splits: [],
    devSettings: getDefaultDevSettings()
  };
}

function isValidWorkoutState(st) {
  return Boolean(st && typeof st === 'object' && st.exercises && typeof st.exercises === 'object'
    && !Array.isArray(st.exercises) && Array.isArray(st.splits));
}

// Brings a loaded/imported state to the current schema. Returns true if anything changed.
function migrateState(st) {
  let changed = false;
  if (st.schemaVersion !== SCHEMA_VERSION) {
    st.schemaVersion = SCHEMA_VERSION;
    changed = true;
  }
  st.splits.forEach(split => {
    const ids = Array.isArray(split.exerciseIds) ? split.exerciseIds : [];
    const unique = [...new Set(ids)]; // remove duplicate exercises inside a day
    if (!Array.isArray(split.exerciseIds) || unique.length !== ids.length) {
      split.exerciseIds = unique;
      changed = true;
    }
  });
  return changed;
}

function readLegacyLocalStorage() {
  let state = null;
  let dev = null;
  try {
    const rawMain = localStorage.getItem(STORAGE_KEY);
    if (rawMain) {
      const parsed = JSON.parse(rawMain);
      if (isValidWorkoutState(parsed)) {
        state = parsed;
        if (parsed.devSettings) dev = parsed.devSettings;
      }
    }
    const rawDev = localStorage.getItem(DEV_SETTINGS_KEY);
    if (rawDev) {
      const parsedDev = JSON.parse(rawDev);
      if (parsedDev && typeof parsedDev === 'object') dev = parsedDev;
    }
  } catch (e) {
    console.error('Ошибка чтения localStorage:', e);
  }
  return { state, dev };
}

function clearLegacyLocalStorage() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(DEV_SETTINGS_KEY);
  } catch (e) {}
}

function buildWorkoutOnlyPayload(stateObj = appState) {
  return {
    schemaVersion: SCHEMA_VERSION,
    updatedAt: stateObj.updatedAt || 0,
    activeSplitId: stateObj.activeSplitId,
    exercises: stateObj.exercises,
    splits: stateObj.splits
  };
}

async function initStorage() {
  let idbState = null;
  let idbDev = null;
  let idbReadOk = true;
  try {
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }
    [idbState, idbDev] = await Promise.all([
      idbGetByKey(STORAGE_KEY),
      idbGetByKey(DEV_SETTINGS_KEY)
    ]);
  } catch (e) {
    idbReadOk = false;
    console.error('Ошибка чтения IndexedDB:', e);
  }

  const legacy = readLegacyLocalStorage();
  const idbValid = isValidWorkoutState(idbState);

  // Prefer IndexedDB; fall back to legacy localStorage only if it is strictly newer or IDB is empty
  let chosen = null;
  if (idbValid && legacy.state) {
    chosen = (legacy.state.updatedAt || 0) > (idbState.updatedAt || 0) ? legacy.state : idbState;
  } else {
    chosen = idbValid ? idbState : legacy.state;
  }

  const state = chosen || createEmptyState();
  let needsWrite = !idbValid || chosen !== idbState;
  if (migrateState(state)) needsWrite = true;

  state.devSettings = normalizeDevSettings(
    idbDev || legacy.dev || (idbState && idbState.devSettings) || null
  );
  appState = state;

  if (!idbReadOk) {
    // Do not write anything: an empty state must never overwrite data we failed to read
    storageReady = false;
    showToast('Хранилище недоступно: данные не будут сохранены');
    return;
  }

  storageReady = true;
  try {
    if (needsWrite) await idbSetByKey(STORAGE_KEY, buildWorkoutOnlyPayload(appState));
    await idbSetByKey(DEV_SETTINGS_KEY, appState.devSettings);
    clearLegacyLocalStorage(); // only after both writes succeeded
  } catch (e) {
    console.error('Ошибка миграции в IndexedDB:', e);
    dirtyState = true;
    dirtyDev = true;
    scheduleSave();
  }
}

function handleSaveError(kind, e) {
  console.error('Ошибка сохранения (' + kind + '):', e);
  if (kind === 'state') dirtyState = true;
  else dirtyDev = true;
  if (!saveErrorShown) {
    saveErrorShown = true;
    showToast('Не удалось сохранить данные');
    setTimeout(() => { saveErrorShown = false; }, 10000);
  }
}

function flushSave() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (!storageReady) return;
  if (dirtyState) {
    dirtyState = false;
    idbSetByKey(STORAGE_KEY, buildWorkoutOnlyPayload(appState)).catch(e => handleSaveError('state', e));
  }
  if (dirtyDev) {
    dirtyDev = false;
    idbSetByKey(DEV_SETTINGS_KEY, appState.devSettings).catch(e => handleSaveError('dev', e));
  }
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, SAVE_DEBOUNCE_MS);
}

function saveState() {
  appState.updatedAt = Date.now();
  dirtyState = true;
  scheduleSave();
}

function saveDevSettings(devObj = appState.devSettings) {
  appState.devSettings = normalizeDevSettings(devObj);
  dirtyDev = true;
  scheduleSave();
}

// Flush pending writes when the app goes to background or closes
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushSave();
});

window.addEventListener('pagehide', flushSave);

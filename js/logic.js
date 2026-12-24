// GYM LOG: бизнес-логика без работы с DOM: черновики подходов, шаг веса, данные графиков, статус копии.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

// Sort history chronologically (oldest -> newest at bottom)
function getSortedHistory(ex) {
  if (!Array.isArray(ex.history)) return [];
  return [...ex.history].sort((a, b) => a.date.localeCompare(b.date));
}

// Smart Draft Sets Initialization:
// Resets ONLY when activeDate differs from last recorded date & draftDate (new day).
// On reset: Set 1 is filled only from the plan of the last workout (w, r, or both); without a plan the fields stay empty.
// Plain data in, plain data out: no DOM and no clock (the date is a parameter).
// Brings the exercise's draft to the state for `activeDate`. Returns true if anything changed.
function syncDraftSets(ex, activeDate = getActiveDateISO()) {
  const draftSnapshot = () => JSON.stringify([ex.draftSets, ex.draftDate, ex.draftSetsCustom, ex.planSet, ex.planEnabled, ex.nextPlan, ex.draftNote]);
  const before = draftSnapshot();

  if (!Array.isArray(ex.draftSets)) ex.draftSets = [];
  if (!ex.planSet || typeof ex.planSet !== 'object') {
    ex.planSet = { w: '', r: '', mod: DEFAULT_MODIFIER_ID };
  }

  const sorted = getSortedHistory(ex);
  const lastSession = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const isLastSessionToday = lastSession && lastSession.date === activeDate;
  const isNewDay = ex.draftDate && ex.draftDate !== activeDate && !isLastSessionToday;

  if (isNewDay) {
    ex.draftSets = [];
    ex.draftSetsCustom = false; // a new day starts from the template set count
    ex.draftDate = activeDate;
    ex.draftNote = '';          // the note of the day belongs to that day

    const plan = (ex.nextPlan && (ex.nextPlan.w !== '' || ex.nextPlan.r !== ''))
      ? ex.nextPlan
      : (ex.planEnabled && (ex.planSet.w !== '' || ex.planSet.r !== '') ? ex.planSet : null);

    if (plan) {
      ex.draftSets.push({
        w: plan.w !== '' && plan.w !== undefined ? plan.w : '',
        r: plan.r !== '' && plan.r !== undefined ? repsDraftValue(plan.rText || plan.r) : '',
        mod: plan.mod || DEFAULT_MODIFIER_ID
      });
      ex.nextPlan = null;
      ex.planEnabled = false;
      ex.planSet = { w: '', r: '', mod: DEFAULT_MODIFIER_ID };
    }
  } else if (!ex.draftDate) {
    ex.draftDate = activeDate;
    if (isLastSessionToday && ex.draftSets.length === 0) {
      ex.draftSets = lastSession.sets.map(s => ({
        w: s.w !== undefined ? s.w : '',
        r: s.r !== undefined ? repsDraftValue(s.rText || s.r) : '',
        mod: s.mod || DEFAULT_MODIFIER_ID
      }));
      ex.draftSetsCustom = ex.draftSets.length !== ex.setsCount;
    }
    if (isLastSessionToday && !ex.draftNote) ex.draftNote = lastSession.note || '';
  }
  if (typeof ex.draftNote !== 'string') ex.draftNote = '';

  // Today's set count follows the template unless the user changed it on the card (+/- set)
  const targetCount = ex.draftSetsCustom
    ? Math.min(MAX_SETS, Math.max(1, ex.draftSets.length))
    : ex.setsCount;
  while (ex.draftSets.length < targetCount) {
    ex.draftSets.push({
      w: '',
      r: '',
      mod: DEFAULT_MODIFIER_ID
    });
  }
  if (ex.draftSets.length > targetCount) {
    ex.draftSets = ex.draftSets.slice(0, targetCount);
  }

  return draftSnapshot() !== before;
}

// Called before drawing: the draft is prepared (and saved if it changed) outside of the render functions
function syncExerciseDraft(ex) {
  if (syncDraftSets(ex)) saveState();
}

function getActiveSplit() {
  let split = appState.splits.find(s => s.id === appState.activeSplitId);
  if (!split && appState.splits.length > 0) {
    split = appState.splits[0];
    appState.activeSplitId = split.id;
  }
  return split;
}

function getPeriodCutoffISO(period) {
  const days = PERIOD_DAYS[period];
  if (!days) return null; // 'all'
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return dateToISO(d);
}

function getValidChartSets(session) {
  return (session.sets || []).filter(s => (parseFloat(s.w) || 0) > 0 && (parseInt(s.r, 10) || 0) > 0);
}

// Sets with reps, whatever the weight (for exercises done with the body weight)
function getRepsChartSets(session) {
  return (session.sets || []).filter(s => (parseInt(s.r, 10) || 0) > 0);
}

// An exercise is "bodyweight" when it has recorded reps but not a single set with a weight
function isBodyweightExercise(ex) {
  const sets = (ex && ex.history || []).flatMap(h => h.sets || []);
  return sets.some(s => (parseInt(s.r, 10) || 0) > 0) && !sets.some(s => (parseFloat(s.w) || 0) > 0);
}

// Chart metrics of a bodyweight exercise: the same buttons with reps instead of kilograms (the index, 1RM and "Повторы" need a weight)
const BODYWEIGHT_METRIC = { maxWeight: 'maxReps', index: 'maxReps', tonnage: 'totalReps', e1rm: 'maxReps', reps: 'maxReps' };

// Index of one set, kg: the weight plus a share of the weight step for the reps above the minimum of the target range.
// Inside the range the reps climb from 0 to one full step; above the maximum every rep adds only 30 % of a range-rep.
// Below the minimum the weight counts for less. A fixed target ("7") has no span: one rep is taken as the span.
const INDEX_ABOVE_RANGE_FACTOR = 0.3;
function computeSetIndex(w, r, repRange, step) {
  let { min, max } = parseRepRange(repRange);
  if (!(min > 0)) { min = 8; max = 12; }
  if (max < min) max = min;
  const span = Math.max(1, max - min);
  return r <= max
    ? w + step * (r - min) / span
    : w + step + (r - max) * (step / span) * INDEX_ABOVE_RANGE_FACTOR;
}

// Weights of the sets of one session in the index: earlier sets count more (1: 1; 2: .55/.45; 3: .4/.35/.25).
// From the 4th set on the weights keep falling by a factor (INDEX_TAIL_DECAY) and are scaled to sum 1.
const INDEX_SET_WEIGHTS = { 1: [1], 2: [0.55, 0.45], 3: [0.4, 0.35, 0.25] };
const INDEX_TAIL_DECAY = 0.8;
function getIndexWeights(n) {
  if (INDEX_SET_WEIGHTS[n]) return INDEX_SET_WEIGHTS[n];
  const raw = Array.from({ length: n }, (_, i) => Math.pow(INDEX_TAIL_DECAY, i));
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map(x => x / sum);
}

function computeSessionMetric(session, metric, ex) {
  if (metric === 'maxReps' || metric === 'totalReps') {
    const repSets = getRepsChartSets(session);
    if (repSets.length === 0) return null;
    const reps = repSets.map(s => parseInt(s.r, 10));
    return metric === 'maxReps' ? Math.max(...reps) : reps.reduce((a, b) => a + b, 0);
  }
  const validSets = getValidChartSets(session);
  if (validSets.length === 0) return null;
  if (metric === 'tonnage') {
    return round2(validSets.reduce((acc, s) => acc + parseFloat(s.w) * parseInt(s.r, 10), 0));
  }
  if (metric === 'index') {
    const step = getStepW(ex);
    const weights = getIndexWeights(validSets.length);
    const total = validSets.reduce((acc, s, i) => acc + weights[i] * computeSetIndex(parseFloat(s.w), parseInt(s.r, 10), ex && ex.repRange, step), 0);
    return Math.round(total * 10) / 10;
  }
  if (metric === 'e1rm') {
    return Math.max(...validSets.map(s => Math.round(parseFloat(s.w) * (1 + parseInt(s.r, 10) / 30) * 10) / 10));
  }
  return Math.max(...validSets.map(s => parseFloat(s.w)));
}

// Exercises A→Z (Russian collation, case-insensitive, numbers in natural order)
function sortExercisesByName(list) {
  return [...list].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), 'ru', { sensitivity: 'base', numeric: true }));
}

// Exercises in the order of the training days (day by day, as they stand inside each day).
// An exercise that is in several days takes its first place; those in no day go to the end, A→Z.
function sortExercisesBySplitOrder(list, splits) {
  const byId = new Map(list.map(ex => [ex.id, ex]));
  const result = [];
  const seen = new Set();
  (splits || []).forEach(split => {
    (split.exerciseIds || []).forEach(id => {
      const ex = byId.get(id);
      if (ex && !seen.has(id)) {
        seen.add(id);
        result.push(ex);
      }
    });
  });
  return result.concat(sortExercisesByName(list.filter(ex => !seen.has(ex.id))));
}

// A day note may carry a global line: the first line that starts with "!" (the text after the mark, to the end of the line).
// It is for the chart (the band); the rest of the note is the local note and stays as it is.
function splitDayNote(note) {
  const lines = String(note || '').split('\n');
  const idx = lines.findIndex(l => l.trimStart().startsWith('!'));
  if (idx < 0) return { global: '', local: String(note || '').trim() };
  const global = lines[idx].trimStart().slice(1).trim();
  const local = lines.filter((_, i) => i !== idx).join('\n').trim();
  return { global, local };
}

// The global lines of one day from ALL exercises (the band of the chart): the viewed exercise first, equal texts once
function getDayGlobalNotes(date, exId) {
  const out = [];
  const add = ex => {
    const entry = ex && (ex.history || []).find(h => h.date === date);
    const text = entry ? splitDayNote(entry.note).global.replace(/\s+/g, ' ') : '';
    if (text && !out.includes(text)) out.push(text);
  };
  add(appState.exercises[exId]);
  Object.values(appState.exercises).forEach(ex => { if (ex.id !== exId) add(ex); });
  return out;
}

// pr: best value over the WHOLE history; points: only sessions inside the selected period
function computeChartData(ex, metric, period) {
  const all = getSortedHistory(ex)
    .map(session => ({ session, val: computeSessionMetric(session, metric, ex) }))
    .filter(p => p.val !== null);
  const pr = all.length > 0 ? Math.max(...all.map(p => p.val)) : null;
  const cutoff = getPeriodCutoffISO(period);
  const points = cutoff ? all.filter(p => p.session.date >= cutoff) : all;
  return { pr, points, hasAny: all.length > 0 };
}

function getStepW(ex) {
  const v = parseFloat(ex && ex.stepW);
  return v > 0 ? v : DEFAULT_STEP_W;
}

function normalizeStepW(raw) {
  const v = parseDecimal(raw);
  if (!(v > 0)) return DEFAULT_STEP_W;
  return round2(Math.min(50, Math.max(0.25, v)));
}

// First number of a range like "6–8" -> 6
// "6–8" -> { min: 6, max: 8 }; "10" -> { min: 10, max: 10 }; anything else -> zeros
function parseRepRange(rangeStr) {
  const nums = String(rangeStr || '').match(/\d+/g) || [];
  if (nums.length === 0) return { min: 0, max: 0 };
  const min = parseInt(nums[0], 10);
  return { min, max: nums.length > 1 ? parseInt(nums[1], 10) : min };
}

// Two fields -> the stored string. Swapped bounds are put in order; one filled field is a fixed number; both empty -> default.
function buildRepRange(minRaw, maxRaw) {
  let min = parseInt(minRaw, 10);
  let max = parseInt(maxRaw, 10);
  if (!(min > 0) && !(max > 0)) return '8–12';
  if (!(min > 0)) min = max;
  if (!(max > 0)) max = min;
  if (min > max) [min, max] = [max, min];
  return min === max ? String(min) : `${min}–${max}`;
}

function parseRangeLow(rangeStr) {
  const m = String(rangeStr || '').match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
}

function getDaysSince(timestamp) {
  const startOf = t => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  return Math.round((startOf(Date.now()) - startOf(timestamp)) / 86400000);
}

function getBackupStatus() {
  const ts = appState.devSettings && appState.devSettings.lastBackupAt;
  if (!ts) return { text: 'Копию ещё не сохраняли', stale: true };
  const days = getDaysSince(ts);
  const when = days <= 0 ? 'сегодня' : days === 1 ? 'вчера' : `${days} дн. назад`;
  return { text: `Последняя копия: ${when}`, stale: days >= BACKUP_STALE_DAYS };
}

// The dot over the plan button: there is something to lose and the last copy is older than a month (or there is none)
function isBackupDue() {
  const hasData = Object.values(appState.exercises || {}).some(ex => (ex.history || []).length > 0);
  return hasData && getBackupStatus().stale;
}

// The reminder: the copy is due and the reminder has not been shown during the last BACKUP_STALE_DAYS days
function shouldShowBackupReminder(now = Date.now()) {
  if (!isBackupDue()) return false;
  const shown = (appState.devSettings && appState.devSettings.backupRemindedAt) || 0;
  return !shown || now - shown >= BACKUP_STALE_DAYS * 86400000;
}

// ---- Statistics: weekly volume by muscle group, workout calendar ----

// A set that counts as work: it has reps
function isWorkSet(s) {
  return (parseInt(s && s.r, 10) || 0) > 0;
}

// { muscleId | '': value } for the days fromISO..toISO inclusive. metric 'sets' (sets with reps) or 'tonnage' (kg x reps)
function computeVolumeByMuscle(exercises, fromISO, toISO, metric) {
  const out = {};
  exercises.forEach(ex => {
    const key = normalizeMuscle(ex.muscle);
    (ex.history || []).forEach(h => {
      if (h.date < fromISO || h.date > toISO) return;
      const sets = (h.sets || []).filter(isWorkSet);
      const val = metric === 'tonnage'
        ? sets.reduce((acc, s) => acc + (parseFloat(s.w) || 0) * parseInt(s.r, 10), 0)
        : sets.length;
      if (val > 0) out[key] = (out[key] || 0) + val;
    });
  });
  if (metric === 'tonnage') Object.keys(out).forEach(k => { out[k] = Math.round(out[k]); });
  return out;
}

function sumValues(obj) {
  return Object.values(obj).reduce((a, b) => a + b, 0);
}

// Monday of the earliest recorded week (or null without any record)
function getEarliestWorkoutMonday(exercises) {
  let min = null;
  exercises.forEach(ex => (ex.history || []).forEach(h => {
    if (h.date && (min === null || h.date < min)) min = h.date;
  }));
  return min ? getMondayISO(min) : null;
}

// { 'YYYY-MM-DD': { sets, items: [{ ex, session }] } } for every day with at least one recorded set
function getWorkoutDays(exercises) {
  const days = {};
  exercises.forEach(ex => (ex.history || []).forEach(h => {
    const real = (h.sets || []).filter(s => (s.w !== '' && s.w !== undefined && s.w !== null) || (s.r !== '' && s.r !== undefined && s.r !== null));
    if (real.length === 0) return;
    const day = days[h.date] || (days[h.date] = { sets: 0, items: [] });
    day.sets += real.length;
    day.items.push({ ex, session: h });
  }));
  return days;
}

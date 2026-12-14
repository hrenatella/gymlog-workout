// GYM LOG: чистые вспомогательные функции: даты, числа, экранирование.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

// Dates (Always DD.MM without year)
function formatShortDate(isoStr) {
  if (!isoStr) return '—';
  const parts = isoStr.split('-');
  if (parts.length === 3) return `${parts[2]}.${parts[1]}`;
  return isoStr;
}

function dateToISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayISO() {
  return dateToISO(new Date());
}

function getActiveDateISO() {
  return getTodayISO();
}

// "2026-12-14" -> a local Date at midnight
function isoToDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDaysISO(iso, days) {
  const d = isoToDate(iso);
  d.setDate(d.getDate() + days);
  return dateToISO(d);
}

// Monday of the week of the given day (the week is Monday-Sunday)
function getMondayISO(iso) {
  const d = isoToDate(iso);
  const back = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - back);
  return dateToISO(d);
}

// "14 декабря, пн"
function formatLongDate(iso) {
  const d = isoToDate(iso);
  return `${d.getDate()} ${MONTH_NAMES_GEN[d.getMonth()]}, ${WEEKDAY_SHORT[(d.getDay() + 6) % 7].toLowerCase()}`;
}

// Unique id that does not depend on the clock: two items created in the same millisecond cannot clash
function generateId(prefix) {
  const uuid = (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  return `${prefix}_${uuid}`;
}

function round2(x) {
  return Math.round(x * 100) / 100;
}

// Accepts both "77.5" and "77,5"
function parseDecimal(raw) {
  return parseFloat(String(raw === null || raw === undefined ? '' : raw).replace(',', '.'));
}

// Keeps only digits and a single dot; a comma typed on the iOS keypad becomes a dot
function sanitizeDecimalInput(el) {
  const original = el.value;
  let v = original.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const firstDot = v.indexOf('.');
  if (firstDot !== -1) {
    v = v.slice(0, firstDot + 1) + v.slice(firstDot + 1).replace(/\./g, '');
  }
  if (v !== original) {
    const pos = el.selectionStart;
    el.value = v;
    try {
      const shift = original.length - v.length;
      const next = Math.max(0, (pos === null || pos === undefined ? v.length : pos) - shift);
      el.setSelectionRange(next, next);
    } catch (e) {}
  }
  return v;
}

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeUrl(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}


// ---- Reps that can hold two numbers (left / right side): typed as "8 7", the smaller one counts in the statistics ----

// "8 7" -> { min: 7, text: '8/7' }; "9" -> { min: 9, text: '' }; "" -> { min: '', text: '' }. A third number is ignored.
function parseRepsInput(raw) {
  const nums = String(raw === undefined || raw === null ? '' : raw).match(/\d+/g) || [];
  if (nums.length === 0) return { min: '', text: '' };
  const a = parseInt(nums[0], 10);
  if (nums.length === 1) return { min: a, text: '' };
  const b = parseInt(nums[1], 10);
  return { min: Math.min(a, b), text: `${a}/${b}` };
}

// Keeps only digits and single spaces (comma, dot, slash and dash from the number pad become a space), at most two numbers
function sanitizeRepsInput(el) {
  const original = el.value;
  let v = original.replace(/[.,/\-]/g, ' ').replace(/[^0-9 ]/g, '').replace(/ {2,}/g, ' ').replace(/^ /, '');
  const parts = v.split(' ');
  if (parts.length > 2) v = parts.slice(0, 2).join(' ');
  v = v.split(' ').map(n => n.slice(0, 3)).join(' '); // at most 3 digits in a number
  if (v !== original) el.value = v;
}

// What the draft field holds: a number for one value, "8 7" for two
function repsDraftValue(raw) {
  const p = parseRepsInput(raw);
  return p.text ? p.text.replace('/', ' ') : p.min;
}

// What to show for a recorded set: "8/7" if two numbers were entered, otherwise the number
function formatReps(setObj) {
  if (!setObj) return '';
  return setObj.rText ? setObj.rText : setObj.r;
}

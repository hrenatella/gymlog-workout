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

// GYM LOG: режим «Календарь» на вкладке «Графики»: дни с тренировками по месяцам.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

let calendarMonthOffset = 0;   // 0 = this month, -1 = the previous one, ...
let calendarOpenDate = '';     // the day that is open in the day window

function getCalendarExercises() {
  return Object.values(appState.exercises);
}

function getCalendarMonth(offset = calendarMonthOffset) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

function getCalendarMinOffset() {
  const earliest = getEarliestWorkoutMonday(getCalendarExercises());
  if (!earliest) return 0;
  const e = isoToDate(earliest);
  const now = new Date();
  return -Math.max(0, (now.getFullYear() - e.getFullYear()) * 12 + (now.getMonth() - e.getMonth()));
}

function stepCalendarMonth(dir) {
  const next = calendarMonthOffset + dir;    // swipe left (+1) = later month
  if (next > 0 || next < getCalendarMinOffset()) return;
  calendarMonthOffset = next;
  if (navigator.vibrate) { try { navigator.vibrate(10); } catch (e) {} }
  renderCalendarView();
}

// How strong the day is painted: 1..3 by the number of sets
function calendarLevel(sets) {
  return sets >= 15 ? 3 : sets >= 7 ? 2 : 1;
}

function renderCalendarView() {
  const host = document.getElementById('calendar-content');
  if (!host) return;
  const exercises = getCalendarExercises();
  const days = getWorkoutDays(exercises);
  const { year, month } = getCalendarMonth();
  const today = getTodayISO();

  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const workoutsInMonth = Object.keys(days).filter(d => d.startsWith(monthKey)).length;

  const allDates = Object.keys(days).sort();
  const last = allDates.length ? allDates[allDates.length - 1] : null;
  const sinceLast = last ? Math.round((isoToDate(today) - isoToDate(last)) / 86400000) : null;
  const sinceText = sinceLast === null ? '—' : sinceLast === 0 ? 'сегодня' : `${sinceLast} дн.`;
  const streak = getBestWeekStreak(days);

  const alpha = { 1: 0.28, 2: 0.55, 3: 0.9 };
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<div></div>';
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${monthKey}-${String(d).padStart(2, '0')}`;
    const info = days[iso];
    const isToday = iso === today;
    const future = iso > today;
    if (info) {
      const lv = calendarLevel(info.sets);
      cells += `<button type="button" data-cal-day="${iso}" onclick="openCalendarDay('${iso}')"
        style="background: rgba(204,255,0,${alpha[lv]})"
        class="aspect-square rounded-xl flex items-center justify-center text-sm font-extrabold font-mono active:scale-95 transition ${lv === 1 ? 'text-lime' : 'text-black'} ${isToday ? 'ring-2 ring-white' : ''}">${d}</button>`;
    } else {
      cells += `<div data-cal-day-empty="${iso}" class="aspect-square rounded-xl flex items-center justify-center text-sm font-bold font-mono bg-white/[0.03] ${future ? 'text-gray-700' : 'text-gray-500'} ${isToday ? 'ring-2 ring-white/70' : ''}">${d}</div>`;
    }
  }

  host.innerHTML = `
    <div class="flex items-end justify-between py-2">
      <h1 id="calendar-month-name" class="text-xl font-extrabold tracking-tight">${MONTH_NAMES[month]} ${year}</h1>
    </div>

    <div class="grid grid-cols-3 gap-2 mb-2.5">
      <div class="bg-card border border-white/10 rounded-2xl p-2.5">
        <div class="text-[11px] text-gray-400">Тренировок</div>
        <div id="calendar-stat-month" class="text-base font-extrabold text-lime font-mono mt-0.5">${workoutsInMonth}</div>
      </div>
      <div class="bg-card border border-white/10 rounded-2xl p-2.5">
        <div class="text-[11px] text-gray-400">Лучшая серия</div>
        <div id="calendar-stat-streak" class="text-base font-extrabold text-white font-mono mt-0.5">${streak} нед.</div>
      </div>
      <div class="bg-card border border-white/10 rounded-2xl p-2.5">
        <div class="text-[11px] text-gray-400">С прошлой</div>
        <div id="calendar-stat-since" class="text-base font-extrabold text-white font-mono mt-0.5">${sinceText}</div>
      </div>
    </div>

    <div class="bg-card border border-white/10 rounded-3xl p-3">
      <div class="grid grid-cols-7 gap-1.5 mb-1.5">
        ${WEEKDAY_SHORT.map(w => `<div class="text-center text-[10px] font-bold uppercase text-gray-500">${w}</div>`).join('')}
      </div>
      <div class="grid grid-cols-7 gap-1.5">${cells}</div>
    </div>

    <div class="mt-2.5 text-[11px] text-gray-500 px-1">Чем ярче день, тем больше подходов. Нажмите на день, чтобы увидеть тренировку. Смахните влево или вправо, чтобы сменить месяц.</div>
  `;
}

function openCalendarDay(iso) {
  calendarOpenDate = iso;
  const day = getWorkoutDays(getCalendarExercises())[iso];
  if (!day) { closeCalendarDay(); return; }
  document.getElementById('calendar-day-title').textContent = formatLongDate(iso);

  const order = sortExercisesBySplitOrder(day.items.map(it => it.ex), appState.splits);
  const body = order.map(ex => {
    const item = day.items.find(it => it.ex.id === ex.id);
    const sets = (item.session.sets || []).filter(s => s.w !== '' || s.r !== '');
    const chips = sets.map(s => `<span class="inline-flex items-baseline whitespace-nowrap bg-oled border border-white/10 rounded-lg px-2 py-1 text-sm font-extrabold font-mono"><span class="text-white">${escapeHTML(String(s.w === '' ? '—' : s.w))}</span><span class="text-gray-500 text-xs mx-0.5">×</span><span class="${getModifierMeta(s.mod).colorClass}">${escapeHTML(String(formatReps(s) || 0))}</span></span>`).join(' ');
    const note = item.session.note
      ? `<div class="mt-2 rounded-xl border border-dashed border-lime/40 bg-lime/5 px-2.5 py-1.5 text-xs text-lime/90 whitespace-pre-wrap break-words">${escapeHTML(item.session.note)}</div>` : '';
    return `
      <div data-cal-ex="${ex.id}" class="bg-white/[0.03] border border-white/10 rounded-2xl p-3">
        <div class="flex items-center justify-between gap-2 mb-2">
          <div class="text-sm font-extrabold text-white truncate">${escapeHTML(ex.name)}</div>
          <button type="button" aria-label="Изменить запись" onclick="openHistoryEditModal('${ex.id}', '${iso}')"
            class="w-7 h-7 rounded-lg bg-iosBlue/15 text-iosBlue flex items-center justify-center shrink-0 active:scale-95 transition">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
          </button>
        </div>
        <div class="flex flex-wrap gap-1.5">${chips}</div>
        ${note}
      </div>`;
  }).join('');
  document.getElementById('calendar-day-body').innerHTML = body;
  document.getElementById('calendar-day-modal').classList.remove('hidden');
}

function closeCalendarDay() {
  calendarOpenDate = '';
  document.getElementById('calendar-day-modal').classList.add('hidden');
}

// The history of an exercise changed (edit / delete): the open screens follow it
function refreshStatsViews() {
  if (typeof chartsMode !== 'undefined') {
    if (chartsMode === 'calendar') renderCalendarView();
    else if (chartsMode === 'volume') renderVolumeView();
  }
  if (calendarOpenDate) openCalendarDay(calendarOpenDate);
}

// Swipe left / right anywhere on the calendar screen: next / previous month
attachHorizontalSwipe(document.getElementById('charts-view-calendar'), dir => stepCalendarMonth(dir));

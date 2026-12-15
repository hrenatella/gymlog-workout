// GYM LOG: режим «Объём» на вкладке «Графики»: подходы или тоннаж по группам мышц за неделю (пн–вс).
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

let volumeWeekOffset = 0;        // 0 = this week, -1 = the previous one, ...
let volumeWindowEnd = 0;         // the last week of the 8-week chart (offset); the chart window follows the selected week
let volumeMetric = 'sets';       // 'sets' | 'tonnage'
let volumeChartInstance = null;
const VOLUME_CHART_WEEKS = 8;

function getVolumeExercises() {
  return Object.values(appState.exercises);
}

function getVolumeWeekStart(offset = volumeWeekOffset) {
  return addDaysISO(getMondayISO(getTodayISO()), offset * 7);
}

// How far back the swipe may go: to the earliest recorded week
function getVolumeMinOffset() {
  const earliest = getEarliestWorkoutMonday(getVolumeExercises());
  if (!earliest) return 0;
  const weeks = Math.round((isoToDate(getMondayISO(getTodayISO())) - isoToDate(earliest)) / (7 * 86400000));
  return -Math.max(0, weeks);
}

// Select a week (swipe on the screen, tap on a bar of the chart); the 8-week window moves only when the week leaves it
function selectVolumeWeek(offset) {
  if (offset > 0 || offset < getVolumeMinOffset() || offset === volumeWeekOffset) return;
  volumeWeekOffset = offset;
  if (offset > volumeWindowEnd) volumeWindowEnd = offset;
  if (offset < volumeWindowEnd - (VOLUME_CHART_WEEKS - 1)) volumeWindowEnd = Math.min(0, offset + VOLUME_CHART_WEEKS - 1);
  if (navigator.vibrate) { try { navigator.vibrate(10); } catch (e) {} }
  renderVolumeView();
}

function stepVolumeWeek(dir) {
  selectVolumeWeek(volumeWeekOffset + dir);   // swipe left (+1) = later week
}

function setVolumeMetric(metric) {
  volumeMetric = metric;
  renderVolumeView();
}

function volumeWeekLabel(offset) {
  if (offset === 0) return 'Эта неделя';
  if (offset === -1) return 'Прошлая неделя';
  return `${-offset} нед. назад`;
}

function formatVolumeValue(v) {
  return volumeMetric === 'tonnage' ? `${v.toLocaleString('ru-RU').replace(/ /g, ' ')} кг` : String(v);
}

function volumeDeltaHTML(delta) {
  if (delta === 0) return `<span class="text-gray-500">=</span>`;
  const txt = `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`;
  return `<span class="${delta > 0 ? 'text-emerald-400' : 'text-red-400'}">${txt}</span>`;
}

function renderVolumeView() {
  const host = document.getElementById('volume-content');
  if (!host) return;
  if (volumeChartInstance) { volumeChartInstance.destroy(); volumeChartInstance = null; }

  const exercises = getVolumeExercises();
  const start = getVolumeWeekStart();
  const end = addDaysISO(start, 6);
  const prevStart = addDaysISO(start, -7);
  const cur = computeVolumeByMuscle(exercises, start, end, volumeMetric);
  const prev = computeVolumeByMuscle(exercises, prevStart, addDaysISO(prevStart, 6), volumeMetric);

  const keys = [...new Set([...Object.keys(cur), ...Object.keys(prev)])];
  keys.sort((a, b) => (cur[b] || 0) - (cur[a] || 0) || (prev[b] || 0) - (prev[a] || 0));
  const max = Math.max(1, ...keys.map(k => cur[k] || 0));
  const total = sumValues(cur);
  const prevTotal = sumValues(prev);
  const ungrouped = exercises.filter(ex => !ex.muscle && (ex.history || []).length > 0).length;

  const rows = keys.map(k => {
    const v = cur[k] || 0;
    const delta = v - (prev[k] || 0);
    return `
      <div class="flex items-center gap-2.5" data-muscle-row="${k || 'none'}">
        <div class="w-[76px] shrink-0 text-xs font-bold ${k ? 'text-gray-200' : 'text-gray-500'} truncate">${getMuscleLabel(k)}</div>
        <div class="flex-1 h-2.5 rounded-full bg-white/[0.06] overflow-hidden"><div class="h-full rounded-full bg-lime" style="width:${Math.round(v / max * 100)}%"></div></div>
        <div class="w-[64px] shrink-0 text-right text-sm font-extrabold font-mono text-white">${formatVolumeValue(v)}</div>
        <div class="w-9 shrink-0 text-right text-xs font-bold font-mono">${volumeDeltaHTML(delta)}</div>
      </div>`;
  }).join('');

  const seg = (id, label) => `<button onclick="setVolumeMetric('${id}')" class="py-2 rounded-xl text-xs font-bold transition ${volumeMetric === id ? 'bg-lime text-black' : 'text-gray-400'}">${label}</button>`;

  host.innerHTML = `
    <div class="flex items-end justify-between py-2">
      <div>
        <h1 class="text-xl font-extrabold tracking-tight">Объём за неделю</h1>
        <div id="volume-week-name" class="text-xs font-semibold text-gray-400 mt-0.5">${volumeWeekLabel(volumeWeekOffset)}</div>
      </div>
      <div id="volume-week-range" class="text-sm font-mono font-extrabold text-white">${formatShortDate(start)} – ${formatShortDate(end)}</div>
    </div>

    <div class="grid grid-cols-2 gap-1.5 bg-card p-1 rounded-2xl border border-white/10 mb-2.5">
      ${seg('sets', 'Подходы')}${seg('tonnage', 'Тоннаж')}
    </div>

    <div class="bg-card border border-white/10 rounded-3xl p-3.5 mb-2.5">
      <div class="flex items-end justify-between mb-3">
        <div>
          <div class="text-[11px] text-gray-400">Всего</div>
          <div id="volume-total" class="text-xl font-extrabold text-lime font-mono mt-0.5">${formatVolumeValue(total)}</div>
        </div>
        <div class="text-right">
          <div class="text-[11px] text-gray-400">К прошлой неделе</div>
          <div class="text-base font-extrabold font-mono mt-0.5">${volumeDeltaHTML(total - prevTotal)}</div>
        </div>
      </div>
      ${keys.length === 0
        ? `<div class="py-5 text-center text-sm text-gray-500">На этой неделе тренировок нет</div>`
        : `<div class="space-y-2.5">${rows}</div>`}
    </div>

    <div class="bg-card border border-white/10 rounded-3xl p-3.5 h-[190px] flex flex-col">
      <div class="text-[11px] text-gray-400 mb-1">${VOLUME_CHART_WEEKS} недель, ${volumeMetric === 'tonnage' ? 'тоннаж' : 'подходы'}, нажмите на столбец</div>
      <div class="relative flex-1 min-h-0"><canvas id="volume-chart"></canvas></div>
    </div>

    ${ungrouped > 0 ? `<div class="mt-2.5 text-xs text-gray-500 px-1">У ${ungrouped} упр. не указана группа мышц: её можно выбрать в настройках упражнения.</div>` : ''}
    <div class="mt-2 text-[11px] text-gray-500 px-1">Смахните влево или вправо (по экрану или по графику), чтобы сменить неделю.</div>
  `;

  // 8 weeks of the window; the selected one is highlighted, a tap on a bar selects that week
  const labels = [];
  const values = [];
  const firstOffset = volumeWindowEnd - (VOLUME_CHART_WEEKS - 1);
  for (let i = 0; i < VOLUME_CHART_WEEKS; i++) {
    const ws = getVolumeWeekStart(firstOffset + i);
    labels.push(formatShortDate(ws));
    values.push(sumValues(computeVolumeByMuscle(exercises, ws, addDaysISO(ws, 6), volumeMetric)));
  }
  const selectedIdx = volumeWeekOffset - firstOffset;
  const canvas = document.getElementById('volume-chart');
  if (canvas && typeof Chart === 'function') {
    volumeChartInstance = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: values.map((_, i) => i === selectedIdx ? '#CCFF00' : 'rgba(204,255,0,0.28)'),
          borderRadius: 6
        }]
      },
      options: {
        locale: 'en-US',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 160 },
        events: ['click'],
        interaction: { mode: 'index', intersect: false },
        onClick: (evt, _els, chart) => {
          const hit = chart.getElementsAtEventForMode(evt, 'index', { intersect: false }, true);
          if (hit.length) setTimeout(() => selectVolumeWeek(firstOffset + hit[0].index), 0);   // not inside the chart's own handler: it gets destroyed by the redraw
        },
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#9CA3AF', font: { size: 10, family: 'Inter' } } },
          y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#9CA3AF', font: { size: 10, family: 'Inter' }, precision: 0, maxTicksLimit: 4 } }
        }
      }
    });
  }
}

// Swipe left / right anywhere on the volume screen: next / previous week
attachHorizontalSwipe(document.getElementById('charts-view-volume'), dir => stepVolumeWeek(dir));

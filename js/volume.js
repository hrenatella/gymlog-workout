// GYM LOG: режим «Объём» на вкладке «Графики»: подходы или тоннаж по группам мышц за неделю (пн–вс).
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

let volumeWeekOffset = 0;        // 0 = this week, -1 = the previous one, ...
let volumeWindowEnd = 0;         // the last week of the 8-week chart (offset); the chart window follows the selected week
let volumeMetric = 'sets';       // 'sets' | 'tonnage'
let volumeChartInstance = null;
let volumeChartSig = '';         // labels + values the chart shows now: unchanged -> only the highlight moves (no redraw, no flicker)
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

// Swipe on the chart: the whole 8-week window moves to the other 8 weeks; the selected week keeps its place in the window
function shiftVolumeWindow(dir) {
  const minOff = getVolumeMinOffset();
  const minEnd = Math.min(0, minOff + VOLUME_CHART_WEEKS - 1);   // the earliest window ends 7 weeks after the first recorded week
  const newEnd = Math.max(minEnd, Math.min(0, volumeWindowEnd + dir * VOLUME_CHART_WEEKS));
  const delta = newEnd - volumeWindowEnd;
  if (!delta) return;
  volumeWindowEnd = newEnd;
  volumeWeekOffset = Math.max(minOff, Math.min(0, volumeWeekOffset + delta));
  if (navigator.vibrate) { try { navigator.vibrate(10); } catch (e) {} }
  renderVolumeView();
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

// The skeleton is built once (so the chart is never torn down); renderVolumeView only fills it in
function ensureVolumeSkeleton() {
  const host = document.getElementById('volume-content');
  if (document.getElementById('volume-chart')) return true;
  host.innerHTML = `
    <div id="volume-head" class="flex items-end justify-between py-2"></div>
    <div id="volume-seg" class="grid grid-cols-2 gap-1.5 bg-card p-1 rounded-2xl border border-white/10 mb-2.5"></div>
    <div id="volume-stats" class="bg-card border border-white/10 rounded-3xl p-3.5 mb-2.5"></div>
    <div id="volume-chart-card" class="bg-card border border-white/10 rounded-3xl p-3.5 h-[190px] flex flex-col">
      <div id="volume-chart-title" class="text-[11px] text-gray-400 mb-1"></div>
      <div class="relative flex-1 min-h-0"><canvas id="volume-chart"></canvas></div>
    </div>
    <div id="volume-foot"></div>`;

  // Swipe on the chart shifts the whole window; it must not reach the screen's own swipe (one week)
  const card = document.getElementById('volume-chart-card');
  attachHorizontalSwipe(card, dir => shiftVolumeWindow(dir));
  ['touchstart', 'touchend', 'touchcancel'].forEach(evt => card.addEventListener(evt, e => e.stopPropagation(), { passive: true }));

  if (typeof Chart !== 'function') return false;
  volumeChartInstance = new Chart(document.getElementById('volume-chart').getContext('2d'), {
    type: 'bar',
    data: { labels: [], datasets: [{ data: [], backgroundColor: [], borderRadius: 6 }] },
    options: {
      locale: 'en-US',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 220 },
      events: ['click'],
      interaction: { mode: 'index', intersect: false },
      onClick: (evt, _els, chart) => {
        const hit = chart.getElementsAtEventForMode(evt, 'index', { intersect: false }, true);
        if (hit.length) selectVolumeWeek(volumeWindowEnd - (VOLUME_CHART_WEEKS - 1) + hit[0].index);
      },
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#9CA3AF', font: { size: 10, family: 'Inter' } } },
        y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#9CA3AF', font: { size: 10, family: 'Inter' }, precision: 0, maxTicksLimit: 4 } }
      }
    }
  });
  volumeChartSig = '';
  return true;
}

function renderVolumeView() {
  if (!document.getElementById('volume-content')) return;
  ensureVolumeSkeleton();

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

  document.getElementById('volume-head').innerHTML = `
      <div>
        <h1 class="text-xl font-extrabold tracking-tight">Объём за неделю</h1>
        <div id="volume-week-name" class="text-xs font-semibold text-gray-400 mt-0.5">${volumeWeekLabel(volumeWeekOffset)}</div>
      </div>
      <div id="volume-week-range" class="text-sm font-mono font-extrabold text-white">${formatShortDate(start)} – ${formatShortDate(end)}</div>`;
  document.getElementById('volume-seg').innerHTML = `${seg('sets', 'Подходы')}${seg('tonnage', 'Тоннаж')}`;
  document.getElementById('volume-stats').innerHTML = `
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
        : `<div class="space-y-2.5">${rows}</div>`}`;
  document.getElementById('volume-chart-title').textContent = `${VOLUME_CHART_WEEKS} недель, ${volumeMetric === 'tonnage' ? 'тоннаж' : 'подходы'}: смахните по графику, чтобы сдвинуть`;
  document.getElementById('volume-foot').innerHTML = `
    ${ungrouped > 0 ? `<div class="mt-2.5 text-xs text-gray-500 px-1">У ${ungrouped} упр. не указана группа мышц: её можно выбрать в настройках упражнения.</div>` : ''}
    <div class="mt-2 text-[11px] text-gray-500 px-1">Смахните влево или вправо по экрану, чтобы сменить неделю.</div>`;

  // The chart: 8 weeks of the window; the selected one is highlighted. The data are the same while the week changes
  // inside the window: then only the colours change (no redraw, no flicker)
  if (!volumeChartInstance) return;
  const labels = [];
  const values = [];
  const firstOffset = volumeWindowEnd - (VOLUME_CHART_WEEKS - 1);
  for (let i = 0; i < VOLUME_CHART_WEEKS; i++) {
    const ws = getVolumeWeekStart(firstOffset + i);
    labels.push(formatShortDate(ws));
    values.push(sumValues(computeVolumeByMuscle(exercises, ws, addDaysISO(ws, 6), volumeMetric)));
  }
  const selectedIdx = volumeWeekOffset - firstOffset;
  const ds = volumeChartInstance.data.datasets[0];
  ds.backgroundColor = values.map((_, i) => i === selectedIdx ? '#CCFF00' : 'rgba(204,255,0,0.28)');
  const sig = JSON.stringify([labels, values]);
  if (sig !== volumeChartSig) {
    volumeChartSig = sig;
    volumeChartInstance.data.labels = labels;
    ds.data = values;
    volumeChartInstance.update();          // other weeks / metric: the bars glide to the new values
  } else {
    volumeChartInstance.update('none');    // same bars: only the highlight moves
  }
}

// Swipe left / right anywhere on the volume screen: next / previous week
attachHorizontalSwipe(document.getElementById('charts-view-volume'), dir => stepVolumeWeek(dir));

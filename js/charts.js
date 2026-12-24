// GYM LOG: экран графиков.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

// Which screen of the Charts tab is open: 'exercise' | 'volume' | 'calendar'
let chartsMode = 'exercise';

function setChartsMode(mode) {
  chartsMode = mode;
  ['exercise', 'volume', 'calendar'].forEach(m => {
    document.getElementById(`charts-view-${m}`).classList.toggle('hidden', m !== mode);
    const btn = document.getElementById(`charts-mode-${m}`);
    btn.classList.toggle('bg-elevated', m === mode);
    btn.classList.toggle('text-white', m === mode);
    btn.classList.toggle('text-gray-400', m !== mode);
  });
  if (mode === 'volume') renderVolumeView();
  else if (mode === 'calendar') renderCalendarView();
  else initChartsScreen(getCurrentWorkoutExerciseId());
}

let activeChartMetric = 'maxWeight';

let activeChartPeriod = 'all';

let chartInstance = null;

// Metric actually drawn (for a bodyweight exercise the weight metrics become reps) and its unit
let chartEffectiveMetric = 'maxWeight';
let chartUnit = 'кг';

let chartSessionsData = [];

// Mean of the index over the 3 last sessions for every point of the chart [{ value, n }] (the bar chart under the index chart)
let chartIndexAvgData = [];
// Text of the band of every point: the global ("!") lines of that day of ALL exercises
let chartBandTexts = [];
let indexAvgChartInstance = null;

let chartValuesData = [];

let selectedChartPointIndex = -1;

// preferredExId: when the tab is opened, the chart shows the exercise that is open in the workout tab
function initChartsScreen(preferredExId) {
  if (chartsMode === 'volume') { renderVolumeView(); return; }
  if (chartsMode === 'calendar') { renderCalendarView(); return; }
  const select = document.getElementById('chart-exercise-select');
  const allExercises = sortExercisesBySplitOrder(Object.values(appState.exercises), appState.splits);

  if (allExercises.length === 0) {
    select.innerHTML = `<option value="">Нет упражнений</option>`;
    document.getElementById('chart-exercise-pos').textContent = '';
    renderChartView();
    return;
  }

  const preferred = preferredExId && allExercises.some(ex => ex.id === preferredExId) ? preferredExId : null;
  const prevSelected = preferred || select.value;
  if (preferred && preferred !== select.value) selectedChartPointIndex = -1;
  select.innerHTML = allExercises.map(ex =>
    `<option value="${ex.id}" ${ex.id === prevSelected ? 'selected' : ''}>${escapeHTML(ex.name)}</option>`
  ).join('');

  updateChartExerciseCounter();
  renderChartView();
}

function updateChartExerciseCounter() {
  const select = document.getElementById('chart-exercise-select');
  const posEl = document.getElementById('chart-exercise-pos');
  if (!select || !posEl) return;
  const total = select.options.length;
  const idx = select.selectedIndex;
  posEl.textContent = total > 0 && idx >= 0 ? `${idx + 1} / ${total}` : '';
}

function handleChartExerciseSelect() {
  selectedChartPointIndex = -1;
  updateChartExerciseCounter();
  renderChartView();
}

function stepChartExercise(delta) {
  const select = document.getElementById('chart-exercise-select');
  if (!select || select.options.length <= 1) return;
  const total = select.options.length;
  const nextIdx = (select.selectedIndex + delta + total) % total;
  select.selectedIndex = nextIdx;
  if (navigator.vibrate) {
    try { navigator.vibrate(10); } catch (e) {}
  }
  handleChartExerciseSelect();
}

function setChartMetric(metric) {
  activeChartMetric = metric;
  renderChartView();
}

// Highlights the active metric. Weighted exercise: Макс. вес | Макс. повт | Индекс | 1ПМ.
// Bodyweight exercise: Макс. повторы | Всего повторов (the weight metrics become reps; index, 1RM and "Повторы" need a weight).
function updateMetricButtons(bodyweight) {
  if (bodyweight && ['e1rm', 'index', 'reps'].includes(activeChartMetric)) activeChartMetric = 'maxWeight';
  if (!bodyweight && activeChartMetric === 'tonnage') activeChartMetric = 'index';
  const labels = bodyweight
    ? { maxWeight: 'Макс. повторы', tonnage: 'Всего повторов' }
    : { maxWeight: 'Макс. вес', reps: 'Макс. повт', index: 'Индекс', e1rm: '1ПМ' };
  let visible = 0;
  ['maxWeight', 'reps', 'index', 'tonnage', 'e1rm'].forEach(m => {
    const btn = document.getElementById(`metric-btn-${m}`);
    if (!btn) return;
    const shown = Object.prototype.hasOwnProperty.call(labels, m);
    btn.classList.toggle('hidden', !shown);
    if (!shown) return;
    visible++;
    btn.textContent = labels[m];
    if (m === activeChartMetric) {
      btn.classList.add('bg-lime', 'text-black');
      btn.classList.remove('text-gray-400');
    } else {
      btn.classList.remove('bg-lime', 'text-black');
      btn.classList.add('text-gray-400');
    }
  });
  const wrap = document.getElementById('chart-metric-switcher');
  if (wrap) {
    wrap.classList.toggle('grid-cols-2', visible === 2);
    wrap.classList.toggle('grid-cols-4', visible === 4);
  }
}

function setChartPeriod(period) {
  activeChartPeriod = period;
  selectedChartPointIndex = -1;
  ['1m', '3m', '6m', '1y', 'all'].forEach(p => {
    const btn = document.getElementById(`period-btn-${p}`);
    if (!btn) return;
    if (p === period) {
      btn.classList.add('bg-elevated', 'text-white');
      btn.classList.remove('text-gray-400');
    } else {
      btn.classList.remove('bg-elevated', 'text-white');
      btn.classList.add('text-gray-400');
    }
  });
  renderChartView();
}

function selectChartPoint(idx, triggerHaptic = false) {
  if (idx < 0 || idx >= chartSessionsData.length) return;
  if (triggerHaptic && idx !== selectedChartPointIndex && navigator.vibrate) {
    try { navigator.vibrate(8); } catch (e) {}
  }
  selectedChartPointIndex = idx;

  const session = chartSessionsData[idx];
  const val = chartValuesData[idx];
  const lastEl = document.getElementById('chart-stat-last');
  const lastLabelEl = document.getElementById('chart-stat-last-label');
  const detailsCard = document.getElementById('chart-point-details');
  const dateBadge = document.getElementById('chart-detail-date');
  const metricNameEl = document.getElementById('chart-detail-metric-name');
  const metricValueEl = document.getElementById('chart-detail-metric-value');
  const setsWrap = document.getElementById('chart-detail-sets');

  if (lastEl) lastEl.textContent = `${val} ${chartUnit}`;
  if (lastLabelEl) lastLabelEl.textContent = `Точка (${formatShortDate(session.date)})`;

  if (detailsCard && session) {
    detailsCard.classList.remove('hidden');
    dateBadge.textContent = formatShortDate(session.date);
    const metricNames = { maxWeight: 'Макс. вес', index: 'Индекс', tonnage: 'Тоннаж', e1rm: '1ПМ', maxReps: 'Макс. повторы', totalReps: 'Всего повторов' };
    metricNameEl.textContent = metricNames[chartEffectiveMetric] || '';
    metricValueEl.textContent = `${val} ${chartUnit}`;

    const validSets = (session.sets || []).filter(s => s.w !== '' || s.r !== '');
    setsWrap.innerHTML = validSets.map((s, setIdx) => {
      const modMeta = getModifierMeta(s.mod);
      return `
            <div class="bg-oled border border-white/10 rounded-xl px-2.5 py-1.5">
              <div class="text-[11px] text-gray-400">Подход ${setIdx + 1}</div>
              <div class="text-base font-extrabold font-mono mt-0.5 whitespace-nowrap">
                <span class="text-white">${escapeHTML(String(s.w || '—'))}</span><span class="text-gray-500 font-bold mx-0.5">×</span><span class="${modMeta.colorClass}">${escapeHTML(String(formatReps(s) || 0))}</span>
              </div>
            </div>
          `;
    }).join('');
    const noteEl = document.getElementById('chart-detail-note');
    if (noteEl) {
      noteEl.textContent = session.note || '';
      noteEl.classList.toggle('hidden', !session.note);
    }
  }

  if (chartInstance) {
    chartInstance.draw();
  }
  updateIndexAvgHighlight();
}

// Custom Chart.js Crosshair & Active Point Highlight Plugin
const chartScrubCrosshairPlugin = {
  id: 'chartScrubCrosshair',
  afterDatasetsDraw(chart) {
    if (selectedChartPointIndex < 0) return;
    const meta = chart.getDatasetMeta(0);
    if (!meta || !meta.data || !meta.data[selectedChartPointIndex]) return;

    const point = meta.data[selectedChartPointIndex];
    const { ctx, chartArea } = chart;
    if (!chartArea) return;

    ctx.save();
    // Vertical dashed crosshair line
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(204, 255, 0, 0.55)';
    ctx.moveTo(point.x, chartArea.top);
    ctx.lineTo(point.x, chartArea.bottom);
    ctx.stroke();

    // Outer glow ring around selected point
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(point.x, point.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(204, 255, 0, 0.25)';
    ctx.fill();

    // Inner bright point
    ctx.beginPath();
    ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#CCFF00';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#000000';
    ctx.stroke();
    ctx.restore();
  }
};

// A vertical band at every point of a day that has a global line (a note line starting with "!", in ANY exercise); the line is written along the band in ONE line (cut with "…" when it is longer)
const NOTE_BAND_MAX_PX = 16;
const NOTE_BAND_TEXT_MIN_PX = 10;   // narrower bands (very dense chart) get no text
const chartNoteBandsPlugin = {
  id: 'chartNoteBands',
  beforeDatasetsDraw(chart) {
    const meta = chart.getDatasetMeta(0);
    const area = chart.chartArea;
    if (!meta || !meta.data || !area) return;
    const pts = meta.data;
    let step = area.right - area.left;
    for (let i = 1; i < pts.length; i++) step = Math.min(step, Math.abs(pts[i].x - pts[i - 1].x));
    const bandW = Math.max(4, Math.min(NOTE_BAND_MAX_PX, step - 2));
    const { ctx } = chart;
    ctx.save();
    pts.forEach((pt, i) => {
      const text = chartBandTexts[i] || '';
      if (!text) return;
      const x0 = Math.min(Math.max(pt.x - bandW / 2, area.left), area.right - bandW);
      ctx.fillStyle = 'rgba(204, 255, 0, 0.12)';
      ctx.fillRect(x0, area.top, bandW, area.bottom - area.top);
      if (bandW < NOTE_BAND_TEXT_MIN_PX) return;
      const room = area.bottom - area.top - 12;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, area.top, bandW, area.bottom - area.top);
      ctx.clip();
      ctx.font = `600 ${Math.min(11, Math.floor(bandW - 4))}px Inter, -apple-system, sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      let shown = text;
      if (ctx.measureText(shown).width > room) {
        while (shown.length > 1 && ctx.measureText(shown + '…').width > room) shown = shown.slice(0, -1);
        shown = shown.trimEnd() + '…';
      }
      ctx.translate(x0 + bandW / 2, area.top + 6);
      ctx.rotate(Math.PI / 2);           // reads from the top down
      ctx.fillText(shown, 0, 0);
      ctx.restore();
    });
    ctx.restore();
  }
};

// ---- Index: bars with the mean of the sessions in groups of 3, counted from the LAST session back to the first ----
// (the bars are 3 times fewer than the points; the earliest group may hold 1–2 sessions)
const INDEX_AVG_BAR = 'rgba(204,255,0,0.28)';
const INDEX_AVG_BAR_SELECTED = '#CCFF00';

function buildIndexAvgGroups(values, dates) {
  const groups = [];
  for (let end = values.length; end > 0; end -= 3) {
    const from = Math.max(0, end - 3);
    const part = values.slice(from, end);
    groups.unshift({
      value: Math.round(part.reduce((a, b) => a + b, 0) / part.length * 10) / 10,
      n: part.length, from, to: end - 1, label: formatShortDate(dates[end - 1])
    });
  }
  return groups;
}

// Index only: a switch inside the chart card: the line over the trainings or the bars "mean of 3"
let indexChartView = 'line';   // 'line' | 'bars'

function setIndexChartView(view) {
  indexChartView = view;
  renderIndexAvgChart();
}

function hideIndexAvgChart() {
  ['chart-index-view-tabs', 'chart-index-avg-container'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
  if (indexAvgChartInstance) { indexAvgChartInstance.destroy(); indexAvgChartInstance = null; }
}

function renderIndexAvgChart() {
  const tabs = document.getElementById('chart-index-view-tabs');
  const wrap = document.getElementById('chart-index-avg-container');
  const lineWrap = document.getElementById('chart-canvas-container');
  if (!tabs || !wrap || !lineWrap) return;
  if (chartEffectiveMetric !== 'index' || chartIndexAvgData.length === 0 || typeof Chart !== 'function') {
    hideIndexAvgChart();
    return;
  }
  tabs.classList.remove('hidden');
  [['line', 'index-view-line'], ['bars', 'index-view-bars']].forEach(([v, id]) => {
    const b = document.getElementById(id);
    b.classList.toggle('bg-elevated', v === indexChartView);
    b.classList.toggle('text-white', v === indexChartView);
    b.classList.toggle('text-gray-400', v !== indexChartView);
  });
  if (indexAvgChartInstance) { indexAvgChartInstance.destroy(); indexAvgChartInstance = null; }
  if (indexChartView !== 'bars') {
    wrap.classList.add('hidden');
    lineWrap.classList.remove('hidden');
    if (chartInstance) chartInstance.resize();
    return;
  }
  lineWrap.classList.add('hidden');
  wrap.classList.remove('hidden');
  // the bars do not start at zero: the index moves by single kilograms, from zero all bars would look the same
  const vals = chartIndexAvgData.map(d => d.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const axisMin = Math.floor(lo - Math.max(1, (hi - lo) * 0.8));
  indexAvgChartInstance = new Chart(document.getElementById('chart-index-avg').getContext('2d'), {
    type: 'bar',
    data: { labels: chartIndexAvgData.map(d => d.label), datasets: [{ data: chartIndexAvgData.map(d => d.value), borderRadius: 5, borderWidth: 1.5, borderSkipped: false }] },
    options: {
      locale: 'en-US',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 180 },
      events: ['click'],
      interaction: { mode: 'index', intersect: false },
      onClick: (evt, _els, chart) => {
        const hit = chart.getElementsAtEventForMode(evt, 'index', { intersect: false }, true);
        if (hit.length) setTimeout(() => selectChartPoint(chartIndexAvgData[hit[0].index].to, true), 0);   // the last session of the group
      },
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#9CA3AF', maxTicksLimit: 7, font: { size: 10, family: 'Inter' } } },
        y: { min: axisMin, grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#9CA3AF', maxTicksLimit: 4, font: { size: 10, family: 'Inter' } } }
      }
    }
  });
  updateIndexAvgHighlight();
}

// The selected bar is bright; a bar of fewer than 3 sessions has a dashed outline; the header says how many sessions the selected one has
function updateIndexAvgHighlight() {
  const chart = indexAvgChartInstance;
  if (!chart) return;
  const ds = chart.data.datasets[0];
  const sel = chartIndexAvgData.findIndex(d => selectedChartPointIndex >= d.from && selectedChartPointIndex <= d.to);
  ds.backgroundColor = chartIndexAvgData.map((_, i) => i === sel ? INDEX_AVG_BAR_SELECTED : INDEX_AVG_BAR);
  ds.borderColor = chartIndexAvgData.map(d => d.n < 3 ? 'rgba(204,255,0,0.75)' : 'rgba(0,0,0,0)');
  ds.borderDash = [3, 3];
  chart.update('none');
  const valEl = document.getElementById('chart-index-avg-value');
  const cur = chartIndexAvgData[sel];
  if (valEl) valEl.textContent = cur ? `${cur.value} кг${cur.n < 3 ? ` · по ${cur.n} из 3` : ''}` : '';
}

function renderChartView() {
  const exId = document.getElementById('chart-exercise-select').value;
  const ex = appState.exercises[exId];
  const emptyMsg = document.getElementById('chart-empty-msg');
  const canvasWrap = document.getElementById('chart-canvas-container');
  const detailsCard = document.getElementById('chart-point-details');

  const prEl = document.getElementById('chart-stat-pr');
  const lastEl = document.getElementById('chart-stat-last');
  const diffEl = document.getElementById('chart-stat-diff');

  const bodyweight = isBodyweightExercise(ex);
  updateMetricButtons(bodyweight);
  chartEffectiveMetric = bodyweight ? BODYWEIGHT_METRIC[activeChartMetric] : (activeChartMetric === 'reps' ? 'maxReps' : activeChartMetric);
  chartUnit = (chartEffectiveMetric === 'maxReps' || chartEffectiveMetric === 'totalReps') ? 'повт' : 'кг';

  if (!ex || !ex.history || ex.history.length === 0) {
    emptyMsg.textContent = 'Недостаточно записей для построения графика';
    emptyMsg.classList.remove('hidden');
    canvasWrap.classList.add('hidden');
    hideIndexAvgChart();
    if (detailsCard) detailsCard.classList.add('hidden');
    chartSessionsData = [];
    chartValuesData = [];
    prEl.textContent = '—';
    lastEl.textContent = '—';
    diffEl.textContent = '—';
    return;
  }

  const data = computeChartData(ex, chartEffectiveMetric, activeChartPeriod);
  const labels = data.points.map(p => formatShortDate(p.session.date));
  const values = data.points.map(p => p.val);

  chartSessionsData = data.points.map(p => p.session);
  chartBandTexts = chartSessionsData.map(x => getDayGlobalNotes(x.date, exId).join(' · '));
  chartIndexAvgData = buildIndexAvgGroups(data.points.map(p => p.val), chartSessionsData.map(x => x.date));
  chartValuesData = values;

  if (values.length === 0) {
    emptyMsg.textContent = data.hasAny
      ? 'За выбранный период тренировок нет'
      : 'Недостаточно записей для построения графика';
    emptyMsg.classList.remove('hidden');
    canvasWrap.classList.add('hidden');
    hideIndexAvgChart();
    if (detailsCard) detailsCard.classList.add('hidden');
    prEl.textContent = data.pr !== null ? `${data.pr} ${chartUnit}` : '—';
    lastEl.textContent = '—';
    diffEl.textContent = '—';
    return;
  }

  emptyMsg.classList.add('hidden');
  canvasWrap.classList.remove('hidden');

  const pr = data.pr; // all-time record, independent of the selected period
  const first = values[0];
  const last = values[values.length - 1];
  const diff = round2(last - first);

  prEl.textContent = `${pr} ${chartUnit}`;
  diffEl.textContent = `${diff >= 0 ? '+' : ''}${diff} ${chartUnit}`;
  diffEl.className = `text-base font-extrabold font-mono mt-0.5 ${diff >= 0 ? 'text-emerald-400' : 'text-red-400'}`;

  const ctx = document.getElementById('progress-chart').getContext('2d');
  if (chartInstance) chartInstance.destroy();

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: values,
        borderColor: '#CCFF00',
        backgroundColor: 'rgba(204, 255, 0, 0.14)',
        borderWidth: 3,
        pointBackgroundColor: '#CCFF00',
        pointBorderColor: '#000000',
        pointBorderWidth: 2,
        pointRadius: values.length > 20 ? 3 : 4.5,
        pointHoverRadius: 6,
        fill: true,
        tension: 0.3
      }]
    },
    plugins: [chartNoteBandsPlugin, chartScrubCrosshairPlugin],
    options: {
      locale: 'en-US', // dot as decimal separator on axes
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 180 },
      interaction: {
        mode: 'index',
        intersect: false
      },
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false }
      },
      scales: {
        x: {
          grid: { color: 'rgba(255,255,255,0.06)' },
          ticks: {
            color: '#9CA3AF',
            maxTicksLimit: 7,
            font: { size: 11, family: 'Inter' }
          }
        },
        y: {
          grid: { color: 'rgba(255,255,255,0.06)' },
          ticks: { color: '#9CA3AF', font: { size: 11, family: 'Inter' }, precision: chartUnit === 'кг' ? undefined : 0 }
        }
      }
    }
  });

  renderIndexAvgChart();

  const defaultIdx = (selectedChartPointIndex >= 0 && selectedChartPointIndex < values.length)
    ? selectedChartPointIndex
    : values.length - 1;
  selectChartPoint(defaultIdx, false);
}

// Touch / Mouse Scrubbing on Chart Canvas (Stocks-style finger drag)
(function setupChartTouchInteractions() {
  const container = document.getElementById('chart-canvas-container');
  const swipeZone = document.getElementById('charts-swipe-zone');

  function scrubAtClientX(clientX) {
    if (!chartInstance || chartSessionsData.length === 0) return;
    const canvas = chartInstance.canvas;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const meta = chartInstance.getDatasetMeta(0);
    if (!meta || !meta.data || meta.data.length === 0) return;

    let closestIdx = 0;
    let minDist = Infinity;
    meta.data.forEach((pt, idx) => {
      const d = Math.abs(pt.x - x);
      if (d < minDist) {
        minDist = d;
        closestIdx = idx;
      }
    });
    selectChartPoint(closestIdx, true);
  }

  if (container) {
    let isScrubbing = false;
    container.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 1) {
        isScrubbing = true;
        scrubAtClientX(e.touches[0].clientX);
      }
    }, { passive: true });

    container.addEventListener('touchmove', (e) => {
      if (!isScrubbing || !e.touches || e.touches.length !== 1) return;
      e.preventDefault();
      scrubAtClientX(e.touches[0].clientX);
    }, { passive: false });

    container.addEventListener('touchend', () => { isScrubbing = false; });
    container.addEventListener('touchcancel', () => { isScrubbing = false; });

    container.addEventListener('mousedown', (e) => {
      isScrubbing = true;
      scrubAtClientX(e.clientX);
    });
    window.addEventListener('mousemove', (e) => {
      if (isScrubbing) scrubAtClientX(e.clientX);
    });
    window.addEventListener('mouseup', () => { isScrubbing = false; });
  }

  // Horizontal swipe on top chart controls to switch exercises
  if (swipeZone) {
    let startX = 0;
    let startY = 0;
    swipeZone.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 1) {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      }
    }, { passive: true });

    swipeZone.addEventListener('touchend', (e) => {
      if (!e.changedTouches || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        stepChartExercise(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }
})();

// The area under the chart (down to the tab bar) also switches exercises with a horizontal swipe
attachHorizontalSwipe(document.getElementById('charts-swipe-bottom'), dir => stepChartExercise(dir));

// GYM LOG: экран тренировки: карусель упражнений, ввод подходов, запись в историю.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

let currentSlideIndex = 0;

// The exercise that is open in the workout tab (null when the day has none)
function getCurrentWorkoutExerciseId() {
  const split = typeof getActiveSplit === 'function' ? getActiveSplit() : null;
  const ids = split ? (split.exerciseIds || []).filter(id => appState.exercises[id]) : [];
  return ids[currentSlideIndex] || null;
}

let activePopoverKey = null; // e.g., "ex_bench:0"

let popoverTriggerMode = null; // 'focus' | 'step'

function formatPlanCellHTML(planObj) {
  const hasW = planObj.w !== '' && planObj.w !== null && planObj.w !== undefined;
  const hasR = planObj.r !== '' && planObj.r !== null && planObj.r !== undefined;
  if (hasW && hasR) {
    return `<span class="text-sm font-extrabold text-white font-mono">${planObj.w}</span><span class="text-xs text-gray-500 mx-0.5">×</span><span class="text-sm font-extrabold text-white font-mono">${formatReps(planObj)}</span>`;
  }
  if (hasW) {
    return `<span class="text-sm font-extrabold text-white font-mono">${planObj.w}</span><span class="text-[11px] text-gray-400 ml-0.5">кг</span>`;
  }
  if (hasR) {
    return `<span class="text-xs text-gray-500 mr-0.5">×</span><span class="text-sm font-extrabold text-white font-mono">${formatReps(planObj)}</span>`;
  }
  return `<span class="text-xs text-gray-500 font-mono">—</span>`;
}

// Next / previous training day (wraps around), for the swipe on the day name
function stepSplit(delta) {
  const splits = appState.splits;
  if (splits.length <= 1) return;
  const idx = Math.max(0, splits.findIndex(s => s.id === appState.activeSplitId));
  const next = splits[(idx + delta + splits.length) % splits.length];
  if (navigator.vibrate) {
    try { navigator.vibrate(10); } catch (e) {}
  }
  handleSplitChange(next.id);
}

function handleSplitChange(newSplitId) {
  appState.activeSplitId = newSplitId;
  currentSlideIndex = 0;
  activePopoverKey = null;
  saveState();
  renderWorkoutScreen();
}

function renderExerciseSlideHTML(ex) {
  const baseTitleSize = appState.devSettings.titleFontSize || 26;
  const stepW = getStepW(ex);
  const sortedHistory = getSortedHistory(ex);
  const last3 = sortedHistory.slice(-3); // Last 3 sessions, newest at bottom
  // Columns follow the template, but never hide sets of the shown past sessions
  const colsCount = Math.max(ex.setsCount || 1, ...last3.map(sess => (sess.sets || []).length));
  const colsArray = Array.from({ length: colsCount }, (_, i) => i + 1);

  // Auto-shrink title slightly if very long so it stays strictly 1 line
  const computedTitleSize = ex.name.length > 26
    ? Math.max(17, baseTitleSize - 5)
    : ex.name.length > 20
      ? Math.max(19, baseTitleSize - 3)
      : baseTitleSize;

  // Build Last 3 Workouts Rows
  let historyRowsHTML = '';
  const hasNextPlanRow = ex.nextPlan && (ex.nextPlan.w !== '' || ex.nextPlan.r !== '');
  if (last3.length === 0 && !hasNextPlanRow) {
    historyRowsHTML = `
            <tr>
              <td colspan="${colsCount + 1}" class="py-2.5 px-3 text-center text-xs text-gray-500">
                Нет прошлых записей
              </td>
            </tr>
          `;
  } else {
    historyRowsHTML = last3.map(session => {
      const cells = colsArray.map((_, setIdx) => {
        const s = session.sets[setIdx];
        if (!s || (s.w === '' && s.r === '')) {
          return `<td style="height: var(--ui-table-row-h)" class="px-1.5 text-center text-xs text-gray-500 font-mono">—</td>`;
        }
        const modMeta = getModifierMeta(s.mod);
        return `
                <td style="height: var(--ui-table-row-h)" class="px-1.5 text-center whitespace-nowrap">
                  <span class="text-sm font-extrabold text-white font-mono">${s.w}</span><span class="text-xs text-gray-500 mx-0.5">×</span><span class="text-sm font-extrabold ${modMeta.colorClass} font-mono">${formatReps(s)}</span>
                </td>
              `;
      }).join('');

      return `
              <tr class="border-t border-white/10">
                <td style="height: var(--ui-table-row-h)" class="px-1.5 w-1 text-xs font-bold text-gray-400 font-mono whitespace-nowrap sticky left-0 bg-oled">
                  ${formatShortDate(session.date)}
                </td>
                ${cells}
              </tr>
            `;
    }).join('');

    if (hasNextPlanRow) {
      const planCells = colsArray.map((_, setIdx) => {
        if (setIdx === 0) {
          return `
                  <td style="height: var(--ui-table-row-h)" class="px-1.5 text-center whitespace-nowrap">
                    ${formatPlanCellHTML(ex.nextPlan)}
                  </td>
                `;
        }
        return `<td style="height: var(--ui-table-row-h)" class="px-1.5 text-center text-xs text-gray-500 font-mono">—</td>`;
      }).join('');

      historyRowsHTML += `
              <tr class="border-t border-iosBlue/30 bg-iosBlue/5">
                <td style="height: var(--ui-table-row-h)" class="px-1.5 w-1 text-xs font-bold text-iosBlue font-mono whitespace-nowrap sticky left-0 bg-oled">
                  &nbsp;
                </td>
                ${planCells}
              </tr>
            `;
    }
  }

  // Build Today's Input Rows
  const todayRowsHTML = ex.draftSets.map((setObj, setIdx) => {
    const modMeta = getModifierMeta(setObj.mod);
    const key = `${ex.id}:${setIdx}`;
    const popoverOpen = activePopoverKey === key;

    const popoverHTML = `
            <div id="popover-${ex.id}-${setIdx}" data-reps-zone="${key}"
              ontouchstart="event.preventDefault()"
              onmousedown="event.preventDefault()"
              class="${popoverOpen ? '' : 'hidden'} popover-enter absolute -top-12 left-0 right-0 w-full z-30 grid grid-cols-4 gap-1.5 bg-card/95 backdrop-blur-md border border-white/20 p-1.5 rounded-2xl shadow-2xl">
              ${REP_MODIFIERS.map(m => `
                <button type="button" data-mod-id="${m.id}"
                  ontouchstart="event.preventDefault(); selectRepModifier('${ex.id}', ${setIdx}, '${m.id}')"
                  onmousedown="event.preventDefault(); selectRepModifier('${ex.id}', ${setIdx}, '${m.id}')"
                  class="mod-choice-btn py-1.5 px-1 rounded-xl text-xs font-bold border text-center transition ${setObj.mod === m.id ? m.activeBg : m.idleBg} whitespace-nowrap">
                  ${m.label}
                </button>
              `).join('')}
            </div>
          `;

    return `
            <div style="height: var(--ui-input-row-h)"
              class="relative flex items-center gap-2">

              ${popoverHTML}

              <!-- Set Number -->
              <span class="w-4 text-center text-xs font-extrabold text-gray-400 font-mono shrink-0">${setIdx + 1}</span>

              <!-- Weight Controls -->
              <div class="flex items-center flex-1 min-w-0 bg-white/[0.03] rounded-2xl border border-white/5 h-12 overflow-hidden">
                <button type="button" onclick="stepSetValue('${ex.id}', ${setIdx}, 'w', ${-stepW})"
                  class="w-11 h-full flex items-center justify-center text-gray-300 active:bg-white/10 text-lg font-bold shrink-0">−</button>
                <input id="input-w-${ex.id}-${setIdx}" type="text" inputmode="decimal" autocomplete="off" placeholder="кг"
                  value="${setObj.w}"
                  onfocus="handleWeightFocus('${ex.id}', ${setIdx})"
                  oninput="updateSetValue('${ex.id}', ${setIdx}, 'w', sanitizeDecimalInput(this))"
                  class="w-full min-w-0 bg-transparent text-center font-extrabold text-white font-mono focus:outline-none" />
                <button type="button" onclick="stepSetValue('${ex.id}', ${setIdx}, 'w', ${stepW})"
                  class="w-11 h-full flex items-center justify-center text-gray-300 active:bg-white/10 text-lg font-bold shrink-0">+</button>
              </div>

              <!-- Reps Controls with Colored Text & Difficulty Popover -->
              <div data-reps-zone="${key}" class="relative flex items-center flex-1 min-w-0 bg-white/[0.03] rounded-2xl border border-white/5 h-12">
                <button type="button" onclick="stepSetValue('${ex.id}', ${setIdx}, 'r', -1)"
                  class="w-11 h-full flex items-center justify-center text-gray-300 active:bg-white/10 text-lg font-bold shrink-0 rounded-l-2xl">−</button>
                <input id="input-r-${ex.id}-${setIdx}" type="text" inputmode="decimal" autocomplete="off" placeholder="повт"
                  value="${setObj.r}"
                  onfocus="handleRepsFocus('${ex.id}', ${setIdx})"
                  onblur="handleRepsBlur('${ex.id}', ${setIdx})"
                  oninput="sanitizeRepsInput(this); updateSetValue('${ex.id}', ${setIdx}, 'r', this.value)"
                  class="w-full min-w-0 bg-transparent text-center font-extrabold ${modMeta.colorClass} font-mono focus:outline-none" />
                <button type="button" onclick="stepSetValue('${ex.id}', ${setIdx}, 'r', 1)"
                  class="w-11 h-full flex items-center justify-center text-gray-300 active:bg-white/10 text-lg font-bold shrink-0 rounded-r-2xl">+</button>
              </div>
            </div>
          `;
  }).join('');

  // Optional Plan Input Row Below Main Sets (No Modifiers Popover, White Text)
  let planInputRowHTML = '';
  if (ex.planEnabled) {
    const pSet = ex.planSet || { w: '', r: '' };

    planInputRowHTML = `
            <div style="height: var(--ui-input-row-h)"
              class="relative flex items-center gap-2">

              <span class="w-4 text-center text-[10px] font-extrabold text-iosBlue uppercase shrink-0">Пл</span>

              <div class="flex items-center flex-1 min-w-0 bg-iosBlue/15 rounded-2xl border border-iosBlue/40 h-12 overflow-hidden">
                <button type="button" onclick="stepSetValue('${ex.id}', 'plan', 'w', ${-stepW})"
                  class="w-11 h-full flex items-center justify-center text-iosBlue active:bg-iosBlue/15 text-lg font-bold shrink-0">−</button>
                <input id="input-w-${ex.id}-plan" type="text" inputmode="decimal" autocomplete="off" placeholder="кг"
                  value="${pSet.w}"
                  oninput="updateSetValue('${ex.id}', 'plan', 'w', sanitizeDecimalInput(this))"
                  class="w-full min-w-0 bg-transparent text-center font-extrabold text-white font-mono focus:outline-none" />
                <button type="button" onclick="stepSetValue('${ex.id}', 'plan', 'w', ${stepW})"
                  class="w-11 h-full flex items-center justify-center text-iosBlue active:bg-iosBlue/15 text-lg font-bold shrink-0">+</button>
              </div>

              <div class="relative flex items-center flex-1 min-w-0 bg-iosBlue/15 rounded-2xl border border-iosBlue/40 h-12">
                <button type="button" onclick="stepSetValue('${ex.id}', 'plan', 'r', -1)"
                  class="w-11 h-full flex items-center justify-center text-iosBlue active:bg-iosBlue/15 text-lg font-bold shrink-0 rounded-l-2xl">−</button>
                <input id="input-r-${ex.id}-plan" type="text" inputmode="decimal" autocomplete="off" placeholder="повт"
                  value="${pSet.r}"
                  oninput="sanitizeRepsInput(this); updateSetValue('${ex.id}', 'plan', 'r', this.value)"
                  class="w-full min-w-0 bg-transparent text-center font-extrabold text-white font-mono focus:outline-none" />
                <button type="button" onclick="stepSetValue('${ex.id}', 'plan', 'r', 1)"
                  class="w-11 h-full flex items-center justify-center text-iosBlue active:bg-iosBlue/15 text-lg font-bold shrink-0 rounded-r-2xl">+</button>
              </div>
            </div>
          `;
  }

  return `
          <section data-ex-id="${ex.id}" class="swipe-slide h-full overflow-y-hidden px-3.5 pt-2 pb-16">
            <div class="exercise-card-box bg-card border border-white/10 rounded-3xl p-3.5 shadow-xl flex flex-col">
              
              <!-- Single-line Exercise Title -->
              <h2 style="font-size: ${computedTitleSize}px"
                class="font-extrabold text-white leading-tight whitespace-nowrap overflow-hidden text-ellipsis">
                ${escapeHTML(ex.name)}
              </h2>

              <!-- Goal Badge, Technique Link Badge & Full History Button -->
              <div class="flex items-center justify-between gap-2 mt-1.5">
                <div class="flex items-center gap-1.5 min-w-0">
                  <button type="button" onclick="openExerciseModal('${ex.id}', '')" aria-label="Изменить упражнение"
                    style="font-size: var(--ui-goal-size)"
                    class="bg-lime/15 text-lime border border-lime/40 font-bold pl-2.5 pr-2 py-0.5 rounded-xl shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 active:opacity-75 transition">
                    <span>Цель: ${escapeHTML(ex.repRange)}</span>
                    <svg class="w-3.5 h-3.5 opacity-80" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                    </svg>
                  </button>
                  ${ex.link ? `
                    <a href="${escapeHTML(normalizeUrl(ex.link))}" target="_blank" rel="noopener noreferrer"
                      style="font-size: var(--ui-goal-size)"
                      class="bg-iosBlue/15 text-iosBlue border border-iosBlue/40 font-bold px-2.5 py-0.5 rounded-xl shrink-0 active:opacity-75 transition">
                      Ссылка
                    </a>
                  ` : ''}
                </div>

                <button onclick="openHistoryModal('${ex.id}')"
                  class="text-xs font-semibold text-iosBlue active:opacity-70 flex items-center gap-0.5 shrink-0">
                  <span>Вся таблица (${sortedHistory.length})</span>
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>

              <!-- Auto-Expanding Notes Field (No Label) -->
              <div class="mt-2.5 bg-elevated/40 border border-white/5 rounded-2xl px-3 py-2">
                <textarea rows="1" placeholder="Добавить заметку..."
                  ontouchstart="this.style.fontSize='16px'"
                  onfocus="requestAnimationFrame(() => { this.style.fontSize=''; autoResizeTextarea(this); })"
                  oninput="autoResizeTextarea(this); updateSlideScrollLock()"
                  onchange="updateExerciseNotes('${ex.id}', this.value)"
                  class="auto-grow-note block w-full bg-transparent text-gray-200 placeholder-gray-500 focus:outline-none resize-none leading-normal overflow-hidden">${escapeHTML(ex.notes || '')}</textarea>
              </div>

              <!-- Last 3 Workouts Matrix Table (No Header Title, Visually Separated TH) -->
              <div class="history-scroll mt-2.5 overflow-x-auto rounded-2xl border border-white/10 bg-oled/90">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="bg-elevated/70 border-b border-white/10 text-[10px] uppercase tracking-wider text-gray-300">
                      <th class="py-1.5 px-1.5 w-1 whitespace-nowrap font-bold sticky left-0 bg-elevated">Дата</th>
                      ${colsArray.map(n => `<th class="py-1.5 px-1.5 text-center font-bold">Подх. ${n}</th>`).join('')}
                    </tr>
                  </thead>
                  <tbody>
                    ${historyRowsHTML}
                  </tbody>
                </table>
              </div>

              <!-- Today's Input Section (Card Ends Right After Last Row) -->
              <div class="mt-2.5 space-y-2">
                <!-- Set count stepper, today only (the template in "Программы" is not changed) -->
                <div class="flex items-center justify-end gap-1.5">
                  <button type="button" aria-label="Убрать подход" onclick="removeDraftSet('${ex.id}')" ${ex.draftSets.length <= 1 ? 'disabled' : ''}
                    class="w-10 h-8 flex items-center justify-center rounded-xl border border-white/15 bg-white/[0.03] text-gray-300 disabled:opacity-30 active:bg-white/10 transition">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" d="M5 12h14" /></svg>
                  </button>
                  <span class="min-w-[1.75rem] text-center text-sm font-extrabold text-white font-mono">${ex.draftSets.length}</span>
                  <button type="button" aria-label="Добавить подход" onclick="addDraftSet('${ex.id}')" ${ex.draftSets.length >= MAX_SETS ? 'disabled' : ''}
                    class="w-10 h-8 flex items-center justify-center rounded-xl border border-white/15 bg-white/[0.03] text-lime disabled:opacity-30 active:bg-white/10 transition">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" d="M12 5v14M5 12h14" /></svg>
                  </button>
                </div>

                ${todayRowsHTML}

                ${planInputRowHTML}
              </div>

            </div>
          </section>
        `;
}

function startFirstSplit() {
  switchTab('programs');
  switchProgramsSubTab('splits');
  openSplitModal();
}

function renderWorkoutScreen() {
  const splitSelect = document.getElementById('split-select');
  splitSelect.innerHTML = appState.splits.length > 0
    ? appState.splits.map(s =>
        `<option value="${s.id}" ${s.id === appState.activeSplitId ? 'selected' : ''}>${escapeHTML(s.name)}</option>`
      ).join('')
    : `<option value="">Нет тренировочных дней</option>`;

  const split = getActiveSplit();
  const carousel = document.getElementById('exercise-carousel');
  const dotsContainer = document.getElementById('exercise-dots');
  const counterEl = document.getElementById('exercise-counter');

  const splitExercises = split
    ? (split.exerciseIds || []).map(id => appState.exercises[id]).filter(Boolean)
    : [];

  const recordBar = document.getElementById('workout-record-bar');
  const recordBtn = document.getElementById('workout-record-btn');

  if (splitExercises.length === 0) {
    dotsContainer.innerHTML = '';
    counterEl.textContent = '0 / 0';
    if (recordBar) recordBar.classList.add('hidden');
    carousel.innerHTML = appState.splits.length === 0
      ? `
          <div class="w-full h-full flex flex-col items-center justify-center p-6 text-center">
            <div class="text-white text-base font-bold mb-1">Добро пожаловать в GYM LOG</div>
            <div class="text-gray-400 text-sm mb-4">Создайте первый тренировочный день, затем добавьте в него упражнения</div>
            <button onclick="startFirstSplit()" class="bg-lime text-black font-bold text-sm px-4 py-2.5 rounded-xl">
              Создать день
            </button>
          </div>
        `
      : `
          <div class="w-full h-full flex flex-col items-center justify-center p-6 text-center">
            <div class="text-gray-400 text-sm mb-3">В этом дне пока нет упражнений</div>
            <button onclick="switchTab('programs')" class="bg-lime text-black font-bold text-sm px-4 py-2.5 rounded-xl">
              Добавить упражнения
            </button>
          </div>
        `;
    return;
  }

  if (recordBar) recordBar.classList.remove('hidden');
  if (recordBtn) recordBtn.textContent = `Записать (${formatShortDate(getActiveDateISO())})`;

  if (currentSlideIndex >= splitExercises.length) {
    currentSlideIndex = 0;
  }

  splitExercises.forEach(syncExerciseDraft);
  carousel.innerHTML = splitExercises.map(renderExerciseSlideHTML).join('');

  updateSlideIndicators();
  updatePlanButtonUI();

  requestAnimationFrame(() => {
    document.querySelectorAll('.auto-grow-note').forEach(autoResizeTextarea);
    updateSlideScrollLock();
    updateTableScrollContainment();
    const slideWidth = carousel.clientWidth;
    carousel.scrollTo({ left: currentSlideIndex * slideWidth, behavior: 'instant' });
  });
}

function updatePlanButtonUI() {
  const planBtn = document.getElementById('workout-plan-btn');
  if (!planBtn) return;
  const split = getActiveSplit();
  const splitExercises = split
    ? (split.exerciseIds || []).map(id => appState.exercises[id]).filter(Boolean)
    : [];
  const currentEx = splitExercises[currentSlideIndex];
  const isActive = Boolean(currentEx && currentEx.planEnabled);

  if (isActive) {
    planBtn.classList.remove('bg-card/90', 'border-white/15', 'text-gray-300');
    planBtn.classList.add('bg-iosBlue/25', 'border-iosBlue', 'text-iosBlue');
  } else {
    planBtn.classList.add('bg-card/90', 'border-white/15', 'text-gray-300');
    planBtn.classList.remove('bg-iosBlue/25', 'border-iosBlue', 'text-iosBlue');
  }
}

// Re-render a single exercise slide in place (keeps carousel position, other slides and focus elsewhere)
function refreshExerciseSlide(exId) {
  const ex = appState.exercises[exId];
  const oldEl = document.querySelector(`.swipe-slide[data-ex-id="${exId}"]`);
  if (!ex || !oldEl) {
    renderWorkoutScreen();
    return;
  }
  const prevScroll = oldEl.scrollTop;
  syncExerciseDraft(ex);
  const tpl = document.createElement('template');
  tpl.innerHTML = renderExerciseSlideHTML(ex).trim();
  const newEl = tpl.content.firstElementChild;
  oldEl.replaceWith(newEl);
  updatePlanButtonUI();
  requestAnimationFrame(() => {
    newEl.querySelectorAll('.auto-grow-note').forEach(autoResizeTextarea);
    updateSlideScrollLock();
    updateTableScrollContainment();
    newEl.scrollTop = prevScroll;
  });
}

// A table that scrolls sideways must not flip the exercise carousel at its edge
function updateTableScrollContainment() {
  document.querySelectorAll('.history-scroll').forEach(el => {
    el.classList.toggle('contain-x', el.scrollWidth > el.clientWidth + 1);
  });
}

function addDraftSet(exId) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  if (ex.draftSets.length >= MAX_SETS) {
    showToast(`Максимум ${MAX_SETS} подходов`);
    return;
  }
  const last = ex.draftSets[ex.draftSets.length - 1];
  ex.draftSets.push({
    w: last && last.w !== '' ? last.w : '',
    r: '',
    mod: 'rir1'
  });
  ex.draftSetsCustom = ex.draftSets.length !== ex.setsCount;
  saveState();
  refreshExerciseSlide(exId);
}

function removeDraftSet(exId) {
  const ex = appState.exercises[exId];
  if (!ex || ex.draftSets.length <= 1) return;
  const idx = ex.draftSets.length - 1;
  const last = ex.draftSets[idx];
  const doRemove = () => {
    ex.draftSets.pop();
    ex.draftSetsCustom = ex.draftSets.length !== ex.setsCount;
    if (activePopoverKey && activePopoverKey.startsWith(exId + ':')) activePopoverKey = null;
    saveState();
    refreshExerciseSlide(exId);
  };
  if (last.w !== '' || last.r !== '') {
    openConfirmDialog('Убрать подход?', `В подходе ${idx + 1} уже есть данные. Они будут удалены.`, doRemove);
  } else {
    doRemove();
  }
}

function toggleCurrentExercisePlan() {
  const split = getActiveSplit();
  if (!split) return;
  const splitExercises = (split.exerciseIds || []).map(id => appState.exercises[id]).filter(Boolean);
  const currentEx = splitExercises[currentSlideIndex];
  if (!currentEx) return;

  currentEx.planEnabled = !currentEx.planEnabled;
  if (currentEx.planEnabled) {
    const validWeights = (currentEx.draftSets || [])
      .map(s => parseFloat(s.w))
      .filter(w => !isNaN(w) && w > 0);
    const maxTodayWeight = validWeights.length > 0 ? Math.max(...validWeights) : '';
    currentEx.planSet = { w: maxTodayWeight, r: '' };
  }
  saveState();
  refreshExerciseSlide(currentEx.id);
}

function updateSlideScrollLock() {
  const recordBar = document.getElementById('workout-record-bar');
  const barReserve = recordBar ? recordBar.offsetHeight : 62;
  document.querySelectorAll('.swipe-slide').forEach(slide => {
    const card = slide.querySelector('.exercise-card-box');
    if (!card) return;
    // Enable vertical scroll ONLY when the card extends behind the Record button area
    const needsScroll = (card.offsetHeight + barReserve + 12) > slide.clientHeight;
    slide.classList.toggle('overflow-y-auto', needsScroll);
    slide.classList.toggle('overflow-y-hidden', !needsScroll);
  });
}

window.addEventListener('resize', updateSlideScrollLock);

function updateSlideIndicators() {
  const split = getActiveSplit();
  if (!split) return;
  const exercises = (split.exerciseIds || []).map(id => appState.exercises[id]).filter(Boolean);
  const dotsContainer = document.getElementById('exercise-dots');
  const counterEl = document.getElementById('exercise-counter');
  const total = exercises.length;

  counterEl.textContent = `${currentSlideIndex + 1} / ${total}`;
  dotsContainer.innerHTML = exercises.map((_, idx) => `
        <button onclick="goToSlide(${idx})"
          class="h-1.5 rounded-full transition-all ${idx === currentSlideIndex ? 'w-5 bg-lime' : 'w-1.5 bg-white/25'}">
        </button>
      `).join('');
}

function goToSlide(index) {
  const carousel = document.getElementById('exercise-carousel');
  currentSlideIndex = index;
  activePopoverKey = null;
  carousel.scrollTo({ left: index * carousel.clientWidth, behavior: 'smooth' });
  updateSlideIndicators();
  updatePlanButtonUI();
}

document.getElementById('exercise-carousel').addEventListener('scroll', function () {
  const width = this.clientWidth;
  if (width === 0) return;
  const newIndex = Math.round(this.scrollLeft / width);
  if (newIndex !== currentSlideIndex) {
    currentSlideIndex = newIndex;
    activePopoverKey = null;
    updateSlideIndicators();
    updatePlanButtonUI();
  }
}, { passive: true });

// Input & Modifier Interactions
function updateExerciseNotes(exId, val) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  ex.notes = val;
  saveState();
  showToast('Заметка сохранена');
}

// Focus on Set 2+ weight copies previous set's weight if current is empty
function handleWeightFocus(exId, setIdx) {
  const ex = appState.exercises[exId];
  if (!ex || setIdx === 0) return;
  const currentSet = ex.draftSets[setIdx];
  const prevSet = ex.draftSets[setIdx - 1];
  if (currentSet && (currentSet.w === '' || currentSet.w === null) && prevSet && prevSet.w !== '') {
    currentSet.w = prevSet.w;
    saveState();
    const inputEl = document.getElementById(`input-w-${exId}-${setIdx}`);
    if (inputEl) inputEl.value = prevSet.w;
  }
}

const POPOVER_DELAY_MS = 150;   // the popover under the +/- buttons appears this long after the tap
let popoverTimer = 0;

function showPopoverDOM(exId, setIdx, mode) {
  const nextKey = `${exId}:${setIdx}`;
  clearTimeout(popoverTimer);
  if (activePopoverKey && activePopoverKey !== nextKey) {
    const [prevEx, prevIdx] = activePopoverKey.split(':');
    const prevPop = document.getElementById(`popover-${prevEx}-${prevIdx}`);
    if (prevPop) prevPop.classList.add('hidden');
  }
  activePopoverKey = nextKey;
  popoverTriggerMode = mode;
  hideEffortPanel();                    // never two effort panels at once
  const pop = document.getElementById(`popover-${exId}-${setIdx}`);
  if (!pop) return;
  // same width as the panel above the keyboard
  if (pop.parentElement && typeof pop.parentElement.getBoundingClientRect === 'function') {
    const rr = pop.parentElement.getBoundingClientRect();
    pop.style.left = `${EFFORT_PANEL_SIDE_PX - rr.left}px`;
    pop.style.right = 'auto';   // the popover has w-full, so the width is set explicitly
    pop.style.width = `${window.innerWidth - 2 * EFFORT_PANEL_SIDE_PX}px`;
  }
  if (!pop.classList.contains('hidden')) return;   // already visible: stays
  popoverTimer = setTimeout(() => {
    if (activePopoverKey === nextKey) pop.classList.remove('hidden');
  }, POPOVER_DELAY_MS);
}

function hideActivePopoverDOM() {
  clearTimeout(popoverTimer);
  if (!activePopoverKey) return;
  const [exId, setIdx] = activePopoverKey.split(':');
  const pop = document.getElementById(`popover-${exId}-${setIdx}`);
  if (pop) pop.classList.add('hidden');
  activePopoverKey = null;
  popoverTriggerMode = null;
}

// The effort panel for a focused field is the fixed panel above the keyboard (see the end of the file)
function handleRepsFocus() {}
function handleRepsBlur() {}

function selectRepModifier(exId, setIdx, modId) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  const targetSet = setIdx === 'plan' ? ex.planSet : ex.draftSets[setIdx];
  if (!targetSet) return;
  targetSet.mod = modId;
  saveState();

  // Update input text color and preserve focus/keyboard on iOS
  const inputEl = document.getElementById(`input-r-${exId}-${setIdx}`);
  if (inputEl) {
    REP_MODIFIERS.forEach(m => inputEl.classList.remove(m.colorClass));
    inputEl.classList.add(getModifierMeta(modId).colorClass);
  }

  // Update active button state inside popover (all buttons keep colored background)
  const popEl = document.getElementById(`popover-${exId}-${setIdx}`);
  if (popEl) {
    popEl.querySelectorAll('.mod-choice-btn').forEach(btn => {
      const btnMod = btn.dataset.modId;
      const meta = getModifierMeta(btnMod);
      if (btnMod === modId) {
        btn.className = `mod-choice-btn py-1.5 px-1 rounded-xl text-xs font-bold border text-center transition ${meta.activeBg} whitespace-nowrap`;
      } else {
        btn.className = `mod-choice-btn py-1.5 px-1 rounded-xl text-xs font-bold border text-center transition ${meta.idleBg} whitespace-nowrap`;
      }
    });
  }
  paintEffortPanel();
}

function stepSetValue(exId, setIdx, field, delta) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  const targetSet = setIdx === 'plan' ? ex.planSet : ex.draftSets[setIdx];
  if (!targetSet) return;

  const current = field === 'r' ? parseInt(parseRepsInput(targetSet.r).min, 10) : parseFloat(targetSet[field]);
  let next;
  if (!isNaN(current)) {
    next = Math.max(0, round2(current + delta));
  } else if (field === 'r') {
    // Empty reps: the first tap puts a sensible starting value instead of counting from 0
    const prevReps = setIdx !== 'plan' && setIdx > 0 ? parseInt(parseRepsInput(ex.draftSets[setIdx - 1].r).min, 10) : NaN;
    next = prevReps > 0 ? prevReps : (parseRangeLow(ex.repRange) || Math.max(0, delta));
  } else {
    const prevW = setIdx !== 'plan' && setIdx > 0 ? parseFloat(ex.draftSets[setIdx - 1].w) : NaN;
    next = Math.max(0, round2((isNaN(prevW) ? 0 : prevW) + delta));
  }
  targetSet[field] = next;
  saveState();

  const inputEl = document.getElementById(`input-${field}-${exId}-${setIdx}`);
  if (inputEl) inputEl.value = next;

  if (field === 'r' && setIdx !== 'plan') {
    showPopoverDOM(exId, setIdx, 'step');
  }
}

// Close step-triggered popover when tapping outside its reps zone
document.addEventListener('pointerdown', (e) => {
  if (!activePopoverKey || popoverTriggerMode !== 'step') return;
  const insideZone = e.target.closest(`[data-reps-zone="${activePopoverKey}"]`);
  if (!insideZone) {
    hideActivePopoverDOM();
  }
});

function updateSetValue(exId, setIdx, field, rawVal) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  const targetSet = setIdx === 'plan' ? ex.planSet : ex.draftSets[setIdx];
  if (!targetSet) return;

  if (field === 'r') {
    targetSet.r = repsDraftValue(rawVal); // one number, or "8 7" for two (left / right)
  } else if (rawVal === '') {
    targetSet[field] = '';
  } else {
    const num = field === 'w' ? parseDecimal(rawVal) : parseInt(rawVal, 10);
    targetSet[field] = isNaN(num) ? '' : Math.max(0, num);
  }
  saveState();
}

function handleSaveCurrentWorkoutClick() {
  const split = getActiveSplit();
  if (!split) return;
  const splitExercises = (split.exerciseIds || []).map(id => appState.exercises[id]).filter(Boolean);
  const currentEx = splitExercises[currentSlideIndex];
  if (currentEx) {
    handleSaveWorkoutClick(currentEx.id);
  }
}

function handleSaveWorkoutClick(exId) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  const targetDate = getActiveDateISO();

  const hasAnyData = ex.draftSets.some(s => s.w !== '' || s.r !== '');
  if (!hasAnyData) {
    showToast('Введите вес или повторения');
    return;
  }

  if (!Array.isArray(ex.history)) ex.history = [];
  commitWorkoutSession(exId, targetDate);
}

// A draft set -> a stored set. For two reps numbers ("8 7") r is the smaller one (it goes to the statistics), rText keeps both for display.
function toRecordedSet(s) {
  const reps = parseRepsInput(s.r);
  const out = {
    w: s.w === '' ? '' : Number(s.w),
    r: reps.min,
    mod: s.mod || 'rir1'
  };
  if (reps.text) out.rText = reps.text;
  return out;
}

function commitWorkoutSession(exId, targetDate) {
  const ex = appState.exercises[exId];
  const setsCopy = ex.draftSets.map(s => toRecordedSet(s));

  const existingIdx = ex.history.findIndex(h => h.date === targetDate);
  if (existingIdx !== -1) {
    ex.history[existingIdx].sets = setsCopy;
  } else {
    ex.history.push({ date: targetDate, sets: setsCopy });
  }
  ex.history.sort((a, b) => a.date.localeCompare(b.date));

  // Keep today's fields intact until the next day; save planned set if enabled
  ex.draftDate = targetDate;
  if (ex.planEnabled && ex.planSet && (ex.planSet.w !== '' || ex.planSet.r !== '')) {
    ex.nextPlan = { ...toRecordedSet(ex.planSet), mod: 'rir1' };
  } else if (!ex.planEnabled) {
    ex.nextPlan = null;
  }

  activePopoverKey = null;
  saveState();
  refreshExerciseSlide(exId);
  showToast(`Записано за ${formatShortDate(targetDate)}`);
}

// Keyboard (iOS): when a field would end up under the keyboard, iOS shifts the WHOLE screen up on its own and does not
// report it (no visualViewport events), so the bars jump around and the top of the card becomes unreachable.
// So we do it first: on tap we scroll the card ourselves until the field already stands above the keyboard
// with a gap, and only then give the field focus (without the browser's own scrolling). iOS then has nothing to shift.
const KEYBOARD_MIN_PX = 80;       // smaller changes of the visual viewport are not a keyboard
const KEYBOARD_GUESS_PX = 355;    // iPhone keyboard incl. the arrows bar (tuned on the device); used until the real height is visible
const KEYBOARD_MEASURED_TRIM_PX = 15;  // measured 370 on the iPhone - guess 355 (see getKeyboardHeight)
const KEYBOARD_GAP_PX = 75;       // gap between the bottom of the field's row and the effort panel (room for one more row)
const KEYBOARD_VISIBLE_MARGIN_PX = 8;
const KEYBOARD_SETTLE_MS = 150;
const KEYBOARD_SCROLL_MS = 450;   // how long a smooth scroll is considered to be running
const KEYBOARD_RELEASE_MS = 380;  // how long the card scrolls back after the keyboard closes
const EFFORT_PANEL_H = 42;        // effort panel above the keyboard: height, gap to the keyboard
const EFFORT_PANEL_MARGIN = -2;   // panel bottom edge relative to the keyboard top (the layout of the rows does not depend on it)
const EFFORT_PANEL_BLOCK = 50;    // room reserved for the panel above the keyboard when placing rows
const EFFORT_PANEL_SIDE_PX = 14;  // side margin of the panel (the popover under the +/- buttons has the same width)
const EFFORT_PANEL_DELAY_MS = 200; // appears after the keyboard has come up

let keyboardBaseInner = window.innerHeight;   // window height without a keyboard
let keyboardScrollAnim = null;
let keyboardReleaseTimer = 0;
let keyboardPlaced = null;   // where the card was put when the field got the focus: { el, slide, top }; typing returns to exactly that

function getMeasuredKeyboardHeight() {
  const vv = window.visualViewport;
  if (!vv) return 0;
  return Math.max(0, keyboardBaseInner - (vv.offsetTop + vv.height));
}

// While the keyboard height is only a guess, the visual viewport may be panned by iOS (offsetTop > 0): the layout
// coordinates of everything are then offsetTop higher than what is seen on the screen. This is the correction.
function getVisualPanOffset() {
  if (getMeasuredKeyboardHeight() >= KEYBOARD_MIN_PX) return 0;   // a measured height already includes offsetTop
  const vv = window.visualViewport;
  return vv && vv.offsetTop > 0 ? vv.offsetTop : 0;
}
// The measured height (visualViewport, it arrives ~100 ms after the first focus) is what iOS reports for the keyboard with its
// arrows bar: 370 px on the user's iPhone, while the layout was tuned with KEYBOARD_GUESS_PX = 355. The difference is
// subtracted, so that the gaps are the same before and after the measurement arrives.
// The effort panel is pinned to the raw keyboard height (what iOS reports; the guess is brought to the same scale)
function getPanelKeyboardHeight() {
  const k = getMeasuredKeyboardHeight();
  return k >= KEYBOARD_MIN_PX ? k : KEYBOARD_GUESS_PX + KEYBOARD_MEASURED_TRIM_PX;
}
function getKeyboardHeight() {
  const k = getMeasuredKeyboardHeight();
  return k >= KEYBOARD_MIN_PX ? k - KEYBOARD_MEASURED_TRIM_PX : KEYBOARD_GUESS_PX;
}

function getFocusedSlideField() {
  const el = document.activeElement;
  if (!el || !el.matches || !el.matches('input, textarea')) return null;
  return el.closest('.swipe-slide') ? el : null;
}

function cancelKeyboardScroll() {
  if (!keyboardScrollAnim) return;
  clearTimeout(keyboardScrollAnim.timer);
  const { slide } = keyboardScrollAnim;
  keyboardScrollAnim = null;
  slide.scrollTo({ top: slide.scrollTop, behavior: 'instant' }); // stops a smooth scroll that is still running
}

// The browser's own smooth scroll (runs off the main thread). Only this function differs from the hand-made version;
// the placing logic around it is unchanged.
function animateKeyboardScroll(slide, delta) {
  cancelKeyboardScroll();
  const target = slide.scrollTop + delta;
  if (!('scrollBehavior' in document.documentElement.style)) {
    slide.scrollTop = target;
    return;
  }
  const anim = keyboardScrollAnim = { slide, timer: 0 };
  anim.timer = setTimeout(() => { if (keyboardScrollAnim === anim) keyboardScrollAnim = null; }, KEYBOARD_SCROLL_MS);
  slide.scrollTo({ top: target, behavior: 'smooth' });
}

// ---- Effort panel pinned to the top edge of the keyboard (draft rows only; the plan row has none) ----
const FIELD_ID_RE = /^input-([wr])-(.+)-(\d+|plan)$/;
let effortPanel = null;
let effortPanelTimer = 0;

function parseFieldId(el) {
  const m = el && el.id ? FIELD_ID_RE.exec(el.id) : null;
  return m ? { field: m[1], exId: m[2], setIdx: m[3] } : null;
}

function isDraftFieldEl(el) {
  const f = parseFieldId(el);
  return !!f && f.setIdx !== 'plan';
}

function ensureEffortPanel() {
  if (effortPanel) return effortPanel;
  effortPanel = document.createElement('div');
  effortPanel.id = 'effort-panel';
  effortPanel.className = 'hidden grid grid-cols-4 gap-1.5 bg-card/95 backdrop-blur-md border border-white/20 p-1.5 rounded-2xl shadow-2xl';
  effortPanel.style.cssText = `position:fixed;left:${EFFORT_PANEL_SIDE_PX}px;right:${EFFORT_PANEL_SIDE_PX}px;z-index:90`;
  effortPanel.innerHTML = REP_MODIFIERS.map(m =>
    `<button type="button" data-mod-id="${m.id}" class="mod-choice-btn py-1.5 px-1 rounded-xl text-xs font-bold border text-center transition whitespace-nowrap">${m.label}</button>`
  ).join('');
  // taps on the panel must not take the focus from the field (the keyboard stays)
  ['touchstart', 'mousedown'].forEach(evt => effortPanel.addEventListener(evt, e => {
    e.preventDefault();
    const btn = e.target.closest('button[data-mod-id]');
    const f = parseFieldId(getFocusedSlideField());
    if (btn && f && f.setIdx !== 'plan') selectRepModifier(f.exId, parseInt(f.setIdx, 10), btn.dataset.modId);
  }, { passive: false }));
  document.body.appendChild(effortPanel);
  return effortPanel;
}

function hideEffortPanel() {
  clearTimeout(effortPanelTimer);
  effortPanelTimer = 0;
  if (effortPanel) effortPanel.classList.add('hidden');
}

function paintEffortPanel() {
  if (!effortPanel || effortPanel.classList.contains('hidden')) return;
  const f = parseFieldId(getFocusedSlideField());
  const ex = f && appState.exercises[f.exId];
  const set = ex && f.setIdx !== 'plan' ? ex.draftSets[parseInt(f.setIdx, 10)] : null;
  if (!set) return;
  effortPanel.style.bottom = `${getPanelKeyboardHeight() + EFFORT_PANEL_MARGIN - getVisualPanOffset()}px`;
  effortPanel.querySelectorAll('button').forEach(btn => {
    const meta = getModifierMeta(btn.dataset.modId);
    btn.className = `mod-choice-btn py-1.5 px-1 rounded-xl text-xs font-bold border text-center transition ${set.mod === btn.dataset.modId ? meta.activeBg : meta.idleBg} whitespace-nowrap`;
  });
}

function refreshEffortPanel(el) {
  // not together with the popover that the +/- buttons show under a row
  if (!isDraftFieldEl(el) || activePopoverKey) { hideEffortPanel(); return; }
  const panel = ensureEffortPanel();
  panel.style.bottom = `${getPanelKeyboardHeight() + EFFORT_PANEL_MARGIN - getVisualPanOffset()}px`;
  if (!panel.classList.contains('hidden')) { paintEffortPanel(); return; }   // already visible: just update
  if (effortPanelTimer) return;                                              // already waiting
  effortPanelTimer = setTimeout(() => {
    effortPanelTimer = 0;
    const f = getFocusedSlideField();
    if (f && isDraftFieldEl(f) && !activePopoverKey) {
      panel.classList.remove('hidden');
      paintEffortPanel();
    }
  }, EFFORT_PANEL_DELAY_MS);
}

// ---- Diagnostics: an on-screen log of what moves the card (switch it on in the developer settings) ----
let kbLogLines = [];
let kbLogEl = null;
const kbDebugOn = () => !!(appState && appState.devSettings && appState.devSettings.kbDebug);
function kbLog(msg) {
  if (!kbDebugOn()) { if (kbLogEl) { kbLogEl.remove(); kbLogEl = null; kbLogLines = []; } return; }
  if (!kbLogEl) {
    kbLogEl = document.createElement('div');
    kbLogEl.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;pointer-events:none;background:rgba(0,0,0,.78);color:#CCFF00;font:8px/1.2 ui-monospace,Menlo,monospace;white-space:pre-wrap;padding:2px 4px;word-break:break-all';
    document.body.appendChild(kbLogEl);
  }
  kbLogLines.push(`${Math.round(performance.now()) % 100000} ${msg}`);
  if (kbLogLines.length > 40) kbLogLines.shift();
  kbLogEl.textContent = kbLogLines.join('\n');
}
(function setupKeyboardDebug() {
  const short = e => (e.target.id ? e.target.id.replace('input-', '') : e.target.tagName);
  let lastLoggedTop = null;
  let lastVv = '';
  // only scrolls that are NOT ours are interesting (ours are visible in the P lines)
  document.addEventListener('scroll', e => {
    if (!kbDebugOn() || !e.target.classList || !e.target.classList.contains('swipe-slide') || keyboardScrollAnim) return;
    const top = Math.round(e.target.scrollTop);
    if (lastLoggedTop !== null && Math.abs(top - lastLoggedTop) < 4) return;
    lastLoggedTop = top;
    kbLog(`s${top}`);
  }, true);
  document.addEventListener('focusin', e => {
    if (!kbDebugOn()) return;
    kbLog(`fi ${short(e)}`);
  }, true);
  document.addEventListener('focusout', e => kbLog(`fo ${short(e)}`), true);
  if (window.visualViewport) {
    ['resize', 'scroll'].forEach(t => window.visualViewport.addEventListener(t, () => {
      const v = `${Math.round(window.visualViewport.offsetTop)}/${Math.round(window.visualViewport.height)}`;
      if (v !== lastVv) { lastVv = v; kbLog(`vv${t[0]} ${v}`); }
    }));
  }
})();

// Puts the bottom of the field's row exactly KEYBOARD_GAP_PX above the keyboard (scrolling the card either way).
// The last row needs no gap below it: it stands where the row before it would stand (so the gap is one row smaller).
function placeFieldAboveKeyboard(el, force = false, instant = false) {
  const slideNow = el.closest('.swipe-slide');
  const topBefore = slideNow ? Math.round(slideNow.scrollTop) : 0;
  placeFieldAboveKeyboardInner(el, force, instant);
  if (kbDebugOn()) {
    const vv = window.visualViewport;
    kbLog(`P ${el.id.replace('input-', '')}${force ? ' F' : ''}${instant ? ' I' : ''} b${Math.round(el.parentElement.getBoundingClientRect().bottom)} st${topBefore}>${slideNow ? Math.round(slideNow.scrollTop) : 0} k${getKeyboardHeight()} p${getVisualPanOffset()} T${vv ? Math.round(vv.offsetTop) : '-'} H${vv ? Math.round(vv.height) : '-'} i${window.innerHeight} y${Math.round(window.scrollY)}${keyboardScrollAnim ? ' A' : ''}`);
  }
}

function placeFieldAboveKeyboardInner(el, force, instant) {
  if (keyboardReleaseTimer) { clearTimeout(keyboardReleaseTimer); keyboardReleaseTimer = 0; }
  if (keyboardScrollAnim) return; // already moving
  const slide = el.closest('.swipe-slide');
  const kb = getKeyboardHeight();
  const pan = getVisualPanOffset();
  const baseLimit = window.innerHeight - kb - EFFORT_PANEL_BLOCK - KEYBOARD_GAP_PX + pan;   // the panel's place is always reserved

  // How much lower the last row may stand than the others (one row step)
  const rows = Array.from(slide.querySelectorAll('[style*="--ui-input-row-h"]')).filter(r => r.offsetParent !== null);
  const last = rows.length - 1;
  const lastShift = last >= 1 ? rows[last].getBoundingClientRect().bottom - rows[last - 1].getBoundingClientRect().bottom : 0;
  const limit = baseLimit + (last >= 1 && rows[last].contains(el) ? lastShift : 0);

  // Scroll room below the card: the same for every field (so the whole card can be scrolled while the keyboard is up),
  // just enough for the LAST row to rise to its line, and no more
  slide.classList.add('kb-scroll');
  slide.style.paddingBottom = `${Math.max(0, slide.getBoundingClientRect().bottom - (baseLimit + lastShift) - 20)}px`;

  const record = top => { keyboardPlaced = { el, slide, top: Math.max(0, Math.min(top, slide.scrollHeight - slide.clientHeight)) }; };
  let bottom = el.parentElement.getBoundingClientRect().bottom;
  // A row that would sit under the keyboard makes iOS shift the screen: bring it into the visible zone at once first
  const visibleEdge = window.innerHeight - kb - KEYBOARD_VISIBLE_MARGIN_PX + pan;
  if (bottom > visibleEdge) {
    slide.scrollTop += bottom - visibleEdge;
    bottom = el.parentElement.getBoundingClientRect().bottom; // the real position (the card may not scroll that far)
  }
  if (!isDraftFieldEl(el) && !force) { record(slide.scrollTop); return; } // the plan row stays where it is (no panel for it): only kept above the keyboard
  const delta = bottom - limit; // >0: content up, <0: content down
  if (Math.abs(delta) < 1.5) { record(slide.scrollTop); return; }
  if (instant) { slide.scrollTop += delta; record(slide.scrollTop); return; } // the browser's own scroll-to-caret would cancel a smooth scroll
  record(slide.scrollTop + delta);
  animateKeyboardScroll(slide, delta);
}

// Keyboard closed: first scroll the card smoothly to where it will stand without the extra room below, and only then
// remove that room (removing it at once would make the card jump).
function releaseKeyboardSpace() {
  keyboardPlaced = null;
  cancelKeyboardScroll();
  hideEffortPanel();
  if (keyboardReleaseTimer) return;
  const slides = Array.from(document.querySelectorAll('.swipe-slide')).filter(s => s.style.paddingBottom || s.classList.contains('kb-scroll'));
  if (!slides.length) return;
  let wait = 0;
  slides.forEach(slide => {
    const pad = parseFloat(slide.style.paddingBottom) || 0;
    const target = Math.max(0, slide.scrollHeight - pad - slide.clientHeight);
    if (slide.scrollTop > target + 1) {
      slide.scrollTo({ top: target, behavior: 'smooth' });
      wait = KEYBOARD_RELEASE_MS;
    }
  });
  const clear = () => {
    keyboardReleaseTimer = 0;
    if (getFocusedSlideField()) return;
    slides.forEach(slide => {
      slide.classList.remove('kb-scroll');
      if (slide.style.paddingBottom) slide.style.paddingBottom = '';
    });
  };
  if (!wait) { clear(); return; }
  keyboardReleaseTimer = setTimeout(clear, wait);
}

function syncKeyboardState() {
  const el = getFocusedSlideField();
  if (!el) {
    const vv = window.visualViewport;
    if (!(vv && vv.height < keyboardBaseInner - KEYBOARD_MIN_PX)) keyboardBaseInner = window.innerHeight;
    releaseKeyboardSpace();
    return;
  }
  placeFieldAboveKeyboard(el);
  refreshEffortPanel(el);
}

(function setupKeyboardHandling() {
  const fieldOf = t => (t && t.matches && t.matches('input, textarea') && t.closest('.swipe-slide')) ? t : null;
  let timer = null;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(syncKeyboardState, KEYBOARD_SETTLE_MS); };

  const vv = window.visualViewport;
  if (vv) {
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
  }
  document.addEventListener('focusin', () => {
    const el = getFocusedSlideField();
    if (activePopoverKey) hideActivePopoverDOM(); // the +/- popover gives way to the keyboard panel
    if (el) { placeFieldAboveKeyboard(el); refreshEffortPanel(el); } // also when jumping between fields with the keyboard's arrows
    schedule();
  });
  document.addEventListener('focusout', () => setTimeout(syncKeyboardState, 100));

  // The card was dragged away (the keyboard is still up) and the user starts typing: the card scrolls back,
  // so the field stands in its place above the keyboard again. Without typing nothing is moved.
  const bringBackOnTyping = () => {
    const el = getFocusedSlideField();
    if (!el || keyboardScrollAnim) return;
    const slide = el.closest('.swipe-slide');
    // back to exactly the place the card had when the field got the focus (the same for draft rows and the plan row)
    if (keyboardPlaced && keyboardPlaced.el === el && keyboardPlaced.slide === slide) {
      if (Math.abs(slide.scrollTop - keyboardPlaced.top) > 1.5) slide.scrollTop = keyboardPlaced.top;
      return;
    }
    if (isDraftFieldEl(el)) placeFieldAboveKeyboard(el, false, true);
  };
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key && e.key.length > 1 && e.key !== 'Backspace') return; // arrows, Tab, Enter... are not input
    bringBackOnTyping();
  }, true);
  document.addEventListener('beforeinput', e => { if (e.inputType && /^(insert|delete)/.test(e.inputType)) bringBackOnTyping(); }, true);

  // Tap on a field: place first, then focus without the browser's own scroll
  const focusPlaced = el => { kbLog('tap ' + el.id.replace('input-', '') + (document.activeElement === el ? ' same' : '')); placeFieldAboveKeyboard(el); el.focus({ preventScroll: true }); refreshEffortPanel(el); };
  let tap = null;
  document.addEventListener('touchstart', e => {
    cancelKeyboardScroll(); // a finger on the screen stops our animation
    const el = fieldOf(e.target);
    tap = el ? { el, x: e.touches[0].clientX, y: e.touches[0].clientY, moved: false } : null;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (tap && (Math.abs(e.touches[0].clientX - tap.x) > 8 || Math.abs(e.touches[0].clientY - tap.y) > 8)) tap.moved = true;
  }, { passive: true });
  document.addEventListener('touchcancel', () => { tap = null; });
  document.addEventListener('touchend', e => {
    const t = tap;
    tap = null;
    if (!t || t.moved) return;
    e.preventDefault(); // cancels the native focus, after which iOS would shift the screen
    focusPlaced(t.el);
  }, { passive: false });
  // The same for a mouse (desktop browser)
  document.addEventListener('mousedown', e => {
    const el = fieldOf(e.target);
    if (!el) return;
    e.preventDefault();
    focusPlaced(el);
  });
})();

attachHorizontalSwipe(document.getElementById('split-swipe-zone'), dir => stepSplit(dir));

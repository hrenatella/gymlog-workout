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

// A small speech-bubble button next to a date: the day has a note
function noteIconHTML(exId, date) {
  return `<button type="button" aria-label="Заметка за этот день" onclick="openNoteView('${exId}', '${date}')"
    class="inline-flex w-5 h-5 -my-1 items-center justify-center align-middle text-lime active:opacity-60">
    <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M8 10h8M8 14h5m-9 6l2.6-3H18a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v14z" /></svg>
  </button>`;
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
                  ${formatShortDate(session.date)}${session.note ? noteIconHTML(ex.id, session.date) : ''}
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
              class="${popoverOpen ? '' : 'hidden'} popover-enter absolute -top-12 left-0 right-0 w-full z-30 grid grid-cols-5 gap-1.5 bg-card/95 backdrop-blur-md border border-white/20 p-1.5 rounded-2xl shadow-2xl">
              ${REP_MODIFIERS.map(m => `
                <button type="button" data-mod-id="${m.id}"
                  ontouchstart="event.preventDefault(); selectRepModifier('${ex.id}', ${setIdx}, '${m.id}')"
                  onmousedown="event.preventDefault(); selectRepModifier('${ex.id}', ${setIdx}, '${m.id}')"
                  class="mod-choice-btn py-1.5 px-0.5 rounded-xl text-xs font-bold border text-center transition ${setObj.mod === m.id ? m.activeBg : m.idleBg} whitespace-nowrap">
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

  // Note of the previous workout (accent colour; swipe it left / right to dismiss)
  const prevSession = [...sortedHistory].reverse().find(h => h.date !== getActiveDateISO());
  const prevLocalNote = prevSession ? splitDayNote(prevSession.note).local : '';
  const pastNoteHTML = prevSession && prevLocalNote && ex.noteDismissed !== prevSession.date ? `
              <div data-past-note="${ex.id}" data-note-date="${prevSession.date}" style="touch-action: pan-y; user-select: none; -webkit-user-select: none"
                class="mt-2.5 rounded-2xl border border-dashed border-lime/40 bg-lime/[0.06] px-3 py-2">
                <div class="text-[10px] font-bold uppercase tracking-wider text-lime/80">Прошлая тренировка · ${formatShortDate(prevSession.date)}</div>
                <div style="font-size: var(--ui-note-size)" class="mt-0.5 text-lime/90 leading-normal whitespace-pre-wrap break-words">${escapeHTML(prevLocalNote)}</div>
              </div>` : '';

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

              ${pastNoteHTML}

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

            <!-- Note of today for this exercise: its own container under the card -->
            <div data-day-note-box class="mt-2.5 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-3 py-2">
              <textarea rows="1" maxlength="500" placeholder="Заметка за сегодня…"
                ontouchstart="this.style.fontSize='16px'"
                onfocus="requestAnimationFrame(() => { this.style.fontSize=''; autoResizeTextarea(this); })"
                oninput="autoResizeTextarea(this); updateDayNote('${ex.id}', this.value); updateSlideScrollLock()"
                class="auto-grow-note block w-full bg-transparent text-gray-300 placeholder-gray-500 focus:outline-none resize-none leading-normal overflow-hidden">${escapeHTML(ex.draftNote || '')}</textarea>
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

// Draft -> the stored form, to compare today's fields with what is in the history table
function recordSignature(sets, plan) {
  const norm = x => ({ w: x.w === '' || x.w === undefined ? '' : Number(x.w), r: x.r === '' || x.r === undefined ? '' : Number(x.r), t: x.rText || '', m: x.mod || DEFAULT_MODIFIER_ID });
  return JSON.stringify({
    sets: sets.map(norm),
    plan: plan ? [norm(plan).w, norm(plan).r, norm(plan).t] : null
  });
}

// Three states: nothing entered / entered but not saved -> "Записать" (grey / lime);
// saved and fields equal the history -> grey "Записано"; saved but fields differ -> blue "Обновить запись"
function updateRecordButtonUI() {
  const btn = document.getElementById('workout-record-btn');
  if (!btn) return;
  const id = getCurrentWorkoutExerciseId();
  const ex = id ? appState.exercises[id] : null;
  const today = getActiveDateISO();
  const entry = ex ? (ex.history || []).find(h => h.date === today) : null;
  const drafts = ex && Array.isArray(ex.draftSets) ? ex.draftSets : [];
  const hasData = drafts.some(s => s.w !== '' || s.r !== '');

  let state;   // 'empty' | 'save' | 'saved' | 'update'
  let label;
  if (entry) {
    const planNow = ex.planEnabled && ex.planSet && (ex.planSet.w !== '' || ex.planSet.r !== '') ? toRecordedSet(ex.planSet) : null;
    const same = recordSignature(drafts.map(toRecordedSet), planNow) === recordSignature(entry.sets || [], ex.nextPlan || null)
      && (entry.note || '') === (ex.draftNote || '').trim();
    state = same ? 'saved' : 'update';
    label = same ? 'Записано' : 'Обновить запись';
  } else {
    state = hasData ? 'save' : 'empty';
    label = 'Записать';
  }
  btn.textContent = `${label} (${formatShortDate(today)})`;
  btn.disabled = state === 'empty' || state === 'saved';

  const idle = btn.disabled;
  btn.classList.toggle('bg-lime', state === 'save');
  btn.classList.toggle('text-black', state === 'save');
  btn.classList.toggle('shadow-lime/10', state === 'save');
  btn.classList.toggle('bg-iosBlue', state === 'update');
  btn.classList.toggle('text-white', state === 'update');
  btn.classList.toggle('shadow-iosBlue/20', state === 'update');
  btn.classList.toggle('bg-card', idle);
  btn.classList.toggle('border', idle);
  btn.classList.toggle('border-white/10', idle);
  btn.classList.toggle('text-gray-500', idle);
  btn.classList.toggle('shadow-lg', !idle);
  btn.classList.toggle('active:scale-[0.98]', !idle);
}

function updatePlanButtonUI() {
  updateRecordButtonUI();
  updateBackupDot();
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
  ex.draftSets.push({
    w: '',   // the weight is filled in when reps are typed (see autofillWeightFromPrev)
    r: '',
    mod: DEFAULT_MODIFIER_ID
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
    const noteBox = slide.querySelector('[data-day-note-box]');
    const extra = noteBox ? noteBox.offsetHeight + 10 : 0;   // the note container under the card (+ its gap)
    const needsScroll = (card.offsetHeight + extra + barReserve + 12) > slide.clientHeight;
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

// The card was switched: the keyboard of the field of the previous card closes
function closeKeyboardOfSlide() {
  const a = document.activeElement;
  if (a && a.matches && a.matches('input, textarea') && a.closest('.swipe-slide')) a.blur();
}

function goToSlide(index) {
  closeKeyboardOfSlide();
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
    closeKeyboardOfSlide();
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

// The note of today for this exercise: part of the draft, goes to the history with "Записать"
function updateDayNote(exId, val) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  ex.draftNote = val;
  saveState();
  updateRecordButtonUI();
}

// The note of the previous workout is dismissed for good (the next workout's note shows up again)
function dismissPastNote(exId, date) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  ex.noteDismissed = date;
  saveState();
  const el = document.querySelector(`[data-past-note="${exId}"]`);
  if (el) el.remove();
  requestAnimationFrame(() => { updateSlideScrollLock(); updateTableScrollContainment(); });
}

// Swipe the note away: it follows the finger, past a threshold it flies out and is gone.
// Touch: touchmove is non-passive and cancelled as soon as the move is horizontal, so the carousel / slide
// never takes the gesture over (it did with pointer events: the browser fired pointercancel and the note sprang back).
// Mouse (desktop, tests): pointer events.
(function setupPastNoteSwipe() {
  const THRESHOLD_PX = 60;
  let drag = null;

  const begin = (el, x, y, id) => { drag = { el, id, x, y, dx: 0, active: false }; };
  const move = (x, y, ev) => {
    if (!drag) return;
    const dx = x - drag.x;
    const dy = y - drag.y;
    if (!drag.active) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        drag.active = true;
        drag.el.style.transition = 'none';
      } else if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        drag = null;          // vertical: the slide scrolls, not our gesture
        return;
      } else return;
    }
    if (ev && ev.cancelable) ev.preventDefault();
    drag.dx = dx;
    drag.el.style.transform = `translateX(${dx}px)`;
    drag.el.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / 260));
  };
  const end = cancelled => {
    if (!drag) return;
    const { el, dx, active } = drag;
    drag = null;
    if (!active) return;
    el.style.transition = 'transform 0.18s ease-out, opacity 0.18s ease-out';
    if (!cancelled && Math.abs(dx) > THRESHOLD_PX) {
      el.style.transform = `translateX(${dx > 0 ? window.innerWidth : -window.innerWidth}px)`;
      el.style.opacity = '0';
      const exId = el.dataset.pastNote;
      const date = el.dataset.noteDate;
      setTimeout(() => dismissPastNote(exId, date), 190);
    } else {
      el.style.transform = '';
      el.style.opacity = '';
    }
  };
  const findTouch = (list, id) => Array.from(list).find(t => t.identifier === id);
  const noteOf = t => t && t.closest && t.closest('[data-past-note]');

  document.addEventListener('touchstart', e => {
    const el = noteOf(e.target);
    if (!el || e.touches.length !== 1) return;
    begin(el, e.touches[0].clientX, e.touches[0].clientY, e.touches[0].identifier);
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!drag || drag.id === 'mouse') return;
    const t = findTouch(e.touches, drag.id);
    if (t) move(t.clientX, t.clientY, e);
  }, { passive: false });
  document.addEventListener('touchend', e => { if (drag && drag.id !== 'mouse' && findTouch(e.changedTouches, drag.id)) end(false); });
  document.addEventListener('touchcancel', e => { if (drag && drag.id !== 'mouse' && findTouch(e.changedTouches, drag.id)) end(true); });

  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const el = noteOf(e.target);
    if (el) begin(el, e.clientX, e.clientY, 'mouse');
  });
  document.addEventListener('pointermove', e => { if (drag && drag.id === 'mouse' && e.pointerType === 'mouse') move(e.clientX, e.clientY, null); });
  document.addEventListener('pointerup', e => { if (drag && drag.id === 'mouse' && e.pointerType === 'mouse') end(false); });
})();

// Focus on Set 2+ weight copies previous set's weight if current is empty
function handleWeightFocus(exId, setIdx) {
  const ex = appState.exercises[exId];
  if (!ex || setIdx === 0) return;
  const currentSet = ex.draftSets[setIdx];
  const prevSet = ex.draftSets[setIdx - 1];
  if (currentSet && (currentSet.w === '' || currentSet.w === null) && prevSet && prevSet.w !== '') {
    currentSet.w = prevSet.w;
    saveState();
    updateRecordButtonUI();
    const inputEl = document.getElementById(`input-w-${exId}-${setIdx}`);
    if (inputEl) inputEl.value = prevSet.w;
  }
}

// Max weight of the last workout before today (for the first row)
function lastSessionMaxWeight(ex) {
  const today = getActiveDateISO();
  const prev = getSortedHistory(ex).filter(h => h.date !== today);
  if (prev.length === 0) return '';
  const max = Math.max(...(prev[prev.length - 1].sets || []).map(s => parseFloat(s.w) || 0));
  return max > 0 ? max : '';
}

// Reps started in a row whose weight is empty: the weight comes from the previous row;
// in the first row (nothing above) it is the max weight of the last workout
function autofillWeightFromPrev(ex, setIdx) {
  if (setIdx === 'plan') return;
  const cur = ex.draftSets[setIdx];
  if (!cur || cur.r === '' || (cur.w !== '' && cur.w !== null)) return;
  const src = setIdx < 1 ? lastSessionMaxWeight(ex) : ex.draftSets[setIdx - 1].w;
  if (src === '' || src === null || src === undefined) return;
  cur.w = src;
  const inputEl = document.getElementById(`input-w-${ex.id}-${setIdx}`);
  if (inputEl) inputEl.value = src;
}

const POPOVER_DELAY_MS = 150;   // the popover under the +/- buttons appears this long after the tap
let popoverTimer = 0;

// The popover under the +/- buttons of the reps field (the panel for a focused field is in keyboard.js)
function showPopoverDOM(exId, setIdx) {
  const nextKey = `${exId}:${setIdx}`;
  clearTimeout(popoverTimer);
  if (activePopoverKey && activePopoverKey !== nextKey) {
    const [prevEx, prevIdx] = activePopoverKey.split(':');
    const prevPop = document.getElementById(`popover-${prevEx}-${prevIdx}`);
    if (prevPop) prevPop.classList.add('hidden');
  }
  activePopoverKey = nextKey;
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
}

function selectRepModifier(exId, setIdx, modId) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  const targetSet = setIdx === 'plan' ? ex.planSet : ex.draftSets[setIdx];
  if (!targetSet) return;
  targetSet.mod = modId;
  saveState();
  updateRecordButtonUI();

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
        btn.className = `mod-choice-btn py-1.5 px-0.5 rounded-xl text-xs font-bold border text-center transition ${meta.activeBg} whitespace-nowrap`;
      } else {
        btn.className = `mod-choice-btn py-1.5 px-0.5 rounded-xl text-xs font-bold border text-center transition ${meta.idleBg} whitespace-nowrap`;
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
    // Empty weight: the first tap puts the previous row's weight (the first row: max of the last workout) as is, without +/- the step
    const prevW = setIdx === 'plan' ? NaN : parseFloat(setIdx > 0 ? ex.draftSets[setIdx - 1].w : lastSessionMaxWeight(ex));
    next = !isNaN(prevW) ? prevW : Math.max(0, delta);
  }
  targetSet[field] = next;
  if (field === 'r') autofillWeightFromPrev(ex, setIdx);
  saveState();
  updateRecordButtonUI();

  const inputEl = document.getElementById(`input-${field}-${exId}-${setIdx}`);
  if (inputEl) inputEl.value = next;

  if (field === 'r' && setIdx !== 'plan') {
    showPopoverDOM(exId, setIdx);
  }
}

// Close the popover when tapping outside its reps zone
document.addEventListener('pointerdown', (e) => {
  if (!activePopoverKey) return;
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
    autofillWeightFromPrev(ex, setIdx);
  } else if (rawVal === '') {
    targetSet[field] = '';
  } else {
    const num = field === 'w' ? parseDecimal(rawVal) : parseInt(rawVal, 10);
    targetSet[field] = isNaN(num) ? '' : Math.max(0, num);
  }
  saveState();
  updateRecordButtonUI();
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
    mod: s.mod || DEFAULT_MODIFIER_ID
  };
  if (reps.text) out.rText = reps.text;
  return out;
}

function commitWorkoutSession(exId, targetDate) {
  const ex = appState.exercises[exId];
  const setsCopy = ex.draftSets.map(s => toRecordedSet(s));

  const note = (ex.draftNote || '').trim();
  const existingIdx = ex.history.findIndex(h => h.date === targetDate);
  const record = existingIdx !== -1 ? ex.history[existingIdx] : { date: targetDate, sets: setsCopy };
  record.sets = setsCopy;
  if (note) record.note = note; else delete record.note;
  if (existingIdx === -1) ex.history.push(record);
  ex.draftNote = note;
  ex.history.sort((a, b) => a.date.localeCompare(b.date));

  // Keep today's fields intact until the next day; save planned set if enabled
  ex.draftDate = targetDate;
  if (ex.planEnabled && ex.planSet && (ex.planSet.w !== '' || ex.planSet.r !== '')) {
    ex.nextPlan = { ...toRecordedSet(ex.planSet), mod: DEFAULT_MODIFIER_ID };
  } else if (!ex.planEnabled) {
    ex.nextPlan = null;
  }

  activePopoverKey = null;
  saveState();
  refreshExerciseSlide(exId);
  showToast(`Записано за ${formatShortDate(targetDate)}`);
}

attachHorizontalSwipe(document.getElementById('split-swipe-zone'), dir => stepSplit(dir));

// GYM LOG: вкладка «Программы»: дни, база упражнений, окна редактирования.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

let programsSubTab = 'splits';

// Editing mode of one training day card: the name becomes a field, the exercise rows get edit / remove buttons
let editingSplitId = '';
let editingSplitName = '';

function switchProgramsSubTab(sub) {
  programsSubTab = sub;
  const btnSplits = document.getElementById('subtab-splits');
  const btnLib = document.getElementById('subtab-library');
  const primaryBtn = document.getElementById('programs-primary-action');

  if (sub === 'splits') {
    btnSplits.classList.add('bg-elevated', 'text-white');
    btnSplits.classList.remove('text-gray-400');
    btnLib.classList.remove('bg-elevated', 'text-white');
    btnLib.classList.add('text-gray-400');
    primaryBtn.textContent = '+ День';
  } else {
    btnLib.classList.add('bg-elevated', 'text-white');
    btnLib.classList.remove('text-gray-400');
    btnSplits.classList.remove('bg-elevated', 'text-white');
    btnSplits.classList.add('text-gray-400');
    primaryBtn.textContent = '+ Упражнение';
  }
  renderProgramsScreen();
}

function handleProgramsPrimaryAction() {
  if (programsSubTab === 'splits') {
    openSplitModal();
  } else {
    openExerciseModal('', '');
  }
}

const PENCIL_ICON_SVG = '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>';
const CHECK_ICON_SVG = '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" /></svg>';

function startSplitEdit(splitId) {
  const split = appState.splits.find(s => s.id === splitId);
  if (!split) return;
  editingSplitId = splitId;
  editingSplitName = split.name;
  renderProgramsScreen();
}

function saveSplitEdit() {
  const split = appState.splits.find(s => s.id === editingSplitId);
  if (!split) {
    editingSplitId = '';
    return renderProgramsScreen();
  }
  const name = editingSplitName.trim();
  if (!name) return showToast('Введите название дня');
  split.name = name;
  editingSplitId = '';
  editingSplitName = '';
  saveState();
  renderProgramsScreen();
  showToast('Сохранено');
}

function renderProgramsScreen() {
  const container = document.getElementById('programs-content');

  if (programsSubTab === 'splits') {
    if (appState.splits.length === 0) {
      container.innerHTML = `<div class="text-center text-sm text-gray-500 py-8">Нет тренировочных дней. Нажмите «+ День».</div>`;
      return;
    }

    container.innerHTML = appState.splits.map(split => {
      const exIds = split.exerciseIds || [];
      const editing = split.id === editingSplitId;
      const exRows = exIds.map((exId, idx) => {
        const ex = appState.exercises[exId];
        if (!ex) return '';
        const buttons = editing
          ? `
                  <button onclick="openExerciseModal('${ex.id}', '')" aria-label="Изменить упражнение"
                    class="w-8 h-8 rounded-xl bg-elevated text-iosBlue flex items-center justify-center active:scale-95 transition">${PENCIL_ICON_SVG}</button>
                  <button onclick="confirmRemoveExerciseFromSplit('${split.id}', ${idx})" aria-label="Убрать из дня"
                    class="w-8 h-8 rounded-xl bg-red-500/15 text-red-400 flex items-center justify-center text-xs font-bold active:scale-95 transition">✕</button>`
          : `
                  <button onclick="moveExerciseInSplit('${split.id}', ${idx}, -1)" ${idx === 0 ? 'disabled' : ''} aria-label="Выше"
                    class="w-8 h-8 rounded-xl bg-elevated text-gray-300 disabled:opacity-30 flex items-center justify-center text-xs">↑</button>
                  <button onclick="moveExerciseInSplit('${split.id}', ${idx}, 1)" ${idx === exIds.length - 1 ? 'disabled' : ''} aria-label="Ниже"
                    class="w-8 h-8 rounded-xl bg-elevated text-gray-300 disabled:opacity-30 flex items-center justify-center text-xs">↓</button>`;
        return `
              <div class="flex items-center justify-between gap-2 bg-elevated/40 border border-white/5 rounded-2xl px-3.5 py-3">
                <div class="min-w-0 flex-1">
                  <div class="text-sm font-bold text-white truncate">${escapeHTML(ex.name)}</div>
                  <div class="text-xs text-gray-400 mt-0.5">${ex.setsCount} подх. • <span class="text-lime font-semibold">${escapeHTML(ex.repRange)}</span></div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">${buttons}
                </div>
              </div>
            `;
      }).join('');

      const splitIdx = appState.splits.indexOf(split);
      const header = editing
        ? `
              <div class="flex items-center gap-2">
                <input id="split-edit-name" type="text" value="${escapeHTML(editingSplitName)}" autocomplete="off"
                  oninput="editingSplitName = this.value"
                  onkeydown="if (event.key === 'Enter') saveSplitEdit()"
                  class="flex-1 min-w-0 h-9 bg-elevated text-white text-base font-extrabold rounded-xl px-3 border border-white/10 focus:outline-none focus:border-lime" />
                <button onclick="moveSplit('${split.id}', -1)" ${splitIdx === 0 ? 'disabled' : ''} aria-label="День выше"
                  class="w-9 h-9 shrink-0 rounded-xl bg-elevated text-gray-300 disabled:opacity-30 flex items-center justify-center text-sm active:scale-95 transition">↑</button>
                <button onclick="moveSplit('${split.id}', 1)" ${splitIdx === appState.splits.length - 1 ? 'disabled' : ''} aria-label="День ниже"
                  class="w-9 h-9 shrink-0 rounded-xl bg-elevated text-gray-300 disabled:opacity-30 flex items-center justify-center text-sm active:scale-95 transition">↓</button>
                <button onclick="saveSplitEdit()" aria-label="Сохранить"
                  class="w-9 h-9 shrink-0 rounded-xl bg-lime text-black flex items-center justify-center active:scale-95 transition">${CHECK_ICON_SVG}</button>
              </div>`
        : `
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-base font-extrabold text-white truncate">${escapeHTML(split.name)}</h3>
                <button onclick="startSplitEdit('${split.id}')" aria-label="Изменить день"
                  class="w-9 h-9 shrink-0 rounded-xl bg-elevated text-iosBlue flex items-center justify-center active:scale-95 transition">${PENCIL_ICON_SVG}</button>
              </div>`;

      return `
            <div data-split-card="${split.id}" class="bg-card border border-white/10 rounded-3xl p-4 space-y-2.5">${header}

              <div class="space-y-2">
                ${exRows || '<div class="text-xs text-gray-500 py-2 text-center">Список упражнений пуст</div>'}
              </div>

              <button onclick="openPickExerciseModal('${split.id}')"
                class="w-full py-2.5 rounded-xl bg-elevated/90 border border-dashed border-white/20 text-xs font-bold text-lime active:scale-[0.99] transition">
                + Добавить из базы упражнений
              </button>
              ${editing ? `
              <button onclick="confirmDeleteSplit('${split.id}')"
                class="w-full py-2.5 rounded-xl bg-red-500/15 text-xs font-bold text-red-400 active:scale-[0.99] transition">
                Удалить день
              </button>` : ''}
            </div>
          `;
    }).join('');
  } else {
    const allExercises = sortExercisesByName(Object.values(appState.exercises));
    if (allExercises.length === 0) {
      container.innerHTML = `<div class="text-center text-sm text-gray-500 py-8">База упражнений пуста</div>`;
      return;
    }

    container.innerHTML = allExercises.map(ex => {
      const sessionsCount = (ex.history || []).length;
      return `
            <div class="bg-card border border-white/10 rounded-3xl p-4 flex items-center justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-extrabold text-white truncate">${escapeHTML(ex.name)}</div>
                <div class="text-xs text-gray-400 mt-0.5">${ex.setsCount} подх. • <span class="text-lime font-semibold">${escapeHTML(ex.repRange)} повт.</span> • Записей: ${sessionsCount}</div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button onclick="openExerciseModal('${ex.id}', '')" aria-label="Изменить упражнение"
                  class="w-9 h-9 rounded-xl bg-elevated text-iosBlue flex items-center justify-center active:scale-95 transition">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                </button>
                <button onclick="deleteExerciseFromLibrary('${ex.id}')" aria-label="Удалить упражнение"
                  class="w-9 h-9 rounded-xl bg-red-500/15 text-red-400 flex items-center justify-center text-xs font-bold active:scale-95 transition">✕</button>
              </div>
            </div>
          `;
    }).join('');
  }
}

// Split CRUD
function openSplitModal() {
  const nameInput = document.getElementById('split-modal-name');
  document.getElementById('split-modal-title').textContent = 'Новый тренировочный день';
  nameInput.value = '';
  document.getElementById('split-modal').classList.remove('hidden');
}

function closeSplitModal() {
  document.getElementById('split-modal').classList.add('hidden');
}

function saveSplitModal() {
  const name = document.getElementById('split-modal-name').value.trim();
  if (!name) return showToast('Введите название дня');

  const newId = generateId('split');
  appState.splits.push({ id: newId, name, exerciseIds: [] });
  appState.activeSplitId = newId;

  saveState();
  closeSplitModal();
  renderProgramsScreen();
  showToast('Сохранено');
}

function confirmDeleteSplit(splitId) {
  openConfirmDialog('Удалить день?', 'Упражнения останутся в общей базе со всей историей.', () => {
    appState.splits = appState.splits.filter(s => s.id !== splitId);
    if (editingSplitId === splitId) editingSplitId = '';
    if (appState.activeSplitId === splitId) {
      appState.activeSplitId = appState.splits[0] ? appState.splits[0].id : '';
    }
    saveState();
    renderProgramsScreen();
    showToast('День удалён');
  });
}

// Training days swap places (only while the day is in the editing mode)
function moveSplit(splitId, dir) {
  const idx = appState.splits.findIndex(s => s.id === splitId);
  const to = idx + dir;
  if (idx < 0 || to < 0 || to >= appState.splits.length) return;
  [appState.splits[idx], appState.splits[to]] = [appState.splits[to], appState.splits[idx]];
  saveState();
  renderProgramsScreen();
  const card = document.querySelector(`[data-split-card="${splitId}"]`);
  if (card) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function moveExerciseInSplit(splitId, idx, dir) {
  const split = appState.splits.find(s => s.id === splitId);
  if (!split) return;
  const targetIdx = idx + dir;
  if (targetIdx < 0 || targetIdx >= split.exerciseIds.length) return;
  const temp = split.exerciseIds[idx];
  split.exerciseIds[idx] = split.exerciseIds[targetIdx];
  split.exerciseIds[targetIdx] = temp;
  saveState();
  renderProgramsScreen();
}

function confirmRemoveExerciseFromSplit(splitId, idx) {
  const split = appState.splits.find(s => s.id === splitId);
  if (!split) return;
  const ex = appState.exercises[split.exerciseIds[idx]];
  const exName = ex ? ex.name : 'упражнение';
  openConfirmDialog('Убрать из дня?', `Убрать «${exName}» из этого тренировочного дня? История сохранится в базе.`, () => {
    split.exerciseIds.splice(idx, 1);
    saveState();
    renderProgramsScreen();
    showToast('Убрано из дня');
  });
}

// Pick Exercise Modal (stays open so several exercises can be added in a row)
function renderPickExerciseList(splitId) {
  const split = appState.splits.find(s => s.id === splitId);
  const alreadyInSplit = new Set(split ? split.exerciseIds : []);
  const allExercises = sortExercisesByName(Object.values(appState.exercises));
  const listEl = document.getElementById('pick-exercise-list');

  if (allExercises.length === 0) {
    listEl.innerHTML = `<div class="text-center text-sm text-gray-500 py-6">В базе пока нет упражнений</div>`;
    return;
  }
  listEl.innerHTML = allExercises.map(ex => {
    const added = alreadyInSplit.has(ex.id);
    return `
          <button type="button" ${added ? 'disabled' : `onclick="attachExerciseToSplit('${splitId}', '${ex.id}')"`}
            class="w-full text-left bg-elevated/80 hover:bg-elevated border border-white/10 rounded-2xl p-3 flex items-center justify-between gap-2 transition ${added ? 'opacity-50' : 'active:scale-[0.99]'}">
            <div class="min-w-0">
              <div class="text-sm font-bold text-white truncate">${escapeHTML(ex.name)}</div>
              <div class="text-xs text-gray-400">${ex.setsCount} подх. × ${escapeHTML(ex.repRange)}</div>
            </div>
            <span class="text-xs font-bold px-2.5 py-1 rounded-xl shrink-0 ${added ? 'bg-white/10 text-gray-400' : 'bg-lime/20 text-lime'}">
              ${added ? 'Добавлено' : '+ Добавить'}
            </span>
          </button>
        `;
  }).join('');
}

function openPickExerciseModal(splitId) {
  document.getElementById('pick-modal-split-id').value = splitId;
  renderPickExerciseList(splitId);
  document.getElementById('pick-exercise-modal').classList.remove('hidden');
}

function closePickExerciseModal() {
  document.getElementById('pick-exercise-modal').classList.add('hidden');
}

function attachExerciseToSplit(splitId, exId) {
  const split = appState.splits.find(s => s.id === splitId);
  if (!split) return;
  if (split.exerciseIds.includes(exId)) {
    showToast('Это упражнение уже в дне');
    return;
  }
  split.exerciseIds.push(exId);
  saveState();
  const listEl = document.getElementById('pick-exercise-list');
  const prevTop = listEl ? listEl.scrollTop : 0;
  renderPickExerciseList(splitId);
  if (listEl) listEl.scrollTop = prevTop;
  renderProgramsScreen();
  showToast('Упражнение добавлено в день');
}

function createNewAndAttachToSplit() {
  const splitId = document.getElementById('pick-modal-split-id').value;
  closePickExerciseModal();
  openExerciseModal('', splitId);
}

// Shared Exercise Library CRUD
function stepModalSets(delta) {
  const setsInput = document.getElementById('ex-modal-sets');
  const current = parseInt(setsInput.value, 10) || 3;
  setsInput.value = Math.min(10, Math.max(1, current + delta));
}

function highlightStepChip() {
  const cur = parseDecimal(document.getElementById('ex-modal-stepw').value);
  document.querySelectorAll('.stepw-chip').forEach(btn => {
    const active = parseFloat(btn.dataset.step) === cur;
    btn.className = `stepw-chip h-10 rounded-xl border text-xs font-bold ${active
      ? 'bg-lime/20 border-lime text-lime'
      : 'bg-elevated border-white/10 text-gray-300'}`;
  });
}

function setModalStepW(v) {
  document.getElementById('ex-modal-stepw').value = v;
  highlightStepChip();
}

function openExerciseModal(exId = '', attachToSplitId = '') {
  document.getElementById('ex-modal-ex-id').value = exId;
  document.getElementById('ex-modal-attach-split-id').value = attachToSplitId;

  const nameInput = document.getElementById('ex-modal-name');
  const setsInput = document.getElementById('ex-modal-sets');
  const repsMinInput = document.getElementById('ex-modal-reps-min');
  const repsMaxInput = document.getElementById('ex-modal-reps-max');
  const linkInput = document.getElementById('ex-modal-link');
  const muscleSel = document.getElementById('ex-modal-muscle');
  if (muscleSel.options.length <= 1) {
    muscleSel.innerHTML = `<option value="">${NO_MUSCLE_LABEL}</option>` + MUSCLE_GROUPS.map(g => `<option value="${g.id}">${g.label}</option>`).join('');
  }

  if (exId && appState.exercises[exId]) {
    const ex = appState.exercises[exId];
    document.getElementById('ex-modal-title').textContent = 'Настроить упражнение';
    nameInput.value = ex.name;
    setsInput.value = ex.setsCount;
    const range = parseRepRange(ex.repRange);
    repsMinInput.value = range.min || '';
    repsMaxInput.value = range.max || '';
    linkInput.value = ex.link || '';
    muscleSel.value = normalizeMuscle(ex.muscle);
    document.getElementById('ex-modal-stepw').value = getStepW(ex);
  } else {
    document.getElementById('ex-modal-title').textContent = 'Новое упражнение в базу';
    nameInput.value = '';
    setsInput.value = 3;
    repsMinInput.value = 8;
    repsMaxInput.value = 12;
    linkInput.value = '';
    muscleSel.value = '';
    document.getElementById('ex-modal-stepw').value = DEFAULT_STEP_W;
  }
  highlightStepChip();

  document.getElementById('exercise-modal').classList.remove('hidden');
}

function closeExerciseModal() {
  document.getElementById('exercise-modal').classList.add('hidden');
}

function saveExerciseModal() {
  const exId = document.getElementById('ex-modal-ex-id').value;
  const attachSplitId = document.getElementById('ex-modal-attach-split-id').value;
  const name = document.getElementById('ex-modal-name').value.trim();
  const setsCount = Math.min(10, Math.max(1, parseInt(document.getElementById('ex-modal-sets').value, 10) || 3));
  const repRange = buildRepRange(document.getElementById('ex-modal-reps-min').value, document.getElementById('ex-modal-reps-max').value);
  const link = document.getElementById('ex-modal-link').value.trim();
  const stepW = normalizeStepW(document.getElementById('ex-modal-stepw').value);
  const muscle = MUSCLE_GROUPS.some(g => g.id === document.getElementById('ex-modal-muscle').value) ? document.getElementById('ex-modal-muscle').value : '';

  if (!name) return showToast('Введите название упражнения');

  if (exId && appState.exercises[exId]) {
    const ex = appState.exercises[exId];
    ex.name = name;
    if (ex.setsCount !== setsCount) ex.draftSetsCustom = false; // template changed: follow it again
    ex.setsCount = setsCount;
    ex.repRange = repRange;
    ex.link = link;
    ex.stepW = stepW;
    ex.muscle = muscle;
    syncDraftSets(ex);
  } else {
    const newId = generateId('ex');
    const newEx = {
      id: newId,
      name,
      setsCount,
      repRange,
      link,
      stepW,
      muscle,
      notes: '',
      history: [],
      draftSets: []
    };
    syncDraftSets(newEx);
    appState.exercises[newId] = newEx;

    if (attachSplitId) {
      const split = appState.splits.find(s => s.id === attachSplitId);
      if (split) split.exerciseIds.push(newId);
    }
  }

  saveState();
  closeExerciseModal();
  renderProgramsScreen();
  if (exId) refreshExerciseSlide(exId); // changed from the workout card: show the new name/goal there too
  showToast('Упражнение сохранено');
}

function deleteExerciseFromLibrary(exId) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  openConfirmDialog('Удалить из базы?', `Удалить «${ex.name}» и всю его историю тренировок навсегда?`, () => {
    delete appState.exercises[exId];
    appState.splits.forEach(s => {
      s.exerciseIds = (s.exerciseIds || []).filter(id => id !== exId);
    });
    saveState();
    renderProgramsScreen();
    showToast('Удалено из базы');
  });
}

// Swipe left / right anywhere on the tab switches between "Training days" and "Exercise base"
attachHorizontalSwipe(document.getElementById('tab-programs'), dir => {
  if (editingSplitId) return; // not while a day is being edited
  if (dir > 0 && programsSubTab === 'splits') switchProgramsSubTab('library');
  else if (dir < 0 && programsSubTab === 'library') switchProgramsSubTab('splits');
});

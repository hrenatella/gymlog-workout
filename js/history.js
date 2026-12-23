// GYM LOG: окно «Вся таблица»: история упражнения и удаление записи.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

// The pencil icons of the rows are shown only while the "Изменить" button under the table is switched on
let historyEditMode = false;

function toggleHistoryEditMode() {
  historyEditMode = !historyEditMode;
  reopenHistoryModalKeepScroll(historyModalExId);
}

function updateHistoryEditToggle() {
  const btn = document.getElementById('history-edit-toggle-btn');
  if (!btn) return;
  btn.textContent = historyEditMode ? 'Готово' : 'Изменить';
  btn.classList.toggle('bg-iosBlue', historyEditMode);
  btn.classList.toggle('border-iosBlue', historyEditMode);
  btn.classList.toggle('bg-elevated', !historyEditMode);
  btn.classList.toggle('border-white/10', !historyEditMode);
}

let historyModalExId = '';

function openHistoryModal(exId) {
  const ex = appState.exercises[exId];
  if (!ex) return;

  historyModalExId = exId;
  document.getElementById('history-modal-title').textContent = ex.name;
  updateHistoryEditToggle();
  const sorted = getSortedHistory(ex);

  // Compute max columns across ALL recorded sessions so historical sets are never hidden
  let maxRecordedCols = ex.setsCount || 1;
  sorted.forEach(session => {
    if (Array.isArray(session.sets) && session.sets.length > maxRecordedCols) {
      maxRecordedCols = session.sets.length;
    }
  });

  const colsArray = Array.from({ length: maxRecordedCols }, (_, i) => i + 1);
  const wrap = document.getElementById('history-modal-table-wrap');

  if (sorted.length === 0) {
    wrap.innerHTML = `<div class="p-6 text-center text-sm text-gray-500">История пуста</div>`;
  } else {
    const rowsHTML = sorted.map(session => {
      const cells = colsArray.map((_, idx) => {
        const s = session.sets[idx];
        if (!s || (s.w === '' && s.r === '')) {
          return `<td style="height: var(--ui-table-row-h)" class="px-2 text-center text-xs text-gray-500 font-mono">—</td>`;
        }
        const modMeta = getModifierMeta(s.mod);
        return `
              <td style="height: var(--ui-table-row-h)" class="px-2 text-center whitespace-nowrap">
                <span class="text-sm font-extrabold text-white font-mono">${s.w}</span><span class="text-xs text-gray-500 mx-0.5">×</span><span class="text-sm font-extrabold ${modMeta.colorClass} font-mono">${formatReps(s)}</span>
              </td>
            `;
      }).join('');

      return `
            <tr class="border-t border-white/10">
              <td style="height: var(--ui-table-row-h)" class="px-2 w-1 whitespace-nowrap text-xs font-bold text-gray-300 font-mono sticky left-0 bg-oled">
                ${formatShortDate(session.date)}${session.note ? noteIconHTML(ex.id, session.date) : ''}
              </td>
              ${cells}
              ${historyEditMode ? `              <td style="height: var(--ui-table-row-h)" class="px-1.5 w-1 text-center">
                <button type="button" aria-label="Изменить запись"
                  onclick="openHistoryEditModal('${ex.id}', '${session.date}')"
                  class="w-7 h-7 rounded-lg bg-iosBlue/15 text-iosBlue flex items-center justify-center active:scale-95 transition">
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                </button>
              </td>` : ''}
            </tr>
          `;
    }).join('');

    wrap.innerHTML = `
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-elevated border-b border-white/15 text-[10px] uppercase tracking-wider text-gray-300">
                <th class="py-2 px-2 w-1 whitespace-nowrap font-bold sticky left-0 bg-elevated">Дата</th>
                ${colsArray.map(n => `<th class="py-2 px-2 text-center font-bold">Подх. ${n}</th>`).join('')}
                ${historyEditMode ? '<th class="py-2 px-1.5 w-1"></th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${rowsHTML}
            </tbody>
          </table>
        `;
  }

  document.getElementById('history-modal').classList.remove('hidden');
  const scrollEl = document.getElementById('history-modal-scroll');
  if (scrollEl) {
    requestAnimationFrame(() => {
      scrollEl.scrollTop = scrollEl.scrollHeight;
    });
  }
}

// Rebuilds the full-history table after a change and keeps its scroll position
function reopenHistoryModalKeepScroll(exId) {
  const scrollEl = document.getElementById('history-modal-scroll');
  const prevTop = scrollEl ? scrollEl.scrollTop : 0;
  openHistoryModal(exId);
  if (scrollEl) {
    requestAnimationFrame(() => requestAnimationFrame(() => { scrollEl.scrollTop = prevTop; }));
  }
}

// The records of an exercise changed: every screen that shows them follows
function afterHistoryChanged(exId) {
  const historyOpen = !document.getElementById('history-modal').classList.contains('hidden');
  if (historyOpen && historyModalExId === exId) reopenHistoryModalKeepScroll(exId);
  refreshExerciseSlide(exId);
  refreshStatsViews();
}

function confirmDeleteHistoryEntry(exId, date) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  openConfirmDialog('Удалить запись?', `Запись за ${formatShortDate(date)} в «${ex.name}» будет удалена из истории.`, () => {
    ex.history = (ex.history || []).filter(h => h.date !== date);
    saveState();
    flushSave();
    closeHistoryEditModal();
    afterHistoryChanged(exId);
    showToast(`Запись за ${formatShortDate(date)} удалена`);
  });
}

// ---- Editing one record: a working copy of its sets, applied only by "Сохранить" ----
let historyEdit = null; // { exId, date, note, sets: [{ w, r, mod }] } (w and r are the texts of the fields)

function openHistoryEditModal(exId, date) {
  const ex = appState.exercises[exId];
  const session = ex && (ex.history || []).find(h => h.date === date);
  if (!session) return;
  historyEdit = {
    exId,
    date,
    note: session.note || '',
    sets: (session.sets || []).map(s => ({
      w: s.w === undefined || s.w === null ? '' : String(s.w),
      r: String(repsDraftValue(s.rText || s.r)),
      mod: s.mod || DEFAULT_MODIFIER_ID
    }))
  };
  if (historyEdit.sets.length === 0) historyEdit.sets.push({ w: '', r: '', mod: DEFAULT_MODIFIER_ID });
  document.getElementById('history-edit-date').textContent = `Изменить запись · ${formatShortDate(date)}`;
  document.getElementById('history-edit-title').textContent = ex.name;
  renderHistoryEditRows();
  const noteEl = document.getElementById('history-edit-note');
  noteEl.value = historyEdit.note;
  document.getElementById('history-edit-modal').classList.remove('hidden');
}

function closeHistoryEditModal() {
  document.getElementById('history-edit-modal').classList.add('hidden');
  historyEdit = null;
}

function renderHistoryEditRows() {
  if (!historyEdit) return;
  const inputCls = 'min-w-0 flex-1 h-11 rounded-xl bg-white/[0.04] border border-white/10 text-center text-base font-extrabold font-mono focus:outline-none focus:border-lime/60';
  document.getElementById('history-edit-rows').innerHTML = historyEdit.sets.map((s, i) => {
    const meta = getModifierMeta(s.mod);
    return `
      <div class="flex items-center gap-2">
        <span class="w-4 text-center text-xs font-extrabold text-gray-400 font-mono shrink-0">${i + 1}</span>
        <input type="text" inputmode="decimal" autocomplete="off" placeholder="кг" value="${escapeHTML(s.w)}"
          oninput="historyEditInput(${i}, 'w', this)" class="${inputCls} text-white" />
        <input type="text" inputmode="decimal" autocomplete="off" placeholder="повт" value="${escapeHTML(s.r)}"
          oninput="historyEditInput(${i}, 'r', this)" class="${inputCls} ${meta.colorClass}" />
        <button type="button" onclick="historyEditCycleMod(${i})" aria-label="Усилие"
          class="shrink-0 w-[84px] h-11 rounded-xl text-xs font-bold border text-center whitespace-nowrap active:scale-95 transition ${meta.idleBg}">${meta.label}</button>
        <button type="button" onclick="historyEditRemoveSet(${i})" aria-label="Убрать подход"
          class="shrink-0 w-8 h-11 flex items-center justify-center text-gray-400 active:text-white">✕</button>
      </div>`;
  }).join('');
  document.getElementById('history-edit-add-btn').disabled = historyEdit.sets.length >= MAX_SETS;
}

function historyEditNoteInput(el) {
  if (historyEdit) historyEdit.note = el.value;
}

function historyEditInput(i, field, el) {
  if (!historyEdit || !historyEdit.sets[i]) return;
  if (field === 'w') {
    historyEdit.sets[i].w = sanitizeDecimalInput(el);
  } else {
    sanitizeRepsInput(el);
    historyEdit.sets[i].r = el.value;
  }
}

// Taps through the four effort levels in the order of the panel
function historyEditCycleMod(i) {
  if (!historyEdit || !historyEdit.sets[i]) return;
  const cur = REP_MODIFIERS.findIndex(m => m.id === historyEdit.sets[i].mod);
  historyEdit.sets[i].mod = REP_MODIFIERS[(cur + 1) % REP_MODIFIERS.length].id;
  renderHistoryEditRows();
}

function historyEditAddSet() {
  if (!historyEdit || historyEdit.sets.length >= MAX_SETS) return;
  const last = historyEdit.sets[historyEdit.sets.length - 1];
  historyEdit.sets.push({ w: last ? last.w : '', r: '', mod: DEFAULT_MODIFIER_ID });
  renderHistoryEditRows();
}

function historyEditRemoveSet(i) {
  if (!historyEdit) return;
  historyEdit.sets.splice(i, 1);
  if (historyEdit.sets.length === 0) historyEdit.sets.push({ w: '', r: '', mod: DEFAULT_MODIFIER_ID });
  renderHistoryEditRows();
}

function saveHistoryEdit() {
  if (!historyEdit) return;
  const { exId, date } = historyEdit;
  const ex = appState.exercises[exId];
  const session = ex && (ex.history || []).find(h => h.date === date);
  if (!session) { closeHistoryEditModal(); return; }

  const sets = historyEdit.sets
    .map(s => {
      const w = parseDecimal(s.w);
      return { w: isNaN(w) ? '' : w, r: s.r, mod: s.mod };
    })
    .filter(s => s.w !== '' || parseRepsInput(s.r).min !== '')
    .map(toRecordedSet);
  if (sets.length === 0) {
    showToast('Введите вес или повторения');
    return;
  }

  session.sets = sets;
  const note = (historyEdit.note || '').trim();
  if (note) session.note = note; else delete session.note;
  if (date === getActiveDateISO()) {
    ex.draftNote = note;
    // today's record: the fields of the workout card follow it (otherwise "Обновить запись" would put the old numbers back)
    ex.draftSets = sets.map(s => ({
      w: s.w,
      r: repsDraftValue(s.rText || s.r),
      mod: s.mod
    }));
    ex.draftSetsCustom = ex.draftSets.length !== ex.setsCount;
  }
  saveState();
  flushSave();
  closeHistoryEditModal();
  afterHistoryChanged(exId);
  showToast(`Запись за ${formatShortDate(date)} изменена`);
}

function confirmDeleteHistoryEntryFromEdit() {
  if (historyEdit) confirmDeleteHistoryEntry(historyEdit.exId, historyEdit.date);
}

function closeHistoryModal() {
  historyEditMode = false; // the next opening starts with the icons hidden
  document.getElementById('history-modal').classList.add('hidden');
}

// ---- The note of one day (from the icon in the tables) ----
function openNoteView(exId, date) {
  const ex = appState.exercises[exId];
  const session = ex && (ex.history || []).find(h => h.date === date);
  if (!session || !session.note) return;
  document.getElementById('note-view-meta').textContent = `Заметка · ${formatShortDate(date)}`;
  document.getElementById('note-view-title').textContent = ex.name;
  document.getElementById('note-view-text').textContent = session.note;
  document.getElementById('note-view-modal').classList.remove('hidden');
}

function closeNoteView() {
  document.getElementById('note-view-modal').classList.add('hidden');
}

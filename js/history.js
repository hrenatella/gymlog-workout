// GYM LOG: окно «Вся таблица»: история упражнения и удаление записи.
// Обычный (не модульный) скрипт: общая глобальная область видимости, порядок загрузки задан в index.html.

function openHistoryModal(exId) {
  const ex = appState.exercises[exId];
  if (!ex) return;

  document.getElementById('history-modal-title').textContent = ex.name;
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
                ${formatShortDate(session.date)}
              </td>
              ${cells}
              <td style="height: var(--ui-table-row-h)" class="px-1.5 w-1 text-center">
                <button type="button" aria-label="Удалить запись"
                  onclick="confirmDeleteHistoryEntry('${ex.id}', '${session.date}')"
                  class="w-7 h-7 rounded-lg bg-red-500/15 text-red-400 text-xs font-bold active:scale-95 transition">✕</button>
              </td>
            </tr>
          `;
    }).join('');

    wrap.innerHTML = `
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-elevated border-b border-white/15 text-[10px] uppercase tracking-wider text-gray-300">
                <th class="py-2 px-2 w-1 whitespace-nowrap font-bold sticky left-0 bg-elevated">Дата</th>
                ${colsArray.map(n => `<th class="py-2 px-2 text-center font-bold">Подх. ${n}</th>`).join('')}
                <th class="py-2 px-1.5 w-1"></th>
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

function confirmDeleteHistoryEntry(exId, date) {
  const ex = appState.exercises[exId];
  if (!ex) return;
  openConfirmDialog('Удалить запись?', `Запись за ${formatShortDate(date)} в «${ex.name}» будет удалена из истории.`, () => {
    ex.history = (ex.history || []).filter(h => h.date !== date);
    saveState();
    flushSave();

    const scrollEl = document.getElementById('history-modal-scroll');
    const prevTop = scrollEl ? scrollEl.scrollTop : 0;
    openHistoryModal(exId);
    if (scrollEl) {
      requestAnimationFrame(() => requestAnimationFrame(() => { scrollEl.scrollTop = prevTop; }));
    }
    refreshExerciseSlide(exId);
    showToast(`Запись за ${formatShortDate(date)} удалена`);
  });
}

function closeHistoryModal() {
  document.getElementById('history-modal').classList.add('hidden');
}

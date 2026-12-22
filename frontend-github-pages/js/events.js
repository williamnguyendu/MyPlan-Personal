/**
 * TRANG SỰ KIỆN + TAB ĐỊNH KỲ (HẰNG NĂM / HẰNG THÁNG) + LAZY LOAD SONG SONG CHO LỊCH CÔNG VIỆC
 */

state.events = state.events || [];
state.eventsLoaded = false;
state.eventsLoading = false;
state.eventsLoadError = '';
state.eventsActiveTab = 'years'; // 'years' | 'recurring'
state.eventsPage = 1;
state.eventsSearchQuery = '';
state.eventsTypeFilter = 'ALL';
state.eventsRepeatFilter = 'ALL';
state.editingEvent = null;

let eventsLoadPromise = null;

const EVENT_TYPE_META = {
  'Ngày Lễ': { icon: '🎉', cls: 'et-holiday', label: 'Ngày Lễ' },
  'Sinh nhật': { icon: '🎂', cls: 'et-birthday', label: 'Sinh nhật' },
  'Kỷ niệm': { icon: '💖', cls: 'et-anniversary', label: 'Kỷ niệm' },
  'Khác': { icon: '📌', cls: 'et-other', label: 'Khác' }
};

const EVENT_REPEAT_ORDER = ['Một lần', 'Hằng tháng', 'Hằng năm'];
const EVENT_REPEAT_ICONS = {
  'Một lần': '1️⃣',
  'Hằng tháng': '🗓️',
  'Hằng năm': '🔁'
};

function getEventTypeMeta(loai) {
  return EVENT_TYPE_META[loai] || EVENT_TYPE_META['Khác'];
}

/**
 * Lazy load sự kiện chạy song song (không chặn hiển thị Lịch công việc)
 */
function triggerEventsLazyLoad(forceReload = false) {
  if (!forceReload && state.eventsLoaded) return Promise.resolve(true);
  if (eventsLoadPromise && !forceReload) return eventsLoadPromise;

  state.eventsLoading = true;
  state.eventsLoadError = '';
  setSyncStatus(1);

  eventsLoadPromise = callApi('getEvents', {}, false)
    .then((res) => {
      if (res && res.success) {
        state.events = res.events || [];
        state.eventsLoaded = true;
        state.eventsLoadError = '';
        return true;
      }
      state.eventsLoadError = (res && res.message) || 'Không thể tải danh sách Sự kiện.';
      return false;
    })
    .finally(() => {
      state.eventsLoading = false;
      eventsLoadPromise = null;
      setSyncStatus(-1);

      if (state.activePage === 'calendar' && typeof updateCalendarEventSlots === 'function') {
        updateCalendarEventSlots();
      } else if (state.activePage === 'events') {
        renderEventsPage();
      }
    });

  if (state.activePage === 'events' && !state.eventsLoaded) {
    renderEventsPage();
  }

  return eventsLoadPromise;
}

/**
 * Trả về danh sách sự kiện xuất hiện trong một ngày cụ thể (dd/MM/yyyy)
 * Hỗ trợ: Một lần, Hằng tháng, Hằng năm (áp dụng từ ngày sự kiện trở đi)
 */
function getEventsForDate(dmy) {
  const target = parseTaskDMY(dmy);
  if (!target || !state.events.length) return [];
  const targetTime = new Date(target.y, target.m - 1, target.d).getTime();

  return state.events.filter((ev) => {
    const ep = parseTaskDMY(ev.ngaySuKien);
    if (!ep) return false;
    const evTime = new Date(ep.y, ep.m - 1, ep.d).getTime();

    if (ev.lapLai === 'Hằng năm') {
      return target.d === ep.d && target.m === ep.m && target.y >= ep.y;
    }
    if (ev.lapLai === 'Hằng tháng') {
      return target.d === ep.d && targetTime >= evTime;
    }
    return target.d === ep.d && target.m === ep.m && target.y === ep.y;
  });
}

function buildCalendarEventBoxesHtml(dmy) {
  const list = getEventsForDate(dmy);
  if (!list.length) return '';
  return `
    <div class="cal-event-box-list">
      ${list.map((ev) => {
        const meta = getEventTypeMeta(ev.loaiSuKien);
        const descHint = ev.moTa ? ` — ${ev.moTa}` : '';
        return `
          <div class="cal-event-box ${meta.cls}" data-cal-event-id="${escapeHtml(ev.maSuKien)}"
               title="${escapeHtml(ev.loaiSuKien)} (${escapeHtml(ev.lapLai)}): ${escapeHtml(ev.tenSuKien)}${escapeHtml(descHint)}">
            <span class="cal-event-icon">${meta.icon}</span>
            <span class="cal-event-name">${escapeHtml(ev.tenSuKien)}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

/* ==========================================================================
   RENDER TRANG SỰ KIỆN (2 TAB: THEO NĂM & ĐỊNH KỲ HẰNG NĂM / HẰNG THÁNG)
   ========================================================================== */

function updateEventsTabUI() {
  const totalAll = state.events.length;
  const totalRecurring = state.events.filter((ev) => ev.lapLai === 'Hằng năm' || ev.lapLai === 'Hằng tháng').length;

  const cntYears = document.getElementById('tabCountYears');
  const cntRec = document.getElementById('tabCountRecurring');
  if (cntYears) cntYears.textContent = totalAll;
  if (cntRec) cntRec.textContent = totalRecurring;

  document.querySelectorAll('[data-events-tab]').forEach((btn) => {
    const isActive = btn.dataset.eventsTab === state.eventsActiveTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });

  const repSelect = document.getElementById('eventsRepeatFilter');
  if (repSelect) {
    const onceOpt = repSelect.querySelector('option[value="Một lần"]');
    const isRecurringTab = state.eventsActiveTab === 'recurring';
    if (onceOpt) {
      onceOpt.disabled = isRecurringTab;
      onceOpt.hidden = isRecurringTab;
    }
    if (isRecurringTab && state.eventsRepeatFilter === 'Một lần') {
      state.eventsRepeatFilter = 'ALL';
      repSelect.value = 'ALL';
    }
  }
}

function bindEventsRowActions(container) {
  container.querySelectorAll('[data-edit-event]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ev = state.events.find((x) => x.maSuKien === btn.dataset.editEvent);
      if (ev) openEventModal(ev);
    });
  });

  container.querySelectorAll('[data-del-event]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ev = state.events.find((x) => x.maSuKien === btn.dataset.delEvent);
      if (ev) confirmAndDeleteEvent(ev);
    });
  });

  container.querySelectorAll('[data-quick-add-repeat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openEventModal(null, '', btn.dataset.quickAddRepeat);
    });
  });
}

function renderEventsPage() {
  const container = document.getElementById('eventsListContainer');
  const pagEl = document.getElementById('eventsPaginationBar');
  if (!container || !pagEl) return;

  updateEventsTabUI();

  if (!state.eventsLoaded) {
    pagEl.classList.add('hidden');

    if (state.eventsLoadError) {
      container.innerHTML = `
        <div class="events-empty-card">
          <p>${escapeHtml(state.eventsLoadError)}</p>
          <button type="button" class="btn-primary" style="margin-top:12px;" onclick="triggerEventsLazyLoad(true)">Thử tải lại</button>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="event-page-skeleton">
        <div class="event-skel-bar" style="width:32%;height:22px;"></div>
        <div class="event-skel-bar" style="width:100%;"></div>
        <div class="event-skel-bar" style="width:88%;"></div>
        <div class="event-skel-bar" style="width:94%;"></div>
      </div>
    `;
    if (!state.eventsLoading) triggerEventsLazyLoad(false);
    return;
  }

  const q = (state.eventsSearchQuery || '').trim().toLowerCase();
  const typeF = state.eventsTypeFilter || 'ALL';
  const repF = state.eventsRepeatFilter || 'ALL';

  const filtered = state.events.filter((ev) => {
    if (typeF !== 'ALL' && ev.loaiSuKien !== typeF) return false;
    if (repF !== 'ALL' && ev.lapLai !== repF) return false;
    if (!q) return true;
    return (
      ev.tenSuKien.toLowerCase().includes(q) ||
      ev.ngaySuKien.toLowerCase().includes(q) ||
      (ev.moTa || '').toLowerCase().includes(q) ||
      ev.loaiSuKien.toLowerCase().includes(q)
    );
  });

  if (state.eventsActiveTab === 'recurring') {
    renderRecurringEventsTab(filtered, container, pagEl);
  } else {
    renderYearlyEventsTab(filtered, container, pagEl);
  }
}

/**
 * TAB 1: DANH SÁCH SỰ KIỆN THEO NĂM (GỒM CẢ MỘT LẦN, HẰNG THÁNG, HẰNG NĂM - 5 NĂM/TRANG)
 */
function renderYearlyEventsTab(filtered, container, pagEl) {
  if (!filtered.length) {
    container.innerHTML = `
      <div class="events-empty-card">
        Chưa có sự kiện nào phù hợp. Hãy bấm <strong>+ Thêm sự kiện</strong> để tạo mới nhé! ✨
      </div>
    `;
    pagEl.classList.add('hidden');
    return;
  }

  const byYear = new Map();
  filtered.forEach((ev) => {
    const p = parseTaskDMY(ev.ngaySuKien);
    const yr = p ? p.y : 0;
    if (!byYear.has(yr)) byYear.set(yr, []);
    byYear.get(yr).push(ev);
  });

  const sortedYears = Array.from(byYear.keys()).sort((a, b) => b - a);
  const YEARS_PER_PAGE = 5;
  const totalPages = Math.max(1, Math.ceil(sortedYears.length / YEARS_PER_PAGE));
  if (state.eventsPage > totalPages) state.eventsPage = totalPages;
  if (state.eventsPage < 1) state.eventsPage = 1;

  const startIdx = (state.eventsPage - 1) * YEARS_PER_PAGE;
  const pageYears = sortedYears.slice(startIdx, startIdx + YEARS_PER_PAGE);

  container.innerHTML = pageYears.map((yr) => {
    const yearEvents = byYear.get(yr) || [];

    const subGroupsHtml = EVENT_REPEAT_ORDER.map((rep) => {
      const subList = yearEvents
        .filter((ev) => ev.lapLai === rep)
        .sort((a, b) => {
          const pa = parseTaskDMY(a.ngaySuKien), pb = parseTaskDMY(b.ngaySuKien);
          const ta = pa ? new Date(pa.y, pa.m - 1, pa.d).getTime() : 0;
          const tb = pb ? new Date(pb.y, pb.m - 1, pb.d).getTime() : 0;
          return ta - tb || a.tenSuKien.localeCompare(b.tenSuKien, 'vi');
        });

      if (!subList.length) return '';

      const rowsHtml = subList.map((ev) => {
        const meta = getEventTypeMeta(ev.loaiSuKien);
        return `
          <tr>
            <td class="ev-col-date">${escapeHtml(ev.ngaySuKien)}</td>
            <td class="ev-col-name">
              <span>${escapeHtml(ev.tenSuKien)}</span>
              ${ev.moTa ? `<span class="ev-desc-sub">${escapeHtml(ev.moTa)}</span>` : ''}
            </td>
            <td class="ev-col-type">
              <span class="event-type-pill ${meta.cls}">${meta.icon} ${escapeHtml(meta.label)}</span>
            </td>
            <td class="ev-col-actions">
              <button type="button" class="ev-action-btn" data-edit-event="${escapeHtml(ev.maSuKien)}">Sửa</button>
              <button type="button" class="ev-action-btn ev-btn-del" data-del-event="${escapeHtml(ev.maSuKien)}">Xoá</button>
            </td>
          </tr>
        `;
      }).join('');

      return `
        <div class="event-repeat-group">
          <div class="event-repeat-head">
            <span class="event-repeat-badge">${EVENT_REPEAT_ICONS[rep] || ''} ${rep}</span>
            <span class="er-count-pill">${subList.length} sự kiện</span>
          </div>
          <div class="events-table-scroll">
            <table class="events-table">
              <thead>
                <tr>
                  <th>Ngày sự kiện</th>
                  <th>Tên sự kiện</th>
                  <th>Loại sự kiện</th>
                  <th style="text-align:right;">Thao tác</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="event-year-card">
        <div class="event-year-header">
          <div class="event-year-title">
            <span>📅 Năm ${yr || 'Khác'}</span>
          </div>
          <span class="event-year-count">${yearEvents.length} sự kiện</span>
        </div>
        <div class="event-year-body">${subGroupsHtml}</div>
      </div>
    `;
  }).join('');

  bindEventsRowActions(container);

  if (sortedYears.length > YEARS_PER_PAGE) {
    pagEl.classList.remove('hidden');
    const pageNumsHtml = Array.from({ length: totalPages }, (_, i) => {
      const p = i + 1;
      return `<button type="button" class="ev-page-btn ${p === state.eventsPage ? 'active' : ''}" data-ev-page="${p}">${p}</button>`;
    }).join('');

    pagEl.innerHTML = `
      <div class="ev-page-info">
        Trang ${state.eventsPage}/${totalPages} • Hiển thị ${pageYears.length}/${sortedYears.length} năm (tối đa 5 năm/trang)
      </div>
      <div class="ev-page-buttons">
        <button type="button" class="ev-page-btn" data-ev-page="${state.eventsPage - 1}" ${state.eventsPage <= 1 ? 'disabled' : ''}>&larr; Trước</button>
        ${pageNumsHtml}
        <button type="button" class="ev-page-btn" data-ev-page="${state.eventsPage + 1}" ${state.eventsPage >= totalPages ? 'disabled' : ''}>Sau &rarr;</button>
      </div>
    `;

    pagEl.querySelectorAll('[data-ev-page]').forEach((b) => {
      b.addEventListener('click', () => {
        const nextP = parseInt(b.dataset.evPage, 10);
        if (!isNaN(nextP) && nextP >= 1 && nextP <= totalPages) {
          state.eventsPage = nextP;
          renderEventsPage();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });
  } else {
    pagEl.classList.add('hidden');
  }
}

/**
 * TAB 2: QUẢN LÝ RIÊNG SỰ KIỆN ĐỊNH KỲ (HẰNG NĂM & HẰNG THÁNG)
 */
function renderRecurringEventsTab(filtered, container, pagEl) {
  pagEl.classList.add('hidden');

  const repFilter = state.eventsRepeatFilter || 'ALL';
  const showYearly = repFilter === 'ALL' || repFilter === 'Hằng năm';
  const showMonthly = repFilter === 'ALL' || repFilter === 'Hằng tháng';

  const yearlyList = filtered
    .filter((ev) => ev.lapLai === 'Hằng năm')
    .sort((a, b) => {
      const pa = parseTaskDMY(a.ngaySuKien) || { d: 0, m: 0, y: 0 };
      const pb = parseTaskDMY(b.ngaySuKien) || { d: 0, m: 0, y: 0 };
      return pa.m - pb.m || pa.d - pb.d || pa.y - pb.y || a.tenSuKien.localeCompare(b.tenSuKien, 'vi');
    });

  const monthlyList = filtered
    .filter((ev) => ev.lapLai === 'Hằng tháng')
    .sort((a, b) => {
      const pa = parseTaskDMY(a.ngaySuKien) || { d: 0, m: 0, y: 0 };
      const pb = parseTaskDMY(b.ngaySuKien) || { d: 0, m: 0, y: 0 };
      return pa.d - pb.d || pa.y - pb.y || pa.m - pb.m || a.tenSuKien.localeCompare(b.tenSuKien, 'vi');
    });

  const buildRecurringCardHtml = ({ repeatType, icon, title, subtitle, headCls, list }) => {
    const bodyHtml = !list.length
      ? `<div class="recurring-empty-row">Chưa có sự kiện <strong>${repeatType}</strong> nào phù hợp.</div>`
      : `
        <div class="events-table-scroll">
          <table class="events-table">
            <thead>
              <tr>
                <th>Chu kỳ lặp</th>
                <th>Ngày gốc</th>
                <th>Tên sự kiện</th>
                <th>Loại sự kiện</th>
                <th style="text-align:right;">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${list.map((ev) => {
                const meta = getEventTypeMeta(ev.loaiSuKien);
                const p = parseTaskDMY(ev.ngaySuKien);
                const cycleLabel = p
                  ? (repeatType === 'Hằng năm' ? `${pad2(p.d)}/${pad2(p.m)} hằng năm` : `Ngày ${pad2(p.d)} hằng tháng`)
                  : ev.ngaySuKien;
                return `
                  <tr>
                    <td class="ev-col-cycle">
                      <span class="ev-repeat-cycle-pill ${repeatType === 'Hằng năm' ? 'cycle-yearly' : 'cycle-monthly'}">${escapeHtml(cycleLabel)}</span>
                    </td>
                    <td class="ev-col-date">${escapeHtml(ev.ngaySuKien)}</td>
                    <td class="ev-col-name">
                      <span>${escapeHtml(ev.tenSuKien)}</span>
                      ${ev.moTa ? `<span class="ev-desc-sub">${escapeHtml(ev.moTa)}</span>` : ''}
                    </td>
                    <td class="ev-col-type">
                      <span class="event-type-pill ${meta.cls}">${meta.icon} ${escapeHtml(meta.label)}</span>
                    </td>
                    <td class="ev-col-actions">
                      <button type="button" class="ev-action-btn" data-edit-event="${escapeHtml(ev.maSuKien)}">Sửa</button>
                      <button type="button" class="ev-action-btn ev-btn-del" data-del-event="${escapeHtml(ev.maSuKien)}">Xoá</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;

    return `
      <div class="event-year-card recurring-section-card">
        <div class="event-year-header ${headCls}">
          <div>
            <div class="event-year-title">
              <span>${icon} ${title}</span>
              <span class="event-year-count">${list.length} sự kiện</span>
            </div>
            <p class="recurring-sub-desc">${subtitle}</p>
          </div>
          <button type="button" class="btn-recurring-quick-add" data-quick-add-repeat="${repeatType}">
            + Thêm ${repeatType.toLowerCase()}
          </button>
        </div>
        <div class="recurring-card-body">${bodyHtml}</div>
      </div>
    `;
  };

  const sections = [];
  if (showYearly) {
    sections.push(buildRecurringCardHtml({
      repeatType: 'Hằng năm',
      icon: '🔁',
      title: 'Sự kiện Hằng năm',
      subtitle: 'Sinh nhật, Ngày Lễ, Kỷ niệm lặp lại mỗi năm (sắp xếp theo Tháng → Ngày)',
      headCls: 'recurring-head-yearly',
      list: yearlyList
    }));
  }
  if (showMonthly) {
    sections.push(buildRecurringCardHtml({
      repeatType: 'Hằng tháng',
      icon: '🗓️',
      title: 'Sự kiện Hằng tháng',
      subtitle: 'Các mốc công việc, thanh toán, lịch hẹn lặp lại mỗi tháng (sắp xếp theo Ngày 01 → 31)',
      headCls: 'recurring-head-monthly',
      list: monthlyList
    }));
  }

  container.innerHTML = sections.join('');
  bindEventsRowActions(container);
}

/* ==========================================================================
   POPUP THÊM / SỬA / XOÁ SỰ KIỆN
   ========================================================================== */

function openEventModal(ev = null, defaultDateDMY = '', defaultRepeat = '') {
  state.editingEvent = ev;
  document.getElementById('eventModalError').classList.add('hidden');

  const isEdit = Boolean(ev);
  const code = isEdit ? ev.maSuKien : generatePreviewCode('SK');
  const isoDate = dmyToIso(isEdit ? ev.ngaySuKien : (defaultDateDMY || formatDateDMY(getVietnamNow())));

  document.getElementById('eventModalTitle').textContent = isEdit ? 'Chỉnh sửa sự kiện' : 'Thêm sự kiện mới';
  document.getElementById('eventCode').value = code;
  document.getElementById('eventCodeBadge').textContent = code;
  document.getElementById('eventDate').value = isoDate;
  document.getElementById('eventTitle').value = isEdit ? ev.tenSuKien : '';
  document.getElementById('eventDesc').value = isEdit ? (ev.moTa || '') : '';

  const targetType = isEdit ? ev.loaiSuKien : 'Ngày Lễ';
  const fallbackRepeat = state.eventsActiveTab === 'recurring' ? 'Hằng năm' : 'Một lần';
  const targetRep = isEdit ? ev.lapLai : (defaultRepeat || fallbackRepeat);

  document.querySelectorAll('input[name="eventType"]').forEach((r) => { r.checked = r.value === targetType; });
  document.querySelectorAll('input[name="eventRepeat"]').forEach((r) => { r.checked = r.value === targetRep; });

  document.getElementById('btnDeleteEvent').classList.toggle('hidden', !isEdit);
  document.getElementById('eventModal').classList.remove('hidden');
  setTimeout(() => document.getElementById('eventTitle').focus(), 40);
}

function closeEventModal() {
  document.getElementById('eventModal').classList.add('hidden');
}

function refreshViewsAfterEventMutation() {
  if (state.activePage === 'events') {
    renderEventsPage();
  } else if (state.activePage === 'calendar') {
    if (typeof updateCalendarEventSlots === 'function') updateCalendarEventSlots();
    else renderCalendarPage();
  }
}

async function handleSaveEventSubmit(e) {
  e.preventDefault();
  const errEl = document.getElementById('eventModalError');
  errEl.classList.add('hidden');

  const isEdit = Boolean(state.editingEvent);
  const maSuKien = isEdit ? state.editingEvent.maSuKien : generatePreviewCode('SK');
  const ngaySuKien = isoToDmy(document.getElementById('eventDate').value);
  const tenSuKien = document.getElementById('eventTitle').value.trim();
  const moTa = document.getElementById('eventDesc').value.trim();
  const loaiSuKien = document.querySelector('input[name="eventType"]:checked')?.value || 'Khác';
  const lapLai = document.querySelector('input[name="eventRepeat"]:checked')?.value || 'Một lần';

  if (!ngaySuKien || !tenSuKien) {
    errEl.textContent = 'Vui lòng nhập đầy đủ Ngày sự kiện và Tên sự kiện.';
    errEl.classList.remove('hidden');
    return;
  }

  const snap = state.events.map((x) => ({ ...x }));
  const opt = { maSuKien, ngaySuKien, tenSuKien, moTa, loaiSuKien, lapLai };

  if (isEdit) {
    const idx = state.events.findIndex((x) => x.maSuKien === maSuKien);
    if (idx !== -1) state.events[idx] = opt;
  } else {
    state.events.push(opt);
    state.eventsLoaded = true;
  }

  closeEventModal();
  refreshViewsAfterEventMutation();

  setSyncStatus(1);
  const res = await callApi('saveEvent', { isEdit, maSuKien, ngaySuKien, tenSuKien, moTa, loaiSuKien, lapLai }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.events = snap;
    refreshViewsAfterEventMutation();
    return;
  }
  if (res.event) {
    const idx = state.events.findIndex((x) => x.maSuKien === maSuKien);
    if (idx !== -1) state.events[idx] = res.event;
    refreshViewsAfterEventMutation();
  }
}

async function confirmAndDeleteEvent(ev) {
  const ok = await openConfirmPopup({
    title: 'Xoá sự kiện',
    message: `Bạn có chắc chắn muốn xoá sự kiện "${ev.tenSuKien}" (${ev.ngaySuKien})?`,
    confirmLabel: 'Xoá sự kiện'
  });
  if (!ok) return;

  const snap = [...state.events];
  state.events = state.events.filter((x) => x.maSuKien !== ev.maSuKien);
  closeEventModal();
  refreshViewsAfterEventMutation();

  setSyncStatus(1);
  const res = await callApi('deleteEvent', { maSuKien: ev.maSuKien }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.events = snap;
    refreshViewsAfterEventMutation();
  }
}

function bindEventEvents() {
  document.getElementById('btnAddEvent')?.addEventListener('click', () => openEventModal(null));
  document.getElementById('btnEventsRefresh')?.addEventListener('click', () => triggerEventsLazyLoad(true));

  document.querySelectorAll('[data-events-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = btn.dataset.eventsTab;
      if (state.eventsActiveTab === nextTab) return;
      state.eventsActiveTab = nextTab;
      renderEventsPage();
    });
  });

  document.getElementById('eventsSearchInput')?.addEventListener('input', (e) => {
    state.eventsSearchQuery = e.target.value;
    state.eventsPage = 1;
    renderEventsPage();
  });
  document.getElementById('eventsTypeFilter')?.addEventListener('change', (e) => {
    state.eventsTypeFilter = e.target.value;
    state.eventsPage = 1;
    renderEventsPage();
  });
  document.getElementById('eventsRepeatFilter')?.addEventListener('change', (e) => {
    state.eventsRepeatFilter = e.target.value;
    state.eventsPage = 1;
    renderEventsPage();
  });

  document.getElementById('btnCloseEventModal')?.addEventListener('click', closeEventModal);
  document.getElementById('btnCancelEvent')?.addEventListener('click', closeEventModal);
  document.getElementById('eventForm')?.addEventListener('submit', handleSaveEventSubmit);
  document.getElementById('btnDeleteEvent')?.addEventListener('click', () => {
    if (state.editingEvent) confirmAndDeleteEvent(state.editingEvent);
  });
}
/**
 * TRANG KHO SÁCH: Tủ sách 3D, Timeline thống kê tháng, Crop ảnh bìa,
 * Trang chi tiết sách + Timeline tiến độ đọc & tích hợp Lịch công việc
 */

state.books = state.books || [];
state.bookProgress = state.bookProgress || [];
state.booksLoaded = false;
state.booksLoading = false;
state.booksLoadError = '';
state.booksActiveTab = 'Đang đọc'; // 'Đang đọc' | 'Chưa đọc' | 'Đã đọc'
state.booksSearchQuery = '';
state.booksTimelineYear = String(getVietnamNow().getFullYear()); // 'ALL' hoặc '2026'
state.selectedBookId = null;
state.editingBook = null;
state.editingBookProgress = null;
state.bpModalBaseStatus = 'Chưa thực hiện';
state.bpModalSelectedStatus = 'Chưa thực hiện';

let booksLoadPromise = null;

const BOOK_COVER_GRADIENTS = [
  'linear-gradient(135deg, #1e3a8a 0%, #2563eb 55%, #06b6d4 100%)',
  'linear-gradient(135deg, #7c2d12 0%, #ea580c 55%, #f59e0b 100%)',
  'linear-gradient(135deg, #064e3b 0%, #059669 55%, #34d399 100%)',
  'linear-gradient(135deg, #4c1d95 0%, #7c3aed 55%, #ec4899 100%)',
  'linear-gradient(135deg, #881337 0%, #e11d48 55%, #fb7185 100%)',
  'linear-gradient(135deg, #0f172a 0%, #334155 55%, #64748b 100%)'
];

function getBookFallbackGradient(maSach) {
  let hash = 0;
  const str = String(maSach || '');
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  return BOOK_COVER_GRADIENTS[hash % BOOK_COVER_GRADIENTS.length];
}

function getBookProgressList(maSach) {
  return state.bookProgress
    .filter((p) => p.maSach === maSach)
    .sort((a, b) => {
      const pa = parseTaskDMY(a.ngayThucHien), pb = parseTaskDMY(b.ngayThucHien);
      const ta = pa ? new Date(pa.y, pa.m - 1, pa.d).getTime() : 0;
      const tb = pb ? new Date(pb.y, pb.m - 1, pb.d).getTime() : 0;
      return ta - tb || a.maTienDo.localeCompare(b.maTienDo);
    });
}

function getBookProgressForDate(dmy) {
  if (!state.booksLoaded) return [];
  return state.bookProgress.filter((p) => p.ngayThucHien === dmy);
}

/**
 * Tính lại trạng thái sách cục bộ (khớp 100% logic Backend) cho trải nghiệm mượt mà
 */
function recalcBookStateLocal(maSach, justCompletedLastProgress = false) {
  const idx = state.books.findIndex((b) => b.maSach === maSach);
  if (idx === -1) return;
  const book = state.books[idx];
  const list = getBookProgressList(maSach);
  const active = list.filter((p) => p.trangThai === 'Đang thực hiện' || p.trangThai === 'Đã hoàn thành');
  const done = list.filter((p) => p.trangThai === 'Đã hoàn thành');

  const getEarliest = (arr) => {
    let bestTs = Infinity, bestStr = '';
    arr.forEach((p) => {
      const parsed = parseTaskDMY(p.ngayThucHien);
      if (!parsed) return;
      const ts = new Date(parsed.y, parsed.m - 1, parsed.d).getTime();
      if (ts < bestTs) { bestTs = ts; bestStr = p.ngayThucHien; }
    });
    return bestStr;
  };

  if (list.length === 0 || active.length === 0) {
    state.books[idx] = { ...book, trangThaiDoc: 'Chưa đọc', ngayBatDau: '', ngayHoanThanh: '' };
  } else if (done.length === list.length) {
    const todayStr = formatDateDMY(getVietnamNow());
    state.books[idx] = {
      ...book,
      trangThaiDoc: 'Đã đọc',
      ngayBatDau: getEarliest(done),
      ngayHoanThanh: justCompletedLastProgress || !book.ngayHoanThanh ? todayStr : book.ngayHoanThanh
    };
  } else {
    state.books[idx] = {
      ...book,
      trangThaiDoc: 'Đang đọc',
      ngayBatDau: getEarliest(active),
      ngayHoanThanh: ''
    };
  }
}

/**
 * Lazy load Kho sách & Tiến độ song song không chặn Lịch công việc
 */
function triggerBooksLazyLoad(forceReload = false) {
  if (!forceReload && state.booksLoaded) return Promise.resolve(true);
  if (booksLoadPromise && !forceReload) return booksLoadPromise;

  state.booksLoading = true;
  state.booksLoadError = '';
  setSyncStatus(1);

  booksLoadPromise = callApi('getBooksData', {}, false)
    .then((res) => {
      if (res && res.success) {
        state.books = res.books || [];
        state.bookProgress = res.bookProgress || [];
        state.booksLoaded = true;
        state.booksLoadError = '';
        return true;
      }
      state.booksLoadError = (res && res.message) || 'Không thể tải dữ liệu Kho sách.';
      return false;
    })
    .finally(() => {
      state.booksLoading = false;
      booksLoadPromise = null;
      setSyncStatus(-1);

      if (state.activePage === 'calendar' && typeof updateCalendarBookSlots === 'function') {
        updateCalendarBookSlots();
      } else if (state.activePage === 'books') {
        renderBooksPage();
      }
    });

  if (state.activePage === 'books' && !state.booksLoaded) {
    renderBooksPage();
  }

  return booksLoadPromise;
}

/* ==========================================================================
   2 TIMELINE THEO THÁNG Ở ĐẦU TRANG KHO SÁCH
   ========================================================================== */

function populateBooksTimelineYearSelect() {
  const sel = document.getElementById('booksTimelineYearFilter');
  if (!sel) return;

  const currentYear = getVietnamNow().getFullYear();
  const years = new Set([currentYear]);

  state.books.forEach((b) => {
    const p = parseTaskDMY(b.ngayHoanThanh);
    if (p && p.y) years.add(p.y);
  });
  state.bookProgress.forEach((pr) => {
    const p = parseTaskDMY(pr.ngayThucHien);
    if (p && p.y) years.add(p.y);
  });

  const sortedYears = Array.from(years).sort((a, b) => b - a);
  sel.innerHTML =
    sortedYears.map((y) => `<option value="${y}">Năm ${y}</option>`).join('') +
    `<option value="ALL">Tất cả các năm</option>`;

  if (state.booksTimelineYear !== 'ALL' && !sortedYears.includes(Number(state.booksTimelineYear))) {
    state.booksTimelineYear = String(currentYear);
  }
  sel.value = state.booksTimelineYear;
}

function buildMonthlyTimelineColsHtml(counts, fillCls, nodeCls, unitLabel) {
  const maxVal = Math.max(...counts, 1);
  return counts.map((cnt, idx) => {
    const pct = cnt > 0 ? Math.max(14, Math.round((cnt / maxVal) * 100)) : 0;
    return `
      <div class="btl-month-col ${cnt > 0 ? 'has-val' : ''}" title="Tháng ${idx + 1}: ${cnt} ${unitLabel}">
        <span class="btl-val">${cnt > 0 ? cnt : ''}</span>
        <div class="btl-bar-bg">
          <div class="btl-bar-fill ${fillCls}" style="height:${pct}%"></div>
        </div>
        <div class="btl-dot-line"><span class="btl-node ${nodeCls}"></span></div>
        <span class="btl-month-lbl">T${idx + 1}</span>
      </div>
    `;
  }).join('');
}

function renderBooksMonthlyTimelines() {
  populateBooksTimelineYearSelect();
  const filterVal = state.booksTimelineYear;
  const isAll = filterVal === 'ALL';
  const targetYear = Number(filterVal);

  const booksPerMonth = Array(12).fill(0);
  const progressPerMonth = Array(12).fill(0);
  let totalBooks = 0, totalProg = 0;

  state.books.forEach((b) => {
    if (b.trangThaiDoc !== 'Đã đọc' || !b.ngayHoanThanh) return;
    const p = parseTaskDMY(b.ngayHoanThanh);
    if (!p || p.m < 1 || p.m > 12) return;
    if (!isAll && p.y !== targetYear) return;
    booksPerMonth[p.m - 1]++;
    totalBooks++;
  });

  state.bookProgress.forEach((pr) => {
    if (pr.trangThai !== 'Đã hoàn thành') return;
    const p = parseTaskDMY(pr.ngayThucHien);
    if (!p || p.m < 1 || p.m > 12) return;
    if (!isAll && p.y !== targetYear) return;
    progressPerMonth[p.m - 1]++;
    totalProg++;
  });

  const subEl = document.getElementById('booksTimelineSubtitle');
  if (subEl) {
    subEl.textContent = isAll
      ? 'Tổng hợp toàn bộ các năm theo 12 tháng'
      : `Thống kê trong năm ${targetYear} qua 12 tháng`;
  }

  document.getElementById('tlBooksTotalBadge').textContent = `${totalBooks} cuốn`;
  document.getElementById('tlProgressTotalBadge').textContent = `${totalProg} tiến độ`;

  document.getElementById('booksCompletedTimeline').innerHTML =
    buildMonthlyTimelineColsHtml(booksPerMonth, 'btl-fill-emerald', 'node-emerald', 'cuốn sách');
  document.getElementById('progressCompletedTimeline').innerHTML =
    buildMonthlyTimelineColsHtml(progressPerMonth, 'btl-fill-amber', 'node-amber', 'tiến độ hoàn thành');
}

/* ==========================================================================
   RENDER TỦ SÁCH 3D & TRANG CHI TIẾT SÁCH
   ========================================================================== */

function buildBook3DCoverHtml(book, showQuickActions = true) {
  const ribbonCls = book.trangThaiDoc === 'Đã đọc' ? 'bsr-done' : book.trangThaiDoc === 'Đang đọc' ? 'bsr-reading' : 'bsr-unread';
  const coverInner = book.hinhAnh
    ? `<img src="${escapeHtml(book.hinhAnh)}" alt="${escapeHtml(book.tenSach)}" loading="lazy" />`
    : `<div class="book-fallback-cover" style="background:${getBookFallbackGradient(book.maSach)};">
         <div class="bfc-title">${escapeHtml(book.tenSach)}</div>
         <div class="bfc-author">${escapeHtml(book.tacGia || 'Sách cá nhân')}</div>
       </div>`;

  return `
    <div class="book-3d-cover">
      <span class="book-status-ribbon ${ribbonCls}">${escapeHtml(book.trangThaiDoc)}</span>
      ${coverInner}
      ${showQuickActions ? `
        <div class="book-quick-actions">
          <button type="button" class="book-qa-btn" data-qa-edit-book="${escapeHtml(book.maSach)}" title="Sửa sách">✏️</button>
          <button type="button" class="book-qa-btn qa-del" data-qa-del-book="${escapeHtml(book.maSach)}" title="Xoá sách">🗑️</button>
        </div>
      ` : ''}
    </div>
  `;
}

function buildBookCardHtml(book) {
  const list = getBookProgressList(book.maSach);
  const doneCount = list.filter((p) => p.trangThai === 'Đã hoàn thành').length;
  const pct = list.length ? Math.round((doneCount / list.length) * 100) : 0;

  let dateHint = '';
  if (book.trangThaiDoc === 'Đã đọc' && book.ngayHoanThanh) {
    dateHint = `Hoàn thành: ${book.ngayHoanThanh}`;
  } else if (book.ngayBatDau) {
    dateHint = `Bắt đầu: ${book.ngayBatDau}`;
  }

  return `
    <div class="book-item-card" data-open-book="${escapeHtml(book.maSach)}">
      ${buildBook3DCoverHtml(book, true)}
      <div class="book-meta-caption">
        <div class="book-card-title" title="${escapeHtml(book.tenSach)}">${escapeHtml(book.tenSach)}</div>
        <div class="book-card-author">${escapeHtml(book.tacGia || 'Chưa rõ tác giả')}</div>
        <div class="book-card-progress-mini">
          <div class="book-card-progress-bar">
            <div class="book-card-progress-fill" style="width:${pct}%"></div>
          </div>
          <span>${doneCount}/${list.length}</span>
        </div>
        ${dateHint ? `<div class="book-card-dates">${escapeHtml(dateHint)}</div>` : ''}
      </div>
    </div>
  `;
}

function renderBooksPage() {
  const shelfView = document.getElementById('bookshelfView');
  const detailView = document.getElementById('bookDetailView');
  if (!shelfView || !detailView) return;

  if (!state.booksLoaded) {
    shelfView.classList.remove('hidden');
    detailView.classList.add('hidden');

    if (state.booksLoadError) {
      document.getElementById('bookshelfContainer').innerHTML = `
        <div class="events-empty-card">
          <p>${escapeHtml(state.booksLoadError)}</p>
          <button type="button" class="btn-primary" style="margin-top:12px;" onclick="triggerBooksLazyLoad(true)">Thử tải lại</button>
        </div>
      `;
      return;
    }

    document.getElementById('bookshelfContainer').innerHTML = `
      <div class="event-page-skeleton">
        <div class="event-skel-bar" style="width:28%;height:22px;"></div>
        <div class="event-skel-bar" style="width:100%;height:120px;"></div>
      </div>
    `;
    if (!state.booksLoading) triggerBooksLazyLoad(false);
    return;
  }

  if (state.selectedBookId) {
    const exists = state.books.find((b) => b.maSach === state.selectedBookId);
    if (exists) {
      shelfView.classList.add('hidden');
      detailView.classList.remove('hidden');
      renderBookDetailView(exists);
      return;
    }
    state.selectedBookId = null;
  }

  shelfView.classList.remove('hidden');
  detailView.classList.add('hidden');

  renderBooksMonthlyTimelines();

  const countReading = state.books.filter((b) => b.trangThaiDoc === 'Đang đọc').length;
  const countUnread = state.books.filter((b) => b.trangThaiDoc === 'Chưa đọc').length;
  const countRead = state.books.filter((b) => b.trangThaiDoc === 'Đã đọc').length;

  document.getElementById('tabCountReading').textContent = countReading;
  document.getElementById('tabCountUnread').textContent = countUnread;
  document.getElementById('tabCountRead').textContent = countRead;

  document.querySelectorAll('[data-books-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.booksTab === state.booksActiveTab);
  });

  const q = (state.booksSearchQuery || '').trim().toLowerCase();
  const filtered = state.books.filter((b) => {
    if (b.trangThaiDoc !== state.booksActiveTab) return false;
    if (!q) return true;
    return b.tenSach.toLowerCase().includes(q) || (b.tacGia || '').toLowerCase().includes(q);
  });

  const container = document.getElementById('bookshelfContainer');
  if (!filtered.length) {
    container.innerHTML = `
      <div class="events-empty-card">
        Chưa có cuốn sách nào trong mục <strong>${escapeHtml(state.booksActiveTab)}</strong>. Hãy bấm <strong>+ Thêm sách mới</strong> để làm đầy tủ sách nhé! 📚
      </div>
    `;
    return;
  }

  if (state.booksActiveTab === 'Đã đọc') {
    const byYear = new Map();
    filtered.forEach((b) => {
      const p = parseTaskDMY(b.ngayHoanThanh);
      const yr = p ? p.y : 0;
      if (!byYear.has(yr)) byYear.set(yr, []);
      byYear.get(yr).push(b);
    });
    const sortedYears = Array.from(byYear.keys()).sort((a, b) => b - a);

    container.innerHTML = sortedYears.map((yr) => {
      const list = byYear.get(yr).sort((a, b) => {
        const pa = parseTaskDMY(a.ngayHoanThanh), pb = parseTaskDMY(b.ngayHoanThanh);
        const ta = pa ? new Date(pa.y, pa.m - 1, pa.d).getTime() : 0;
        const tb = pb ? new Date(pb.y, pb.m - 1, pb.d).getTime() : 0;
        return tb - ta;
      });
      return `
        <div class="shelf-year-group">
          <div class="shelf-year-header">
            <span class="shelf-year-title">🏆 Hoàn thành năm ${yr || 'Khác'}</span>
            <span class="shelf-year-count">${list.length} cuốn</span>
          </div>
          <div class="bookshelf-grid">${list.map(buildBookCardHtml).join('')}</div>
          <div class="shelf-wood-plank"></div>
        </div>
      `;
    }).join('');
  } else {
    const label = state.booksActiveTab === 'Đang đọc' ? '📖 Kệ sách đang đọc' : '🔖 Kệ sách chờ đọc';
    container.innerHTML = `
      <div class="shelf-year-group">
        <div class="shelf-year-header">
          <span class="shelf-year-title">${label}</span>
          <span class="shelf-year-count">${filtered.length} cuốn</span>
        </div>
        <div class="bookshelf-grid">${filtered.map(buildBookCardHtml).join('')}</div>
        <div class="shelf-wood-plank"></div>
      </div>
    `;
  }

  container.querySelectorAll('[data-open-book]').forEach((card) => {
    card.addEventListener('click', () => {
      state.selectedBookId = card.dataset.openBook;
      renderBooksPage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  container.querySelectorAll('[data-qa-edit-book]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const book = state.books.find((x) => x.maSach === btn.dataset.qaEditBook);
      if (book) openBookModal(book);
    });
  });

  container.querySelectorAll('[data-qa-del-book]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const book = state.books.find((x) => x.maSach === btn.dataset.qaDelBook);
      if (book) confirmAndDeleteBook(book);
    });
  });
}

function renderBookDetailView(book) {
  const list = getBookProgressList(book.maSach);
  const total = list.length;
  const todo = list.filter((p) => p.trangThai === 'Chưa thực hiện').length;
  const doing = list.filter((p) => p.trangThai === 'Đang thực hiện').length;
  const done = list.filter((p) => p.trangThai === 'Đã hoàn thành').length;
  const donePct = total ? (done / total) * 100 : 0;
  const doingPct = total ? (doing / total) * 100 : 0;
  const todoPct = total ? (todo / total) * 100 : 0;

  document.getElementById('bookDetailHero').innerHTML = `
    <div class="bdh-cover-wrap">${buildBook3DCoverHtml(book, false)}</div>
    <div class="bdh-info">
      <div class="bdh-title-row">
        <h2>${escapeHtml(book.tenSach)}</h2>
      </div>
      <div class="bdh-author">✍️ Tác giả: ${escapeHtml(book.tacGia || 'Chưa cập nhật')}</div>

      <div class="bdh-dates-grid">
        <div class="bdh-date-chip">
          <span>Trạng thái</span>
          <strong>${escapeHtml(book.trangThaiDoc)}</strong>
        </div>
        <div class="bdh-date-chip">
          <span>Ngày bắt đầu</span>
          <strong>${escapeHtml(book.ngayBatDau || 'Chưa bắt đầu')}</strong>
        </div>
        <div class="bdh-date-chip">
          <span>Ngày hoàn thành</span>
          <strong>${escapeHtml(book.ngayHoanThanh || 'Chưa hoàn thành')}</strong>
        </div>
      </div>

      <div class="bdh-progress-wrap">
        <div class="wop-head" style="margin-bottom:6px;">
          <span class="wop-title">Tiến độ đọc tổng quan</span>
          <span class="wop-ratio">${done}/${total} mốc hoàn thành (${donePct.toFixed(0)}%)</span>
        </div>
        <div class="wop-track">
          <span class="stacked-seg-done" style="width:${donePct.toFixed(1)}%"></span>
          <span class="stacked-seg-doing" style="width:${doingPct.toFixed(1)}%"></span>
          <span class="stacked-seg-todo" style="width:${todoPct.toFixed(1)}%"></span>
        </div>
        <div class="wop-legend" style="margin-top:6px;">
          <span class="stacked-legend-chip"><i class="dot dot-done"></i> Đã hoàn thành: ${done}</span>
          <span class="stacked-legend-chip"><i class="dot dot-doing"></i> Đang thực hiện: ${doing}</span>
          <span class="stacked-legend-chip"><i class="dot dot-todo"></i> Chưa thực hiện: ${todo}</span>
        </div>
      </div>
    </div>
  `;

  const tlEl = document.getElementById('bookProgressTimelineContainer');
  if (!list.length) {
    tlEl.innerHTML = `
      <div class="events-empty-card" style="margin-left:-34px;">
        Chưa có kế hoạch hoặc tiến độ đọc nào cho cuốn sách này. Hãy bấm <strong>+ Thêm kế hoạch / tiến độ đọc</strong> để bắt đầu hành trình đọc nhé! ✨
      </div>
    `;
    return;
  }

  tlEl.innerHTML = list.map((pr, idx) => {
    const pillCls = pr.trangThai === 'Đã hoàn thành' ? 'pill-done' : pr.trangThai === 'Đang thực hiện' ? 'pill-doing' : 'pill-todo';
    return `
      <div class="rt-item ${getStatusClass(pr.trangThai)}" data-bp-id="${escapeHtml(pr.maTienDo)}"
           title="Click để sửa • Chuột phải để đổi nhanh trạng thái đọc">
        <div class="rt-node">${getStatusIconSvg(pr.trangThai)}</div>
        <div class="rt-content">
          <div class="rt-top-meta">
            <span class="rt-date-badge">📅 ${escapeHtml(pr.ngayThucHien)}</span>
            <span class="stat-pill ${pillCls}">${escapeHtml(pr.trangThai)}</span>
            <span style="font-size:11px;color:#94a3b8;font-weight:700;">Mốc #${idx + 1}</span>
          </div>
          <div class="rt-desc">${escapeHtml(pr.moTa)}</div>
        </div>
        <div class="rt-actions">
          <button type="button" class="ev-action-btn" data-bp-edit="${escapeHtml(pr.maTienDo)}">Sửa</button>
          <button type="button" class="ev-action-btn ev-btn-del" data-bp-del="${escapeHtml(pr.maTienDo)}">Xoá</button>
        </div>
      </div>
    `;
  }).join('');

  tlEl.querySelectorAll('[data-bp-id]').forEach((item) => {
    item.addEventListener('click', () => {
      const pr = state.bookProgress.find((x) => x.maTienDo === item.dataset.bpId);
      if (pr) openBookProgressModal(pr, book.maSach);
    });
    item.addEventListener('contextmenu', (e) => {
      const pr = state.bookProgress.find((x) => x.maTienDo === item.dataset.bpId);
      if (pr) openBookProgressContextMenu(e, pr);
    });
  });

  tlEl.querySelectorAll('[data-bp-edit]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pr = state.bookProgress.find((x) => x.maTienDo === btn.dataset.bpEdit);
      if (pr) openBookProgressModal(pr, book.maSach);
    });
  });

  tlEl.querySelectorAll('[data-bp-del]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pr = state.bookProgress.find((x) => x.maTienDo === btn.dataset.bpDel);
      if (pr) confirmAndDeleteBookProgress(pr);
    });
  });
}

/* ==========================================================================
   MENU CHUỘT PHẢI & KÉO THẢ ĐỔI NGÀY TIẾN ĐỘ ĐỌC (KHO SÁCH & LỊCH)
   ========================================================================== */

function openBookProgressContextMenu(event, progressItem) {
  event.preventDefault();
  event.stopPropagation();
  if (typeof closeTaskContextMenu === 'function') closeTaskContextMenu();

  const allStatuses = ['Chưa thực hiện', 'Đang thực hiện', 'Đã hoàn thành'];
  const allowed = STATUS_TRANSITIONS[progressItem.trangThai] || allStatuses;

  const menu = document.createElement('div');
  menu.className = 'task-context-menu';
  menu.innerHTML = `
    <div class="ctx-header">Đổi nhanh trạng thái đọc</div>
    ${allStatuses.map((st) => {
      const isCurrent = progressItem.trangThai === st;
      const isAllowed = allowed.includes(st);
      return `<button type="button" class="ctx-item ${isCurrent ? 'is-current' : ''}" data-ctx-bp-status="${st}" ${!isAllowed || isCurrent ? 'disabled' : ''}>
        <span class="ctx-item-left"><span class="task-status-icon">${getStatusIconSvg(st)}</span><span>${st}</span></span>
        ${isCurrent ? '<span class="ctx-current-badge">Hiện tại</span>' : ''}
      </button>`;
    }).join('')}
  `;

  document.body.appendChild(menu);
  activeContextMenuEl = menu;

  const rect = menu.getBoundingClientRect();
  let left = event.clientX, top = event.clientY;
  if (left + rect.width > window.innerWidth - 8) left = window.innerWidth - rect.width - 8;
  if (top + rect.height > window.innerHeight - 8) top = window.innerHeight - rect.height - 8;
  menu.style.left = `${Math.max(8, left)}px`;
  menu.style.top = `${Math.max(8, top)}px`;

  menu.querySelectorAll('[data-ctx-bp-status]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextStatus = btn.dataset.ctxBpStatus;
      if (typeof closeTaskContextMenu === 'function') closeTaskContextMenu();
      quickUpdateBookProgressStatus(progressItem, nextStatus);
    });
  });
}

async function quickUpdateBookProgressStatus(pr, nextStatus) {
  if (pr.trangThai === nextStatus) return;
  const snapProg = state.bookProgress.map((x) => ({ ...x }));
  const snapBooks = state.books.map((x) => ({ ...x }));
  const idx = state.bookProgress.findIndex((x) => x.maTienDo === pr.maTienDo);
  if (idx === -1) return;

  const justDone = pr.trangThai !== 'Đã hoàn thành' && nextStatus === 'Đã hoàn thành';
  state.bookProgress[idx] = { ...state.bookProgress[idx], trangThai: nextStatus };
  recalcBookStateLocal(pr.maSach, justDone);
  refreshViewsAfterBookMutation();

  setSyncStatus(1);
  const res = await callApi('saveBookProgress', {
    isEdit: true,
    maTienDo: pr.maTienDo,
    maSach: pr.maSach,
    ngayThucHien: pr.ngayThucHien,
    moTa: pr.moTa,
    trangThai: nextStatus
  }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.bookProgress = snapProg;
    state.books = snapBooks;
    refreshViewsAfterBookMutation();
    return;
  }
  if (res.progress) {
    const i = state.bookProgress.findIndex((x) => x.maTienDo === pr.maTienDo);
    if (i !== -1) state.bookProgress[i] = res.progress;
  }
  if (res.book) {
    const bi = state.books.findIndex((x) => x.maSach === res.book.maSach);
    if (bi !== -1) state.books[bi] = res.book;
  }
  refreshViewsAfterBookMutation();
}

/**
 * Kéo thả thẻ tiến độ đọc trên Lịch công việc sang ngày mới
 */
async function moveBookProgressToDate(maTienDo, newDateDMY) {
  const idx = state.bookProgress.findIndex((x) => x.maTienDo === maTienDo);
  if (idx === -1) return;

  const pr = state.bookProgress[idx];
  if (!newDateDMY || pr.ngayThucHien === newDateDMY) return;

  const snapProg = state.bookProgress.map((x) => ({ ...x }));
  const snapBooks = state.books.map((x) => ({ ...x }));

  state.bookProgress[idx] = { ...pr, ngayThucHien: newDateDMY };
  recalcBookStateLocal(pr.maSach, false);
  refreshViewsAfterBookMutation();

  setSyncStatus(1);
  const res = await callApi('saveBookProgress', {
    isEdit: true,
    maTienDo: pr.maTienDo,
    maSach: pr.maSach,
    ngayThucHien: newDateDMY,
    moTa: pr.moTa,
    trangThai: pr.trangThai
  }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.bookProgress = snapProg;
    state.books = snapBooks;
    refreshViewsAfterBookMutation();
    return;
  }
  if (res.progress) {
    const i = state.bookProgress.findIndex((x) => x.maTienDo === maTienDo);
    if (i !== -1) state.bookProgress[i] = res.progress;
  }
  if (res.book) {
    const bi = state.books.findIndex((x) => x.maSach === res.book.maSach);
    if (bi !== -1) state.books[bi] = res.book;
  }
  refreshViewsAfterBookMutation();
}

function refreshViewsAfterBookMutation() {
  if (state.activePage === 'books') {
    renderBooksPage();
  } else if (state.activePage === 'calendar') {
    if (typeof updateCalendarBookSlots === 'function') updateCalendarBookSlots();
    else renderCalendarPage();
  }
}

/* ==========================================================================
   CÔNG CỤ CROP ẢNH BÌA SÁCH (CANVAS 2:3, KÉO + ZOOM, XUẤT JPEG NÉN)
   ========================================================================== */

const bookCropper = {
  img: null,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  dragging: false,
  lastX: 0,
  lastY: 0,
  mode: 'keep' // 'keep' | 'replace' | 'remove'
};

function drawBookCropCanvas() {
  const canvas = document.getElementById('bookCropCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const placeholder = document.getElementById('bookCoverPlaceholder');
  if (!bookCropper.img) {
    placeholder?.classList.remove('hidden');
    return;
  }
  placeholder?.classList.add('hidden');

  const iw = bookCropper.img.naturalWidth || bookCropper.img.width;
  const ih = bookCropper.img.naturalHeight || bookCropper.img.height;
  const baseScale = Math.max(canvas.width / iw, canvas.height / ih);
  const scale = baseScale * bookCropper.zoom;

  const dw = iw * scale;
  const dh = ih * scale;

  const maxX = Math.max(0, (dw - canvas.width) / 2);
  const maxY = Math.max(0, (dh - canvas.height) / 2);
  bookCropper.offsetX = Math.max(-maxX, Math.min(maxX, bookCropper.offsetX));
  bookCropper.offsetY = Math.max(-maxY, Math.min(maxY, bookCropper.offsetY));

  const x = (canvas.width - dw) / 2 + bookCropper.offsetX;
  const y = (canvas.height - dh) / 2 + bookCropper.offsetY;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bookCropper.img, x, y, dw, dh);
}

function exportCroppedBookCoverBase64() {
  if (!bookCropper.img || bookCropper.mode !== 'replace') return '';
  const out = document.createElement('canvas');
  out.width = 400;
  out.height = 600;
  const ctx = out.getContext('2d');

  const preview = document.getElementById('bookCropCanvas');
  const ratio = out.width / preview.width;
  const iw = bookCropper.img.naturalWidth || bookCropper.img.width;
  const ih = bookCropper.img.naturalHeight || bookCropper.img.height;
  const baseScale = Math.max(out.width / iw, out.height / ih);
  const scale = baseScale * bookCropper.zoom;
  const dw = iw * scale;
  const dh = ih * scale;
  const x = (out.width - dw) / 2 + bookCropper.offsetX * ratio;
  const y = (out.height - dh) / 2 + bookCropper.offsetY * ratio;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(bookCropper.img, x, y, dw, dh);
  return out.toDataURL('image/jpeg', 0.85);
}

function setupBookCropperEvents() {
  const canvas = document.getElementById('bookCropCanvas');
  const fileInput = document.getElementById('bookImageFileInput');
  const zoomInput = document.getElementById('bookCropZoom');
  if (!canvas || !fileInput || !zoomInput) return;

  document.getElementById('btnChooseBookImage')?.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        bookCropper.img = img;
        bookCropper.zoom = 1;
        bookCropper.offsetX = 0;
        bookCropper.offsetY = 0;
        bookCropper.mode = 'replace';
        zoomInput.value = '1';
        document.getElementById('bookCropControls')?.classList.remove('hidden');
        document.getElementById('btnRemoveBookImage')?.classList.remove('hidden');
        drawBookCropCanvas();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    fileInput.value = '';
  });

  document.getElementById('btnRemoveBookImage')?.addEventListener('click', () => {
    bookCropper.img = null;
    bookCropper.mode = 'remove';
    document.getElementById('bookCropControls')?.classList.add('hidden');
    document.getElementById('btnRemoveBookImage')?.classList.add('hidden');
    drawBookCropCanvas();
  });

  zoomInput.addEventListener('input', () => {
    bookCropper.zoom = parseFloat(zoomInput.value) || 1;
    drawBookCropCanvas();
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!bookCropper.img || bookCropper.mode !== 'replace') return;
    bookCropper.dragging = true;
    bookCropper.lastX = e.clientX;
    bookCropper.lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!bookCropper.dragging) return;
    bookCropper.offsetX += e.clientX - bookCropper.lastX;
    bookCropper.offsetY += e.clientY - bookCropper.lastY;
    bookCropper.lastX = e.clientX;
    bookCropper.lastY = e.clientY;
    drawBookCropCanvas();
  });

  const endDrag = () => { bookCropper.dragging = false; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
}

/* ==========================================================================
   MODAL THÊM / SỬA / XOÁ SÁCH
   ========================================================================== */

function openBookModal(book = null) {
  state.editingBook = book;
  document.getElementById('bookModalError').classList.add('hidden');

  const isEdit = Boolean(book);
  const code = isEdit ? book.maSach : generatePreviewCode('MS');

  document.getElementById('bookModalTitle').textContent = isEdit ? 'Chỉnh sửa thông tin sách' : 'Thêm sách mới';
  document.getElementById('bookCode').value = code;
  document.getElementById('bookCodeBadge').textContent = code;
  document.getElementById('bookTitleInput').value = isEdit ? book.tenSach : '';
  document.getElementById('bookAuthorInput').value = isEdit ? (book.tacGia || '') : '';
  document.getElementById('btnDeleteBookInModal').classList.toggle('hidden', !isEdit);

  bookCropper.img = null;
  bookCropper.zoom = 1;
  bookCropper.offsetX = 0;
  bookCropper.offsetY = 0;
  bookCropper.mode = 'keep';
  document.getElementById('bookCropControls').classList.add('hidden');

  if (isEdit && book.hinhAnh) {
    document.getElementById('btnRemoveBookImage').classList.remove('hidden');
    const previewImg = new Image();
    previewImg.onload = () => {
      if (bookCropper.mode === 'keep') {
        bookCropper.img = previewImg;
        drawBookCropCanvas();
      }
    };
    previewImg.src = book.hinhAnh;
  } else {
    document.getElementById('btnRemoveBookImage').classList.add('hidden');
    drawBookCropCanvas();
  }

  document.getElementById('bookModal').classList.remove('hidden');
  setTimeout(() => document.getElementById('bookTitleInput').focus(), 40);
}

function closeBookModal() {
  document.getElementById('bookModal').classList.add('hidden');
}

async function handleSaveBookSubmit(e) {
  e.preventDefault();
  const errEl = document.getElementById('bookModalError');
  errEl.classList.add('hidden');

  const isEdit = Boolean(state.editingBook);
  const maSach = isEdit ? state.editingBook.maSach : generatePreviewCode('MS');
  const tenSach = document.getElementById('bookTitleInput').value.trim();
  const tacGia = document.getElementById('bookAuthorInput').value.trim();

  if (!tenSach) {
    errEl.textContent = 'Vui lòng nhập Tên sách.';
    errEl.classList.remove('hidden');
    return;
  }

  const imageBase64 = bookCropper.mode === 'replace' ? exportCroppedBookCoverBase64() : '';
  const removeImage = bookCropper.mode === 'remove';

  closeBookModal();

  const res = await callApi(
    'saveBook',
    { isEdit, maSach, tenSach, tacGia, imageBase64, removeImage },
    true,
    imageBase64 ? 'Đang tải ảnh bìa lên Google Drive & lưu sách...' : 'Đang lưu thông tin sách...'
  );

  if (!res || !res.success) {
    alert((res && res.message) || 'Không thể lưu sách. Vui lòng thử lại.');
    return;
  }

  if (res.book) {
    if (isEdit) {
      const idx = state.books.findIndex((b) => b.maSach === res.book.maSach);
      if (idx !== -1) state.books[idx] = res.book;
    } else {
      state.books.push(res.book);
      state.booksLoaded = true;
      state.booksActiveTab = 'Chưa đọc';
    }
  }
  refreshViewsAfterBookMutation();
}

async function confirmAndDeleteBook(book) {
  const progCount = getBookProgressList(book.maSach).length;
  const ok = await openConfirmPopup({
    title: 'Xoá sách khỏi Kho sách',
    message: `Bạn có chắc chắn muốn xoá cuốn "${book.tenSach}"? Toàn bộ ${progCount} mốc tiến độ đọc liên quan trong KhoSach_TienDo và ảnh bìa trên Drive cũng sẽ bị xoá vĩnh viễn.`,
    confirmLabel: 'Xoá sách & tiến độ'
  });
  if (!ok) return;

  const snapBooks = [...state.books];
  const snapProg = [...state.bookProgress];
  state.books = state.books.filter((b) => b.maSach !== book.maSach);
  state.bookProgress = state.bookProgress.filter((p) => p.maSach !== book.maSach);
  if (state.selectedBookId === book.maSach) state.selectedBookId = null;

  closeBookModal();
  refreshViewsAfterBookMutation();

  setSyncStatus(1);
  const res = await callApi('deleteBook', { maSach: book.maSach }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.books = snapBooks;
    state.bookProgress = snapProg;
    refreshViewsAfterBookMutation();
  }
}

/* ==========================================================================
   MODAL THÊM / SỬA / XOÁ TIẾN ĐỘ ĐỌC SÁCH (HỖ TRỢ CHỌN SÁCH TỪ LỊCH)
   ========================================================================== */

function renderBpStatusButtons() {
  const all = ['Chưa thực hiện', 'Đang thực hiện', 'Đã hoàn thành'];
  const allowed = STATUS_TRANSITIONS[state.bpModalBaseStatus] || all;
  const c = document.getElementById('bpStatusButtonsGroup');
  c.innerHTML = all.map((st) => `
    <button type="button" class="status-option-btn ${
      state.bpModalSelectedStatus === st
        ? (st === 'Chưa thực hiện' ? 'active-todo' : st === 'Đang thực hiện' ? 'active-doing' : 'active-done')
        : ''
    }" data-bp-status-val="${st}" ${!allowed.includes(st) ? 'disabled' : ''}>${st}</button>
  `).join('');

  c.querySelectorAll('[data-bp-status-val]').forEach((b) => {
    b.addEventListener('click', () => {
      state.bpModalSelectedStatus = b.dataset.bpStatusVal;
      if (!state.editingBookProgress) {
        state.bpModalBaseStatus = b.dataset.bpStatusVal === 'Đã hoàn thành' ? 'Đang thực hiện' : 'Chưa thực hiện';
      }
      renderBpStatusButtons();
    });
  });

  document.getElementById('bpStatusRuleHint').textContent =
    state.bpModalBaseStatus === 'Chưa thực hiện'
      ? 'Có thể chuyển sang "Đang thực hiện".'
      : state.bpModalBaseStatus === 'Đang thực hiện'
        ? 'Có thể chuyển sang "Đã hoàn thành" hoặc "Chưa thực hiện".'
        : 'Chỉ có thể chuyển về "Đang thực hiện".';
}

function openBookProgressModal(progress = null, maSach = '', defaultDateDMY = '') {
  const selectGroup = document.getElementById('bpBookSelectGroup');
  const selectEl = document.getElementById('bpBookSelect');
  const saveBtn = document.getElementById('btnSaveBookProgress');
  const errEl = document.getElementById('bpModalError');

  state.editingBookProgress = progress;
  errEl.classList.add('hidden');
  if (saveBtn) saveBtn.disabled = false;

  const isEdit = Boolean(progress);
  const isPickBookMode = !isEdit && !maSach;

  let resolvedBook = null;

  if (isPickBookMode) {
    // Mở từ Lịch công việc: hiển thị danh sách Sách Đang đọc & Chưa đọc
    const readingBooks = state.books
      .filter((b) => b.trangThaiDoc === 'Đang đọc')
      .sort((a, b) => a.tenSach.localeCompare(b.tenSach, 'vi'));
    const unreadBooks = state.books
      .filter((b) => b.trangThaiDoc === 'Chưa đọc')
      .sort((a, b) => a.tenSach.localeCompare(b.tenSach, 'vi'));

    const eligible = [...readingBooks, ...unreadBooks];
    selectGroup?.classList.remove('hidden');

    if (!eligible.length) {
      if (selectEl) {
        selectEl.innerHTML = `<option value="">-- Không có sách Đang đọc / Chưa đọc --</option>`;
        selectEl.disabled = true;
      }
      document.getElementById('bpBookId').value = '';
      document.getElementById('bookProgressBookTag').textContent = '📚 Chưa có sách khả dụng';
      errEl.textContent = 'Hiện chưa có sách nào ở trạng thái "Đang đọc" hoặc "Chưa đọc" trong Kho sách. Hãy thêm sách mới trước nhé.';
      errEl.classList.remove('hidden');
      if (saveBtn) saveBtn.disabled = true;
    } else {
      let optsHtml = '';
      if (readingBooks.length) {
        optsHtml += `<optgroup label="📖 Sách đang đọc (${readingBooks.length})">` +
          readingBooks.map((b) => `<option value="${escapeHtml(b.maSach)}">${escapeHtml(b.tenSach)}${b.tacGia ? ' — ' + escapeHtml(b.tacGia) : ''}</option>`).join('') +
          `</optgroup>`;
      }
      if (unreadBooks.length) {
        optsHtml += `<optgroup label="🔖 Sách chờ đọc (${unreadBooks.length})">` +
          unreadBooks.map((b) => `<option value="${escapeHtml(b.maSach)}">${escapeHtml(b.tenSach)}${b.tacGia ? ' — ' + escapeHtml(b.tacGia) : ''}</option>`).join('') +
          `</optgroup>`;
      }
      if (selectEl) {
        selectEl.disabled = false;
        selectEl.innerHTML = optsHtml;
        selectEl.value = eligible[0].maSach;
      }
      resolvedBook = eligible[0];
      document.getElementById('bpBookId').value = resolvedBook.maSach;
      document.getElementById('bookProgressBookTag').textContent = `📚 ${resolvedBook.tenSach}`;
    }
  } else {
    const targetBookId = isEdit ? progress.maSach : maSach;
    resolvedBook = state.books.find((b) => b.maSach === targetBookId);
    if (!resolvedBook) return;

    selectGroup?.classList.add('hidden');
    document.getElementById('bpBookId').value = resolvedBook.maSach;
    document.getElementById('bookProgressBookTag').textContent = `📚 ${resolvedBook.tenSach}`;
  }

  document.getElementById('bookProgressModalTitle').textContent = isEdit ? 'Chỉnh sửa tiến độ đọc' : 'Thêm kế hoạch / tiến độ đọc';
  document.getElementById('bpCode').value = isEdit ? progress.maTienDo : generatePreviewCode('TD');
  document.getElementById('bpDate').value = dmyToIso(isEdit ? progress.ngayThucHien : (defaultDateDMY || formatDateDMY(getVietnamNow())));
  document.getElementById('bpDesc').value = isEdit ? progress.moTa : '';

  state.bpModalBaseStatus = isEdit ? progress.trangThai : 'Chưa thực hiện';
  state.bpModalSelectedStatus = isEdit ? progress.trangThai : 'Chưa thực hiện';
  renderBpStatusButtons();

  document.getElementById('btnDeleteBookProgress').classList.toggle('hidden', !isEdit);
  document.getElementById('bookProgressModal').classList.remove('hidden');
  setTimeout(() => document.getElementById('bpDesc').focus(), 40);
}

function closeBookProgressModal() {
  document.getElementById('bookProgressModal').classList.add('hidden');
}

async function handleSaveBookProgressSubmit(e) {
  e.preventDefault();
  const errEl = document.getElementById('bpModalError');
  errEl.classList.add('hidden');

  const isEdit = Boolean(state.editingBookProgress);
  const maTienDo = isEdit ? state.editingBookProgress.maTienDo : generatePreviewCode('TD');
  const maSach = document.getElementById('bpBookId').value.trim();
  const ngayThucHien = isoToDmy(document.getElementById('bpDate').value);
  const moTa = document.getElementById('bpDesc').value.trim();
  const trangThai = state.bpModalSelectedStatus;

  if (!maSach) {
    errEl.textContent = 'Vui lòng chọn một cuốn sách trong Kho sách.';
    errEl.classList.remove('hidden');
    return;
  }
  if (!ngayThucHien || !moTa) {
    errEl.textContent = 'Vui lòng nhập đầy đủ Ngày thực hiện và Mô tả.';
    errEl.classList.remove('hidden');
    return;
  }

  const snapProg = state.bookProgress.map((x) => ({ ...x }));
  const snapBooks = state.books.map((x) => ({ ...x }));
  const prevStatus = isEdit ? state.editingBookProgress.trangThai : '';
  const justDone = prevStatus !== 'Đã hoàn thành' && trangThai === 'Đã hoàn thành';

  const opt = { maTienDo, maSach, ngayThucHien, moTa, trangThai };
  if (isEdit) {
    const idx = state.bookProgress.findIndex((x) => x.maTienDo === maTienDo);
    if (idx !== -1) state.bookProgress[idx] = opt;
  } else {
    state.bookProgress.push(opt);
  }
  recalcBookStateLocal(maSach, justDone);

  closeBookProgressModal();
  refreshViewsAfterBookMutation();

  setSyncStatus(1);
  const res = await callApi('saveBookProgress', { isEdit, maTienDo, maSach, ngayThucHien, moTa, trangThai }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.bookProgress = snapProg;
    state.books = snapBooks;
    refreshViewsAfterBookMutation();
    return;
  }
  if (res.progress) {
    const idx = state.bookProgress.findIndex((x) => x.maTienDo === maTienDo);
    if (idx !== -1) state.bookProgress[idx] = res.progress;
  }
  if (res.book) {
    const bi = state.books.findIndex((x) => x.maSach === res.book.maSach);
    if (bi !== -1) state.books[bi] = res.book;
  }
  refreshViewsAfterBookMutation();
}

async function confirmAndDeleteBookProgress(pr) {
  const ok = await openConfirmPopup({
    title: 'Xoá tiến độ đọc',
    message: `Bạn có chắc chắn muốn xoá mốc tiến độ ngày ${pr.ngayThucHien} ("${pr.moTa}")?`,
    confirmLabel: 'Xoá tiến độ'
  });
  if (!ok) return;

  const snapProg = [...state.bookProgress];
  const snapBooks = [...state.books];
  state.bookProgress = state.bookProgress.filter((x) => x.maTienDo !== pr.maTienDo);
  recalcBookStateLocal(pr.maSach, false);

  closeBookProgressModal();
  refreshViewsAfterBookMutation();

  setSyncStatus(1);
  const res = await callApi('deleteBookProgress', { maTienDo: pr.maTienDo }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.bookProgress = snapProg;
    state.books = snapBooks;
    refreshViewsAfterBookMutation();
    return;
  }
  if (res.book) {
    const bi = state.books.findIndex((x) => x.maSach === res.book.maSach);
    if (bi !== -1) state.books[bi] = res.book;
    refreshViewsAfterBookMutation();
  }
}

/* ==========================================================================
   BIND EVENTS TRANG KHO SÁCH
   ========================================================================== */

function bindBookEvents() {
  document.getElementById('btnBooksRefresh')?.addEventListener('click', () => triggerBooksLazyLoad(true));
  document.getElementById('btnAddBook')?.addEventListener('click', () => openBookModal(null));

  document.getElementById('booksTimelineYearFilter')?.addEventListener('change', (e) => {
    state.booksTimelineYear = e.target.value;
    renderBooksMonthlyTimelines();
  });

  document.querySelectorAll('[data-books-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.booksActiveTab = btn.dataset.booksTab;
      renderBooksPage();
    });
  });

  document.getElementById('booksSearchInput')?.addEventListener('input', (e) => {
    state.booksSearchQuery = e.target.value;
    renderBooksPage();
  });

  // Trang chi tiết sách
  document.getElementById('btnBackToBookshelf')?.addEventListener('click', () => {
    state.selectedBookId = null;
    renderBooksPage();
  });
  document.getElementById('btnEditDetailBook')?.addEventListener('click', () => {
    const book = state.books.find((b) => b.maSach === state.selectedBookId);
    if (book) openBookModal(book);
  });
  document.getElementById('btnDeleteDetailBook')?.addEventListener('click', () => {
    const book = state.books.find((b) => b.maSach === state.selectedBookId);
    if (book) confirmAndDeleteBook(book);
  });
  document.getElementById('btnAddBookProgress')?.addEventListener('click', () => {
    if (state.selectedBookId) openBookProgressModal(null, state.selectedBookId);
  });

  // Modal Sách & Cropper
  setupBookCropperEvents();
  document.getElementById('btnCloseBookModal')?.addEventListener('click', closeBookModal);
  document.getElementById('btnCancelBook')?.addEventListener('click', closeBookModal);
  document.getElementById('bookForm')?.addEventListener('submit', handleSaveBookSubmit);
  document.getElementById('btnDeleteBookInModal')?.addEventListener('click', () => {
    if (state.editingBook) confirmAndDeleteBook(state.editingBook);
  });

  // Modal Tiến độ đọc (bao gồm sự kiện chọn sách khi mở từ Lịch)
  document.getElementById('bpBookSelect')?.addEventListener('change', (e) => {
    const selectedId = e.target.value;
    document.getElementById('bpBookId').value = selectedId;
    const b = state.books.find((x) => x.maSach === selectedId);
    document.getElementById('bookProgressBookTag').textContent = b ? `📚 ${b.tenSach}` : '📚 Chọn sách';
  });
  document.getElementById('btnCloseBookProgressModal')?.addEventListener('click', closeBookProgressModal);
  document.getElementById('btnCancelBookProgress')?.addEventListener('click', closeBookProgressModal);
  document.getElementById('bookProgressForm')?.addEventListener('submit', handleSaveBookProgressSubmit);
  document.getElementById('btnDeleteBookProgress')?.addEventListener('click', () => {
    if (state.editingBookProgress) confirmAndDeleteBookProgress(state.editingBookProgress);
  });
}
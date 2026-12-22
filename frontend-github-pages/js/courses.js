/**
 * TRANG KHOÁ HỌC: Thư viện khoá học số 16:9, 2 Timeline thống kê tháng,
 * Crop ảnh bìa, Trang chi tiết + Timeline tiến độ học & tích hợp Lịch công việc
 */

state.courses = state.courses || [];
state.courseProgress = state.courseProgress || [];
state.coursesLoaded = false;
state.coursesLoading = false;
state.coursesLoadError = '';
state.coursesActiveTab = 'Đang học'; // 'Đang học' | 'Chưa học' | 'Đã học'
state.coursesSearchQuery = '';
state.coursesTimelineYear = String(getVietnamNow().getFullYear()); // 'ALL' hoặc năm hiện tại
state.selectedCourseId = null;
state.editingCourse = null;
state.editingCourseProgress = null;
state.cpModalBaseStatus = 'Chưa thực hiện';
state.cpModalSelectedStatus = 'Chưa thực hiện';

let coursesLoadPromise = null;

const COURSE_COVER_GRADIENTS = [
  'linear-gradient(135deg, #312e81 0%, #4f46e5 55%, #06b6d4 100%)',
  'linear-gradient(135deg, #0f172a 0%, #1d4ed8 55%, #38bdf8 100%)',
  'linear-gradient(135deg, #4c1d95 0%, #7c3aed 55%, #c084fc 100%)',
  'linear-gradient(135deg, #064e3b 0%, #0d9488 55%, #2dd4bf 100%)',
  'linear-gradient(135deg, #831843 0%, #db2777 55%, #fb7185 100%)',
  'linear-gradient(135deg, #7c2d12 0%, #d97706 55%, #fbbf24 100%)'
];

function getCourseFallbackGradient(maKhoaHoc) {
  let hash = 0;
  const str = String(maKhoaHoc || '');
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  return COURSE_COVER_GRADIENTS[hash % COURSE_COVER_GRADIENTS.length];
}

function getCourseProgressList(maKhoaHoc) {
  return state.courseProgress
    .filter((p) => p.maKhoaHoc === maKhoaHoc)
    .sort((a, b) => {
      const pa = parseTaskDMY(a.ngayThucHien), pb = parseTaskDMY(b.ngayThucHien);
      const ta = pa ? new Date(pa.y, pa.m - 1, pa.d).getTime() : 0;
      const tb = pb ? new Date(pb.y, pb.m - 1, pb.d).getTime() : 0;
      return ta - tb || a.maTienDo.localeCompare(b.maTienDo);
    });
}

function getCourseProgressForDate(dmy) {
  if (!state.coursesLoaded) return [];
  return state.courseProgress.filter((p) => p.ngayThucHien === dmy);
}

/**
 * Tính lại trạng thái khoá học cục bộ (khớp 100% logic Backend)
 */
function recalcCourseStateLocal(maKhoaHoc, justCompletedLastProgress = false) {
  const idx = state.courses.findIndex((c) => c.maKhoaHoc === maKhoaHoc);
  if (idx === -1) return;
  const course = state.courses[idx];
  const list = getCourseProgressList(maKhoaHoc);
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
    state.courses[idx] = { ...course, trangThaiHoc: 'Chưa học', ngayBatDau: '', ngayHoanThanh: '' };
  } else if (done.length === list.length) {
    const todayStr = formatDateDMY(getVietnamNow());
    state.courses[idx] = {
      ...course,
      trangThaiHoc: 'Đã học',
      ngayBatDau: getEarliest(done),
      ngayHoanThanh: justCompletedLastProgress || !course.ngayHoanThanh ? todayStr : course.ngayHoanThanh
    };
  } else {
    state.courses[idx] = {
      ...course,
      trangThaiHoc: 'Đang học',
      ngayBatDau: getEarliest(active),
      ngayHoanThanh: ''
    };
  }
}

/**
 * Lazy load Khoá học & Tiến độ song song (không chặn Lịch công việc, chống vòng lặp)
 */
function triggerCoursesLazyLoad(forceReload = false) {
  if (!forceReload && state.coursesLoaded) return Promise.resolve(true);
  if (coursesLoadPromise && !forceReload) return coursesLoadPromise;

  state.coursesLoading = true;
  state.coursesLoadError = '';
  setSyncStatus(1);

  coursesLoadPromise = callApi('getCoursesData', {}, false)
    .then((res) => {
      if (res && res.success) {
        state.courses = res.courses || [];
        state.courseProgress = res.courseProgress || [];
        state.coursesLoaded = true;
        state.coursesLoadError = '';
        return true;
      }
      state.coursesLoadError = (res && res.message) || 'Không thể tải dữ liệu Khoá học.';
      return false;
    })
    .finally(() => {
      state.coursesLoading = false;
      coursesLoadPromise = null;
      setSyncStatus(-1);

      if (state.activePage === 'calendar' && typeof updateCalendarCourseSlots === 'function') {
        updateCalendarCourseSlots();
      } else if (state.activePage === 'courses') {
        renderCoursesPage();
      }
    });

  if (state.activePage === 'courses' && !state.coursesLoaded) {
    renderCoursesPage();
  }

  return coursesLoadPromise;
}

/* ==========================================================================
   2 TIMELINE THEO THÁNG Ở ĐẦU TRANG KHOÁ HỌC
   ========================================================================== */

function populateCoursesTimelineYearSelect() {
  const sel = document.getElementById('coursesTimelineYearFilter');
  if (!sel) return;

  const currentYear = getVietnamNow().getFullYear();
  const years = new Set([currentYear]);

  state.courses.forEach((c) => {
    const p = parseTaskDMY(c.ngayHoanThanh);
    if (p && p.y) years.add(p.y);
  });
  state.courseProgress.forEach((pr) => {
    const p = parseTaskDMY(pr.ngayThucHien);
    if (p && p.y) years.add(p.y);
  });

  const sortedYears = Array.from(years).sort((a, b) => b - a);
  sel.innerHTML =
    sortedYears.map((y) => `<option value="${y}">Năm ${y}</option>`).join('') +
    `<option value="ALL">Tất cả các năm</option>`;

  if (state.coursesTimelineYear !== 'ALL' && !sortedYears.includes(Number(state.coursesTimelineYear))) {
    state.coursesTimelineYear = String(currentYear);
  }
  sel.value = state.coursesTimelineYear;
}

function buildCourseMonthlyTimelineColsHtml(counts, fillCls, nodeCls, unitLabel) {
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

function renderCoursesMonthlyTimelines() {
  populateCoursesTimelineYearSelect();
  const filterVal = state.coursesTimelineYear;
  const isAll = filterVal === 'ALL';
  const targetYear = Number(filterVal);

  const coursesPerMonth = Array(12).fill(0);
  const progressPerMonth = Array(12).fill(0);
  let totalCourses = 0, totalProg = 0;

  state.courses.forEach((c) => {
    if (c.trangThaiHoc !== 'Đã học' || !c.ngayHoanThanh) return;
    const p = parseTaskDMY(c.ngayHoanThanh);
    if (!p || p.m < 1 || p.m > 12) return;
    if (!isAll && p.y !== targetYear) return;
    coursesPerMonth[p.m - 1]++;
    totalCourses++;
  });

  state.courseProgress.forEach((pr) => {
    if (pr.trangThai !== 'Đã hoàn thành') return;
    const p = parseTaskDMY(pr.ngayThucHien);
    if (!p || p.m < 1 || p.m > 12) return;
    if (!isAll && p.y !== targetYear) return;
    progressPerMonth[p.m - 1]++;
    totalProg++;
  });

  const subEl = document.getElementById('coursesTimelineSubtitle');
  if (subEl) {
    subEl.textContent = isAll
      ? 'Tổng hợp toàn bộ các năm theo 12 tháng'
      : `Thống kê trong năm ${targetYear} qua 12 tháng`;
  }

  document.getElementById('tlCoursesTotalBadge').textContent = `${totalCourses} khoá`;
  document.getElementById('tlCourseProgressTotalBadge').textContent = `${totalProg} tiến độ`;

  document.getElementById('coursesCompletedTimeline').innerHTML =
    buildCourseMonthlyTimelineColsHtml(coursesPerMonth, 'btl-fill-indigo', 'node-indigo', 'khoá học');
  document.getElementById('courseProgressCompletedTimeline').innerHTML =
    buildCourseMonthlyTimelineColsHtml(progressPerMonth, 'btl-fill-cyan', 'node-cyan', 'tiến độ hoàn thành');
}

/* ==========================================================================
   RENDER THƯ VIỆN KHOÁ HỌC SỐ & TRANG CHI TIẾT KHOÁ HỌC
   ========================================================================== */

function buildCourseCoverHtml(course, showQuickActions = true) {
  const pillCls = course.trangThaiHoc === 'Đã học' ? 'csp-done' : course.trangThaiHoc === 'Đang học' ? 'csp-learning' : 'csp-waiting';
  const coverInner = course.hinhAnh
    ? `<img src="${escapeHtml(course.hinhAnh)}" alt="${escapeHtml(course.tenKhoaHoc)}" loading="lazy" />`
    : `<div class="course-fallback-cover" style="background:${getCourseFallbackGradient(course.maKhoaHoc)};">
         <span class="cfc-badge">DIGITAL COURSE</span>
         <div class="cfc-title">${escapeHtml(course.tenKhoaHoc)}</div>
       </div>`;

  return `
    <div class="course-cover-16-9">
      <span class="course-status-pill ${pillCls}">${escapeHtml(course.trangThaiHoc)}</span>
      ${coverInner}
      ${showQuickActions ? `
        <div class="course-quick-actions">
          <button type="button" class="book-qa-btn" data-qa-edit-course="${escapeHtml(course.maKhoaHoc)}" title="Sửa khoá học">✏️</button>
          <button type="button" class="book-qa-btn qa-del" data-qa-del-course="${escapeHtml(course.maKhoaHoc)}" title="Xoá khoá học">🗑️</button>
        </div>
      ` : ''}
    </div>
  `;
}

function buildCourseCardHtml(course) {
  const list = getCourseProgressList(course.maKhoaHoc);
  const doneCount = list.filter((p) => p.trangThai === 'Đã hoàn thành').length;
  const pct = list.length ? Math.round((doneCount / list.length) * 100) : 0;

  let dateHint = '';
  if (course.trangThaiHoc === 'Đã học' && course.ngayHoanThanh) {
    dateHint = `<span>Hoàn thành: ${escapeHtml(course.ngayHoanThanh)}</span>`;
  } else if (course.ngayBatDau) {
    dateHint = `<span>Bắt đầu: ${escapeHtml(course.ngayBatDau)}</span>`;
  }

  return `
    <div class="course-card" data-open-course="${escapeHtml(course.maKhoaHoc)}">
      ${buildCourseCoverHtml(course, true)}
      <div class="course-card-body">
        <div class="course-card-title" title="${escapeHtml(course.tenKhoaHoc)}">${escapeHtml(course.tenKhoaHoc)}</div>
        <div class="course-card-desc">${escapeHtml(course.moTa || 'Chưa có mô tả chi tiết cho khoá học này.')}</div>
        <div class="course-card-footer">
          <div class="course-progress-row">
            <span>Tiến độ: ${doneCount}/${list.length} mốc</span>
            <strong>${pct}%</strong>
          </div>
          <div class="course-progress-track">
            <div class="course-progress-fill" style="width:${pct}%"></div>
          </div>
          ${dateHint ? `<div class="course-card-dates">${dateHint}</div>` : ''}
        </div>
      </div>
    </div>
  `;
}

function renderCoursesPage() {
  const libView = document.getElementById('courseLibraryView');
  const detailView = document.getElementById('courseDetailView');
  if (!libView || !detailView) return;

  if (!state.coursesLoaded) {
    libView.classList.remove('hidden');
    detailView.classList.add('hidden');

    if (state.coursesLoadError) {
      document.getElementById('courseLibraryContainer').innerHTML = `
        <div class="events-empty-card">
          <p>${escapeHtml(state.coursesLoadError)}</p>
          <button type="button" class="btn-primary" style="margin-top:12px;" onclick="triggerCoursesLazyLoad(true)">Thử tải lại</button>
        </div>
      `;
      return;
    }

    document.getElementById('courseLibraryContainer').innerHTML = `
      <div class="event-page-skeleton">
        <div class="event-skel-bar" style="width:28%;height:22px;"></div>
        <div class="event-skel-bar" style="width:100%;height:120px;"></div>
      </div>
    `;
    if (!state.coursesLoading) triggerCoursesLazyLoad(false);
    return;
  }

  if (state.selectedCourseId) {
    const exists = state.courses.find((c) => c.maKhoaHoc === state.selectedCourseId);
    if (exists) {
      libView.classList.add('hidden');
      detailView.classList.remove('hidden');
      renderCourseDetailView(exists);
      return;
    }
    state.selectedCourseId = null;
  }

  libView.classList.remove('hidden');
  detailView.classList.add('hidden');

  renderCoursesMonthlyTimelines();

  const countLearning = state.courses.filter((c) => c.trangThaiHoc === 'Đang học').length;
  const countWaiting = state.courses.filter((c) => c.trangThaiHoc === 'Chưa học').length;
  const countDone = state.courses.filter((c) => c.trangThaiHoc === 'Đã học').length;

  document.getElementById('tabCountCourseLearning').textContent = countLearning;
  document.getElementById('tabCountCourseWaiting').textContent = countWaiting;
  document.getElementById('tabCountCourseDone').textContent = countDone;

  document.querySelectorAll('[data-courses-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.coursesTab === state.coursesActiveTab);
  });

  const q = (state.coursesSearchQuery || '').trim().toLowerCase();
  const filtered = state.courses.filter((c) => {
    if (c.trangThaiHoc !== state.coursesActiveTab) return false;
    if (!q) return true;
    return c.tenKhoaHoc.toLowerCase().includes(q) || (c.moTa || '').toLowerCase().includes(q);
  });

  const container = document.getElementById('courseLibraryContainer');
  if (!filtered.length) {
    container.innerHTML = `
      <div class="events-empty-card">
        Chưa có khoá học nào trong mục <strong>${escapeHtml(state.coursesActiveTab)}</strong>. Hãy bấm <strong>+ Thêm khoá học</strong> để xây dựng thư viện học tập nhé! 🎓
      </div>
    `;
    return;
  }

  // Tab "Đã học": gom nhóm theo Năm hoàn thành (năm mới nhất lên đầu)
  if (state.coursesActiveTab === 'Đã học') {
    const byYear = new Map();
    filtered.forEach((c) => {
      const p = parseTaskDMY(c.ngayHoanThanh);
      const yr = p ? p.y : 0;
      if (!byYear.has(yr)) byYear.set(yr, []);
      byYear.get(yr).push(c);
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
        <div class="course-year-group">
          <div class="course-year-header">
            <span class="course-year-title">🏅 Hoàn thành năm ${yr || 'Khác'}</span>
            <span class="course-year-count">${list.length} khoá học</span>
          </div>
          <div class="courses-grid">${list.map(buildCourseCardHtml).join('')}</div>
        </div>
      `;
    }).join('');
  } else {
    const label = state.coursesActiveTab === 'Đang học' ? '🚀 Khoá học đang theo học' : '🗂️ Khoá học đang chờ học';
    container.innerHTML = `
      <div class="course-year-group">
        <div class="course-year-header">
          <span class="course-year-title">${label}</span>
          <span class="course-year-count">${filtered.length} khoá học</span>
        </div>
        <div class="courses-grid">${filtered.map(buildCourseCardHtml).join('')}</div>
      </div>
    `;
  }

  container.querySelectorAll('[data-open-course]').forEach((card) => {
    card.addEventListener('click', () => {
      state.selectedCourseId = card.dataset.openCourse;
      renderCoursesPage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  container.querySelectorAll('[data-qa-edit-course]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const course = state.courses.find((x) => x.maKhoaHoc === btn.dataset.qaEditCourse);
      if (course) openCourseModal(course);
    });
  });

  container.querySelectorAll('[data-qa-del-course]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const course = state.courses.find((x) => x.maKhoaHoc === btn.dataset.qaDelCourse);
      if (course) confirmAndDeleteCourse(course);
    });
  });
}

function renderCourseDetailView(course) {
  const list = getCourseProgressList(course.maKhoaHoc);
  const total = list.length;
  const todo = list.filter((p) => p.trangThai === 'Chưa thực hiện').length;
  const doing = list.filter((p) => p.trangThai === 'Đang thực hiện').length;
  const done = list.filter((p) => p.trangThai === 'Đã hoàn thành').length;
  const donePct = total ? (done / total) * 100 : 0;
  const doingPct = total ? (doing / total) * 100 : 0;
  const todoPct = total ? (todo / total) * 100 : 0;

  document.getElementById('courseDetailHero').innerHTML = `
    <div class="cdh-cover-wrap">${buildCourseCoverHtml(course, false)}</div>
    <div class="bdh-info">
      <div class="bdh-title-row">
        <h2>${escapeHtml(course.tenKhoaHoc)}</h2>
      </div>
      ${course.moTa ? `<div class="cdh-desc">${escapeHtml(course.moTa)}</div>` : `<div class="cdh-desc" style="color:#94a3b8;">Chưa có mô tả chi tiết cho khoá học này.</div>`}

      <div class="bdh-dates-grid">
        <div class="bdh-date-chip">
          <span>Trạng thái</span>
          <strong>${escapeHtml(course.trangThaiHoc)}</strong>
        </div>
        <div class="bdh-date-chip">
          <span>Ngày bắt đầu</span>
          <strong>${escapeHtml(course.ngayBatDau || 'Chưa bắt đầu')}</strong>
        </div>
        <div class="bdh-date-chip">
          <span>Ngày hoàn thành</span>
          <strong>${escapeHtml(course.ngayHoanThanh || 'Chưa hoàn thành')}</strong>
        </div>
      </div>

      <div class="bdh-progress-wrap">
        <div class="wop-head" style="margin-bottom:6px;">
          <span class="wop-title">Tiến độ học tập tổng quan</span>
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

  const tlEl = document.getElementById('courseProgressTimelineContainer');
  if (!list.length) {
    tlEl.innerHTML = `
      <div class="events-empty-card" style="margin-left:-34px;">
        Chưa có kế hoạch hoặc tiến độ học nào cho khoá học này. Hãy bấm <strong>+ Thêm kế hoạch / tiến độ học</strong> để bắt đầu lộ trình nhé! 🚀
      </div>
    `;
    return;
  }

  tlEl.innerHTML = list.map((pr, idx) => {
    const pillCls = pr.trangThai === 'Đã hoàn thành' ? 'pill-done' : pr.trangThai === 'Đang thực hiện' ? 'pill-doing' : 'pill-todo';
    return `
      <div class="rt-item ${getStatusClass(pr.trangThai)}" data-cp-id="${escapeHtml(pr.maTienDo)}"
           title="Click để sửa • Chuột phải để đổi nhanh trạng thái học">
        <div class="rt-node">${getStatusIconSvg(pr.trangThai)}</div>
        <div class="rt-content">
          <div class="rt-top-meta">
            <span class="rt-date-badge">📅 ${escapeHtml(pr.ngayThucHien)}</span>
            <span class="stat-pill ${pillCls}">${escapeHtml(pr.trangThai)}</span>
            <span style="font-size:11px;color:#94a3b8;font-weight:700;">Buổi #${idx + 1}</span>
          </div>
          <div class="rt-desc">${escapeHtml(pr.moTa)}</div>
        </div>
        <div class="rt-actions">
          <button type="button" class="ev-action-btn" data-cp-edit="${escapeHtml(pr.maTienDo)}">Sửa</button>
          <button type="button" class="ev-action-btn ev-btn-del" data-cp-del="${escapeHtml(pr.maTienDo)}">Xoá</button>
        </div>
      </div>
    `;
  }).join('');

  tlEl.querySelectorAll('[data-cp-id]').forEach((item) => {
    item.addEventListener('click', () => {
      const pr = state.courseProgress.find((x) => x.maTienDo === item.dataset.cpId);
      if (pr) openCourseProgressModal(pr, course.maKhoaHoc);
    });
    item.addEventListener('contextmenu', (e) => {
      const pr = state.courseProgress.find((x) => x.maTienDo === item.dataset.cpId);
      if (pr) openCourseProgressContextMenu(e, pr);
    });
  });

  tlEl.querySelectorAll('[data-cp-edit]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pr = state.courseProgress.find((x) => x.maTienDo === btn.dataset.cpEdit);
      if (pr) openCourseProgressModal(pr, course.maKhoaHoc);
    });
  });

  tlEl.querySelectorAll('[data-cp-del]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pr = state.courseProgress.find((x) => x.maTienDo === btn.dataset.cpDel);
      if (pr) confirmAndDeleteCourseProgress(pr);
    });
  });
}

/* ==========================================================================
   MENU CHUỘT PHẢI & KÉO THẢ ĐỔI NGÀY TIẾN ĐỘ HỌC (KHOÁ HỌC & LỊCH)
   ========================================================================== */

function openCourseProgressContextMenu(event, progressItem) {
  event.preventDefault();
  event.stopPropagation();
  if (typeof closeTaskContextMenu === 'function') closeTaskContextMenu();

  const allStatuses = ['Chưa thực hiện', 'Đang thực hiện', 'Đã hoàn thành'];
  const allowed = STATUS_TRANSITIONS[progressItem.trangThai] || allStatuses;

  const menu = document.createElement('div');
  menu.className = 'task-context-menu';
  menu.innerHTML = `
    <div class="ctx-header">Đổi nhanh trạng thái học</div>
    ${allStatuses.map((st) => {
      const isCurrent = progressItem.trangThai === st;
      const isAllowed = allowed.includes(st);
      return `<button type="button" class="ctx-item ${isCurrent ? 'is-current' : ''}" data-ctx-cp-status="${st}" ${!isAllowed || isCurrent ? 'disabled' : ''}>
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

  menu.querySelectorAll('[data-ctx-cp-status]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextStatus = btn.dataset.ctxCpStatus;
      if (typeof closeTaskContextMenu === 'function') closeTaskContextMenu();
      quickUpdateCourseProgressStatus(progressItem, nextStatus);
    });
  });
}

async function quickUpdateCourseProgressStatus(pr, nextStatus) {
  if (pr.trangThai === nextStatus) return;
  const snapProg = state.courseProgress.map((x) => ({ ...x }));
  const snapCourses = state.courses.map((x) => ({ ...x }));
  const idx = state.courseProgress.findIndex((x) => x.maTienDo === pr.maTienDo);
  if (idx === -1) return;

  const justDone = pr.trangThai !== 'Đã hoàn thành' && nextStatus === 'Đã hoàn thành';
  state.courseProgress[idx] = { ...state.courseProgress[idx], trangThai: nextStatus };
  recalcCourseStateLocal(pr.maKhoaHoc, justDone);
  refreshViewsAfterCourseMutation();

  setSyncStatus(1);
  const res = await callApi('saveCourseProgress', {
    isEdit: true,
    maTienDo: pr.maTienDo,
    maKhoaHoc: pr.maKhoaHoc,
    ngayThucHien: pr.ngayThucHien,
    moTa: pr.moTa,
    trangThai: nextStatus
  }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.courseProgress = snapProg;
    state.courses = snapCourses;
    refreshViewsAfterCourseMutation();
    return;
  }
  if (res.progress) {
    const i = state.courseProgress.findIndex((x) => x.maTienDo === pr.maTienDo);
    if (i !== -1) state.courseProgress[i] = res.progress;
  }
  if (res.course) {
    const ci = state.courses.findIndex((x) => x.maKhoaHoc === res.course.maKhoaHoc);
    if (ci !== -1) state.courses[ci] = res.course;
  }
  refreshViewsAfterCourseMutation();
}

async function moveCourseProgressToDate(maTienDo, newDateDMY) {
  const idx = state.courseProgress.findIndex((x) => x.maTienDo === maTienDo);
  if (idx === -1) return;

  const pr = state.courseProgress[idx];
  if (!newDateDMY || pr.ngayThucHien === newDateDMY) return;

  const snapProg = state.courseProgress.map((x) => ({ ...x }));
  const snapCourses = state.courses.map((x) => ({ ...x }));

  state.courseProgress[idx] = { ...pr, ngayThucHien: newDateDMY };
  recalcCourseStateLocal(pr.maKhoaHoc, false);
  refreshViewsAfterCourseMutation();

  setSyncStatus(1);
  const res = await callApi('saveCourseProgress', {
    isEdit: true,
    maTienDo: pr.maTienDo,
    maKhoaHoc: pr.maKhoaHoc,
    ngayThucHien: newDateDMY,
    moTa: pr.moTa,
    trangThai: pr.trangThai
  }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.courseProgress = snapProg;
    state.courses = snapCourses;
    refreshViewsAfterCourseMutation();
    return;
  }
  if (res.progress) {
    const i = state.courseProgress.findIndex((x) => x.maTienDo === maTienDo);
    if (i !== -1) state.courseProgress[i] = res.progress;
  }
  if (res.course) {
    const ci = state.courses.findIndex((x) => x.maKhoaHoc === res.course.maKhoaHoc);
    if (ci !== -1) state.courses[ci] = res.course;
  }
  refreshViewsAfterCourseMutation();
}

function refreshViewsAfterCourseMutation() {
  if (state.activePage === 'courses') {
    renderCoursesPage();
  } else if (state.activePage === 'calendar') {
    if (typeof updateCalendarCourseSlots === 'function') updateCalendarCourseSlots();
    else renderCalendarPage();
  }
}

/* ==========================================================================
   CÔNG CỤ CROP ẢNH BÌA KHOÁ HỌC (CANVAS 16:9, KÉO + ZOOM, XUẤT JPEG NÉN)
   ========================================================================== */

const courseCropper = {
  img: null,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  dragging: false,
  lastX: 0,
  lastY: 0,
  mode: 'keep' // 'keep' | 'replace' | 'remove'
};

function drawCourseCropCanvas() {
  const canvas = document.getElementById('courseCropCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const placeholder = document.getElementById('courseCoverPlaceholder');
  if (!courseCropper.img) {
    placeholder?.classList.remove('hidden');
    return;
  }
  placeholder?.classList.add('hidden');

  const iw = courseCropper.img.naturalWidth || courseCropper.img.width;
  const ih = courseCropper.img.naturalHeight || courseCropper.img.height;
  const baseScale = Math.max(canvas.width / iw, canvas.height / ih);
  const scale = baseScale * courseCropper.zoom;

  const dw = iw * scale;
  const dh = ih * scale;

  const maxX = Math.max(0, (dw - canvas.width) / 2);
  const maxY = Math.max(0, (dh - canvas.height) / 2);
  courseCropper.offsetX = Math.max(-maxX, Math.min(maxX, courseCropper.offsetX));
  courseCropper.offsetY = Math.max(-maxY, Math.min(maxY, courseCropper.offsetY));

  const x = (canvas.width - dw) / 2 + courseCropper.offsetX;
  const y = (canvas.height - dh) / 2 + courseCropper.offsetY;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(courseCropper.img, x, y, dw, dh);
}

function exportCroppedCourseCoverBase64() {
  if (!courseCropper.img || courseCropper.mode !== 'replace') return '';
  const out = document.createElement('canvas');
  out.width = 640;
  out.height = 360;
  const ctx = out.getContext('2d');

  const preview = document.getElementById('courseCropCanvas');
  const ratio = out.width / preview.width;
  const iw = courseCropper.img.naturalWidth || courseCropper.img.width;
  const ih = courseCropper.img.naturalHeight || courseCropper.img.height;
  const baseScale = Math.max(out.width / iw, out.height / ih);
  const scale = baseScale * courseCropper.zoom;
  const dw = iw * scale;
  const dh = ih * scale;
  const x = (out.width - dw) / 2 + courseCropper.offsetX * ratio;
  const y = (out.height - dh) / 2 + courseCropper.offsetY * ratio;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(courseCropper.img, x, y, dw, dh);
  return out.toDataURL('image/jpeg', 0.85);
}

function setupCourseCropperEvents() {
  const canvas = document.getElementById('courseCropCanvas');
  const fileInput = document.getElementById('courseImageFileInput');
  const zoomInput = document.getElementById('courseCropZoom');
  if (!canvas || !fileInput || !zoomInput) return;

  document.getElementById('btnChooseCourseImage')?.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        courseCropper.img = img;
        courseCropper.zoom = 1;
        courseCropper.offsetX = 0;
        courseCropper.offsetY = 0;
        courseCropper.mode = 'replace';
        zoomInput.value = '1';
        document.getElementById('courseCropControls')?.classList.remove('hidden');
        document.getElementById('btnRemoveCourseImage')?.classList.remove('hidden');
        drawCourseCropCanvas();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    fileInput.value = '';
  });

  document.getElementById('btnRemoveCourseImage')?.addEventListener('click', () => {
    courseCropper.img = null;
    courseCropper.mode = 'remove';
    document.getElementById('courseCropControls')?.classList.add('hidden');
    document.getElementById('btnRemoveCourseImage')?.classList.add('hidden');
    drawCourseCropCanvas();
  });

  zoomInput.addEventListener('input', () => {
    courseCropper.zoom = parseFloat(zoomInput.value) || 1;
    drawCourseCropCanvas();
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!courseCropper.img || courseCropper.mode !== 'replace') return;
    courseCropper.dragging = true;
    courseCropper.lastX = e.clientX;
    courseCropper.lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!courseCropper.dragging) return;
    courseCropper.offsetX += e.clientX - courseCropper.lastX;
    courseCropper.offsetY += e.clientY - courseCropper.lastY;
    courseCropper.lastX = e.clientX;
    courseCropper.lastY = e.clientY;
    drawCourseCropCanvas();
  });

  const endDrag = () => { courseCropper.dragging = false; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
}

/* ==========================================================================
   MODAL THÊM / SỬA / XOÁ KHOÁ HỌC
   ========================================================================== */

function openCourseModal(course = null) {
  state.editingCourse = course;
  document.getElementById('courseModalError').classList.add('hidden');

  const isEdit = Boolean(course);
  const code = isEdit ? course.maKhoaHoc : generatePreviewCode('KH');

  document.getElementById('courseModalTitle').textContent = isEdit ? 'Chỉnh sửa khoá học' : 'Thêm khoá học mới';
  document.getElementById('courseCode').value = code;
  document.getElementById('courseCodeBadge').textContent = code;
  document.getElementById('courseTitleInput').value = isEdit ? course.tenKhoaHoc : '';
  document.getElementById('courseDescInput').value = isEdit ? (course.moTa || '') : '';
  document.getElementById('btnDeleteCourseInModal').classList.toggle('hidden', !isEdit);

  courseCropper.img = null;
  courseCropper.zoom = 1;
  courseCropper.offsetX = 0;
  courseCropper.offsetY = 0;
  courseCropper.mode = 'keep';
  document.getElementById('courseCropControls').classList.add('hidden');

  if (isEdit && course.hinhAnh) {
    document.getElementById('btnRemoveCourseImage').classList.remove('hidden');
    const previewImg = new Image();
    previewImg.onload = () => {
      if (courseCropper.mode === 'keep') {
        courseCropper.img = previewImg;
        drawCourseCropCanvas();
      }
    };
    previewImg.src = course.hinhAnh;
  } else {
    document.getElementById('btnRemoveCourseImage').classList.add('hidden');
    drawCourseCropCanvas();
  }

  document.getElementById('courseModal').classList.remove('hidden');
  setTimeout(() => document.getElementById('courseTitleInput').focus(), 40);
}

function closeCourseModal() {
  document.getElementById('courseModal').classList.add('hidden');
}

async function handleSaveCourseSubmit(e) {
  e.preventDefault();
  const errEl = document.getElementById('courseModalError');
  errEl.classList.add('hidden');

  const isEdit = Boolean(state.editingCourse);
  const maKhoaHoc = isEdit ? state.editingCourse.maKhoaHoc : generatePreviewCode('KH');
  const tenKhoaHoc = document.getElementById('courseTitleInput').value.trim();
  const moTa = document.getElementById('courseDescInput').value.trim();

  if (!tenKhoaHoc) {
    errEl.textContent = 'Vui lòng nhập Tên khoá học.';
    errEl.classList.remove('hidden');
    return;
  }

  const imageBase64 = courseCropper.mode === 'replace' ? exportCroppedCourseCoverBase64() : '';
  const removeImage = courseCropper.mode === 'remove';

  closeCourseModal();

  const res = await callApi(
    'saveCourse',
    { isEdit, maKhoaHoc, tenKhoaHoc, moTa, imageBase64, removeImage },
    true,
    imageBase64 ? 'Đang tải ảnh bìa lên Google Drive & lưu khoá học...' : 'Đang lưu thông tin khoá học...'
  );

  if (!res || !res.success) {
    alert((res && res.message) || 'Không thể lưu khoá học. Vui lòng thử lại.');
    return;
  }

  if (res.course) {
    if (isEdit) {
      const idx = state.courses.findIndex((c) => c.maKhoaHoc === res.course.maKhoaHoc);
      if (idx !== -1) state.courses[idx] = res.course;
    } else {
      state.courses.push(res.course);
      state.coursesLoaded = true;
      state.coursesActiveTab = 'Chưa học';
    }
  }
  refreshViewsAfterCourseMutation();
}

async function confirmAndDeleteCourse(course) {
  const progCount = getCourseProgressList(course.maKhoaHoc).length;
  const ok = await openConfirmPopup({
    title: 'Xoá khoá học',
    message: `Bạn có chắc chắn muốn xoá khoá học "${course.tenKhoaHoc}"? Toàn bộ ${progCount} mốc tiến độ học liên quan trong KhoaHoc_TienDo và ảnh bìa trên Drive cũng sẽ bị xoá vĩnh viễn.`,
    confirmLabel: 'Xoá khoá học & tiến độ'
  });
  if (!ok) return;

  const snapCourses = [...state.courses];
  const snapProg = [...state.courseProgress];
  state.courses = state.courses.filter((c) => c.maKhoaHoc !== course.maKhoaHoc);
  state.courseProgress = state.courseProgress.filter((p) => p.maKhoaHoc !== course.maKhoaHoc);
  if (state.selectedCourseId === course.maKhoaHoc) state.selectedCourseId = null;

  closeCourseModal();
  refreshViewsAfterCourseMutation();

  setSyncStatus(1);
  const res = await callApi('deleteCourse', { maKhoaHoc: course.maKhoaHoc }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.courses = snapCourses;
    state.courseProgress = snapProg;
    refreshViewsAfterCourseMutation();
  }
}

/* ==========================================================================
   MODAL THÊM / SỬA / XOÁ TIẾN ĐỘ HỌC (HỖ TRỢ CHỌN KHOÁ HỌC TỪ LỊCH)
   ========================================================================== */

function renderCpStatusButtons() {
  const all = ['Chưa thực hiện', 'Đang thực hiện', 'Đã hoàn thành'];
  const allowed = STATUS_TRANSITIONS[state.cpModalBaseStatus] || all;
  const c = document.getElementById('cpStatusButtonsGroup');
  c.innerHTML = all.map((st) => `
    <button type="button" class="status-option-btn ${
      state.cpModalSelectedStatus === st
        ? (st === 'Chưa thực hiện' ? 'active-todo' : st === 'Đang thực hiện' ? 'active-doing' : 'active-done')
        : ''
    }" data-cp-status-val="${st}" ${!allowed.includes(st) ? 'disabled' : ''}>${st}</button>
  `).join('');

  c.querySelectorAll('[data-cp-status-val]').forEach((b) => {
    b.addEventListener('click', () => {
      state.cpModalSelectedStatus = b.dataset.cpStatusVal;
      if (!state.editingCourseProgress) {
        state.cpModalBaseStatus = b.dataset.cpStatusVal === 'Đã hoàn thành' ? 'Đang thực hiện' : 'Chưa thực hiện';
      }
      renderCpStatusButtons();
    });
  });

  document.getElementById('cpStatusRuleHint').textContent =
    state.cpModalBaseStatus === 'Chưa thực hiện'
      ? 'Có thể chuyển sang "Đang thực hiện".'
      : state.cpModalBaseStatus === 'Đang thực hiện'
        ? 'Có thể chuyển sang "Đã hoàn thành" hoặc "Chưa thực hiện".'
        : 'Chỉ có thể chuyển về "Đang thực hiện".';
}

function openCourseProgressModal(progress = null, maKhoaHoc = '', defaultDateDMY = '') {
  const selectGroup = document.getElementById('cpCourseSelectGroup');
  const selectEl = document.getElementById('cpCourseSelect');
  const saveBtn = document.getElementById('btnSaveCourseProgress');
  const errEl = document.getElementById('cpModalError');

  state.editingCourseProgress = progress;
  errEl.classList.add('hidden');
  if (saveBtn) saveBtn.disabled = false;

  const isEdit = Boolean(progress);
  const isPickCourseMode = !isEdit && !maKhoaHoc;

  let resolvedCourse = null;

  if (isPickCourseMode) {
    const learningCourses = state.courses
      .filter((c) => c.trangThaiHoc === 'Đang học')
      .sort((a, b) => a.tenKhoaHoc.localeCompare(b.tenKhoaHoc, 'vi'));
    const waitingCourses = state.courses
      .filter((c) => c.trangThaiHoc === 'Chưa học')
      .sort((a, b) => a.tenKhoaHoc.localeCompare(b.tenKhoaHoc, 'vi'));

    const eligible = [...learningCourses, ...waitingCourses];
    selectGroup?.classList.remove('hidden');

    if (!eligible.length) {
      if (selectEl) {
        selectEl.innerHTML = `<option value="">-- Không có khoá Đang học / Chưa học --</option>`;
        selectEl.disabled = true;
      }
      document.getElementById('cpCourseId').value = '';
      document.getElementById('courseProgressCourseTag').textContent = '🎓 Chưa có khoá học khả dụng';
      errEl.textContent = 'Hiện chưa có khoá học nào ở trạng thái "Đang học" hoặc "Chưa học". Hãy thêm khoá học mới trước nhé.';
      errEl.classList.remove('hidden');
      if (saveBtn) saveBtn.disabled = true;
    } else {
      let optsHtml = '';
      if (learningCourses.length) {
        optsHtml += `<optgroup label="🚀 Khoá đang học (${learningCourses.length})">` +
          learningCourses.map((c) => `<option value="${escapeHtml(c.maKhoaHoc)}">${escapeHtml(c.tenKhoaHoc)}</option>`).join('') +
          `</optgroup>`;
      }
      if (waitingCourses.length) {
        optsHtml += `<optgroup label="🗂️ Khoá chờ học (${waitingCourses.length})">` +
          waitingCourses.map((c) => `<option value="${escapeHtml(c.maKhoaHoc)}">${escapeHtml(c.tenKhoaHoc)}</option>`).join('') +
          `</optgroup>`;
      }
      if (selectEl) {
        selectEl.disabled = false;
        selectEl.innerHTML = optsHtml;
        selectEl.value = eligible[0].maKhoaHoc;
      }
      resolvedCourse = eligible[0];
      document.getElementById('cpCourseId').value = resolvedCourse.maKhoaHoc;
      document.getElementById('courseProgressCourseTag').textContent = `🎓 ${resolvedCourse.tenKhoaHoc}`;
    }
  } else {
    const targetCourseId = isEdit ? progress.maKhoaHoc : maKhoaHoc;
    resolvedCourse = state.courses.find((c) => c.maKhoaHoc === targetCourseId);
    if (!resolvedCourse) return;

    selectGroup?.classList.add('hidden');
    document.getElementById('cpCourseId').value = resolvedCourse.maKhoaHoc;
    document.getElementById('courseProgressCourseTag').textContent = `🎓 ${resolvedCourse.tenKhoaHoc}`;
  }

  document.getElementById('courseProgressModalTitle').textContent = isEdit ? 'Chỉnh sửa tiến độ học' : 'Thêm kế hoạch / tiến độ học';
  document.getElementById('cpCode').value = isEdit ? progress.maTienDo : generatePreviewCode('TD');
  document.getElementById('cpDate').value = dmyToIso(isEdit ? progress.ngayThucHien : (defaultDateDMY || formatDateDMY(getVietnamNow())));
  document.getElementById('cpDesc').value = isEdit ? progress.moTa : '';

  state.cpModalBaseStatus = isEdit ? progress.trangThai : 'Chưa thực hiện';
  state.cpModalSelectedStatus = isEdit ? progress.trangThai : 'Chưa thực hiện';
  renderCpStatusButtons();

  document.getElementById('btnDeleteCourseProgress').classList.toggle('hidden', !isEdit);
  document.getElementById('courseProgressModal').classList.remove('hidden');
  setTimeout(() => document.getElementById('cpDesc').focus(), 40);
}

function closeCourseProgressModal() {
  document.getElementById('courseProgressModal').classList.add('hidden');
}

async function handleSaveCourseProgressSubmit(e) {
  e.preventDefault();
  const errEl = document.getElementById('cpModalError');
  errEl.classList.add('hidden');

  const isEdit = Boolean(state.editingCourseProgress);
  const maTienDo = isEdit ? state.editingCourseProgress.maTienDo : generatePreviewCode('TD');
  const maKhoaHoc = document.getElementById('cpCourseId').value.trim();
  const ngayThucHien = isoToDmy(document.getElementById('cpDate').value);
  const moTa = document.getElementById('cpDesc').value.trim();
  const trangThai = state.cpModalSelectedStatus;

  if (!maKhoaHoc) {
    errEl.textContent = 'Vui lòng chọn một khoá học.';
    errEl.classList.remove('hidden');
    return;
  }
  if (!ngayThucHien || !moTa) {
    errEl.textContent = 'Vui lòng nhập đầy đủ Ngày thực hiện và Mô tả.';
    errEl.classList.remove('hidden');
    return;
  }

  const snapProg = state.courseProgress.map((x) => ({ ...x }));
  const snapCourses = state.courses.map((x) => ({ ...x }));
  const prevStatus = isEdit ? state.editingCourseProgress.trangThai : '';
  const justDone = prevStatus !== 'Đã hoàn thành' && trangThai === 'Đã hoàn thành';

  const opt = { maTienDo, maKhoaHoc, ngayThucHien, moTa, trangThai };
  if (isEdit) {
    const idx = state.courseProgress.findIndex((x) => x.maTienDo === maTienDo);
    if (idx !== -1) state.courseProgress[idx] = opt;
  } else {
    state.courseProgress.push(opt);
  }
  recalcCourseStateLocal(maKhoaHoc, justDone);

  closeCourseProgressModal();
  refreshViewsAfterCourseMutation();

  setSyncStatus(1);
  const res = await callApi('saveCourseProgress', { isEdit, maTienDo, maKhoaHoc, ngayThucHien, moTa, trangThai }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.courseProgress = snapProg;
    state.courses = snapCourses;
    refreshViewsAfterCourseMutation();
    return;
  }
  if (res.progress) {
    const idx = state.courseProgress.findIndex((x) => x.maTienDo === maTienDo);
    if (idx !== -1) state.courseProgress[idx] = res.progress;
  }
  if (res.course) {
    const ci = state.courses.findIndex((x) => x.maKhoaHoc === res.course.maKhoaHoc);
    if (ci !== -1) state.courses[ci] = res.course;
  }
  refreshViewsAfterCourseMutation();
}

async function confirmAndDeleteCourseProgress(pr) {
  const ok = await openConfirmPopup({
    title: 'Xoá tiến độ học',
    message: `Bạn có chắc chắn muốn xoá mốc tiến độ ngày ${pr.ngayThucHien} ("${pr.moTa}")?`,
    confirmLabel: 'Xoá tiến độ'
  });
  if (!ok) return;

  const snapProg = [...state.courseProgress];
  const snapCourses = [...state.courses];
  state.courseProgress = state.courseProgress.filter((x) => x.maTienDo !== pr.maTienDo);
  recalcCourseStateLocal(pr.maKhoaHoc, false);

  closeCourseProgressModal();
  refreshViewsAfterCourseMutation();

  setSyncStatus(1);
  const res = await callApi('deleteCourseProgress', { maTienDo: pr.maTienDo }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.courseProgress = snapProg;
    state.courses = snapCourses;
    refreshViewsAfterCourseMutation();
    return;
  }
  if (res.course) {
    const ci = state.courses.findIndex((x) => x.maKhoaHoc === res.course.maKhoaHoc);
    if (ci !== -1) state.courses[ci] = res.course;
    refreshViewsAfterCourseMutation();
  }
}

/* ==========================================================================
   BIND EVENTS TRANG KHOÁ HỌC
   ========================================================================== */

function bindCourseEvents() {
  document.getElementById('btnCoursesRefresh')?.addEventListener('click', () => triggerCoursesLazyLoad(true));
  document.getElementById('btnAddCourse')?.addEventListener('click', () => openCourseModal(null));

  document.getElementById('coursesTimelineYearFilter')?.addEventListener('change', (e) => {
    state.coursesTimelineYear = e.target.value;
    renderCoursesMonthlyTimelines();
  });

  document.querySelectorAll('[data-courses-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.coursesActiveTab = btn.dataset.coursesTab;
      renderCoursesPage();
    });
  });

  document.getElementById('coursesSearchInput')?.addEventListener('input', (e) => {
    state.coursesSearchQuery = e.target.value;
    renderCoursesPage();
  });

  // Trang chi tiết khoá học
  document.getElementById('btnBackToCourseLibrary')?.addEventListener('click', () => {
    state.selectedCourseId = null;
    renderCoursesPage();
  });
  document.getElementById('btnEditDetailCourse')?.addEventListener('click', () => {
    const course = state.courses.find((c) => c.maKhoaHoc === state.selectedCourseId);
    if (course) openCourseModal(course);
  });
  document.getElementById('btnDeleteDetailCourse')?.addEventListener('click', () => {
    const course = state.courses.find((c) => c.maKhoaHoc === state.selectedCourseId);
    if (course) confirmAndDeleteCourse(course);
  });
  document.getElementById('btnAddCourseProgress')?.addEventListener('click', () => {
    if (state.selectedCourseId) openCourseProgressModal(null, state.selectedCourseId);
  });

  // Modal Khoá học & Cropper
  setupCourseCropperEvents();
  document.getElementById('btnCloseCourseModal')?.addEventListener('click', closeCourseModal);
  document.getElementById('btnCancelCourse')?.addEventListener('click', closeCourseModal);
  document.getElementById('courseForm')?.addEventListener('submit', handleSaveCourseSubmit);
  document.getElementById('btnDeleteCourseInModal')?.addEventListener('click', () => {
    if (state.editingCourse) confirmAndDeleteCourse(state.editingCourse);
  });

  // Modal Tiến độ học (bao gồm chọn khoá học khi mở từ Lịch)
  document.getElementById('cpCourseSelect')?.addEventListener('change', (e) => {
    const selectedId = e.target.value;
    document.getElementById('cpCourseId').value = selectedId;
    const c = state.courses.find((x) => x.maKhoaHoc === selectedId);
    document.getElementById('courseProgressCourseTag').textContent = c ? `🎓 ${c.tenKhoaHoc}` : '🎓 Chọn khoá học';
  });
  document.getElementById('btnCloseCourseProgressModal')?.addEventListener('click', closeCourseProgressModal);
  document.getElementById('btnCancelCourseProgress')?.addEventListener('click', closeCourseProgressModal);
  document.getElementById('courseProgressForm')?.addEventListener('submit', handleSaveCourseProgressSubmit);
  document.getElementById('btnDeleteCourseProgress')?.addEventListener('click', () => {
    if (state.editingCourseProgress) confirmAndDeleteCourseProgress(state.editingCourseProgress);
  });
}
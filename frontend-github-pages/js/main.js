async function switchPage(page) {
  state.activePage = page;
  if (page === 'books') state.selectedBookId = null;
  if (page === 'courses') state.selectedCourseId = null;
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.page === page));
  if (typeof window.syncMobileMoreNavState === 'function') {
    window.syncMobileMoreNavState(page);
  }
  ['goals', 'calendar', 'events', 'books', 'courses', 'travel', 'health', 'stats', 'groups'].forEach((p) => {
    const el = document.getElementById('page' + p.charAt(0).toUpperCase() + p.slice(1));
    if (el) el.classList.toggle('hidden', page !== p);
  });
  await renderCurrentPage();
}

async function renderCurrentPage() {
  if (state.activePage === 'goals') {
    await ensureYearLoaded(state.goalsYear);
    renderGoalsPage();
  } else if (state.activePage === 'calendar') {
    await ensureYearLoaded(state.anchorDate.getFullYear());
    renderCalendarPage();
  } else if (state.activePage === 'events') {
    renderEventsPage();
  } else if (state.activePage === 'books') {
    renderBooksPage();
  } else if (state.activePage === 'courses') {
    renderCoursesPage();
  } else if (state.activePage === 'travel') {
    renderTravelPage();
  } else if (state.activePage === 'health') {
    await renderHealthPage();
  } else if (state.activePage === 'stats') {
    await ensureYearLoaded(state.heatmapYear);
    renderStatsPage();
  } else if (state.activePage === 'groups') {
    renderGroupsPage();
  }
}

async function initMyPlanApp() {
  if (window.__MYPLAN_APP_INITIALIZED__) return;
  window.__MYPLAN_APP_INITIALIZED__ = true;

  updateLiveClock();
  updateLoginYearProgress();

  setInterval(() => {
    updateLiveClock();
    updateLoginYearProgress();
  }, 60000);

  setInterval(() => {
    checkNewDayWelcomePopup();
  }, 60 * 60 * 1000);

  setInterval(() => {
    if (localStorage.getItem(APP_CONFIG.STORAGE_KEYS.SESSION_TOKEN) && state.user) {
      callApi('verifySession', {}, false);
    }
  }, 20 * 60 * 1000);

  initPieMonthOptions();
  initGoalMonthAndYearOptions();

  document.getElementById('btnConfirmCancel')?.addEventListener('click', () => closeConfirmPopup(false));
  document.getElementById('btnConfirmAccept')?.addEventListener('click', () => closeConfirmPopup(true));
  document.getElementById('btnToggleSidebar')?.addEventListener('click', () => document.getElementById('leftSidebar')?.classList.toggle('collapsed'));
  document.getElementById('brandHome')?.addEventListener('click', () => switchPage('calendar'));
  document.querySelectorAll('.nav-item').forEach((btn) => btn.addEventListener('click', () => switchPage(btn.dataset.page)));

  bindAuthEvents();
  bindGoalEvents();
  bindCalendarEvents();
  bindEventEvents();
  bindBookEvents();
  bindCourseEvents();
  bindTravelEvents();
  bindHealthEvents();
  bindStatsEvents();
  bindGroupEvents();

  prefillRememberedCredentials();
  window.addEventListener('session-expired', showLoginScreen);

  if (localStorage.getItem(APP_CONFIG.STORAGE_KEYS.SESSION_TOKEN)) {
    // Kích hoạt lazy load song song cho Sự kiện, Kho sách, Khoá học & Du lịch
    if (typeof triggerEventsLazyLoad === 'function') triggerEventsLazyLoad(false);
    if (typeof triggerBooksLazyLoad === 'function') triggerBooksLazyLoad(false);
    if (typeof triggerCoursesLazyLoad === 'function') triggerCoursesLazyLoad(false);
    if (typeof triggerTravelLazyLoad === 'function') triggerTravelLazyLoad(false);

    const res = await callApi('getInitData', { year: getVietnamNow().getFullYear() }, true, 'Đang tải kế hoạch năm hiện tại...');
    if (res && res.success) {
      enterWorkspace(res, false);
      return;
    }
  }
  showLoginScreen();
}

if (window.__PARTIALS_READY__) {
  initMyPlanApp();
} else {
  window.addEventListener('app-partials-ready', initMyPlanApp);
}
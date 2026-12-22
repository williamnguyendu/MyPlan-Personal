/**
 * Nạp các mảnh HTML (partials) vào index.html
 * Hoạt động tốt trên GitHub Pages & Live Preview (không cần build tool)
 */
const PARTIAL_INCLUDES = [
  { id: 'slot-login', url: 'frontend-github-pages/partials/auth/login.html' },
  { id: 'slot-topbar', url: 'frontend-github-pages/partials/layout/topbar.html' },
  { id: 'slot-sidebar', url: 'frontend-github-pages/partials/layout/sidebar.html' },
  { id: 'slot-page-goals', url: 'frontend-github-pages/partials/pages/goals.html' },
  { id: 'slot-page-calendar', url: 'frontend-github-pages/partials/pages/calendar.html' },
  { id: 'slot-page-events', url: 'frontend-github-pages/partials/pages/events.html' },
  { id: 'slot-page-books', url: 'frontend-github-pages/partials/pages/books.html' },
  { id: 'slot-page-courses', url: 'frontend-github-pages/partials/pages/courses.html' },
  { id: 'slot-page-travel', url: 'frontend-github-pages/partials/pages/travel.html' },
  { id: 'slot-page-health', url: 'frontend-github-pages/partials/pages/health.html' },
  { id: 'slot-page-stats', url: 'frontend-github-pages/partials/pages/stats.html' },
  { id: 'slot-page-groups', url: 'frontend-github-pages/partials/pages/groups.html' },
  { id: 'slot-modals', urls: [
    'frontend-github-pages/partials/modals/task-modal.html',
    'frontend-github-pages/partials/modals/goal-modal.html',
    'frontend-github-pages/partials/modals/group-modal.html',
    'frontend-github-pages/partials/modals/health-modal.html',
    'frontend-github-pages/partials/modals/event-modal.html',
    'frontend-github-pages/partials/modals/book-modal.html',
    'frontend-github-pages/partials/modals/book-progress-modal.html',
    'frontend-github-pages/partials/modals/course-modal.html',
    'frontend-github-pages/partials/modals/course-progress-modal.html',
    'frontend-github-pages/partials/modals/travel-modal.html',
    'frontend-github-pages/partials/modals/confirm-modal.html',
    'frontend-github-pages/partials/modals/welcome-modal.html',
    'frontend-github-pages/partials/modals/change-password-modal.html',
    'frontend-github-pages/partials/modals/loader.html'
  ]}
];

async function loadHtmlPartial(url) {
  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(`${url}${sep}t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Không thể tải partial: ${url}`);

  const buffer = await res.arrayBuffer();
  return new TextDecoder('utf-8').decode(buffer);
}

async function initAppPartials() {
  try {
    await Promise.all(PARTIAL_INCLUDES.map(async (item) => {
      const target = document.getElementById(item.id);
      if (!target) return;

      if (item.url) {
        target.outerHTML = await loadHtmlPartial(item.url);
      } else if (Array.isArray(item.urls)) {
        const htmlList = await Promise.all(item.urls.map(loadHtmlPartial));
        target.outerHTML = htmlList.join('\n');
      }
    }));

    window.__PARTIALS_READY__ = true;
    window.dispatchEvent(new CustomEvent('app-partials-ready'));
  } catch (err) {
    console.error('Lỗi nạp giao diện:', err);
    document.body.innerHTML = `<div style="padding:32px;font-family:sans-serif;color:#b91c1c;line-height:1.6;">
      <strong>Không thể tải giao diện.</strong><br/>
      Chi tiết lỗi: <code>${err.message}</code><br/>
      Hãy kiểm tra lại đường dẫn file trên hoặc đảm bảo đang mở từ <code>index.html</code> ở thư mục gốc.
    </div>`;
  }
}

initAppPartials();
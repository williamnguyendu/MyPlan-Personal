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
  { id: 'slot-page-health', url: 'frontend-github-pages/partials/pages/health.html' },
  { id: 'slot-page-stats', url: 'frontend-github-pages/partials/pages/stats.html' },
  { id: 'slot-page-groups', url: 'frontend-github-pages/partials/pages/groups.html' },
  { id: 'slot-modals', urls: [
    'frontend-github-pages/partials/modals/task-modal.html',
    'frontend-github-pages/partials/modals/goal-modal.html',
    'frontend-github-pages/partials/modals/group-modal.html',
    'frontend-github-pages/partials/modals/health-modal.html',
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

  // Ép giải mã UTF-8 chuẩn để tránh lỗi font tiếng Việt trên một số local server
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

    // Đánh dấu toàn bộ DOM đã sẵn sàng (phòng trường hợp main.js / mobile.js nạp sau)
    window.__PARTIALS_READY__ = true;
    window.dispatchEvent(new CustomEvent('app-partials-ready'));
  } catch (err) {
    console.error('Lỗi nạp giao diện:', err);
    document.body.innerHTML = `<div style="padding:32px;font-family:sans-serif;color:#b91c1c;">
      Không thể tải giao diện. Hãy chạy bằng <strong>Live Preview (port 3000)</strong> trên local hoặc truy cập qua <strong>GitHub Pages</strong>.
    </div>`;
  }
}

initAppPartials();
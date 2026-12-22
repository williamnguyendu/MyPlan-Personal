/**
 * TRANG DU LỊCH:
 * - Bản đồ Việt Nam trực quan 34 tỉnh, thành phố sau sáp nhập (đọc từ DS_TinhThanh.txt)
 * - Hiển thị số lượt ghé thăm trực tiếp trên bản đồ, rê chuột xem danh sách ngày ghé thăm
 * - Lọc theo Năm (mặc định Tất cả các năm) & bấm tỉnh để lọc timeline
 * - Nửa phải: Timeline du lịch gom nhóm theo năm, ngày mới nhất ở trên cùng
 */

state.travels = state.travels || [];
state.travelLoaded = false;
state.travelLoading = false;
state.travelLoadError = '';
state.travelYearFilter = 'ALL'; // 'ALL' hoặc năm cụ thể
state.travelSelectedProvince = ''; // Lọc theo tỉnh khi bấm trên bản đồ
state.travelSearchQuery = '';
state.editingTravel = null;
state.provincesList = state.provincesList || [];

let travelLoadPromise = null;
let provincesLoadPromise = null;
let travelTooltipEl = null;
let travelTooltipGlobalBound = false;

// Trạng thái phóng to / kéo di chuyển bản đồ Việt Nam
const vnMapView = {
  scale: 1,
  tx: 0,
  ty: 0,
  dragging: false,
  lastX: 0,
  lastY: 0,
  didDrag: false
};

// Danh sách toạ độ địa lý (kinh độ, vĩ độ) của 34 tỉnh/thành sau sáp nhập
const VN_PROVINCES_GEO = [
  { name: 'Tỉnh Tuyên Quang', short: 'Tuyên Quang', lon: 105.05, lat: 22.45 },
  { name: 'Tỉnh Cao Bằng', short: 'Cao Bằng', lon: 106.15, lat: 22.72 },
  { name: 'Tỉnh Lai Châu', short: 'Lai Châu', lon: 103.18, lat: 22.35 },
  { name: 'Tỉnh Lào Cai', short: 'Lào Cai', lon: 104.35, lat: 22.05 },
  { name: 'Tỉnh Điện Biên', short: 'Điện Biên', lon: 103.05, lat: 21.62 },
  { name: 'Tỉnh Thái Nguyên', short: 'Thái Nguyên', lon: 105.82, lat: 21.88 },
  { name: 'Tỉnh Lạng Sơn', short: 'Lạng Sơn', lon: 106.62, lat: 21.82 },
  { name: 'Tỉnh Sơn La', short: 'Sơn La', lon: 104.08, lat: 21.18 },
  { name: 'Tỉnh Phú Thọ', short: 'Phú Thọ', lon: 105.28, lat: 21.05 },
  { name: 'Thành phố Hà Nội', short: 'Hà Nội', lon: 105.78, lat: 21.02 },
  { name: 'Tỉnh Bắc Ninh', short: 'Bắc Ninh', lon: 106.30, lat: 21.30 },
  { name: 'Tỉnh Quảng Ninh', short: 'Quảng Ninh', lon: 107.28, lat: 21.20 },
  { name: 'Thành phố Hải Phòng', short: 'Hải Phòng', lon: 106.56, lat: 20.84 },
  { name: 'Tỉnh Hưng Yên', short: 'Hưng Yên', lon: 106.20, lat: 20.62 },
  { name: 'Tỉnh Ninh Bình', short: 'Ninh Bình', lon: 106.02, lat: 20.26 },
  { name: 'Tỉnh Thanh Hóa', short: 'Thanh Hóa', lon: 105.35, lat: 19.86 },
  { name: 'Tỉnh Nghệ An', short: 'Nghệ An', lon: 104.92, lat: 19.22 },
  { name: 'Tỉnh Hà Tĩnh', short: 'Hà Tĩnh', lon: 105.80, lat: 18.28 },
  { name: 'Tỉnh Quảng Trị', short: 'Quảng Trị', lon: 106.66, lat: 17.15 },
  { name: 'Thành phố Huế', short: 'Huế', lon: 107.52, lat: 16.38 },
  { name: 'Thành phố Đà Nẵng', short: 'Đà Nẵng', lon: 108.02, lat: 15.65 },
  { name: 'Tỉnh Quảng Ngãi', short: 'Quảng Ngãi', lon: 108.35, lat: 14.88 },
  { name: 'Tỉnh Gia Lai', short: 'Gia Lai', lon: 108.45, lat: 13.98 },
  { name: 'Tỉnh Đắk Lắk', short: 'Đắk Lắk', lon: 108.58, lat: 12.92 },
  { name: 'Tỉnh Khánh Hòa', short: 'Khánh Hòa', lon: 108.95, lat: 12.02 },
  { name: 'Tỉnh Lâm Đồng', short: 'Lâm Đồng', lon: 108.02, lat: 11.52 },
  { name: 'Tỉnh Đồng Nai', short: 'Đồng Nai', lon: 107.18, lat: 11.42 },
  { name: 'Tỉnh Tây Ninh', short: 'Tây Ninh', lon: 106.18, lat: 11.08 },
  { name: 'Thành phố Hồ Chí Minh', short: 'TP.HCM', lon: 106.82, lat: 10.72 },
  { name: 'Tỉnh Đồng Tháp', short: 'Đồng Tháp', lon: 105.92, lat: 10.48 },
  { name: 'Tỉnh Vĩnh Long', short: 'Vĩnh Long', lon: 106.28, lat: 10.02 },
  { name: 'Tỉnh An Giang', short: 'An Giang', lon: 105.12, lat: 10.16 },
  { name: 'Thành phố Cần Thơ', short: 'Cần Thơ', lon: 105.78, lat: 9.74 },
  { name: 'Tỉnh Cà Mau', short: 'Cà Mau', lon: 105.18, lat: 9.12 }
];

// Đường bao địa lý đất liền hình chữ S của Việt Nam (kinh độ, vĩ độ)
const VN_MAINLAND_COORDS = [
  [105.32, 23.39], [105.85, 23.15], [106.70, 22.85], [107.08, 21.85], [108.05, 21.55],
  [107.30, 21.02], [106.78, 20.72], [106.58, 20.22], [105.95, 19.78], [105.75, 19.20],
  [105.80, 18.68], [106.45, 18.08], [106.66, 17.48], [107.45, 16.70], [108.15, 16.20],
  [108.35, 15.90], [108.92, 15.15], [109.25, 14.10], [109.45, 12.90], [109.22, 12.15],
  [109.02, 11.50], [108.28, 10.90], [107.55, 10.48], [107.06, 10.34], [106.82, 10.40],
  [106.65, 9.95],  [106.15, 9.42],  [105.55, 9.05],  [105.05, 8.60],  [104.76, 8.65],
  [104.88, 9.45],  [105.08, 10.02], [104.48, 10.38], [105.08, 10.92], [105.85, 10.95],
  [106.12, 11.12], [105.90, 11.55], [106.65, 11.98], [107.58, 12.22], [107.45, 13.05],
  [107.48, 14.00], [107.55, 14.68], [107.22, 15.85], [106.58, 16.65], [105.68, 17.75],
  [105.12, 18.52], [103.95, 19.38], [104.60, 20.15], [104.45, 20.72], [103.25, 21.02],
  [102.75, 21.40], [102.15, 22.40], [102.85, 22.80], [103.65, 22.72], [104.50, 22.88]
];

function projectVN(lon, lat) {
  return {
    x: 42 + (lon - 102.0) * 48,
    y: 36 + (23.5 - lat) * 51
  };
}

function normalizeProvinceKey(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/^(thành phố|tp\.?|tỉnh)\s+/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function toTravelDmyTs(dmy) {
  const p = parseTaskDMY(dmy);
  return p ? new Date(p.y, p.m - 1, p.d).getTime() : 0;
}

function sanitizeGoogleMapsUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^(www\.|maps\.|goo\.gl\/)/i.test(s)) return 'https://' + s;
  return '';
}

/**
 * Nạp danh sách tỉnh/thành sau sáp nhập từ file DS_TinhThanh.txt
 */
function loadProvincesFromTxt() {
  if (state.provincesList.length) return Promise.resolve(state.provincesList);
  if (provincesLoadPromise) return provincesLoadPromise;

  provincesLoadPromise = fetch(`frontend-github-pages/data/DS_TinhThanh.txt?t=${Date.now()}`, { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) throw new Error('Không đọc được DS_TinhThanh.txt');
      const buf = await res.arrayBuffer();
      const text = new TextDecoder('utf-8').decode(buf);
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      state.provincesList = lines.length ? lines : VN_PROVINCES_GEO.map((p) => p.name);
      return state.provincesList;
    })
    .catch(() => {
      state.provincesList = VN_PROVINCES_GEO.map((p) => p.name);
      return state.provincesList;
    })
    .finally(() => {
      provincesLoadPromise = null;
      populateTravelProvinceSelect();
    });

  return provincesLoadPromise;
}

function populateTravelProvinceSelect(selectedValue = '') {
  const sel = document.getElementById('travelProvinceSelect');
  if (!sel) return;
  const list = state.provincesList.length ? state.provincesList : VN_PROVINCES_GEO.map((p) => p.name);
  sel.innerHTML =
    `<option value="">-- Chọn Tỉnh / Thành phố --</option>` +
    list.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');

  if (selectedValue) {
    const exact = list.find((p) => p === selectedValue) || list.find((p) => normalizeProvinceKey(p) === normalizeProvinceKey(selectedValue));
    sel.value = exact || '';
  }
}

/**
 * Lazy load dữ liệu Du lịch song song (chống vòng lặp đệ quy)
 */
function triggerTravelLazyLoad(forceReload = false) {
  if (!forceReload && state.travelLoaded) return Promise.resolve(true);
  if (travelLoadPromise && !forceReload) return travelLoadPromise;

  state.travelLoading = true;
  state.travelLoadError = '';
  setSyncStatus(1);

  loadProvincesFromTxt();

  travelLoadPromise = callApi('getTravelData', {}, false)
    .then((res) => {
      if (res && res.success) {
        state.travels = res.travels || [];
        state.travelLoaded = true;
        state.travelLoadError = '';
        return true;
      }
      state.travelLoadError = (res && res.message) || 'Không thể tải dữ liệu Du lịch.';
      return false;
    })
    .finally(() => {
      state.travelLoading = false;
      travelLoadPromise = null;
      setSyncStatus(-1);
      if (state.activePage === 'travel') {
        renderTravelPage();
      }
    });

  if (state.activePage === 'travel' && !state.travelLoaded) {
    renderTravelPage();
  }

  return travelLoadPromise;
}

/* ==========================================================================
   TÍNH TOÁN VÙNG VORONOI CHO 34 TỈNH/THÀNH (CẮT KHỚP ĐÚNG HÌNH CHỮ S VIỆT NAM)
   ========================================================================== */

let cachedVnCells = null;

function clipConvexPolygonByHalfPlane(poly, ax, ay, bx, by) {
  // Giữ phần nửa mặt phẳng gần điểm A(ax, ay) hơn điểm B(bx, by)
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const nx = bx - ax;
  const ny = by - ay;
  const side = (p) => (p.x - mx) * nx + (p.y - my) * ny; // <= 0 là nằm phía A

  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const sCurr = side(curr);
    const sPrev = side(prev);
    const currIn = sCurr <= 0;
    const prevIn = sPrev <= 0;

    if (currIn !== prevIn) {
      const denom = sPrev - sCurr;
      const t = denom === 0 ? 0.5 : sPrev / denom;
      out.push({
        x: prev.x + t * (curr.x - prev.x),
        y: prev.y + t * (curr.y - prev.y)
      });
    }
    if (currIn) out.push(curr);
  }
  return out;
}

function getComputedVnProvinceCells() {
  if (cachedVnCells) return cachedVnCells;

  const sites = VN_PROVINCES_GEO.map((p) => {
    const pt = projectVN(p.lon, p.lat);
    return {
      ...p,
      key: normalizeProvinceKey(p.name),
      x: pt.x,
      y: pt.y
    };
  });

  const bbox = [
    { x: -10, y: -10 },
    { x: 540, y: -10 },
    { x: 540, y: 850 },
    { x: -10, y: 850 }
  ];

  cachedVnCells = sites.map((s, i) => {
    let poly = bbox;
    for (let j = 0; j < sites.length; j++) {
      if (i === j) continue;
      poly = clipConvexPolygonByHalfPlane(poly, s.x, s.y, sites[j].x, sites[j].y);
      if (!poly.length) break;
    }
    const pathD = poly.length
      ? poly.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ') + ' Z'
      : '';
    return { ...s, pathD };
  });

  return cachedVnCells;
}

function getMainlandOutlinePathD() {
  return VN_MAINLAND_COORDS.map(([lon, lat], i) => {
    const pt = projectVN(lon, lat);
    return `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
  }).join(' ') + ' Z';
}

/* ==========================================================================
   TOOLTIP BẢN ĐỒ (RÊ CHUỘT HIỆN CÁC NGÀY GHÉ THĂM CỦA TỈNH THÀNH)
   ========================================================================== */

function getOrCreateTravelTooltipEl() {
  if (!travelTooltipEl) {
    travelTooltipEl = document.createElement('div');
    travelTooltipEl.id = 'travelMapTooltip';
    travelTooltipEl.className = 'travel-map-tooltip hidden';
    travelTooltipEl.setAttribute('role', 'tooltip');
    document.body.appendChild(travelTooltipEl);
  }
  return travelTooltipEl;
}

function hideTravelTooltip() {
  if (travelTooltipEl) travelTooltipEl.classList.add('hidden');
}

function positionTravelTooltip(event, tipEl) {
  const pad = 12;
  const offset = 14;
  const rect = tipEl.getBoundingClientRect();
  let left = event.clientX + offset;
  let top = event.clientY + offset;

  if (left + rect.width > window.innerWidth - pad) {
    left = Math.max(pad, event.clientX - rect.width - offset);
  }
  if (top + rect.height > window.innerHeight - pad) {
    top = Math.max(pad, event.clientY - rect.height - offset);
  }
  tipEl.style.left = `${left}px`;
  tipEl.style.top = `${top}px`;
}

function showTravelProvinceTooltip(event, provinceName, visits) {
  const tipEl = getOrCreateTravelTooltipEl();
  const count = visits.length;
  const yearLabel = state.travelYearFilter === 'ALL' ? 'tất cả các năm' : `năm ${state.travelYearFilter}`;

  let datesHtml = '';
  if (!count) {
    datesHtml = `<div class="tmt-empty">Chưa có chuyến đi nào trong ${escapeHtml(yearLabel)}</div>`;
  } else {
    const maxShow = 8;
    const rows = visits.slice(0, maxShow).map((v) => `
      <div class="tmt-date-row">
        <span class="tmt-date-pill">📅 ${escapeHtml(v.ngayThucHien)}</span>
        ${v.diaDiem ? `<span class="tmt-place">• ${escapeHtml(v.diaDiem)}</span>` : ''}
      </div>
    `).join('');
    const more = count > maxShow ? `<div class="tmt-empty">+ còn ${count - maxShow} lượt khác...</div>` : '';
    datesHtml = `
      <div class="tmt-dates-title">Các ngày đã ghé thăm (${escapeHtml(yearLabel)}):</div>
      <div class="tmt-dates-list">${rows}${more}</div>
    `;
  }

  tipEl.innerHTML = `
    <div class="tmt-head">
      <span class="tmt-name">${escapeHtml(provinceName)}</span>
      <span class="tmt-count ${count === 0 ? 'is-zero' : ''}">${count} lượt</span>
    </div>
    ${datesHtml}
  `;
  tipEl.classList.remove('hidden');
  positionTravelTooltip(event, tipEl);
}

/* ==========================================================================
   RENDER TRANG DU LỊCH (BẢN ĐỒ TRÁI + TIMELINE PHẢI)
   ========================================================================== */

function populateTravelYearFilter() {
  const sel = document.getElementById('travelYearFilter');
  if (!sel) return;

  const years = new Set();
  state.travels.forEach((t) => {
    const p = parseTaskDMY(t.ngayThucHien);
    if (p && p.y) years.add(p.y);
  });

  const sortedYears = Array.from(years).sort((a, b) => b - a);
  sel.innerHTML =
    `<option value="ALL">Tất cả các năm</option>` +
    sortedYears.map((y) => `<option value="${y}">Năm ${y}</option>`).join('');

  if (state.travelYearFilter !== 'ALL' && !sortedYears.includes(Number(state.travelYearFilter))) {
    state.travelYearFilter = 'ALL';
  }
  sel.value = state.travelYearFilter;
}

function getYearFilteredTravels() {
  const yrFilter = state.travelYearFilter;
  return state.travels
    .filter((t) => {
      if (yrFilter === 'ALL') return true;
      const p = parseTaskDMY(t.ngayThucHien);
      return Boolean(p && p.y === Number(yrFilter));
    })
    .sort((a, b) => toTravelDmyTs(b.ngayThucHien) - toTravelDmyTs(a.ngayThucHien) || b.maDuLich.localeCompare(a.maDuLich));
}

function applyVnMapTransform() {
  const g = document.getElementById('vnMapViewportGroup');
  if (!g) return;
  g.setAttribute('transform', `translate(${vnMapView.tx.toFixed(1)} ${vnMapView.ty.toFixed(1)}) scale(${vnMapView.scale.toFixed(3)})`);
}

function renderVietnamMap(yearTravels) {
  const container = document.getElementById('vietnamMapContainer');
  const summaryEl = document.getElementById('travelSummaryBar');
  if (!container) return;

  // Gom các chuyến đi theo tỉnh (đã sắp xếp ngày mới nhất lên đầu)
  const visitsByKey = {};
  yearTravels.forEach((t) => {
    const key = normalizeProvinceKey(t.tinhThanh);
    if (!visitsByKey[key]) visitsByKey[key] = [];
    visitsByKey[key].push(t);
  });

  const cells = getComputedVnProvinceCells();
  const visitedProvinceCount = cells.filter((c) => (visitsByKey[c.key] || []).length > 0).length;
  const pctExplored = Math.round((visitedProvinceCount / cells.length) * 100);

  if (summaryEl) {
    summaryEl.innerHTML = `
      <div class="travel-stat-chip tsc-emerald">
        <span>Tỉnh đã khám phá</span>
        <strong>${visitedProvinceCount}/${cells.length}</strong>
      </div>
      <div class="travel-stat-chip">
        <span>Tổng lượt ghé thăm</span>
        <strong>${yearTravels.length}</strong>
      </div>
      <div class="travel-stat-chip tsc-amber">
        <span>Độ phủ bản đồ</span>
        <strong>${pctExplored}%</strong>
      </div>
    `;
  }

  const mainlandD = getMainlandOutlinePathD();
  const selectedKey = state.travelSelectedProvince ? normalizeProvinceKey(state.travelSelectedProvince) : '';

  const regionsHtml = cells.map((c) => {
    const cnt = (visitsByKey[c.key] || []).length;
    const lvl = cnt === 0 ? 'lvl-0' : cnt === 1 ? 'lvl-1' : cnt <= 3 ? 'lvl-2' : 'lvl-3';
    const isSel = selectedKey === c.key;
    return `<path class="vn-province-region ${lvl} ${isSel ? 'is-selected' : ''}" d="${c.pathD}" data-vn-prov-key="${escapeHtml(c.key)}" data-vn-prov-name="${escapeHtml(c.name)}"></path>`;
  }).join('');

  // Các đảo tiêu biểu thuộc chủ quyền Việt Nam (Phú Quốc, Côn Đảo, Hoàng Sa, Trường Sa)
  const pq = projectVN(103.96, 10.22);
  const cd = projectVN(106.60, 8.69);
  const hs = { x: 432, y: 392 };
  const ts = { x: 436, y: 690 };

  const getIslandFill = (provName) => {
    const cnt = (visitsByKey[normalizeProvinceKey(provName)] || []).length;
    return cnt === 0 ? '#cbd5e1' : cnt === 1 ? '#6ee7b7' : cnt <= 3 ? '#10b981' : '#047857';
  };

  // Huy hiệu số lượt ghé thăm & nhãn gọn trên bản đồ
  const pinsHtml = cells.map((c) => {
    const cnt = (visitsByKey[c.key] || []).length;
    const isSel = selectedKey === c.key;
    if (cnt > 0) {
      return `
        <g class="vn-pin-group" data-vn-prov-key="${escapeHtml(c.key)}" data-vn-prov-name="${escapeHtml(c.name)}">
          <circle class="vn-count-badge-circle ${isSel ? 'is-selected' : ''}" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="9.5"></circle>
          <text class="vn-count-badge-text" x="${c.x.toFixed(1)}" y="${c.y.toFixed(1)}">${cnt}</text>
          <text class="vn-province-short-lbl is-visited" x="${c.x.toFixed(1)}" y="${(c.y + 16).toFixed(1)}">${escapeHtml(c.short)}</text>
        </g>
      `;
    }
    return `
      <g class="vn-pin-group" data-vn-prov-key="${escapeHtml(c.key)}" data-vn-prov-name="${escapeHtml(c.name)}">
        <circle class="vn-unvisited-dot" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="2.8"></circle>
      </g>
    `;
  }).join('');

  container.innerHTML = `
    <svg class="vn-map-svg" viewBox="0 0 510 830" xmlns="http://www.w3.org/2000/svg" aria-label="Bản đồ Du lịch Việt Nam 34 tỉnh thành">
      <defs>
        <clipPath id="vietnamLandClip">
          <path d="${mainlandD}"></path>
        </clipPath>
      </defs>

      <g id="vnMapViewportGroup">
        <text class="vn-sea-label" x="355" y="295" text-anchor="middle">BIỂN ĐÔNG</text>

        <!-- 34 tỉnh/thành cắt khớp hình chữ S Việt Nam -->
        <g clip-path="url(#vietnamLandClip)">
          ${regionsHtml}
        </g>

        <!-- Viền đường bờ biển & biên giới Việt Nam -->
        <path class="vn-coast-outline" d="${mainlandD}"></path>

        <!-- Phú Quốc (Tỉnh An Giang) -->
        <g class="vn-island-group" data-vn-prov-key="${normalizeProvinceKey('Tỉnh An Giang')}" data-vn-prov-name="Tỉnh An Giang">
          <ellipse class="vn-island-dot" cx="${pq.x.toFixed(1)}" cy="${pq.y.toFixed(1)}" rx="5.5" ry="9" transform="rotate(-12 ${pq.x.toFixed(1)} ${pq.y.toFixed(1)})" fill="${getIslandFill('Tỉnh An Giang')}" stroke="#0369a1" stroke-width="1.2"></ellipse>
          <text class="vn-island-label" x="${(pq.x - 4).toFixed(1)}" y="${(pq.y + 19).toFixed(1)}" text-anchor="middle">Phú Quốc</text>
        </g>

        <!-- Côn Đảo (TP. Hồ Chí Minh) -->
        <g class="vn-island-group" data-vn-prov-key="${normalizeProvinceKey('Thành phố Hồ Chí Minh')}" data-vn-prov-name="Thành phố Hồ Chí Minh">
          <circle class="vn-island-dot" cx="${cd.x.toFixed(1)}" cy="${cd.y.toFixed(1)}" r="4" fill="${getIslandFill('Thành phố Hồ Chí Minh')}" stroke="#0369a1" stroke-width="1.2"></circle>
          <text class="vn-island-label" x="${(cd.x + 8).toFixed(1)}" y="${(cd.y + 3).toFixed(1)}">Côn Đảo</text>
        </g>

        <!-- Quần đảo Hoàng Sa (TP. Đà Nẵng) -->
        <g class="vn-island-group" data-vn-prov-key="${normalizeProvinceKey('Thành phố Đà Nẵng')}" data-vn-prov-name="Thành phố Đà Nẵng">
          <circle cx="${hs.x - 10}" cy="${hs.y - 6}" r="3.2" fill="${getIslandFill('Thành phố Đà Nẵng')}" stroke="#0369a1" stroke-width="1"></circle>
          <circle cx="${hs.x + 5}" cy="${hs.y - 11}" r="2.6" fill="${getIslandFill('Thành phố Đà Nẵng')}" stroke="#0369a1" stroke-width="1"></circle>
          <circle cx="${hs.x + 12}" cy="${hs.y + 2}" r="3" fill="${getIslandFill('Thành phố Đà Nẵng')}" stroke="#0369a1" stroke-width="1"></circle>
          <circle cx="${hs.x - 3}" cy="${hs.y + 7}" r="2.4" fill="${getIslandFill('Thành phố Đà Nẵng')}" stroke="#0369a1" stroke-width="1"></circle>
          <text class="vn-island-label" x="${hs.x}" y="${hs.y + 23}" text-anchor="middle">QĐ. Hoàng Sa</text>
          <text class="vn-island-label" x="${hs.x}" y="${hs.y + 34}" text-anchor="middle" style="font-size:8px;opacity:0.75;">(TP. Đà Nẵng)</text>
        </g>

        <!-- Quần đảo Trường Sa (Tỉnh Khánh Hòa) -->
        <g class="vn-island-group" data-vn-prov-key="${normalizeProvinceKey('Tỉnh Khánh Hòa')}" data-vn-prov-name="Tỉnh Khánh Hòa">
          <circle cx="${ts.x - 16}" cy="${ts.y - 8}" r="2.6" fill="${getIslandFill('Tỉnh Khánh Hòa')}" stroke="#0369a1" stroke-width="1"></circle>
          <circle cx="${ts.x - 2}" cy="${ts.y - 14}" r="3.1" fill="${getIslandFill('Tỉnh Khánh Hòa')}" stroke="#0369a1" stroke-width="1"></circle>
          <circle cx="${ts.x + 14}" cy="${ts.y - 5}" r="2.5" fill="${getIslandFill('Tỉnh Khánh Hòa')}" stroke="#0369a1" stroke-width="1"></circle>
          <circle cx="${ts.x + 4}" cy="${ts.y + 6}" r="2.8" fill="${getIslandFill('Tỉnh Khánh Hòa')}" stroke="#0369a1" stroke-width="1"></circle>
          <circle cx="${ts.x - 10}" cy="${ts.y + 10}" r="2.4" fill="${getIslandFill('Tỉnh Khánh Hòa')}" stroke="#0369a1" stroke-width="1"></circle>
          <text class="vn-island-label" x="${ts.x}" y="${ts.y + 26}" text-anchor="middle">QĐ. Trường Sa</text>
          <text class="vn-island-label" x="${ts.x}" y="${ts.y + 37}" text-anchor="middle" style="font-size:8px;opacity:0.75;">(Tỉnh Khánh Hòa)</text>
        </g>

        <!-- Huy hiệu số lượt ghé thăm của từng tỉnh/thành -->
        ${pinsHtml}
      </g>
    </svg>
  `;

  applyVnMapTransform();

  // Gắn sự kiện hover xem ngày ghé thăm & click lọc timeline theo tỉnh
  container.querySelectorAll('[data-vn-prov-key]').forEach((el) => {
    const key = el.dataset.vnProvKey;
    const provName = el.dataset.vnProvName;
    const visits = visitsByKey[key] || [];

    el.addEventListener('mouseenter', (e) => {
      showTravelProvinceTooltip(e, provName, visits);
    });
    el.addEventListener('mousemove', (e) => {
      const tipEl = getOrCreateTravelTooltipEl();
      if (!tipEl.classList.contains('hidden')) {
        positionTravelTooltip(e, tipEl);
      }
    });
    el.addEventListener('mouseleave', hideTravelTooltip);

    el.addEventListener('click', (e) => {
      if (vnMapView.didDrag) return;
      e.stopPropagation();
      hideTravelTooltip();
      state.travelSelectedProvince = normalizeProvinceKey(state.travelSelectedProvince) === key ? '' : provName;
      renderTravelPage();
    });
  });

  // Hỗ trợ kéo di chuyển khi đang phóng to bản đồ
  const svg = container.querySelector('.vn-map-svg');
  if (svg) {
    svg.addEventListener('pointerdown', (e) => {
      vnMapView.dragging = true;
      vnMapView.didDrag = false;
      vnMapView.lastX = e.clientX;
      vnMapView.lastY = e.clientY;
    });
    svg.addEventListener('pointermove', (e) => {
      if (!vnMapView.dragging || vnMapView.scale <= 1) return;
      const dx = e.clientX - vnMapView.lastX;
      const dy = e.clientY - vnMapView.lastY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) vnMapView.didDrag = true;
      vnMapView.tx += dx;
      vnMapView.ty += dy;
      vnMapView.lastX = e.clientX;
      vnMapView.lastY = e.clientY;
      applyVnMapTransform();
    });
    const stopDrag = () => {
      vnMapView.dragging = false;
      setTimeout(() => { vnMapView.didDrag = false; }, 30);
    };
    svg.addEventListener('pointerup', stopDrag);
    svg.addEventListener('pointercancel', stopDrag);
    svg.addEventListener('mouseleave', () => {
      vnMapView.dragging = false;
      hideTravelTooltip();
    });
  }
}

function renderTravelTimeline(yearTravels) {
  const filterBarEl = document.getElementById('travelActiveFilterBar');
  const container = document.getElementById('travelTimelineContainer');
  const metaEl = document.getElementById('travelTimelineMeta');
  if (!container) return;

  const selectedKey = state.travelSelectedProvince ? normalizeProvinceKey(state.travelSelectedProvince) : '';
  const q = (state.travelSearchQuery || '').trim().toLowerCase();

  if (filterBarEl) {
    if (state.travelSelectedProvince) {
      filterBarEl.classList.remove('hidden');
      filterBarEl.innerHTML = `
        <span>Đang lọc theo: <strong>${escapeHtml(state.travelSelectedProvince)}</strong></span>
        <button type="button" class="travel-clear-filter-btn" id="btnClearTravelProvFilter">&times; Xem tất cả tỉnh</button>
      `;
      document.getElementById('btnClearTravelProvFilter')?.addEventListener('click', () => {
        state.travelSelectedProvince = '';
        renderTravelPage();
      });
    } else {
      filterBarEl.classList.add('hidden');
      filterBarEl.innerHTML = '';
    }
  }

  const filtered = yearTravels.filter((t) => {
    if (selectedKey && normalizeProvinceKey(t.tinhThanh) !== selectedKey) return false;
    if (!q) return true;
    return (
      t.tinhThanh.toLowerCase().includes(q) ||
      t.ngayThucHien.toLowerCase().includes(q) ||
      (t.diaDiem || '').toLowerCase().includes(q) ||
      (t.danhGia || '').toLowerCase().includes(q)
    );
  });

  if (metaEl) {
    const scopeText = state.travelYearFilter === 'ALL' ? 'tất cả các năm' : `năm ${state.travelYearFilter}`;
    metaEl.textContent = `${filtered.length} chuyến đi (${scopeText}) • Ngày mới nhất ở trên cùng`;
  }

  if (!filtered.length) {
    container.innerHTML = `
      <div class="events-empty-card">
        Chưa có địa điểm du lịch nào phù hợp. Hãy bấm <strong>+ Thêm địa điểm khám phá</strong> để lưu dấu chân mới nhé! 🗺️
      </div>
    `;
    return;
  }

  // Gom nhóm theo năm (năm mới nhất trên đầu)
  const byYear = new Map();
  filtered.forEach((t) => {
    const p = parseTaskDMY(t.ngayThucHien);
    const yr = p ? p.y : 0;
    if (!byYear.has(yr)) byYear.set(yr, []);
    byYear.get(yr).push(t);
  });
  const sortedYears = Array.from(byYear.keys()).sort((a, b) => b - a);

  container.innerHTML = sortedYears.map((yr) => {
    const items = byYear.get(yr).sort(
      (a, b) => toTravelDmyTs(b.ngayThucHien) - toTravelDmyTs(a.ngayThucHien) || b.maDuLich.localeCompare(a.maDuLich)
    );

    const cardsHtml = items.map((t) => {
      const safeMapUrl = sanitizeGoogleMapsUrl(t.googleMaps);
      return `
        <div class="travel-tl-card">
          <span class="travel-tl-dot"></span>
          <div class="travel-tl-top">
            <div class="travel-tl-badges">
              <span class="travel-date-chip">📅 ${escapeHtml(t.ngayThucHien)}</span>
              <span class="travel-province-chip">📍 ${escapeHtml(t.tinhThanh)}</span>
            </div>
          </div>
          ${t.diaDiem ? `<div class="travel-tl-place">${escapeHtml(t.diaDiem)}</div>` : ''}
          ${t.danhGia ? `<div class="travel-tl-review">${escapeHtml(t.danhGia)}</div>` : ''}
          <div class="travel-tl-footer">
            ${safeMapUrl ? `
              <a class="travel-maps-link" href="${escapeHtml(safeMapUrl)}" target="_blank" rel="noopener noreferrer">
                🧭 Mở Google Maps &nearr;
              </a>
            ` : '<span></span>'}
            <div class="travel-tl-actions">
              <button type="button" class="ev-action-btn" data-edit-travel="${escapeHtml(t.maDuLich)}">Sửa</button>
              <button type="button" class="ev-action-btn ev-btn-del" data-del-travel="${escapeHtml(t.maDuLich)}">Xoá</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="travel-year-block">
        <div class="travel-year-banner">
          <span class="travel-year-label">✈️ Năm ${yr || 'Khác'}</span>
          <span class="travel-year-badge">${items.length} điểm đến</span>
        </div>
        <div class="travel-year-timeline">${cardsHtml}</div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('[data-edit-travel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = state.travels.find((x) => x.maDuLich === btn.dataset.editTravel);
      if (item) openTravelModal(item);
    });
  });

  container.querySelectorAll('[data-del-travel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = state.travels.find((x) => x.maDuLich === btn.dataset.delTravel);
      if (item) confirmAndDeleteTravel(item);
    });
  });
}

function renderTravelPage() {
  const tlContainer = document.getElementById('travelTimelineContainer');
  if (!tlContainer) return;

  hideTravelTooltip();

  if (!state.travelLoaded) {
    if (state.travelLoadError) {
      tlContainer.innerHTML = `
        <div class="events-empty-card">
          <p>${escapeHtml(state.travelLoadError)}</p>
          <button type="button" class="btn-primary" style="margin-top:12px;" onclick="triggerTravelLazyLoad(true)">Thử tải lại</button>
        </div>
      `;
      renderVietnamMap([]);
      return;
    }

    tlContainer.innerHTML = `
      <div class="event-page-skeleton">
        <div class="event-skel-bar" style="width:35%;height:22px;"></div>
        <div class="event-skel-bar" style="width:100%;height:88px;"></div>
        <div class="event-skel-bar" style="width:92%;height:88px;"></div>
      </div>
    `;
    renderVietnamMap([]);
    if (!state.travelLoading) triggerTravelLazyLoad(false);
    return;
  }

  populateTravelYearFilter();
  const yearTravels = getYearFilteredTravels();
  renderVietnamMap(yearTravels);
  renderTravelTimeline(yearTravels);
}

/* ==========================================================================
   POPUP THÊM / SỬA / XOÁ ĐỊA ĐIỂM DU LỊCH
   ========================================================================== */

async function openTravelModal(travel = null) {
  await loadProvincesFromTxt();
  state.editingTravel = travel;
  document.getElementById('travelModalError').classList.add('hidden');

  const isEdit = Boolean(travel);
  const code = isEdit ? travel.maDuLich : generatePreviewCode('DL');
  const defaultProv = isEdit ? travel.tinhThanh : (state.travelSelectedProvince || '');

  document.getElementById('travelModalTitle').textContent = isEdit ? 'Chỉnh sửa địa điểm du lịch' : 'Thêm địa điểm đã khám phá';
  document.getElementById('travelCode').value = code;
  document.getElementById('travelCodeBadge').textContent = code;
  populateTravelProvinceSelect(defaultProv);
  document.getElementById('travelDateInput').value = dmyToIso(isEdit ? travel.ngayThucHien : formatDateDMY(getVietnamNow()));
  document.getElementById('travelPlaceInput').value = isEdit ? (travel.diaDiem || '') : '';
  document.getElementById('travelMapsInput').value = isEdit ? (travel.googleMaps || '') : '';
  document.getElementById('travelReviewInput').value = isEdit ? (travel.danhGia || '') : '';

  document.getElementById('btnDeleteTravelInModal').classList.toggle('hidden', !isEdit);
  document.getElementById('travelModal').classList.remove('hidden');
  setTimeout(() => {
    if (!defaultProv) document.getElementById('travelProvinceSelect').focus();
    else document.getElementById('travelPlaceInput').focus();
  }, 40);
}

function closeTravelModal() {
  document.getElementById('travelModal').classList.add('hidden');
}

async function handleSaveTravelSubmit(e) {
  e.preventDefault();
  const errEl = document.getElementById('travelModalError');
  errEl.classList.add('hidden');

  const isEdit = Boolean(state.editingTravel);
  const maDuLich = isEdit ? state.editingTravel.maDuLich : generatePreviewCode('DL');
  const tinhThanh = document.getElementById('travelProvinceSelect').value.trim();
  const ngayThucHien = isoToDmy(document.getElementById('travelDateInput').value);
  const diaDiem = document.getElementById('travelPlaceInput').value.trim();
  const googleMaps = document.getElementById('travelMapsInput').value.trim();
  const danhGia = document.getElementById('travelReviewInput').value.trim();

  if (!tinhThanh) {
    errEl.textContent = 'Vui lòng chọn Tỉnh / Thành phố.';
    errEl.classList.remove('hidden');
    return;
  }
  if (!ngayThucHien) {
    errEl.textContent = 'Vui lòng chọn Ngày thực hiện.';
    errEl.classList.remove('hidden');
    return;
  }

  const snap = state.travels.map((x) => ({ ...x }));
  const opt = { maDuLich, tinhThanh, ngayThucHien, diaDiem, googleMaps, danhGia };

  if (isEdit) {
    const idx = state.travels.findIndex((x) => x.maDuLich === maDuLich);
    if (idx !== -1) state.travels[idx] = opt;
  } else {
    state.travels.push(opt);
    state.travelLoaded = true;
  }

  closeTravelModal();
  renderTravelPage();

  setSyncStatus(1);
  const res = await callApi('saveTravel', { isEdit, maDuLich, tinhThanh, ngayThucHien, diaDiem, googleMaps, danhGia }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.travels = snap;
    renderTravelPage();
    alert((res && res.message) || 'Không thể lưu địa điểm du lịch.');
    return;
  }

  if (res.travel) {
    const idx = state.travels.findIndex((x) => x.maDuLich === maDuLich);
    if (idx !== -1) state.travels[idx] = res.travel;
    renderTravelPage();
  }
}

async function confirmAndDeleteTravel(item) {
  const label = item.diaDiem ? `${item.diaDiem} (${item.tinhThanh})` : item.tinhThanh;
  const ok = await openConfirmPopup({
    title: 'Xoá địa điểm du lịch',
    message: `Bạn có chắc chắn muốn xoá nhật ký khám phá "${label}" ngày ${item.ngayThucHien}?`,
    confirmLabel: 'Xoá địa điểm'
  });
  if (!ok) return;

  const snap = [...state.travels];
  state.travels = state.travels.filter((x) => x.maDuLich !== item.maDuLich);
  closeTravelModal();
  renderTravelPage();

  setSyncStatus(1);
  const res = await callApi('deleteTravel', { maDuLich: item.maDuLich }, false);
  setSyncStatus(-1);

  if (!res || !res.success) {
    state.travels = snap;
    renderTravelPage();
  }
}

/* ==========================================================================
   BIND EVENTS TRANG DU LỊCH
   ========================================================================== */

function bindTravelEvents() {
  if (!travelTooltipGlobalBound) {
    travelTooltipGlobalBound = true;
    window.addEventListener('scroll', hideTravelTooltip, true);
    window.addEventListener('blur', hideTravelTooltip);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTravelTooltip(); });
  }

  document.getElementById('btnTravelRefresh')?.addEventListener('click', () => triggerTravelLazyLoad(true));
  document.getElementById('btnAddTravel')?.addEventListener('click', () => openTravelModal(null));

  document.getElementById('travelYearFilter')?.addEventListener('change', (e) => {
    state.travelYearFilter = e.target.value;
    renderTravelPage();
  });

  document.getElementById('travelSearchInput')?.addEventListener('input', (e) => {
    state.travelSearchQuery = e.target.value;
    renderTravelTimeline(getYearFilteredTravels());
  });

  // Nút thu phóng bản đồ
  document.getElementById('btnTravelZoomIn')?.addEventListener('click', () => {
    vnMapView.scale = Math.min(2.8, vnMapView.scale + 0.35);
    applyVnMapTransform();
  });
  document.getElementById('btnTravelZoomOut')?.addEventListener('click', () => {
    vnMapView.scale = Math.max(1, vnMapView.scale - 0.35);
    if (vnMapView.scale <= 1) { vnMapView.tx = 0; vnMapView.ty = 0; }
    applyVnMapTransform();
  });
  document.getElementById('btnTravelZoomReset')?.addEventListener('click', () => {
    vnMapView.scale = 1;
    vnMapView.tx = 0;
    vnMapView.ty = 0;
    applyVnMapTransform();
  });

  // Modal Du lịch
  document.getElementById('btnCloseTravelModal')?.addEventListener('click', closeTravelModal);
  document.getElementById('btnCancelTravel')?.addEventListener('click', closeTravelModal);
  document.getElementById('travelForm')?.addEventListener('submit', handleSaveTravelSubmit);
  document.getElementById('btnDeleteTravelInModal')?.addEventListener('click', () => {
    if (state.editingTravel) confirmAndDeleteTravel(state.editingTravel);
  });
}
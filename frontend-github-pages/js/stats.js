state.expandedGoalStatsKey = state.expandedGoalStatsKey || null;
state.growthChartMode = state.growthChartMode || 'day'; // 'day' | 'month'

let growthAwaitPromise = null;
let pieTooltipEl = null;
let pieTooltipGlobalBound = false;

function initPieMonthOptions() {
  const sel = document.getElementById('pieMonthSelect');
  if (sel) sel.innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${i + 1 === state.pieMonth ? 'selected' : ''}>Tháng ${i + 1}</option>`).join('');
}

function populateGroupFilterSelects() {
  const sorted = getAllGroupsSorted();
  const opts = '<option value="ALL">Tất cả</option>' + sorted.map((g) => `<option value="${escapeHtml(g.maNhomCongViec)}">${escapeHtml(g.tenNhomCongViec)}</option>`).join('');
  ['heatmapGroupFilter', 'lineChartGroupFilter'].forEach((id) => {
    const el = document.getElementById(id); if (!el) return;
    el.innerHTML = opts;
    const key = id === 'heatmapGroupFilter' ? 'heatmapGroupFilter' : 'lineChartGroupFilter';
    state[key] = state[key] === 'ALL' || sorted.some((g) => g.maNhomCongViec === state[key]) ? state[key] : 'ALL';
    el.value = state[key];
  });
}

function getHeatmapCellStyle(val, maxVal) {
  if (!val || !maxVal) return 'background-color:#ffffff;color:#94a3b8;';
  const light = Math.round(90 - (val / maxVal) * 64);
  return `background-color:hsl(214, 88%, ${light}%);color:${light < 55 ? '#ffffff' : '#0f172a'};font-weight:700;`;
}

function getGrowthHeatmapCellStyle(val, maxVal) {
  if (!val || !maxVal) return 'background-color:#ffffff;color:#94a3b8;';
  const light = Math.round(90 - (val / maxVal) * 58);
  return `background-color:hsl(162, 74%, ${light}%);color:${light < 56 ? '#ffffff' : '#064e3b'};font-weight:700;`;
}

function toGrowthDmyTs(dmy) {
  const p = parseTaskDMY(dmy);
  return p ? new Date(p.y, p.m - 1, p.d).getTime() : 0;
}

function renderStatsPage() {
  const y = state.heatmapYear;
  hidePieTooltip();
  document.getElementById('heatmapYearLabel').textContent = y;
  document.getElementById('lineChartYearText').textContent = `Năm ${y}`;
  document.getElementById('groupHeatmapYearText').textContent = `Năm ${y}`;
  document.getElementById('goalStatsYearText').textContent = `Năm ${y}`;
  const growthYearEl = document.getElementById('growthStatsYearText');
  if (growthYearEl) growthYearEl.textContent = `Năm ${y}`;

  populateGroupFilterSelects();
  renderDayMonthHeatmap(y);
  renderMonthlyLineChart(y);
  renderGroupMonthHeatmap(y);
  renderGoalStatsTable(y);
  renderBothPieCharts();
  renderGrowthStatsSection(y);
}

function renderDayMonthHeatmap(year) {
  const now = getVietnamNow(), fGrp = state.heatmapGroupFilter || 'ALL';
  const counts = Array.from({ length: 12 }, () => Array(32).fill(0));
  let maxC = 0;
  state.tasks.forEach((t) => {
    if (fGrp !== 'ALL' && t.nhomCongViec !== fGrp) return;
    const p = parseTaskDMY(t.ngayThucHien);
    if (p && p.y === year && p.m >= 1 && p.m <= 12 && p.d >= 1 && p.d <= 31) { counts[p.m - 1][p.d]++; if (counts[p.m - 1][p.d] > maxC) maxC = counts[p.m - 1][p.d]; }
  });
  let head = '<th>Tháng \\ Ngày</th>' + Array.from({ length: 31 }, (_, i) => `<th>${i + 1}</th>`).join('') + '<th>Tổng</th>';
  let body = '';
  for (let m = 1; m <= 12; m++) {
    const days = new Date(year, m, 0).getDate(); let tot = 0, cells = `<td class="heatmap-month-label">Tháng ${m}</td>`;
    for (let d = 1; d <= 31; d++) {
      if (d > days) cells += `<td class="heatmap-invalid-day"></td>`;
      else { const v = counts[m - 1][d]; tot += v; cells += (year === now.getFullYear() && m === now.getMonth() + 1 && d === now.getDate()) ? `<td class="heatmap-today-cell">${v}</td>` : `<td style="${getHeatmapCellStyle(v, maxC)}">${v}</td>`; }
    }
    body += `<tr>${cells}<td class="heatmap-total-col">${tot}</td></tr>`;
  }
  document.getElementById('heatmapTable').innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
}

function renderMonthlyLineChart(year) {
  const c = document.getElementById('monthlyLineChartContainer'), fGrp = state.lineChartGroupFilter || 'ALL';
  const mCounts = Array(12).fill(0); let tot = 0;
  state.tasks.forEach((t) => { if (fGrp !== 'ALL' && t.nhomCongViec !== fGrp) return; const p = parseTaskDMY(t.ngayThucHien); if (p && p.y === year && p.m >= 1 && p.m <= 12) { mCounts[p.m - 1]++; tot++; } });
  const grp = state.groups.find((g) => g.maNhomCongViec === fGrp);
  document.getElementById('lineChartSummaryText').textContent = `${grp ? `Nhóm "${grp.tenNhomCongViec}"` : 'Tất cả nhóm công việc'} • Tổng cả năm ${year}: ${tot} công việc`;

  const w = 920, h = 270, pl = 48, pr = 28, pt = 30, pb = 42, pw = w - pl - pr, ph = h - pt - pb;
  const yMax = Math.ceil(Math.max(...mCounts, 4) / 4) * 4;
  let grid = '';
  for (let i = 0; i <= 4; i++) { const y = pt + ph - (ph * i) / 4; grid += `<line x1="${pl}" y1="${y}" x2="${w - pr}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="${i === 0 ? 'none' : '4 4'}"/><text x="${pl - 10}" y="${y + 4}" text-anchor="end" font-size="11.5" font-weight="600" fill="#64748b">${Math.round((yMax / 4) * i)}</text>`; }
  const pts = mCounts.map((cnt, i) => ({ x: pl + (pw * i) / 11, y: pt + ph - (cnt / yMax) * ph, cnt, m: i + 1 }));
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const area = `M ${pts[0].x.toFixed(1)} ${(pt + ph).toFixed(1)} ` + pts.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ` L ${pts[11].x.toFixed(1)} ${(pt + ph).toFixed(1)} Z`;
  const nodes = pts.map((p) => `<g><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="#2563eb" stroke="#fff" stroke-width="2.5"><title>T${p.m}/${year}: ${p.cnt}</title></circle><text x="${p.x.toFixed(1)}" y="${(p.y - 12).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="800" fill="#1d4ed8">${p.cnt}</text><text x="${p.x.toFixed(1)}" y="${h - 14}" text-anchor="middle" font-size="12" font-weight="700" fill="#334155">T${p.m}</text></g>`).join('');
  c.innerHTML = `<svg class="line-chart-svg" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="lGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2563eb" stop-opacity="0.22"/><stop offset="100%" stop-color="#2563eb" stop-opacity="0.01"/></linearGradient></defs>${grid}<path d="${area}" fill="url(#lGrad)"/><path d="${line}" fill="none" stroke="#2563eb" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${nodes}</svg>`;
}

function renderGroupMonthHeatmap(year) {
  const el = document.getElementById('groupMonthHeatmapTable'), list = getAllGroupsSorted();
  if (!list.length) { el.innerHTML = `<tbody><tr><td style="padding:24px;color:#64748b;">Chưa có nhóm công việc.</td></tr></tbody>`; return; }
  const idxMap = {}; list.forEach((g, i) => { idxMap[g.maNhomCongViec] = i; });
  const mat = Array.from({ length: list.length }, () => Array(13).fill(0)); let maxC = 0, grand = 0;
  state.tasks.forEach((t) => { const p = parseTaskDMY(t.ngayThucHien); if (p && p.y === year && idxMap[t.nhomCongViec] !== undefined) { mat[idxMap[t.nhomCongViec]][p.m]++; grand++; if (mat[idxMap[t.nhomCongViec]][p.m] > maxC) maxC = mat[idxMap[t.nhomCongViec]][p.m]; } });
  const head = '<th>Nhóm công việc</th>' + Array.from({ length: 12 }, (_, i) => `<th>T${i + 1}</th>`).join('') + '<th>Tổng nhóm (%)</th>';
  const body = list.map((g, i) => { let tot = 0, cells = ''; for (let m = 1; m <= 12; m++) { tot += mat[i][m]; cells += `<td style="${getHeatmapCellStyle(mat[i][m], maxC)}">${mat[i][m]}</td>`; } return `<tr><td class="heatmap-month-label">${escapeHtml(g.tenNhomCongViec)} ${getGroupTypeBadgeHtml(g.loaiCongViec)}</td>${cells}<td class="heatmap-total-col">${tot} <span class="group-pct-sub">(${grand ? ((tot / grand) * 100).toFixed(1) : '0.0'}%)</span></td></tr>`; }).join('');
  el.innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
}

function buildGoalProgressBarHtml(prog) {
  if (!prog.total) return `<span style="font-size:12px;color:#94a3b8;">Chưa có công việc (0)</span>`;
  return `
    <div class="stacked-bar-track">
      <div class="stacked-seg-done" style="width:${prog.donePct.toFixed(1)}%" title="Đã hoàn thành: ${prog.done}"></div>
      <div class="stacked-seg-doing" style="width:${prog.doingPct.toFixed(1)}%" title="Đang thực hiện: ${prog.doing}"></div>
      <div class="stacked-seg-todo" style="width:${prog.todoPct.toFixed(1)}%" title="Chưa thực hiện: ${prog.todo}"></div>
    </div>
    <div class="stacked-bar-legend">
      <span class="stacked-legend-chip"><i class="dot dot-done"></i> ${prog.done} (${prog.donePct.toFixed(0)}%)</span>
      <span class="stacked-legend-chip"><i class="dot dot-doing"></i> ${prog.doing} (${prog.doingPct.toFixed(0)}%)</span>
      <span class="stacked-legend-chip"><i class="dot dot-todo"></i> ${prog.todo} (${prog.todoPct.toFixed(0)}%)</span>
    </div>
  `;
}

function buildGoalExpandedTasksRowHtml(titleLabel, taskList, gInfo) {
  const sortedTasks = [...taskList].sort((a, b) => {
    const pa = parseTaskDMY(a.ngayThucHien), pb = parseTaskDMY(b.ngayThucHien);
    const ta = pa ? new Date(pa.y, pa.m - 1, pa.d).getTime() : 0;
    const tb = pb ? new Date(pb.y, pb.m - 1, pb.d).getTime() : 0;
    return ta - tb;
  });

  const content = !sortedTasks.length
    ? `<div class="goal-tasks-drawer-empty">Không có công việc nào trong mục này.</div>`
    : `<div class="goal-tasks-drawer-list">
        ${sortedTasks.map((t) => {
          const g = gInfo[t.nhomCongViec];
          const pillCls = t.trangThai === 'Đã hoàn thành' ? 'pill-done' : t.trangThai === 'Đang thực hiện' ? 'pill-doing' : 'pill-todo';
          return `
            <div class="goal-drawer-task-item" data-stats-edit-task="${escapeHtml(t.maCongViec)}" title="Bấm để chỉnh sửa công việc">
              <div class="gdt-left">
                <span class="gdt-title">${escapeHtml(t.tenCongViec)}</span>
                <div class="gdt-meta">
                  <span>📅 ${escapeHtml(t.ngayThucHien)}</span>
                  ${g ? `<span>• ${escapeHtml(g.tenNhomCongViec)}</span>` : ''}
                  <span class="stat-pill ${pillCls}">${escapeHtml(t.trangThai)}</span>
                </div>
              </div>
              <button type="button" class="btn-drawer-edit" data-stats-edit-task="${escapeHtml(t.maCongViec)}">Chỉnh sửa</button>
            </div>
          `;
        }).join('')}
      </div>`;

  return `
    <tr class="goal-tasks-drawer-row">
      <td colspan="16" class="goal-tasks-drawer-cell">
        <div class="goal-tasks-drawer-box">
          <div class="goal-tasks-drawer-head">
            <span>Danh sách công việc: <strong>${escapeHtml(titleLabel)}</strong> (${sortedTasks.length} việc)</span>
            <button type="button" class="btn-drawer-close" data-close-goal-drawer="1">&times; Đóng</button>
          </div>
          ${content}
        </div>
      </td>
    </tr>
  `;
}

function renderGoalStatsTable(year) {
  const el = document.getElementById('goalStatsTable');
  const goals = state.goals.filter((g) => Number(g.namThucHien) === year);
  const gInfo = {}, gOrder = {};
  getAllGroupsSorted().forEach((g, i) => { gInfo[g.maNhomCongViec] = g; gOrder[g.maNhomCongViec] = i; });

  const sorted = [...goals].sort((a, b) => (gOrder[a.nhomCongViec] ?? 9999) - (gOrder[b.nhomCongViec] ?? 9999) || a.thangThucHien - b.thangThucHien);
  const tMap = {};
  state.tasks.forEach((t) => { tMap[t.maCongViec] = t; });

  const allLinkedTaskIds = new Set(state.goalTasks.map((l) => l.maCongViec));
  const unlinkedYearTasks = state.tasks.filter((t) => {
    const p = parseTaskDMY(t.ngayThucHien);
    return p && p.y === year && !allLinkedTaskIds.has(t.maCongViec);
  });

  if (!sorted.length && !unlinkedYearTasks.length) {
    el.innerHTML = `<tbody><tr><td style="padding:24px;color:#64748b;">Chưa có Mục tiêu năm hoặc công việc nào trong năm ${year}.</td></tr></tbody>`;
    return;
  }

  let maxC = 0;
  const rows = sorted.map((gl) => {
    const ids = getLinkedTaskIdsOfGoal(gl.maMucTieu);
    const mc = Array(13).fill(0);
    const tasksOfGoal = [];
    ids.forEach((id) => {
      const t = tMap[id];
      if (!t) return;
      tasksOfGoal.push(t);
      const p = parseTaskDMY(t.ngayThucHien);
      if (p && p.y === year) {
        mc[p.m]++;
        if (mc[p.m] > maxC) maxC = mc[p.m];
      }
    });
    return { key: gl.maMucTieu, gl, mc, tasks: tasksOfGoal, prog: computeTaskProgressStats(ids) };
  });

  const unlinkedMc = Array(13).fill(0);
  unlinkedYearTasks.forEach((t) => {
    const p = parseTaskDMY(t.ngayThucHien);
    if (p && p.y === year) {
      unlinkedMc[p.m]++;
      if (unlinkedMc[p.m] > maxC) maxC = unlinkedMc[p.m];
    }
  });
  const unlinkedProg = computeTaskProgressStats(unlinkedYearTasks.map((t) => t.maCongViec));

  const head = '<th>Nhóm công việc</th><th>Mục tiêu năm (Bấm để xem công việc)</th>' + Array.from({ length: 12 }, (_, i) => `<th>T${i + 1}</th>`).join('') + '<th>Tổng</th><th>Tiến độ thực hiện (% &amp; Số lượng)</th>';

  const goalRowsHtml = rows.map(({ key, gl, mc, tasks, prog }) => {
    const g = gInfo[gl.nhomCongViec];
    const isExpanded = state.expandedGoalStatsKey === key;
    return `
      <tr class="goal-stats-clickable-row ${isExpanded ? 'is-expanded' : ''}" data-goal-stats-key="${escapeHtml(key)}">
        <td class="heatmap-month-label">${g ? `${escapeHtml(g.tenNhomCongViec)} ${getGroupTypeBadgeHtml(g.loaiCongViec)}` : '<span style="color:#64748b;font-style:italic;">Chưa phân nhóm</span>'}</td>
        <td class="goal-stats-name-cell">
          <div class="goal-stats-name-wrap">
            <span class="goal-expand-caret">${isExpanded ? '▾' : '▸'}</span>
            <div>
              <div>${escapeHtml(gl.tenMucTieu)}</div>
              <span style="font-size:11px;color:#64748b;">T${gl.thangThucHien}/${gl.namThucHien}</span>
            </div>
          </div>
        </td>
        ${Array.from({ length: 12 }, (_, i) => `<td style="${getHeatmapCellStyle(mc[i + 1], maxC)}">${mc[i + 1]}</td>`).join('')}
        <td class="heatmap-total-col">${prog.total}</td>
        <td class="goal-stats-progress-cell">${buildGoalProgressBarHtml(prog)}</td>
      </tr>
      ${isExpanded ? buildGoalExpandedTasksRowHtml(gl.tenMucTieu, tasks, gInfo) : ''}
    `;
  }).join('');

  const unlinkedKey = '__UNLINKED__';
  const isUnlinkedExpanded = state.expandedGoalStatsKey === unlinkedKey;
  const unlinkedRowHtml = `
    <tr class="goal-stats-clickable-row goal-stats-unlinked-row ${isUnlinkedExpanded ? 'is-expanded' : ''}" data-goal-stats-key="${unlinkedKey}">
      <td class="heatmap-month-label"><span class="unlinked-badge">Không phân mục tiêu</span></td>
      <td class="goal-stats-name-cell">
        <div class="goal-stats-name-wrap">
          <span class="goal-expand-caret">${isUnlinkedExpanded ? '▾' : '▸'}</span>
          <div>
            <div>Công việc không thuộc mục tiêu nào (${year})</div>
            <span style="font-size:11px;color:#64748b;">Các công việc phát sinh độc lập</span>
          </div>
        </div>
      </td>
      ${Array.from({ length: 12 }, (_, i) => `<td style="${getHeatmapCellStyle(unlinkedMc[i + 1], maxC)}">${unlinkedMc[i + 1]}</td>`).join('')}
      <td class="heatmap-total-col">${unlinkedProg.total}</td>
      <td class="goal-stats-progress-cell">${buildGoalProgressBarHtml(unlinkedProg)}</td>
    </tr>
    ${isUnlinkedExpanded ? buildGoalExpandedTasksRowHtml(`Công việc không thuộc mục tiêu nào (${year})`, unlinkedYearTasks, gInfo) : ''}
  `;

  el.innerHTML = `<thead><tr>${head}</tr></thead><tbody>${goalRowsHtml}${unlinkedRowHtml}</tbody>`;

  el.querySelectorAll('[data-goal-stats-key]').forEach((row) => {
    row.addEventListener('click', () => {
      const k = row.dataset.goalStatsKey;
      state.expandedGoalStatsKey = state.expandedGoalStatsKey === k ? null : k;
      renderGoalStatsTable(year);
    });
  });

  el.querySelectorAll('[data-close-goal-drawer]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.expandedGoalStatsKey = null;
      renderGoalStatsTable(year);
    });
  });

  el.querySelectorAll('[data-stats-edit-task]').forEach((item) => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const t = state.tasks.find((x) => x.maCongViec === item.dataset.statsEditTask);
      if (t) openTaskModal(t);
    });
  });
}

/* ==========================================================================
   BIỂU ĐỒ TRÒN TỶ TRỌNG CÔNG VIỆC (TOOLTIP NỔI + SẮP XẾP GIẢM DẦN)
   ========================================================================== */

function getOrCreatePieTooltipEl() {
  if (!pieTooltipEl) {
    pieTooltipEl = document.createElement('div');
    pieTooltipEl.id = 'pieChartTooltip';
    pieTooltipEl.className = 'pie-floating-tooltip hidden';
    pieTooltipEl.setAttribute('role', 'tooltip');
    document.body.appendChild(pieTooltipEl);
  }
  return pieTooltipEl;
}

function hidePieTooltip() {
  if (pieTooltipEl) pieTooltipEl.classList.add('hidden');
}

function positionPieTooltip(event, tipEl) {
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

function renderBothPieCharts() {
  hidePieTooltip();
  const y = state.heatmapYear, sc = state.pieScope, mo = state.pieMonth;
  document.getElementById('piePeriodSubtitle').textContent = sc === 'month' ? `Dữ liệu kỳ: Tháng ${pad2(mo)}/${y}` : `Dữ liệu kỳ: Toàn bộ năm ${y}`;
  const groups = getAllGroupsSorted(), gCnt = {}, gType = {}, tCnt = { 'Cá nhân': 0, 'Công ty': 0 };
  groups.forEach((g) => { gCnt[g.maNhomCongViec] = 0; gType[g.maNhomCongViec] = g.loaiCongViec || 'Cá nhân'; });
  let tot = 0;
  state.tasks.forEach((t) => { const p = parseTaskDMY(t.ngayThucHien); if (!p || p.y !== y || (sc === 'month' && p.m !== mo)) return; gCnt[t.nhomCongViec] = (gCnt[t.nhomCongViec] || 0) + 1; tCnt[gType[t.nhomCongViec] || 'Cá nhân']++; tot++; });

  const groupItems = groups.map((g, i) => ({
    name: g.tenNhomCongViec,
    count: gCnt[g.maNhomCongViec] || 0,
    pct: tot ? ((gCnt[g.maNhomCongViec] || 0) / tot) * 100 : 0,
    color: PIE_PALETTE[i % PIE_PALETTE.length]
  }));
  const typeItems = ['Cá nhân', 'Công ty'].map((n) => ({
    name: n,
    count: tCnt[n] || 0,
    pct: tot ? ((tCnt[n] || 0) / tot) * 100 : 0,
    color: TYPE_COLORS[n]
  }));

  drawDonutSvg(groupItems, tot, document.getElementById('pieChartContainer'), document.getElementById('pieLegendContainer'), 'Nhóm công việc');
  drawDonutSvg(typeItems, tot, document.getElementById('typePieChartContainer'), document.getElementById('typePieLegendContainer'), 'Loại công việc');
}

function drawDonutSvg(items, total, chartEl, legendEl, labelType = 'Nhóm công việc') {
  if (!chartEl || !legendEl) return;

  // Sắp xếp tỷ lệ từ cao xuống thấp (bằng nhau thì xếp theo tên tiếng Việt)
  const indexedItems = [...items]
    .sort((a, b) => b.count - a.count || b.pct - a.pct || a.name.localeCompare(b.name, 'vi'))
    .map((it, idx) => ({ ...it, _idx: idx }));

  const itemByIdx = {};
  indexedItems.forEach((it) => { itemByIdx[it._idx] = it; });

  legendEl.innerHTML = indexedItems.map((it) => `
    <div class="pie-legend-row" data-legend-idx="${it._idx}">
      <div class="pie-legend-left">
        <span class="pie-color-swatch" style="background:${it.color};"></span>
        <span>${escapeHtml(it.name)}</span>
      </div>
      <div class="pie-legend-right">
        <span class="pie-count-badge">${it.count} việc</span>
        <span class="pie-pct-badge">${it.pct.toFixed(1)}%</span>
      </div>
    </div>
  `).join('');

  if (!total) {
    chartEl.innerHTML = `<div class="pie-empty-state">Chưa có công việc nào trong kỳ này</div>`;
    return;
  }

  const nz = indexedItems.filter((i) => i.count > 0);
  const cx = 105, cy = 105, r = 92;
  let svg = '';

  if (nz.length === 1) {
    const it = nz[0];
    svg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${it.color}" stroke="#fff" stroke-width="2" class="pie-slice" data-slice-idx="${it._idx}"><title>${escapeHtml(it.name)} — Tổng: ${it.count} công việc (${it.pct.toFixed(1)}%)</title></circle>`;
  } else {
    let a = -Math.PI / 2;
    nz.forEach((it) => {
      const sa = (it.count / total) * Math.PI * 2;
      const ea = a + sa;
      svg += `<path d="M ${cx} ${cy} L ${(cx + r * Math.cos(a)).toFixed(3)} ${(cy + r * Math.sin(a)).toFixed(3)} A ${r} ${r} 0 ${sa > Math.PI ? 1 : 0} 1 ${(cx + r * Math.cos(ea)).toFixed(3)} ${(cy + r * Math.sin(ea)).toFixed(3)} Z" fill="${it.color}" stroke="#fff" stroke-width="2" class="pie-slice" data-slice-idx="${it._idx}"><title>${escapeHtml(it.name)} — Tổng: ${it.count} công việc (${it.pct.toFixed(1)}%)</title></path>`;
      a = ea;
    });
  }

  chartEl.innerHTML = `
    <svg width="210" height="210" viewBox="0 0 210 210">
      ${svg}
      <circle cx="${cx}" cy="${cy}" r="48" fill="#fff"></circle>
      <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="21" font-weight="800" fill="#0f172a" style="pointer-events:none;">${total}</text>
      <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#64748b" style="pointer-events:none;">CÔNG VIỆC</text>
    </svg>
  `;

  const svgEl = chartEl.querySelector('svg');
  const setActivePair = (idxStr) => {
    svgEl.classList.toggle('has-slice-hover', idxStr !== null);
    chartEl.querySelectorAll('.pie-slice').forEach((s) => {
      s.classList.toggle('is-active', idxStr !== null && s.dataset.sliceIdx === idxStr);
    });
    legendEl.querySelectorAll('.pie-legend-row').forEach((row) => {
      row.classList.toggle('is-active', idxStr !== null && row.dataset.legendIdx === idxStr);
    });
  };

  const showTooltipForItem = (event, it) => {
    const tipEl = getOrCreatePieTooltipEl();
    tipEl.innerHTML = `
      <div class="pie-tt-head">
        <span class="pie-color-swatch" style="background:${it.color};"></span>
        <span class="pie-tt-title">${escapeHtml(it.name)}</span>
      </div>
      <div class="pie-tt-type">${escapeHtml(labelType)}</div>
      <div class="pie-tt-metrics">
        <div class="pie-tt-row">
          <span>Tổng số công việc</span>
          <strong>${it.count} công việc</strong>
        </div>
        <div class="pie-tt-row">
          <span>Tỷ lệ</span>
          <strong class="pie-tt-pct">${it.pct.toFixed(1)}%</strong>
        </div>
      </div>
    `;
    tipEl.classList.remove('hidden');
    positionPieTooltip(event, tipEl);
  };

  chartEl.querySelectorAll('.pie-slice').forEach((slice) => {
    const idxStr = slice.dataset.sliceIdx;
    const it = itemByIdx[idxStr];
    if (!it) return;

    slice.addEventListener('mouseenter', (e) => {
      setActivePair(idxStr);
      showTooltipForItem(e, it);
    });
    slice.addEventListener('mousemove', (e) => {
      const tipEl = getOrCreatePieTooltipEl();
      if (!tipEl.classList.contains('hidden')) {
        positionPieTooltip(e, tipEl);
      }
    });
    slice.addEventListener('mouseleave', () => {
      setActivePair(null);
      hidePieTooltip();
    });
  });

  svgEl.addEventListener('mouseleave', () => {
    setActivePair(null);
    hidePieTooltip();
  });

  // Rê chuột vào dòng danh sách bên dưới cũng làm nổi bật phần tương ứng trên biểu đồ
  legendEl.querySelectorAll('.pie-legend-row').forEach((row) => {
    const idxStr = row.dataset.legendIdx;
    row.addEventListener('mouseenter', () => setActivePair(idxStr));
    row.addEventListener('mouseleave', () => setActivePair(null));
  });
}

/* ==========================================================================
   HÀNH TRÌNH PHÁT TRIỂN BẢN THÂN (KHO SÁCH + KHOÁ HỌC)
   ========================================================================== */

function buildGrowthHeatmapHtml(year, bookDayCounts, courseDayCounts) {
  const now = getVietnamNow();
  let maxDay = 0;
  for (let m = 0; m < 12; m++) {
    for (let d = 1; d <= 31; d++) {
      const sum = bookDayCounts[m][d] + courseDayCounts[m][d];
      if (sum > maxDay) maxDay = sum;
    }
  }

  const head = '<th>Tháng \\ Ngày</th>' + Array.from({ length: 31 }, (_, i) => `<th>${i + 1}</th>`).join('') + '<th>Tổng</th>';
  let body = '';

  for (let m = 1; m <= 12; m++) {
    const days = new Date(year, m, 0).getDate();
    let monthTotal = 0;
    let cells = `<td class="heatmap-month-label">Tháng ${m}</td>`;

    for (let d = 1; d <= 31; d++) {
      if (d > days) {
        cells += `<td class="heatmap-invalid-day"></td>`;
        continue;
      }
      const bVal = bookDayCounts[m - 1][d];
      const cVal = courseDayCounts[m - 1][d];
      const sum = bVal + cVal;
      monthTotal += sum;
      const tip = `${pad2(d)}/${pad2(m)}/${year}: ${sum} tiến độ (Sách: ${bVal} • Khoá học: ${cVal})`;
      const isToday = year === now.getFullYear() && m === now.getMonth() + 1 && d === now.getDate();

      cells += isToday
        ? `<td class="heatmap-today-cell" title="${escapeHtml(tip)}">${sum}</td>`
        : `<td style="${getGrowthHeatmapCellStyle(sum, maxDay)}" title="${escapeHtml(tip)}">${sum}</td>`;
    }

    body += `<tr>${cells}<td class="heatmap-total-col growth-total-col">${monthTotal}</td></tr>`;
  }

  return `<table class="heatmap-table growth-heatmap-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function buildGrowthMonthlyStackedChartHtml(year, bookMonthCounts, courseMonthCounts) {
  const monthTotals = Array.from({ length: 12 }, (_, i) => bookMonthCounts[i] + courseMonthCounts[i]);
  const w = 920, h = 285, pl = 48, pr = 28, pt = 34, pb = 42;
  const pw = w - pl - pr, ph = h - pt - pb;
  const yMax = Math.ceil(Math.max(...monthTotals, 4) / 4) * 4;

  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const y = pt + ph - (ph * i) / 4;
    grid += `
      <line x1="${pl}" y1="${y}" x2="${w - pr}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="${i === 0 ? 'none' : '4 4'}" />
      <text x="${pl - 10}" y="${y + 4}" text-anchor="end" font-size="11.5" font-weight="600" fill="#64748b">${Math.round((yMax / 4) * i)}</text>
    `;
  }

  const slotW = pw / 12;
  const barW = Math.min(44, slotW * 0.6);

  const bars = monthTotals.map((tot, i) => {
    const bCnt = bookMonthCounts[i];
    const cCnt = courseMonthCounts[i];
    const cx = pl + slotW * i + slotW / 2;
    const x = cx - barW / 2;

    const bH = (bCnt / yMax) * ph;
    const cH = (cCnt / yMax) * ph;
    const bY = pt + ph - bH;
    const cY = bY - cH;
    const topY = tot > 0 ? (cCnt > 0 ? cY : bY) - 8 : pt + ph - 8;
    const tip = `Tháng ${i + 1}/${year}: ${tot} tiến độ (Sách: ${bCnt} • Khoá học: ${cCnt})`;

    const bookRect = bCnt > 0
      ? `<rect x="${x.toFixed(1)}" y="${bY.toFixed(1)}" width="${barW.toFixed(1)}" height="${bH.toFixed(1)}" rx="${cCnt > 0 ? 2 : 5}" fill="#10b981" stroke="#ffffff" stroke-width="1" />`
      : '';
    const courseRect = cCnt > 0
      ? `<rect x="${x.toFixed(1)}" y="${cY.toFixed(1)}" width="${barW.toFixed(1)}" height="${cH.toFixed(1)}" rx="5" fill="#6366f1" stroke="#ffffff" stroke-width="1" />`
      : '';

    return `
      <g class="growth-bar-group">
        <title>${escapeHtml(tip)}</title>
        ${tot === 0 ? `<rect x="${x.toFixed(1)}" y="${(pt + ph - 2).toFixed(1)}" width="${barW.toFixed(1)}" height="2" rx="1" fill="#e2e8f0" />` : ''}
        ${bookRect}
        ${courseRect}
        <text x="${cx.toFixed(1)}" y="${topY.toFixed(1)}" text-anchor="middle" font-size="12" font-weight="800" fill="${tot > 0 ? '#0f172a' : '#94a3b8'}">${tot}</text>
        <text x="${cx.toFixed(1)}" y="${h - 14}" text-anchor="middle" font-size="12" font-weight="700" fill="#334155">T${i + 1}</text>
      </g>
    `;
  }).join('');

  return `
    <div class="growth-bar-chart-wrap">
      <svg class="line-chart-svg" viewBox="0 0 ${w} ${h}">
        ${grid}
        ${bars}
      </svg>
    </div>
  `;
}

function buildGrowthProgressCardHtml(item) {
  const isBook = item.kind === 'book';
  const total = item.total;
  const donePct = total ? (item.done / total) * 100 : 0;
  const doingPct = total ? (item.doing / total) * 100 : 0;
  const todoPct = total ? (item.todo / total) * 100 : 0;

  const isCompleted = item.status === 'Đã đọc' || item.status === 'Đã học';
  const statusCls = isCompleted ? 'pill-done' : (isBook ? 'pill-doing' : 'growth-pill-learning');
  const doneFillCls = isBook ? 'growth-seg-book-done' : 'growth-seg-course-done';
  const attr = isBook
    ? `data-growth-open-book="${escapeHtml(item.id)}"`
    : `data-growth-open-course="${escapeHtml(item.id)}"`;

  const thumbHtml = item.image
    ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" class="growth-thumb-img ${isBook ? 'is-book' : 'is-course'}" loading="lazy" />`
    : `<div class="growth-thumb-fallback ${isBook ? 'is-book' : 'is-course'}">${isBook ? '📚' : '🎓'}</div>`;

  const dateTags = [];
  if (item.startDate) dateTags.push(`Bắt đầu: ${escapeHtml(item.startDate)}`);
  if (item.endDate) dateTags.push(`Hoàn thành: ${escapeHtml(item.endDate)}`);

  return `
    <div class="growth-item-card" ${attr} title="Bấm để mở trang chi tiết ${isBook ? 'cuốn sách' : 'khoá học'}">
      ${thumbHtml}
      <div class="growth-item-main">
        <div class="growth-item-top">
          <span class="growth-item-title">${escapeHtml(item.title)}</span>
          <span class="stat-pill ${statusCls}">${escapeHtml(item.status)}</span>
        </div>
        ${item.subtitle ? `<div class="growth-item-sub">${escapeHtml(item.subtitle)}</div>` : ''}
        ${dateTags.length ? `<div class="growth-item-dates">${dateTags.join(' • ')}</div>` : ''}
        ${total > 0 ? `
          <div class="growth-progress-track">
            <div class="${doneFillCls}" style="width:${donePct.toFixed(1)}%" title="Đã hoàn thành: ${item.done}"></div>
            <div class="growth-seg-doing" style="width:${doingPct.toFixed(1)}%" title="Đang thực hiện: ${item.doing}"></div>
            <div class="growth-seg-todo" style="width:${todoPct.toFixed(1)}%" title="Chưa thực hiện: ${item.todo}"></div>
          </div>
          <div class="growth-item-stats-row">
            <span><strong>${item.done}/${total}</strong> mốc hoàn thành (<strong>${donePct.toFixed(0)}%</strong>)</span>
            <span class="growth-item-breakdown">
              ${item.doing ? `<i class="dot dot-doing"></i> ${item.doing}` : ''}
              ${item.todo ? `<i class="dot dot-todo"></i> ${item.todo}` : ''}
            </span>
          </div>
        ` : `<div class="growth-item-empty-prog">Chưa có mốc tiến độ nào</div>`}
      </div>
    </div>
  `;
}

function renderGrowthStatsSection(year) {
  const yearTextEl = document.getElementById('growthStatsYearText');
  const kpiEl = document.getElementById('growthKpiContainer');
  const noticeEl = document.getElementById('growthStatusNotice');
  const legendBarEl = document.getElementById('growthChartLegendBar');
  const dayLegendEl = document.getElementById('growthDayLegend');
  const chartEl = document.getElementById('growthChartContainer');
  const listEl = document.getElementById('growthProgressListContainer');
  if (!kpiEl || !chartEl || !listEl) return;

  if (yearTextEl) yearTextEl.textContent = `Năm ${year}`;

  const mode = state.growthChartMode === 'month' ? 'month' : 'day';
  document.querySelectorAll('[data-growth-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.growthMode === mode);
  });
  if (dayLegendEl) dayLegendEl.classList.toggle('hidden', mode !== 'day');

  const booksErr = state.booksLoadError || '';
  const coursesErr = state.coursesLoadError || '';
  const needBooks = !state.booksLoaded && !booksErr && typeof triggerBooksLazyLoad === 'function';
  const needCourses = !state.coursesLoaded && !coursesErr && typeof triggerCoursesLazyLoad === 'function';

  if ((needBooks || needCourses) && !growthAwaitPromise) {
    const jobs = [];
    if (needBooks) jobs.push(triggerBooksLazyLoad(false));
    if (needCourses) jobs.push(triggerCoursesLazyLoad(false));
    if (jobs.length) {
      growthAwaitPromise = Promise.all(jobs).finally(() => {
        growthAwaitPromise = null;
        if (state.activePage === 'stats') {
          renderGrowthStatsSection(state.heatmapYear);
        }
      });
    }
  }

  if (noticeEl) {
    if (booksErr || coursesErr) {
      const msgs = [];
      if (booksErr) msgs.push(`Kho sách: ${escapeHtml(booksErr)}`);
      if (coursesErr) msgs.push(`Khoá học: ${escapeHtml(coursesErr)}`);
      noticeEl.className = 'growth-notice-banner is-error';
      noticeEl.innerHTML = `
        <span>Không tải được đầy đủ dữ liệu (${msgs.join(' • ')}).</span>
        <button type="button" class="btn-drawer-edit" data-retry-growth="1">Thử tải lại</button>
      `;
      noticeEl.querySelector('[data-retry-growth]')?.addEventListener('click', () => {
        if (booksErr && typeof triggerBooksLazyLoad === 'function') triggerBooksLazyLoad(true);
        if (coursesErr && typeof triggerCoursesLazyLoad === 'function') triggerCoursesLazyLoad(true);
        renderGrowthStatsSection(state.heatmapYear);
      });
    } else if (!state.booksLoaded || !state.coursesLoaded) {
      noticeEl.className = 'growth-notice-banner is-loading';
      noticeEl.innerHTML = `<span>⏳ Đang tải đồng bộ dữ liệu Kho sách &amp; Khoá học ở chế độ nền...</span>`;
    } else {
      noticeEl.className = 'hidden';
      noticeEl.innerHTML = '';
    }
  }

  const books = state.books || [];
  const bookProgress = state.bookProgress || [];
  const courses = state.courses || [];
  const courseProgress = state.courseProgress || [];

  const bookDayCounts = Array.from({ length: 12 }, () => Array(32).fill(0));
  const courseDayCounts = Array.from({ length: 12 }, () => Array(32).fill(0));
  const bookMonthCounts = Array(12).fill(0);
  const courseMonthCounts = Array(12).fill(0);
  const activeDaySet = new Set();

  let totalBookDoneYear = 0;
  bookProgress.forEach((pr) => {
    if (pr.trangThai !== 'Đã hoàn thành') return;
    const p = parseTaskDMY(pr.ngayThucHien);
    if (!p || p.y !== year || p.m < 1 || p.m > 12 || p.d < 1 || p.d > 31) return;
    bookDayCounts[p.m - 1][p.d]++;
    bookMonthCounts[p.m - 1]++;
    activeDaySet.add(`${p.m}-${p.d}`);
    totalBookDoneYear++;
  });

  let totalCourseDoneYear = 0;
  courseProgress.forEach((pr) => {
    if (pr.trangThai !== 'Đã hoàn thành') return;
    const p = parseTaskDMY(pr.ngayThucHien);
    if (!p || p.y !== year || p.m < 1 || p.m > 12 || p.d < 1 || p.d > 31) return;
    courseDayCounts[p.m - 1][p.d]++;
    courseMonthCounts[p.m - 1]++;
    activeDaySet.add(`${p.m}-${p.d}`);
    totalCourseDoneYear++;
  });

  const totalCombinedYear = totalBookDoneYear + totalCourseDoneYear;

  const visibleBooks = books
    .filter((b) => {
      if (b.trangThaiDoc === 'Đang đọc') return true;
      if (b.trangThaiDoc === 'Đã đọc' && b.ngayHoanThanh) {
        const p = parseTaskDMY(b.ngayHoanThanh);
        return Boolean(p && p.y === year);
      }
      return false;
    })
    .sort((a, b) => {
      const rankA = a.trangThaiDoc === 'Đang đọc' ? 0 : 1;
      const rankB = b.trangThaiDoc === 'Đang đọc' ? 0 : 1;
      if (rankA !== rankB) return rankA - rankB;
      if (rankA === 1) return toGrowthDmyTs(b.ngayHoanThanh) - toGrowthDmyTs(a.ngayHoanThanh);
      return a.tenSach.localeCompare(b.tenSach, 'vi');
    });

  const visibleCourses = courses
    .filter((c) => {
      if (c.trangThaiHoc === 'Đang học') return true;
      if (c.trangThaiHoc === 'Đã học' && c.ngayHoanThanh) {
        const p = parseTaskDMY(c.ngayHoanThanh);
        return Boolean(p && p.y === year);
      }
      return false;
    })
    .sort((a, b) => {
      const rankA = a.trangThaiHoc === 'Đang học' ? 0 : 1;
      const rankB = b.trangThaiHoc === 'Đang học' ? 0 : 1;
      if (rankA !== rankB) return rankA - rankB;
      if (rankA === 1) return toGrowthDmyTs(b.ngayHoanThanh) - toGrowthDmyTs(a.ngayHoanThanh);
      return a.tenKhoaHoc.localeCompare(b.tenKhoaHoc, 'vi');
    });

  const booksDoneCount = visibleBooks.filter((b) => b.trangThaiDoc === 'Đã đọc').length;
  const coursesDoneCount = visibleCourses.filter((c) => c.trangThaiHoc === 'Đã học').length;

  kpiEl.innerHTML = `
    <div class="growth-kpi-card kpi-total">
      <span class="gk-label">Tổng tiến độ hoàn thành</span>
      <strong class="gk-value">${totalCombinedYear}</strong>
      <span class="gk-sub">📚 ${totalBookDoneYear} sách • 🎓 ${totalCourseDoneYear} khoá học</span>
    </div>
    <div class="growth-kpi-card kpi-book">
      <span class="gk-label">Tiến độ đọc sách</span>
      <strong class="gk-value">${totalBookDoneYear}</strong>
      <span class="gk-sub">Hoàn thành ${booksDoneCount} cuốn năm ${year}</span>
    </div>
    <div class="growth-kpi-card kpi-course">
      <span class="gk-label">Tiến độ khoá học</span>
      <strong class="gk-value">${totalCourseDoneYear}</strong>
      <span class="gk-sub">Hoàn thành ${coursesDoneCount} khoá năm ${year}</span>
    </div>
    <div class="growth-kpi-card kpi-days">
      <span class="gk-label">Số ngày có học / đọc</span>
      <strong class="gk-value">${activeDaySet.size}</strong>
      <span class="gk-sub">Ngày có ít nhất 1 mốc hoàn thành</span>
    </div>
  `;

  if (legendBarEl) {
    legendBarEl.innerHTML = mode === 'month'
      ? `
        <span class="growth-leg-item"><i class="growth-swatch swatch-book"></i> Tiến độ đọc sách (${totalBookDoneYear})</span>
        <span class="growth-leg-item"><i class="growth-swatch swatch-course"></i> Tiến độ khoá học (${totalCourseDoneYear})</span>
        <span class="growth-leg-note">Di chuột lên từng cột để xem chi tiết</span>
      `
      : `
        <span class="growth-leg-note">Mỗi ô thể hiện tổng tiến độ đọc sách + khoá học đã hoàn thành trong ngày (di chuột để xem chi tiết)</span>
      `;
  }

  chartEl.innerHTML = mode === 'month'
    ? buildGrowthMonthlyStackedChartHtml(year, bookMonthCounts, courseMonthCounts)
    : buildGrowthHeatmapHtml(year, bookDayCounts, courseDayCounts);

  const bookItemsHtml = !visibleBooks.length
    ? `<div class="growth-empty-state">Chưa có cuốn sách nào đang đọc hoặc hoàn thành trong năm ${year}.</div>`
    : visibleBooks.map((b) => {
        const list = bookProgress.filter((p) => p.maSach === b.maSach);
        return buildGrowthProgressCardHtml({
          kind: 'book',
          id: b.maSach,
          title: b.tenSach,
          subtitle: b.tacGia ? `Tác giả: ${b.tacGia}` : '',
          image: b.hinhAnh || '',
          status: b.trangThaiDoc,
          startDate: b.ngayBatDau,
          endDate: b.ngayHoanThanh,
          total: list.length,
          done: list.filter((x) => x.trangThai === 'Đã hoàn thành').length,
          doing: list.filter((x) => x.trangThai === 'Đang thực hiện').length,
          todo: list.filter((x) => x.trangThai === 'Chưa thực hiện').length
        });
      }).join('');

  const courseItemsHtml = !visibleCourses.length
    ? `<div class="growth-empty-state">Chưa có khoá học nào đang học hoặc hoàn thành trong năm ${year}.</div>`
    : visibleCourses.map((c) => {
        const list = courseProgress.filter((p) => p.maKhoaHoc === c.maKhoaHoc);
        return buildGrowthProgressCardHtml({
          kind: 'course',
          id: c.maKhoaHoc,
          title: c.tenKhoaHoc,
          subtitle: c.moTa || '',
          image: c.hinhAnh || '',
          status: c.trangThaiHoc,
          startDate: c.ngayBatDau,
          endDate: c.ngayHoanThanh,
          total: list.length,
          done: list.filter((x) => x.trangThai === 'Đã hoàn thành').length,
          doing: list.filter((x) => x.trangThai === 'Đang thực hiện').length,
          todo: list.filter((x) => x.trangThai === 'Chưa thực hiện').length
        });
      }).join('');

  listEl.innerHTML = `
    <div class="growth-group-box">
      <div class="growth-group-head">
        <h4>📚 Tiến độ từng cuốn sách</h4>
        <span class="growth-count-badge badge-book">${visibleBooks.length} cuốn</span>
      </div>
      <div class="growth-item-list">${bookItemsHtml}</div>
    </div>

    <div class="growth-group-box">
      <div class="growth-group-head">
        <h4>🎓 Tiến độ từng khoá học</h4>
        <span class="growth-count-badge badge-course">${visibleCourses.length} khoá</span>
      </div>
      <div class="growth-item-list">${courseItemsHtml}</div>
    </div>
  `;

  listEl.querySelectorAll('[data-growth-open-book]').forEach((card) => {
    card.addEventListener('click', async () => {
      const bookId = card.dataset.growthOpenBook;
      if (typeof switchPage === 'function') {
        await switchPage('books');
        state.selectedBookId = bookId;
        if (typeof renderBooksPage === 'function') renderBooksPage();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });

  listEl.querySelectorAll('[data-growth-open-course]').forEach((card) => {
    card.addEventListener('click', async () => {
      const courseId = card.dataset.growthOpenCourse;
      if (typeof switchPage === 'function') {
        await switchPage('courses');
        state.selectedCourseId = courseId;
        if (typeof renderCoursesPage === 'function') renderCoursesPage();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });
}

function bindStatsEvents() {
  if (!pieTooltipGlobalBound) {
    pieTooltipGlobalBound = true;
    window.addEventListener('scroll', hidePieTooltip, true);
    window.addEventListener('blur', hidePieTooltip);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hidePieTooltip(); });
  }

  document.getElementById('btnPrevYear').addEventListener('click', () => {
    const btn = document.getElementById('btnPrevYear');
    withClickGuard('statsPrevYear', btn, async () => {
      state.heatmapYear--;
      state.expandedGoalStatsKey = null;
      await renderCurrentPage();
    });
  });

  document.getElementById('btnNextYear').addEventListener('click', () => {
    const btn = document.getElementById('btnNextYear');
    withClickGuard('statsNextYear', btn, async () => {
      state.heatmapYear++;
      state.expandedGoalStatsKey = null;
      await renderCurrentPage();
    });
  });

  document.getElementById('heatmapGroupFilter').addEventListener('change', (e) => { state.heatmapGroupFilter = e.target.value; renderDayMonthHeatmap(state.heatmapYear); });
  document.getElementById('lineChartGroupFilter').addEventListener('change', (e) => { state.lineChartGroupFilter = e.target.value; renderMonthlyLineChart(state.heatmapYear); });
  document.getElementById('pieScopeSelect').addEventListener('change', (e) => { state.pieScope = e.target.value; document.getElementById('pieMonthSelect').classList.toggle('hidden', state.pieScope !== 'month'); renderBothPieCharts(); });
  document.getElementById('pieMonthSelect').addEventListener('change', (e) => { state.pieMonth = parseInt(e.target.value, 10); renderBothPieCharts(); });

  document.querySelectorAll('[data-growth-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.growthMode;
      if (state.growthChartMode === nextMode) return;
      state.growthChartMode = nextMode;
      renderGrowthStatsSection(state.heatmapYear);
    });
  });
}
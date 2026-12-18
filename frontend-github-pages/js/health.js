/**
 * TRANG SỨC KHOẺ: Lịch tháng + Biểu đồ đường Giờ Thức / Giờ Ngủ / Số giờ ngủ
 */

state.sleepLogs = state.sleepLogs || [];
state.healthAnchorDate = state.healthAnchorDate || getVietnamNow();
state.loadedSleepYears = state.loadedSleepYears || new Set();

function timeStrToMins(hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{1,2})$/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function minsToTimeStr(mins) {
  if (mins === null || isNaN(mins)) return '--:--';
  let v = Math.round(mins) % 1440;
  if (v < 0) v += 1440;
  return `${pad2(Math.floor(v / 60))}:${pad2(v % 60)}`;
}

function minsToDurationStr(mins) {
  if (mins === null || isNaN(mins) || mins < 0) return '--:--';
  const r = Math.round(mins);
  return `${pad2(Math.floor(r / 60))}:${pad2(r % 60)}`;
}

function getPrevDateDMY(dmy) {
  const p = parseTaskDMY(dmy);
  if (!p) return '';
  const dt = new Date(p.y, p.m - 1, p.d);
  dt.setDate(dt.getDate() - 1);
  return formatDateDMY(dt);
}

function getWakeColorClass(hhmm) {
  const m = timeStrToMins(hhmm);
  if (m === null) return '';
  return m >= 300 && m <= 480 ? 'hp-green' : 'hp-red';
}

function getSleepColorClass(hhmm) {
  const m = timeStrToMins(hhmm);
  if (m === null) return '';
  return m >= 1320 && m <= 1380 ? 'hp-green' : 'hp-red';
}

function getDurationColorClass(hhmm) {
  const m = timeStrToMins(hhmm);
  if (m === null) return '';
  if (m >= 420 && m <= 480) return 'hp-green';
  if (m >= 360 && m < 420) return 'hp-yellow';
  return 'hp-red';
}

function getDaySleepEntry(dmy) {
  const wakeRec = state.sleepLogs.find((r) => r.ngay === dmy && r.thucNgu === 'Giờ Thức');
  const sleepRec = state.sleepLogs.find((r) => r.ngay === dmy && r.thucNgu === 'Giờ Ngủ');
  return {
    gioThuc: wakeRec ? wakeRec.gio : '',
    gioNgu: sleepRec ? sleepRec.gio : '',
    soGioNgu: wakeRec ? wakeRec.soGioNgu : ''
  };
}

async function ensureSleepYearLoaded(year, forceReload = false) {
  const y = Number(year);
  if (!forceReload && state.loadedSleepYears.has(y)) return true;

  const res = await callApi('getSleepLogs', { year: y }, true, `Đang tải dữ liệu sức khoẻ năm ${y}...`);
  if (!res || !res.success) return false;

  const map = new Map(state.sleepLogs.map((r) => [`${r.ngay}__${r.thucNgu}`, r]));
  (res.sleepLogs || []).forEach((r) => map.set(`${r.ngay}__${r.thucNgu}`, r));
  state.sleepLogs = Array.from(map.values());
  state.loadedSleepYears.add(y);
  return true;
}

function renderHealthAverages(y, m) {
  const wakeMins = [];
  const sleepMinsAdjusted = [];
  const durMins = [];

  state.sleepLogs.forEach((r) => {
    const p = parseTaskDMY(r.ngay);
    if (!p || p.y !== y || p.m !== m + 1) return;

    if (r.thucNgu === 'Giờ Thức' && r.gio) {
      const wm = timeStrToMins(r.gio);
      if (wm !== null) wakeMins.push(wm);
      if (r.soGioNgu) {
        const dm = timeStrToMins(r.soGioNgu);
        if (dm !== null) durMins.push(dm);
      }
    }
    if (r.thucNgu === 'Giờ Ngủ' && r.gio) {
      let sm = timeStrToMins(r.gio);
      if (sm !== null) {
        if (sm < 12 * 60) sm += 24 * 60;
        sleepMinsAdjusted.push(sm);
      }
    }
  });

  const avgWakeEl = document.getElementById('avgWakeTime');
  const avgSleepEl = document.getElementById('avgSleepTime');
  const avgDurEl = document.getElementById('avgSleepDuration');

  if (wakeMins.length) {
    const wAvg = wakeMins.reduce((a, b) => a + b, 0) / wakeMins.length;
    const str = minsToTimeStr(wAvg);
    avgWakeEl.textContent = str;
    avgWakeEl.className = 'avg-value ' + (getWakeColorClass(str) === 'hp-green' ? 'is-good' : 'is-bad');
  } else {
    avgWakeEl.textContent = '--:--';
    avgWakeEl.className = 'avg-value';
  }

  if (sleepMinsAdjusted.length) {
    const sAvg = sleepMinsAdjusted.reduce((a, b) => a + b, 0) / sleepMinsAdjusted.length;
    const str = minsToTimeStr(sAvg);
    avgSleepEl.textContent = str;
    avgSleepEl.className = 'avg-value ' + (getSleepColorClass(str) === 'hp-green' ? 'is-good' : 'is-bad');
  } else {
    avgSleepEl.textContent = '--:--';
    avgSleepEl.className = 'avg-value';
  }

  if (durMins.length) {
    const dAvg = durMins.reduce((a, b) => a + b, 0) / durMins.length;
    const str = minsToDurationStr(dAvg);
    const cls = getDurationColorClass(str);
    avgDurEl.textContent = str;
    avgDurEl.className = 'avg-value ' + (cls === 'hp-green' ? 'is-good' : cls === 'hp-yellow' ? 'is-warn' : 'is-bad');
  } else {
    avgDurEl.textContent = '--:--';
    avgDurEl.className = 'avg-value';
  }
}

/* ==========================================================================
   BIỂU ĐỒ ĐƯỜNG: 1 TRỤC THỜI GIAN LIÊN TỤC (21:00 -> 09:30)
   Tách rõ 2 đường Giờ Ngủ (dưới) & Giờ Thức (trên), ở giữa là Số giờ ngủ
   ========================================================================== */

function buildSmoothPath(points) {
  if (points.length < 2) return '';
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = (prev.x + curr.x) / 2;
    d += ` C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return d;
}

function renderHealthLineChart(y, m) {
  const wrap = document.getElementById('healthLineChartWrap');
  if (!wrap) return;

  const daysInM = new Date(y, m + 1, 0).getDate();
  const wakePtsRaw = [];
  const sleepPtsRaw = [];
  const sleepBands = []; // Các cột dọc nối Giờ Ngủ đêm trước -> Giờ Thức sáng ngày D

  // Trục Y liên tục theo phút: 21:00 (1260) -> 09:30 hôm sau (2010)
  const axisMin = 21 * 60;          // 21:00
  const axisMax = 33 * 60 + 30;     // 09:30 sáng hôm sau

  const toContinuousSleepMins = (hhmm) => {
    let sm = timeStrToMins(hhmm);
    if (sm === null) return null;
    if (sm < 12 * 60) sm += 1440; // 00:30 -> 24:30
    return sm;
  };

  const toContinuousWakeMins = (hhmm) => {
    const wm = timeStrToMins(hhmm);
    if (wm === null) return null;
    return wm + 1440; // 06:30 -> 30:30
  };

  for (let day = 1; day <= daysInM; day++) {
    const dStr = `${pad2(day)}/${pad2(m + 1)}/${y}`;
    const prevDmy = getPrevDateDMY(dStr);
    const entry = getDaySleepEntry(dStr);
    const prevEntry = getDaySleepEntry(prevDmy);

    if (entry.gioThuc) {
      const wmCont = toContinuousWakeMins(entry.gioThuc);
      if (wmCont !== null) {
        wakePtsRaw.push({ day, dStr, time: entry.gioThuc, mins: wmCont, dur: entry.soGioNgu });
      }
    }

    if (entry.gioNgu) {
      const smCont = toContinuousSleepMins(entry.gioNgu);
      if (smCont !== null) {
        sleepPtsRaw.push({ day, dStr, time: entry.gioNgu, mins: smCont });
      }
    }

    // Dải kết nối Số giờ ngủ: Giờ Ngủ hôm trước -> Giờ Thức hôm nay
    if (entry.gioThuc && prevEntry.gioNgu) {
      const sPrev = toContinuousSleepMins(prevEntry.gioNgu);
      const wNow = toContinuousWakeMins(entry.gioThuc);
      if (sPrev !== null && wNow !== null) {
        sleepBands.push({
          day,
          dStr,
          sMins: sPrev,
          wMins: wNow,
          sTime: prevEntry.gioNgu,
          wTime: entry.gioThuc,
          dur: entry.soGioNgu || minsToDurationStr(Math.max(0, wNow - sPrev))
        });
      }
    }
  }

  if (!wakePtsRaw.length && !sleepPtsRaw.length) {
    wrap.innerHTML = `<div class="hc-empty-state">Chưa có dữ liệu Giờ Thức / Giờ Ngủ trong tháng ${pad2(m + 1)}/${y}. Hãy bấm vào một ô ngày bên dưới để bắt đầu nhé! 🌱</div>`;
    return;
  }

  const W = 980, H = 310;
  const padL = 58, padR = 28, padT = 24, padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (day) => padL + ((day - 1) / Math.max(1, daysInM - 1)) * plotW;
  const yOf = (contMins) => {
    const clamped = Math.min(axisMax, Math.max(axisMin, contMins));
    // Giờ Ngủ (nhỏ hơn, ~22:00) nằm dưới; Giờ Thức (lớn hơn, ~06:30) nằm trên
    return padT + plotH - ((clamped - axisMin) / (axisMax - axisMin)) * plotH;
  };

  const wakePoints = wakePtsRaw.map((p) => ({ ...p, x: xOf(p.day), y: yOf(p.mins) }));
  const sleepPoints = sleepPtsRaw.map((p) => ({ ...p, x: xOf(p.day), y: yOf(p.mins) }));

  const wakePath = buildSmoothPath(wakePoints);
  const sleepPath = buildSmoothPath(sleepPoints);

  // Vạch giờ chuẩn rõ ràng (21:00, 22:00, 23:00, 00:00, 02:00, 04:00, 05:00, 06:00, 07:00, 08:00, 09:00)
  const yTickMins = [
    21 * 60, 22 * 60, 23 * 60, 24 * 60,
    26 * 60, 28 * 60, 29 * 60, 30 * 60, 31 * 60, 32 * 60, 33 * 60
  ];
  const gridHtml = yTickMins.map((cm) => {
    const yy = yOf(cm);
    const label = minsToTimeStr(cm % 1440);
    const isHighlight = cm === 22 * 60 || cm === 23 * 60 || cm === 29 * 60 || cm === 32 * 60;
    return `
      <line x1="${padL}" y1="${yy.toFixed(1)}" x2="${W - padR}" y2="${yy.toFixed(1)}"
        stroke="${isHighlight ? '#cbd5e1' : '#eef2f6'}" stroke-dasharray="${isHighlight ? '5 4' : '2 3'}" />
      <text x="${padL - 10}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-size="11"
        font-weight="${isHighlight ? '800' : '600'}" fill="${cm >= 29 * 60 ? '#d97706' : cm <= 24 * 60 ? '#4f46e5' : '#94a3b8'}">${label}</text>
    `;
  }).join('');

  // 2 vùng chuẩn xanh lá dịu: Giờ Ngủ (22:00–23:00) và Giờ Thức (05:00–08:00)
  const sleepBandTop = yOf(23 * 60);
  const sleepBandH = yOf(22 * 60) - sleepBandTop;
  const wakeBandTop = yOf(32 * 60);
  const wakeBandH = yOf(29 * 60) - wakeBandTop;

  // Các thanh dọc thể hiện khoảng Số giờ ngủ mỗi ngày (màu xanh lá / vàng / đỏ dịu)
  const bandsHtml = sleepBands.map((b) => {
    const x = xOf(b.day);
    const yTop = yOf(b.wMins);
    const yBot = yOf(b.sMins);
    const h = Math.max(4, yBot - yTop);
    const cls = getDurationColorClass(b.dur);
    const color = cls === 'hp-green' ? '#10b981' : cls === 'hp-yellow' ? '#f59e0b' : '#ef4444';
    const yMid = (yTop + yBot) / 2;

    return `
      <g>
        <rect x="${(x - 6).toFixed(1)}" y="${yTop.toFixed(1)}" width="12" height="${h.toFixed(1)}"
          rx="6" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-opacity="0.45" stroke-width="1" />
        <text x="${x.toFixed(1)}" y="${(yMid + 3).toFixed(1)}" text-anchor="middle"
          font-size="8.5" font-weight="800" fill="${cls === 'hp-green' ? '#047857' : cls === 'hp-yellow' ? '#b45309' : '#b91c1c'}">${b.dur}</text>
      </g>
    `;
  }).join('');

  // Nhãn ngày trục X
  const xLabelsHtml = [];
  for (let d = 1; d <= daysInM; d++) {
    if (d === 1 || d === daysInM || d % 2 === 1) {
      xLabelsHtml.push(`<text x="${xOf(d).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#64748b">${pad2(d)}</text>`);
    }
  }

  const wakeDotsHtml = wakePoints.map((p) => {
    const ok = getWakeColorClass(p.time) === 'hp-green';
    return `<circle class="hc-point" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="${ok ? '#10b981' : '#ef4444'}" stroke="#fff" stroke-width="2"
      data-hc-tip="☀️ Thức ${p.dStr}: ${p.time}${p.dur ? ' • Số giờ ngủ: ' + p.dur : ''}" data-x="${(p.x / W * 100).toFixed(2)}" data-y="${(p.y / H * 100).toFixed(2)}" />`;
  }).join('');

  const sleepDotsHtml = sleepPoints.map((p) => {
    const ok = getSleepColorClass(p.time) === 'hp-green';
    return `<circle class="hc-point" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="${ok ? '#6366f1' : '#ef4444'}" stroke="#fff" stroke-width="2"
      data-hc-tip="🌙 Ngủ ${p.dStr}: ${p.time}" data-x="${(p.x / W * 100).toFixed(2)}" data-y="${(p.y / H * 100).toFixed(2)}" />`;
  }).join('');

  wrap.innerHTML = `
    <div id="hcTooltip" class="hc-tooltip" style="opacity:0;"></div>
    <svg viewBox="0 0 ${W} ${H}" class="health-chart-svg">
      <!-- Dải chuẩn xanh lá mờ cho Giờ Thức (05:00 - 08:00) -->
      <rect x="${padL}" y="${wakeBandTop.toFixed(1)}" width="${plotW}" height="${wakeBandH.toFixed(1)}" rx="8" fill="#fef3c7" fill-opacity="0.42" />
      <text x="${W - padR - 6}" y="${(wakeBandTop + 13).toFixed(1)}" text-anchor="end" font-size="10" font-weight="700" fill="#b45309">Vùng chuẩn Thức (05:00 – 08:00)</text>

      <!-- Dải chuẩn tím xanh mờ cho Giờ Ngủ (22:00 - 23:00) -->
      <rect x="${padL}" y="${sleepBandTop.toFixed(1)}" width="${plotW}" height="${sleepBandH.toFixed(1)}" rx="8" fill="#e0e7ff" fill-opacity="0.52" />
      <text x="${W - padR - 6}" y="${(sleepBandTop + 13).toFixed(1)}" text-anchor="end" font-size="10" font-weight="700" fill="#4338ca">Vùng chuẩn Ngủ (22:00 – 23:00)</text>

      ${gridHtml}
      ${xLabelsHtml.join('')}
      ${bandsHtml}

      ${wakePath ? `<path d="${wakePath}" fill="none" stroke="#f59e0b" stroke-width="3" stroke-linecap="round" />` : ''}
      ${sleepPath ? `<path d="${sleepPath}" fill="none" stroke="#6366f1" stroke-width="3" stroke-linecap="round" />` : ''}

      ${wakeDotsHtml}
      ${sleepDotsHtml}
    </svg>
  `;

  const tip = wrap.querySelector('#hcTooltip');
  wrap.querySelectorAll('.hc-point').forEach((pt) => {
    pt.addEventListener('mouseenter', () => {
      tip.textContent = pt.dataset.hcTip;
      tip.style.left = `${pt.dataset.x}%`;
      tip.style.top = `${pt.dataset.y}%`;
      tip.style.opacity = '1';
    });
    pt.addEventListener('mouseleave', () => {
      tip.style.opacity = '0';
    });
  });
}

async function renderHealthPage() {
  const y = state.healthAnchorDate.getFullYear();
  const m = state.healthAnchorDate.getMonth();
  await ensureSleepYearLoaded(y);
  if (m === 0) await ensureSleepYearLoaded(y - 1);

  document.getElementById('healthPeriodLabel').textContent = `Tháng ${pad2(m + 1)}/${y}`;
  renderHealthAverages(y, m);
  renderHealthLineChart(y, m);

  const todayStr = formatDateDMY(getVietnamNow());
  const daysInM = new Date(y, m + 1, 0).getDate();
  const start = getMondayOfWeek(new Date(y, m, 1));
  const last = new Date(y, m, daysInM);
  const end = new Date(y, m, daysInM + (last.getDay() === 0 ? 0 : 7 - last.getDay()));

  const cells = [];
  const cur = new Date(start);

  while (cur <= end) {
    const dStr = formatDateDMY(cur);
    const dow = cur.getDay();
    const isW = dow === 0 || dow === 6;
    const isT = dStr === todayStr;
    const isOther = cur.getMonth() !== m;
    const entry = getDaySleepEntry(dStr);
    const hasAny = entry.gioThuc || entry.gioNgu || entry.soGioNgu;

    cells.push(`
      <div class="month-cell health-day-cell ${isOther ? 'other-month' : ''} ${isW ? 'is-weekend' : ''} ${isT ? 'today-col' : ''}" data-health-date="${dStr}">
        <div class="month-cell-header">
          <span>${pad2(cur.getDate())}/${pad2(cur.getMonth() + 1)}</span>
          ${isT ? '<span class="today-pill-tag">Hôm nay</span>' : ''}
        </div>
        ${hasAny ? `
          <div class="health-pills-stack">
            ${entry.gioThuc ? `<div class="health-pill ${getWakeColorClass(entry.gioThuc)}"><span class="health-pill-label">☀️ Thức</span><span>${entry.gioThuc}</span></div>` : ''}
            ${entry.gioNgu ? `<div class="health-pill ${getSleepColorClass(entry.gioNgu)}"><span class="health-pill-label">🌙 Ngủ</span><span>${entry.gioNgu}</span></div>` : ''}
            ${entry.soGioNgu ? `<div class="health-pill ${getDurationColorClass(entry.soGioNgu)}"><span class="health-pill-label">⏱️ Tổng</span><span>${entry.soGioNgu}</span></div>` : ''}
          </div>
        ` : `<div class="health-cell-empty">+ Nhập giờ</div>`}
      </div>
    `);
    cur.setDate(cur.getDate() + 1);
  }

  const grid = document.getElementById('healthMonthGridBody');
  grid.innerHTML = cells.join('');
  grid.querySelectorAll('[data-health-date]').forEach((el) => {
    el.addEventListener('click', () => openHealthModal(el.dataset.healthDate));
  });
}

/* ==========================================================================
   POPUP NHẬP GIỜ THỨC / NGỦ
   ========================================================================== */

function updateSleepPreview() {
  const dmy = document.getElementById('healthDateDMY').value;
  const prevDmy = getPrevDateDMY(dmy);
  const prevEntry = getDaySleepEntry(prevDmy);
  const wakeOn = document.getElementById('toggleWake').checked;
  const wakeVal = wakeOn ? document.getElementById('inputWakeTime').value : '';
  const hint = document.getElementById('prevNightHint');
  const badge = document.getElementById('previewSleepDuration');

  if (!prevEntry.gioNgu) {
    hint.textContent = `Chưa có Giờ Ngủ ngày ${prevDmy}`;
    badge.textContent = '--:--';
    badge.className = 'spb-badge';
    return;
  }

  hint.textContent = `Giờ Ngủ hôm trước (${prevDmy}): ${prevEntry.gioNgu}`;
  if (!wakeVal) {
    badge.textContent = '--:--';
    badge.className = 'spb-badge';
    return;
  }

  const sMin = timeStrToMins(prevEntry.gioNgu);
  const wMin = timeStrToMins(wakeVal);
  let diff = wMin - sMin;
  if (diff <= 0) diff += 1440;
  const durStr = minsToDurationStr(diff);
  badge.textContent = durStr;
  badge.className = 'spb-badge ' + getDurationColorClass(durStr);
}

function openHealthModal(dmy) {
  const entry = getDaySleepEntry(dmy);
  document.getElementById('healthDateDMY').value = dmy;
  document.getElementById('healthModalDateBadge').textContent = dmy;

  const wakeOn = document.getElementById('toggleWake');
  const sleepOn = document.getElementById('toggleSleep');
  const wakeInput = document.getElementById('inputWakeTime');
  const sleepInput = document.getElementById('inputSleepTime');
  const wakeSlider = document.getElementById('sliderWakeTime');
  const sleepSlider = document.getElementById('sliderSleepTime');

  wakeOn.checked = true;
  sleepOn.checked = true;
  document.getElementById('wakePickerBody').classList.remove('is-disabled');
  document.getElementById('sleepPickerBody').classList.remove('is-disabled');

  wakeInput.value = entry.gioThuc || '06:30';
  wakeSlider.value = Math.min(720, Math.max(180, timeStrToMins(wakeInput.value) || 390));

  sleepInput.value = entry.gioNgu || '22:30';
  let sm = timeStrToMins(sleepInput.value);
  if (sm !== null && sm < 12 * 60) sm += 1440;
  sleepSlider.value = Math.min(1560, Math.max(1200, sm || 1350));

  updateSleepPreview();
  document.getElementById('healthModal').classList.remove('hidden');
}

function closeHealthModal() {
  document.getElementById('healthModal').classList.add('hidden');
}

async function handleSaveHealthSubmit(e) {
  e.preventDefault();
  const ngay = document.getElementById('healthDateDMY').value;
  const gioThuc = document.getElementById('toggleWake').checked ? document.getElementById('inputWakeTime').value : '';
  const gioNgu = document.getElementById('toggleSleep').checked ? document.getElementById('inputSleepTime').value : '';

  closeHealthModal();
  setSyncStatus(1);
  const res = await callApi('saveSleepDay', { ngay, gioThuc, gioNgu }, false);
  setSyncStatus(-1);

  if (res && res.success) {
    const affected = new Set(res.affectedDates || [ngay]);
    state.sleepLogs = state.sleepLogs.filter((r) => !affected.has(r.ngay));
    (res.sleepLogs || []).forEach((r) => state.sleepLogs.push(r));
    renderHealthPage();
  }
}

function bindHealthEvents() {
  document.getElementById('btnHealthPrevMonth')?.addEventListener('click', () => {
    const d = new Date(state.healthAnchorDate);
    d.setMonth(d.getMonth() - 1);
    state.healthAnchorDate = d;
    renderHealthPage();
  });
  document.getElementById('btnHealthNextMonth')?.addEventListener('click', () => {
    const d = new Date(state.healthAnchorDate);
    d.setMonth(d.getMonth() + 1);
    state.healthAnchorDate = d;
    renderHealthPage();
  });
  document.getElementById('btnHealthToday')?.addEventListener('click', () => {
    state.healthAnchorDate = getVietnamNow();
    renderHealthPage();
  });
  document.getElementById('btnHealthRefresh')?.addEventListener('click', async () => {
    await ensureSleepYearLoaded(state.healthAnchorDate.getFullYear(), true);
    renderHealthPage();
  });

  document.getElementById('btnCloseHealthModal')?.addEventListener('click', closeHealthModal);
  document.getElementById('btnCancelHealth')?.addEventListener('click', closeHealthModal);
  document.getElementById('healthForm')?.addEventListener('submit', handleSaveHealthSubmit);

  document.getElementById('toggleWake')?.addEventListener('change', (e) => {
    document.getElementById('wakePickerBody').classList.toggle('is-disabled', !e.target.checked);
    updateSleepPreview();
  });
  document.getElementById('toggleSleep')?.addEventListener('change', (e) => {
    document.getElementById('sleepPickerBody').classList.toggle('is-disabled', !e.target.checked);
  });

  const wakeInput = document.getElementById('inputWakeTime');
  const wakeSlider = document.getElementById('sliderWakeTime');
  wakeSlider?.addEventListener('input', () => {
    wakeInput.value = minsToTimeStr(Number(wakeSlider.value));
    updateSleepPreview();
  });
  wakeInput?.addEventListener('input', () => {
    const m = timeStrToMins(wakeInput.value);
    if (m !== null) wakeSlider.value = Math.min(720, Math.max(180, m));
    updateSleepPreview();
  });

  const sleepInput = document.getElementById('inputSleepTime');
  const sleepSlider = document.getElementById('sliderSleepTime');
  sleepSlider?.addEventListener('input', () => {
    sleepInput.value = minsToTimeStr(Number(sleepSlider.value));
  });
  sleepInput?.addEventListener('input', () => {
    let m = timeStrToMins(sleepInput.value);
    if (m !== null) {
      if (m < 12 * 60) m += 1440;
      sleepSlider.value = Math.min(1560, Math.max(1200, m));
    }
  });

  document.querySelectorAll('.spc-quick-chips button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.closest('.spc-quick-chips').dataset.target;
      const t = btn.dataset.time;
      if (target === 'wake') {
        wakeInput.value = t;
        wakeSlider.value = Math.min(720, Math.max(180, timeStrToMins(t) || 390));
        updateSleepPreview();
      } else {
        sleepInput.value = t;
        let m = timeStrToMins(t);
        if (m !== null && m < 12 * 60) m += 1440;
        sleepSlider.value = Math.min(1560, Math.max(1200, m || 1350));
      }
    });
  });
}
/**
 * Kiểm tra nhóm công việc đã được sử dụng trong Công việc hoặc Mục tiêu năm chưa
 */
function checkGroupUsage(maNhomCongViec) {
  const taskCount = state.tasks.filter((t) => t.nhomCongViec === maNhomCongViec).length;
  const goalCount = state.goals.filter((g) => g.nhomCongViec === maNhomCongViec).length;
  return {
    taskCount,
    goalCount,
    isUsed: taskCount > 0 || goalCount > 0
  };
}

function showGroupPageNotice(message) {
  const container = document.getElementById('pageGroups');
  let alertEl = document.getElementById('groupPageAlert');
  if (!alertEl) {
    alertEl = document.createElement('div');
    alertEl.id = 'groupPageAlert';
    alertEl.className = 'group-page-alert';
    const panelCard = container.querySelector('.panel-card');
    if (panelCard) {
      container.insertBefore(alertEl, panelCard);
    } else {
      container.appendChild(alertEl);
    }
  }
  alertEl.innerHTML = `
    <span>${escapeHtml(message)}</span>
    <button type="button" class="icon-btn" id="btnCloseGroupNotice" title="Đóng">&times;</button>
  `;
  alertEl.classList.remove('hidden');
  document.getElementById('btnCloseGroupNotice').addEventListener('click', () => {
    alertEl.classList.add('hidden');
  });
}

let draggedGroupId = null;

function renderGroupsPage() {
  const tbody = document.getElementById('groupsTableBody');
  if (!state.groups.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:24px;">Chưa có nhóm công việc nào.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.groups.map((g, idx) => {
    const isOn = Boolean(g.trangThaiSuDung);
    return `
      <tr class="group-drag-row" draggable="true" data-group-row-id="${escapeHtml(g.maNhomCongViec)}">
        <td class="drag-handle-cell">
          <span class="drag-handle" title="Kéo thả để sắp xếp vị trí">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="9" cy="6" r="1.8"></circle>
              <circle cx="15" cy="6" r="1.8"></circle>
              <circle cx="9" cy="12" r="1.8"></circle>
              <circle cx="15" cy="12" r="1.8"></circle>
              <circle cx="9" cy="18" r="1.8"></circle>
              <circle cx="15" cy="18" r="1.8"></circle>
            </svg>
          </span>
        </td>
        <td><strong>${escapeHtml(g.tenNhomCongViec)}</strong></td>
        <td>${getGroupTypeBadgeHtml(g.loaiCongViec)}</td>
        <td style="text-align:center;"><span class="group-order-badge">${idx + 1}</span></td>
        <td>
          <div class="group-status-toggle-wrap">
            <label class="toggle-switch" title="Bật / Tắt hiển thị nhóm trên lịch">
              <input type="checkbox" data-toggle-group="${escapeHtml(g.maNhomCongViec)}" ${isOn ? 'checked' : ''} />
              <span class="toggle-slider"></span>
            </label>
            <span class="toggle-label-text ${isOn ? 'is-on' : 'is-off'}">${isOn ? 'Bật' : 'Tắt'}</span>
          </div>
        </td>
        <td>
          <div class="group-actions-cell">
            <button type="button" class="btn-outline" data-edit-group="${escapeHtml(g.maNhomCongViec)}">Chỉnh sửa</button>
            <button type="button" class="btn-danger" data-delete-group="${escapeHtml(g.maNhomCongViec)}">Xoá</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  bindGroupDragAndDrop(tbody);

  // Bật / Tắt trực tiếp ngay trên danh sách
  tbody.querySelectorAll('[data-toggle-group]').forEach((chk) => {
    chk.addEventListener('change', async () => {
      const grp = state.groups.find((g) => g.maNhomCongViec === chk.dataset.toggleGroup);
      if (!grp) return;
      const newStatus = chk.checked;
      const snapGroups = state.groups.map((x) => ({ ...x }));

      grp.trangThaiSuDung = newStatus;
      renderGroupsPage();

      setSyncStatus(1);
      const res = await callApi('saveGroup', {
        isEdit: true,
        maNhomCongViec: grp.maNhomCongViec,
        tenNhomCongViec: grp.tenNhomCongViec,
        trangThaiSuDung: newStatus,
        loaiCongViec: grp.loaiCongViec || 'Cá nhân'
      }, false);
      setSyncStatus(-1);

      if (!res || !res.success) {
        state.groups = snapGroups;
        renderGroupsPage();
        showGroupPageNotice((res && res.message) || 'Không thể cập nhật trạng thái nhóm.');
        return;
      }
      if (Array.isArray(res.groups)) state.groups = res.groups;
      populateGroupFilterSelects();
    });
  });

  tbody.querySelectorAll('[data-edit-group]').forEach((b) => {
    b.addEventListener('click', () => {
      const grp = state.groups.find((g) => g.maNhomCongViec === b.dataset.editGroup);
      if (grp) openGroupModal(grp);
    });
  });

  tbody.querySelectorAll('[data-delete-group]').forEach((b) => {
    b.addEventListener('click', () => {
      const grp = state.groups.find((g) => g.maNhomCongViec === b.dataset.deleteGroup);
      if (grp) handleDeleteGroup(grp);
    });
  });
}

function bindGroupDragAndDrop(tbody) {
  const clearDropClasses = () => {
    tbody.querySelectorAll('.drag-over-top, .drag-over-bottom').forEach((el) => {
      el.classList.remove('drag-over-top', 'drag-over-bottom');
    });
  };

  tbody.querySelectorAll('[data-group-row-id]').forEach((row) => {
    row.addEventListener('dragstart', (e) => {
      draggedGroupId = row.dataset.groupRowId;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', draggedGroupId);
      setTimeout(() => row.classList.add('is-dragging'), 0);
    });

    row.addEventListener('dragend', () => {
      row.classList.remove('is-dragging');
      draggedGroupId = null;
      clearDropClasses();
    });

    row.addEventListener('dragover', (e) => {
      if (!draggedGroupId || row.dataset.groupRowId === draggedGroupId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      clearDropClasses();

      const rect = row.getBoundingClientRect();
      const isAfter = e.clientY > rect.top + rect.height / 2;
      row.classList.add(isAfter ? 'drag-over-bottom' : 'drag-over-top');
    });

    row.addEventListener('dragleave', () => {
      row.classList.remove('drag-over-top', 'drag-over-bottom');
    });

    row.addEventListener('drop', async (e) => {
      e.preventDefault();
      const targetId = row.dataset.groupRowId;
      const isAfter = row.classList.contains('drag-over-bottom');
      clearDropClasses();

      if (!draggedGroupId || draggedGroupId === targetId) return;

      const snapGroups = state.groups.map((g) => ({ ...g }));
      const fromIdx = state.groups.findIndex((g) => g.maNhomCongViec === draggedGroupId);
      if (fromIdx === -1) return;

      const [moved] = state.groups.splice(fromIdx, 1);
      let toIdx = state.groups.findIndex((g) => g.maNhomCongViec === targetId);
      if (isAfter) toIdx += 1;
      state.groups.splice(toIdx, 0, moved);

      // Cập nhật lại thứ tự hiển thị 1, 2, 3...
      state.groups.forEach((g, i) => {
        g.thuTuHienThi = i + 1;
      });
      const orderedIds = state.groups.map((g) => g.maNhomCongViec);

      renderGroupsPage();
      populateGroupFilterSelects();

      setSyncStatus(1);
      const res = await callApi('reorderGroups', { orderedIds }, false);
      setSyncStatus(-1);

      if (!res || !res.success) {
        state.groups = snapGroups;
        renderGroupsPage();
        populateGroupFilterSelects();
        showGroupPageNotice((res && res.message) || 'Không thể lưu thứ tự mới.');
        return;
      }
      if (Array.isArray(res.groups)) state.groups = res.groups;
      populateGroupFilterSelects();
    });
  });
}

function openGroupModal(group = null) {
  state.editingGroup = group;
  document.getElementById('groupModalError').classList.add('hidden');
  document.getElementById('groupModalTitle').textContent = group ? 'Chỉnh sửa nhóm công việc' : 'Thêm nhóm công việc mới';
  document.getElementById('groupCode').value = group ? group.maNhomCongViec : '';
  document.getElementById('groupName').value = group ? group.tenNhomCongViec : '';

  const activeChk = document.getElementById('groupActive');
  activeChk.checked = group ? Boolean(group.trangThaiSuDung) : true;
  const labelSpan = activeChk.closest('label')?.querySelector('span');
  if (labelSpan) {
    labelSpan.textContent = activeChk.checked ? 'Trạng thái: Bật (Hiển thị trên lịch)' : 'Trạng thái: Tắt (Ẩn khỏi lịch)';
  }

  document.querySelectorAll('input[name="groupTypeRadio"]').forEach((r) => {
    r.checked = r.value === (group && group.loaiCongViec === 'Công ty' ? 'Công ty' : 'Cá nhân');
  });

  document.getElementById('btnDeleteGroupInModal').classList.toggle('hidden', !group);
  document.getElementById('groupModal').classList.remove('hidden');
  setTimeout(() => document.getElementById('groupName').focus(), 40);
}

function closeGroupModal() {
  document.getElementById('groupModal').classList.add('hidden');
}

async function handleSaveGroupSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSaveGroup');
  await withClickGuard('saveGroup', btn, async () => {
    const err = document.getElementById('groupModalError');
    err.classList.add('hidden');

    const loaiCongViec = document.querySelector('input[name="groupTypeRadio"]:checked')?.value || '';
    const res = await callApi('saveGroup', {
      isEdit: Boolean(state.editingGroup),
      maNhomCongViec: document.getElementById('groupCode').value.trim(),
      tenNhomCongViec: document.getElementById('groupName').value.trim(),
      trangThaiSuDung: document.getElementById('groupActive').checked,
      loaiCongViec
    });

    if (!res.success) {
      err.textContent = res.message || 'Không thể lưu nhóm.';
      err.classList.remove('hidden');
      return;
    }

    state.groups = res.groups || [];
    populateGroupFilterSelects();
    closeGroupModal();
    renderCurrentPage();
  });
}

async function handleDeleteGroup(group) {
  const usage = checkGroupUsage(group.maNhomCongViec);

  if (usage.isUsed) {
    const details = [];
    if (usage.taskCount > 0) details.push(`${usage.taskCount} công việc`);
    if (usage.goalCount > 0) details.push(`${usage.goalCount} mục tiêu năm`);
    const msg = `Nhóm "${group.tenNhomCongViec}" đang được sử dụng (${details.join(' và ')}). Bạn không thể xoá, chỉ có thể Tắt hiển thị.`;

    const modalOpen = !document.getElementById('groupModal').classList.contains('hidden');
    if (modalOpen) {
      const err = document.getElementById('groupModalError');
      err.textContent = msg;
      err.classList.remove('hidden');
    } else {
      showGroupPageNotice(msg);
    }
    return;
  }

  const ok = await openConfirmPopup({
    title: 'Xoá nhóm công việc',
    message: `Bạn có chắc chắn muốn xoá nhóm "${group.tenNhomCongViec}"?`,
    confirmLabel: 'Xoá nhóm'
  });
  if (!ok) return;

  closeGroupModal();
  const res = await callApi('deleteGroup', { maNhomCongViec: group.maNhomCongViec });

  if (!res || !res.success) {
    showGroupPageNotice((res && res.message) || 'Không thể xoá nhóm công việc.');
    return;
  }

  state.groups = res.groups || [];
  populateGroupFilterSelects();
  renderCurrentPage();
}

function bindGroupEvents() {
  document.getElementById('btnOpenNewGroup').addEventListener('click', () => openGroupModal(null));
  document.getElementById('btnCloseGroupModal').addEventListener('click', closeGroupModal);
  document.getElementById('btnCancelGroup').addEventListener('click', closeGroupModal);
  document.getElementById('groupForm').addEventListener('submit', handleSaveGroupSubmit);
  document.getElementById('btnDeleteGroupInModal').addEventListener('click', () => {
    if (state.editingGroup) handleDeleteGroup(state.editingGroup);
  });

  const activeChk = document.getElementById('groupActive');
  if (activeChk) {
    activeChk.addEventListener('change', () => {
      const labelSpan = activeChk.closest('label')?.querySelector('span');
      if (labelSpan) {
        labelSpan.textContent = activeChk.checked ? 'Trạng thái: Bật (Hiển thị trên lịch)' : 'Trạng thái: Tắt (Ẩn khỏi lịch)';
      }
    });
  }
}
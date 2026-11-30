(() => {
  'use strict';
  const C = DutyCore;
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const STORE = 'classroom-duty-planner-v1';
  const icons = {
    help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4m0 3h.01"/>',
    undo:'<path d="m9 5-4 4 4 4M5 9h9a5 5 0 0 1 0 10h-4"/>',
    print:'<path d="M7 8V3h10v5M7 16H4V9h16v7h-3M7 13h10v8H7zM17 11h.01"/>',
    download:'<path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5"/>',
    'chevron-down':'<path d="m7 10 5 5 5-5"/>',
    'chevron-left':'<path d="m14 6-6 6 6 6"/>',
    'chevron-right':'<path d="m10 6 6 6-6 6"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    sparkle:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5zM20 3v4m-2-2h4"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
    grip:'<circle cx="9" cy="5" r=".8"/><circle cx="15" cy="5" r=".8"/><circle cx="9" cy="12" r=".8"/><circle cx="15" cy="12" r=".8"/><circle cx="9" cy="19" r=".8"/><circle cx="15" cy="19" r=".8"/>',
    shuffle:'<path d="M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3.5-2 5-5m2-2c1.5-3 3-5 5-5h3m-3-3 3 3-3 3"/>',
    move:'<path d="M12 3v18M3 12h18m-12-6 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3"/>',
    trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
    pencil:'<path d="m4 16 12-12 4 4L8 20H4zM13 7l4 4"/>',
    eraser:'<path d="m3 14 10-10 8 8-8 9H9zM7 10l9 9M13 21h8"/>',
    lightbulb:'<path d="M9 18h6m-5 3h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 3H9c0-1 0-2-1-3"/>',
    chart:'<path d="M4 3v18h17M8 17v-5m5 5V7m5 10v-8"/>',
    shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6"/>'
  };
  const svg = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || ''}</svg>`;
  function fillIcons(scope = document) { scope.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = svg(el.dataset.icon); }); }
  const esc = text => String(text).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  let state, loadError = '';
  try { const raw = localStorage.getItem(STORE); state = raw ? C.validateState(JSON.parse(raw)) : C.demoState(); }
  catch (error) { state = C.demoState(); loadError = '保存的数据暂时无法读取。你可以恢复 JSON 备份。'; }
  let history = [], mode = 'students', selected = null, dragPayload = null, toastTimer, editingGroup = null, pendingConfirm = null, touch = null, suppressClickUntil = 0;
  const monthDate = () => C.parseDate(state.settings.viewDate);
  const monthPrefix = () => state.settings.viewDate.slice(0, 7);
  const inMonth = date => date.startsWith(monthPrefix());
  const student = id => state.students.find(s => s.id === id);
  const group = id => state.groups.find(g => g.id === id);
  const monthAssignments = () => Object.entries(state.assignments).filter(([date]) => inMonth(date));
  const times = id => monthAssignments().reduce((count, [, entries]) => count + entries.filter(a => a.studentId === id).length, 0);
  const toast = message => { $('#toast').textContent = message; $('#toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 3500); };
  function persist() {
    state.lastSaved = new Date().toISOString();
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
      $('#save-status').innerHTML = '<i></i>已保存到本机'; $('#save-status').classList.remove('storage-error');
    } catch {
      $('#save-status').textContent = '未能保存 · 请下载备份'; $('#save-status').classList.add('storage-error');
      toast('浏览器存储不可用，请下载完整备份以保留排班。');
    }
  }
  function change(fn, message) {
    history.push(C.clone(state)); if (history.length > 40) history.shift();
    fn(); selected = null; persist(); render(); if (message) toast(message);
  }
  function cleanupGroupReferences() {
    const ids = new Set(state.groups.map(g => g.id));
    for (const entries of Object.values(state.assignments)) for (const entry of entries) if (!ids.has(entry.groupId)) { entry.groupId = null; entry.batchId = null; }
  }
  function render() {
    $('#student-count').textContent = state.students.length;
    $('#demo-note').hidden = !state.demo;
    $('#class-title').value = state.settings.title;
    $('#weekdays-toggle').checked = state.settings.weekdaysOnly;
    $('#undo-button').disabled = !history.length;
    renderRoster(); renderCalendar(); renderSelection();
  }
  function renderRoster() {
    const search = $('#search-input').value.trim().toLowerCase();
    $('#tab-students').classList.toggle('active', mode === 'students'); $('#tab-groups').classList.toggle('active', mode === 'groups');
    $('#tab-students').setAttribute('aria-selected', String(mode === 'students')); $('#tab-groups').setAttribute('aria-selected', String(mode === 'groups'));
    $('#roster-list').setAttribute('aria-labelledby', mode === 'students' ? 'tab-students' : 'tab-groups');
    $('#group-actions').hidden = mode !== 'groups';
    $('#roster-list').classList.toggle('groups', mode === 'groups');
    $('#search-input').placeholder = mode === 'students' ? '搜索同学姓名…' : '搜索小组或同学…';
    $('#roster-meta').textContent = mode === 'students' ? '拖动同学到右侧日期' : '拖动整张小组卡片';
    if (mode === 'students') {
      const students = state.students.filter(s => s.name.toLowerCase().includes(search));
      $('#roster-list').innerHTML = students.map(s => `<div class="student-card draggable ${selected && !selected.fromDate && selected.ids.length === 1 && selected.ids[0] === s.id ? 'selected-card' : ''}" draggable="false" tabindex="0" role="button" data-student="${esc(s.id)}" title="拖动或点击安排 ${esc(s.name)}" aria-label="${esc(s.name)}，本月 ${times(s.id)} 次值日"><span class="drag-handle">${svg('grip')}</span><span class="avatar">${esc(s.name.slice(0, 1))}</span><div class="student-info"><span class="student-name">${esc(s.name)}</span><span class="student-count">本月 ${times(s.id)} 次</span></div></div>`).join('') || `<div class="empty-roster">${search ? '没有找到这位同学' : '名单还是空的'}<span>${search ? '试试其他名字' : '点击右上角 + 导入同学名单'}</span></div>`;
    } else {
      const groups = state.groups.filter(g => g.name.toLowerCase().includes(search) || g.members.some(id => student(id)?.name.toLowerCase().includes(search)));
      $('#roster-list').innerHTML = groups.map(g => `<div class="group-card draggable color-${g.color} ${selected && !selected.fromDate && selected.groupId === g.id ? 'selected-card' : ''}" draggable="false" tabindex="0" role="button" data-group="${esc(g.id)}" aria-label="${esc(g.name)}，${esc(g.members.map(id => student(id)?.name).join('、'))}"><div class="group-card-head"><span class="drag-handle">${svg('grip')}</span><span class="color-dot"></span><strong>${esc(g.name)}</strong><button class="icon-button group-edit" data-edit-group="${esc(g.id)}" aria-label="编辑 ${esc(g.name)}" title="编辑小组">${svg('pencil')}</button></div><div class="group-names">${g.members.map(id => `<span>${esc(student(id)?.name || '')}</span>`).join('')}</div></div>`).join('') || `<div class="empty-roster">${search ? '没有找到匹配的小组' : '还没有四人小组'}<span>${search ? '试试同学姓名或小组名' : '自动分组，或者自选四位同学'}</span></div>`;
    }
    const grouped = new Set(state.groups.flatMap(g => g.members));
    const left = state.students.filter(s => !grouped.has(s.id));
    $('#group-remainder').textContent = left.length ? `${left.length} 位同学未入组，仍可单独安排` : state.groups.length ? '每组四人，成员也可以单独拖动' : '四位同学，即可组成一个小组';
  }
  function renderCalendar() {
    const date = monthDate();
    $('#month-label').innerHTML = `${date.getFullYear()} 年 ${date.getMonth() + 1} 月<span>${svg('chevron-down')}</span>`;
    $('#month-input').value = monthPrefix();
    const days = C.monthDays(date.getFullYear(), date.getMonth(), state.settings.weekdaysOnly);
    const names = state.settings.weekdaysOnly ? ['一', '二', '三', '四', '五'] : ['一', '二', '三', '四', '五', '六', '日'];
    $('#weekdays').classList.toggle('workdays', state.settings.weekdaysOnly); $('#calendar-grid').classList.toggle('workdays', state.settings.weekdaysOnly);
    $('#weekdays').innerHTML = names.map((name, i) => `<div class="weekday ${i > 4 ? 'weekend' : ''}">周${name}</div>`).join('');
    const today = C.key(new Date());
    $('#calendar-grid').innerHTML = days.map(day => {
      const entries = state.assignments[day.key] || [], used = new Set();
      let html = '';
      for (const entry of entries) {
        if (used.has(entry.studentId)) continue;
        const g = group(entry.groupId);
        const batch = g && entry.batchId ? entries.filter(a => a.batchId === entry.batchId && a.groupId === entry.groupId) : [entry];
        if (g && entry.batchId) html += `<div class="day-group draggable color-${g.color}" draggable="false" tabindex="0" role="button" data-group="${esc(g.id)}" data-batch="${esc(entry.batchId)}" data-from="${day.key}" aria-label="移动 ${esc(g.name)} 的 ${batch.length} 位同学" title="拖动标题，移动本次安排的 ${batch.length} 位同学"><span class="drag-handle">${svg('grip')}</span><span class="color-dot"></span><span class="day-group-name">${esc(g.name)}</span></div>`;
        for (const a of batch) {
          used.add(a.studentId); const s = student(a.studentId); if (!s) continue;
          html += `<div class="assignment draggable color-${g?.color ?? 0}" draggable="false" tabindex="0" role="button" data-student="${esc(s.id)}" data-from="${day.key}" aria-label="移动 ${esc(s.name)}，当前值日日期 ${day.key}"><span class="drag-handle">${svg('grip')}</span><span class="assignment-name">${esc(s.name)}</span><button class="remove-assignment" data-remove="${esc(s.id)}" data-date="${day.key}" aria-label="取消 ${esc(s.name)} 在 ${day.key} 的值日" title="取消这次值日">${svg('close')}</button></div>`;
        }
      }
      return `<div class="day-cell ${day.outside ? 'outside' : ''} ${day.weekend ? 'weekend' : ''} ${today === day.key ? 'today' : ''} ${selected ? 'selection-target' : ''}" data-date="${day.key}" tabindex="0" role="button" aria-label="${day.key}，${entries.length ? entries.map(a => student(a.studentId)?.name).join('、') + '值日' : '未安排值日'}"><div class="day-top"><span class="day-number">${day.day}</span>${today === day.key ? '<span class="today-tag">今天</span>' : ''}${entries.length ? `<span class="day-total ${entries.length > 4 ? 'over' : ''}">${entries.length} 人</span>` : ''}</div><div class="day-assignments">${html || `<div class="empty-day">${svg('plus')}<span>${selected ? '点这里安排' : '拖入同学'}</span></div>`}</div></div>`;
    }).join('');
    const assigned = monthAssignments().filter(([, list]) => list.length);
    const workdayCount = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    let slots = 0;
    for (let n = 1; n <= workdayCount; n++) { const day = new Date(date.getFullYear(), date.getMonth(), n).getDay(); if (!state.settings.weekdaysOnly || (day !== 0 && day !== 6)) slots++; }
    const visibleAssigned = assigned.filter(([k]) => { const d = C.parseDate(k).getDay(); return !state.settings.weekdaysOnly || (d !== 0 && d !== 6); }).length;
    $('#month-summary').textContent = `${visibleAssigned} 天已安排 · ${slots - visibleAssigned} 天待安排`;
    $('#month-count').textContent = assigned.reduce((n, [, list]) => n + list.length, 0);
    $('#clear-month-button').disabled = !assigned.length;
  }
  function renderSelection() {
    $('#selection-bar').hidden = !selected;
    if (selected) $('#selection-bar > span').textContent = `已选 ${selected.label}${selected.ids.length > 1 ? `（${selected.ids.length} 人）` : ''}，点击日期${selected.fromDate ? '移动' : '安排'}`;
  }
  function payloadFor(el) {
    if (!el) return null;
    const fromDate = el.dataset.from || null;
    if (el.dataset.student) {
      const s = student(el.dataset.student); if (!s) return null;
      const entry = fromDate ? state.assignments[fromDate]?.find(a => a.studentId === s.id) : null;
      return { ids: [s.id], groupId: entry?.groupId || null, fromDate, label: s.name };
    }
    const g = group(el.dataset.group); if (!g) return null;
    const ids = fromDate ? (state.assignments[fromDate] || []).filter(a => a.groupId === g.id && a.batchId === el.dataset.batch).map(a => a.studentId) : [...g.members];
    return ids.length ? { ids, groupId: g.id, fromDate, label: g.name } : null;
  }
  function choose(payload) { selected = selected && JSON.stringify(selected) === JSON.stringify(payload) ? null : payload; render(); }
  function schedule(payload, date) {
    if (!payload?.ids.length || !C.validDate(date)) return;
    if (payload.fromDate === date) { selected = null; render(); return; }
    const existing = new Set((state.assignments[date] || []).map(a => a.studentId));
    if (!payload.fromDate && payload.ids.every(id => existing.has(id))) { selected = null; render(); toast('这些同学已经在这一天值日了'); return; }
    let result;
    change(() => { result = payload.fromDate ? C.moveToDay(state, payload.fromDate, date, payload.ids, payload.groupId) : C.addToDay(state, date, payload.ids, payload.groupId); });
    const d = C.parseDate(date), dateLabel = `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
    toast(`${payload.fromDate ? '已移动到' : '已安排到'} ${dateLabel}${result.skipped ? `（${result.skipped} 位已在当天，自动合并）` : ''}`);
  }
  function showConfirm(title, body, callback, accept = '确认') {
    $('#confirm-title').textContent = title; $('#confirm-body').textContent = body; $('#confirm-accept').textContent = accept; pendingConfirm = callback; $('#confirm-dialog').showModal();
  }
  function openImport(replace = state.demo) {
    $('#names-input').value = ''; $(`input[name="import-mode"][value="${replace ? 'replace' : 'append'}"]`).checked = true;
    updateImport(); $('#import-dialog').showModal(); setTimeout(() => $('#names-input').focus(), 50);
  }
  function updateImport() {
    const names = C.parseNames($('#names-input').value);
    $('#import-count').textContent = `${names.length} 位同学${names.some(n => n.length > 40) ? ' · 姓名请控制在 40 字以内' : ''}`;
    $('#save-roster-button').disabled = !names.length || names.length > 500 || names.some(n => n.length > 40);
    $('#replace-warning').hidden = $('input[name="import-mode"]:checked').value !== 'replace';
  }
  function openManage() {
    $('#import-dialog').close(); renderManage(); $('#manage-dialog').showModal();
  }
  function renderManage() {
    $('#manage-list').innerHTML = state.students.map(s => `<div class="manage-row" data-manage="${esc(s.id)}"><input value="${esc(s.name)}" aria-label="修改 ${esc(s.name)} 的姓名" maxlength="40"><button class="button" data-save-name="${esc(s.id)}">保存</button><button class="icon-button danger-text" data-delete-student="${esc(s.id)}" aria-label="移除 ${esc(s.name)}">${svg('trash')}</button></div>`).join('') || '<div class="empty-roster">暂无同学，先导入名单吧</div>';
  }
  function openGroup(id = null) {
    if (state.students.length < 4) { toast('至少需要四位同学，请先添加名单'); return; }
    editingGroup = id; const g = group(id);
    $('#group-dialog-title').textContent = g ? '编辑四人小组' : '组建四人小组';
    $('#group-name').value = g?.name || `第 ${state.groups.length + 1} 组`;
    $('#delete-group-button').hidden = !g;
    $('#group-picker').innerHTML = state.students.map(s => `<label class="pick-student"><input type="checkbox" value="${esc(s.id)}" ${g?.members.includes(s.id) ? 'checked' : ''}><span>${esc(s.name)}</span></label>`).join('');
    updatePicker(); $('#group-dialog').showModal();
  }
  function updatePicker() {
    const checked = $$('#group-picker input:checked');
    $('#picked-count').textContent = `已选 ${checked.length} / 4 人`;
    $$('#group-picker input').forEach(el => { el.disabled = checked.length >= 4 && !el.checked; });
    $('#save-group-button').disabled = checked.length !== 4;
  }
  function autoGroup() {
    if (state.students.length < 4) { toast('至少需要四位同学，请先添加名单'); return; }
    const apply = () => change(() => {
      const old = state.groups;
      state.groups = C.autoGroups(state.students).map(g => old.find(o => o.members.length === g.members.length && o.members.every((id, i) => id === g.members[i])) || g);
      cleanupGroupReferences();
    }, `已生成 ${Math.floor(state.students.length / 4)} 个四人小组${state.students.length % 4 ? `，剩余 ${state.students.length % 4} 人可单独安排` : ''}`);
    if (state.groups.length) showConfirm('按名单顺序重新分组？', '每四位同学组成一组。已有排班会保留，原小组将按名单顺序更新；此操作可以撤销。', apply, '重新分组'); else apply();
  }
  function shiftMonth(offset) { const date = monthDate(); date.setDate(1); date.setMonth(date.getMonth() + offset); state.settings.viewDate = C.key(date); $('#month-input').hidden = true; persist(); renderCalendar(); }
  function download(content, filename, type) { const url = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
  function exportCsv() {
    const date = monthDate(), rows = [['日期', '星期', '值日人数', '值日同学']], weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    for (let n = 1; n <= last; n++) {
      const d = new Date(date.getFullYear(), date.getMonth(), n, 12); if (state.settings.weekdaysOnly && (d.getDay() === 0 || d.getDay() === 6)) continue;
      const entries = state.assignments[C.key(d)] || [];
      rows.push([C.key(d), weekdays[d.getDay()], entries.length, entries.map(a => student(a.studentId)?.name).join('、')]);
    }
    const safe = v => { let value = String(v); if (/^[=+\-@\t\r]/.test(value)) value = "'" + value; return '"' + value.replaceAll('"', '""') + '"'; };
    download('\uFEFF' + rows.map(row => row.map(safe).join(',')).join('\r\n'), `${state.settings.title}-${monthPrefix()}.csv`, 'text/csv;charset=utf-8'); toast('已导出本月值日表');
  }
  function showStats() {
    $('#stats-subtitle').textContent = `${monthDate().getFullYear()} 年 ${monthDate().getMonth() + 1} 月 · 共 ${$('#month-count').textContent} 人次，包含本月所有日期`;
    $('#stats-list').innerHTML = state.students.map(s => ({ ...s, count: times(s.id) })).sort((a, b) => b.count - a.count).map(s => `<div class="stats-row"><span>${esc(s.name)}</span><strong>${s.count} 次</strong></div>`).join('') || '<div class="empty-roster">导入名单后即可查看统计</div>';
    $('#stats-dialog').showModal();
  }
  $('#tab-students').addEventListener('click', () => { mode = 'students'; $('#search-input').value = ''; renderRoster(); });
  $('#tab-groups').addEventListener('click', () => { mode = 'groups'; $('#search-input').value = ''; renderRoster(); });
  $('#search-input').addEventListener('input', renderRoster);
  $('#import-button').addEventListener('click', () => openImport()); $('#replace-demo').addEventListener('click', () => openImport(true));
  $('#manage-roster-button').addEventListener('click', openManage);
  $('#names-input').addEventListener('input', updateImport); $$('input[name="import-mode"]').forEach(el => el.addEventListener('change', updateImport));
  $('#roster-form').addEventListener('submit', e => {
    e.preventDefault(); const names = C.parseNames($('#names-input').value), replace = $('input[name="import-mode"]:checked').value === 'replace';
    if (!names.length || names.length > 500 || names.some(n => n.length > 40)) { toast('请输入 1–500 位同学，每个姓名不超过 40 字'); return; }
    const existing = replace ? new Set() : new Set(state.students.map(s => s.name)), fresh = names.filter(name => !existing.has(name));
    if (!replace && state.students.length + fresh.length > 500) { toast('最多支持 500 位同学'); return; }
    if (!replace && !fresh.length) { toast('这些名字已经在名单中了'); return; }
    change(() => {
      if (replace) { state.students = []; state.groups = []; state.assignments = {}; }
      state.students.push(...fresh.map(name => ({ id: C.uid(), name }))); state.demo = false;
      if (replace) state.groups = C.autoGroups(state.students);
    }, `已${replace ? '替换名单' : '添加 ' + fresh.length + ' 位同学'}${replace && fresh.length >= 4 ? `，已生成 ${Math.floor(fresh.length / 4)} 个四人小组` : ''}`);
    $('#import-dialog').close();
  });
  $('#manage-list').addEventListener('click', e => {
    const save = e.target.closest('[data-save-name]'), remove = e.target.closest('[data-delete-student]');
    if (save) {
      const input = save.closest('.manage-row').querySelector('input'), name = input.value.trim(), s = student(save.dataset.saveName);
      if (!name || name.length > 40) { toast('请输入 1–40 字的姓名'); return; }
      if (name !== s.name) change(() => { s.name = name; state.demo = false; }, '姓名已更新');
      renderManage();
    }
    if (remove) {
      const id = remove.dataset.deleteStudent, s = student(id);
      showConfirm(`移除 ${s.name}？`, '这位同学的值日安排和所在四人小组也会移除。可以用撤销恢复。', () => {
        change(() => { state.students = state.students.filter(s => s.id !== id); state.groups = state.groups.filter(g => !g.members.includes(id)); for (const date of Object.keys(state.assignments)) C.removeFromDay(state, date, [id]); cleanupGroupReferences(); state.demo = false; }, '已移除同学'); renderManage();
      }, '移除同学');
    }
  });
  $('#auto-group-button').addEventListener('click', autoGroup); $('#custom-group-button').addEventListener('click', () => openGroup());
  $('#group-picker').addEventListener('change', updatePicker);
  $('#group-form').addEventListener('submit', e => {
    e.preventDefault(); const members = $$('#group-picker input:checked').map(el => el.value), name = $('#group-name').value.trim();
    if (members.length !== 4 || !name || name.length > 40) return;
    const g = group(editingGroup);
    change(() => {
      if (g) { g.name = name; g.members = members; } else state.groups.push({ id: C.uid(), name, members, color: state.groups.length % 6 });
    }, '四人小组已保存'); $('#group-dialog').close();
  });
  $('#delete-group-button').addEventListener('click', () => {
    const id = editingGroup;
    showConfirm('删除这个小组？', '该小组的已排值日会保留，同学仍可以单独安排。', () => { change(() => { state.groups = state.groups.filter(g => g.id !== id); cleanupGroupReferences(); }, '小组已删除，排班保留'); $('#group-dialog').close(); }, '删除小组');
  });
  $('#prev-month').addEventListener('click', () => shiftMonth(-1)); $('#next-month').addEventListener('click', () => shiftMonth(1));
  $('#today-button').addEventListener('click', () => { state.settings.viewDate = C.key(new Date()); $('#month-input').hidden = true; persist(); renderCalendar(); });
  $('#month-label').addEventListener('click', () => { $('#month-input').hidden = !$('#month-input').hidden; if (!$('#month-input').hidden) $('#month-input').focus(); });
  $('#month-input').addEventListener('change', e => { if (/^\d{4}-\d{2}$/.test(e.target.value) && C.validDate(e.target.value + '-01')) { state.settings.viewDate = e.target.value + '-01'; persist(); renderCalendar(); e.target.hidden = true; } });
  $('#weekdays-toggle').addEventListener('change', e => { state.settings.weekdaysOnly = e.target.checked; persist(); renderCalendar(); });
  $('#class-title').addEventListener('change', e => { const title = e.target.value.trim() || '我们班的值日表'; if (title !== state.settings.title) change(() => { state.settings.title = title; }, '标题已更新'); });
  $('#undo-button').addEventListener('click', () => { if (!history.length) return; state = history.pop(); selected = null; persist(); render(); if ($('#manage-dialog').open) renderManage(); toast('已撤销上一步'); });
  $('#cancel-selection').addEventListener('click', () => { selected = null; render(); });
  $('#clear-month-button').addEventListener('click', () => {
    const prefix = monthPrefix(), month = monthDate().getMonth() + 1;
    showConfirm(`清空 ${month} 月的值日安排？`, '本月所有日期（包含周末）的安排将清空。同学名单和小组会保留，可以用撤销恢复。', () => change(() => { for (const date of Object.keys(state.assignments)) if (date.startsWith(prefix)) delete state.assignments[date]; }, '本月值日安排已清空'), '清空本月');
  });
  $('#help-button').addEventListener('click', () => $('#help-dialog').showModal()); $('#stats-button').addEventListener('click', showStats);
  $('#print-button').addEventListener('click', () => { selected = null; render(); window.print(); });
  $('#export-button').addEventListener('click', () => { $('#export-menu').hidden = !$('#export-menu').hidden; });
  $('#export-menu').addEventListener('click', e => {
    const type = e.target.closest('[data-export]')?.dataset.export; if (!type) return; $('#export-menu').hidden = true;
    if (type === 'csv') exportCsv();
    if (type === 'backup') { download(JSON.stringify(state, null, 2), `值日表完整备份-${C.key(new Date())}.json`, 'application/json'); toast('已下载完整备份，含名单、小组和所有排班'); }
    if (type === 'import') $('#backup-input').click();
  });
  $('#backup-input').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('备份文件过大，请选择 5 MB 以内的 JSON 文件');
      const incoming = C.validateState(JSON.parse(await file.text()));
      showConfirm('恢复这个值日表备份？', `包含 ${incoming.students.length} 位同学、${incoming.groups.length} 个小组，恢复后会替换当前排班。可以撤销。`, () => change(() => { state = incoming; }, '备份已恢复'), '恢复备份');
    } catch (error) { toast(error instanceof SyntaxError ? '文件不是有效的 JSON 备份' : error.message); }
    e.target.value = '';
  });
  $('#confirm-accept').addEventListener('click', () => { const fn = pendingConfirm; pendingConfirm = null; $('#confirm-dialog').close(); fn?.(); });
  $$('[data-close]').forEach(el => el.addEventListener('click', () => el.closest('dialog').close()));
  $$('dialog').forEach(dialog => { dialog.addEventListener('click', e => { if (e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } }); });
  document.addEventListener('click', e => {
    if (Date.now() < suppressClickUntil) return;
    if (!e.target.closest('.heading-actions')) $('#export-menu').hidden = true;
    if (!e.target.closest('.month-control')) $('#month-input').hidden = true;
    const edit = e.target.closest('[data-edit-group]'); if (edit) { openGroup(edit.dataset.editGroup); return; }
    const remove = e.target.closest('[data-remove]'); if (remove) { change(() => C.removeFromDay(state, remove.dataset.date, [remove.dataset.remove]), '已取消这次值日'); return; }
    if (e.target.closest('button,input,textarea,dialog')) return;
    const source = e.target.closest('.draggable');
    if (source) { const payload = payloadFor(source); if (payload) choose(payload); return; }
    const cell = e.target.closest('.day-cell');
    if (cell) { if (selected) schedule(selected, cell.dataset.date); else toast('先从左侧选择同学或小组，再点击日期安排'); }
  });
  document.addEventListener('keydown', e => {
    const typing = e.target.matches('input,textarea') || e.target.isContentEditable;
    if (e.key === 'Escape') { selected = null; $('#export-menu').hidden = true; render(); }
    if (typing || $('dialog[open]')) return;
    if (e.key === '/') { e.preventDefault(); $('#search-input').focus(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $('#undo-button').click(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.draggable,.day-cell')) { e.preventDefault(); e.target.click(); }
  });
  function startDrag(payload, el) {
    dragPayload = payload; selected = null; el?.classList.add('drag-source');
    document.body.classList.add('is-dragging'); $('#remove-zone').hidden = !payload.fromDate;
  }
  function endDrag() {
    dragPayload = null; document.body.classList.remove('is-dragging'); $('#remove-zone').hidden = true; $('#drag-ghost').hidden = true;
    $$('.drop-hover,.drag-source').forEach(el => el.classList.remove('drop-hover', 'drag-source'));
  }
  function highlight(target) { $$('.drop-hover').forEach(el => el.classList.remove('drop-hover')); target?.classList.add('drop-hover'); }
  function performDrop(target) {
    if (!dragPayload) return;
    const payload = dragPayload;
    if (target?.matches('.day-cell')) schedule(payload, target.dataset.date);
    else if (target?.matches('#remove-zone') && payload.fromDate) change(() => C.removeFromDay(state, payload.fromDate, payload.ids), '已取消这次值日');
    endDrag();
  }
  document.addEventListener('dragstart', e => {
    const el = e.target.closest('.draggable'); if (!el || e.target.closest('button')) { e.preventDefault(); return; }
    const payload = payloadFor(el); if (!payload) { e.preventDefault(); return; }
    e.dataTransfer.setData('text/plain', JSON.stringify(payload)); e.dataTransfer.effectAllowed = payload.fromDate ? 'move' : 'copy';
    startDrag(payload, el);
  });
  document.addEventListener('dragover', e => {
    if (!dragPayload) return;
    const target = e.target.closest('.day-cell,#remove-zone');
    if (target && (target.matches('.day-cell') || dragPayload.fromDate)) { e.preventDefault(); e.dataTransfer.dropEffect = dragPayload.fromDate ? 'move' : 'copy'; highlight(target); } else highlight(null);
  });
  document.addEventListener('drop', e => { if (!dragPayload) return; e.preventDefault(); suppressClickUntil = Date.now() + 350; performDrop(e.target.closest('.day-cell,#remove-zone')); });
  document.addEventListener('dragend', endDrag);
  document.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || (e.pointerType !== 'mouse' && !e.target.closest('.drag-handle')) || e.target.closest('button')) return;
    const el = e.target.closest('.draggable'), payload = payloadFor(el); if (!payload) return;
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY, el, payload, active: false };
    el.setPointerCapture(e.pointerId);
  });
  document.addEventListener('pointermove', e => {
    if (!touch || touch.id !== e.pointerId) return;
    if (!touch.active && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 7) {
      touch.active = true; startDrag(touch.payload, touch.el);
      $('#drag-ghost').textContent = touch.payload.label + (touch.payload.ids.length > 1 ? ` · ${touch.payload.ids.length} 人` : ''); $('#drag-ghost').hidden = false;
    }
    if (!touch.active) return;
    e.preventDefault(); $('#drag-ghost').style.left = e.clientX + 'px'; $('#drag-ghost').style.top = e.clientY + 'px';
    highlight(document.elementFromPoint(e.clientX, e.clientY)?.closest('.day-cell,#remove-zone'));
    if (e.clientY > innerHeight - 65) window.scrollBy(0, 14); else if (e.clientY < 65) window.scrollBy(0, -14);
  }, { passive: false });
  document.addEventListener('pointerup', e => {
    if (!touch || touch.id !== e.pointerId) return;
    const active = touch.active; touch = null;
    if (active) { suppressClickUntil = Date.now() + 500; performDrop(document.elementFromPoint(e.clientX, e.clientY)?.closest('.day-cell,#remove-zone')); }
  });
  document.addEventListener('pointercancel', () => { touch = null; endDrag(); });
  fillIcons(); render();
  if (loadError) toast(loadError); else persist();
})();

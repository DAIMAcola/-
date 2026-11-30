(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DutyCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const key = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const parseDate = value => { const [y, m, d] = value.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && key(parseDate(value)) === value;
  const clone = value => JSON.parse(JSON.stringify(value));
  function monthDays(year, month, weekdaysOnly = false) {
    const first = new Date(year, month, 1, 12);
    const start = new Date(year, month, 1 - (first.getDay() + 6) % 7, 12);
    const rows = Math.ceil(((first.getDay() + 6) % 7 + new Date(year, month + 1, 0).getDate()) / 7);
    const days = [];
    for (let n = 0; n < rows * 7; n++) {
      const date = new Date(start); date.setDate(start.getDate() + n);
      if (!weekdaysOnly || (date.getDay() !== 0 && date.getDay() !== 6)) days.push({ key: key(date), day: date.getDate(), outside: date.getMonth() !== month, weekend: date.getDay() === 0 || date.getDay() === 6 });
    }
    return days;
  }
  function parseNames(text) { return [...new Set(text.replace(/^\s*\d+[.、)）\s]+/gm, '').split(/[\n\r,，;；、\t]+/).map(v => v.trim().replace(/^\d+[.、)）\s]+/, '').trim()).filter(Boolean))]; }
  function addToDay(state, date, ids, groupId = null) {
    if (!validDate(date)) throw new Error('日期无效');
    const roster = new Set(state.students.map(s => s.id));
    const members = [...new Set(ids)].filter(id => roster.has(id));
    const day = state.assignments[date] || [];
    const existing = new Set(day.map(a => a.studentId));
    const fresh = members.filter(id => !existing.has(id));
    const batchId = groupId && fresh.length ? uid() : null;
    if (fresh.length) state.assignments[date] = [...day, ...fresh.map(studentId => ({ studentId, groupId, batchId }))];
    return { added: fresh.length, skipped: members.length - fresh.length };
  }
  function moveToDay(state, fromDate, toDate, ids, groupId = null) {
    if (!validDate(fromDate) || !validDate(toDate)) throw new Error('日期无效');
    if (fromDate === toDate) return { added: 0, skipped: 0, unchanged: true };
    const available = new Set((state.assignments[fromDate] || []).map(a => a.studentId));
    const moving = [...new Set(ids)].filter(id => available.has(id));
    const result = addToDay(state, toDate, moving, groupId);
    removeFromDay(state, fromDate, moving);
    return result;
  }
  function removeFromDay(state, date, ids) {
    const selected = new Set(ids);
    const original = state.assignments[date] || [];
    const next = original.filter(a => !selected.has(a.studentId));
    if (next.length) state.assignments[date] = next;
    else delete state.assignments[date];
    return original.length - next.length;
  }
  function autoGroups(students) {
    const groups = [];
    for (let n = 0; n + 4 <= students.length; n += 4) groups.push({ id: uid(), name: `第 ${groups.length + 1} 组`, members: students.slice(n, n + 4).map(s => s.id), color: groups.length % 6 });
    return groups;
  }
  function validateState(value) {
    if (!value || value.version !== 1 || !Array.isArray(value.students) || !Array.isArray(value.groups) || !value.assignments || typeof value.assignments !== 'object' || Array.isArray(value.assignments)) throw new Error('这不是有效的值日表备份');
    if (value.students.length > 500) throw new Error('最多支持 500 位同学');
    const ids = new Set();
    const students = value.students.map(s => {
      if (!s || typeof s.id !== 'string' || !s.id || ids.has(s.id) || typeof s.name !== 'string' || !s.name.trim() || s.name.length > 40) throw new Error('备份中的名单格式有误');
      ids.add(s.id); return { id: s.id, name: s.name.trim() };
    });
    const groupIds = new Set();
    const groups = value.groups.map((g, i) => {
      if (!g || typeof g.id !== 'string' || !g.id || groupIds.has(g.id) || typeof g.name !== 'string' || !g.name.trim() || g.name.length > 40 || !Array.isArray(g.members) || g.members.length !== 4 || new Set(g.members).size !== 4 || g.members.some(id => !ids.has(id))) throw new Error('备份中的四人小组格式有误');
      groupIds.add(g.id); return { id: g.id, name: g.name.trim(), members: [...g.members], color: Number.isInteger(g.color) ? Math.abs(g.color) % 6 : i % 6 };
    });
    const assignments = Object.create(null);
    for (const [date, entries] of Object.entries(value.assignments)) {
      if (!validDate(date) || !Array.isArray(entries) || entries.length > 500) throw new Error('备份中的日期安排格式有误');
      const seen = new Set();
      assignments[date] = entries.map(a => {
        if (!a || !ids.has(a.studentId) || seen.has(a.studentId)) throw new Error('备份中的值日人员有误');
        seen.add(a.studentId);
        return { studentId: a.studentId, groupId: groupIds.has(a.groupId) ? a.groupId : null, batchId: typeof a.batchId === 'string' ? a.batchId : null };
      });
    }
    const settings = value.settings || {};
    return { version: 1, students, groups, assignments, demo: !!value.demo, settings: { title: typeof settings.title === 'string' ? settings.title.slice(0, 50) : '我们班的值日表', viewDate: validDate(settings.viewDate) ? settings.viewDate : key(new Date()), weekdaysOnly: !!settings.weekdaysOnly }, lastSaved: typeof value.lastSaved === 'string' ? value.lastSaved : '' };
  }
  function demoState(now = new Date()) {
    const names = '林晓雨 陈子涵 周予安 许明轩 沈念初 江亦辰 宋可欣 顾思远 叶舒宁 陆星河 夏知意 程以安 苏沐阳 唐书瑶 温子墨 何若晴 韩景行 方语桐 李嘉禾 赵一诺 王雨彤 刘皓然 吴星语 郑昕然'.split(' ');
    const students = names.map(name => ({ id: uid(), name }));
    const state = { version: 1, students, groups: autoGroups(students), assignments: {}, demo: true, settings: { title: '我们班的值日表', viewDate: key(now), weekdaysOnly: false }, lastSaved: '' };
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 12); let group = 0;
    for (let n = 0; n < 31 && group < 6; n++) {
      const date = new Date(start); date.setDate(start.getDate() + n);
      if (date.getMonth() !== now.getMonth()) break;
      if (date.getDay() !== 0 && date.getDay() !== 6) { addToDay(state, key(date), state.groups[group].members, state.groups[group].id); group++; }
    }
    return state;
  }
  return { uid, key, parseDate, validDate, clone, monthDays, parseNames, addToDay, moveToDay, removeFromDay, autoGroups, validateState, demoState };
});

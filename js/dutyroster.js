/* ===== Arctic HRMS — Department Weekly Duty Roster Generator & Print Sheet ===== */
'use strict';

let _drDeptId = '';
let _drWeekStart = '';

function _drAddDays(iso, days) {
  const d = parseLocalDate(iso);
  d.setDate(d.getDate() + Number(days || 0));
  return formatLocalDate(d);
}

function _drMondayOf(iso = todayLocal()) {
  const d = parseLocalDate(iso);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return formatLocalDate(d);
}

function _drFmtDMY(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

function _drWeekDays(weekStart) {
  const labels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  return labels.map((dayName, i) => {
    const iso = _drAddDays(weekStart, i);
    return { i, dayName, iso, dmy: _drFmtDMY(iso), isWeekend: i >= 5 };
  });
}

function _drFormatHourShort(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hh, mm] = hhmm.split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return hhmm;
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return mm === 0 ? String(h12) : `${h12}.${String(mm).padStart(2, '0')}`;
}

function _drShiftLabel(sh) {
  if (!sh) return '';
  if (typeof isOvernightShift === 'function' && isOvernightShift(sh)) return 'NIGHT';
  if (/night/i.test(sh.name || '') || /^n(gt|ight)?$/i.test(sh.code || '')) return 'NIGHT';
  const s = _drFormatHourShort(sh.start);
  const e = _drFormatHourShort(sh.end);
  return s && e ? `${s}-${e}` : (sh.code || '');
}

function _drDefaultLunchLines(co) {
  const seen = new Set();
  const out = [];
  (co?.shifts || []).filter(s => s.active !== false).forEach(sh => {
    const lbl = _drShiftLabel(sh);
    if (!lbl || lbl === 'NIGHT' || seen.has(lbl)) return;
    seen.add(lbl);
    if (!sh.start || !sh.start.includes(':')) return;
    const [hh, mm] = sh.start.split(':').map(Number);
    const total = (hh * 60 + mm) + 330; // ~5.5 hrs after shift start
    const lh = Math.floor((total % 1440) / 60);
    const lm = total % 60;
    const ampm = lh >= 12 ? 'PM' : 'AM';
    const lh12 = lh % 12 === 0 ? 12 : lh % 12;
    out.push(`${lbl} = ${String(lh12).padStart(2, '0')}.${String(lm).padStart(2, '0')} ${ampm}`);
  });
  return out.length ? out.join('\n') : '8-5 = 01.30 PM';
}

function _drEnsureState(co) {
  co.dutyRosters = (co.dutyRosters && typeof co.dutyRosters === 'object' && !Array.isArray(co.dutyRosters)) ? co.dutyRosters : {};
  const activeDepts = (co.depts || []).filter(d => !d.archived);
  if (!_drDeptId || (_drDeptId !== 'ALL' && !activeDepts.some(d => d.id === _drDeptId))) {
    _drDeptId = activeDepts[0]?.id || 'ALL';
  }
  if (!_drWeekStart) _drWeekStart = _drMondayOf(todayLocal());
}

function _drKey(deptId, weekStart) {
  return `${deptId || 'ALL'}|${weekStart}`;
}

function _drBuildRowsFromEmps(co, deptId, weekStart) {
  const days = _drWeekDays(weekStart);
  const emps = (co.emps || []).filter(e =>
    e.status !== 'Exited' && (deptId === 'ALL' || e.deptId === deptId)
  ).slice().sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));

  return emps.map(e => {
    const defSh = getShift(co, e.shiftId);
    const cells = days.map(d => {
      // Approved leave check
      const onLeave = (co.leaves || []).some(l =>
        l.empId === e.id && l.status === 'Approved' && l.from <= d.iso && l.to >= d.iso
      );
      if (onLeave) return 'L';
      // Specific date roster override
      const ovId = co.roster?.[`${e.id}|${d.iso}`];
      const sh = ovId ? getShift(co, ovId) : defSh;
      // Weekly off check
      const dow = parseLocalDate(d.iso).getDay();
      const woDays = Array.isArray(e.wo) && e.wo.length ? e.wo : (sh?.wo || [0]);
      if (!ovId && woDays.includes(dow)) return 'OFF';
      return _drShiftLabel(sh);
    });
    return {
      empId: e.id,
      name: (e.name || '').toUpperCase(),
      code: e.code || '',
      area: (e.des || empSubDeptName(co, e) || '').toUpperCase(),
      days: cells
    };
  });
}

function _drDeptDisplayName(co, deptId) {
  if (deptId === 'ALL') return 'ALL DEPARTMENTS';
  const d = (co.depts || []).find(x => x.id === deptId);
  return (d?.name || 'DEPARTMENT').toUpperCase();
}

function _drCreateDefaultRoster(co, deptId, weekStart) {
  const dept = deptId !== 'ALL' ? (co.depts || []).find(x => x.id === deptId) : null;
  const gm = dept?.gmId ? getEmp(co, dept.gmId) : null;
  return {
    id: _drKey(deptId, weekStart),
    deptId,
    weekStart,
    title: `${_drDeptDisplayName(co, deptId)} DUTY ROSTER`,
    rows: _drBuildRowsFromEmps(co, deptId, weekStart),
    notesText: '',
    lunchText: _drDefaultLunchLines(co),
    orgName: (co.name || '').toUpperCase(),
    signName: gm ? gm.name.toUpperCase() : '',
    signRole: gm ? (gm.des || 'GENERAL MANAGER').toUpperCase() : (dept ? `HOD / MANAGER - ${dept.name.toUpperCase()}` : 'GENERAL MANAGER'),
    updatedAt: nowStamp(),
    updatedBy: currentActorName()
  };
}

function _drCellClass(val) {
  const v = String(val || '').trim().toUpperCase();
  if (!v) return '';
  if (v === 'OFF' || v === 'WO') return 'dr-off';
  if (v === 'L' || v === 'LEAVE') return 'dr-lv';
  if (v.includes('NIGHT') || v === 'NGT') return 'dr-ngt';
  return '';
}

function _drDatalistOptions(co) {
  const set = new Set(['OFF', 'L', 'NIGHT', '6-3', '7-4', '8-5', '9-6', '1-10', '2-11', '6.30-3.30']);
  (co.shifts || []).forEach(sh => {
    const lbl = _drShiftLabel(sh);
    if (lbl) set.add(lbl);
    if (sh.code) set.add(sh.code);
  });
  return [...set].map(v => `<option value="${esc(v)}"></option>`).join('');
}

function _drEnsureCurrent(co) {
  _drEnsureState(co);
  const key = _drKey(_drDeptId, _drWeekStart);
  return co.dutyRosters[key] || null;
}

function drSelectDept(deptId) {
  _drDeptId = deptId;
  render();
}

function drSetWeek(iso) {
  if (!iso) return;
  _drWeekStart = _drMondayOf(iso);
  render();
}

function drShiftWeek(deltaDays) {
  _drWeekStart = _drAddDays(_drWeekStart || _drMondayOf(todayLocal()), deltaDays);
  render();
}

function drGenerateRoster(coId, forceRebuild = false) {
  const co = getCo(coId); if (!co) return;
  if (!isSA() && !canPerm('manageShifts', co)) { toast('Shift management permission required', 'err'); return; }
  _drEnsureState(co);
  const key = _drKey(_drDeptId, _drWeekStart);
  const run = () => {
    const prev = co.dutyRosters[key];
    const next = _drCreateDefaultRoster(co, _drDeptId, _drWeekStart);
    if (prev && !forceRebuild) {
      next.notesText = prev.notesText || '';
      next.lunchText = prev.lunchText || next.lunchText;
      next.signName = prev.signName || next.signName;
      next.signRole = prev.signRole || next.signRole;
    }
    co.dutyRosters[key] = next;
    addCoAudit(co, 'Duty Roster Generated', `${_drDeptDisplayName(co, _drDeptId)} (${_drFmtDMY(_drWeekStart)})`);
    saveDB();
    toast(`Duty roster generated (${next.rows.length} staff)`, 'ok');
    render();
  };
  if (co.dutyRosters[key] && forceRebuild) {
    confirmDlg('Regenerate Duty Roster?', 'Rebuild this week\'s grid from the current department employees, shift defaults, overrides, and approved leaves? Manual cell edits for this week will be replaced.', run, 'Regenerate', 'pri');
  } else {
    run();
  }
}

function drCopyPrevWeek(coId) {
  const co = getCo(coId); if (!co) return;
  if (!isSA() && !canPerm('manageShifts', co)) { toast('Shift management permission required', 'err'); return; }
  _drEnsureState(co);
  const prevStart = _drAddDays(_drWeekStart, -7);
  const prev = co.dutyRosters[_drKey(_drDeptId, prevStart)];
  if (!prev) { toast('No saved roster found for the previous week', 'warn'); return; }
  const key = _drKey(_drDeptId, _drWeekStart);
  co.dutyRosters[key] = {
    ...JSON.parse(JSON.stringify(prev)),
    id: key,
    weekStart: _drWeekStart,
    updatedAt: nowStamp(),
    updatedBy: currentActorName()
  };
  addCoAudit(co, 'Duty Roster Copied', `${_drDeptDisplayName(co, _drDeptId)}: ${_drFmtDMY(prevStart)} -> ${_drFmtDMY(_drWeekStart)}`);
  saveDB();
  toast(`Copied roster from week of ${_drFmtDMY(prevStart)}`, 'ok');
  render();
}

function drUpdateField(coId, field, value) {
  const co = getCo(coId); if (!co) return;
  const r = _drEnsureCurrent(co); if (!r) return;
  r[field] = value;
  r.updatedAt = nowStamp();
  r.updatedBy = currentActorName();
  saveDB(true);
}

function drUpdateRow(coId, rowIdx, field, value, dayIdx = null) {
  const co = getCo(coId); if (!co) return;
  const r = _drEnsureCurrent(co); if (!r || !r.rows[rowIdx]) return;
  if (dayIdx !== null) {
    r.rows[rowIdx].days[dayIdx] = value;
    const cellEl = document.getElementById(`dr_cell_${rowIdx}_${dayIdx}`);
    if (cellEl) {
      cellEl.classList.remove('dr-off', 'dr-lv', 'dr-ngt');
      const cls = _drCellClass(value);
      if (cls) cellEl.classList.add(cls);
    }
  } else {
    r.rows[rowIdx][field] = value;
  }
  r.updatedAt = nowStamp();
  r.updatedBy = currentActorName();
  saveDB(true);
}

function drAddRow(coId) {
  const co = getCo(coId); if (!co) return;
  const r = _drEnsureCurrent(co); if (!r) return;
  r.rows.push({ empId: '', name: '', code: '', area: '', days: ['', '', '', '', '', '', ''] });
  r.updatedAt = nowStamp();
  saveDB();
  render();
}

function drRemoveRow(coId, rowIdx) {
  const co = getCo(coId); if (!co) return;
  const r = _drEnsureCurrent(co); if (!r || !r.rows[rowIdx]) return;
  r.rows.splice(rowIdx, 1);
  r.updatedAt = nowStamp();
  saveDB();
  render();
}

function drSaveNow(coId) {
  const co = getCo(coId); if (!co) return;
  const r = _drEnsureCurrent(co); if (!r) return;
  r.updatedAt = nowStamp();
  r.updatedBy = currentActorName();
  addCoAudit(co, 'Duty Roster Saved', `${r.title} (${_drFmtDMY(r.weekStart)})`);
  saveDB();
  toast('Duty roster saved', 'ok');
  render();
}

function drDeleteRoster(coId, key) {
  const co = getCo(coId); if (!co || !co.dutyRosters?.[key]) return;
  const r = co.dutyRosters[key];
  confirmDlg('Delete Duty Roster?', `Delete <b>${esc(r.title)}</b> (${_drFmtDMY(r.weekStart)})?`, () => {
    delete co.dutyRosters[key];
    addCoAudit(co, 'Duty Roster Deleted', `${r.title} (${_drFmtDMY(r.weekStart)})`);
    saveDB();
    toast('Duty roster deleted', 'ok');
    render();
  }, 'Delete', 'bad');
}

function drOpenSaved(deptId, weekStart) {
  _drDeptId = deptId;
  _drWeekStart = weekStart;
  render();
}

function drExportCsv(coId) {
  const co = getCo(coId); if (!co) return;
  const r = _drEnsureCurrent(co); if (!r) { toast('Generate a duty roster first', 'warn'); return; }
  const days = _drWeekDays(r.weekStart);
  const header = ['SL.NO', 'NAME', 'ID.NO', 'AREAS', ...days.map(d => `${d.dayName} (${d.dmy})`)];
  const rows = r.rows.map((row, i) => [i + 1, row.name, row.code, row.area, ...(row.days || [])]);
  csvDownload(`${co.prefix}-duty-roster-${slugify(_drDeptDisplayName(co, r.deptId))}-${r.weekStart}.csv`, header, rows);
}

function drPrintRoster(coId) {
  const co = getCo(coId); if (!co) return;
  const r = _drEnsureCurrent(co); if (!r) { toast('Generate a duty roster first', 'warn'); return; }
  const days = _drWeekDays(r.weekStart);
  const notesLines = String(r.notesText || '').split('\n').map(s => s.trim()).filter(Boolean);
  const lunchLines = String(r.lunchText || '').split('\n').map(s => s.trim()).filter(Boolean);
  const maxFooterLines = Math.max(notesLines.length, lunchLines.length, 3);

  const footerRows = [];
  for (let i = 0; i < maxFooterLines; i++) {
    const n = notesLines[i] || '';
    const l = lunchLines[i] || '';
    footerRows.push(`<tr>
      <td colspan="4" class="drp-foot-cell">${esc(n)}</td>
      <td colspan="4" class="drp-foot-cell">${esc(l)}</td>
      ${i === 0 ? `<td colspan="3" rowspan="${maxFooterLines}" class="drp-sign-cell">
        <div class="drp-sign-org">${esc(r.orgName || co.name)}</div>
        ${r.signName ? `<div class="drp-sign-name">${esc(r.signName)}</div>` : '<div class="drp-sign-space"></div>'}
        <div class="drp-sign-role">${esc(r.signRole || '')}</div>
      </td>` : ''}
    </tr>`);
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(r.title)} (${_drFmtDMY(r.weekStart)})</title>
<style>
  @page { size: A4 landscape; margin: 8mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #111; background: #fff; }
  .drp-bar { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 14px; background: #f1f5f9; border-bottom: 1px solid #cbd5e1; }
  .drp-bar button { padding: 7px 14px; font-weight: 700; font-size: 13px; border: 1px solid #102147; background: #102147; color: #fff; border-radius: 4px; cursor: pointer; }
  .drp-bar button.sec { background: #fff; color: #111; border-color: #94a3b8; }
  .drp-wrap { padding: 12px; }
  .drp-head { display: flex; align-items: center; justify-content: center; gap: 12px; margin-bottom: 8px; position: relative; }
  .drp-logo { max-height: 38px; max-width: 110px; object-fit: contain; position: absolute; left: 0; }
  .drp-title { font-size: 18px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; text-align: center; }
  .drp-sub { font-size: 11px; color: #334155; text-align: center; margin-top: 2px; }
  table.drp-tbl { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 10.5px; }
  table.drp-tbl th, table.drp-tbl td { border: 1.2px solid #222; padding: 4px 5px; text-align: center; vertical-align: middle; word-wrap: break-word; }
  table.drp-tbl th { background: #d9d9d9; font-weight: 800; font-size: 10px; text-transform: uppercase; }
  table.drp-tbl th.wknd { background: #bfbfbf; }
  table.drp-tbl td.tl { text-align: left; }
  table.drp-tbl td.off { background: #ececec; font-weight: 700; }
  table.drp-tbl td.lv { background: #fef3c7; font-weight: 700; }
  table.drp-tbl td.ngt { background: #e2e8f0; font-weight: 700; }
  table.drp-tbl tr.drp-foot-hd td { background: #d9d9d9; font-weight: 800; font-size: 10px; text-transform: uppercase; }
  td.drp-foot-cell { font-weight: 700; font-size: 10px; text-align: center; height: 22px; }
  td.drp-sign-cell { vertical-align: bottom !important; padding: 10px 8px !important; }
  .drp-sign-org { font-weight: 800; font-size: 10.5px; margin-bottom: 18px; }
  .drp-sign-space { height: 20px; }
  .drp-sign-name { font-weight: 800; font-size: 10.5px; }
  .drp-sign-role { font-weight: 700; font-size: 9.5px; color: #222; margin-top: 2px; }
  @media print { .drp-bar { display: none !important; } .drp-wrap { padding: 0; } }
</style>
</head>
<body>
  <div class="drp-bar">
    <button class="sec" onclick="window.close()">Close</button>
    <button onclick="window.print()">Print A4 Landscape</button>
  </div>
  <div class="drp-wrap">
    <div class="drp-head">
      ${co.logo ? `<img class="drp-logo" src="${co.logo}" alt="">` : ''}
      <div>
        <div class="drp-title">${esc(r.title)}</div>
        <div class="drp-sub">${esc(co.name)} &middot; Week: ${_drFmtDMY(days[0].iso)} to ${_drFmtDMY(days[6].iso)}</div>
      </div>
    </div>
    <table class="drp-tbl">
      <colgroup>
        <col style="width:4.5%">
        <col style="width:14%">
        <col style="width:8.5%">
        <col style="width:13.5%">
        ${days.map(() => '<col style="width:8.5%">').join('')}
      </colgroup>
      <thead>
        <tr>
          <th rowspan="2">SL.NO</th>
          <th rowspan="2">NAME</th>
          <th rowspan="2">ID.NO</th>
          <th rowspan="2">AREAS</th>
          ${days.map(d => `<th class="${d.isWeekend ? 'wknd' : ''}">${d.dayName}</th>`).join('')}
        </tr>
        <tr>
          ${days.map(d => `<th class="${d.isWeekend ? 'wknd' : ''}" style="font-size:9px">${d.dmy}</th>`).join('')}
        </tr>
      </thead>
      <tbody>
        ${r.rows.map((row, idx) => `<tr>
          <td><b>${idx + 1}</b></td>
          <td class="tl"><b>${esc(row.name)}</b></td>
          <td><b>${esc(row.code)}</b></td>
          <td><b>${esc(row.area)}</b></td>
          ${days.map((d, di) => {
            const val = row.days?.[di] || '';
            const up = String(val).trim().toUpperCase();
            const cls = (up === 'OFF' || up === 'WO') ? 'off' : (up === 'L' || up === 'LEAVE') ? 'lv' : (up.includes('NIGHT') || up === 'NGT') ? 'ngt' : (d.isWeekend ? 'off' : '');
            return `<td class="${cls}"><b>${esc(val)}</b></td>`;
          }).join('')}
        </tr>`).join('')}
        <tr class="drp-foot-hd">
          <td colspan="4">SPECIAL DUTIES / NOTES</td>
          <td colspan="4">LUNCH TIMING</td>
          <td colspan="3">APPROVED BY</td>
        </tr>
        ${footerRows.join('')}
      </tbody>
    </table>
  </div>
</body>
</html>`;

  const w = window.open('', '_blank');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
    setTimeout(() => { try { w.focus(); } catch (e) {} }, 120);
  } else {
    toast('Allow pop-ups to open the printable Duty Roster sheet', 'warn');
  }
}

function dutyRosterTabHtml(co) {
  _drEnsureState(co);
  const canEdit = canPerm('manageShifts', co) || isSA();
  const activeDepts = (co.depts || []).filter(d => !d.archived);
  const days = _drWeekDays(_drWeekStart);
  const roster = _drEnsureCurrent(co);
  const savedList = Object.values(co.dutyRosters || {}).slice().sort((a, b) => (b.weekStart || '').localeCompare(a.weekStart || ''));
  const prevExists = !!co.dutyRosters?.[_drKey(_drDeptId, _drAddDays(_drWeekStart, -7))];

  const toolbarHtml = `<div class="card sec">
    <div class="dr-toolbar">
      <label class="lb" style="min-width:190px;flex:1">Department
        <select onchange="drSelectDept(this.value)">
          ${activeDepts.map(d => `<option value="${esc(d.id)}" ${_drDeptId === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
          <option value="ALL" ${_drDeptId === 'ALL' ? 'selected' : ''}>All Departments</option>
        </select>
      </label>
      <label class="lb" style="min-width:165px">Week Start (Mon)
        <input type="date" value="${esc(_drWeekStart)}" onchange="drSetWeek(this.value)">
      </label>
      <div class="row" style="gap:6px;align-self:end;flex-wrap:wrap">
        <button type="button" class="b g sm" onclick="drShiftWeek(-7)" title="Previous week">&lsaquo; Prev</button>
        <button type="button" class="b g sm" onclick="drSetWeek('${_drMondayOf(todayLocal())}')">This Week</button>
        <button type="button" class="b g sm" onclick="drShiftWeek(7)" title="Next week">Next &rsaquo;</button>
      </div>
    </div>
    <div class="row mt12" style="gap:8px;flex-wrap:wrap;justify-content:space-between">
      <div class="mu sm-t">Week: <b>${_drFmtDMY(days[0].iso)}</b> to <b>${_drFmtDMY(days[6].iso)}</b> &middot; ${esc(_drDeptDisplayName(co, _drDeptId))}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">
        ${canEdit ? `<button type="button" class="b pri sm" onclick="drGenerateRoster('${co.id}',${!!roster})">${ic('calendar')} ${roster ? 'Regenerate' : 'Generate Roster'}</button>` : ''}
        ${canEdit && prevExists ? `<button type="button" class="b g sm" onclick="drCopyPrevWeek('${co.id}')">${ic('copy')} Copy Prev Week</button>` : ''}
        ${roster ? `<button type="button" class="b g sm" onclick="drExportCsv('${co.id}')">${ic('dl')} CSV</button>` : ''}
        ${roster ? `<button type="button" class="b ok sm" onclick="drPrintRoster('${co.id}')">${ic('printer')} Print A4</button>` : ''}
      </div>
    </div>
  </div>`;

  if (!roster) {
    return `${toolbarHtml}
    <div class="card sec">
      <div class="empty">${ic('calendar', 'i lg')}
        <div>
          <b>No duty roster generated for this week</b>
          <p>${canEdit ? `Click <b>Generate Roster</b> to automatically build the 7-day duty roster for <b>${esc(_drDeptDisplayName(co, _drDeptId))}</b> from employee shifts, overrides, and approved leaves.` : 'Ask your manager or HR to publish this department\'s duty roster.'}</p>
        </div>
      </div>
    </div>
    ${savedList.length ? _drSavedHistoryHtml(co, savedList, canEdit) : ''}`;
  }

  return `${toolbarHtml}
  <datalist id="dr_shift_list">${_drDatalistOptions(co)}</datalist>
  <div class="card flush sec">
    <div class="card-hd" style="padding:14px 18px 10px;gap:10px;flex-wrap:wrap">
      <div style="flex:1;min-width:220px">
        ${canEdit
          ? `<input class="dr-title-inp" value="${esc(roster.title)}" onchange="drUpdateField('${co.id}','title',this.value)" placeholder="DUTY ROSTER TITLE">`
          : `<h3 style="margin:0">${esc(roster.title)}</h3>`}
        <div class="mu xs-t mt8">Last updated ${esc(roster.updatedAt || '')}${roster.updatedBy ? ` by ${esc(roster.updatedBy)}` : ''}</div>
      </div>
      ${canEdit ? `<div class="row" style="gap:6px;flex-wrap:wrap">
        <button type="button" class="b g sm" onclick="drAddRow('${co.id}')">${ic('plus')} Add Row</button>
        <button type="button" class="b pri sm" onclick="drSaveNow('${co.id}')">Save Roster</button>
      </div>` : ''}
    </div>

    <div class="tw">
      <table class="dr-matrix">
        <thead>
          <tr>
            <th rowspan="2" style="width:42px">SL</th>
            <th rowspan="2" style="min-width:140px">Name</th>
            <th rowspan="2" style="min-width:86px">ID No</th>
            <th rowspan="2" style="min-width:130px">Area / Post</th>
            ${days.map(d => `<th class="${d.isWeekend ? 'dr-wknd' : ''}" style="min-width:86px">${d.dayName}</th>`).join('')}
            ${canEdit ? '<th rowspan="2" style="width:38px"></th>' : ''}
          </tr>
          <tr>
            ${days.map(d => `<th class="${d.isWeekend ? 'dr-wknd' : ''} mono xs-t">${d.dmy}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${roster.rows.map((row, ri) => `<tr>
            <td class="n"><b>${ri + 1}</b></td>
            <td>${canEdit ? `<input class="dr-inp bold" value="${esc(row.name)}" onchange="drUpdateRow('${co.id}',${ri},'name',this.value)">` : `<b>${esc(row.name)}</b>`}</td>
            <td>${canEdit ? `<input class="dr-inp mono" value="${esc(row.code)}" onchange="drUpdateRow('${co.id}',${ri},'code',this.value)">` : `<span class="mono">${esc(row.code)}</span>`}</td>
            <td>${canEdit ? `<input class="dr-inp" value="${esc(row.area)}" placeholder="Area / counter" onchange="drUpdateRow('${co.id}',${ri},'area',this.value)">` : esc(row.area)}</td>
            ${days.map((d, di) => {
              const val = row.days?.[di] || '';
              const cls = _drCellClass(val);
              return `<td id="dr_cell_${ri}_${di}" class="dr-day-td ${cls}${d.isWeekend ? ' dr-wknd-td' : ''}">
                ${canEdit
                  ? `<input class="dr-inp center" list="dr_shift_list" value="${esc(val)}" onchange="drUpdateRow('${co.id}',${ri},'days',this.value,${di})">`
                  : `<b>${esc(val)}</b>`}
              </td>`;
            }).join('')}
            ${canEdit ? `<td class="n"><button type="button" class="b bad-g sm" style="padding:4px 6px" title="Remove row" onclick="drRemoveRow('${co.id}',${ri})">${ic('trash')}</button></td>` : ''}
          </tr>`).join('') || `<tr><td colspan="${canEdit ? 12 : 11}" class="mu">No rows in this roster. Click <b>Add Row</b> or <b>Regenerate</b>.</td></tr>`}
        </tbody>
      </table>
    </div>

    <div class="dr-footer-grid">
      <div class="dr-foot-box">
        <div class="dr-foot-lbl">Special Duties / Notes</div>
        ${canEdit
          ? `<textarea rows="4" placeholder="One entry per line (e.g. PRO counter, Note writing, Extra duty)" onchange="drUpdateField('${co.id}','notesText',this.value)">${esc(roster.notesText || '')}</textarea>`
          : `<div class="dr-foot-ro">${esc(roster.notesText || '—').replace(/\n/g, '<br>')}</div>`}
      </div>
      <div class="dr-foot-box">
        <div class="dr-foot-lbl">Lunch Timing</div>
        ${canEdit
          ? `<textarea rows="4" placeholder="e.g. 6-3 = 12.30 PM" onchange="drUpdateField('${co.id}','lunchText',this.value)">${esc(roster.lunchText || '')}</textarea>`
          : `<div class="dr-foot-ro">${esc(roster.lunchText || '—').replace(/\n/g, '<br>')}</div>`}
      </div>
      <div class="dr-foot-box">
        <div class="dr-foot-lbl">Approved By / Signatory</div>
        ${canEdit ? `<div style="display:grid;gap:6px">
          <input value="${esc(roster.orgName || '')}" placeholder="Organization name" onchange="drUpdateField('${co.id}','orgName',this.value)">
          <input value="${esc(roster.signName || '')}" placeholder="Signatory name" onchange="drUpdateField('${co.id}','signName',this.value)">
          <input value="${esc(roster.signRole || '')}" placeholder="Designation (e.g. General Manager)" onchange="drUpdateField('${co.id}','signRole',this.value)">
        </div>` : `<div class="dr-foot-ro"><b>${esc(roster.orgName || co.name)}</b><br>${esc(roster.signName || '')}<br><span class="mu xs-t">${esc(roster.signRole || '')}</span></div>`}
      </div>
    </div>
  </div>
  ${savedList.length ? _drSavedHistoryHtml(co, savedList, canEdit) : ''}`;
}

function _drSavedHistoryHtml(co, savedList, canEdit) {
  return `<div class="card flush">
    <div class="card-hd" style="padding:14px 18px 0"><h3>Saved Duty Rosters (${savedList.length})</h3></div>
    <div class="tw mt12"><table class="compact">
      <thead><tr><th>Title</th><th>Department</th><th>Week</th><th class="n">Staff</th><th>Updated</th><th></th></tr></thead>
      <tbody>${savedList.map(r => `<tr>
        <td><b>${esc(r.title)}</b></td>
        <td>${esc(_drDeptDisplayName(co, r.deptId))}</td>
        <td class="mono xs-t">${_drFmtDMY(r.weekStart)} – ${_drFmtDMY(_drAddDays(r.weekStart, 6))}</td>
        <td class="n">${(r.rows || []).length}</td>
        <td class="xs-t mu">${esc(r.updatedAt || '')}</td>
        <td class="n" style="white-space:nowrap">
          <button type="button" class="b g sm" onclick="drOpenSaved('${esc(r.deptId)}','${esc(r.weekStart)}')">Open</button>
          ${canEdit ? `<button type="button" class="b bad-g sm" onclick="drDeleteRoster('${co.id}','${esc(r.id)}')">${ic('trash')}</button>` : ''}
        </td>
      </tr>`).join('')}</tbody>
    </table></div>
  </div>`;
}

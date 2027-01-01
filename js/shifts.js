/* ===== Arctic HRMS — Shift Management, Shift Code Maker & Roster ===== */
'use strict';

let shiftSubTab = 'codes';
let rosterMonth = monthLocal();

function isOvernightShift(sh) {
  return timeToMin(sh.end) <= timeToMin(sh.start);
}

function shiftsV() {
  const co = curCo();
  if (!co) return '';
  return `<div class="top">
    <div><h2>Shifts & Shift Codes</h2><div class="sub">Create shift codes, configure timings, grace periods, overnight rules & assign rosters</div></div>
    ${canPerm('manageShifts', co) ? `<button class="b pri" onclick="openShiftModal('${co.id}')">${ic('plus')} New Shift Code</button>` : ''}
  </div>
  <div class="subtabs">
    <button class="${shiftSubTab === 'codes' ? 'on' : ''}" onclick="shiftSubTab='codes';render()">${ic('shift')} Shift Codes (${co.shifts.length})</button>
    <button class="${shiftSubTab === 'roster' ? 'on' : ''}" onclick="shiftSubTab='roster';render()">${ic('att')} Employee Roster & Assignment</button>
    <button class="${shiftSubTab === 'duty' ? 'on' : ''}" onclick="shiftSubTab='duty';render()">${ic('calendar')} Duty Roster</button>
  </div>
  ${shiftsContentHtml(co, shiftSubTab)}`;
}

function shiftsContentHtml(co, sub = 'codes') {
  const canEdit = canPerm('manageShifts', co) || isSA();
  if (sub === 'duty') {
    return typeof dutyRosterTabHtml === 'function' ? dutyRosterTabHtml(co) : '';
  }
  if (sub === 'codes') {
    return `<div class="card flush"><div class="card-hd" style="padding:16px 18px 0"><h3>Configured Shift Codes</h3>${canEdit ? `<button class="b pri sm" onclick="openShiftModal('${co.id}')">${ic('plus')} Create Shift Code</button>` : ''}</div>
    <div class="tw mt12"><table>
      <thead><tr><th>Shift Code</th><th>Name</th><th>Timings</th><th>Grace / Break</th><th>Full / Half Hrs</th><th>Weekly Offs</th><th>Assigned Staff</th><th>Status</th><th></th></tr></thead>
      <tbody>${co.shifts.map(sh => {
        const overnight = isOvernightShift(sh);
        const cnt = co.emps.filter(e => e.shiftId === sh.id && e.status !== 'Exited').length;
        return `<tr>
          <td><span class="code-tag" style="background:${sh.color}20;color:${sh.color}">${esc(sh.code)}</span></td>
          <td><b>${esc(sh.name)}</b>${overnight ? ` <span class="tag" style="background:rgba(124,58,237,.15);color:#7C3AED">Overnight</span>` : ''}</td>
          <td class="mono">${esc(sh.start)} &rarr; ${esc(sh.end)}</td>
          <td>${sh.grace}m grace · ${sh.breakMin || 0}m break</td>
          <td>${sh.fullDayHrs}h / ${sh.halfDayHrs}h</td>
          <td>${(sh.wo || [0]).map(d => DAYS_SHORT[d]).join(', ') || 'None'}</td>
          <td><b>${cnt}</b></td>
          <td><span class="pill ${sh.active !== false ? 'Active' : 'Suspended'}">${sh.active !== false ? 'Active' : 'Inactive'}</span></td>
          <td class="n">${canEdit ? `<button class="b g sm" onclick="openShiftModal('${co.id}','${sh.id}')">Edit</button> ${co.shifts.length > 1 ? `<button class="b bad-g sm" onclick="deleteShift('${co.id}','${sh.id}')">${ic('trash')}</button>` : ''}` : ''}</td>
        </tr>`;
      }).join('')}</tbody>
    </table></div></div>`;
  }

  // Roster & Bulk Assignment
  const ids = visibleEmpIds(co);
  const emps = co.emps.filter(e => ids.includes(e.id) && e.status !== 'Exited');
  return `<div class="card sec">
    <div class="card-hd">
      <div><h3>Default Shift Assignment & Date Overrides</h3><div class="mu sm-t">Assign a permanent default shift code to employees/departments, or override specific dates (e.g. rotations).</div></div>
      ${canEdit ? `<div class="row">
        <button class="b pri sm" onclick="openBulkShiftModal('${co.id}')">${ic('swap')} Bulk Assign Shift</button>
        <button class="b g sm" onclick="openDateRosterModal('${co.id}')">${ic('att')} Date-Range Override</button>
      </div>` : ''}
    </div>
    ${emps.length ? `<div class="tw"><table>
      <thead><tr><th>Employee</th><th>Department</th><th>Default Shift Code</th><th>Timings</th><th>Weekly Off</th><th></th></tr></thead>
      <tbody>${emps.map(e => {
        const sh = getShift(co, e.shiftId);
        return `<tr>
          <td><span class="nm">${av(e.name)}<span><b>${esc(e.name)}</b><br><span class="mu xs-t">${esc(e.code)}</span></span></span></td>
          <td>${esc(empDeptName(co, e))}</td>
          <td>${canEdit ? `<select onchange="assignEmpShift('${co.id}','${e.id}',this.value)">${co.shifts.filter(x => x.active !== false || x.id === e.shiftId).map(x => `<option value="${x.id}" ${x.id === e.shiftId ? 'selected' : ''}>${esc(x.code)} — ${esc(x.name)}</option>`).join('')}</select>` : `<span class="code-tag" style="background:${sh.color}20;color:${sh.color}">${esc(sh.code)}</span> ${esc(sh.name)}`}</td>
          <td class="mono">${esc(sh.start)}–${esc(sh.end)}</td>
          <td>${(e.wo || sh.wo || [0]).map(d => DAYS_SHORT[d]).join(', ')}</td>
          <td class="n">${canEdit ? `<button class="b g sm" onclick="openDateRosterModal('${co.id}','${e.id}')">Override Dates</button>` : ''}</td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>` : `<div class="empty"><b>No active employees</b><p>Add employees first to assign shifts and build rosters.</p></div>`}
  </div>`;
}

function openShiftModal(coId, shiftId = null) {
  const co = getCo(coId); if (!co) return;
  const sh = shiftId ? co.shifts.find(x => x.id === shiftId) : null;
  const woSet = new Set(sh ? (sh.wo || [0]) : [0]);
  const m = modal(`<div class="mhd"><h3>${sh ? `Edit Shift Code — ${esc(sh.code)}` : 'Create New Shift Code'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Shift Code *<input id="sh_c" value="${esc(sh?.code || '')}" placeholder="e.g. GEN, ROT1, NGT" style="text-transform:uppercase"></label>
      <label class="lb">Shift Name *<input id="sh_n" value="${esc(sh?.name || '')}" placeholder="e.g. Rotational Shift A"></label>
      <label class="lb">Start Time *<input id="sh_s" type="time" value="${esc(sh?.start || '09:30')}"></label>
      <label class="lb">End Time *<input id="sh_e" type="time" value="${esc(sh?.end || '18:30')}"></label>
      <label class="lb">Grace Period (minutes)<input id="sh_g" type="number" min="0" value="${sh?.grace ?? 15}"></label>
      <label class="lb">Break Duration (minutes)<input id="sh_b" type="number" min="0" value="${sh?.breakMin ?? 60}"></label>
      <label class="lb">Full Day Hours<input id="sh_fh" type="number" step="0.5" min="1" value="${sh?.fullDayHrs ?? 8}"></label>
      <label class="lb">Half Day Hours<input id="sh_hh" type="number" step="0.5" min="1" value="${sh?.halfDayHrs ?? 4}"></label>
      <label class="lb">Badge Color<input id="sh_col" type="color" value="${esc(sh?.color || '#2563EB')}" style="height:38px;padding:3px"></label>
      <label class="perm-item" style="align-self:end"><input type="checkbox" id="sh_act" ${sh?.active !== false ? 'checked' : ''}><span>Active shift code</span></label>
    </div>
    <div class="mt12"><b class="sm-t">Weekly Off Pattern</b>
      <div class="row mt8">${DAYS_SHORT.map((d, idx) => `<label class="perm-item" style="padding:6px 10px"><input type="checkbox" class="sh_wo" value="${idx}" ${woSet.has(idx) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="sh_ok">${sh ? 'Save Shift Code' : 'Create Shift Code'}</button></div>`);
  m.querySelector('#sh_ok').onclick = () => {
    const code = m.querySelector('#sh_c').value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const name = m.querySelector('#sh_n').value.trim();
    const start = m.querySelector('#sh_s').value;
    const end = m.querySelector('#sh_e').value;
    if (!code || !name || !start || !end) { toast('Code, name, start & end time required', 'err'); return; }
    if (co.shifts.some(x => x.id !== shiftId && x.code === code)) { toast('Shift code already exists', 'err'); return; }
    const wo = [...m.querySelectorAll('.sh_wo:checked')].map(cb => Number(cb.value));
    const data = {
      code, name, start, end,
      grace: Math.max(0, Number(m.querySelector('#sh_g').value) || 0),
      breakMin: Math.max(0, Number(m.querySelector('#sh_b').value) || 0),
      fullDayHrs: Math.max(1, Number(m.querySelector('#sh_fh').value) || 8),
      halfDayHrs: Math.max(0.5, Number(m.querySelector('#sh_hh').value) || 4),
      color: m.querySelector('#sh_col').value || '#2563EB',
      active: !!m.querySelector('#sh_act').checked,
      wo
    };
    if (sh) { Object.assign(sh, data); addCoAudit(co, 'Shift Code Updated', `${code} (${start}-${end})`); }
    else { co.shifts.push({ id: uid('sh'), ...data }); addCoAudit(co, 'Shift Code Created', `${code} (${start}-${end})`); }
    saveDB(); m.remove(); toast(`Shift ${code} saved`, 'ok'); render();
  };
}

function deleteShift(coId, shiftId) {
  const co = getCo(coId); const sh = co?.shifts.find(x => x.id === shiftId); if (!sh || co.shifts.length <= 1) return;
  const fallback = co.shifts.find(x => x.id !== shiftId);
  confirmDlg('Delete Shift Code?', `Delete <b>${esc(sh.code)} — ${esc(sh.name)}</b>? Assigned employees will move to <b>${esc(fallback.code)}</b>.`, () => {
    co.emps.forEach(e => { if (e.shiftId === shiftId) e.shiftId = fallback.id; });
    co.shifts = co.shifts.filter(x => x.id !== shiftId);
    addCoAudit(co, 'Shift Code Deleted', sh.code);
    saveDB(); toast('Shift code deleted', 'ok'); render();
  }, 'Delete', 'bad');
}

function assignEmpShift(coId, empId, shiftId) {
  const co = getCo(coId); const e = getEmp(co, empId); const sh = getShift(co, shiftId);
  if (!e || !sh) return;
  e.shiftId = shiftId;
  e.wo = [...(sh.wo || [0])];
  addCoAudit(co, 'Shift Assigned', `${e.name} (${e.code}) -> ${sh.code}`);
  saveDB(); toast(`${e.name} assigned to ${sh.code}`, 'ok'); render();
}

function openBulkShiftModal(coId) {
  const co = getCo(coId); if (!co) return;
  if (!isSA() && !canPerm('manageShifts', co)) { toast('Only Admin, HR, GM, or permitted users can bulk assign shifts', 'err'); return; }
  const visIds = visibleEmpIds(co);
  const m = modal(`<div class="mhd"><h3>Bulk Assign Default Shift</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Target Department<select id="bs_d"><option value="ALL">All Departments in Scope</option>${co.depts.filter(d => !d.archived).map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label>
      <label class="lb">Shift Code<select id="bs_s">${co.shifts.filter(s => s.active !== false).map(s => `<option value="${s.id}">${esc(s.code)} — ${esc(s.name)} (${s.start}-${s.end})</option>`).join('')}</select></label>
    </div>
    <label class="perm-item mt12"><input type="checkbox" id="bs_wo" checked><span>Also update employees' weekly off days to match this shift</span></label>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="bs_ok">Assign Shift</button></div>`);
  m.querySelector('#bs_ok').onclick = () => {
    const deptId = m.querySelector('#bs_d').value;
    const shiftId = m.querySelector('#bs_s').value;
    const updWo = !!m.querySelector('#bs_wo').checked;
    const sh = getShift(co, shiftId);
    const targets = co.emps.filter(e => visIds.includes(e.id) && e.status !== 'Exited' && (deptId === 'ALL' || e.deptId === deptId));
    targets.forEach(e => { e.shiftId = shiftId; if (updWo) e.wo = [...(sh.wo || [0])]; });
    addCoAudit(co, 'Bulk Shift Assigned', `${sh.code} to ${targets.length} employees`);
    saveDB(); m.remove(); toast(`Assigned ${sh.code} to ${targets.length} employees`, 'ok'); render();
  };
}

function openDateRosterModal(coId, presetEmpId = null) {
  const co = getCo(coId); if (!co) return;
  if (!isSA() && !canPerm('manageShifts', co)) { toast('Only Admin, HR, GM, or permitted users can edit date rosters', 'err'); return; }
  const visIds = visibleEmpIds(co);
  const emps = co.emps.filter(e => visIds.includes(e.id) && e.status !== 'Exited');
  if (!emps.length) { toast('No active employees in scope', 'err'); return; }
  const m = modal(`<div class="mhd"><h3>Date-Range Shift Roster Override</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Employee<select id="dr_e">${emps.map(e => `<option value="${e.id}" ${e.id === presetEmpId ? 'selected' : ''}>${esc(e.name)} (${esc(e.code)})</option>`).join('')}</select></label>
      <label class="lb">Shift Code<select id="dr_s">${co.shifts.map(s => `<option value="${s.id}">${esc(s.code)} — ${esc(s.name)} (${s.start}-${s.end})</option>`).join('')}</select></label>
      <label class="lb">From Date<input id="dr_f" type="date" value="${todayLocal()}"></label>
      <label class="lb">To Date<input id="dr_t" type="date" value="${todayLocal()}"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="dr_ok">Save Override</button></div>`);
  m.querySelector('#dr_ok').onclick = () => {
    const eid = m.querySelector('#dr_e').value, sid = m.querySelector('#dr_s').value, f = m.querySelector('#dr_f').value, t = m.querySelector('#dr_t').value;
    if (!f || !t || t < f) { toast('Enter a valid date range', 'err'); return; }
    let cnt = 0;
    eachDate(f, t, iso => { co.roster[`${eid}|${iso}`] = sid; cnt++; });
    const e = getEmp(co, eid), sh = getShift(co, sid);
    addCoAudit(co, 'Shift Roster Override', `${e.name}: ${sh.code} (${f} to ${t})`);
    saveDB(); m.remove(); toast(`Updated ${cnt} roster day(s)`, 'ok'); render();
  };
}

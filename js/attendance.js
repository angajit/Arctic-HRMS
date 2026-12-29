/* ===== Arctic HRMS — Attendance, Shift-Aware Punch, Holidays & Regularization ===== */
'use strict';

let attEmpId = null, attMonth = monthLocal(), attSubTab = 'cal';

function isHoliday(co, iso) {
  return co.holidays.find(h => h.date === iso) || null;
}

function attStatusFor(co, empObj, iso) {
  if (!co || !empObj) return '';
  const rec = co.att[`${empObj.id}|${iso}`];
  if (rec?.s) return rec.s;
  if (empObj.doj && iso < empObj.doj) return '';
  if (empObj.exitDate && iso > empObj.exitDate) return '';
  const sh = empShiftForDate(co, empObj, iso);
  const woDays = (empObj.wo && empObj.wo.length ? empObj.wo : sh?.wo) || [0];
  const dow = parseLocalDate(iso).getDay();
  if (woDays.includes(dow)) return 'WO';
  if (isHoliday(co, iso)) return 'HOL';
  return iso >= todayLocal() ? '' : 'A';
}

function monthlyMuster(co, empId, ym) {
  const e = getEmp(co, empId);
  const res = { P: 0, A: 0, H: 0, L: 0, WFH: 0, OD: 0, WO: 0, HOL: 0, late: 0, totalPresent: 0, lopDays: 0 };
  if (!e) return res;
  const dim = daysIn(ym);
  for (let i = 1; i <= dim; i++) {
    const iso = `${ym}-${pad2(i)}`;
    const st = attStatusFor(co, e, iso);
    if (st && res[st] !== undefined) res[st]++;
    if (co.att[`${empId}|${iso}`]?.late) res.late++;
  }
  res.totalPresent = res.P + res.WFH + res.OD;
  res.lopDays = ym <= monthLocal() ? res.A + res.H * 0.5 : 0;
  return res;
}

function calcLateMinutes(sh, punchHM) {
  const startM = timeToMin(sh.start);
  const endM = timeToMin(sh.end);
  const pM = timeToMin(punchHM);
  const overnight = endM <= startM;
  // For night shifts, punches early morning (before end + 2h) belong to shift that started previous evening
  let delta = pM - startM;
  if (overnight && pM < endM + 120) delta = (pM + 1440) - startM;
  const grace = Number(sh.grace) || 0;
  return delta > grace ? delta : 0;
}

function calcWorkedMinutes(sh, inHM, outHM) {
  if (!inHM || !outHM) return 0;
  let s = timeToMin(inHM), e = timeToMin(outHM);
  if (e < s || (isOvernightShift(sh) && e < s + 60)) e += 1440;
  return Math.max(0, e - s);
}

function punchModal() {
  const co = curCo(), me = curEmp();
  if (!co || !me) { toast('Punch in/out is for employee accounts', 'err'); return; }
  const today = todayLocal();
  const key = `${me.id}|${today}`;
  const existing = co.att[key];
  const sh = empShiftForDate(co, me, today);

  if (existing && existing.out) {
    toast(`Already completed punch for today (${existing.in} → ${existing.out})`);
    return;
  }
  if (existing && existing.in && !existing.out) {
    const nowT = nowTimeHM();
    const workedMin = calcWorkedMinutes(sh, existing.in, nowT);
    const halfMin = (sh.halfDayHrs || 4) * 60;
    const fullMin = (sh.fullDayHrs || 8) * 60;
    const m = modal(`<div class="mhd"><h3>Punch Out — ${today}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
      <div class="callout info mb12">${ic('shift')}<div>Shift: <span class="code-tag">${esc(sh.code)}</span> ${esc(sh.name)} (${sh.start}–${sh.end})<br>Punched in at <b>${esc(existing.in)}</b> · Worked: <b>${minToHrsTxt(workedMin)}</b></div></div>
      <label class="lb">End-of-shift note (optional)<input id="po_note" placeholder="Completed tasks / early exit reason"></label>
      <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="po_ok">Confirm Punch Out (${nowT})</button></div>`);
    m.querySelector('#po_ok').onclick = () => {
      existing.out = nowT;
      existing.workedMin = workedMin;
      existing.earlyOut = workedMin < fullMin;
      if (workedMin < halfMin) existing.s = 'H';
      existing.note = [existing.note, m.querySelector('#po_note').value.trim()].filter(Boolean).join(' | ');
      existing.updatedAt = nowStamp();
      addCoAudit(co, 'Punch Out', `${me.name} at ${nowT} (${minToHrsTxt(workedMin)})`);
      saveDB(); m.remove(); toast(`Punched out at ${nowT} (${minToHrsTxt(workedMin)})`, 'ok'); render();
    };
    return;
  }

  const nowT = nowTimeHM();
  const lateMin = calcLateMinutes(sh, nowT);
  const m = modal(`<div class="mhd"><h3>Punch In — ${today}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="callout ${lateMin ? 'warn' : 'ok'} mb12">${ic('shift')}<div>Shift: <span class="code-tag">${esc(sh.code)}</span> ${esc(sh.name)} (${sh.start}–${sh.end}, ${sh.grace}m grace)<br>Current time: <b>${nowT}</b> ${lateMin ? `· <b style="color:var(--warn)">Late by ${lateMin}m</b>` : '· On time'}</div></div>
    <div class="fg full">
      <label class="lb">Work Mode<select id="pi_mode"><option value="P">Office / On-Site</option><option value="WFH">Work From Home (WFH)</option><option value="OD">On Duty / Field Visit</option></select></label>
      <label class="lb">Note (optional)<input id="pi_note" placeholder="Location or client visit note"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b ok" id="pi_ok">Confirm Punch In (${nowT})</button></div>`);
  m.querySelector('#pi_ok').onclick = () => {
    const mode = m.querySelector('#pi_mode').value;
    co.att[key] = {
      s: mode, in: nowT, out: '', shiftCode: sh.code,
      late: lateMin > 0, lateMin, workedMin: 0, earlyOut: false,
      note: m.querySelector('#pi_note').value.trim(), source: 'Punch', updatedBy: me.name, updatedAt: nowStamp()
    };
    addCoAudit(co, 'Punch In', `${me.name} (${mode}, ${sh.code}) at ${nowT}${lateMin ? ` [Late ${lateMin}m]` : ''}`);
    saveDB(); m.remove(); toast(`Punched in at ${nowT}${lateMin ? ` (Late ${lateMin}m)` : ''}`, lateMin ? '' : 'ok'); render();
  };
}

function attV() {
  const co = curCo();
  if (!co) return '';
  const ids = visibleEmpIds(co);
  const me = curEmp();
  const canEdit = canPerm('editAtt', co);
  const canHol = canPerm('manageHolidays', co);
  if (!attEmpId || !ids.includes(attEmpId)) attEmpId = (me && ids.includes(me.id)) ? me.id : (ids[0] || null);

  const tabs = [
    ['cal', 'Calendar & Muster', 'att'],
    ['reg', `Regularizations (${co.regularizations.filter(r => ids.includes(r.empId) && r.status === 'Pending').length})`, 'appr'],
    ['hol', `Holidays (${co.holidays.length})`, 'shift']
  ];

  const todayRec = me ? co.att[`${me.id}|${todayLocal()}`] : null;
  const punchBanner = me ? `<div class="card sec"><div class="row sp">
    <div class="row" style="gap:12px">
      <span class="av sq" style="background:var(--blue-soft);color:var(--blue)">${ic('shift')}</span>
      <div><b>Today · ${dateLabel(todayLocal())}</b><div class="mu sm-t">Shift: <span class="code-tag">${esc(empShiftForDate(co, me, todayLocal()).code)}</span> ${todayRec ? `In: <b>${esc(todayRec.in || '—')}</b>${todayRec.out ? ` · Out: <b>${esc(todayRec.out)}</b> (${minToHrsTxt(todayRec.workedMin)})` : ' · Currently clocked in'}${todayRec.late ? ` · <span style="color:var(--warn)">Late ${todayRec.lateMin}m</span>` : ''}` : 'Not punched in yet'}</div></div>
    </div>
    <button class="b ${todayRec && !todayRec.out ? 'warn' : 'ok'}" onclick="punchModal()" ${todayRec?.out ? 'disabled' : ''}>${todayRec?.out ? 'Shift Completed' : todayRec ? 'Punch Out' : 'Punch In'}</button>
  </div></div>` : '';

  let body = '';
  if (attSubTab === 'cal') {
    if (!ids.length || !attEmpId) {
      body = `<div class="card empty"><b>No employees in scope</b><p>Add employees first to track attendance.</p></div>`;
    } else {
      const e = getEmp(co, attEmpId);
      const sm = monthlyMuster(co, attEmpId, attMonth);
      const dim = daysIn(attMonth);
      const firstDow = parseLocalDate(`${attMonth}-01`).getDay();
      let cells = DAYS_SHORT.map(d => `<div class="ch">${d}</div>`).join('');
      for (let i = 0; i < firstDow; i++) cells += `<div class="cd empty-cell"></div>`;
      for (let day = 1; day <= dim; day++) {
        const iso = `${attMonth}-${pad2(day)}`;
        const st = attStatusFor(co, e, iso);
        const rec = co.att[`${attEmpId}|${iso}`];
        const info = ATT_MAP[st];
        const sh = empShiftForDate(co, e, iso);
        const hol = isHoliday(co, iso);
        const isToday = iso === todayLocal();
        cells += `<button class="cd" style="${info ? `border-left-color:${info.color};background:${info.color}14` : ''}${isToday ? ';outline:2px solid var(--blue);outline-offset:-1px' : ''}" onclick="attDayClick('${iso}')">
          <div class="dn"><span>${day}</span><span class="sc">${esc(sh.code)}</span></div>
          <div><b style="color:${info?.color || 'var(--mu)'}">${info ? info.code : '—'}</b> ${hol ? `<span class="xs-t">${esc(hol.name.slice(0, 10))}</span>` : ''}</div>
          ${rec?.in && rec.in !== '—' ? `<div class="xs-t mono">${esc(rec.in)}${rec.out ? '-' + esc(rec.out) : ''}</div>` : ''}
          ${rec?.late ? `<div class="xs-t" style="color:var(--warn);font-weight:700">Late ${rec.lateMin || ''}m</div>` : ''}
        </button>`;
      }
      body = `<div class="card sec">
        <div class="row sp mb12">
          <div class="row">
            ${ids.length > 1 ? `<select onchange="attEmpId=this.value;render()">${ids.map(i => { const x = getEmp(co, i); return `<option value="${i}" ${i === attEmpId ? 'selected' : ''}>${esc(x.name)} (${esc(x.code)})</option>`; }).join('')}</select>` : `<b>${esc(e.name)} (${esc(e.code)})</b>`}
            <button class="b g sm" onclick="attMonth=shiftM(attMonth,-1);render()">${ic('chevL')}</button>
            <input type="month" value="${attMonth}" onchange="attMonth=this.value||attMonth;render()">
            <button class="b g sm" onclick="attMonth=shiftM(attMonth,1);render()">${ic('chevR')}</button>
          </div>
          <div class="row">
            ${canEdit ? `<button class="b g sm" onclick="openManualAttModal()">Manual Entry</button><button class="b g sm" onclick="openBulkAttModal()">Bulk Mark</button>` : ''}
            <button class="b g sm" onclick="exportAttMusterCsv()">${ic('dl')} Muster CSV</button>
          </div>
        </div>
        <div class="row mb12">${ATT_STATUS.map(([k, l, c]) => `<span class="tag" style="background:${c}18;color:${c}"><b>${k}</b> ${l}</span>`).join('')}</div>
        <div class="tw"><div class="cal">${cells}</div></div>
        <div class="row mt12 sm-t" style="gap:16px">
          <span>Present/WFH/OD: <b style="color:var(--ok)">${sm.totalPresent}</b></span>
          <span>Half-day: <b style="color:var(--warn)">${sm.H}</b></span>
          <span>Leave: <b style="color:var(--blue)">${sm.L}</b></span>
          <span>Absent/LOP: <b style="color:var(--bad)">${sm.lopDays}</b></span>
          <span>Late marks: <b>${sm.late}</b></span>
          <span>WO/Hol: <b>${sm.WO + sm.HOL}</b></span>
        </div>
      </div>`;
    }
  } else if (attSubTab === 'reg') {
    const list = co.regularizations.filter(r => ids.includes(r.empId)).slice().reverse();
    body = `<div class="card flush">
      <div class="card-hd" style="padding:16px 18px 0"><h3>Attendance Regularization Requests</h3>${me ? `<button class="b pri sm" onclick="openRegModal()">${ic('plus')} New Correction Request</button>` : ''}</div>
      <div class="tw mt12"><table>
        <thead><tr><th>Employee</th><th>Date</th><th>Requested</th><th>In / Out</th><th>Reason</th><th>Status</th><th></th></tr></thead>
        <tbody>${list.map(r => {
          const e = getEmp(co, r.empId);
          return `<tr>
            <td><b>${esc(e?.name || '—')}</b><br><span class="mu xs-t">${esc(e?.code || '')}</span></td>
            <td>${dateLabel(r.date)}</td>
            <td><span class="pill ${r.reqStatus}">${esc(ATT_MAP[r.reqStatus]?.label || r.reqStatus)}</span></td>
            <td class="mono">${esc(r.reqIn || '—')} / ${esc(r.reqOut || '—')}</td>
            <td class="wrap">${esc(r.reason)}</td>
            <td><span class="pill ${r.status}">${esc(r.status)}</span></td>
            <td class="n"><button class="b g sm" onclick="openApprovalDetail('regularization','${r.id}')">Review</button></td>
          </tr>`;
        }).join('') || '<tr><td colspan="7" class="mu">No regularization requests.</td></tr>'}</tbody>
      </table></div>
    </div>`;
  } else if (attSubTab === 'hol') {
    body = holidaysHtml(co, canHol);
  }

  return `<div class="top">
    <div><h2>Attendance</h2><div class="sub">Shift-aware punches, monthly calendars, holiday sync & correction approvals</div></div>
    ${me ? `<button class="b g" onclick="openRegModal()">Request Regularization</button>` : ''}
  </div>
  ${punchBanner}
  <div class="subtabs">${tabs.map(([k, l, icon]) => `<button class="${attSubTab === k ? 'on' : ''}" onclick="attSubTab='${k}';render()">${ic(icon)} ${l}</button>`).join('')}</div>
  ${body}`;
}

function attDayClick(iso) {
  const co = curCo(), e = getEmp(co, attEmpId), me = curEmp();
  if (!e) return;
  const rec = co.att[`${e.id}|${iso}`] || {};
  const canEdit = canPerm('editAtt', co);
  if (canEdit) {
    const m = modal(`<div class="mhd"><h3>Edit Attendance — ${esc(e.name)} (${dateLabel(iso)})</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
      <div class="fg">
        <label class="lb">Status<select id="ae_s">${ATT_STATUS.map(([k, l]) => `<option value="${k}" ${(rec.s || attStatusFor(co, e, iso)) === k ? 'selected' : ''}>${k} — ${l}</option>`).join('')}</select></label>
        <label class="lb">Punch In<input id="ae_in" type="time" value="${esc(rec.in && rec.in !== '—' ? rec.in : '')}"></label>
        <label class="lb">Punch Out<input id="ae_out" type="time" value="${esc(rec.out || '')}"></label>
        <label class="lb">Remark<input id="ae_nt" value="${esc(rec.note || '')}"></label>
      </div>
      <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="ae_ok">Save Entry</button></div>`);
    m.querySelector('#ae_ok').onclick = () => {
      const sh = empShiftForDate(co, e, iso);
      const inT = m.querySelector('#ae_in').value || '—';
      const outT = m.querySelector('#ae_out').value || '';
      const lateMin = inT !== '—' ? calcLateMinutes(sh, inT) : 0;
      co.att[`${e.id}|${iso}`] = {
        s: m.querySelector('#ae_s').value, in: inT, out: outT, shiftCode: sh.code,
        late: lateMin > 0, lateMin, workedMin: inT !== '—' && outT ? calcWorkedMinutes(sh, inT, outT) : 0,
        note: m.querySelector('#ae_nt').value.trim(), source: 'Manual', updatedBy: currentActorName(), updatedAt: nowStamp()
      };
      addCoAudit(co, 'Attendance Edited', `${e.code} ${iso} -> ${m.querySelector('#ae_s').value}`);
      saveDB(); m.remove(); toast('Attendance updated', 'ok'); render();
    };
  } else if (me && me.id === e.id && iso <= todayLocal()) {
    openRegModal(iso);
  }
}

function openManualAttModal() {
  const co = curCo();
  const emps = co.emps.filter(e => visibleEmpIds(co).includes(e.id));
  if (!emps.length) return;
  const m = modal(`<div class="mhd"><h3>Manual Attendance Entry</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Employee<select id="ma_e">${emps.map(e => `<option value="${e.id}">${esc(e.name)} (${esc(e.code)})</option>`).join('')}</select></label>
      <label class="lb">Date<input id="ma_d" type="date" value="${todayLocal()}"></label>
      <label class="lb">Status<select id="ma_s">${ATT_STATUS.map(([k, l]) => `<option value="${k}">${k} — ${l}</option>`).join('')}</select></label>
      <label class="lb">Remark<input id="ma_n"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="ma_ok">Save</button></div>`);
  m.querySelector('#ma_ok').onclick = () => {
    const eid = m.querySelector('#ma_e').value, iso = m.querySelector('#ma_d').value, st = m.querySelector('#ma_s').value;
    const e = getEmp(co, eid), sh = empShiftForDate(co, e, iso);
    co.att[`${eid}|${iso}`] = { s: st, in: '—', out: '', shiftCode: sh.code, late: false, lateMin: 0, note: m.querySelector('#ma_n').value.trim(), source: 'Manual', updatedBy: currentActorName(), updatedAt: nowStamp() };
    addCoAudit(co, 'Manual Attendance', `${e.code} ${iso} -> ${st}`);
    saveDB(); m.remove(); toast('Saved', 'ok'); render();
  };
}

function openBulkAttModal() {
  const co = curCo();
  const m = modal(`<div class="mhd"><h3>Bulk Mark Attendance</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">From Date<input id="ba_f" type="date" value="${todayLocal()}"></label>
      <label class="lb">To Date<input id="ba_t" type="date" value="${todayLocal()}"></label>
      <label class="lb">Department<select id="ba_d"><option value="ALL">All Departments</option>${co.depts.filter(d => !d.archived).map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label>
      <label class="lb">Status<select id="ba_s">${ATT_STATUS.map(([k, l]) => `<option value="${k}">${k} — ${l}</option>`).join('')}</select></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="ba_ok">Mark Selected</button></div>`);
  m.querySelector('#ba_ok').onclick = () => {
    const f = m.querySelector('#ba_f').value, t = m.querySelector('#ba_t').value, did = m.querySelector('#ba_d').value, st = m.querySelector('#ba_s').value;
    if (!f || !t || t < f) { toast('Invalid date range', 'err'); return; }
    const ids = visibleEmpIds(co);
    const emps = co.emps.filter(e => ids.includes(e.id) && e.status !== 'Exited' && (did === 'ALL' || e.deptId === did));
    let cnt = 0;
    emps.forEach(e => eachDate(f, t, iso => {
      const sh = empShiftForDate(co, e, iso);
      co.att[`${e.id}|${iso}`] = { s: st, in: '—', out: '', shiftCode: sh.code, late: false, lateMin: 0, note: 'Bulk mark', source: 'Bulk', updatedBy: currentActorName(), updatedAt: nowStamp() };
      cnt++;
    }));
    addCoAudit(co, 'Bulk Attendance Marked', `${st} on ${cnt} cells (${f} to ${t})`);
    saveDB(); m.remove(); toast(`Updated ${cnt} attendance records`, 'ok'); render();
  };
}

function openRegModal(presetDate = todayLocal()) {
  const co = curCo(), me = curEmp();
  if (!me) return;
  const m = modal(`<div class="mhd"><h3>Request Attendance Regularization</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Date *<input id="rg_d" type="date" value="${esc(presetDate)}" max="${todayLocal()}"></label>
      <label class="lb">Correct Status *<select id="rg_s">${ATT_STATUS.slice(0, 5).map(([k, l]) => `<option value="${k}">${k} — ${l}</option>`).join('')}</select></label>
      <label class="lb">Actual In Time<input id="rg_in" type="time" value="09:30"></label>
      <label class="lb">Actual Out Time<input id="rg_out" type="time" value="18:30"></label>
      <label class="lb span2">Reason *<textarea id="rg_why" placeholder="e.g. Forgot to punch / biometric downtime / client visit"></textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="rg_rev">Review & Submit &rarr;</button></div>`);
  m.querySelector('#rg_rev').onclick = () => {
    const date = m.querySelector('#rg_d').value;
    const reqStatus = m.querySelector('#rg_s').value;
    const reqIn = m.querySelector('#rg_in').value;
    const reqOut = m.querySelector('#rg_out').value;
    const reason = m.querySelector('#rg_why').value.trim();
    if (!date || !reason) { toast('Date and reason are required', 'err'); return; }
    const chain = buildApprovalChain(co, me, 'regularization');
    reviewSubmitModal('Review Regularization Request', [
      ['Employee', `${esc(me.name)} (${esc(me.code)})`],
      ['Date', dateLabel(date)],
      ['Requested Status', `${reqStatus} — ${ATT_MAP[reqStatus]?.label}`],
      ['In / Out Time', `${reqIn || '—'} to ${reqOut || '—'}`],
      ['Reason', esc(reason)],
      ['Approval Chain', chain.map(s => esc(s.assigneeName)).join(' &rarr; ')]
    ], '', 'Submit Request', () => {
      const req = {
        id: uid('reg'), empId: me.id, date, reqStatus, reqIn, reqOut, reason,
        status: 'Pending', currentLevel: 0, chain,
        history: [{ at: nowStamp(), by: me.name, action: 'Submitted', note: reason }],
        createdAt: todayLocal()
      };
      co.regularizations.push(req);
      addCoAudit(co, 'Regularization Submitted', `${me.code} for ${date}`);
      saveDB(); m.remove(); toast('Regularization submitted for approval', 'ok'); render();
    });
  };
}

function holidaysHtml(co, canEdit) {
  const sorted = co.holidays.slice().sort((a, b) => a.date.localeCompare(b.date));
  return `<div class="card flush">
    <div class="card-hd" style="padding:16px 18px 0">
      <div><h3>Company Holiday Calendar (${sorted.length})</h3><div class="mu sm-t">Holidays automatically sync with Attendance calendars and Leave day counting.</div></div>
      ${canEdit ? `<button class="b pri sm" onclick="openHolidayModal('${co.id}')">${ic('plus')} Add Holiday</button>` : ''}
    </div>
    <div class="tw mt12"><table>
      <thead><tr><th>Date</th><th>Day</th><th>Holiday Name</th><th>Type</th><th></th></tr></thead>
      <tbody>${sorted.map(h => `<tr>
        <td class="mono">${esc(h.date)}</td>
        <td>${DAYS_FULL[parseLocalDate(h.date).getDay()]}</td>
        <td><b>${esc(h.name)}</b></td>
        <td><span class="tag">${esc(h.type || 'Public')}</span>${h.optional ? ' <span class="pill warn">Optional</span>' : ''}</td>
        <td class="n">${canEdit ? `<button class="b bad-g sm" onclick="deleteHoliday('${co.id}','${h.id}')">${ic('trash')}</button>` : ''}</td>
      </tr>`).join('') || '<tr><td colspan="5" class="mu">No holidays configured.</td></tr>'}</tbody>
    </table></div>
  </div>`;
}

function openHolidayModal(coId) {
  const co = getCo(coId); if (!co) return;
  const m = modal(`<div class="mhd"><h3>Add Holiday</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Date *<input id="hl_d" type="date" value="${todayLocal()}"></label>
      <label class="lb">Holiday Name *<input id="hl_n" placeholder="e.g. Diwali"></label>
      <label class="lb">Type<select id="hl_t"><option>National</option><option>Festival</option><option>Regional</option><option>Company</option></select></label>
      <label class="perm-item" style="align-self:end"><input type="checkbox" id="hl_op"><span>Optional / Restricted Holiday</span></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="hl_ok">Add Holiday</button></div>`);
  m.querySelector('#hl_ok').onclick = () => {
    const date = m.querySelector('#hl_d').value, name = m.querySelector('#hl_n').value.trim();
    if (!date || !name) { toast('Date and name required', 'err'); return; }
    co.holidays.push({ id: uid('hol'), date, name, type: m.querySelector('#hl_t').value, optional: !!m.querySelector('#hl_op').checked });
    addCoAudit(co, 'Holiday Added', `${name} (${date})`);
    saveDB(); m.remove(); toast('Holiday added', 'ok'); render();
  };
}

function deleteHoliday(coId, holId) {
  const co = getCo(coId); if (!co) return;
  co.holidays = co.holidays.filter(h => h.id !== holId);
  addCoAudit(co, 'Holiday Removed', holId);
  saveDB(); toast('Holiday removed', 'ok'); render();
}

function exportAttMusterCsv() {
  const co = curCo();
  const ids = visibleEmpIds(co);
  const rows = co.emps.filter(e => ids.includes(e.id)).map(e => {
    const sm = monthlyMuster(co, e.id, attMonth);
    return [e.code, e.name, empDeptName(co, e), sm.totalPresent, sm.H, sm.L, sm.A, sm.lopDays, sm.late, sm.WO, sm.HOL];
  });
  csvDownload(`${co.prefix}-attendance-${attMonth}.csv`, ['Code', 'Name', 'Department', 'Present/WFH/OD', 'HalfDay', 'Leave', 'Absent', 'LOP_Days', 'LateMarks', 'WeeklyOff', 'Holiday'], rows);
}

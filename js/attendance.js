/* ===== Arctic HRMS — Attendance, Shift-Aware Punch, Holidays & Regularization ===== */
'use strict';

let attEmpId = null, attMonth = monthLocal(), attSubTab = 'cal';
let attSelMode = false, attRangeFrom = null, attRangeTo = null;

function attClearRange() {
  attRangeFrom = null;
  attRangeTo = null;
  attSelMode = false;
  render();
}

function attToggleSelMode() {
  attSelMode = !attSelMode;
  if (!attSelMode) { attRangeFrom = null; attRangeTo = null; }
  render();
}

function attRangeBounds() {
  if (!attRangeFrom) return [null, null];
  const to = attRangeTo || attRangeFrom;
  return to < attRangeFrom ? [to, attRangeFrom] : [attRangeFrom, to];
}

function attCountDays(fromIso, toIso) {
  if (!fromIso || !toIso || toIso < fromIso) return 0;
  let c = 0;
  eachDate(fromIso, toIso, () => c++);
  return c;
}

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
    ['shreq', `Shift Changes (${(co.shiftRequests || []).filter(r => ids.includes(r.empId) && r.status === 'Pending').length})`, 'shift'],
    ['hol', `Holidays (${co.holidays.length})`, 'doc']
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
      const [rFrom, rTo] = attRangeBounds();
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
        const inRange = rFrom && rTo && iso >= rFrom && iso <= rTo;
        const rCls = inRange ? (iso === rFrom && iso === rTo ? ' sel-start sel-end' : iso === rFrom ? ' sel-start' : iso === rTo ? ' sel-end' : ' sel-mid') : '';
        cells += `<button class="cd${rCls}" style="${!inRange && info ? `border-left-color:${info.color};background:${info.color}14` : ''}${isToday && !inRange ? ';outline:2px solid var(--blue);outline-offset:-1px' : ''}" onclick="attDayClick('${iso}')">
          <div class="dn"><span>${day}</span><span class="sc">${esc(sh.code)}</span></div>
          <div><b style="color:${info?.color || 'var(--mu)'}">${info ? info.code : '—'}</b> ${hol ? `<span class="xs-t">${esc(hol.name.slice(0, 10))}</span>` : ''}</div>
          ${rec?.in && rec.in !== '—' ? `<div class="xs-t mono">${esc(rec.in)}${rec.out ? '-' + esc(rec.out) : ''}</div>` : ''}
          ${rec?.late ? `<div class="xs-t" style="color:var(--warn);font-weight:700">Late ${rec.lateMin || ''}m</div>` : ''}
        </button>`;
      }
      const rDays = rFrom && rTo ? attCountDays(rFrom, rTo) : 0;
      const rangeBar = attSelMode ? `<div class="cal-range-bar mb12">
        <div class="sm-t">
          ${!rFrom
            ? `<b>Range Select Mode:</b> Tap a <b>From</b> date, then a <b>To</b> date on the calendar.`
            : !attRangeTo
              ? `<b>From:</b> ${dateLabel(rFrom)} &middot; Tap an end date (or act on this single day below):`
              : `<b>Selected Range:</b> ${dateLabel(rFrom)} &rarr; ${dateLabel(rTo)} (<b>${rDays} ${rDays === 1 ? 'day' : 'days'}</b>)`}
        </div>
        <div class="row" style="gap:6px">
          ${rFrom ? `
            <button class="b pri sm" onclick="openBulkCalendarActionModal('leave','${rFrom}','${rTo}',['${e.id}'])">${ic('lv')} Apply Leave</button>
            <button class="b g sm" onclick="openBulkCalendarActionModal('shift','${rFrom}','${rTo}',['${e.id}'])">${ic('shift')} Shift Code</button>
            <button class="b g sm" onclick="openBulkCalendarActionModal('att','${rFrom}','${rTo}',['${e.id}'])">${ic('att')} Manual In/Out</button>
          ` : ''}
          <button class="b bad-g sm" onclick="attClearRange()">Exit Range</button>
        </div>
      </div>` : `<div class="cal-hint sm-t mu mb12">${ic('att')} Tap any calendar date to <b>Apply Leave</b>, assign a <b>Shift Code</b>, or add <b>Manual In/Out</b>. Use <b>Select Range</b> for From–To bulk actions.</div>`;

      body = `<div class="card sec">
        <div class="row sp mb12">
          <div class="row">
            ${ids.length > 1 ? `<select onchange="attEmpId=this.value;render()">${ids.map(i => { const x = getEmp(co, i); return `<option value="${i}" ${i === attEmpId ? 'selected' : ''}>${esc(x.name)} (${esc(x.code)})</option>`; }).join('')}</select>` : `<b>${esc(e.name)} (${esc(e.code)})</b>`}
            <button class="b g sm" onclick="attMonth=shiftM(attMonth,-1);render()">${ic('chevL')}</button>
            <input type="month" value="${attMonth}" onchange="attMonth=this.value||attMonth;render()">
            <button class="b g sm" onclick="attMonth=shiftM(attMonth,1);render()">${ic('chevR')}</button>
          </div>
          <div class="row">
            <button class="b ${attSelMode ? 'pri' : 'g'} sm" onclick="attToggleSelMode()">${ic('check')} ${attSelMode ? 'Selecting Range...' : 'Select Range'}</button>
            <button class="b pri sm" onclick="openBulkCalendarActionModal('leave','${todayLocal()}','${todayLocal()}',['${e.id}'])">${ic('plus')} Bulk From–To</button>
            ${canEdit ? `<button class="b g sm" onclick="openBulkAttModal()">Quick Mark</button>` : ''}
            <button class="b g sm" onclick="exportAttMusterCsv()">${ic('dl')} Muster CSV</button>
          </div>
        </div>
        ${rangeBar}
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
      <div class="card-hd" style="padding:16px 18px 0"><h3>Attendance &amp; Manual In/Out Requests</h3><button class="b pri sm" onclick="openBulkCalendarActionModal('att','${todayLocal()}','${todayLocal()}',['${attEmpId || me?.id || ''}'])">${ic('plus')} New In/Out Request</button></div>
      <div class="tw mt12"><table>
        <thead><tr><th>Employee</th><th>Period</th><th>Requested</th><th>In / Out</th><th>Reason</th><th>Status</th><th></th></tr></thead>
        <tbody>${list.map(r => {
          const e = getEmp(co, r.empId);
          const f = r.from || r.date, t = r.to || r.date;
          return `<tr>
            <td><b>${esc(e?.name || '—')}</b><br><span class="mu xs-t">${esc(e?.code || '')}</span></td>
            <td>${dateLabel(f)}${t !== f ? ` &rarr; ${dateLabel(t)} <span class="xs-t mu">(${r.days || ''}d)</span>` : ''}</td>
            <td><span class="pill ${r.reqStatus}">${esc(ATT_MAP[r.reqStatus]?.label || r.reqStatus)}</span></td>
            <td class="mono">${esc(r.reqIn || '—')} / ${esc(r.reqOut || '—')}</td>
            <td class="wrap">${esc(r.reason)}</td>
            <td><span class="pill ${r.status}">${esc(r.status)}</span></td>
            <td class="n"><button class="b g sm" onclick="openApprovalDetail('regularization','${r.id}')">Review</button></td>
          </tr>`;
        }).join('') || '<tr><td colspan="7" class="mu">No regularization or manual in/out requests.</td></tr>'}</tbody>
      </table></div>
    </div>`;
  } else if (attSubTab === 'shreq') {
    const list = (co.shiftRequests || []).filter(r => ids.includes(r.empId)).slice().reverse();
    body = `<div class="card flush">
      <div class="card-hd" style="padding:16px 18px 0"><h3>Shift Code Change Requests</h3><button class="b pri sm" onclick="openBulkCalendarActionModal('shift','${todayLocal()}','${todayLocal()}',['${attEmpId || me?.id || ''}'])">${ic('plus')} Request Shift Change</button></div>
      <div class="tw mt12"><table>
        <thead><tr><th>Employee</th><th>Shift Code</th><th>Period</th><th class="n">Days</th><th>Reason</th><th>Status</th><th></th></tr></thead>
        <tbody>${list.map(r => {
          const e = getEmp(co, r.empId);
          const sh = getShift(co, r.shiftId);
          return `<tr>
            <td><b>${esc(e?.name || '—')}</b><br><span class="mu xs-t">${esc(e?.code || '')}</span></td>
            <td><span class="code-tag" style="background:${sh?.color || '#2563EB'}18;color:${sh?.color || '#2563EB'}">${esc(sh?.code || r.shiftCode || '—')}</span> ${esc(sh?.name || '')}</td>
            <td>${dateLabel(r.from)}${r.to !== r.from ? ` &rarr; ${dateLabel(r.to)}` : ''}</td>
            <td class="n"><b>${r.days || 1}</b></td>
            <td class="wrap">${esc(r.reason || '—')}</td>
            <td><span class="pill ${r.status}">${esc(r.status)}</span></td>
            <td class="n"><button class="b g sm" onclick="openApprovalDetail('shiftChange','${r.id}')">Review</button></td>
          </tr>`;
        }).join('') || '<tr><td colspan="7" class="mu">No shift change requests yet.</td></tr>'}</tbody>
      </table></div>
    </div>`;
  } else if (attSubTab === 'hol') {
    body = holidaysHtml(co, canHol);
  }

  return `<div class="top">
    <div><h2>Attendance</h2><div class="sub">Shift-aware punches, clickable calendars, From–To bulk requests &amp; multi-level approvals</div></div>
    <button class="b g" onclick="openBulkCalendarActionModal('att','${todayLocal()}','${todayLocal()}',['${attEmpId || me?.id || ''}'])">Manual In/Out / Range</button>
  </div>
  ${punchBanner}
  <div class="subtabs">${tabs.map(([k, l, icon]) => `<button class="${attSubTab === k ? 'on' : ''}" onclick="attSubTab='${k}';render()">${ic(icon)} ${l}</button>`).join('')}</div>
  ${body}`;
}

function attDayClick(iso) {
  const co = curCo(), e = getEmp(co, attEmpId);
  if (!e) return;
  if (attSelMode) {
    if (!attRangeFrom || (attRangeFrom && attRangeTo)) {
      attRangeFrom = iso;
      attRangeTo = null;
    } else if (iso === attRangeFrom) {
      attRangeTo = iso;
    } else if (iso < attRangeFrom) {
      attRangeTo = attRangeFrom;
      attRangeFrom = iso;
    } else {
      attRangeTo = iso;
    }
    render();
    return;
  }
  openCalDayActionModal(iso);
}

function openCalDayActionModal(iso) {
  const co = curCo(), e = getEmp(co, attEmpId);
  if (!co || !e) return;
  const rec = co.att[`${e.id}|${iso}`] || {};
  const sh = empShiftForDate(co, e, iso);
  const st = attStatusFor(co, e, iso);
  const stInfo = ATT_MAP[st];
  const hol = isHoliday(co, iso);
  const m = modal(`<div class="mhd"><div><h3>${dateLabel(iso)} &middot; ${DAYS_FULL[parseLocalDate(iso).getDay()]}</h3><div class="mu sm-t">${esc(e.name)} (${esc(e.code)}) &middot; ${esc(empDeptName(co, e))}</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="callout info mb12">
      ${ic('att')}
      <div>
        Status: <b style="color:${stInfo?.color || 'inherit'}">${stInfo ? `${stInfo.code} — ${esc(stInfo.label)}` : 'Unmarked'}</b>
        &middot; Shift: <span class="code-tag" style="background:${sh.color}18;color:${sh.color}">${esc(sh.code)}</span> (${esc(sh.start)}–${esc(sh.end)})
        ${hol ? `<br>Holiday: <b>${esc(hol.name)}</b>` : ''}
        ${rec.in && rec.in !== '—' ? `<br>Punch: <span class="mono"><b>${esc(rec.in)}</b>${rec.out ? ' &rarr; <b>' + esc(rec.out) + '</b>' : ''}</span>${rec.workedMin ? ` (${minToHrsTxt(rec.workedMin)})` : ''}` : ''}
      </div>
    </div>
    <div class="cal-day-actions">
      <button type="button" class="cal-act-card" id="cd_lv">
        <span class="kic">${ic('lv')}</span>
        <div><b>Apply Leave</b><span>Submit single or From–To leave for approval</span></div>
      </button>
      <button type="button" class="cal-act-card" id="cd_sh">
        <span class="kic warn">${ic('shift')}</span>
        <div><b>Add / Change Shift Code</b><span>Assign or request a shift code override</span></div>
      </button>
      <button type="button" class="cal-act-card" id="cd_att">
        <span class="kic ok">${ic('att')}</span>
        <div><b>Manual In / Out &amp; Status</b><span>Mark attendance or submit punch correction</span></div>
      </button>
      <button type="button" class="cal-act-card" id="cd_rng">
        <span class="kic sa">${ic('check')}</span>
        <div><b>Start From–To Bulk Select</b><span>Select multiple dates directly on calendar</span></div>
      </button>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Close</button></div>`);
  m.querySelector('#cd_lv').onclick = () => { m.remove(); openBulkCalendarActionModal('leave', iso, iso, [e.id]); };
  m.querySelector('#cd_sh').onclick = () => { m.remove(); openBulkCalendarActionModal('shift', iso, iso, [e.id]); };
  m.querySelector('#cd_att').onclick = () => { m.remove(); openBulkCalendarActionModal('att', iso, iso, [e.id]); };
  m.querySelector('#cd_rng').onclick = () => {
    m.remove();
    attSelMode = true;
    attRangeFrom = iso;
    attRangeTo = null;
    render();
  };
}

function openBulkCalendarActionModal(presetAction = 'leave', presetFrom = todayLocal(), presetTo = presetFrom, presetEmpIds = []) {
  const co = curCo(), me = curEmp();
  if (!co) return;
  const visIds = visibleEmpIds(co);
  const empPool = co.emps.filter(e => visIds.includes(e.id) && e.status !== 'Exited');
  if (!empPool.length) { toast('No active employees available', 'err'); return; }
  const canMulti = empPool.length > 1 && (!me || isSA() || canPerm('editAtt', co) || canPerm('manageShifts', co) || canPerm('adjustLv', co) || canPerm('approveLv', co));
  const selectedSet = new Set(
    (presetEmpIds || []).filter(id => empPool.some(e => e.id === id))
  );
  if (!selectedSet.size) selectedSet.add((me && empPool.some(e => e.id === me.id)) ? me.id : empPool[0].id);

  let mode = ['leave', 'shift', 'att'].includes(presetAction) ? presetAction : 'leave';
  const activePols = co.leavePolicies.filter(p => p.active !== false);
  const activeShifts = co.shifts.filter(s => s.active !== false);
  const canDirectAtt = isSA() || canPerm('editAtt', co);
  const canDirectShift = isSA() || canPerm('manageShifts', co);
  const singleEmp = selectedSet.size === 1 ? getEmp(co, [...selectedSet][0]) : null;
  const singleRec = singleEmp && presetFrom === presetTo ? (co.att[`${singleEmp.id}|${presetFrom}`] || {}) : {};
  const initIn = singleRec.in && singleRec.in !== '—' ? singleRec.in : '09:30';
  const initOut = singleRec.out || '18:30';
  const initSt = singleRec.s || 'P';

  const m = modal(`<div class="mhd"><div><h3>Calendar Action &amp; From–To Bulk Request</h3><div class="mu sm-t">Apply Leave, assign Shift Code, or record Manual In/Out for single or multiple dates</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="cal-act-tabs mb12">
      <button type="button" class="${mode === 'leave' ? 'on' : ''}" data-act="leave">${ic('lv')} Apply Leave</button>
      <button type="button" class="${mode === 'shift' ? 'on' : ''}" data-act="shift">${ic('shift')} Shift Code</button>
      <button type="button" class="${mode === 'att' ? 'on' : ''}" data-act="att">${ic('att')} Manual In / Out</button>
    </div>
    <div class="fg">
      <label class="lb">From Date *<input id="bc_from" type="date" value="${esc(presetFrom)}"></label>
      <label class="lb">To Date *<input id="bc_to" type="date" value="${esc(presetTo >= presetFrom ? presetTo : presetFrom)}"></label>
    </div>
    <div class="row mt8 mb12" style="gap:10px">
      <label class="perm-item" style="padding:6px 10px"><input type="checkbox" id="bc_skipwo" checked><span>Skip Weekly Offs &amp; Holidays</span></label>
      <span id="bc_daycnt" class="tag"></span>
    </div>

    <div id="bc_pane_leave" style="display:${mode === 'leave' ? '' : 'none'}">
      <div class="fg">
        <label class="lb">Leave Type *<select id="bc_lv_type">${activePols.map(p => `<option value="${esc(p.code)}">${esc(p.code)} — ${esc(p.name)}${p.paid ? '' : ' (Unpaid)'}</option>`).join('')}</select></label>
        <label class="lb">Session<select id="bc_lv_sess"><option value="Full">Full Day(s)</option><option value="FirstHalf">First Half (0.5d)</option><option value="SecondHalf">Second Half (0.5d)</option></select></label>
      </div>
    </div>

    <div id="bc_pane_shift" style="display:${mode === 'shift' ? '' : 'none'}">
      <div class="fg full">
        <label class="lb">Shift Code *<select id="bc_sh_id">${activeShifts.map(s => `<option value="${s.id}">${esc(s.code)} — ${esc(s.name)} (${esc(s.start)}–${esc(s.end)})</option>`).join('')}</select></label>
      </div>
    </div>

    <div id="bc_pane_att" style="display:${mode === 'att' ? '' : 'none'}">
      <div class="fg">
        <label class="lb">Status *<select id="bc_att_s">${ATT_STATUS.slice(0, 6).map(([k, l]) => `<option value="${k}" ${initSt === k ? 'selected' : ''}>${k} — ${l}</option>`).join('')}</select></label>
        <label class="lb">In Time<input id="bc_att_in" type="time" value="${esc(initIn)}"></label>
        <label class="lb">Out Time<input id="bc_att_out" type="time" value="${esc(initOut)}"></label>
      </div>
    </div>

    <label class="lb mt12">Reason / Remark *<textarea id="bc_why" placeholder="Reason for leave, shift change, or manual in/out entry"></textarea></label>

    ${canMulti ? `<div class="mt12">
      <div class="row sp mb8">
        <b class="sm-t">Employees (<span id="bc_empcnt">${selectedSet.size}</span> selected)</b>
        <div class="row" style="gap:6px">
          <select id="bc_dept" style="height:30px;padding:2px 8px;font-size:12px"><option value="ALL">All Depts</option>${co.depts.filter(d => !d.archived).map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select>
          <button type="button" class="b g sm" id="bc_selall">Select All</button>
          <button type="button" class="b g sm" id="bc_selnone">Clear</button>
        </div>
      </div>
      <div class="emp-pick-list" id="bc_emplist">
        ${empPool.map(emp => `<label class="emp-pick-item" data-dept="${esc(emp.deptId || '')}"><input type="checkbox" class="bc_emp_cb" value="${emp.id}" ${selectedSet.has(emp.id) ? 'checked' : ''}><span><b>${esc(emp.name)}</b> <span class="mu xs-t">(${esc(emp.code)} &middot; ${esc(empDeptName(co, emp))})</span></span></label>`).join('')}
      </div>
    </div>` : `<input type="hidden" class="bc_emp_cb" value="${[...selectedSet][0]}">`}

    <div id="bc_summary" class="callout info mt12"></div>
    <div class="mft">
      <button type="button" class="b g" onclick="closeM()">Cancel</button>
      <button type="button" class="b ok" id="bc_direct" style="display:none">Apply Immediately</button>
      <button type="button" class="b pri" id="bc_submit">Review &amp; Submit for Approval &rarr;</button>
    </div>`, 'lg');

  const getPickedIds = () => {
    const cbs = [...m.querySelectorAll('.bc_emp_cb')];
    return cbs.filter(el => el.type === 'hidden' || el.checked).map(el => el.value);
  };

  const countValidDates = (emp, f, t, skipWo) => {
    if (!f || !t || t < f) return 0;
    let c = 0;
    eachDate(f, t, (iso, dow) => {
      if (skipWo) {
        const sh = empShiftForDate(co, emp, iso);
        const wo = (emp?.wo && emp.wo.length ? emp.wo : sh?.wo) || [0];
        if (wo.includes(dow) || isHoliday(co, iso)) return;
      }
      c++;
    });
    return c;
  };

  const syncUi = () => {
    m.querySelectorAll('.cal-act-tabs button').forEach(b => b.classList.toggle('on', b.dataset.act === mode));
    m.querySelector('#bc_pane_leave').style.display = mode === 'leave' ? '' : 'none';
    m.querySelector('#bc_pane_shift').style.display = mode === 'shift' ? '' : 'none';
    m.querySelector('#bc_pane_att').style.display = mode === 'att' ? '' : 'none';

    const directBtn = m.querySelector('#bc_direct');
    const allowDirect = (mode === 'shift' && canDirectShift) || (mode === 'att' && canDirectAtt);
    directBtn.style.display = allowDirect ? '' : 'none';
    directBtn.textContent = mode === 'shift' ? 'Assign Shift Now' : 'Save Attendance Now';

    const f = m.querySelector('#bc_from').value;
    const t = m.querySelector('#bc_to').value;
    const skipWo = !!m.querySelector('#bc_skipwo').checked;
    const picked = getPickedIds();
    const ec = m.querySelector('#bc_empcnt');
    if (ec) ec.textContent = String(picked.length);
    const totalCalDays = attCountDays(f, t);
    m.querySelector('#bc_daycnt').textContent = totalCalDays ? `${totalCalDays} calendar ${totalCalDays === 1 ? 'day' : 'days'}` : 'Invalid range';

    const sum = m.querySelector('#bc_summary');
    if (!f || !t || t < f) {
      sum.className = 'callout bad mt12';
      sum.innerHTML = `${ic('warn')}<div>Please choose a valid From–To date range (To date must be on or after From date).</div>`;
      return;
    }
    if (!picked.length) {
      sum.className = 'callout warn mt12';
      sum.innerHTML = `${ic('warn')}<div>Select at least one employee.</div>`;
      return;
    }
    const sampleEmp = getEmp(co, picked[0]);
    if (mode === 'leave') {
      const code = m.querySelector('#bc_lv_type').value;
      const sess = m.querySelector('#bc_lv_sess').value;
      const days = calcLeaveWorkingDays(co, sampleEmp, f, t, sess);
      if (picked.length === 1 && code !== 'LOP') {
        const b = getLeaveBalanceObj(co, sampleEmp.id, code);
        const ok = days > 0 && b.available >= days;
        sum.className = `callout ${ok ? 'ok' : 'bad'} mt12`;
        sum.innerHTML = `${ic(ok ? 'check' : 'warn')}<div><b>${esc(sampleEmp.name)}</b>: <b>${days}d</b> working days (excl. WO &amp; Hol) &middot; Available <b>${esc(code)}</b>: <b>${b.available}d</b>${!ok && days > 0 ? ' — <b>Insufficient balance!</b>' : ''} &middot; Routed to Approval Chain.</div>`;
      } else {
        sum.className = 'callout info mt12';
        sum.innerHTML = `${ic('lv')}<div>Will submit <b>${picked.length}</b> ${esc(code)} leave request(s) for <b>${dateLabel(f)}${t !== f ? ' → ' + dateLabel(t) : ''}</b>. Employees with insufficient balance or zero working days are skipped.</div>`;
      }
    } else if (mode === 'shift') {
      const sh = getShift(co, m.querySelector('#bc_sh_id').value);
      const days = countValidDates(sampleEmp, f, t, skipWo);
      sum.className = 'callout info mt12';
      sum.innerHTML = `${ic('shift')}<div>Shift <b>${esc(sh?.code || '')}</b> (${esc(sh?.start || '')}–${esc(sh?.end || '')}) for <b>${picked.length} employee(s)</b> &middot; <b>${days} day(s)</b>${skipWo ? ' (excl. WO &amp; Hol)' : ' (all days)'}. ${allowDirect ? 'Save now or submit for approval.' : 'Routes to Manager / GM / HR / Super Admin approval.'}</div>`;
    } else {
      const st = m.querySelector('#bc_att_s').value;
      const inT = m.querySelector('#bc_att_in').value || '—';
      const outT = m.querySelector('#bc_att_out').value || '';
      const days = countValidDates(sampleEmp, f, t, skipWo);
      sum.className = 'callout info mt12';
      sum.innerHTML = `${ic('att')}<div>Status <b>${st}</b> (${esc(inT)} / ${esc(outT || '—')}) for <b>${picked.length} employee(s)</b> &middot; <b>${days} day(s)</b>${skipWo ? ' (excl. WO &amp; Hol)' : ' (all days)'}. ${allowDirect ? 'Save now or submit for approval.' : 'Routes to Manager / GM / HR / Super Admin approval.'}</div>`;
    }
  };

  m.querySelectorAll('.cal-act-tabs button').forEach(btn => btn.addEventListener('click', () => { mode = btn.dataset.act; syncUi(); }));
  ['bc_from', 'bc_to', 'bc_skipwo', 'bc_lv_type', 'bc_lv_sess', 'bc_sh_id', 'bc_att_s', 'bc_att_in', 'bc_att_out'].forEach(id => {
    m.querySelector('#' + id)?.addEventListener('change', syncUi);
  });
  m.querySelectorAll('.bc_emp_cb').forEach(cb => cb.addEventListener('change', syncUi));
  m.querySelector('#bc_dept')?.addEventListener('change', ev => {
    const d = ev.target.value;
    m.querySelectorAll('.emp-pick-item').forEach(it => { it.style.display = (d === 'ALL' || it.dataset.dept === d) ? '' : 'none'; });
  });
  m.querySelector('#bc_selall')?.addEventListener('click', () => {
    m.querySelectorAll('.emp-pick-item').forEach(it => { if (it.style.display !== 'none') it.querySelector('.bc_emp_cb').checked = true; });
    syncUi();
  });
  m.querySelector('#bc_selnone')?.addEventListener('click', () => {
    m.querySelectorAll('.bc_emp_cb').forEach(cb => { cb.checked = false; });
    syncUi();
  });
  syncUi();

  const validateCommon = () => {
    const f = m.querySelector('#bc_from').value;
    const t = m.querySelector('#bc_to').value;
    const picked = getPickedIds();
    const reason = m.querySelector('#bc_why').value.trim();
    if (!f || !t || t < f) { toast('Invalid From–To date range', 'err'); return null; }
    if (!picked.length) { toast('Select at least one employee', 'err'); return null; }
    return { f, t, picked, reason, skipWo: !!m.querySelector('#bc_skipwo').checked };
  };

  // Direct save for authorized Admin / HR / GM / SA
  m.querySelector('#bc_direct').onclick = () => {
    const v = validateCommon(); if (!v) return;
    let totalCells = 0;
    if (mode === 'shift') {
      const sid = m.querySelector('#bc_sh_id').value;
      const sh = getShift(co, sid); if (!sh) return;
      v.picked.forEach(eid => {
        const emp = getEmp(co, eid); if (!emp) return;
        eachDate(v.f, v.t, (iso, dow) => {
          const curSh = empShiftForDate(co, emp, iso);
          const wo = (emp.wo && emp.wo.length ? emp.wo : curSh?.wo) || [0];
          if (v.skipWo && (wo.includes(dow) || isHoliday(co, iso))) return;
          const k = `${emp.id}|${iso}`;
          co.roster[k] = sid;
          if (co.att[k]) co.att[k].shiftCode = sh.code;
          totalCells++;
        });
      });
      addCoAudit(co, 'Bulk Shift Assigned', `${sh.code} on ${totalCells} day-slots (${v.f} to ${v.t})${v.reason ? ' — ' + v.reason : ''}`);
      toast(`Assigned shift ${sh.code} on ${totalCells} day(s)`, 'ok');
    } else if (mode === 'att') {
      const st = m.querySelector('#bc_att_s').value;
      const inT = m.querySelector('#bc_att_in').value || '—';
      const outT = m.querySelector('#bc_att_out').value || '';
      v.picked.forEach(eid => {
        const emp = getEmp(co, eid); if (!emp) return;
        eachDate(v.f, v.t, (iso, dow) => {
          const sh = empShiftForDate(co, emp, iso);
          const wo = (emp.wo && emp.wo.length ? emp.wo : sh?.wo) || [0];
          if (v.skipWo && (wo.includes(dow) || isHoliday(co, iso))) return;
          const lateMin = inT !== '—' ? calcLateMinutes(sh, inT) : 0;
          co.att[`${emp.id}|${iso}`] = {
            s: st, in: inT, out: outT, shiftCode: sh.code,
            late: lateMin > 0, lateMin, workedMin: inT !== '—' && outT ? calcWorkedMinutes(sh, inT, outT) : 0,
            note: v.reason || 'Manual bulk entry', source: 'Manual', updatedBy: currentActorName(), updatedAt: nowStamp()
          };
          totalCells++;
        });
      });
      addCoAudit(co, 'Manual Bulk Attendance', `${st} (${inT}/${outT || '—'}) on ${totalCells} day-slots (${v.f} to ${v.t})`);
      toast(`Saved ${totalCells} attendance record(s)`, 'ok');
    }
    attRangeFrom = null; attRangeTo = null; attSelMode = false;
    saveDB(); m.remove(); render();
  };

  // Review & Submit for Approval (everyone, all 3 action types!)
  m.querySelector('#bc_submit').onclick = () => {
    const v = validateCommon(); if (!v) return;
    if (!v.reason) { toast('Please provide a reason for approval review', 'err'); return; }
    const sampleEmp = getEmp(co, v.picked[0]);
    const chainPreview = buildApprovalChain(co, sampleEmp, mode === 'leave' ? 'leave' : mode === 'shift' ? 'shiftChange' : 'regularization');
    const summaryRows = [
      ['Action', mode === 'leave' ? 'Leave Application' : mode === 'shift' ? 'Shift Code Change' : 'Manual In/Out / Attendance'],
      ['Date Range', `${dateLabel(v.f)}${v.t !== v.f ? ' to ' + dateLabel(v.t) : ''}${v.skipWo ? ' (excl. WO & Hol)' : ''}`],
      ['Employees', `${v.picked.length} (${v.picked.slice(0, 3).map(id => esc(getEmp(co, id)?.name || '')).join(', ')}${v.picked.length > 3 ? ` +${v.picked.length - 3} more` : ''})`]
    ];
    if (mode === 'leave') {
      summaryRows.push(['Leave Type', `${esc(m.querySelector('#bc_lv_type').value)} (${esc(m.querySelector('#bc_lv_sess').value)})`]);
    } else if (mode === 'shift') {
      const sh = getShift(co, m.querySelector('#bc_sh_id').value);
      summaryRows.push(['Requested Shift', `${esc(sh?.code)} — ${esc(sh?.name)} (${esc(sh?.start)}–${esc(sh?.end)})`]);
    } else {
      summaryRows.push(['Status & Timing', `${m.querySelector('#bc_att_s').value} · ${m.querySelector('#bc_att_in').value || '—'} to ${m.querySelector('#bc_att_out').value || '—'}`]);
    }
    summaryRows.push(['Reason', esc(v.reason)]);
    summaryRows.push(['Approval Chain', chainPreview.map(s => esc(s.assigneeName)).join(' &rarr; ')]);

    reviewSubmitModal('Review & Submit Request', summaryRows, '', `Submit ${v.picked.length} Request(s)`, () => {
      let submitted = 0, skipped = 0;
      v.picked.forEach(eid => {
        const emp = getEmp(co, eid); if (!emp) return;
        const actor = currentActorName();
        if (mode === 'leave') {
          const code = m.querySelector('#bc_lv_type').value;
          const sess = m.querySelector('#bc_lv_sess').value;
          const days = calcLeaveWorkingDays(co, emp, v.f, v.t, sess);
          const pol = getLeavePolicy(co, code);
          if (days <= 0 || (pol?.maxConsec && days > pol.maxConsec)) { skipped++; return; }
          if (code !== 'LOP' && getLeaveBalanceObj(co, eid, code).available < days) { skipped++; return; }
          const chain = buildApprovalChain(co, emp, 'leave');
          co.leaves.push({
            id: uid('lv'), empId: eid, policyCode: code, from: v.f, to: v.t, session: sess, days, reason: v.reason,
            status: 'Pending', currentLevel: 0, chain,
            history: [{ at: nowStamp(), by: actor, action: 'Submitted', note: v.reason }],
            createdAt: todayLocal()
          });
          submitted++;
        } else if (mode === 'shift') {
          const sid = m.querySelector('#bc_sh_id').value;
          const sh = getShift(co, sid); if (!sh) { skipped++; return; }
          const days = countValidDates(emp, v.f, v.t, v.skipWo);
          if (days <= 0) { skipped++; return; }
          const chain = buildApprovalChain(co, emp, 'shiftChange');
          co.shiftRequests = co.shiftRequests || [];
          co.shiftRequests.push({
            id: uid('shr'), empId: eid, shiftId: sid, shiftCode: sh.code,
            from: v.f, to: v.t, days, skipWoHol: v.skipWo, reason: v.reason,
            status: 'Pending', currentLevel: 0, chain,
            history: [{ at: nowStamp(), by: actor, action: 'Submitted', note: v.reason }],
            createdAt: todayLocal()
          });
          submitted++;
        } else {
          const reqStatus = m.querySelector('#bc_att_s').value;
          const reqIn = m.querySelector('#bc_att_in').value;
          const reqOut = m.querySelector('#bc_att_out').value;
          const days = countValidDates(emp, v.f, v.t, v.skipWo);
          if (days <= 0) { skipped++; return; }
          const chain = buildApprovalChain(co, emp, 'regularization');
          co.regularizations.push({
            id: uid('reg'), empId: eid, date: v.f, from: v.f, to: v.t, days, skipWoHol: v.skipWo,
            reqStatus, reqIn, reqOut, reason: v.reason,
            status: 'Pending', currentLevel: 0, chain,
            history: [{ at: nowStamp(), by: actor, action: 'Submitted', note: v.reason }],
            createdAt: todayLocal()
          });
          submitted++;
        }
      });
      if (!submitted) { toast(`0 requests submitted (${skipped} skipped — check balance or working days)`, 'err'); return; }
      addCoAudit(co, `Bulk ${mode} Submitted`, `${submitted} request(s) for ${v.f} to ${v.t}${skipped ? ` (${skipped} skipped)` : ''}`);
      attRangeFrom = null; attRangeTo = null; attSelMode = false;
      saveDB(); m.remove();
      toast(`Submitted ${submitted} request(s) for approval${skipped ? ` (${skipped} skipped)` : ''}`, 'ok');
      render();
    });
  };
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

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

function canBulkManageAtt(co = curCo()) {
  if (!co) return false;
  if (isSA()) return true;
  const rk = currentRoleKey();
  if (['coAdmin', 'hr', 'gm', 'upper'].includes(rk)) return true;
  return !!(canPerm('editAtt', co) || canPerm('manageShifts', co));
}

function addMinToHM(hm, delta) {
  if (!hm || !/^\d{1,2}:\d{2}$/.test(hm)) return hm || '09:30';
  const total = (((timeToMin(hm) + Number(delta || 0)) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

function fmtSignedMin(m) {
  const n = Math.round(Number(m) || 0);
  if (n === 0) return '0m';
  const sign = n > 0 ? '+' : '-';
  const abs = Math.abs(n);
  if (abs < 60) return `${sign}${abs}m`;
  const h = Math.floor(abs / 60), rm = abs % 60;
  return rm ? `${sign}${h}h ${rm}m` : `${sign}${h}h`;
}

function calcShiftTimeVariance(sh, inHM, outHM) {
  const fallback = { inDiffMin: 0, lateMin: 0, withinGrace: false, outDiffMin: 0, earlyOutMin: 0, overtimeMin: 0, grossMin: 0, breakDedMin: 0, netMin: 0, dayCredit: '—' };
  if (!sh) return fallback;
  const startM = timeToMin(sh.start || '09:30');
  const rawEndM = timeToMin(sh.end || '18:30');
  const overnight = rawEndM <= startM;
  const endM = overnight ? rawEndM + 1440 : rawEndM;
  const grace = Number(sh.grace) || 0;
  const breakMin = Number(sh.breakMin) || 0;
  const fullMin = (Number(sh.fullDayHrs) || 8) * 60;
  const halfMin = (Number(sh.halfDayHrs) || 4) * 60;

  let inDiffMin = 0, lateMin = 0, withinGrace = false;
  let normIn = null;
  if (inHM && inHM !== '—' && /^\d{1,2}:\d{2}$/.test(inHM)) {
    let pIn = timeToMin(inHM);
    if (overnight && pIn < rawEndM + 120) pIn += 1440;
    normIn = pIn;
    inDiffMin = pIn - startM;
    if (inDiffMin > grace) lateMin = inDiffMin;
    else if (inDiffMin > 0) withinGrace = true;
  }

  let outDiffMin = 0, earlyOutMin = 0, overtimeMin = 0;
  let normOut = null;
  if (outHM && outHM !== '—' && /^\d{1,2}:\d{2}$/.test(outHM)) {
    let pOut = timeToMin(outHM);
    if (overnight) {
      if (pOut <= startM) pOut += 1440;
    } else if (normIn !== null && pOut < normIn) {
      pOut += 1440;
    }
    normOut = pOut;
    outDiffMin = pOut - endM;
    if (outDiffMin < 0) earlyOutMin = Math.abs(outDiffMin);
    if (outDiffMin > 0) overtimeMin = outDiffMin;
  }

  const grossMin = (normIn !== null && normOut !== null) ? Math.max(0, normOut - normIn) : 0;
  const breakDedMin = grossMin > halfMin ? Math.min(breakMin, Math.max(0, grossMin - 60)) : 0;
  const netMin = Math.max(0, grossMin - breakDedMin);
  const dayCredit = grossMin <= 0 ? '—' : netMin >= fullMin ? 'Full Day' : netMin >= halfMin ? 'Half Day' : 'Short Hrs';

  return { inDiffMin, lateMin, withinGrace, outDiffMin, earlyOutMin, overtimeMin, grossMin, breakDedMin, netMin, dayCredit };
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
  const res = { P: 0, A: 0, H: 0, L: 0, WFH: 0, OD: 0, WO: 0, HOL: 0, late: 0, lateMinTotal: 0, earlyOutCount: 0, overtimeMinTotal: 0, totalPresent: 0, lopDays: 0 };
  if (!e) return res;
  const dim = daysIn(ym);
  for (let i = 1; i <= dim; i++) {
    const iso = `${ym}-${pad2(i)}`;
    const st = attStatusFor(co, e, iso);
    if (st && res[st] !== undefined) res[st]++;
    const rec = co.att[`${empId}|${iso}`];
    if (rec?.late) { res.late++; res.lateMinTotal += Number(rec.lateMin) || 0; }
    if ((Number(rec?.earlyOutMin) || 0) > 0) res.earlyOutCount++;
    if ((Number(rec?.overtimeMin) || 0) > 0) res.overtimeMinTotal += Number(rec.overtimeMin) || 0;
  }
  res.totalPresent = res.P + res.WFH + res.OD;
  res.lopDays = ym <= monthLocal() ? res.A + res.H * 0.5 : 0;
  return res;
}

function calcLateMinutes(sh, punchHM) {
  return calcShiftTimeVariance(sh, punchHM, '').lateMin;
}

function calcWorkedMinutes(sh, inHM, outHM) {
  if (!inHM || !outHM) return 0;
  return calcShiftTimeVariance(sh, inHM, outHM).grossMin;
}

function getAttMode(co = curCo()) {
  const m = co?.settings?.attMode;
  if (m === 'biometric_temp_manual') return 'biometric_with_manual';
  return ['biometric_with_manual', 'biometric_only', 'manual_allowed'].includes(m) ? m : 'biometric_with_manual';
}

function punchModal() {
  const co = curCo(), me = curEmp();
  if (!co || !me) { toast('Manual punch in/out is for employee accounts', 'err'); return; }
  if (typeof checkRestriction === 'function' && checkRestriction(me, 'manualPunch', 'Manual punch')) return;
  const modeCfg = getAttMode(co);
  if (modeCfg === 'biometric_only') {
    toast('Attendance is recorded via office biometric device only. Use Request In/Out for missed punches.', 'warn');
    return;
  }
  const isBioFallback = modeCfg === 'biometric_with_manual';
  const today = todayLocal();
  const key = `${me.id}|${today}`;
  const existing = co.att[key];
  const sh = empShiftForDate(co, me, today);
  const srcLabel = isBioFallback ? 'Manual' : 'Punch';
  const bioNotice = isBioFallback
    ? `<div class="callout info mb12">${ic('info')}<div><b>Manual Punch:</b> ${esc(co.settings?.biometricDeviceNote || 'If attendance is not recorded on the office biometric device, record it manually here.')}</div></div>`
    : '';

  if (existing && existing.out) {
    toast(`Already completed punch for today (${existing.in} → ${existing.out})`);
    return;
  }
  if (existing && existing.in && !existing.out) {
    const nowT = nowTimeHM();
    const v = calcShiftTimeVariance(sh, existing.in, nowT);
    const halfMin = (sh.halfDayHrs || 4) * 60;
    const varTxt = v.earlyOutMin > 0
      ? `<span style="color:var(--warn)"><b>Early exit by ${v.earlyOutMin}m</b></span>`
      : v.overtimeMin > 0
        ? `<span style="color:var(--ok)"><b>Stayed late / OT ${fmtSignedMin(v.overtimeMin)}</b></span>`
        : '<span style="color:var(--ok)">On shift end</span>';
    const m = modal(`<div class="mhd"><h3>${isBioFallback ? 'Manual Punch Out' : 'Punch Out'} — ${today}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
      ${bioNotice}
      <div class="callout info mb12">${ic('shift')}<div>Shift: <span class="code-tag">${esc(sh.code)}</span> ${esc(sh.name)} (${sh.start}–${sh.end})<br>Punched in at <b>${esc(existing.in)}</b> · Net Worked: <b>${minToHrsTxt(v.netMin)}</b> (Gross ${minToHrsTxt(v.grossMin)}) · ${varTxt}</div></div>
      <label class="lb">End-of-shift note (optional)<input id="po_note" placeholder="Completed tasks / early exit reason"></label>
      <div class="mft"><button class="b g sm" style="margin-right:auto" onclick="closeM();openBulkCalendarActionModal('att','${today}','${today}',['${me.id}'])">From &rarr; To Bulk</button><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="po_ok">Confirm ${isBioFallback ? 'Manual Punch Out' : 'Punch Out'} (${nowT})</button></div>`);
    m.querySelector('#po_ok').onclick = () => {
      existing.out = nowT;
      existing.workedMin = v.grossMin;
      existing.netWorkedMin = v.netMin;
      existing.outDiffMin = v.outDiffMin;
      existing.earlyOut = v.earlyOutMin > 0;
      existing.earlyOutMin = v.earlyOutMin;
      existing.overtimeMin = v.overtimeMin;
      if (v.netMin < halfMin) existing.s = 'H';
      existing.note = [existing.note, m.querySelector('#po_note').value.trim()].filter(Boolean).join(' | ');
      existing.source = existing.source || srcLabel;
      existing.updatedAt = nowStamp();
      addCoAudit(co, isBioFallback ? 'Manual Punch Out' : 'Punch Out', `${me.name} at ${nowT} (Net ${minToHrsTxt(v.netMin)}${v.overtimeMin ? `, OT +${v.overtimeMin}m` : v.earlyOutMin ? `, Early -${v.earlyOutMin}m` : ''})`);
      saveDB(); m.remove(); toast(`${isBioFallback ? 'Manual punch out' : 'Punched out'} at ${nowT} (${minToHrsTxt(v.netMin)})`, 'ok'); render();
    };
    return;
  }

  const nowT = nowTimeHM();
  const lateMin = calcLateMinutes(sh, nowT);
  const m = modal(`<div class="mhd"><h3>${isBioFallback ? 'Manual Punch In' : 'Punch In'} — ${today}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    ${bioNotice}
    <div class="callout ${lateMin ? 'warn' : 'ok'} mb12">${ic('shift')}<div>Shift: <span class="code-tag">${esc(sh.code)}</span> ${esc(sh.name)} (${sh.start}–${sh.end}, ${sh.grace}m grace)<br>Current time: <b>${nowT}</b> ${lateMin ? `· <b style="color:var(--warn)">Late by ${lateMin}m</b>` : '· On time'}</div></div>
    <div class="fg full">
      <label class="lb">Work Mode<select id="pi_mode"><option value="P">Office / On-Site</option><option value="WFH">Work From Home (WFH)</option><option value="OD">On Duty / Field Visit</option></select></label>
      <label class="lb">Note (optional)<input id="pi_note" placeholder="Biometric not recorded / office floor / visit note"></label>
    </div>
    <div class="mft"><button class="b g sm" style="margin-right:auto" onclick="closeM();openBulkCalendarActionModal('att','${today}','${today}',['${me.id}'])">From &rarr; To Bulk</button><button class="b g" onclick="closeM()">Cancel</button><button class="b ok" id="pi_ok">Confirm ${isBioFallback ? 'Manual Punch In' : 'Punch In'} (${nowT})</button></div>`);
  m.querySelector('#pi_ok').onclick = () => {
    const mode = m.querySelector('#pi_mode').value;
    co.att[key] = {
      s: mode, in: nowT, out: '', shiftCode: sh.code,
      late: lateMin > 0, lateMin, workedMin: 0, earlyOut: false,
      note: m.querySelector('#pi_note').value.trim(), source: srcLabel, updatedBy: me.name, updatedAt: nowStamp()
    };
    addCoAudit(co, isBioFallback ? 'Manual Punch In' : 'Punch In', `${me.name} (${mode}, ${sh.code}) at ${nowT}${lateMin ? ` [Late ${lateMin}m]` : ''}`);
    saveDB(); m.remove(); toast(`${isBioFallback ? 'Manual punch in' : 'Punched in'} at ${nowT}${lateMin ? ` (Late ${lateMin}m)` : ''}`, lateMin ? '' : 'ok'); render();
  };
}

function attV() {
  const co = curCo();
  if (!co) return '';
  const ids = visibleEmpIds(co);
  const me = curEmp();
  const canBulk = canBulkManageAtt(co);
  const canHol = canPerm('manageHolidays', co);
  const modeCfg = getAttMode(co);
  const isBioFallback = modeCfg === 'biometric_with_manual';
  const isBioOnly = modeCfg === 'biometric_only';
  if (!attEmpId || !ids.includes(attEmpId)) attEmpId = (me && ids.includes(me.id)) ? me.id : (ids[0] || null);

  const tabs = [
    ['cal', 'Calendar & Muster', 'att'],
    ['reg', `In/Out & Fixes (${co.regularizations.filter(r => ids.includes(r.empId) && r.status === 'Pending').length})`, 'appr'],
    ['shreq', `Shift Changes (${(co.shiftRequests || []).filter(r => ids.includes(r.empId) && r.status === 'Pending').length})`, 'shift'],
    ['hol', `Holidays (${co.holidays.length})`, 'doc']
  ];

  const bioBanner = isBioFallback
    ? `<div class="callout info mb12">${ic('info')}<div><b>Office Biometric &amp; Manual Punch:</b> ${esc(co.settings?.biometricDeviceNote || 'If attendance is not recorded on the office biometric device, use Manual Punch or Bulk Manual Entry (From Date to To Date).')}</div></div>`
    : isBioOnly
      ? `<div class="callout info mb12">${ic('shield')}<div><b>Office Biometric Only:</b> Attendance is captured exclusively via the office biometric device. Mobile punch is disabled; use <b>In/Out &amp; Fixes</b> for missed-punch requests.</div></div>`
      : '';

  const todayRec = me ? co.att[`${me.id}|${todayLocal()}`] : null;
  const punchBtnLabel = todayRec?.out ? 'Shift Completed' : todayRec ? (isBioFallback ? 'Manual Punch Out' : 'Punch Out') : (isBioFallback ? 'Manual Punch In' : 'Punch In');
  const bulkBtnLabel = canBulk ? 'Bulk Manual (From → To)' : 'Request In/Out (From → To)';
  const punchBanner = me ? `<div class="card sec">
    ${bioBanner}
    <div class="row sp" style="gap:10px;flex-wrap:wrap">
      <div class="row" style="gap:12px">
        <span class="av sq" style="background:var(--blue-soft);color:var(--blue)">${ic('shift')}</span>
        <div><b>Today · ${dateLabel(todayLocal())}</b> ${todayRec?.source === 'Manual' ? '<span class="tag">Manual</span>' : ''}<div class="mu sm-t">Shift: <span class="code-tag">${esc(empShiftForDate(co, me, todayLocal()).code)}</span> ${todayRec ? `In: <b>${esc(todayRec.in || '—')}</b>${todayRec.out ? ` · Out: <b>${esc(todayRec.out)}</b> (${minToHrsTxt(todayRec.netWorkedMin || todayRec.workedMin)})` : ' · Currently clocked in'}${todayRec.late ? ` · <span style="color:var(--bad)">Late ${todayRec.lateMin}m</span>` : ''}${todayRec.earlyOutMin > 0 ? ` · <span style="color:var(--warn)">Early -${todayRec.earlyOutMin}m</span>` : ''}${todayRec.overtimeMin > 0 ? ` · <span style="color:var(--ok)">OT +${todayRec.overtimeMin}m</span>` : ''}` : 'Not punched in yet'}</div></div>
      </div>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        ${isBioOnly ? `<span class="pill info">${ic('shield', 'i sm')} Biometric Only</span>` : `<button class="b ${todayRec && !todayRec.out ? 'warn' : 'ok'}" onclick="punchModal()" ${todayRec?.out ? 'disabled' : ''}>${punchBtnLabel}</button>`}
        <button class="b g" onclick="openBulkCalendarActionModal('att','${todayLocal()}','${todayLocal()}',['${me.id}'])">${ic('plus')} ${bulkBtnLabel}</button>
      </div>
    </div>
  </div>` : (bioBanner ? `<div class="sec">${bioBanner}</div>` : '');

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
        const tags = [];
        if (rec?.late) tags.push(`<span style="color:var(--bad)">L+${rec.lateMin || ''}m</span>`);
        if ((Number(rec?.earlyOutMin) || 0) > 0) tags.push(`<span style="color:var(--warn)">E-${rec.earlyOutMin}m</span>`);
        if ((Number(rec?.overtimeMin) || 0) > 0) tags.push(`<span style="color:var(--ok)">OT+${rec.overtimeMin}m</span>`);
        cells += `<button class="cd${rCls}" style="${!inRange && info ? `border-left-color:${info.color};background:${info.color}14` : ''}${isToday && !inRange ? ';outline:2px solid var(--blue);outline-offset:-1px' : ''}" onclick="attDayClick('${iso}')">
          <div class="dn"><span>${day}</span><span class="sc">${esc(sh.code)}</span></div>
          <div><b style="color:${info?.color || 'var(--mu)'}">${info ? info.code : '—'}</b> ${hol ? `<span class="xs-t">${esc(hol.name.slice(0, 10))}</span>` : ''}</div>
          ${rec?.in && rec.in !== '—' ? `<div class="xs-t mono">${esc(rec.in)}${rec.out ? '-' + esc(rec.out) : ''}</div>` : ''}
          ${tags.length ? `<div class="xs-t" style="font-weight:700;display:flex;gap:4px;flex-wrap:wrap">${tags.join('')}</div>` : ''}
        </button>`;
      }
      const rDays = rFrom && rTo ? attCountDays(rFrom, rTo) : 0;
      const rangeBar = attSelMode ? `<div class="cal-range-bar mb12">
        <div class="sm-t">
          ${!rFrom
            ? `<b>Select Dates:</b> Tap a <b>From</b> date, then a <b>To</b> date on the calendar.`
            : !attRangeTo
              ? `<b>From:</b> ${dateLabel(rFrom)} &middot; Tap an end date (or choose an action below):`
              : `<b>Selected:</b> ${dateLabel(rFrom)} &rarr; ${dateLabel(rTo)} (<b>${rDays} ${rDays === 1 ? 'day' : 'days'}</b>)`}
        </div>
        <div class="row" style="gap:6px">
          ${rFrom ? `
            <button class="b pri sm" onclick="openBulkCalendarActionModal('att','${rFrom}','${rTo}',['${e.id}'])">${ic('att')} In/Out</button>
            <button class="b g sm" onclick="openBulkCalendarActionModal('shift','${rFrom}','${rTo}',['${e.id}'])">${ic('shift')} Shift Code</button>
            <button class="b g sm" onclick="openBulkCalendarActionModal('leave','${rFrom}','${rTo}',['${e.id}'])">${ic('lv')} Leave</button>
          ` : ''}
          <button class="b bad-g sm" onclick="attClearRange()">Cancel</button>
        </div>
      </div>` : `<div class="cal-hint sm-t mu mb12">${ic('att')} Tap any date to mark <b>In/Out</b>, change <b>Shift Code</b>, or apply <b>Leave</b>. ${canBulk ? 'Use <b>Select Dates</b> or <b>Bulk Entry</b> for date ranges and multiple staff.' : 'Use <b>Select Dates</b> for multi-day requests.'}</div>`;

      body = `<div class="card sec">
        <div class="row sp mb12">
          <div class="row">
            ${ids.length > 1 ? `<select onchange="attEmpId=this.value;render()">${ids.map(i => { const x = getEmp(co, i); return `<option value="${i}" ${i === attEmpId ? 'selected' : ''}>${esc(x.name)} (${esc(x.code)})</option>`; }).join('')}</select>` : `<b>${esc(e.name)} (${esc(e.code)})</b>`}
            <button class="b g sm" onclick="attMonth=shiftM(attMonth,-1);render()">${ic('chevL')}</button>
            <input type="month" value="${attMonth}" onchange="attMonth=this.value||attMonth;render()">
            <button class="b g sm" onclick="attMonth=shiftM(attMonth,1);render()">${ic('chevR')}</button>
          </div>
          <div class="row">
            <button class="b ${attSelMode ? 'pri' : 'g'} sm" onclick="attToggleSelMode()">${ic('check')} ${attSelMode ? 'Selecting...' : 'Select Dates'}</button>
            ${canBulk ? `<button class="b pri sm" onclick="openBulkCalendarActionModal('att','${todayLocal()}','${todayLocal()}',['${e.id}'])">${ic('plus')} Bulk Entry</button>` : ''}
            <button class="b g sm" onclick="exportAttMusterCsv()">${ic('dl')} Muster CSV</button>
          </div>
        </div>
        ${rangeBar}
        <div class="row mb12">${ATT_STATUS.map(([k, l, c]) => `<span class="tag" style="background:${c}18;color:${c}"><b>${k}</b> ${l}</span>`).join('')}</div>
        <div class="tw"><div class="cal">${cells}</div></div>
        <div class="row mt12 sm-t" style="gap:14px;flex-wrap:wrap">
          <span>Present/WFH/OD: <b style="color:var(--ok)">${sm.totalPresent}</b></span>
          <span>Half-day: <b style="color:var(--warn)">${sm.H}</b></span>
          <span>Leave: <b style="color:var(--blue)">${sm.L}</b></span>
          <span>Absent/LOP: <b style="color:var(--bad)">${sm.lopDays}</b></span>
          <span>Late: <b style="color:var(--bad)">${sm.late}</b>${sm.lateMinTotal ? ` (${minToHrsTxt(sm.lateMinTotal)})` : ''}</span>
          <span>Early Exit: <b style="color:var(--warn)">${sm.earlyOutCount}</b></span>
          <span>Extra / OT: <b style="color:var(--ok)">${sm.overtimeMinTotal ? minToHrsTxt(sm.overtimeMinTotal) : '0m'}</b></span>
          <span>WO/Hol: <b>${sm.WO + sm.HOL}</b></span>
        </div>
      </div>`;
    }
  } else if (attSubTab === 'reg') {
    const list = co.regularizations.filter(r => ids.includes(r.empId)).slice().reverse();
    body = `<div class="card flush">
      <div class="card-hd" style="padding:16px 18px 0"><h3>Attendance &amp; Manual In/Out Requests</h3><button class="b pri sm" onclick="openBulkCalendarActionModal('att','${todayLocal()}','${todayLocal()}',['${attEmpId || me?.id || ''}'])">${ic('plus')} ${canBulk ? 'New / Bulk In/Out' : 'Request In/Out'}</button></div>
      <div class="tw mt12"><table>
        <thead><tr><th>Employee</th><th>Period</th><th>Shift &amp; Status</th><th>In / Out</th><th>Variance</th><th>Status</th><th></th></tr></thead>
        <tbody>${list.map(r => {
          const e = getEmp(co, r.empId);
          const f = r.from || r.date, t = r.to || r.date;
          const sh = (r.shiftId ? getShift(co, r.shiftId) : null) || (e ? empShiftForDate(co, e, f) : null);
          const v = (sh && r.reqIn && r.reqOut) ? calcShiftTimeVariance(sh, r.reqIn, r.reqOut) : null;
          const varParts = [];
          if (v?.lateMin) varParts.push(`<span style="color:var(--bad)">Late +${v.lateMin}m</span>`);
          if (v?.earlyOutMin) varParts.push(`<span style="color:var(--warn)">Early -${v.earlyOutMin}m</span>`);
          if (v?.overtimeMin) varParts.push(`<span style="color:var(--ok)">OT +${v.overtimeMin}m</span>`);
          return `<tr>
            <td><b>${esc(e?.name || '—')}</b><br><span class="mu xs-t">${esc(e?.code || '')}</span></td>
            <td>${dateLabel(f)}${t !== f ? ` &rarr; ${dateLabel(t)} <span class="xs-t mu">(${r.days || ''}d)</span>` : ''}</td>
            <td>${sh ? `<span class="code-tag">${esc(sh.code)}</span> ` : ''}<span class="pill ${r.reqStatus}">${esc(ATT_MAP[r.reqStatus]?.code || r.reqStatus)}</span></td>
            <td class="mono">${esc(r.reqIn || '—')} / ${esc(r.reqOut || '—')}</td>
            <td class="xs-t">${varParts.length ? varParts.join(' · ') : '<span class="mu">On shift</span>'}</td>
            <td><span class="pill ${r.status}">${esc(r.status)}</span></td>
            <td class="n"><button class="b g sm" onclick="openApprovalDetail('regularization','${r.id}')">Review</button></td>
          </tr>`;
        }).join('') || '<tr><td colspan="7" class="mu">No regularization or manual in/out requests.</td></tr>'}</tbody>
      </table></div>
    </div>`;
  } else if (attSubTab === 'shreq') {
    const list = (co.shiftRequests || []).filter(r => ids.includes(r.empId)).slice().reverse();
    body = `<div class="card flush">
      <div class="card-hd" style="padding:16px 18px 0"><h3>Shift Code Change Requests</h3><button class="b pri sm" onclick="openBulkCalendarActionModal('shift','${todayLocal()}','${todayLocal()}',['${attEmpId || me?.id || ''}'])">${ic('plus')} ${canBulk ? 'Assign / Request Shift' : 'Request Shift Change'}</button></div>
      <div class="tw mt12"><table>
        <thead><tr><th>Employee</th><th>Shift Code</th><th>Period</th><th class="n">Days</th><th>Reason</th><th>Status</th><th></th></tr></thead>
        <tbody>${list.map(r => {
          const e = getEmp(co, r.empId);
          const sh = getShift(co, r.shiftId);
          return `<tr>
            <td><b>${esc(e?.name || '—')}</b><br><span class="mu xs-t">${esc(e?.code || '')}</span></td>
            <td><span class="code-tag" style="background:${sh?.color || '#2563EB'}18;color:${sh?.color || '#2563EB'}">${esc(sh?.code || r.shiftCode || '—')}</span> ${esc(sh?.name || '')}${r.reqIn ? `<br><span class="mono xs-t mu">${esc(r.reqIn)}–${esc(r.reqOut || '')}</span>` : ''}</td>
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
    <div><h2>Attendance</h2><div class="sub">${canBulk ? 'Manage biometric/manual attendance, shift codes, entry/exit times &amp; bulk From → To entries' : 'View your calendar, mark manual punch if missed on biometric, or submit From → To requests'}</div></div>
    <button class="b pri" onclick="openBulkCalendarActionModal('att','${todayLocal()}','${todayLocal()}',['${attEmpId || me?.id || ''}'])">${ic('plus')} ${canBulk ? 'Bulk Manual Entry' : 'Manual In/Out Request'}</button>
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
  const v = (rec.in && rec.in !== '—' && rec.out) ? calcShiftTimeVariance(sh, rec.in, rec.out) : null;
  const m = modal(`<div class="mhd"><div><h3>${dateLabel(iso)} &middot; ${DAYS_FULL[parseLocalDate(iso).getDay()]}</h3><div class="mu sm-t">${esc(e.name)} (${esc(e.code)}) &middot; ${esc(empDeptName(co, e))}</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="callout info mb12">
      ${ic('att')}
      <div>
        Status: <b style="color:${stInfo?.color || 'inherit'}">${stInfo ? `${stInfo.code} — ${esc(stInfo.label)}` : 'Unmarked'}</b>
        &middot; Shift: <span class="code-tag" style="background:${sh.color}18;color:${sh.color}">${esc(sh.code)}</span> (${esc(sh.start)}–${esc(sh.end)}, ${sh.grace}m grace)
        ${rec.source ? `<br>Source: <b>${esc(rec.source)}</b>${rec.updatedBy ? ` &middot; by ${esc(rec.updatedBy)}` : ''}` : ''}
        ${hol ? `<br>Holiday: <b>${esc(hol.name)}</b>` : ''}
        ${rec.in && rec.in !== '—' ? `<br>Timing: <span class="mono"><b>${esc(rec.in)}</b>${rec.out ? ' &rarr; <b>' + esc(rec.out) + '</b>' : ''}</span>${v ? ` &middot; Net <b>${minToHrsTxt(v.netMin)}</b>${v.lateMin ? ` · <b style="color:var(--bad)">Late +${v.lateMin}m</b>` : ''}${v.earlyOutMin ? ` · <b style="color:var(--warn)">Early -${v.earlyOutMin}m</b>` : ''}${v.overtimeMin ? ` · <b style="color:var(--ok)">OT +${v.overtimeMin}m</b>` : ''}` : ''}` : ''}
      </div>
    </div>
    <div class="cal-day-actions">
      <button type="button" class="cal-act-card" id="cd_att">
        <span class="kic ok">${ic('att')}</span>
        <div><b>Manual Punch / In &amp; Out</b><span>Mark entry/exit time (if not done in biometric)</span></div>
      </button>
      <button type="button" class="cal-act-card" id="cd_sh">
        <span class="kic warn">${ic('shift')}</span>
        <div><b>Shift Code Override</b><span>Switch shift code (+ optional In/Out times)</span></div>
      </button>
      <button type="button" class="cal-act-card" id="cd_lv">
        <span class="kic">${ic('lv')}</span>
        <div><b>Apply Leave</b><span>Submit single or multi-day leave request</span></div>
      </button>
      <button type="button" class="cal-act-card" id="cd_rng">
        <span class="kic sa">${ic('check')}</span>
        <div><b>Select Date Range</b><span>Tap From &rarr; To dates on the calendar</span></div>
      </button>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Close</button></div>`);
  m.querySelector('#cd_att').onclick = () => { m.remove(); openBulkCalendarActionModal('att', iso, iso, [e.id]); };
  m.querySelector('#cd_sh').onclick = () => { m.remove(); openBulkCalendarActionModal('shift', iso, iso, [e.id]); };
  m.querySelector('#cd_lv').onclick = () => { m.remove(); openBulkCalendarActionModal('leave', iso, iso, [e.id]); };
  m.querySelector('#cd_rng').onclick = () => {
    m.remove();
    attSelMode = true;
    attRangeFrom = iso;
    attRangeTo = null;
    render();
  };
}

function openBulkCalendarActionModal(presetAction = 'att', presetFrom = todayLocal(), presetTo = presetFrom, presetEmpIds = []) {
  const co = curCo(), me = curEmp();
  if (!co) return;
  const canBulk = canBulkManageAtt(co);
  const visIds = visibleEmpIds(co);
  // Strict scoping: ordinary employees can ONLY act for themselves.
  const empPool = canBulk
    ? co.emps.filter(e => visIds.includes(e.id) && e.status !== 'Exited')
    : (me ? [me] : []);
  if (!empPool.length) { toast('No active employees available', 'err'); return; }

  const selectedSet = new Set();
  if (canBulk) {
    (presetEmpIds || []).filter(id => empPool.some(e => e.id === id)).forEach(id => selectedSet.add(id));
  }
  if (!selectedSet.size) selectedSet.add((me && empPool.some(e => e.id === me.id)) ? me.id : empPool[0].id);

  let mode = ['att', 'shift', 'leave'].includes(presetAction) ? presetAction : 'att';
  const activePols = co.leavePolicies.filter(p => p.active !== false);
  const activeShifts = co.shifts.filter(s => s.active !== false);
  const canDirectAtt = isSA() || canPerm('editAtt', co);
  const canDirectShift = isSA() || canPerm('manageShifts', co);
  const singleEmp = selectedSet.size === 1 ? getEmp(co, [...selectedSet][0]) : empPool[0];
  const baseShift = singleEmp ? empShiftForDate(co, singleEmp, presetFrom) : (activeShifts[0] || co.shifts[0]);
  const singleRec = (singleEmp && presetFrom === presetTo) ? (co.att[`${singleEmp.id}|${presetFrom}`] || {}) : {};
  const initIn = (singleRec.in && singleRec.in !== '—') ? singleRec.in : (baseShift?.start || '09:30');
  const initOut = singleRec.out || (baseShift?.end || '18:30');
  const initSt = singleRec.s || 'P';

  const titleTxt = canBulk ? 'Manual Punch &amp; Bulk Attendance (From &rarr; To)' : 'Manual Punch, Shift or Leave Request (From &rarr; To)';
  const subTxt = canBulk
    ? 'Mark manual entry/exit (when not punched in biometric), shift codes, or leave across a date range.'
    : `Submitting for ${esc(me?.name || '')} (${esc(me?.code || '')}) · Use From &rarr; To dates for multi-day entries.`;

  const timeAdjustHtml = `
    <div class="time-adj-grid mt12">
      <div class="time-adj-box">
        <div class="row sp">
          <b class="sm-t">Entry (In Time)</b>
          <span id="bc_in_var" class="var-chip ok">On time</span>
        </div>
        <input id="bc_in" type="time" value="${esc(initIn)}">
        <div class="tstep-row">
          <button type="button" class="tstep" data-t="in" data-d="-30">-30m</button>
          <button type="button" class="tstep" data-t="in" data-d="-15">-15m</button>
          <button type="button" class="tstep" data-t="in" data-d="15">+15m</button>
          <button type="button" class="tstep" data-t="in" data-d="30">+30m</button>
          <button type="button" class="tstep rst" data-t="in" data-d="0">Shift</button>
        </div>
      </div>
      <div class="time-adj-box">
        <div class="row sp">
          <b class="sm-t">Exit (Out Time)</b>
          <span id="bc_out_var" class="var-chip ok">Exact end</span>
        </div>
        <input id="bc_out" type="time" value="${esc(initOut)}">
        <div class="tstep-row">
          <button type="button" class="tstep" data-t="out" data-d="-30">-30m</button>
          <button type="button" class="tstep" data-t="out" data-d="-15">-15m</button>
          <button type="button" class="tstep" data-t="out" data-d="15">+15m</button>
          <button type="button" class="tstep" data-t="out" data-d="30">+30m</button>
          <button type="button" class="tstep rst" data-t="out" data-d="0">Shift</button>
        </div>
      </div>
    </div>
    <div id="bc_var_strip" class="var-strip mt8"></div>`;

  const m = modal(`<div class="mhd"><div><h3>${titleTxt}</h3><div class="mu sm-t">${subTxt}</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>

    <div class="step-sec">
      <div class="step-hd"><span class="step-num">1</span><b>Choose Action</b></div>
      <div class="cal-act-tabs">
        <button type="button" class="${mode === 'att' ? 'on' : ''}" data-act="att">${ic('att')} In/Out &amp; Status</button>
        <button type="button" class="${mode === 'shift' ? 'on' : ''}" data-act="shift">${ic('shift')} Shift Code</button>
        <button type="button" class="${mode === 'leave' ? 'on' : ''}" data-act="leave">${ic('lv')} Leave</button>
      </div>
    </div>

    <div class="step-sec">
      <div class="step-hd"><span class="step-num">2</span><b>Dates &amp; Details</b><span id="bc_daycnt" class="tag" style="margin-left:auto"></span></div>
      <div class="fg">
        <label class="lb">From Date *<input id="bc_from" type="date" value="${esc(presetFrom)}"></label>
        <label class="lb">To Date *<input id="bc_to" type="date" value="${esc(presetTo >= presetFrom ? presetTo : presetFrom)}"></label>
      </div>
      <div class="date-preset-row mt8">
        <span class="xs-t mu">Quick Range:</span>
        <button type="button" class="dp-btn" data-dp="today">Today</button>
        <button type="button" class="dp-btn" data-dp="yesterday">Yesterday</button>
        <button type="button" class="dp-btn" data-dp="week">This Week</button>
        <button type="button" class="dp-btn" data-dp="month">This Month</button>
      </div>
      <label class="perm-item mt8" style="padding:6px 10px"><input type="checkbox" id="bc_skipwo" checked><span>Skip Weekly Offs &amp; Holidays automatically</span></label>

      <div id="bc_pane_att" class="mt12" style="display:${mode === 'att' ? '' : 'none'}">
        <div class="fg">
          <label class="lb">Status *<select id="bc_att_s">${ATT_STATUS.slice(0, 6).map(([k, l]) => `<option value="${k}" ${initSt === k ? 'selected' : ''}>${k} — ${l}</option>`).join('')}</select></label>
          <label class="lb">Reference Shift Code<select id="bc_att_sh"><option value="">Use Employee's Assigned Shift</option>${activeShifts.map(s => `<option value="${s.id}">${esc(s.code)} — ${esc(s.name)} (${esc(s.start)}–${esc(s.end)}, ${s.grace}m grace)</option>`).join('')}</select></label>
        </div>
      </div>

      <div id="bc_pane_shift" class="mt12" style="display:${mode === 'shift' ? '' : 'none'}">
        <div class="fg full">
          <label class="lb">Assign Shift Code *<select id="bc_sh_id">${activeShifts.map(s => `<option value="${s.id}" ${s.id === baseShift?.id ? 'selected' : ''}>${esc(s.code)} — ${esc(s.name)} (${esc(s.start)}–${esc(s.end)} · ${s.breakMin || 0}m break · ${s.grace}m grace)</option>`).join('')}</select></label>
        </div>
        <label class="perm-item mt8" style="padding:6px 10px"><input type="checkbox" id="bc_sh_logtime"><span>Also adjust / log Entry &amp; Exit times (late arrival / early exit / OT)</span></label>
      </div>

      <div id="bc_pane_leave" class="mt12" style="display:${mode === 'leave' ? '' : 'none'}">
        <div class="fg">
          <label class="lb">Leave Type *<select id="bc_lv_type">${activePols.map(p => `<option value="${esc(p.code)}">${esc(p.code)} — ${esc(p.name)}${p.paid ? '' : ' (Unpaid)'}</option>`).join('')}</select></label>
          <label class="lb">Session<select id="bc_lv_sess"><option value="Full">Full Day(s)</option><option value="FirstHalf">First Half (0.5d)</option><option value="SecondHalf">Second Half (0.5d)</option></select></label>
        </div>
      </div>

      <div id="bc_time_wrap">${timeAdjustHtml}</div>

      <label class="lb mt12">Reason / Remark <span id="bc_why_req" class="mu xs-t"></span><textarea id="bc_why" rows="2" placeholder="e.g. Late arrival due to transit / night shift cover / medical leave"></textarea></label>
    </div>

    ${canBulk ? `<div class="step-sec">
      <div class="step-hd"><span class="step-num">3</span><b>Select Employees</b><span class="tag" style="margin-left:auto"><span id="bc_empcnt">${selectedSet.size}</span> selected</span></div>
      <div class="emp-pick-tools mb8">
        <input id="bc_emp_q" placeholder="Filter by name or code...">
        <select id="bc_dept"><option value="ALL">All Departments</option>${co.depts.filter(d => !d.archived).map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select>
        <button type="button" class="b g sm" id="bc_selall">All</button>
        <button type="button" class="b g sm" id="bc_selnone">Clear</button>
      </div>
      <div class="emp-pick-list" id="bc_emplist">
        ${empPool.map(emp => `<label class="emp-pick-item" data-dept="${esc(emp.deptId || '')}" data-txt="${esc((emp.name + ' ' + emp.code).toLowerCase())}"><input type="checkbox" class="bc_emp_cb" value="${emp.id}" ${selectedSet.has(emp.id) ? 'checked' : ''}><span><b>${esc(emp.name)}</b> <span class="mu xs-t">(${esc(emp.code)} &middot; ${esc(empDeptName(co, emp))})</span></span></label>`).join('')}
      </div>
    </div>` : `<input type="hidden" class="bc_emp_cb" value="${[...selectedSet][0]}">`}

    <div id="bc_summary" class="callout info mt12"></div>
    <div class="mft">
      <button type="button" class="b g" onclick="closeM()">Cancel</button>
      ${canBulk ? `<button type="button" class="b g" id="bc_submit">Send for Approval</button><button type="button" class="b pri" id="bc_direct">Save Directly</button>` : `<button type="button" class="b pri" id="bc_submit">Review &amp; Submit Request &rarr;</button>`}
    </div>`, 'lg');

  const getPickedIds = () => [...m.querySelectorAll('.bc_emp_cb')].filter(el => el.type === 'hidden' || el.checked).map(el => el.value);

  const getActiveRefShift = () => {
    const f = m.querySelector('#bc_from').value || presetFrom;
    const picked = getPickedIds();
    const refEmp = picked.length ? getEmp(co, picked[0]) : singleEmp;
    if (mode === 'shift') return getShift(co, m.querySelector('#bc_sh_id').value) || baseShift;
    const chosenId = m.querySelector('#bc_att_sh')?.value;
    if (chosenId) return getShift(co, chosenId) || baseShift;
    return refEmp ? empShiftForDate(co, refEmp, f) : baseShift;
  };

  const countValidDates = (emp, f, t, skipWo) => {
    if (!f || !t || t < f) return 0;
    let c = 0;
    eachDate(f, t, (iso, dow) => {
      if (skipWo) {
        const sh = mode === 'shift' ? (getShift(co, m.querySelector('#bc_sh_id').value) || empShiftForDate(co, emp, iso)) : empShiftForDate(co, emp, iso);
        const wo = (emp?.wo && emp.wo.length ? emp.wo : sh?.wo) || [0];
        if (wo.includes(dow) || isHoliday(co, iso)) return;
      }
      c++;
    });
    return c;
  };

  const syncVariance = () => {
    const sh = getActiveRefShift();
    const inVal = m.querySelector('#bc_in')?.value || '';
    const outVal = m.querySelector('#bc_out')?.value || '';
    const v = calcShiftTimeVariance(sh, inVal, outVal);

    const inChip = m.querySelector('#bc_in_var');
    if (inChip) {
      if (!inVal) { inChip.className = 'var-chip'; inChip.textContent = 'No entry'; }
      else if (v.lateMin > 0) { inChip.className = 'var-chip bad'; inChip.textContent = `Late ${fmtSignedMin(v.inDiffMin)}`; }
      else if (v.withinGrace) { inChip.className = 'var-chip warn'; inChip.textContent = `+${v.inDiffMin}m (grace)`; }
      else if (v.inDiffMin < 0) { inChip.className = 'var-chip ok'; inChip.textContent = `Early ${fmtSignedMin(v.inDiffMin)}`; }
      else { inChip.className = 'var-chip ok'; inChip.textContent = 'On time'; }
    }

    const outChip = m.querySelector('#bc_out_var');
    if (outChip) {
      if (!outVal) { outChip.className = 'var-chip'; outChip.textContent = 'No exit'; }
      else if (v.earlyOutMin > 0) { outChip.className = 'var-chip warn'; outChip.textContent = `Early -${v.earlyOutMin}m`; }
      else if (v.overtimeMin > 0) { outChip.className = 'var-chip ok'; outChip.textContent = `OT +${v.overtimeMin}m`; }
      else { outChip.className = 'var-chip ok'; outChip.textContent = 'On shift end'; }
    }

    const strip = m.querySelector('#bc_var_strip');
    if (strip && sh) {
      strip.innerHTML = `<span>Shift <span class="code-tag">${esc(sh.code)}</span> ${esc(sh.start)}–${esc(sh.end)}</span>
        <span>Gross: <b>${minToHrsTxt(v.grossMin)}</b></span>
        <span>Break: <b>${v.breakDedMin}m</b></span>
        <span>Net Worked: <b>${minToHrsTxt(v.netMin)}</b></span>
        <span class="tag">${esc(v.dayCredit)}</span>`;
    }
  };

  const syncUi = () => {
    m.querySelectorAll('.cal-act-tabs button').forEach(b => b.classList.toggle('on', b.dataset.act === mode));
    m.querySelector('#bc_pane_att').style.display = mode === 'att' ? '' : 'none';
    m.querySelector('#bc_pane_shift').style.display = mode === 'shift' ? '' : 'none';
    m.querySelector('#bc_pane_leave').style.display = mode === 'leave' ? '' : 'none';

    const showTimes = mode === 'att' || (mode === 'shift' && !!m.querySelector('#bc_sh_logtime')?.checked);
    m.querySelector('#bc_time_wrap').style.display = showTimes ? '' : 'none';

    const allowDirect = (mode === 'shift' && canDirectShift) || (mode === 'att' && canDirectAtt);
    const directBtn = m.querySelector('#bc_direct');
    if (directBtn) {
      directBtn.style.display = allowDirect ? '' : 'none';
      directBtn.textContent = mode === 'shift' ? (showTimes ? 'Save Shift & Times' : 'Assign Shift Now') : 'Save Attendance Now';
    }
    m.querySelector('#bc_why_req').textContent = allowDirect ? '(optional for direct save, required for approval)' : '(required)';

    const f = m.querySelector('#bc_from').value;
    const t = m.querySelector('#bc_to').value;
    const skipWo = !!m.querySelector('#bc_skipwo').checked;
    const picked = getPickedIds();
    const ec = m.querySelector('#bc_empcnt');
    if (ec) ec.textContent = String(picked.length);
    const totalCalDays = attCountDays(f, t);
    m.querySelector('#bc_daycnt').textContent = totalCalDays ? `${totalCalDays} ${totalCalDays === 1 ? 'day' : 'days'} selected` : 'Invalid dates';

    syncVariance();

    const sum = m.querySelector('#bc_summary');
    if (!f || !t || t < f) {
      sum.className = 'callout bad mt12';
      sum.innerHTML = `${ic('warn')}<div>To Date must be on or after From Date.</div>`;
      return;
    }
    if (!picked.length) {
      sum.className = 'callout warn mt12';
      sum.innerHTML = `${ic('warn')}<div>Please select at least one employee.</div>`;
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
        sum.innerHTML = `${ic(ok ? 'check' : 'warn')}<div><b>${esc(sampleEmp.name)}</b>: <b>${days}d</b> working days &middot; Available <b>${esc(code)}</b>: <b>${b.available}d</b>${!ok && days > 0 ? ' — <b>Insufficient balance!</b>' : ''}</div>`;
      } else {
        sum.className = 'callout info mt12';
        sum.innerHTML = `${ic('lv')}<div><b>${picked.length}</b> ${esc(code)} leave request(s) for <b>${dateLabel(f)}${t !== f ? ' → ' + dateLabel(t) : ''}</b>. Skips insufficient balance or WO/holidays.</div>`;
      }
    } else if (mode === 'shift') {
      const sh = getShift(co, m.querySelector('#bc_sh_id').value);
      const days = countValidDates(sampleEmp, f, t, skipWo);
      sum.className = 'callout info mt12';
      sum.innerHTML = `${ic('shift')}<div>Assign <b>${esc(sh?.code || '')}</b> (${esc(sh?.start || '')}–${esc(sh?.end || '')})${showTimes ? ` + log <b>${esc(m.querySelector('#bc_in').value)}–${esc(m.querySelector('#bc_out').value)}</b>` : ''} for <b>${picked.length} employee(s)</b> &middot; <b>${days} day(s)</b>${skipWo ? ' (excl. WO &amp; Hol)' : ''}.</div>`;
    } else {
      const st = m.querySelector('#bc_att_s').value;
      const sh = getActiveRefShift();
      const days = countValidDates(sampleEmp, f, t, skipWo);
      sum.className = 'callout info mt12';
      sum.innerHTML = `${ic('att')}<div>Mark <b>${st}</b>${sh ? ` (${esc(sh.code)})` : ''} &middot; <b>${esc(m.querySelector('#bc_in').value || '—')}</b> to <b>${esc(m.querySelector('#bc_out').value || '—')}</b> for <b>${picked.length} employee(s)</b> &middot; <b>${days} day(s)</b>${skipWo ? ' (excl. WO &amp; Hol)' : ''}.</div>`;
    }
  };

  // Shift quick-steppers (-30m / -15m / +15m / +30m / Reset to Shift)
  m.querySelectorAll('.tstep').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.t;
      const delta = Number(btn.dataset.d);
      const sh = getActiveRefShift();
      const inp = m.querySelector(target === 'in' ? '#bc_in' : '#bc_out');
      if (!inp) return;
      if (delta === 0 && sh) {
        inp.value = target === 'in' ? sh.start : sh.end;
      } else {
        inp.value = addMinToHM(inp.value || (target === 'in' ? sh?.start : sh?.end) || '09:30', delta);
      }
      syncUi();
    });
  });

  m.querySelectorAll('.dp-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const now = new Date();
      let f = todayLocal(), t = f;
      if (btn.dataset.dp === 'yesterday') {
        const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        f = t = formatLocalDate(y);
      } else if (btn.dataset.dp === 'week') {
        const dow = now.getDay();
        const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (dow === 0 ? 6 : dow - 1));
        f = formatLocalDate(mon);
        t = todayLocal();
      } else if (btn.dataset.dp === 'month') {
        f = `${monthLocal()}-01`;
        t = todayLocal();
      }
      m.querySelector('#bc_from').value = f;
      m.querySelector('#bc_to').value = t;
      syncUi();
    });
  });

  // Switching shift auto-syncs times to that shift's start/end
  const autoFillShiftTimes = () => {
    const sh = getActiveRefShift();
    if (sh) {
      m.querySelector('#bc_in').value = sh.start;
      m.querySelector('#bc_out').value = sh.end;
    }
    syncUi();
  };
  m.querySelector('#bc_att_sh')?.addEventListener('change', autoFillShiftTimes);
  m.querySelector('#bc_sh_id')?.addEventListener('change', autoFillShiftTimes);
  m.querySelector('#bc_sh_logtime')?.addEventListener('change', () => { if (m.querySelector('#bc_sh_logtime').checked) autoFillShiftTimes(); else syncUi(); });

  m.querySelectorAll('.cal-act-tabs button').forEach(btn => btn.addEventListener('click', () => { mode = btn.dataset.act; syncUi(); }));
  ['bc_from', 'bc_to', 'bc_skipwo', 'bc_lv_type', 'bc_lv_sess', 'bc_att_s', 'bc_in', 'bc_out'].forEach(id => {
    m.querySelector('#' + id)?.addEventListener('change', syncUi);
    m.querySelector('#' + id)?.addEventListener('input', syncUi);
  });

  // Employee list filters (only present when canBulk)
  const filterEmpList = () => {
    const d = m.querySelector('#bc_dept')?.value || 'ALL';
    const q = (m.querySelector('#bc_emp_q')?.value || '').trim().toLowerCase();
    m.querySelectorAll('.emp-pick-item').forEach(it => {
      const okDept = d === 'ALL' || it.dataset.dept === d;
      const okQ = !q || (it.dataset.txt || '').includes(q);
      it.style.display = (okDept && okQ) ? '' : 'none';
    });
  };
  m.querySelector('#bc_dept')?.addEventListener('change', filterEmpList);
  m.querySelector('#bc_emp_q')?.addEventListener('input', filterEmpList);
  m.querySelector('#bc_selall')?.addEventListener('click', () => {
    m.querySelectorAll('.emp-pick-item').forEach(it => { if (it.style.display !== 'none') it.querySelector('.bc_emp_cb').checked = true; });
    syncUi();
  });
  m.querySelector('#bc_selnone')?.addEventListener('click', () => {
    m.querySelectorAll('.bc_emp_cb').forEach(cb => { cb.checked = false; });
    syncUi();
  });
  m.querySelectorAll('.bc_emp_cb').forEach(cb => cb.addEventListener('change', syncUi));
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

  // Direct Save (SA, Admin, HR, GM, Upper Authority, or permitted user)
  const directBtn = m.querySelector('#bc_direct');
  if (directBtn) {
    directBtn.onclick = () => {
      const v = validateCommon(); if (!v) return;
      let totalCells = 0;
      const inT = m.querySelector('#bc_in').value || '—';
      const outT = m.querySelector('#bc_out').value || '';
      if (mode === 'shift' && canDirectShift) {
        const sid = m.querySelector('#bc_sh_id').value;
        const sh = getShift(co, sid); if (!sh) return;
        const logTime = !!m.querySelector('#bc_sh_logtime')?.checked;
        v.picked.forEach(eid => {
          const emp = getEmp(co, eid); if (!emp) return;
          eachDate(v.f, v.t, (iso, dow) => {
            const curSh = empShiftForDate(co, emp, iso);
            const wo = (emp.wo && emp.wo.length ? emp.wo : curSh?.wo) || [0];
            if (v.skipWo && (wo.includes(dow) || isHoliday(co, iso))) return;
            const k = `${emp.id}|${iso}`;
            co.roster[k] = sid;
            if (logTime) {
              const tv = calcShiftTimeVariance(sh, inT, outT);
              co.att[k] = {
                s: tv.dayCredit === 'Half Day' ? 'H' : 'P', in: inT, out: outT, shiftCode: sh.code,
                inDiffMin: tv.inDiffMin, outDiffMin: tv.outDiffMin,
                late: tv.lateMin > 0, lateMin: tv.lateMin,
                earlyOut: tv.earlyOutMin > 0, earlyOutMin: tv.earlyOutMin, overtimeMin: tv.overtimeMin,
                workedMin: tv.grossMin, netWorkedMin: tv.netMin,
                note: v.reason || `Shift ${sh.code} entry`, source: 'Manual', updatedBy: currentActorName(), updatedAt: nowStamp()
              };
            } else if (co.att[k]) {
              co.att[k].shiftCode = sh.code;
            }
            totalCells++;
          });
        });
        addCoAudit(co, 'Bulk Shift Assigned', `${sh.code}${logTime ? ` (${inT}-${outT})` : ''} on ${totalCells} day(s) (${v.f} to ${v.t})`);
        toast(`Assigned ${sh.code} on ${totalCells} day(s)`, 'ok');
      } else if (mode === 'att' && canDirectAtt) {
        const st = m.querySelector('#bc_att_s').value;
        const chosenShId = m.querySelector('#bc_att_sh').value;
        v.picked.forEach(eid => {
          const emp = getEmp(co, eid); if (!emp) return;
          eachDate(v.f, v.t, (iso, dow) => {
            const sh = (chosenShId ? getShift(co, chosenShId) : null) || empShiftForDate(co, emp, iso);
            const wo = (emp.wo && emp.wo.length ? emp.wo : sh?.wo) || [0];
            if (v.skipWo && (wo.includes(dow) || isHoliday(co, iso))) return;
            const k = `${emp.id}|${iso}`;
            if (chosenShId) co.roster[k] = chosenShId;
            const tv = calcShiftTimeVariance(sh, inT, outT);
            co.att[k] = {
              s: st, in: inT, out: outT, shiftCode: sh.code,
              inDiffMin: tv.inDiffMin, outDiffMin: tv.outDiffMin,
              late: tv.lateMin > 0, lateMin: tv.lateMin,
              earlyOut: tv.earlyOutMin > 0, earlyOutMin: tv.earlyOutMin, overtimeMin: tv.overtimeMin,
              workedMin: tv.grossMin, netWorkedMin: tv.netMin,
              note: v.reason || 'Manual bulk entry', source: 'Manual', updatedBy: currentActorName(), updatedAt: nowStamp()
            };
            totalCells++;
          });
        });
        addCoAudit(co, 'Manual Bulk Attendance', `${st} (${inT}/${outT || '—'}) on ${totalCells} day(s) (${v.f} to ${v.t})`);
        toast(`Saved ${totalCells} attendance record(s)`, 'ok');
      }
      attRangeFrom = null; attRangeTo = null; attSelMode = false;
      saveDB(); m.remove(); render();
    };
  }

  // Review & Submit for Approval
  m.querySelector('#bc_submit').onclick = () => {
    const v = validateCommon(); if (!v) return;
    if (!v.reason) { toast('Please provide a reason for approval review', 'err'); return; }
    const sampleEmp = getEmp(co, v.picked[0]);
    const chainKind = mode === 'leave' ? 'leave' : mode === 'shift' ? 'shiftChange' : 'regularization';
    const chainPreview = buildApprovalChain(co, sampleEmp, chainKind);
    const inT = m.querySelector('#bc_in').value || '';
    const outT = m.querySelector('#bc_out').value || '';
    const logTime = mode === 'shift' && !!m.querySelector('#bc_sh_logtime')?.checked;
    const chosenShId = mode === 'shift' ? m.querySelector('#bc_sh_id').value : (m.querySelector('#bc_att_sh')?.value || '');
    const refSh = (chosenShId ? getShift(co, chosenShId) : null) || empShiftForDate(co, sampleEmp, v.f);
    const tv = calcShiftTimeVariance(refSh, inT, outT);

    const summaryRows = [
      ['Action', mode === 'leave' ? 'Leave Application' : mode === 'shift' ? 'Shift Code Change' : 'Attendance / In-Out Request'],
      ['Date Range', `${dateLabel(v.f)}${v.t !== v.f ? ' to ' + dateLabel(v.t) : ''}${v.skipWo ? ' (excl. WO & Hol)' : ''}`],
      ['Employees', `${v.picked.length} (${v.picked.slice(0, 3).map(id => esc(getEmp(co, id)?.name || '')).join(', ')}${v.picked.length > 3 ? ` +${v.picked.length - 3} more` : ''})`]
    ];
    if (mode === 'leave') {
      summaryRows.push(['Leave Type', `${esc(m.querySelector('#bc_lv_type').value)} (${esc(m.querySelector('#bc_lv_sess').value)})`]);
    } else if (mode === 'shift') {
      summaryRows.push(['Requested Shift', `${esc(refSh?.code)} — ${esc(refSh?.name)} (${esc(refSh?.start)}–${esc(refSh?.end)})`]);
      if (logTime) summaryRows.push(['Entry / Exit', `${esc(inT)} to ${esc(outT)} (Net ${minToHrsTxt(tv.netMin)}${tv.lateMin ? `, Late +${tv.lateMin}m` : ''}${tv.earlyOutMin ? `, Early -${tv.earlyOutMin}m` : ''}${tv.overtimeMin ? `, OT +${tv.overtimeMin}m` : ''})`]);
    } else {
      summaryRows.push(['Shift & Status', `${esc(refSh?.code || '—')} · ${m.querySelector('#bc_att_s').value}`]);
      summaryRows.push(['Entry / Exit', `${esc(inT || '—')} to ${esc(outT || '—')} (Net ${minToHrsTxt(tv.netMin)}${tv.lateMin ? `, Late +${tv.lateMin}m` : ''}${tv.earlyOutMin ? `, Early -${tv.earlyOutMin}m` : ''}${tv.overtimeMin ? `, OT +${tv.overtimeMin}m` : ''})`]);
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
            from: v.f, to: v.t, days, skipWoHol: v.skipWo,
            reqIn: logTime ? inT : '', reqOut: logTime ? outT : '', logTime,
            reason: v.reason, status: 'Pending', currentLevel: 0, chain,
            history: [{ at: nowStamp(), by: actor, action: 'Submitted', note: v.reason }],
            createdAt: todayLocal()
          });
          submitted++;
        } else {
          const reqStatus = m.querySelector('#bc_att_s').value;
          const days = countValidDates(emp, v.f, v.t, v.skipWo);
          if (days <= 0) { skipped++; return; }
          const chain = buildApprovalChain(co, emp, 'regularization');
          co.regularizations.push({
            id: uid('reg'), empId: eid, date: v.f, from: v.f, to: v.t, days, skipWoHol: v.skipWo,
            shiftId: chosenShId || '', reqStatus, reqIn: inT, reqOut: outT, reason: v.reason,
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
  if (!canBulkManageAtt()) { toast('Only Admin, HR, GM, or permitted users can use manual entry', 'err'); return; }
  openBulkCalendarActionModal('att', todayLocal(), todayLocal(), attEmpId ? [attEmpId] : []);
}

function openBulkAttModal() {
  if (!canBulkManageAtt()) { toast('Only Admin, HR, GM, or permitted users can use bulk attendance', 'err'); return; }
  openBulkCalendarActionModal('att', todayLocal(), todayLocal(), attEmpId ? [attEmpId] : []);
}

function openRegModal(presetDate = todayLocal()) {
  const co = curCo(), me = curEmp();
  if (!me) return;
  if (typeof checkRestriction === 'function' && checkRestriction(me, 'regularization', 'Attendance regularization')) return;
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
    return [e.code, e.name, empDeptName(co, e), sm.totalPresent, sm.H, sm.L, sm.A, sm.lopDays, sm.late, sm.lateMinTotal || 0, sm.earlyOutCount || 0, sm.overtimeMinTotal || 0, sm.WO, sm.HOL];
  });
  csvDownload(`${co.prefix}-attendance-${attMonth}.csv`, ['Code', 'Name', 'Department', 'Present/WFH/OD', 'HalfDay', 'Leave', 'Absent', 'LOP_Days', 'LateMarks', 'LateMin', 'EarlyOuts', 'OvertimeMin', 'WeeklyOff', 'Holiday'], rows);
}

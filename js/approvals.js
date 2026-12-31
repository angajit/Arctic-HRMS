/* ===== Arctic HRMS — Universal Approvals Inbox, Review Detail & Workflow Matrix ===== */
'use strict';

let apprSubTab = 'inbox', apprKindFilter = 'ALL';

function openApprovalsFiltered(kind = 'ALL', subTab = 'inbox') {
  apprKindFilter = kind || 'ALL';
  apprSubTab = subTab || 'inbox';
  go('appr');
}

function collectAllApprovalItems(co) {
  if (!co) return [];
  const items = [];
  co.leaves.forEach(r => items.push({ kind: 'leave', label: 'Leave', id: r.id, empId: r.empId, summary: `${r.policyCode} · ${r.days}d (${dateLabel(r.from)}${r.to !== r.from ? ' - ' + dateLabel(r.to) : ''})`, status: r.status, createdAt: r.createdAt, req: r }));
  co.regularizations.forEach(r => {
    const f = r.from || r.date, t = r.to || r.date;
    const rangeTxt = f !== t ? `${dateLabel(f)} - ${dateLabel(t)} (${r.days || '?'}d)` : dateLabel(f);
    items.push({ kind: 'regularization', label: 'Attendance Fix', id: r.id, empId: r.empId, summary: `${rangeTxt} → ${r.reqStatus} (${r.reqIn || '—'}/${r.reqOut || '—'})`, status: r.status, createdAt: r.createdAt, req: r });
  });
  (co.shiftRequests || []).forEach(r => {
    const sh = getShift(co, r.shiftId);
    const rangeTxt = r.from !== r.to ? `${dateLabel(r.from)} - ${dateLabel(r.to)} (${r.days || '?'}d)` : dateLabel(r.from);
    items.push({ kind: 'shiftChange', label: 'Shift Change', id: r.id, empId: r.empId, summary: `${sh?.code || r.shiftCode || '—'} · ${rangeTxt}`, status: r.status, createdAt: r.createdAt, req: r });
  });
  co.expenses.forEach(r => items.push({ kind: 'expense', label: 'Expense Claim', id: r.id, empId: r.empId, summary: `${r.category} · ${inr(r.amount)} (${dateLabel(r.date)})`, status: r.status, createdAt: r.createdAt, req: r }));
  (co.loans || []).forEach(r => {
    const isPend = ['Pending GM Review', 'Pending Sanction', 'Accepted', 'Limit Sanctioned', 'Pending Disbursement'].includes(r.status);
    items.push({ kind: 'loan', label: 'Staff Loan', id: r.id, empId: r.empId, summary: `${r.refNo} · ${r.type} · ${inr(r.sanctionedAmount || r.requestedAmount)} (${r.status})`, status: isPend ? 'Pending' : r.status, createdAt: r.createdAt, req: r });
  });
  co.salaryRevisions.forEach(r => items.push({ kind: 'salaryRevision', label: 'Salary Revision', id: r.id, empId: r.empId, summary: `Basic ${inr(r.oldBasic)} → ${inr(r.newBasic)} (w.e.f ${r.effectiveDate})`, status: r.status, createdAt: r.createdAt, req: r }));
  return items;
}

function pendingApprovalsForMeCount(co = curCo()) {
  if (!co) return 0;
  return collectAllApprovalItems(co).filter(x => {
    if (x.status !== 'Pending') return false;
    if (x.kind === 'loan') return typeof canManageLoans === 'function' && canManageLoans(co);
    return canActOnStep(co, x.req, x.kind);
  }).length;
}

function apprV() {
  const co = curCo();
  if (!co) return '';
  const all = collectAllApprovalItems(co);
  const me = curEmp();
  const byKind = arr => apprKindFilter === 'ALL' ? arr : arr.filter(x => x.kind === apprKindFilter);
  const isAcct = typeof canManageLoans === 'function' && canManageLoans(co);
  const actionQueue = all.filter(x => {
    if (x.status !== 'Pending') return false;
    if (x.kind === 'loan') return isAcct;
    return canActOnStep(co, x.req, x.kind);
  });
  const mySubmitted = me ? all.filter(x => x.empId === me.id) : [];
  const history = all.filter(x => {
    if (x.status === 'Pending') return false;
    if (x.kind === 'loan') return isAcct || (me && x.empId === me.id);
    return isSA() || canPerm('viewAudit', co) || visibleEmpIds(co).includes(x.empId);
  });

  const baseList = apprSubTab === 'inbox' ? actionQueue : apprSubTab === 'mine' ? mySubmitted : history;
  const list = byKind(baseList);
  const kindLabels = { leave: 'Leave', regularization: 'Attendance Fix', shiftChange: 'Shift Change', expense: 'Expense Claim', loan: 'Staff Loan', salaryRevision: 'Salary Revision' };
  const filterBar = apprSubTab !== 'rules' ? `<div class="filter-pill-bar mb12">
    ${[['ALL', 'All Types'], ['leave', 'Leave'], ['regularization', 'Attendance'], ['shiftChange', 'Shift'], ['expense', 'Expenses'], ['salaryRevision', 'Salary'], ...(isAcct ? [['loan', 'Loans']] : [])].map(([k, l]) => `<button type="button" class="fp-chip ${apprKindFilter === k ? 'on' : ''}" onclick="apprKindFilter='${k}';render()">${esc(l)}</button>`).join('')}
  </div>` : '';

  return `<div class="top">
    <div><h2>Approvals Inbox</h2><div class="sub">Central review & decision queue wired to your company's reporting hierarchy</div></div>
  </div>
  <div class="subtabs">
    <button class="${apprSubTab === 'inbox' ? 'on' : ''}" onclick="apprSubTab='inbox';render()">${ic('appr')} Action Required (${actionQueue.length})</button>
    ${me ? `<button class="${apprSubTab === 'mine' ? 'on' : ''}" onclick="apprSubTab='mine';render()">${ic('send')} My Submissions (${mySubmitted.length})</button>` : ''}
    <button class="${apprSubTab === 'hist' ? 'on' : ''}" onclick="apprSubTab='hist';render()">${ic('log')} Completed (${history.length})</button>
    ${canPerm('editCompany', co) || isSA() ? `<button class="${apprSubTab === 'rules' ? 'on' : ''}" onclick="apprSubTab='rules';render()">${ic('settings')} Workflow Matrix</button>` : ''}
  </div>
  ${filterBar}
  ${apprSubTab === 'rules' ? approvalRulesHtml(co) : `<div class="card flush">
    ${list.length ? `<div class="tw"><table>
      <thead><tr><th>Type</th><th>Employee</th><th>Details</th><th>Current Stage</th><th>Submitted</th><th>Status</th><th></th></tr></thead>
      <tbody>${list.slice().reverse().map(x => {
        const e = getEmp(co, x.empId);
        const step = x.req.chain?.[x.req.currentLevel || 0];
        return `<tr>
          <td><span class="tag">${esc(x.label)}</span></td>
          <td><b>${esc(e?.name || '—')}</b><br><span class="mu xs-t">${esc(e?.code || '')} · ${esc(empDeptName(co, e))}</span></td>
          <td class="wrap">${esc(x.summary)}</td>
          <td class="sm-t">${x.kind === 'loan' ? `<b>${esc(x.req.status)}</b>` : (x.status === 'Pending' && step ? `Level ${(x.req.currentLevel || 0) + 1}/${x.req.chain.length}: <b>${esc(step.label)}</b>` : '—')}</td>
          <td class="xs-t">${esc(x.createdAt || '—')}</td>
          <td><span class="pill ${x.kind === 'loan' && typeof loanPillClass === 'function' ? loanPillClass(x.req.status) : x.status}">${esc(x.kind === 'loan' ? x.req.status : x.status)}</span></td>
          <td class="n"><button class="b ${apprSubTab === 'inbox' ? 'pri' : 'g'} sm" onclick="openApprovalDetail('${x.kind}','${x.id}')">${apprSubTab === 'inbox' ? 'Review & Act' : 'View Details'}</button></td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>` : `<div class="empty"><b>${apprKindFilter !== 'ALL' ? `No ${esc(kindLabels[apprKindFilter] || '')} requests here` : (apprSubTab === 'inbox' ? 'No pending approvals.' : 'No records yet')}</b><p>${apprKindFilter !== 'ALL' ? 'Try switching to "All Types" above to view other queues.' : (apprSubTab === 'inbox' ? 'No pending requests are currently waiting for your approval.' : 'Submitted requests and decisions will appear here.')}</p></div>`}
  </div>`}`;
}

function getApprovalRecord(co, kind, reqId) {
  if (kind === 'leave') return co.leaves.find(r => r.id === reqId);
  if (kind === 'regularization') return co.regularizations.find(r => r.id === reqId);
  if (kind === 'shiftChange') return (co.shiftRequests || []).find(r => r.id === reqId);
  if (kind === 'expense') return co.expenses.find(r => r.id === reqId);
  if (kind === 'loan') return (co.loans || []).find(r => r.id === reqId);
  if (kind === 'salaryRevision') return co.salaryRevisions.find(r => r.id === reqId);
  return null;
}

function openApprovalFromSA(coId, kind, reqId) {
  if (!isSA() || !getCo(coId)) return;
  openApprovalDetail(kind, reqId, getCo(coId));
}

function openApprovalDetail(kind, reqId, coOverride = null) {
  const co = coOverride || curCo(); if (!co) return;
  if (kind === 'loan' && typeof openLoanDetailModal === 'function') {
    openLoanDetailModal(reqId, co);
    return;
  }
  const req = getApprovalRecord(co, kind, reqId); if (!req) return;
  const e = getEmp(co, req.empId);
  const canAct = canActOnStep(co, req, kind);
  const me = curEmp();
  const canWithdraw = me && me.id === req.empId && ['Pending', 'Approved'].includes(req.status) && ['leave', 'expense', 'regularization', 'shiftChange'].includes(kind);

  let title = 'Request Review', detailRows = [], ctxHtml = '';
  if (kind === 'leave') {
    title = 'Leave Application Review';
    const b = req.policyCode !== 'LOP' ? getLeaveBalanceObj(co, req.empId, req.policyCode) : null;
    detailRows = [
      ['Employee', `${esc(e?.name)} (${esc(e?.code)})`],
      ['Department', `${esc(empDeptName(co, e))} / ${esc(empSubDeptName(co, e))}`],
      ['Leave Type', `${esc(req.policyCode)} (${esc(getLeavePolicy(co, req.policyCode)?.name || '')})`],
      ['Period', `${dateLabel(req.from)} to ${dateLabel(req.to)} (${esc(req.session)})`],
      ['Working Days', `<b>${req.days} day(s)</b>`],
      ['Reason', esc(req.reason)]
    ];
    if (b) ctxHtml = `<div class="callout info mb12">${ic('lv')}<div>Current <b>${esc(req.policyCode)}</b> balance — Closing: <b>${b.closing}</b> · Pending: <b>${b.pending}</b> · Available: <b>${b.available}</b></div></div>`;
  } else if (kind === 'regularization') {
    title = 'Attendance / Manual In-Out Review';
    const f = req.from || req.date, t = req.to || req.date;
    const cur = f === t ? co.att[`${req.empId}|${f}`] : null;
    const sh = (req.shiftId ? getShift(co, req.shiftId) : null) || (e ? empShiftForDate(co, e, f) : null);
    const tv = (sh && req.reqIn && req.reqOut) ? calcShiftTimeVariance(sh, req.reqIn, req.reqOut) : null;
    const varLine = tv ? [
      `Net <b>${minToHrsTxt(tv.netMin)}</b> (${esc(tv.dayCredit)})`,
      tv.lateMin ? `<b style="color:var(--bad)">Late +${tv.lateMin}m</b>` : (tv.inDiffMin < 0 ? `<span style="color:var(--ok)">Early ${fmtSignedMin(tv.inDiffMin)}</span>` : 'On time'),
      tv.earlyOutMin ? `<b style="color:var(--warn)">Early Exit -${tv.earlyOutMin}m</b>` : (tv.overtimeMin ? `<b style="color:var(--ok)">OT +${tv.overtimeMin}m</b>` : 'On shift end')
    ].join(' &middot; ') : '—';
    detailRows = [
      ['Employee', `${esc(e?.name)} (${esc(e?.code)})`],
      ['Department', `${esc(empDeptName(co, e))} / ${esc(empSubDeptName(co, e))}`],
      ['Period', f === t ? dateLabel(f) : `${dateLabel(f)} to ${dateLabel(t)} (<b>${req.days || 1} day(s)</b>${req.skipWoHol ? ', excl. WO & Hol' : ''})`],
      ...(f === t ? [['Current Status', cur ? `${cur.s} (In: ${cur.in || '—'}, Out: ${cur.out || '—'})` : attStatusFor(co, e, f) || 'Not marked']] : []),
      ['Shift Code', sh ? `<span class="code-tag">${esc(sh.code)}</span> ${esc(sh.start)}–${esc(sh.end)}` : '—'],
      ['Requested Status', `<b>${req.reqStatus} — ${esc(ATT_MAP[req.reqStatus]?.label || '')}</b>`],
      ['Requested In / Out', `${esc(req.reqIn || '—')} to ${esc(req.reqOut || '—')}`],
      ['Time Variance', varLine],
      ['Reason', esc(req.reason)]
    ];
  } else if (kind === 'shiftChange') {
    title = 'Shift Code Change Review';
    const curSh = e ? empShiftForDate(co, e, req.from) : null;
    const newSh = getShift(co, req.shiftId);
    const tv = (newSh && req.logTime && req.reqIn && req.reqOut) ? calcShiftTimeVariance(newSh, req.reqIn, req.reqOut) : null;
    detailRows = [
      ['Employee', `${esc(e?.name)} (${esc(e?.code)})`],
      ['Department', `${esc(empDeptName(co, e))} / ${esc(empSubDeptName(co, e))}`],
      ['Current Shift', curSh ? `${esc(curSh.code)} — ${esc(curSh.name)} (${curSh.start}–${curSh.end})` : '—'],
      ['Requested Shift', `<b>${esc(newSh?.code || req.shiftCode)} — ${esc(newSh?.name || '')}</b> (${esc(newSh?.start || '—')}–${esc(newSh?.end || '—')})`],
      ['Period', `${dateLabel(req.from)}${req.to !== req.from ? ' to ' + dateLabel(req.to) : ''} (<b>${req.days || 1} day(s)</b>${req.skipWoHol ? ', excl. WO & Hol' : ''})`],
      ...(req.logTime && req.reqIn ? [['Entry / Exit Times', `${esc(req.reqIn)} to ${esc(req.reqOut || '—')}${tv ? ` · Net <b>${minToHrsTxt(tv.netMin)}</b>${tv.lateMin ? ` · Late +${tv.lateMin}m` : ''}${tv.earlyOutMin ? ` · Early -${tv.earlyOutMin}m` : ''}${tv.overtimeMin ? ` · OT +${tv.overtimeMin}m` : ''}` : ''}`]] : []),
      ['Reason', esc(req.reason)]
    ];
    ctxHtml = `<div class="callout info mb12">${ic('shift')}<div>Organization: <b>${esc(co.name)}</b> · Approving will update the shift roster${req.logTime ? ' and attendance timings' : ''} automatically across the selected dates.</div></div>`;
  } else if (kind === 'expense') {
    title = 'Expense Claim Review';
    detailRows = [
      ['Employee', `${esc(e?.name)} (${esc(e?.code)})`],
      ['Expense Date', dateLabel(req.date)],
      ['Category', esc(req.category)],
      ['Bill / Receipt Ref', esc(req.billNo || '—')],
      ['Amount', `<b style="font-size:15px">${inr(req.amount)}</b>`],
      ['Notes', esc(req.note || '—')],
      ['Reimbursement Status', req.paidMonth ? `Paid in ${req.paidMonth} payroll` : 'Pending payroll']
    ];
  } else if (kind === 'salaryRevision') {
    title = 'Salary Revision Review';
    detailRows = [
      ['Employee', `${esc(e?.name)} (${esc(e?.code)})`],
      ['Effective Date', dateLabel(req.effectiveDate)],
      ['Old Basic', inr(req.oldBasic)],
      ['New Basic', `<b style="color:var(--ok)">${inr(req.newBasic)}</b>`],
      ['Reason / Note', esc(req.reason || '—')],
      ['Requested By', esc(req.requestedBy || '—')]
    ];
  }

  const chainHtml = (req.chain || []).length ? `<div class="stepper">${req.chain.map((s, idx) => {
    const cls = s.status === 'Approved' ? 'done' : s.status === 'Rejected' ? 'rej' : (idx === req.currentLevel && req.status === 'Pending' ? 'cur' : '');
    return `${idx > 0 ? '<span class="step-arr">&rarr;</span>' : ''}<span class="step ${cls}">${idx + 1}. ${esc(s.label)} (${esc(s.assigneeName)})${s.status !== 'Pending' ? ` · ${s.status}` : ''}</span>`;
  }).join('')}</div>` : '';

  const histHtml = `<div class="timeline">${(req.history || []).map(h => `<div class="tl-item"><span class="tl-dot ${h.action.includes('Approved') ? 'ok' : h.action.includes('Rejected') || h.action.includes('Withdrawn') ? 'bad' : ''}"></span><div><b>${esc(h.action)}</b> by ${esc(h.by)}<div class="mu xs-t">${esc(h.at)}${h.note ? ' — ' + esc(h.note) : ''}</div></div></div>`).join('')}</div>`;

  const m = modal(`<div class="mhd"><div><h3>${title} <span class="pill ${req.status}">${esc(req.status)}</span></h3><div class="mu sm-t">${esc(co.name)} · Multi-level approval &amp; audit trail</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    ${chainHtml}
    ${ctxHtml}
    <div class="card flush mb12"><div class="tw"><table class="compact">${detailRows.map(([k, v]) => `<tr><td class="mu" style="width:36%">${esc(k)}</td><td class="wrap">${v}</td></tr>`).join('')}</table></div></div>
    ${canAct ? `<label class="lb mb12">Approver Remarks ${co.approvals?.[kind]?.requireRemarksOnReject ? '(required when rejecting)' : '(optional)'}<textarea id="ap_rem" placeholder="Add approval notes or rejection reason..."></textarea></label>` : ''}
    <div><b class="sm-t">Activity Timeline</b>${histHtml}</div>
    <div class="mft">
      ${canWithdraw ? `<button class="b bad-g" id="ap_wd">Withdraw Request</button>` : ''}
      <button class="b g" onclick="closeM()">Close</button>
      ${canAct ? `<button class="b bad" id="ap_rej">Reject</button><button class="b ok" id="ap_ok">${ic('check')} Approve</button>` : ''}
    </div>`, 'lg');

  if (canAct) {
    m.querySelector('#ap_ok').onclick = () => processApprovalAction(co, kind, req, true, m.querySelector('#ap_rem').value.trim(), m);
    m.querySelector('#ap_rej').onclick = () => processApprovalAction(co, kind, req, false, m.querySelector('#ap_rem').value.trim(), m);
  }
  if (canWithdraw) {
    m.querySelector('#ap_wd').onclick = () => withdrawRequest(co, kind, req, m);
  }
}

function processApprovalAction(co, kind, req, approve, remarks, mRef) {
  if (!approve && co.approvals?.[kind]?.requireRemarksOnReject && !remarks) {
    toast('Please enter remarks explaining why this request is rejected', 'err');
    return;
  }
  const actor = currentActorName();
  const idx = req.currentLevel || 0;
  const step = req.chain?.[idx];
  if (step) {
    step.status = approve ? 'Approved' : 'Rejected';
    step.actedBy = actor;
    step.actedAt = nowStamp();
    step.remarks = remarks;
  }

  if (!approve) {
    req.status = 'Rejected';
    req.history.push({ at: nowStamp(), by: actor, action: `Rejected (Level ${idx + 1})`, note: remarks });
    addCoAudit(co, `${kind} Rejected`, `${req.id} by ${actor}${remarks ? ': ' + remarks : ''}`);
    saveDB(); mRef.remove(); toast('Request rejected', 'ok'); render(); return;
  }

  if (idx + 1 < (req.chain || []).length) {
    req.currentLevel = idx + 1;
    req.history.push({ at: nowStamp(), by: actor, action: `Approved Level ${idx + 1} → Escalated`, note: remarks });
    addCoAudit(co, `${kind} Approved L${idx + 1}`, `${req.id} escalated to ${req.chain[idx + 1].label}`);
    saveDB(); mRef.remove(); toast(`Approved Level ${idx + 1}. Routed to next approver.`, 'ok'); render(); return;
  }

  // Final Approval — Apply synced side effects!
  req.status = 'Approved';
  req.history.push({ at: nowStamp(), by: actor, action: 'Final Approved & Synced', note: remarks });
  const e = getEmp(co, req.empId);

  if (kind === 'leave' && e) {
    if (req.policyCode !== 'LOP') {
      ensureEmpBalances(co, e.id);
      co.balances[e.id][req.policyCode].used = Number(((co.balances[e.id][req.policyCode].used || 0) + Number(req.days)).toFixed(2));
    }
    const pol = getLeavePolicy(co, req.policyCode);
    eachDate(req.from, req.to, (iso, dow) => {
      const sh = empShiftForDate(co, e, iso);
      const wo = (e.wo && e.wo.length ? e.wo : sh?.wo) || [0];
      if (wo.includes(dow) || isHoliday(co, iso)) return;
      const attCode = !pol?.paid ? 'A' : (req.session !== 'Full' && req.from === req.to ? 'H' : 'L');
      co.att[`${e.id}|${iso}`] = {
        s: attCode, in: '—', out: '', shiftCode: sh.code, late: false, lateMin: 0,
        note: `Leave: ${req.policyCode} (${req.id})`, source: 'LeaveSync', updatedBy: actor, updatedAt: nowStamp()
      };
    });
    e.hist.push({ d: todayLocal(), t: 'Leave Approved', n: `${req.policyCode} ${req.days}d (${req.from} to ${req.to})` });
  } else if (kind === 'regularization' && e) {
    const f = req.from || req.date, t = req.to || req.date;
    eachDate(f, t, (iso, dow) => {
      const sh = (req.shiftId ? getShift(co, req.shiftId) : null) || empShiftForDate(co, e, iso);
      const wo = (e.wo && e.wo.length ? e.wo : sh?.wo) || [0];
      if (req.skipWoHol && (wo.includes(dow) || isHoliday(co, iso))) return;
      const k = `${e.id}|${iso}`;
      if (req.shiftId) co.roster[k] = req.shiftId;
      const tv = calcShiftTimeVariance(sh, req.reqIn || '', req.reqOut || '');
      co.att[k] = {
        s: req.reqStatus, in: req.reqIn || '—', out: req.reqOut || '', shiftCode: sh.code,
        inDiffMin: tv.inDiffMin, outDiffMin: tv.outDiffMin,
        late: tv.lateMin > 0, lateMin: tv.lateMin,
        earlyOut: tv.earlyOutMin > 0, earlyOutMin: tv.earlyOutMin, overtimeMin: tv.overtimeMin,
        workedMin: tv.grossMin, netWorkedMin: tv.netMin,
        note: `Regularized (${req.reason}) [${req.id}]`, source: 'Regularization', updatedBy: actor, updatedAt: nowStamp()
      };
    });
  } else if (kind === 'shiftChange' && e) {
    const prev = {};
    const newSh = getShift(co, req.shiftId);
    eachDate(req.from, req.to, (iso, dow) => {
      const curSh = empShiftForDate(co, e, iso);
      const wo = (e.wo && e.wo.length ? e.wo : curSh?.wo) || [0];
      if (req.skipWoHol && (wo.includes(dow) || isHoliday(co, iso))) return;
      const k = `${e.id}|${iso}`;
      prev[k] = Object.prototype.hasOwnProperty.call(co.roster, k) ? co.roster[k] : null;
      co.roster[k] = req.shiftId;
      if (req.logTime && req.reqIn && newSh) {
        const tv = calcShiftTimeVariance(newSh, req.reqIn, req.reqOut || '');
        co.att[k] = {
          s: tv.dayCredit === 'Half Day' ? 'H' : 'P', in: req.reqIn, out: req.reqOut || '', shiftCode: newSh.code,
          inDiffMin: tv.inDiffMin, outDiffMin: tv.outDiffMin,
          late: tv.lateMin > 0, lateMin: tv.lateMin,
          earlyOut: tv.earlyOutMin > 0, earlyOutMin: tv.earlyOutMin, overtimeMin: tv.overtimeMin,
          workedMin: tv.grossMin, netWorkedMin: tv.netMin,
          note: `Shift ${newSh.code} (${req.reason}) [${req.id}]`, source: 'ShiftChange', updatedBy: actor, updatedAt: nowStamp()
        };
      } else if (co.att[k] && newSh) {
        co.att[k].shiftCode = newSh.code;
      }
    });
    req.prevRoster = prev;
    e.hist.push({ d: todayLocal(), t: 'Shift Changed', n: `${newSh?.code || req.shiftCode} (${req.from}${req.to !== req.from ? ' to ' + req.to : ''})` });
  } else if (kind === 'salaryRevision' && e) {
    e.salary = { ...e.salary, ...req.newSalary };
    e.hist.push({ d: req.effectiveDate, t: 'Salary Revised', n: `Basic ${inr(req.oldBasic)} → ${inr(req.newBasic)} (${req.reason || 'Approved'})` });
  }

  addCoAudit(co, `${kind} Final Approved`, `${req.id} for ${e?.code || ''}`);
  saveDB(); mRef.remove(); toast('Approved and applied.', 'ok'); render();
}

function withdrawRequest(co, kind, req, mRef) {
  const wasApproved = req.status === 'Approved';
  const e = getEmp(co, req.empId);
  if (kind === 'leave' && wasApproved && e) {
    if (req.policyCode !== 'LOP') {
      ensureEmpBalances(co, e.id);
      co.balances[e.id][req.policyCode].used = Math.max(0, Number(((co.balances[e.id][req.policyCode].used || 0) - Number(req.days)).toFixed(2)));
    }
    eachDate(req.from, req.to, iso => {
      if (co.att[`${e.id}|${iso}`]?.note?.includes(req.id)) delete co.att[`${e.id}|${iso}`];
    });
  }
  if (kind === 'shiftChange' && wasApproved && req.prevRoster) {
    Object.entries(req.prevRoster).forEach(([k, val]) => {
      if (val === null) delete co.roster[k];
      else co.roster[k] = val;
    });
  }
  if (kind === 'regularization' && wasApproved && e) {
    const f = req.from || req.date, t = req.to || req.date;
    eachDate(f, t, iso => {
      if (co.att[`${e.id}|${iso}`]?.note?.includes(req.id)) delete co.att[`${e.id}|${iso}`];
    });
  }
  if (kind === 'expense' && req.paidMonth) {
    toast('Cannot withdraw an expense already paid in a locked payroll run', 'err');
    return;
  }
  req.status = 'Withdrawn';
  req.history.push({ at: nowStamp(), by: currentActorName(), action: 'Withdrawn', note: wasApproved ? 'Reversed synced records' : '' });
  addCoAudit(co, `${kind} Withdrawn`, req.id);
  saveDB(); mRef.remove(); toast('Request withdrawn', 'ok'); render();
}

/* Configurable Approval Workflow Matrix */
function approvalRulesHtml(co) {
  const types = [
    ['leave', 'Leave Applications'],
    ['regularization', 'Attendance / Manual In-Out'],
    ['shiftChange', 'Shift Change Requests'],
    ['expense', 'Expense Claims'],
    ['payroll', 'Payroll Run Approvals'],
    ['salaryRevision', 'Salary Revisions']
  ];
  const opts = Object.entries(APPROVER_ROLE_LABELS);
  return `<div class="card">
    <div class="card-hd">
      <div><h3>Approval Workflow Matrix</h3><div class="mu sm-t">Define who approves each request at Level 1, Level 2, and Level 3 (automatically uses Department GM & Upper Authority!).</div></div>
      <button class="b pri sm" onclick="saveApprovalRules('${co.id}')">Save Workflow Matrix</button>
    </div>
    <div class="tw"><table>
      <thead><tr><th>Request Type</th><th>Level 1 Approver</th><th>Level 2 Approver</th><th>Level 3 Approver</th><th>Skip Missing</th><th>Reject Remarks Req.</th></tr></thead>
      <tbody>${types.map(([k, lbl]) => {
        const cfg = co.approvals[k] || { levels: [], allowSkipMissing: true, requireRemarksOnReject: true };
        const sel = idx => `<select id="wf_${k}_${idx}"><option value="">— None —</option>${opts.map(([rk, rl]) => `<option value="${rk}" ${cfg.levels[idx] === rk ? 'selected' : ''}>${esc(rl)}</option>`).join('')}</select>`;
        return `<tr>
          <td><b>${esc(lbl)}</b></td>
          <td>${sel(0)}</td><td>${sel(1)}</td><td>${sel(2)}</td>
          <td><input type="checkbox" id="wf_${k}_skip" ${cfg.allowSkipMissing ? 'checked' : ''} style="width:16px;height:16px"></td>
          <td><input type="checkbox" id="wf_${k}_rem" ${cfg.requireRemarksOnReject ? 'checked' : ''} style="width:16px;height:16px"></td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>
  </div>`;
}

function saveApprovalRules(coId) {
  const co = getCo(coId); if (!co) return;
  ['leave', 'regularization', 'shiftChange', 'expense', 'payroll', 'salaryRevision'].forEach(k => {
    const levels = [0, 1, 2].map(i => document.getElementById(`wf_${k}_${i}`)?.value || '').filter(Boolean);
    co.approvals[k] = {
      levels: levels.length ? [...new Set(levels)] : ['coAdmin'],
      allowSkipMissing: !!document.getElementById(`wf_${k}_skip`)?.checked,
      requireRemarksOnReject: !!document.getElementById(`wf_${k}_rem`)?.checked
    };
  });
  addCoAudit(co, 'Approval Matrix Updated', 'Workflow chains updated');
  saveDB(); toast('Approval workflow matrix saved', 'ok'); render();
}

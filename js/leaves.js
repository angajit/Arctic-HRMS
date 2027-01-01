/* ===== Arctic HRMS — Leave Policies, Balances, Accrual & Working-Day Sync ===== */
'use strict';

let lvSubTab = 'bal';

function calcLeaveWorkingDays(co, empObj, fromIso, toIso, session = 'Full') {
  if (!fromIso || !toIso || toIso < fromIso) return 0;
  if (session !== 'Full' && fromIso === toIso) return 0.5;
  let count = 0;
  eachDate(fromIso, toIso, (iso, dow) => {
    const sh = empShiftForDate(co, empObj, iso);
    const wo = (empObj?.wo && empObj.wo.length ? empObj.wo : sh?.wo) || [0];
    if (wo.includes(dow)) return;
    if (isHoliday(co, iso)) return;
    count++;
  });
  return session !== 'Full' ? Math.max(0.5, count - 0.5) : count;
}

function getLeaveBalanceObj(co, empId, policyCode) {
  ensureEmpBalances(co, empId);
  const b = co.balances[empId]?.[policyCode] || { open: 0, acc: 0, adj: 0, used: 0 };
  const pending = co.leaves
    .filter(l => l.empId === empId && l.policyCode === policyCode && l.status === 'Pending')
    .reduce((s, l) => s + (Number(l.days) || 0), 0);
  const closing = Number((b.open + b.acc + (b.adj || 0) - b.used).toFixed(2));
  const available = Number((closing - pending).toFixed(2));
  return { ...b, pending, closing, available };
}

function lvV() {
  const co = curCo();
  if (!co) return '';
  const ids = visibleEmpIds(co);
  const canAdjust = canPerm('adjustLv', co);
  const canPolicy = canPerm('manageLvPolicy', co);
  const me = curEmp();

  const tabs = [
    ['bal', 'Leave Balances', 'lv'],
    ['req', `Requests (${co.leaves.filter(l => ids.includes(l.empId) && l.status === 'Pending').length})`, 'appr'],
    ['compoff', `Comp-Off (${(co.compOffs || []).filter(c => ids.includes(c.empId) && c.status === 'Pending').length})`, 'repeat'],
    ...(canPolicy ? [['pol', 'Policies & Holidays', 'settings']] : [])
  ];

  let body = '';
  if (lvSubTab === 'bal') {
    const paidPols = co.leavePolicies.filter(p => p.code !== 'LOP' && p.active !== false);
    const rowsEmps = co.emps.filter(e => ids.includes(e.id) && e.status !== 'Exited');
    const curAccrual = co.leaveAccrualRuns?.[monthLocal()];
    body = `${me ? `<div class="grid mb16">${paidPols.map(p => {
      const b = getLeaveBalanceObj(co, me.id, p.code);
      return `<div class="card"><div class="row sp"><span class="code-tag" style="background:${p.color}18;color:${p.color}">${esc(p.code)}</span><span class="mu xs-t">Quota ${p.quota}/yr</span></div><div style="font-size:26px;font-weight:800;margin:8px 0 2px">${b.available} <span class="sm-t mu" style="font-weight:500">avail</span></div><div class="mu xs-t">Open ${b.open} · Acc ${b.acc} · Adj ${b.adj || 0} · Used ${b.used} · Pend ${b.pending}</div></div>`;
    }).join('')}</div>` : ''}
    <div class="card flush">
      <div class="card-hd" style="padding:16px 18px 0">
        <div><h3>Employee Leave Balance Ledger</h3><div class="mu sm-t">${curAccrual ? `Monthly accrual ran for ${monthLocal()} on ${curAccrual.ranAt}` : `Accrual not yet run for ${monthLocal()}`}</div></div>
        ${canAdjust ? `<div class="row"><button class="b g sm" onclick="runMonthlyAccrual('${co.id}')" ${curAccrual ? 'disabled' : ''}>Run ${monthLocal()} Accrual</button><button class="b pri sm" onclick="openAdjustBalanceModal('${co.id}')">Adjust Balance</button></div>` : ''}
      </div>
      <div class="tw mt12"><table>
        <thead><tr><th>Employee</th><th>Dept</th>${paidPols.map(p => `<th class="n">${esc(p.code)} Avail / Used</th>`).join('')}</tr></thead>
        <tbody>${rowsEmps.map(e => `<tr>
          <td><b>${esc(e.name)}</b><br><span class="mu xs-t">${esc(e.code)}</span></td>
          <td>${esc(empDeptName(co, e))}</td>
          ${paidPols.map(p => { const b = getLeaveBalanceObj(co, e.id, p.code); return `<td class="n"><b>${b.available}</b> <span class="mu xs-t">/ ${b.used}${b.pending ? ` (+${b.pending}p)` : ''}</span></td>`; }).join('')}
        </tr>`).join('') || '<tr><td colspan="6" class="mu">No employees in scope.</td></tr>'}</tbody>
      </table></div>
    </div>`;
  } else if (lvSubTab === 'req') {
    const list = co.leaves.filter(l => ids.includes(l.empId)).slice().reverse();
    body = `<div class="card flush">
      <div class="card-hd" style="padding:16px 18px 0"><h3>Leave Applications</h3><button class="b pri sm" onclick="openApplyLeaveModal()">${ic('plus')} Apply Leave</button></div>
      <div class="tw mt12"><table>
        <thead><tr><th>Employee</th><th>Type</th><th>Period</th><th class="n">Days</th><th>Reason</th><th>Status</th><th></th></tr></thead>
        <tbody>${list.map(l => {
          const e = getEmp(co, l.empId);
          return `<tr>
            <td><b>${esc(e?.name || '—')}</b><br><span class="mu xs-t">${esc(e?.code || '')}</span></td>
            <td><span class="code-tag">${esc(l.policyCode)}</span>${l.session !== 'Full' ? ` <span class="xs-t mu">${esc(l.session)}</span>` : ''}</td>
            <td>${dateLabel(l.from)}${l.to !== l.from ? ' &rarr; ' + dateLabel(l.to) : ''}</td>
            <td class="n"><b>${l.days}</b></td>
            <td class="wrap">${esc(l.reason || '—')}</td>
            <td><span class="pill ${l.status}">${esc(l.status)}</span></td>
            <td class="n"><button class="b g sm" onclick="openApprovalDetail('leave','${l.id}')">Review</button></td>
          </tr>`;
        }).join('') || '<tr><td colspan="7" class="mu">No leave applications yet.</td></tr>'}</tbody>
      </table></div>
    </div>`;
  } else if (lvSubTab === 'compoff') {
    body = compOffsHtml(co);
  } else if (lvSubTab === 'pol') {
    body = leavePoliciesAndHolidaysHtml(co);
  }

  return `<div class="top">
    <div><h2>Leave Management</h2><div class="sub">Policy-driven quotas, comp-off credits, weekly-off &amp; holiday-aware day counts, multi-level approvals</div></div>
    <button class="b pri" onclick="openApplyLeaveModal()">${ic('plus')} Apply for Leave</button>
  </div>
  <div class="subtabs">${tabs.map(([k, l, icon]) => `<button class="${lvSubTab === k ? 'on' : ''}" onclick="lvSubTab='${k}';render()">${ic(icon)} ${l}</button>`).join('')}</div>
  ${body}`;
}

function openApplyLeaveModal() {
  const co = curCo(); if (!co) return;
  const me = curEmp();
  const ids = visibleEmpIds(co);
  const canPickOther = !me || canPerm('adjustLv', co) || canPerm('approveLv', co);
  if (me && !canPickOther && typeof checkRestriction === 'function' && checkRestriction(me, 'applyLeave', 'Leave applications')) return;
  const empPool = co.emps.filter(e => ids.includes(e.id) && e.status !== 'Exited');
  if (!empPool.length) { toast('No active employees available', 'err'); return; }
  const activePols = co.leavePolicies.filter(p => p.active !== false);

  const m = modal(`<div class="mhd"><h3>Apply for Leave</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      ${canPickOther ? `<label class="lb span2">Employee *<select id="al_emp">${empPool.map(e => `<option value="${e.id}" ${me?.id === e.id ? 'selected' : ''}>${esc(e.name)} (${esc(e.code)})</option>`).join('')}</select></label>` : `<input type="hidden" id="al_emp" value="${me.id}">`}
      <label class="lb">Leave Type *<select id="al_type">${activePols.map(p => `<option value="${esc(p.code)}">${esc(p.code)} — ${esc(p.name)}${p.paid ? '' : ' (Unpaid)'}</option>`).join('')}</select></label>
      <label class="lb">Session<select id="al_sess"><option value="Full">Full Day(s)</option><option value="FirstHalf">First Half (0.5d)</option><option value="SecondHalf">Second Half (0.5d)</option></select></label>
      <label class="lb">From Date *<input id="al_from" type="date" value="${todayLocal()}"></label>
      <label class="lb">To Date *<input id="al_to" type="date" value="${todayLocal()}"></label>
      <label class="lb span2">Reason *<textarea id="al_why" placeholder="State the reason for leave"></textarea></label>
    </div>
    <div id="al_preview" class="callout info mt12"></div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="al_rev">Review & Submit &rarr;</button></div>`);

  const updatePrev = () => {
    const eid = m.querySelector('#al_emp').value;
    const e = getEmp(co, eid);
    const code = m.querySelector('#al_type').value;
    const sess = m.querySelector('#al_sess').value;
    const f = m.querySelector('#al_from').value;
    const t = m.querySelector('#al_to').value;
    const days = calcLeaveWorkingDays(co, e, f, t, sess);
    const prev = m.querySelector('#al_preview');
    if (code === 'LOP') {
      prev.className = 'callout warn mt12';
      prev.innerHTML = `${ic('warn')}<div>Working days counted (excluding employee weekly offs & holidays): <b>${days} day(s)</b>. Marked as <b>Unpaid LOP</b> in payroll once approved.</div>`;
    } else {
      const b = getLeaveBalanceObj(co, eid, code);
      const ok = days > 0 && b.available >= days;
      prev.className = `callout ${ok ? 'ok' : 'bad'} mt12`;
      prev.innerHTML = `${ic(ok ? 'check' : 'warn')}<div>Working days (excl. WO & Holidays): <b>${days} day(s)</b> · Available <b>${code}</b> balance: <b>${b.available} day(s)</b>${!ok && days > 0 ? ' — <b>Insufficient balance!</b>' : ''}</div>`;
    }
  };
  ['al_emp', 'al_type', 'al_sess', 'al_from', 'al_to'].forEach(id => {
    const el = m.querySelector('#' + id);
    if (el) el.addEventListener('change', updatePrev);
  });
  updatePrev();

  m.querySelector('#al_rev').onclick = () => {
    const eid = m.querySelector('#al_emp').value;
    const e = getEmp(co, eid);
    const code = m.querySelector('#al_type').value;
    const sess = m.querySelector('#al_sess').value;
    const from = m.querySelector('#al_from').value;
    const to = m.querySelector('#al_to').value;
    const reason = m.querySelector('#al_why').value.trim();
    if (!from || !to || to < from) { toast('Invalid date range', 'err'); return; }
    if (!reason) { toast('Please provide a leave reason', 'err'); return; }
    const days = calcLeaveWorkingDays(co, e, from, to, sess);
    if (days <= 0) { toast('Selected dates contain only weekly offs or holidays', 'err'); return; }
    const pol = getLeavePolicy(co, code);
    if (pol?.maxConsec && days > pol.maxConsec) {
      toast(`Exceeds maximum consecutive ${code} limit (${pol.maxConsec} days)`, 'err'); return;
    }
    if (code !== 'LOP') {
      const b = getLeaveBalanceObj(co, eid, code);
      if (b.available < days) { toast(`Insufficient ${code} balance (available: ${b.available})`, 'err'); return; }
    }
    const chain = buildApprovalChain(co, e, 'leave');
    reviewSubmitModal('Review Leave Application', [
      ['Employee', `${esc(e.name)} (${esc(e.code)})`],
      ['Leave Type', `${esc(code)} — ${esc(pol?.name || code)}`],
      ['Dates', `${dateLabel(from)}${to !== from ? ' to ' + dateLabel(to) : ''} (${sess})`],
      ['Net Working Days', `<b>${days} day(s)</b> (excludes WO & holidays)`],
      ['Reason', esc(reason)],
      ['Approval Chain', chain.map(s => esc(s.assigneeName)).join(' &rarr; ')]
    ], '', 'Submit Leave Application', () => {
      const req = {
        id: uid('lv'), empId: eid, policyCode: code, from, to, session: sess, days, reason,
        status: 'Pending', currentLevel: 0, chain,
        history: [{ at: nowStamp(), by: currentActorName(), action: 'Submitted', note: reason }],
        createdAt: todayLocal()
      };
      co.leaves.push(req);
      addCoAudit(co, 'Leave Applied', `${e.code} ${code} ${days}d (${from} to ${to})`);
      saveDB(); m.remove(); toast('Leave application submitted', 'ok'); render();
    });
  };
}

function openAdjustBalanceModal(coId) {
  const co = getCo(coId); if (!co) return;
  const paidPols = co.leavePolicies.filter(p => p.code !== 'LOP');
  if (!co.emps.length) { toast('No employees yet', 'err'); return; }
  const m = modal(`<div class="mhd"><h3>Adjust Leave Balance</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb span2">Employee *<select id="aj_e">${co.emps.filter(e => e.status !== 'Exited').map(e => `<option value="${e.id}">${esc(e.name)} (${esc(e.code)})</option>`).join('')}</select></label>
      <label class="lb">Leave Type *<select id="aj_t">${paidPols.map(p => `<option value="${esc(p.code)}">${esc(p.code)} — ${esc(p.name)}</option>`).join('')}</select></label>
      <label class="lb">Adjustment (+/- days) *<input id="aj_d" type="number" step="0.5" placeholder="e.g. 2 or -1.5"></label>
      <label class="lb span2">Mandatory Reason *<input id="aj_r" placeholder="e.g. Comp-off credit / opening correction"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="aj_ok">Save Adjustment</button></div>`);
  m.querySelector('#aj_ok').onclick = () => {
    const eid = m.querySelector('#aj_e').value, code = m.querySelector('#aj_t').value, delta = Number(m.querySelector('#aj_d').value), reason = m.querySelector('#aj_r').value.trim();
    if (!delta || !reason) { toast('Non-zero adjustment and reason required', 'err'); return; }
    ensureEmpBalances(co, eid);
    co.balances[eid][code].adj = Number(((co.balances[eid][code].adj || 0) + delta).toFixed(2));
    const e = getEmp(co, eid);
    addCoAudit(co, 'Leave Balance Adjusted', `${e.code} ${code} ${delta > 0 ? '+' : ''}${delta}d (${reason})`);
    saveDB(); m.remove(); toast('Leave balance adjusted', 'ok'); render();
  };
}

function runMonthlyAccrual(coId) {
  const co = getCo(coId); if (!co) return;
  const ym = monthLocal();
  if (co.leaveAccrualRuns?.[ym]) { toast(`Accrual already completed for ${ym}`); return; }
  const activeEmps = co.emps.filter(e => e.status === 'Active');
  confirmDlg(`Run Monthly Accrual (${ym})`, `Credit monthly leave accruals to <b>${activeEmps.length}</b> active employee(s) based on configured policies?`, () => {
    activeEmps.forEach(e => {
      ensureEmpBalances(co, e.id);
      co.leavePolicies.filter(p => p.code !== 'LOP' && p.active !== false && p.monthlyAccrual > 0).forEach(p => {
        co.balances[e.id][p.code].acc = Number(((co.balances[e.id][p.code].acc || 0) + Number(p.monthlyAccrual)).toFixed(2));
      });
    });
    co.leaveAccrualRuns[ym] = { ranAt: nowStamp(), by: currentActorName(), count: activeEmps.length };
    addCoAudit(co, 'Monthly Leave Accrual', `${ym} credited for ${activeEmps.length} employees`);
    saveDB(); toast(`Monthly accrual completed for ${activeEmps.length} employees`, 'ok'); render();
  }, 'Run Accrual', 'ok');
}

function leavePoliciesAndHolidaysHtml(co) {
  const canEdit = canPerm('manageLvPolicy', co) || isSA();
  return `<div class="card flush sec">
    <div class="card-hd" style="padding:16px 18px 0">
      <div><h3>Leave Types & Policies</h3><div class="mu sm-t">Configure quotas, monthly accruals, carry-forward limits, and max consecutive days.</div></div>
      ${canEdit ? `<button class="b pri sm" onclick="openLeavePolicyModal('${co.id}')">${ic('plus')} Add Leave Policy</button>` : ''}
    </div>
    <div class="tw mt12"><table>
      <thead><tr><th>Code</th><th>Leave Type</th><th class="n">Annual Quota</th><th class="n">Monthly Accrual</th><th class="n">Carry Fwd</th><th class="n">Max Consec</th><th>Paid?</th><th>Status</th><th></th></tr></thead>
      <tbody>${co.leavePolicies.map(p => `<tr>
        <td><span class="code-tag" style="background:${p.color}18;color:${p.color}">${esc(p.code)}</span></td>
        <td><b>${esc(p.name)}</b></td>
        <td class="n">${p.quota}</td>
        <td class="n">${p.monthlyAccrual}</td>
        <td class="n">${p.carryForward}</td>
        <td class="n">${p.maxConsec}</td>
        <td><span class="pill ${p.paid ? 'ok' : 'bad'}">${p.paid ? 'Paid' : 'Unpaid'}</span></td>
        <td><span class="pill ${p.active !== false ? 'Active' : 'Suspended'}">${p.active !== false ? 'Active' : 'Inactive'}</span></td>
        <td class="n">${canEdit ? `<button class="b g sm" onclick="openLeavePolicyModal('${co.id}','${p.id}')">Edit</button>` : ''}</td>
      </tr>`).join('')}</tbody>
    </table></div>
  </div>
  ${holidaysHtml(co, canPerm('manageHolidays', co) || isSA())}`;
}

function openLeavePolicyModal(coId, polId = null) {
  const co = getCo(coId); if (!co) return;
  const p = polId ? co.leavePolicies.find(x => x.id === polId) : null;
  const m = modal(`<div class="mhd"><h3>${p ? `Edit Leave Policy — ${esc(p.code)}` : 'Add Leave Policy'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Code *<input id="lp_c" value="${esc(p?.code || '')}" placeholder="e.g. ML, COFF" style="text-transform:uppercase" ${p?.code === 'LOP' ? 'readonly' : ''}></label>
      <label class="lb">Name *<input id="lp_n" value="${esc(p?.name || '')}" placeholder="e.g. Maternity Leave"></label>
      <label class="lb">Annual Quota (days)<input id="lp_q" type="number" step="0.5" value="${p?.quota ?? 12}"></label>
      <label class="lb">Monthly Accrual (days)<input id="lp_a" type="number" step="0.01" value="${p?.monthlyAccrual ?? 1}"></label>
      <label class="lb">Max Carry Forward<input id="lp_cf" type="number" step="0.5" value="${p?.carryForward ?? 0}"></label>
      <label class="lb">Max Consecutive Days<input id="lp_mc" type="number" min="1" value="${p?.maxConsec ?? 10}"></label>
      <label class="lb">Badge Color<input id="lp_col" type="color" value="${esc(p?.color || '#2563EB')}" style="height:38px;padding:3px"></label>
      <label class="perm-item" style="align-self:end"><input type="checkbox" id="lp_pd" ${p ? (p.paid ? 'checked' : '') : 'checked'}><span>Paid leave type</span></label>
      <label class="perm-item"><input type="checkbox" id="lp_act" ${p?.active !== false ? 'checked' : ''}><span>Active policy</span></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="lp_ok">Save Policy</button></div>`);
  m.querySelector('#lp_ok').onclick = () => {
    const code = m.querySelector('#lp_c').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const name = m.querySelector('#lp_n').value.trim();
    if (!code || !name) { toast('Code and name required', 'err'); return; }
    if (co.leavePolicies.some(x => x.id !== polId && x.code === code)) { toast('Leave policy code already exists', 'err'); return; }
    const data = {
      code, name,
      quota: Math.max(0, Number(m.querySelector('#lp_q').value) || 0),
      monthlyAccrual: Math.max(0, Number(m.querySelector('#lp_a').value) || 0),
      carryForward: Math.max(0, Number(m.querySelector('#lp_cf').value) || 0),
      maxConsec: Math.max(1, Number(m.querySelector('#lp_mc').value) || 10),
      color: m.querySelector('#lp_col').value || '#2563EB',
      paid: !!m.querySelector('#lp_pd').checked,
      active: !!m.querySelector('#lp_act').checked,
      requiresApproval: true
    };
    if (p) { Object.assign(p, data); addCoAudit(co, 'Leave Policy Updated', code); }
    else { co.leavePolicies.push({ id: uid('lp'), ...data }); addCoAudit(co, 'Leave Policy Created', code); }
    saveDB(); m.remove(); toast('Leave policy saved', 'ok'); render();
  };
}

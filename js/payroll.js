/* ===== Arctic HRMS — Professional Editable Payroll, Snapshots & A4 Payslips ===== */
'use strict';

let payMonth = monthLocal(), paySubTab = 'run';

function getOrCreateRun(co, ym) {
  if (!co.payrollRuns[ym]) {
    co.payrollRuns[ym] = { status: 'Draft', overrides: {}, items: {}, history: [], batchId: '', remarks: '' };
  }
  return co.payrollRuns[ym];
}

function calcEmployeePayroll(co, e, ym, overrideArg = null) {
  const run = co.payrollRuns?.[ym];
  // If run is Locked/Disbursed and has immutable snapshot, always return snapshot!
  if (run && ['Locked', 'Disbursed'].includes(run.status) && run.items?.[e.id]) {
    return { ...run.items[e.id], fromSnapshot: true };
  }

  const cs = co.settings;
  const s = e.salary || { basic: 0 };
  const ov = overrideArg || run?.overrides?.[e.id] || {};
  const dim = daysIn(ym);
  const att = monthlyMuster(co, e.id, ym);
  const autoLop = cs.autoLopFromAtt && e.status !== 'Suspended' ? att.lopDays : 0;
  const lop = ov.paidDays !== undefined && ov.paidDays !== '' ? Math.max(0, dim - Number(ov.paidDays)) : autoLop;
  const pd = Math.max(0, Math.min(dim, dim - lop));
  const f = dim > 0 ? pd / dim : 1;
  const R = Math.round;

  const fullBasic = ov.basic !== undefined && ov.basic !== '' ? Number(ov.basic) : Number(s.basic || 0);
  const fullDa = ov.da !== undefined && ov.da !== '' ? Number(ov.da) : (s.daMode === 'flat' ? Number(s.daFlat || 0) : fullBasic * ((Number(s.daPct) || 0) / 100));
  const fullHra = ov.hra !== undefined && ov.hra !== '' ? Number(ov.hra) : (s.hraMode === 'flat' ? Number(s.hraFlat || 0) : fullBasic * ((Number(s.hraPct) || 0) / 100));
  const fullConv = ov.conv !== undefined && ov.conv !== '' ? Number(ov.conv) : Number(s.conv || 0);
  const fullSpec = ov.spec !== undefined && ov.spec !== '' ? Number(ov.spec) : Number(s.spec || 0);
  const fullMed = ov.medical !== undefined && ov.medical !== '' ? Number(ov.medical) : Number(s.medical || 0);
  const fullHost = ov.hostel !== undefined && ov.hostel !== '' ? Number(ov.hostel) : Number(s.hostel || 0);
  const fullOther = ov.otherAllow !== undefined && ov.otherAllow !== '' ? Number(ov.otherAllow) : Number(s.otherAllow || 0);

  const basic = R(fullBasic * f);
  const da = R(fullDa * f);
  const hra = R(fullHra * f);
  const conv = R(fullConv * f);
  const spec = R(fullSpec * f);
  const medical = R(fullMed * f);
  const hostel = R(fullHost * f);
  const otherAllow = R(fullOther * f);
  const fixedEarnings = basic + da + hra + conv + spec + medical + hostel + otherAllow;

  const overtime = R(Number(ov.overtime ?? 0));
  const arrears = R(Number(ov.arrears ?? 0));
  const bonus = R(Number(ov.bonus !== undefined && ov.bonus !== '' ? ov.bonus : (e.bonus?.[ym] || 0)));
  const customEarnList = e.customEarn?.[ym] || [];
  const customEarn = R(customEarnList.reduce((a, x) => a + Number(x.amt || 0), 0) + Number(ov.extraEarn || 0));

  // Only include approved expenses from this month or earlier not yet paid in another month
  const reimb = R(co.expenses
    .filter(x => x.empId === e.id && x.status === 'Approved' && (!x.paidMonth || x.paidMonth === ym) && (x.date || '').slice(0, 7) <= ym)
    .reduce((a, x) => a + Number(x.amount || 0), 0));

  const gross = fixedEarnings + overtime + arrears + bonus + customEarn + reimb;

  // Statutory & custom deductions
  const pfEnabled = ov.pfEnabled !== undefined ? !!ov.pfEnabled : (s.pfEnabled !== false);
  const pfWage = (s.pfCapApply !== false && cs.pfApplyCap !== false) ? Math.min(basic + da, Number(cs.pfCap || 15000)) : (basic + da);
  const pf = ov.pf !== undefined && ov.pf !== '' ? R(Number(ov.pf)) : (pfEnabled ? R(pfWage * ((Number(cs.pfRate ?? 12)) / 100)) : 0);
  const erPf = pfEnabled ? R(pfWage * ((Number(cs.pfErRate ?? 12)) / 100)) : 0;

  const esicEnabled = ov.esicEnabled !== undefined ? !!ov.esicEnabled : !!s.esicEnabled;
  const fullGrossFixed = fullBasic + fullDa + fullHra + fullConv + fullSpec + fullMed + fullHost + fullOther;
  const esicEligible = esicEnabled && fullGrossFixed <= Number(cs.esicThreshold || 21000);
  const esic = ov.esic !== undefined && ov.esic !== '' ? R(Number(ov.esic)) : (esicEligible ? R(fixedEarnings * ((Number(cs.esicEmpRate ?? 0.75)) / 100)) : 0);
  const erEsic = esicEligible ? R(fixedEarnings * ((Number(cs.esicErRate ?? 3.25)) / 100)) : 0;

  const ptEnabled = ov.ptEnabled !== undefined ? !!ov.ptEnabled : (s.ptEnabled !== false);
  const ptBase = s.ptAmount !== undefined ? Number(s.ptAmount) : Number(cs.ptDefault || 200);
  const pt = ov.pt !== undefined && ov.pt !== '' ? R(Number(ov.pt)) : (ptEnabled && fixedEarnings > Number(cs.ptThreshold || 15000) ? R(ptBase) : 0);

  const tds = ov.tds !== undefined && ov.tds !== '' ? R(Number(ov.tds)) : R(Number(s.tdsFlat || 0));
  const autoLoanEmi = typeof getActiveLoanEmiForEmp === 'function' ? R(getActiveLoanEmiForEmp(co, e.id, ym)) : 0;
  const loanEmi = ov.loanEmi !== undefined && ov.loanEmi !== '' ? R(Number(ov.loanEmi)) : autoLoanEmi;
  const customDedList = e.customDed?.[ym] || [];
  const customDed = R(customDedList.reduce((a, x) => a + Number(x.amt || 0), 0) + Number(ov.extraDed || 0));

  const ded = pf + esic + pt + tds + loanEmi + customDed;
  const net = Math.max(0, gross - ded);
  const monthlyCtc = gross + erPf + erEsic;
  const frozen = ov.frozen !== undefined ? !!ov.frozen : !!e.frozen;

  return {
    dim, pd, lop, present: att.totalPresent, leaveDays: att.L,
    fullBasic, basic, da, hra, conv, spec, medical, hostel, otherAllow, fixedEarnings,
    overtime, arrears, bonus, customEarn, reimb, gross,
    pf, esic, pt, tds, loanEmi, customDed, ded, net,
    erPf, erEsic, monthlyCtc,
    frozen, remarks: ov.remarks || '',
    hasOverride: Object.keys(ov).length > 0,
    fromSnapshot: false
  };
}

function payV() {
  const co = curCo(); if (!co) return '';
  const me = curEmp();
  const canOps = canPerm('viewSal', co) || canPerm('editPayroll', co) || canPerm('approvePayroll', co) || canPerm('disbursePayroll', co);

  if (me && !canOps) {
    const c = calcEmployeePayroll(co, me, payMonth);
    const run = co.payrollRuns?.[payMonth];
    const st = run?.status || 'Provisional';
    return `<div class="top"><div><h2>My Payslips &amp; Tax</h2><div class="sub">View and download your official A4 salary slips and tax declarations</div></div><input type="month" value="${payMonth}" onchange="payMonth=this.value||payMonth;render()"></div>
    <div class="card flush sec"><div class="tw"><table>
      <thead><tr><th>Pay Period</th><th class="n">Paid / LOP</th><th class="n">Gross Earnings</th><th class="n">Deductions</th><th class="n">Net Pay</th><th>Status</th><th></th></tr></thead>
      <tbody><tr>
        <td><b>${monthLabel(payMonth)}</b></td>
        <td class="n">${c.pd} / ${c.lop}</td>
        <td class="n">${inr(c.gross)}</td>
        <td class="n">${inr(c.ded)}</td>
        <td class="n"><b>${c.frozen ? 'Held' : inr(c.net)}</b></td>
        <td><span class="pill ${c.frozen ? 'Frozen' : st}">${c.frozen ? 'Held' : st}</span></td>
        <td class="n"><button class="b pri sm" onclick="openPayslip('${co.id}','${me.id}','${payMonth}')">${ic('doc')} A4 Payslip</button></td>
      </tr></tbody>
    </table></div></div>
    ${typeof taxDeclHtml === 'function' ? taxDeclHtml(co) : ''}`;
  }

  const tabs = [
    ['run', 'Payroll Run & Editor', 'pay'],
    ['struct', 'Salary Structures', 'emp'],
    ['adj', 'Bonus, OT & Deductions', 'plus'],
    ['stat', 'Statutory Compliance', 'shield'],
    ['tax', 'Tax Declarations (TDS)', 'calculator'],
    ['bank', 'Bank Payout (NEFT)', 'send'],
    ['cfg', 'Statutory Settings', 'settings']
  ];
  let body = '';
  if (paySubTab === 'run') body = payrollRunHtml(co);
  else if (paySubTab === 'struct') body = salaryStructuresHtml(co);
  else if (paySubTab === 'adj') body = payrollAdjustmentsHtml(co);
  else if (paySubTab === 'stat') body = statutoryComplianceHtml(co);
  else if (paySubTab === 'tax') body = taxDeclHtml(co);
  else if (paySubTab === 'bank') body = bankPayoutHtml(co);
  else if (paySubTab === 'cfg') body = payrollSettingsHtml(co);

  return `<div class="top">
    <div><h2>Payroll &amp; Compliance</h2><div class="sub">Editable payroll run, EPF/ESIC/PT/TDS compliance, tax declarations, approvals &amp; A4 payslips</div></div>
    <div class="row">
      <button class="b g sm" onclick="payMonth=shiftM(payMonth,-1);render()">${ic('chevL')}</button>
      <input type="month" value="${payMonth}" onchange="payMonth=this.value||payMonth;render()">
      <button class="b g sm" onclick="payMonth=shiftM(payMonth,1);render()">${ic('chevR')}</button>
    </div>
  </div>
  <div class="subtabs">${tabs.map(([k, l, icon]) => `<button class="${paySubTab === k ? 'on' : ''}" onclick="paySubTab='${k}';render()">${ic(icon)} ${l}</button>`).join('')}</div>
  ${body}`;
}

function payrollRunHtml(co) {
  const run = co.payrollRuns?.[payMonth] || { status: 'Draft', overrides: {}, items: {}, history: [] };
  const isLocked = ['Locked', 'Disbursed'].includes(run.status);
  const canEdit = canPerm('editPayroll', co) && !isLocked;
  const canApprove = canPerm('approvePayroll', co);
  const canDisburse = canPerm('disbursePayroll', co);
  const ids = visibleEmpIds(co);
  const rows = co.emps.filter(e => ids.includes(e.id) && e.status !== 'Exited').map(e => ({ e, c: calcEmployeePayroll(co, e, payMonth) }));

  const activeRows = rows.filter(r => !r.c.frozen);
  const totGross = activeRows.reduce((a, r) => a + r.c.gross, 0);
  const totDed = activeRows.reduce((a, r) => a + r.c.ded, 0);
  const totNet = activeRows.reduce((a, r) => a + r.c.net, 0);
  const totCtc = activeRows.reduce((a, r) => a + r.c.monthlyCtc, 0);
  const frozenCnt = rows.filter(r => r.c.frozen).length;

  const wfMap = { Draft: 0, 'In Review': 1, Approved: 2, Locked: 3, Disbursed: 4 };
  const stIdx = wfMap[run.status] ?? 0;

  return `<div class="card sec">
    <div class="row sp">
      <div>
        <div class="row" style="gap:8px"><h3 style="margin:0">${monthLabel(payMonth)} Payroll Run</h3><span class="pill ${run.status.replace(/\s/g, '')}">${esc(run.status)}</span></div>
        <div class="mu sm-t mt8">${run.batchId ? `Disbursed batch: <b>${esc(run.batchId)}</b> · ` : ''}${isLocked ? 'Amounts are frozen in an immutable snapshot.' : 'Edit any employee row directly before submitting for approval.'}</div>
      </div>
      <div class="row">
        <button class="b g sm" onclick="exportPayrollRegisterCsv('${co.id}','${payMonth}')">${ic('dl')} Register CSV</button>
        ${run.status === 'Draft' && canEdit ? `<button class="b pri sm" onclick="changePayrollStatus('${co.id}','${payMonth}','In Review')">Submit for Review &rarr;</button>` : ''}
        ${run.status === 'In Review' && canApprove ? `<button class="b g sm" onclick="changePayrollStatus('${co.id}','${payMonth}','Draft')">Return to Draft</button><button class="b ok sm" onclick="changePayrollStatus('${co.id}','${payMonth}','Approved')">Approve Payroll</button>` : ''}
        ${run.status === 'Approved' && canApprove ? `<button class="b pri sm" onclick="lockPayrollRun('${co.id}','${payMonth}')">${ic('lock')} Lock & Finalize</button>` : ''}
        ${run.status === 'Locked' && canDisburse ? `<button class="b ok sm" onclick="disbursePayrollRun('${co.id}','${payMonth}')">${ic('send')} Mark Disbursed</button>` : ''}
        ${isLocked && (canApprove || isSA()) ? `<button class="b bad-g sm" onclick="unlockPayrollRun('${co.id}','${payMonth}')">Reopen / Unlock</button>` : ''}
      </div>
    </div>
    <div class="stepper" style="margin-bottom:0">
      ${['Draft', 'In Review', 'Approved', 'Locked', 'Disbursed'].map((s, i) => `${i > 0 ? '<span class="step-arr">&rarr;</span>' : ''}<span class="step ${i < stIdx ? 'done' : i === stIdx ? 'cur' : ''}">${i + 1}. ${s}</span>`).join('')}
    </div>
  </div>

  <div class="grid">
    <div class="card"><div class="klbl mu sm-t">Total Gross Earnings</div><div style="font-size:23px;font-weight:800;margin-top:4px">${inr(totGross)}</div><div class="mu xs-t">${activeRows.length} payable · ${frozenCnt} held</div></div>
    <div class="card"><div class="klbl mu sm-t">Total Deductions (PF/ESIC/PT/TDS)</div><div style="font-size:23px;font-weight:800;margin-top:4px;color:var(--warn)">${inr(totDed)}</div></div>
    <div class="card"><div class="klbl mu sm-t">Net Payable (Take-Home)</div><div style="font-size:23px;font-weight:800;margin-top:4px;color:var(--ok)">${inr(totNet)}</div></div>
    <div class="card"><div class="klbl mu sm-t">Total Monthly CTC</div><div style="font-size:23px;font-weight:800;margin-top:4px;color:var(--blue)">${inr(totCtc)}</div><div class="mu xs-t">Includes Employer PF & ESIC</div></div>
  </div>

  <div class="card flush">
    ${rows.length ? `<div class="tw"><table>
      <thead><tr><th>Employee</th><th class="n">Paid/LOP</th><th class="n">Basic</th><th class="n">Gross</th><th class="n">Deductions</th><th class="n">Net Pay</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows.map(({ e, c }) => `<tr>
        <td><b>${esc(e.name)}</b> ${c.hasOverride ? '<span class="tag" style="background:var(--warn-soft);color:var(--warn)">Edited</span>' : ''}<br><span class="mu xs-t">${esc(e.code)} · ${esc(empDeptName(co, e))}</span></td>
        <td class="n">${c.pd}/${c.lop}</td>
        <td class="n">${inr(c.basic)}</td>
        <td class="n">${inr(c.gross)}</td>
        <td class="n">${inr(c.ded)}<br><span class="mu xs-t">Stat ${inr(c.pf + c.esic + c.pt + c.tds)}${c.loanEmi ? ` · EMI ${inr(c.loanEmi)}` : ''}${c.customDed ? ` · Oth ${inr(c.customDed)}` : ''}</span></td>
        <td class="n"><b>${c.frozen ? 'Held' : inr(c.net)}</b></td>
        <td><span class="pill ${c.frozen ? 'Frozen' : e.status}">${c.frozen ? 'Held' : e.status}</span></td>
        <td class="n">
          ${canEdit ? `<button class="b pri sm" onclick="openPayrollEditModal('${co.id}','${e.id}','${payMonth}')">${ic('edit')} Edit</button> ` : ''}
          <button class="b g sm" onclick="openPayslip('${co.id}','${e.id}','${payMonth}')">${ic('doc')} Slip</button>
        </td>
      </tr>`).join('')}</tbody>
    </table></div>` : `<div class="empty"><b>No employees in payroll</b><p>Add employees first to calculate and run payroll.</p></div>`}
  </div>`;
}

/* Full Inline Payroll Editor Modal with Live Calculation */
function openPayrollEditModal(coId, empId, ym) {
  const co = getCo(coId); const e = getEmp(co, empId); if (!co || !e) return;
  const run = getOrCreateRun(co, ym);
  const ov = run.overrides[empId] || {};
  const base = calcEmployeePayroll(co, e, ym, {}); // un-overridden preview
  const cur = calcEmployeePayroll(co, e, ym);

  const m = modal(`<div class="mhd"><div><h3>Edit Payroll — ${esc(e.name)} (${esc(e.code)})</h3><div class="mu sm-t">${monthLabel(ym)} · Changes apply to this month's run without altering base master unless saved there</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div id="pe_live" class="grid mb12" style="grid-template-columns:repeat(4,1fr)"></div>
    <div class="card sec" style="padding:14px">
      <b class="sm-t">Attendance & Earnings Override (Monthly Full Values)</b>
      <div class="fg mt8">
        <label class="lb">Paid Days (of ${base.dim})<input id="pe_pd" type="number" step="0.5" min="0" max="${base.dim}" value="${ov.paidDays ?? cur.pd}"></label>
        <label class="lb">Basic Pay (₹)<input id="pe_basic" type="number" min="0" value="${ov.basic ?? e.salary.basic}"></label>
        <label class="lb">DA (₹)<input id="pe_da" type="number" min="0" value="${ov.da ?? Math.round(e.salary.daMode === 'flat' ? e.salary.daFlat : e.salary.basic * (e.salary.daPct || 0) / 100)}"></label>
        <label class="lb">HRA (₹)<input id="pe_hra" type="number" min="0" value="${ov.hra ?? Math.round(e.salary.hraMode === 'flat' ? e.salary.hraFlat : e.salary.basic * (e.salary.hraPct || 0) / 100)}"></label>
        <label class="lb">Conveyance (₹)<input id="pe_conv" type="number" min="0" value="${ov.conv ?? e.salary.conv ?? 0}"></label>
        <label class="lb">Special Allow. (₹)<input id="pe_spec" type="number" min="0" value="${ov.spec ?? e.salary.spec ?? 0}"></label>
        <label class="lb">Medical Allow. (₹)<input id="pe_med" type="number" min="0" value="${ov.medical ?? e.salary.medical ?? 0}"></label>
        <label class="lb">Hostel / Other (₹)<input id="pe_oth" type="number" min="0" value="${ov.otherAllow ?? e.salary.otherAllow ?? 0}"></label>
        <label class="lb">Overtime Pay (₹)<input id="pe_ot" type="number" min="0" value="${ov.overtime ?? 0}"></label>
        <label class="lb">Arrears (₹)<input id="pe_arr" type="number" min="0" value="${ov.arrears ?? 0}"></label>
        <label class="lb">Bonus (₹)<input id="pe_bon" type="number" min="0" value="${ov.bonus ?? e.bonus?.[ym] ?? 0}"></label>
        <label class="lb">Extra Earning (₹)<input id="pe_ee" type="number" min="0" value="${ov.extraEarn ?? 0}"></label>
      </div>
    </div>
    <div class="card sec" style="padding:14px">
      <b class="sm-t">Deductions & Hold Controls</b>
      <div class="fg mt8">
        <label class="lb">PF Employee (₹)<input id="pe_pf" type="number" min="0" value="${ov.pf ?? ''}" placeholder="Auto (${base.pf})"></label>
        <label class="lb">ESIC Employee (₹)<input id="pe_esic" type="number" min="0" value="${ov.esic ?? ''}" placeholder="Auto (${base.esic})"></label>
        <label class="lb">Professional Tax (₹)<input id="pe_pt" type="number" min="0" value="${ov.pt ?? ''}" placeholder="Auto (${base.pt})"></label>
        <label class="lb">TDS / Income Tax (₹)<input id="pe_tds" type="number" min="0" value="${ov.tds ?? e.salary.tdsFlat ?? 0}"></label>
        <label class="lb">Extra Deduction (₹)<input id="pe_ed" type="number" min="0" value="${ov.extraDed ?? 0}"></label>
        <label class="lb">Remarks / Adjustment Note<input id="pe_rem" value="${esc(ov.remarks || '')}" placeholder="e.g. OT hours approved"></label>
      </div>
      <div class="row mt12">
        <label class="perm-item"><input type="checkbox" id="pe_frz" ${cur.frozen ? 'checked' : ''}><span>Hold / Freeze salary payout this month</span></label>
        <label class="perm-item"><input type="checkbox" id="pe_save_master"><span>Also save Basic/Allowances to Employee Master</span></label>
      </div>
    </div>
    <div class="mft">
      ${Object.keys(ov).length ? `<button class="b bad-g" id="pe_reset">Reset Overrides</button>` : ''}
      <button class="b g" onclick="closeM()">Cancel</button>
      <button class="b pri" id="pe_save">Save Payroll Adjustments</button>
    </div>`, 'xl');

  const readOv = () => {
    const val = id => m.querySelector('#' + id).value;
    const o = {
      paidDays: val('pe_pd') !== '' ? Number(val('pe_pd')) : undefined,
      basic: Number(val('pe_basic') || 0),
      da: Number(val('pe_da') || 0),
      hra: Number(val('pe_hra') || 0),
      conv: Number(val('pe_conv') || 0),
      spec: Number(val('pe_spec') || 0),
      medical: Number(val('pe_med') || 0),
      otherAllow: Number(val('pe_oth') || 0),
      overtime: Number(val('pe_ot') || 0),
      arrears: Number(val('pe_arr') || 0),
      bonus: Number(val('pe_bon') || 0),
      extraEarn: Number(val('pe_ee') || 0),
      tds: Number(val('pe_tds') || 0),
      extraDed: Number(val('pe_ed') || 0),
      frozen: !!m.querySelector('#pe_frz').checked,
      remarks: val('pe_rem').trim()
    };
    if (val('pe_pf') !== '') o.pf = Number(val('pe_pf'));
    if (val('pe_esic') !== '') o.esic = Number(val('pe_esic'));
    if (val('pe_pt') !== '') o.pt = Number(val('pe_pt'));
    return o;
  };
  const renderLive = () => {
    const x = calcEmployeePayroll(co, e, ym, readOv());
    m.querySelector('#pe_live').innerHTML = `
      <div class="card" style="padding:10px 12px"><span class="mu xs-t">Gross Earnings</span><div style="font-size:18px;font-weight:800">${inr(x.gross)}</div></div>
      <div class="card" style="padding:10px 12px"><span class="mu xs-t">Total Deductions</span><div style="font-size:18px;font-weight:800;color:var(--warn)">${inr(x.ded)}</div></div>
      <div class="card" style="padding:10px 12px"><span class="mu xs-t">Net Take-Home</span><div style="font-size:18px;font-weight:800;color:var(--ok)">${x.frozen ? 'Held' : inr(x.net)}</div></div>
      <div class="card" style="padding:10px 12px"><span class="mu xs-t">Monthly CTC</span><div style="font-size:18px;font-weight:800;color:var(--blue)">${inr(x.monthlyCtc)}</div></div>`;
  };
  m.querySelectorAll('input').forEach(inp => inp.addEventListener('input', renderLive));
  renderLive();

  m.querySelector('#pe_reset')?.addEventListener('click', () => {
    delete run.overrides[empId];
    addCoAudit(co, 'Payroll Override Cleared', `${e.code} for ${ym}`);
    saveDB(); m.remove(); toast('Overrides cleared', 'ok'); render();
  });

  m.querySelector('#pe_save').onclick = () => {
    const o = readOv();
    run.overrides[empId] = o;
    if (m.querySelector('#pe_save_master').checked) {
      e.salary.basic = o.basic;
      e.salary.daMode = 'flat'; e.salary.daFlat = o.da;
      e.salary.hraMode = 'flat'; e.salary.hraFlat = o.hra;
      e.salary.conv = o.conv; e.salary.spec = o.spec;
      e.salary.medical = o.medical; e.salary.otherAllow = o.otherAllow;
      e.salary.tdsFlat = o.tds;
      e.hist.push({ d: todayLocal(), t: 'Salary Master Updated', n: `Updated via ${ym} payroll editor (Basic ${inr(o.basic)})` });
    }
    run.history.push({ at: nowStamp(), by: currentActorName(), action: `Edited ${e.code}`, note: o.remarks || `Net ${inr(calcEmployeePayroll(co, e, ym).net)}` });
    addCoAudit(co, 'Payroll Edited', `${e.code} in ${ym}`);
    saveDB(); m.remove(); toast(`Updated payroll for ${e.name}`, 'ok'); render();
  };
}

function changePayrollStatus(coId, ym, newStatus) {
  const co = getCo(coId); if (!co) return;
  const run = getOrCreateRun(co, ym);
  run.status = newStatus;
  run.history.push({ at: nowStamp(), by: currentActorName(), action: `Status → ${newStatus}`, note: '' });
  addCoAudit(co, `Payroll ${newStatus}`, `${ym}`);
  saveDB(); toast(`Payroll for ${ym} moved to ${newStatus}`, 'ok'); render();
}

function lockPayrollRun(coId, ym) {
  const co = getCo(coId); if (!co) return;
  const run = getOrCreateRun(co, ym);
  confirmDlg(`Lock & Finalize ${monthLabel(ym)}?`, 'This freezes an <b>immutable payslip snapshot</b> for every employee so future salary revisions never alter historical payslips. Approved expenses included in this period will be marked paid.', () => {
    withBuffer(`Finalizing ${monthLabel(ym)} payroll...`, () => {
      run.items = {};
      co.emps.filter(e => e.status !== 'Exited').forEach(e => {
        run.items[e.id] = calcEmployeePayroll(co, e, ym);
      });
      co.expenses.forEach(x => {
        if (x.status === 'Approved' && !x.paidMonth && (x.date || '').slice(0, 7) <= ym) {
          x.paidMonth = ym;
        }
      });
      // Auto-sync active staff loan EMI repayments from locked payroll
      (co.loans || []).forEach(l => {
        if (l.status !== 'Disbursement Completed' || l.paused || (Number(l.remainingBalance) || 0) <= 0) return;
        if (l.emiStartMonth && l.emiStartMonth > ym) return;
        const already = (l.repayments || []).some(r => r.ym === ym && r.source === 'Payroll');
        if (already) return;
        const amt = Math.min(Number(l.emi) || 0, Number(l.remainingBalance) || 0);
        if (amt <= 0) return;
        l.remainingBalance = Math.max(0, Number(l.remainingBalance) - amt);
        l.repayments = l.repayments || [];
        l.repayments.push({ date: todayLocal(), ym, source: 'Payroll', amount: amt, balanceAfter: l.remainingBalance, note: `Auto-deducted in ${ym} payroll` });
        l.history = l.history || [];
        l.history.push({ at: nowStamp(), by: currentActorName(), action: 'EMI Deducted (Payroll)', note: `${ym}: ${inr(amt)} · Balance ${inr(l.remainingBalance)}` });
        if (l.remainingBalance === 0) {
          l.status = 'Closed';
          l.history.push({ at: nowStamp(), by: currentActorName(), action: 'Loan Closed', note: `Final EMI recovered in ${ym} payroll` });
        }
      });
      run.status = 'Locked';
      run.lockedAt = nowStamp();
      run.lockedBy = currentActorName();
      run.history.push({ at: nowStamp(), by: currentActorName(), action: 'Locked & Finalized', note: `${Object.keys(run.items).length} immutable snapshots saved` });
      addCoAudit(co, 'Payroll Locked', `${ym} (${Object.keys(run.items).length} employees)`);
      saveDB(); toast(`Payroll locked & finalized for ${ym}`, 'ok'); render();
    }, 320);
  }, 'Lock & Finalize', 'pri');
}

function disbursePayrollRun(coId, ym) {
  const co = getCo(coId); if (!co) return;
  const run = getOrCreateRun(co, ym);
  if (run.status !== 'Locked') return;
  withBuffer(`Marking ${monthLabel(ym)} disbursed...`, () => {
    const batchId = `PAY-${co.prefix}-${ym.replace('-', '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    run.status = 'Disbursed';
    run.batchId = batchId;
    run.disbursedAt = nowStamp();
    run.disbursedBy = currentActorName();
    run.history.push({ at: nowStamp(), by: currentActorName(), action: 'Marked Disbursed', note: batchId });
    addCoAudit(co, 'Payroll Disbursed', `${ym} batch ${batchId}`);
    saveDB(); toast(`Marked disbursed: ${batchId}`, 'ok'); render();
  }, 300);
}

function unlockPayrollRun(coId, ym) {
  const co = getCo(coId); if (!co) return;
  const run = getOrCreateRun(co, ym);
  const m = modal(`<div class="mhd"><h3>Reopen / Unlock Payroll — ${monthLabel(ym)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="callout warn mb12">${ic('warn')}<div>Reopening clears the locked snapshot, unmarks reimbursed expenses, and reverses payroll loan EMIs recorded for ${ym}.</div></div>
    <label class="lb">Mandatory Reason *<textarea id="ul_r" placeholder="e.g. Missed overtime / revised attendance correction"></textarea></label>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b bad" id="ul_ok">Unlock Payroll</button></div>`);
  m.querySelector('#ul_ok').onclick = () => {
    const r = m.querySelector('#ul_r').value.trim();
    if (!r) { toast('Reason is required', 'err'); return; }
    co.expenses.forEach(x => { if (x.paidMonth === ym) x.paidMonth = null; });
    (co.loans || []).forEach(l => {
      const idx = (l.repayments || []).findIndex(rp => rp.ym === ym && rp.source === 'Payroll');
      if (idx >= 0) {
        const rev = l.repayments.splice(idx, 1)[0];
        l.remainingBalance = (Number(l.remainingBalance) || 0) + Number(rev.amount || 0);
        if (l.status === 'Closed' && l.remainingBalance > 0) l.status = 'Disbursement Completed';
        l.history.push({ at: nowStamp(), by: currentActorName(), action: 'Payroll EMI Reversed', note: `${ym}: +${inr(rev.amount)} restored (payroll unlocked)` });
      }
    });
    run.items = {};
    run.status = 'Draft';
    run.history.push({ at: nowStamp(), by: currentActorName(), action: 'Unlocked / Reopened', note: r });
    addCoAudit(co, 'Payroll Unlocked', `${ym}: ${r}`);
    saveDB(); m.remove(); toast(`Payroll ${ym} reopened as Draft`, 'ok'); render();
  };
}

/* Salary Structures Tab */
function salaryStructuresHtml(co) {
  const canEdit = canPerm('editPayroll', co);
  const emps = co.emps.filter(e => visibleEmpIds(co).includes(e.id) && e.status !== 'Exited');
  return `<div class="card flush">
    <div class="card-hd" style="padding:16px 18px 0">
      <div><h3>Master Salary Structures</h3><div class="mu sm-t">Base monthly components used to generate payroll every month.</div></div>
      ${canEdit && emps.length ? `<button class="b g sm" onclick="openMassIncrementModal('${co.id}')">${ic('up')} Mass Increment</button>` : ''}
    </div>
    <div class="tw mt12"><table>
      <thead><tr><th>Employee</th><th class="n">Basic</th><th class="n">DA</th><th class="n">HRA</th><th class="n">Other Allow.</th><th class="n">PF / ESIC</th><th class="n">Est. Gross</th><th></th></tr></thead>
      <tbody>${emps.map(e => {
        const s = e.salary || {};
        const da = s.daMode === 'flat' ? Number(s.daFlat || 0) : Math.round(Number(s.basic || 0) * (Number(s.daPct || 0) / 100));
        const hra = s.hraMode === 'flat' ? Number(s.hraFlat || 0) : Math.round(Number(s.basic || 0) * (Number(s.hraPct || 0) / 100));
        const oth = Number(s.conv || 0) + Number(s.spec || 0) + Number(s.medical || 0) + Number(s.hostel || 0) + Number(s.otherAllow || 0);
        return `<tr>
          <td><b>${esc(e.name)}</b><br><span class="mu xs-t">${esc(e.code)} · ${esc(empDeptName(co, e))}</span></td>
          <td class="n"><b>${inr(s.basic)}</b></td>
          <td class="n">${inr(da)}</td>
          <td class="n">${inr(hra)}</td>
          <td class="n">${inr(oth)}</td>
          <td class="n">${s.pfEnabled !== false ? 'PF' : '—'} / ${s.esicEnabled ? 'ESIC' : '—'}</td>
          <td class="n"><b>${inr(Number(s.basic || 0) + da + hra + oth)}</b></td>
          <td class="n">${canEdit ? `<button class="b g sm" onclick="openEmpSalaryModal('${co.id}','${e.id}')">Edit / Revise</button>` : ''}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="8" class="mu">No employees yet.</td></tr>'}</tbody>
    </table></div>
  </div>`;
}

function openMassIncrementModal(coId) {
  const co = getCo(coId); if (!co) return;
  if (!canPerm('editPayroll', co) && !isSA()) { toast('Payroll edit permission required', 'err'); return; }
  const depts = co.depts.filter(d => !d.archived);
  const m = modal(`<div class="mhd"><div><h3>Mass Salary Increment</h3><div class="mu sm-t">Apply a percentage or flat basic pay revision to all active staff or a department.</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Target Group<select id="mi_dept"><option value="all">All Active Employees</option>${depts.map(d => `<option value="${d.id}">${esc(d.name)} (${esc(d.code)})</option>`).join('')}</select></label>
      <label class="lb">Increment Mode<select id="mi_mode"><option value="pct">Percentage of Basic (%)</option><option value="flat">Flat Amount (₹ / month)</option></select></label>
      <label class="lb">Increment Value *<input id="mi_val" type="number" min="0.1" step="0.5" placeholder="e.g. 10"></label>
      <label class="lb">Effective Date<input id="mi_eff" type="date" value="${todayLocal()}"></label>
      <label class="lb span2">Reason / Appraisal Cycle *<input id="mi_note" placeholder="e.g. Annual Appraisal FY 2026-27"></label>
    </div>
    <div class="callout info mt12" id="mi_prev">Choose target group and value to revise monthly basic pay across matching employees.</div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="mi_ok">Apply Increment</button></div>`);
  const updatePrev = () => {
    const dept = m.querySelector('#mi_dept').value;
    const mode = m.querySelector('#mi_mode').value;
    const val = Number(m.querySelector('#mi_val').value || 0);
    const vis = visibleEmpIds(co);
    const targets = co.emps.filter(e => vis.includes(e.id) && e.status !== 'Exited' && (dept === 'all' || e.deptId === dept));
    const delta = targets.reduce((a, e) => a + Math.round(mode === 'pct' ? Number(e.salary?.basic || 0) * (val / 100) : val), 0);
    m.querySelector('#mi_prev').innerHTML = targets.length
      ? `Affects <b>${targets.length}</b> active employee(s).${val > 0 ? ` Estimated monthly basic increase: <b>+${inr(delta)}</b>.` : ''}`
      : 'No active employees match the selected department.';
  };
  ['mi_dept', 'mi_mode', 'mi_val'].forEach(id => m.querySelector('#' + id).addEventListener('input', updatePrev));
  updatePrev();
  m.querySelector('#mi_ok').onclick = () => {
    const res = applyMassIncrement(coId, {
      deptId: m.querySelector('#mi_dept').value,
      mode: m.querySelector('#mi_mode').value,
      value: Number(m.querySelector('#mi_val').value || 0),
      effectiveDate: m.querySelector('#mi_eff').value || todayLocal(),
      note: m.querySelector('#mi_note').value.trim()
    });
    if (!res.ok) { toast(res.error, 'err'); return; }
    m.remove();
    toast(`Updated ${res.count} employee(s) (+${inr(res.totalDelta)}/mo basic)`, 'ok');
    render();
  };
}

function applyMassIncrement(coId, { deptId = 'all', mode = 'pct', value = 0, effectiveDate = todayLocal(), note = '' } = {}) {
  const co = getCo(coId); if (!co) return { ok: false, error: 'Company not found' };
  const val = Number(value);
  if (!(val > 0)) return { ok: false, error: 'Enter a positive increment value' };
  if (mode === 'pct' && val > 200) return { ok: false, error: 'Percentage increment capped at 200%' };
  const reason = (note || 'Mass Salary Revision').trim();
  const vis = visibleEmpIds(co);
  const targets = co.emps.filter(e => vis.includes(e.id) && e.status !== 'Exited' && (deptId === 'all' || e.deptId === deptId));
  if (!targets.length) return { ok: false, error: 'No matching active employees' };
  let totalDelta = 0;
  targets.forEach(e => {
    if (!e.salary) e.salary = {};
    const oldB = Math.max(0, Number(e.salary.basic || 0));
    const inc = Math.round(mode === 'pct' ? oldB * (val / 100) : val);
    const newB = oldB + inc;
    e.salary.basic = newB;
    totalDelta += inc;
    if (!Array.isArray(e.hist)) e.hist = [];
    e.hist.push({ d: effectiveDate, t: 'Mass Increment', n: `Basic ${inr(oldB)} → ${inr(newB)} (${mode === 'pct' ? '+' + val + '%' : '+' + inr(val)}) · ${reason}` });
  });
  const scopeLbl = deptId === 'all' ? 'All Active Staff' : (getDept(co, deptId)?.name || deptId);
  addCoAudit(co, 'Mass Salary Increment', `${scopeLbl}: ${targets.length} emp(s), ${mode === 'pct' ? '+' + val + '%' : '+' + inr(val)} (+${inr(totalDelta)}/mo) — ${reason}`);
  saveDB();
  return { ok: true, count: targets.length, totalDelta };
}

function openEmpSalaryModal(coId, empId) {
  const co = getCo(coId); const e = getEmp(co, empId); if (!co || !e) return;
  const s = e.salary || {};
  const m = modal(`<div class="mhd"><h3>Salary Structure — ${esc(e.name)} (${esc(e.code)})</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Monthly Basic Pay (₹) *<input id="ss_basic" type="number" min="0" value="${s.basic || 0}"></label>
      <label class="lb">DA Mode<select id="ss_dam"><option value="pct" ${s.daMode !== 'flat' ? 'selected' : ''}>% of Basic</option><option value="flat" ${s.daMode === 'flat' ? 'selected' : ''}>Flat ₹</option></select></label>
      <label class="lb">DA % / Flat<input id="ss_dav" type="number" min="0" step="0.5" value="${s.daMode === 'flat' ? (s.daFlat || 0) : (s.daPct ?? 10)}"></label>
      <label class="lb">HRA Mode<select id="ss_hram"><option value="pct" ${s.hraMode !== 'flat' ? 'selected' : ''}>% of Basic</option><option value="flat" ${s.hraMode === 'flat' ? 'selected' : ''}>Flat ₹</option></select></label>
      <label class="lb">HRA % / Flat<input id="ss_hrav" type="number" min="0" step="0.5" value="${s.hraMode === 'flat' ? (s.hraFlat || 0) : (s.hraPct ?? 40)}"></label>
      <label class="lb">Conveyance (₹)<input id="ss_conv" type="number" min="0" value="${s.conv ?? 1600}"></label>
      <label class="lb">Special Allowance (₹)<input id="ss_spec" type="number" min="0" value="${s.spec ?? 0}"></label>
      <label class="lb">Medical Allowance (₹)<input id="ss_med" type="number" min="0" value="${s.medical ?? 0}"></label>
      <label class="lb">Hostel Allowance (₹)<input id="ss_host" type="number" min="0" value="${s.hostel ?? 0}"></label>
      <label class="lb">Other Allowance (₹)<input id="ss_oth" type="number" min="0" value="${s.otherAllow ?? 0}"></label>
      <label class="lb">Monthly TDS Flat (₹)<input id="ss_tds" type="number" min="0" value="${s.tdsFlat ?? 0}"></label>
      <label class="lb">PT Amount (₹)<input id="ss_ptv" type="number" min="0" value="${s.ptAmount ?? co.settings.ptDefault ?? 200}"></label>
    </div>
    <div class="row mt12">
      <label class="perm-item"><input type="checkbox" id="ss_pf" ${s.pfEnabled !== false ? 'checked' : ''}><span>PF Applicable</span></label>
      <label class="perm-item"><input type="checkbox" id="ss_pfc" ${s.pfCapApply !== false ? 'checked' : ''}><span>Cap PF at ${inr(co.settings.pfCap)}</span></label>
      <label class="perm-item"><input type="checkbox" id="ss_esic" ${s.esicEnabled ? 'checked' : ''}><span>ESIC Applicable</span></label>
      <label class="perm-item"><input type="checkbox" id="ss_pt" ${s.ptEnabled !== false ? 'checked' : ''}><span>PT Applicable</span></label>
    </div>
    <div class="fg mt12">
      <label class="lb">Effective Date<input id="ss_eff" type="date" value="${todayLocal()}"></label>
      <label class="lb">Revision Note<input id="ss_note" placeholder="e.g. Annual increment / promotion"></label>
    </div>
    <div class="mft">
      <button class="b g" onclick="closeM()">Cancel</button>
      <button class="b g" id="ss_appr">Submit for Approval</button>
      <button class="b pri" id="ss_save">Save Immediately</button>
    </div>`, 'lg');

  const buildNew = () => {
    const dam = m.querySelector('#ss_dam').value, dav = Number(m.querySelector('#ss_dav').value || 0);
    const hram = m.querySelector('#ss_hram').value, hrav = Number(m.querySelector('#ss_hrav').value || 0);
    return {
      basic: Math.max(0, Number(m.querySelector('#ss_basic').value || 0)),
      daMode: dam, daPct: dam === 'pct' ? dav : 0, daFlat: dam === 'flat' ? dav : 0,
      hraMode: hram, hraPct: hram === 'pct' ? hrav : 0, hraFlat: hram === 'flat' ? hrav : 0,
      conv: Number(m.querySelector('#ss_conv').value || 0),
      spec: Number(m.querySelector('#ss_spec').value || 0),
      medical: Number(m.querySelector('#ss_med').value || 0),
      hostel: Number(m.querySelector('#ss_host').value || 0),
      otherAllow: Number(m.querySelector('#ss_oth').value || 0),
      tdsFlat: Number(m.querySelector('#ss_tds').value || 0),
      ptAmount: Number(m.querySelector('#ss_ptv').value || 0),
      pfEnabled: !!m.querySelector('#ss_pf').checked,
      pfCapApply: !!m.querySelector('#ss_pfc').checked,
      esicEnabled: !!m.querySelector('#ss_esic').checked,
      ptEnabled: !!m.querySelector('#ss_pt').checked
    };
  };
  m.querySelector('#ss_save').onclick = () => {
    const ns = buildNew();
    const oldB = e.salary.basic;
    e.salary = ns;
    e.hist.push({ d: m.querySelector('#ss_eff').value || todayLocal(), t: 'Salary Updated', n: `Basic ${inr(oldB)} → ${inr(ns.basic)} (${m.querySelector('#ss_note').value.trim() || 'Direct update'})` });
    addCoAudit(co, 'Salary Structure Updated', `${e.code} basic ${inr(oldB)} -> ${inr(ns.basic)}`);
    saveDB(); m.remove(); toast('Salary structure saved', 'ok'); render();
  };
  m.querySelector('#ss_appr').onclick = () => {
    const ns = buildNew();
    const chain = buildApprovalChain(co, e, 'salaryRevision');
    co.salaryRevisions.push({
      id: uid('srev'), empId: e.id, effectiveDate: m.querySelector('#ss_eff').value || todayLocal(),
      oldBasic: e.salary.basic, newBasic: ns.basic, oldSalary: { ...e.salary }, newSalary: ns,
      reason: m.querySelector('#ss_note').value.trim(), requestedBy: currentActorName(),
      status: 'Pending', currentLevel: 0, chain,
      history: [{ at: nowStamp(), by: currentActorName(), action: 'Submitted', note: m.querySelector('#ss_note').value.trim() }],
      createdAt: todayLocal()
    });
    addCoAudit(co, 'Salary Revision Requested', `${e.code} ${inr(e.salary.basic)} -> ${inr(ns.basic)}`);
    saveDB(); m.remove(); toast('Salary revision sent for approval', 'ok'); render();
  };
}

/* Adjustments Tab (Bonus, Custom Earnings, Custom Deductions) */
function payrollAdjustmentsHtml(co) {
  const canEdit = canPerm('editPayroll', co);
  const bons = co.emps.filter(e => e.bonus?.[payMonth] > 0);
  const earns = [], deds = [];
  co.emps.forEach(e => {
    (e.customEarn?.[payMonth] || []).forEach((x, idx) => earns.push({ e, x, idx }));
    (e.customDed?.[payMonth] || []).forEach((x, idx) => deds.push({ e, x, idx }));
  });

  return `${canEdit ? `<div class="row mb16">
    <button class="b ok sm" onclick="addPayAdjModal('${co.id}','bonus')">${ic('plus')} Add Bonus</button>
    <button class="b pri sm" onclick="addPayAdjModal('${co.id}','earn')">${ic('plus')} Add Custom Earning / OT</button>
    <button class="b warn sm" onclick="addPayAdjModal('${co.id}','ded')">${ic('plus')} Add Custom Deduction</button>
  </div>` : ''}
  <div class="grid-3">
    <div class="card flush"><div class="card-hd" style="padding:14px 16px 0"><b>Bonuses (${monthLabel(payMonth)})</b></div><div class="tw mt8"><table class="compact"><tbody>${bons.map(e => `<tr><td>${esc(e.name)}</td><td class="n"><b>${inr(e.bonus[payMonth])}</b></td><td class="n">${canEdit ? `<button class="b bad-g sm" onclick="removePayAdj('${e.id}','bonus',0)">×</button>` : ''}</td></tr>`).join('') || '<tr><td class="mu">None</td></tr>'}</tbody></table></div></div>
    <div class="card flush"><div class="card-hd" style="padding:14px 16px 0"><b>Custom Earnings / OT</b></div><div class="tw mt8"><table class="compact"><tbody>${earns.map(({ e, x, idx }) => `<tr><td><b>${esc(e.name)}</b><br><span class="xs-t mu">${esc(x.label)}</span></td><td class="n"><b style="color:var(--ok)">${inr(x.amt)}</b></td><td class="n">${canEdit ? `<button class="b bad-g sm" onclick="removePayAdj('${e.id}','earn',${idx})">×</button>` : ''}</td></tr>`).join('') || '<tr><td class="mu">None</td></tr>'}</tbody></table></div></div>
    <div class="card flush"><div class="card-hd" style="padding:14px 16px 0"><b>Custom Deductions</b></div><div class="tw mt8"><table class="compact"><tbody>${deds.map(({ e, x, idx }) => `<tr><td><b>${esc(e.name)}</b><br><span class="xs-t mu">${esc(x.label)}</span></td><td class="n"><b style="color:var(--bad)">${inr(x.amt)}</b></td><td class="n">${canEdit ? `<button class="b bad-g sm" onclick="removePayAdj('${e.id}','ded',${idx})">×</button>` : ''}</td></tr>`).join('') || '<tr><td class="mu">None</td></tr>'}</tbody></table></div></div>
  </div>`;
}

function removePayAdj(empId, kind, idx) {
  const co = curCo();
  const e = getEmp(co, empId);
  if (!e) return;
  confirmDlg('Remove Adjustment', 'Delete this payroll adjustment entry for ' + monthLabel(payMonth) + '?', () => {
    if (kind === 'bonus') {
      const amt = e.bonus?.[payMonth] || 0;
      if (e.bonus) delete e.bonus[payMonth];
      addCoAudit(co, 'Payroll Bonus Removed', `${e.code} (${payMonth}): ${inr(amt)}`);
    } else if (kind === 'earn') {
      const item = e.customEarn?.[payMonth]?.splice(idx, 1)?.[0];
      addCoAudit(co, 'Payroll Earning Removed', `${e.code} (${payMonth}): ${item?.label || ''} ${inr(item?.amt || 0)}`);
    } else {
      const item = e.customDed?.[payMonth]?.splice(idx, 1)?.[0];
      addCoAudit(co, 'Payroll Deduction Removed', `${e.code} (${payMonth}): ${item?.label || ''} ${inr(item?.amt || 0)}`);
    }
    saveDB(); toast('Adjustment removed', 'ok'); render();
  });
}

function statutoryComplianceHtml(co) {
  const ids = visibleEmpIds(co);
  const rows = co.emps.filter(e => ids.includes(e.id) && e.status !== 'Exited').map(e => {
    const c = calcEmployeePayroll(co, e, payMonth);
    const pfWage = Math.min(c.basic + c.da, Number(co.settings.pfCap || 15000));
    const epsEr = c.erPf > 0 ? Math.round(pfWage * 0.0833) : 0;
    const epfEr = Math.max(0, c.erPf - epsEr);
    return { e, c, epsEr, epfEr };
  });
  const totEmpPf = rows.reduce((s, r) => s + r.c.pf, 0);
  const totEpsEr = rows.reduce((s, r) => s + r.epsEr, 0);
  const totEpfEr = rows.reduce((s, r) => s + r.epfEr, 0);
  const totEmpEsic = rows.reduce((s, r) => s + r.c.esic, 0);
  const totErEsic = rows.reduce((s, r) => s + r.c.erEsic, 0);
  const totPt = rows.reduce((s, r) => s + r.c.pt, 0);
  const totTds = rows.reduce((s, r) => s + r.c.tds, 0);
  const totChallan = totEmpPf + totEpsEr + totEpfEr + totEmpEsic + totErEsic + totPt + totTds;

  return `
  <div class="grid">
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">EPF Challan Total</span><span class="kic">${ic('shield')}</span></div><div class="kval">${inr(totEmpPf + totEpsEr + totEpfEr)}</div><div class="ksub">Emp ${inr(totEmpPf)} · EPS ${inr(totEpsEr)} · EPF Er ${inr(totEpfEr)}</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">ESIC Contribution</span><span class="kic ok">${ic('shield')}</span></div><div class="kval">${inr(totEmpEsic + totErEsic)}</div><div class="ksub">Emp ${inr(totEmpEsic)} · Employer ${inr(totErEsic)}</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Professional Tax (PT)</span><span class="kic warn">${ic('doc')}</span></div><div class="kval">${inr(totPt)}</div><div class="ksub">${rows.filter(r => r.c.pt > 0).length} liable employees</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Income Tax (TDS)</span><span class="kic">${ic('pay')}</span></div><div class="kval">${inr(totTds)}</div><div class="ksub">Total statutory: ${inr(totChallan)}</div></div>
  </div>
  <div class="card flush">
    <div class="card-hd" style="padding:16px 18px 0">
      <div><h3>Statutory Register — ${monthLabel(payMonth)}</h3><div class="mu sm-t">Monthly EPF (with EPS 8.33% / EPF 3.67% split), ESIC, PT, and TDS liability.</div></div>
      <button class="b pri sm" onclick="exportStatutoryCSV('${co.id}','${payMonth}')">${ic('dl')} Export ECR / Compliance CSV</button>
    </div>
    <div class="tw mt12"><table>
      <thead><tr><th>Employee</th><th>UAN / PAN</th><th class="n">PF Emp</th><th class="n">EPS (Er)</th><th class="n">EPF (Er)</th><th class="n">ESIC Emp/Er</th><th class="n">PT</th><th class="n">TDS</th></tr></thead>
      <tbody>${rows.map(({ e, c, epsEr, epfEr }) => `<tr>
        <td><b>${esc(e.name)}</b><br><span class="xs-t mu mono">${esc(e.code)}</span></td>
        <td class="xs-t mono">UAN: ${esc(e.uan || '—')}<br>PAN: ${esc(e.pan || '—')}</td>
        <td class="n mono">${inr(c.pf)}</td>
        <td class="n mono">${inr(epsEr)}</td>
        <td class="n mono">${inr(epfEr)}</td>
        <td class="n mono">${inr(c.esic)} / ${inr(c.erEsic)}</td>
        <td class="n mono">${inr(c.pt)}</td>
        <td class="n mono">${inr(c.tds)}</td>
      </tr>`).join('') || '<tr><td colspan="8" class="mu">No active employees in this payroll period.</td></tr>'}</tbody>
    </table></div>
  </div>`;
}

function exportStatutoryCSV(coId, ym) {
  const co = getCo(coId); if (!co) return;
  const rows = co.emps.filter(e => e.status !== 'Exited').map(e => {
    const c = calcEmployeePayroll(co, e, ym);
    const pfWage = Math.min(c.basic + c.da, Number(co.settings.pfCap || 15000));
    const epsEr = c.erPf > 0 ? Math.round(pfWage * 0.0833) : 0;
    const epfEr = Math.max(0, c.erPf - epsEr);
    return [e.code, e.name, e.uan || '', e.pan || '', e.esicNo || '', c.basic + c.da, c.gross, c.pf, epsEr, epfEr, c.esic, c.erEsic, c.pt, c.tds];
  });
  csvDownload(`${co.prefix}-statutory-${ym}.csv`,
    ['EmpID', 'Name', 'UAN', 'PAN', 'ESIC_No', 'PF_Wages', 'Gross', 'PF_Employee', 'EPS_Employer', 'EPF_Employer', 'ESIC_Employee', 'ESIC_Employer', 'PT', 'TDS'], rows);
}

function addPayAdjModal(coId, kind) {
  const co = getCo(coId);
  const emps = co.emps.filter(e => e.status !== 'Exited');
  if (!emps.length) { toast('Add employees first', 'err'); return; }
  const title = kind === 'bonus' ? 'Add Bonus' : kind === 'earn' ? 'Add Custom Earning / Overtime / Arrear' : 'Add Custom Deduction';
  const m = modal(`<div class="mhd"><h3>${title} — ${payMonth}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg full">
      <label class="lb">Employee *<select id="pa_e">${emps.map(e => `<option value="${e.id}">${esc(e.name)} (${esc(e.code)})</option>`).join('')}</select></label>
      ${kind !== 'bonus' ? `<label class="lb">Component Label *<input id="pa_l" placeholder="${kind === 'earn' ? 'e.g. Overtime / Shift Allowance / Arrear' : 'e.g. Advance Recovery / Canteen / Asset Recovery'}"></label>` : ''}
      <label class="lb">Amount (₹) *<input id="pa_a" type="number" min="1"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="pa_ok">Save</button></div>`);
  m.querySelector('#pa_ok').onclick = () => {
    const e = getEmp(co, m.querySelector('#pa_e').value);
    const amt = Number(m.querySelector('#pa_a').value);
    const lbl = kind === 'bonus' ? 'Bonus' : (m.querySelector('#pa_l').value.trim() || 'Adjustment');
    if (!(amt > 0)) { toast('Enter amount > 0', 'err'); return; }
    if (kind === 'bonus') { e.bonus[payMonth] = (e.bonus[payMonth] || 0) + amt; }
    else if (kind === 'earn') { e.customEarn[payMonth] = e.customEarn[payMonth] || []; e.customEarn[payMonth].push({ label: lbl, amt }); }
    else { e.customDed[payMonth] = e.customDed[payMonth] || []; e.customDed[payMonth].push({ label: lbl, amt }); }
    addCoAudit(co, `Payroll ${title}`, `${e.code}: ${lbl} ${inr(amt)} (${payMonth})`);
    saveDB(); m.remove(); toast(`${title} saved`, 'ok'); render();
  };
}

/* Bank Payout / NEFT Sheet */
function bankPayoutHtml(co) {
  const run = co.payrollRuns?.[payMonth];
  const rows = co.emps.filter(e => e.status !== 'Exited').map(e => ({ e, c: calcEmployeePayroll(co, e, payMonth) })).filter(r => !r.c.frozen);
  const tot = rows.reduce((a, r) => a + r.c.net, 0);
  return `<div class="card flush">
    <div class="card-hd" style="padding:16px 18px 0">
      <div><h3>Bank Payout Sheet (NEFT) — ${monthLabel(payMonth)}</h3><div class="mu sm-t">${rows.length} beneficiaries · Total <b>${inr(tot)}</b> · Status: ${esc(run?.status || 'Draft')}</div></div>
      <button class="b pri sm" onclick="exportNeftPayoutCsv('${co.id}','${payMonth}')">${ic('dl')} Download NEFT CSV</button>
    </div>
    <div class="tw mt12"><table>
      <thead><tr><th>Emp Code</th><th>Beneficiary Name</th><th>Bank</th><th>Account No.</th><th>IFSC</th><th class="n">Net Amount</th><th>Status</th></tr></thead>
      <tbody>${rows.map(({ e, c }) => `<tr>
        <td class="mono">${esc(e.code)}</td>
        <td><b>${esc(e.name)}</b></td>
        <td>${esc(e.bankName || '—')}</td>
        <td class="mono">${e.bank ? esc(e.bank) : '<span style="color:var(--bad)">Missing A/C</span>'}</td>
        <td class="mono">${esc(e.ifsc || '—')}</td>
        <td class="n"><b>${inr(c.net)}</b></td>
        <td><span class="pill ${run?.status === 'Disbursed' ? 'Disbursed' : 'Pending'}">${run?.status === 'Disbursed' ? 'Paid' : 'Scheduled'}</span></td>
      </tr>`).join('') || '<tr><td colspan="7" class="mu">No payable employees.</td></tr>'}</tbody>
    </table></div>
  </div>`;
}

function exportNeftPayoutCsv(coId, ym) {
  const co = getCo(coId);
  const rows = co.emps.filter(e => e.status !== 'Exited').map(e => ({ e, c: calcEmployeePayroll(co, e, ym) })).filter(r => !r.c.frozen)
    .map(({ e, c }) => [e.code, e.name, e.bankName || '', e.bank || '', e.ifsc || '', Math.round(c.net), 'NEFT', `Salary ${ym}`]);
  csvDownload(`${co.prefix}-NEFT-${ym}.csv`, ['Code', 'Beneficiary', 'Bank', 'AccountNo', 'IFSC', 'Amount_INR', 'Mode', 'Narration'], rows);
}

function exportPayrollRegisterCsv(coId, ym) {
  const co = getCo(coId);
  const rows = co.emps.filter(e => e.status !== 'Exited').map(e => {
    const c = calcEmployeePayroll(co, e, ym);
    return [e.code, e.name, empDeptName(co, e), c.pd, c.lop, c.basic, c.da, c.hra, c.conv, c.spec, c.medical, c.hostel, c.otherAllow, c.overtime, c.arrears, c.bonus, c.customEarn, c.reimb, c.gross, c.pf, c.esic, c.pt, c.tds, c.loanEmi || 0, c.customDed, c.ded, c.net, c.erPf, c.erEsic, c.monthlyCtc, c.frozen ? 'Held' : 'Payable'];
  });
  csvDownload(`${co.prefix}-payroll-register-${ym}.csv`, ['Code', 'Name', 'Dept', 'PaidDays', 'LOP', 'Basic', 'DA', 'HRA', 'Conveyance', 'Special', 'Medical', 'Hostel', 'Other', 'Overtime', 'Arrears', 'Bonus', 'CustomEarn', 'Reimb', 'Gross', 'PF', 'ESIC', 'PT', 'TDS', 'LoanEMI', 'CustomDed', 'TotalDed', 'NetPay', 'EmployerPF', 'EmployerESIC', 'MonthlyCTC', 'Status'], rows);
}

/* Company Statutory Payroll Settings (reused in Super Admin Detail too!) */
function payrollSettingsHtml(co) {
  const s = co.settings;
  const canEdit = canPerm('editCompany', co) || canPerm('approvePayroll', co) || isSA();
  return `<div class="card">
    <div class="card-hd"><h3>Statutory & Payroll Rules — ${esc(co.name)}</h3>${canEdit ? `<button class="b pri sm" onclick="savePayrollSettings('${co.id}')">Save Settings</button>` : ''}</div>
    <div class="fg">
      <label class="lb">Employee PF Rate (%)<input id="ps_pfr" type="number" step="0.1" value="${s.pfRate ?? 12}"></label>
      <label class="lb">Employer PF Rate (%)<input id="ps_pfer" type="number" step="0.1" value="${s.pfErRate ?? 12}"></label>
      <label class="lb">PF Wage Ceiling (₹)<input id="ps_pfc" type="number" value="${s.pfCap ?? 15000}"></label>
      <label class="lb">ESIC Employee Rate (%)<input id="ps_esr" type="number" step="0.05" value="${s.esicEmpRate ?? 0.75}"></label>
      <label class="lb">ESIC Employer Rate (%)<input id="ps_eser" type="number" step="0.05" value="${s.esicErRate ?? 3.25}"></label>
      <label class="lb">ESIC Gross Ceiling (₹)<input id="ps_est" type="number" value="${s.esicThreshold ?? 21000}"></label>
      <label class="lb">Default Professional Tax (₹)<input id="ps_pt" type="number" value="${s.ptDefault ?? 200}"></label>
      <label class="lb">PT Gross Threshold (₹)<input id="ps_ptt" type="number" value="${s.ptThreshold ?? 15000}"></label>
      <label class="lb">Salary Pay Day of Month<input id="ps_pd" type="number" min="1" max="31" value="${s.payDayOfMonth ?? 1}"></label>
    </div>
    <div class="row mt12">
      <label class="perm-item"><input type="checkbox" id="ps_cap" ${s.pfApplyCap !== false ? 'checked' : ''}><span>Apply PF wage ceiling by default</span></label>
      <label class="perm-item"><input type="checkbox" id="ps_lop" ${s.autoLopFromAtt !== false ? 'checked' : ''}><span>Auto-calculate LOP from Attendance Muster</span></label>
    </div>
  </div>`;
}
function savePayrollSettings(coId) {
  const co = getCo(coId); if (!co) return;
  const g = id => Number(document.getElementById(id)?.value || 0);
  Object.assign(co.settings, {
    pfRate: g('ps_pfr'), pfErRate: g('ps_pfer'), pfCap: g('ps_pfc'),
    esicEmpRate: g('ps_esr'), esicErRate: g('ps_eser'), esicThreshold: g('ps_est'),
    ptDefault: g('ps_pt'), ptThreshold: g('ps_ptt'), payDayOfMonth: Math.max(1, Math.min(31, g('ps_pd'))),
    pfApplyCap: !!document.getElementById('ps_cap')?.checked,
    autoLopFromAtt: !!document.getElementById('ps_lop')?.checked
  });
  addCoAudit(co, 'Payroll Settings Updated', 'Statutory rates updated');
  saveDB(); toast('Payroll settings saved', 'ok'); render();
}

/* Classic Old-School Formal A4 Payslip — Strictly Uses Onboarded Company Branding */
let _psOpts = { showLogo: true, showWm: true, showCtc: true, showLeave: true, showSigSpace: false, showSig: true };

function openPayslip(coId, empId, ym, zoom = 'fit') {
  const co = getCo(coId); const e = getEmp(co, empId); if (!co || !e) return;
  const me = curEmp();
  if (me && me.id === e.id && !canPerm('viewSal', co) && !isSA() && typeof checkRestriction === 'function' && checkRestriction(me, 'viewPayslip', 'Payslip access')) return;
  flashTopLoader(200);
  const c = calcEmployeePayroll(co, e, ym);
  const run = co.payrollRuns?.[ym];
  const s = e.salary || {};
  const last = daysIn(ym);
  const payMonthUpper = monthLabel(ym).toUpperCase();
  const addr = [co.addr, co.city, co.state, co.pin, co.country].filter(Boolean).join(', ');
  const contact = [co.phone && 'Tel: ' + co.phone, co.mobile && 'Mob: ' + co.mobile, co.email && 'Email: ' + co.email].filter(Boolean).join('  |  ');
  const statLine = [
    co.cin && `CIN: ${co.cin}`,
    co.gstin && `GSTIN: ${co.gstin}`,
    co.pan && `PAN: ${co.pan}`,
    co.tan && `TAN: ${co.tan}`,
    co.pfCode && `PF Code: ${co.pfCode}`,
    co.esicCode && `ESIC Code: ${co.esicCode}`
  ].filter(Boolean).join('  |  ');

  // Full-month entitlement ("Rate") vs prorated earned ("Amount") — classic Indian payroll ledger
  const fullBasic = Number(c.fullBasic ?? s.basic ?? 0);
  const fullDa = Math.round(s.daMode === 'flat' ? Number(s.daFlat || 0) : fullBasic * ((Number(s.daPct) || 0) / 100));
  const fullHra = Math.round(s.hraMode === 'flat' ? Number(s.hraFlat || 0) : fullBasic * ((Number(s.hraPct) || 0) / 100));
  const ov = run?.overrides?.[e.id] || {};
  const rBasic = ov.basic !== undefined && ov.basic !== '' ? Number(ov.basic) : fullBasic;
  const rDa = ov.da !== undefined && ov.da !== '' ? Number(ov.da) : fullDa;
  const rHra = ov.hra !== undefined && ov.hra !== '' ? Number(ov.hra) : fullHra;
  const rConv = ov.conv !== undefined && ov.conv !== '' ? Number(ov.conv) : Number(s.conv || 0);
  const rSpec = ov.spec !== undefined && ov.spec !== '' ? Number(ov.spec) : Number(s.spec || 0);
  const rMed = ov.medical !== undefined && ov.medical !== '' ? Number(ov.medical) : Number(s.medical || 0);
  const rHost = ov.hostel !== undefined && ov.hostel !== '' ? Number(ov.hostel) : Number(s.hostel || 0);
  const rOther = ov.otherAllow !== undefined && ov.otherAllow !== '' ? Number(ov.otherAllow) : Number(s.otherAllow || 0);

  const earnings = [
    ['Basic Salary', rBasic, c.basic, true],
    ['Dearness Allowance (DA)', rDa, c.da, rDa > 0 || c.da > 0],
    ['House Rent Allowance (HRA)', rHra, c.hra, rHra > 0 || c.hra > 0],
    ['Conveyance Allowance', rConv, c.conv, rConv > 0 || c.conv > 0],
    ['Special Allowance', rSpec, c.spec, rSpec > 0 || c.spec > 0],
    ['Medical Allowance', rMed, c.medical, rMed > 0 || c.medical > 0],
    ['Hostel Allowance', rHost, c.hostel, rHost > 0 || c.hostel > 0],
    ['Other Allowance', rOther, c.otherAllow, rOther > 0 || c.otherAllow > 0],
    ['Overtime Wages', null, c.overtime, c.overtime > 0],
    ['Arrears', null, c.arrears, c.arrears > 0],
    ['Performance Bonus / Ex-Gratia', null, c.bonus, c.bonus > 0],
    ['Other Earnings / Variable', null, c.customEarn, c.customEarn > 0],
    ['Expense Reimbursement', null, c.reimb, c.reimb > 0]
  ].filter(r => r[3]);

  const deductions = [
    [`Provident Fund (${co.settings.pfRate}%)`, c.pf, true],
    [`ESIC Contribution (${co.settings.esicEmpRate}%)`, c.esic, c.esic > 0],
    ['Professional Tax (PT)', c.pt, true],
    ['Income Tax / TDS', c.tds, c.tds > 0],
    ['Staff Loan / EMI Recovery', c.loanEmi || 0, (c.loanEmi || 0) > 0],
    ['Other Deductions / Recoveries', c.customDed, c.customDed > 0]
  ].filter(r => r[2]);

  const maxRows = Math.max(earnings.length, deductions.length, 6);
  let tableRows = '';
  for (let i = 0; i < maxRows; i++) {
    const er = earnings[i], de = deductions[i];
    tableRows += `<tr>
      <td>${er ? esc(er[0]) : '&nbsp;'}</td>
      <td class="num">${er ? (er[1] !== null ? fmt(er[1]) : '—') : ''}</td>
      <td class="num">${er ? fmt(er[2]) : ''}</td>
      <td>${de ? esc(de[0]) : ''}</td>
      <td class="num">${de ? fmt(de[1]) : ''}</td>
    </tr>`;
  }

  const paidPols = co.leavePolicies.filter(p => p.code !== 'LOP' && p.active !== false);
  const att = monthlyMuster(co, e.id, ym);
  const woHol = (att.WO || 0) + (att.HOL || 0);
  const slipNo = `PS/${co.prefix}/${ym.replace('-', '')}/${e.code.split('-').pop()}`;
  const payDate = run?.disbursedAt ? run.disbursedAt.split(',')[0] : `${pad2(co.settings.payDayOfMonth || 1)} ${monthLabel(shiftM(ym, 1))}`;
  const statusLabel = c.frozen ? 'HELD / FROZEN' : (run?.status ? run.status.toUpperCase() : 'PROVISIONAL / DRAFT');
  const k = zoom === 'full' ? 1 : Math.min(1, (window.innerWidth - 56) / 794);
  const wordsTxt = c.frozen ? 'Payment currently kept on hold pending clearance.' : `Rupees ${numWords(c.net).replace(/\s*Rupees\s*Only$/i, '')} Only`;

  const pairRow = (l1, v1, l2, v2) => `<tr><td class="lbl">${esc(l1)}</td><td class="val">${esc(v1) || '—'}</td><td class="lbl">${esc(l2)}</td><td class="val">${esc(v2) || '—'}</td></tr>`;

  const reOpen = () => { closeM(); openPayslip(coId, empId, ym, zoom); };

  const mk = modal(`<div class="a4bar mb12">
    <div class="row" style="gap:6px">
      <input type="month" value="${ym}" onchange="closeM();openPayslip('${co.id}','${e.id}',this.value||'${ym}','${zoom}')">
      <button class="b g sm" onclick="closeM();openPayslip('${co.id}','${e.id}','${ym}','${zoom === 'full' ? 'fit' : 'full'}')">${zoom === 'full' ? 'Fit to Screen' : 'Actual Size'}</button>
    </div>
    <div class="a4opts">
      <label><input type="checkbox" id="po_logo" ${_psOpts.showLogo ? 'checked' : ''}> Company Logo</label>
      ${(co.watermarkImg || co.logo) ? `<label><input type="checkbox" id="po_wm" ${_psOpts.showWm && co.settings?.docWatermark !== false ? 'checked' : ''}> Watermark</label>` : ''}
      <label><input type="checkbox" id="po_ctc" ${_psOpts.showCtc ? 'checked' : ''}> Employer CTC</label>
      <label><input type="checkbox" id="po_lv" ${_psOpts.showLeave ? 'checked' : ''}> Leave Balance</label>
      <label><input type="checkbox" id="po_sigspace" ${_psOpts.showSigSpace ? 'checked' : ''}> Signature Space</label>
      ${_psOpts.showSigSpace && co.signatureImg ? `<label><input type="checkbox" id="po_sig" ${_psOpts.showSig ? 'checked' : ''}> Signature PNG</label>` : ''}
    </div>
    <div class="row" style="gap:6px">
      <button class="b pri sm" onclick="window.print()">Print / Save PDF</button>
      <button class="b g sm" onclick="closeM()">Close</button>
    </div>
  </div>
  <div class="a4wrap" style="width:${794 * k}px;height:${1123 * k}px">
    <div class="slip a4" style="transform:scale(${k})">
      <div class="ps-outer">
        <div class="ps-inner">
          ${(_psOpts.showWm && co.settings?.docWatermark !== false && (co.watermarkImg || co.logo)) ? `<img src="${co.watermarkImg || co.logo}" alt="" aria-hidden="true" class="ps-wm" style="opacity:${Math.min(0.18, Math.max(0.02, (Number(co.settings?.watermarkOpacity) || 6) / 100)).toFixed(2)}">` : ''}
          <div class="ps-head">
            ${_psOpts.showLogo ? `<div class="ps-logo-slot ${co.logo ? '' : 'empty'}">
              ${co.logo ? `<img src="${co.logo}" alt="${esc(co.name)} logo">` : 'Company<br>Logo'}
            </div>` : '<div aria-hidden="true"></div>'}
            <div class="ps-co-block">
              <div class="ps-co-name">${esc(co.legal || co.name)}</div>
              ${addr ? `<div class="ps-co-addr">${esc(addr)}</div>` : ''}
              ${contact ? `<div class="ps-co-addr">${esc(contact)}</div>` : ''}
              ${statLine ? `<div class="ps-co-stat">${esc(statLine)}</div>` : ''}
            </div>
            <div style="text-align:right;font-size:9.8px;color:#222;line-height:1.4">
              <div><b>CONFIDENTIAL</b></div>
              <div>Form: Salary Slip</div>
              <div>Status: <b>${esc(statusLabel)}</b></div>
            </div>
          </div>

          <div class="ps-title-bar">
            <h1>PAY SLIP FOR THE MONTH OF ${esc(payMonthUpper)}</h1>
          </div>
          <div class="ps-meta-strip">
            <span><b>Pay Slip No.:</b> ${esc(slipNo)}</span>
            <span><b>Pay Period:</b> ${dateLabel(ym + '-01')} to ${dateLabel(ym + '-' + pad2(last))}</span>
            <span><b>Pay Date:</b> ${esc(payDate)}</span>
            <span><b>Currency:</b> INR (&#8377;)</span>
          </div>

          <table class="sec-gap">
            <tbody>
              ${pairRow('Employee Code', e.code, 'Employee Name', e.name)}
              ${pairRow('Designation', e.des, 'Department', `${empDeptName(co, e)}${empSubDeptName(co, e) !== '—' ? ' / ' + empSubDeptName(co, e) : ''}`)}
              ${pairRow('Date of Joining', dateLabel(e.doj), 'Shift Code', getShift(co, e.shiftId)?.code || '—')}
              ${pairRow('PAN Number', e.pan, 'UAN / PF Account No.', e.uan)}
              ${pairRow('ESIC Number', e.esicNo, 'Employment Status', e.status)}
              ${pairRow('Bank Name', e.bankName, 'Bank A/C & IFSC', [e.bank, e.ifsc].filter(Boolean).join(' / '))}
              ${pairRow('Payment Mode', 'NEFT / Bank Transfer', 'Work Location', [co.city, co.state].filter(Boolean).join(', '))}
            </tbody>
          </table>

          <table class="sec-gap">
            <thead>
              <tr>
                <th class="ctr">Month Days</th>
                <th class="ctr">Days Present</th>
                <th class="ctr">Paid Leave</th>
                <th class="ctr">WO / Holidays</th>
                <th class="ctr">LOP Days</th>
                <th class="ctr">Payable Days</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="ctr"><b>${last}</b></td>
                <td class="ctr">${c.present}</td>
                <td class="ctr">${c.leaveDays}</td>
                <td class="ctr">${woHol}</td>
                <td class="ctr">${c.lop}</td>
                <td class="ctr"><b>${c.pd}</b></td>
              </tr>
            </tbody>
          </table>

          <table class="sec-gap">
            <colgroup>
              <col style="width:30%">
              <col style="width:13%">
              <col style="width:14%">
              <col style="width:28%">
              <col style="width:15%">
            </colgroup>
            <thead>
              <tr>
                <th>Particulars (Earnings)</th>
                <th style="text-align:right">Rate (&#8377;)</th>
                <th style="text-align:right">Amount (&#8377;)</th>
                <th>Particulars (Deductions)</th>
                <th style="text-align:right">Amount (&#8377;)</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
              <tr class="tot-row">
                <td colspan="2">TOTAL EARNINGS (A)</td>
                <td class="num">${fmt(c.gross)}</td>
                <td>TOTAL DEDUCTIONS (B)</td>
                <td class="num">${fmt(c.ded)}</td>
              </tr>
            </tbody>
          </table>

          <div class="ps-net-box">
            <div class="ps-net-l">
              <div class="t1">Net Salary Payable (A &minus; B)</div>
              <div class="t2"><b>In Words:</b> ${esc(wordsTxt)}</div>
            </div>
            <div class="ps-net-r">${c.frozen ? 'HELD' : '&#8377; ' + fmt(c.net)}</div>
          </div>

          ${_psOpts.showCtc ? `<table class="sec-gap">
            <thead>
              <tr>
                <th colspan="4">Employer Statutory Contributions (For Information Only &mdash; Not Deducted From Gross)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="lbl" style="width:25%">Employer PF (${co.settings.pfErRate}%)</td>
                <td class="num" style="width:25%">&#8377; ${fmt(c.erPf)}</td>
                <td class="lbl" style="width:25%">Employer ESIC (${co.settings.esicErRate}%)</td>
                <td class="num" style="width:25%">&#8377; ${fmt(c.erEsic)}</td>
              </tr>
              <tr>
                <td class="lbl">Gross Earnings (A)</td>
                <td class="num">&#8377; ${fmt(c.gross)}</td>
                <td class="lbl"><b>Total Monthly CTC</b></td>
                <td class="num"><b>&#8377; ${fmt(c.monthlyCtc)}</b></td>
              </tr>
            </tbody>
          </table>` : ''}

          ${_psOpts.showLeave && paidPols.length ? `<table class="sec-gap">
            <thead>
              <tr>
                <th>Leave Type</th>
                <th class="ctr">Opening</th>
                <th class="ctr">Accrued</th>
                <th class="ctr">Adjusted</th>
                <th class="ctr">Availed</th>
                <th class="ctr">Closing Balance</th>
              </tr>
            </thead>
            <tbody>
              ${paidPols.map(p => {
                const b = getLeaveBalanceObj(co, e.id, p.code);
                return `<tr><td>${esc(p.name)} (${esc(p.code)})</td><td class="ctr">${b.open}</td><td class="ctr">${b.acc}</td><td class="ctr">${b.adj || 0}</td><td class="ctr">${b.used}</td><td class="ctr"><b>${b.closing}</b></td></tr>`;
              }).join('')}
            </tbody>
          </table>` : ''}

          ${c.remarks ? `<div class="ps-note"><b>Payroll Remarks:</b> ${esc(c.remarks)}</div>` : ''}
          ${c.fromSnapshot ? `<div class="ps-note"><b>Record Integrity:</b> Issued from finalized &amp; locked payroll snapshot for ${monthLabel(ym)}.</div>` : ''}

          <div class="ps-foot${_psOpts.showSigSpace ? '' : ' no-sig'}">
            <div class="ps-decl">
              <b>Note / Declaration:</b><br>
              1. This pay slip is issued by <b>${esc(co.legal || co.name)}</b> and is strictly confidential.<br>
              2. Any discrepancy in earnings, deductions, attendance, or bank details must be brought to the notice of the HR / Accounts Department in writing within 7 working days of receipt.<br>
              3. Statutory deductions (PF, ESIC, PT, TDS) are governed by applicable regulations.<br>
              <span style="display:inline-block;margin-top:6px;color:#444">Printed / Generated on: ${nowStamp()}</span>
            </div>
            ${_psOpts.showSigSpace ? `<div class="ps-sig-box">
              <div class="ps-sig-top">For ${esc(co.name)}</div>
              <div class="ps-sig-slot">
                ${_psOpts.showSig && co.signatureImg ? `<img src="${co.signatureImg}" alt="Authorised Signatory">` : ''}
              </div>
              <div class="ps-sig-line">Authorised Signatory</div>
              <div style="font-size:8.8px;color:#444;margin-top:2px">Accounts &amp; Payroll Department</div>
            </div>` : ''}
          </div>
          ${!_psOpts.showSigSpace ? `<div class="ps-comp-gen">This is a computer-generated pay slip and does not require a signature.</div>` : ''}

          <div class="ps-bottom-bar">
            <span>${esc(co.legal || co.name)} &mdash; Salary Slip (${esc(slipNo)})</span>
            <span>Private &amp; Confidential &mdash; Employee Copy</span>
          </div>
        </div>
      </div>
    </div>
  </div>`);

  mk.querySelector('#po_logo')?.addEventListener('change', ev => { _psOpts.showLogo = ev.target.checked; reOpen(); });
  mk.querySelector('#po_wm')?.addEventListener('change', ev => { _psOpts.showWm = ev.target.checked; reOpen(); });
  mk.querySelector('#po_ctc')?.addEventListener('change', ev => { _psOpts.showCtc = ev.target.checked; reOpen(); });
  mk.querySelector('#po_lv')?.addEventListener('change', ev => { _psOpts.showLeave = ev.target.checked; reOpen(); });
  mk.querySelector('#po_sigspace')?.addEventListener('change', ev => { _psOpts.showSigSpace = ev.target.checked; reOpen(); });
  mk.querySelector('#po_sig')?.addEventListener('change', ev => { _psOpts.showSig = ev.target.checked; reOpen(); });

  const md = mk.querySelector('.modal');
  md.style.width = 'fit-content';
  md.style.maxWidth = '100%';
  md.style.padding = '12px';
}

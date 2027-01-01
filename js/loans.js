/* ===== Arctic HRMS — Company Staff Loans (Accounts Department) & Payroll EMI Sync ===== */
'use strict';

let loanSubTab = 'my', loanStatusFilter = 'ALL', loanSearchQ = '';

const LOAN_STATUSES = [
  'Pending GM Review',
  'Pending Sanction',
  'Accepted',
  'Limit Sanctioned',
  'Pending Disbursement',
  'Disbursement Completed',
  'Closed',
  'Rejected',
  'Withdrawn'
];

const LOAN_TYPES = [
  'Salary Advance',
  'Emergency / Medical',
  'Personal Loan',
  'Education Loan',
  'Housing / Rent Deposit',
  'Vehicle Loan',
  'Festival Advance',
  'Other'
];

function loanPillClass(st) {
  if (['Disbursement Completed', 'Accepted', 'Closed'].includes(st)) return 'ok';
  if (['Limit Sanctioned'].includes(st)) return 'info';
  if (['Pending GM Review', 'Pending Sanction', 'Pending Disbursement'].includes(st)) return 'warn';
  if (['Rejected', 'Withdrawn'].includes(st)) return 'bad';
  return 'mu';
}

function loanStatusIcon(st) {
  if (['Disbursement Completed', 'Accepted', 'Closed'].includes(st)) return ic('checkCircle');
  if (['Rejected', 'Withdrawn'].includes(st)) return ic('xCircle');
  if (st === 'Limit Sanctioned') return ic('award');
  return ic('clock');
}

function isAccountsDeptMember(co = curCo()) {
  if (!co) return false;
  const u = curUser();
  if (u && u.deptId) {
    const d = getDept(co, u.deptId);
    if (d && /\b(account|accounts|finance|payroll|treasury)\b/i.test(`${d.name} ${d.code}`)) return true;
  }
  const e = curEmp();
  if (e && e.deptId) {
    const d = getDept(co, e.deptId);
    if (d && /\b(account|accounts|finance|payroll|treasury)\b/i.test(`${d.name} ${d.code}`)) return true;
  }
  return false;
}

function canManageLoans(co = curCo()) {
  if (!co) return false;
  const rk = currentRoleKey();
  if (rk === 'fin') return true;
  if (isAccountsDeptMember(co)) return true;
  const u = curUser();
  if (u && u.permOverrides && typeof u.permOverrides.manageLoans === 'boolean') return u.permOverrides.manageLoans;
  const e = curEmp();
  if (e && e.permOverrides && typeof e.permOverrides.manageLoans === 'boolean') return e.permOverrides.manageLoans;
  return false;
}

function canRecommendLoan() {
  return false;
}

function getLoanById(co, loanId) {
  return (co?.loans || []).find(l => l.id === loanId) || null;
}

function monthsBetween(fromIso, toIso = todayLocal()) {
  if (!fromIso) return 0;
  const a = parseLocalDate(fromIso);
  const b = parseLocalDate(toIso);
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) m -= 1;
  return Math.max(0, m);
}

function calcLoanEmi(principal, annualPct, tenureMonths) {
  const P = Math.max(0, Number(principal) || 0);
  const n = Math.max(1, Math.round(Number(tenureMonths) || 1));
  const rate = Math.max(0, Number(annualPct) || 0);
  if (P === 0) return { emi: 0, totalPayable: 0, totalInterest: 0 };
  if (rate === 0) {
    const emi = Math.ceil(P / n);
    return { emi, totalPayable: P, totalInterest: 0 };
  }
  const r = rate / 12 / 100;
  const factor = Math.pow(1 + r, n);
  const emi = Math.round((P * r * factor) / (factor - 1));
  const totalPayable = emi * n;
  return { emi, totalPayable, totalInterest: Math.max(0, totalPayable - P) };
}

function getEmpLoanExposure(co, empId, excludeLoanId = null) {
  const loans = (co?.loans || []).filter(l => l.empId === empId && l.id !== excludeLoanId);
  const active = loans.filter(l => l.status === 'Disbursement Completed' && (Number(l.remainingBalance) || 0) > 0);
  const pending = loans.filter(l => ['Pending GM Review', 'Pending Sanction', 'Accepted', 'Limit Sanctioned', 'Pending Disbursement'].includes(l.status));
  const outstanding = active.reduce((s, l) => s + Math.max(0, Number(l.remainingBalance) || 0), 0);
  const activeEmi = active.reduce((s, l) => s + (l.paused ? 0 : Math.min(Number(l.emi) || 0, Number(l.remainingBalance) || 0)), 0);
  return { activeCount: active.length, pendingCount: pending.length, outstanding, activeEmi };
}

function getActiveLoanEmiForEmp(co, empId, ym) {
  const loans = (co?.loans || []).filter(l =>
    l.empId === empId &&
    l.status === 'Disbursement Completed' &&
    !l.paused &&
    (Number(l.remainingBalance) || 0) > 0 &&
    (!l.emiStartMonth || l.emiStartMonth <= ym)
  );
  // Prevent double-deduction if payroll already logged this month on an unlocked view
  return loans.reduce((sum, l) => {
    const alreadyInMonth = (l.repayments || []).some(r => r.ym === ym && r.source === 'Payroll');
    if (alreadyInMonth) return sum;
    return sum + Math.min(Number(l.emi) || 0, Number(l.remainingBalance) || 0);
  }, 0);
}

/* Simple professional loan policy — deterministic post/pay-scale caps, zero credit score */
function getEmpMonthlyGross(co, emp) {
  if (!emp) return 0;
  const s = emp.salary || {};
  const parts = [s.basic, s.da, s.hra, s.conv, s.spec, s.medical, s.hostel, s.otherAllow];
  const fixedSum = parts.reduce((a, v) => a + (Number(v) || 0), 0);
  if (fixedSum > 0) return Math.round(fixedSum);
  if (co && typeof calcEmployeePayroll === 'function') {
    try {
      const c = calcEmployeePayroll(co, emp, monthLocal(), {});
      if (Number(c?.gross) > 0) return Math.round(Number(c.gross));
    } catch (e) {}
  }
  return Math.round(Number(s.basic) || 0);
}

function getLoanGradeRules(co) {
  const cfg = co?.loanConfig || {};
  if (Array.isArray(cfg.gradeRules) && cfg.gradeRules.length) return cfg.gradeRules;
  return typeof defaultLoanGradeRules === 'function' ? defaultLoanGradeRules() : [];
}

function matchEmpLoanRule(co, emp, gross) {
  const rules = getLoanGradeRules(co);
  if (!rules.length) {
    const cfg = co?.loanConfig || {};
    return {
      id: 'fallback', code: 'STD', post: 'Standard Staff',
      minGross: 0, maxGross: 99999999,
      maxGrossMultiple: Number(cfg.maxSalaryMultiple) || 2,
      maxSanctionPct: 75,
      maxTenureMonths: Number(cfg.maxTenureMonths) || 12,
      maxEmiPct: Number(cfg.maxEmiPctOfNet) || 35,
      minServiceMonths: Number(cfg.minServiceMonths ?? 6)
    };
  }
  if (emp?.grade) {
    const byCode = rules.find(r => String(r.code).toUpperCase() === String(emp.grade).toUpperCase());
    if (byCode) return byCode;
  }
  const roleTxt = `${emp?.role || ''} ${emp?.des || ''}`.toLowerCase();
  const findByCode = code => rules.find(r => String(r.code).toUpperCase() === code);
  if (/\b(general manager|upper authority|director|vice president|vp|ceo|cfo|hod|chief|medical superintendent)\b/.test(roleTxt) && findByCode('L5')) {
    return findByCode('L5');
  }
  if (/\b(senior manager|sr\.?\s*manager|manager)\b/.test(roleTxt) && findByCode('L4')) {
    return findByCode('L4');
  }
  if (/\b(supervisor|team lead|coordinator|in-?charge|sr\.?\s*officer|senior officer)\b/.test(roleTxt) && findByCode('L3')) {
    return findByCode('L3');
  }
  if (/\b(senior executive|sr\.?\s*executive|officer|analyst|accountant)\b/.test(roleTxt) && findByCode('L2')) {
    return findByCode('L2');
  }
  const sorted = rules.slice().sort((a, b) => (Number(a.maxGross) || 0) - (Number(b.maxGross) || 0));
  const byBand = sorted.find(r => gross >= (Number(r.minGross) || 0) && gross <= (Number(r.maxGross) || 99999999));
  return byBand || sorted[sorted.length - 1];
}

function getEmpLoanEligibility(co, emp) {
  const cfg = co?.loanConfig || (typeof defaultLoanConfig === 'function' ? defaultLoanConfig() : {});
  const gross = getEmpMonthlyGross(co, emp);
  const rule = matchEmpLoanRule(co, emp, gross);
  const serviceMonths = emp?.doj ? monthsBetween(emp.doj, todayLocal()) : 0;
  const minServiceMonths = Math.max(0, Number(rule.minServiceMonths ?? cfg.minServiceMonths ?? 6));
  const blockProb = cfg.blockProbation !== false;
  const isProbStatus = emp?.status === 'Probation';
  const underMinService = serviceMonths < minServiceMonths;
  const isProbation = isProbStatus || underMinService;
  const eligible = !blockProb ? true : !isProbation;
  const maxGrossMultiple = Math.max(0.5, Number(rule.maxGrossMultiple) || 2);
  const maxSanctionPct = Math.min(100, Math.max(10, Number(rule.maxSanctionPct) || 75));
  const maxEligibleAmount = Math.round(gross * maxGrossMultiple);
  const maxSanctionedAmount = Math.round((maxEligibleAmount * maxSanctionPct) / 100);
  const maxTenure = Math.max(1, Number(rule.maxTenureMonths) || Number(cfg.maxTenureMonths) || 12);
  const maxEmiPct = Math.min(80, Math.max(5, Number(rule.maxEmiPct) || Number(cfg.maxEmiPctOfNet) || 35));
  const maxMonthlyEmi = Math.round((gross * maxEmiPct) / 100);
  const fmtMo = n => `${n} month${n === 1 ? '' : 's'}`;
  const reason = isProbStatus
    ? `Currently on probation. A minimum of ${fmtMo(minServiceMonths)} of confirmed service is required.`
    : underMinService
      ? `${serviceMonths === 0 ? 'Less than 1 month' : fmtMo(serviceMonths)} of service completed; a minimum of ${fmtMo(minServiceMonths)} is required.`
      : '';
  return {
    rule, gross, serviceMonths, minServiceMonths,
    isProbation, isProbStatus, underMinService, blockProb, eligible, reason,
    maxGrossMultiple, maxSanctionPct, maxEligibleAmount, maxSanctionedAmount,
    maxTenure, maxEmiPct, maxMonthlyEmi
  };
}

function loanPolicyNoticeHtml(co, emp = null) {
  const cfg = co?.loanConfig || {};
  const minMo = Math.max(0, Number(cfg.minServiceMonths ?? 6));
  if (emp) {
    const el = getEmpLoanEligibility(co, emp);
    if (!el.eligible) {
      return `<div class="policy-desc mb12">
        <div class="policy-desc-hd"><span class="policy-desc-title">Eligibility &amp; Terms</span><span class="pill mu">Pending Eligibility</span></div>
        <div>Staff loans are available to confirmed employees who have completed at least <b>${el.minServiceMonths} months</b> of continuous service. Limits and repayment tenure follow the pay scale schedule below.</div>
        <div class="policy-desc-meta">${esc(el.reason)}</div>
      </div>`;
    }
    return `<div class="policy-desc mb12">
      <div class="policy-desc-hd"><span class="policy-desc-title">Eligibility &amp; Terms</span><span class="pill ok">Eligible</span></div>
      <div>Staff loans are available to confirmed employees with at least <b>${minMo} months</b> of continuous service. Limits and repayment tenure follow the pay scale schedule below.</div>
      <div class="policy-desc-meta">Current band: <b>${esc(el.rule.code)} — ${esc(el.rule.post)}</b> (Gross ${inr(el.gross)}/mo) &middot; Max eligible ${inr(el.maxEligibleAmount)} (${el.maxGrossMultiple}&times; gross) &middot; Max sanction ${inr(el.maxSanctionedAmount)} (${el.maxSanctionPct}%) &middot; Tenure up to ${el.maxTenure} mo.</div>
    </div>`;
  }
  return `<div class="policy-desc mb12">
    <div class="policy-desc-hd"><span class="policy-desc-title">Eligibility &amp; Terms</span></div>
    <div>Staff loans require confirmed employment status and at least <b>${minMo} months</b> of continuous service. Maximum loan amount, sanction cap, and repayment tenure are governed by the pay scale rules configured below.</div>
  </div>`;
}

function loanEligibilityTableHtml(co, emp = null) {
  const rules = getLoanGradeRules(co);
  const myCode = emp ? getEmpLoanEligibility(co, emp).rule.code : '';
  return `<div class="card flush mb16">
    <div class="card-hd" style="padding:14px 18px 0">
      <div><h3>Post &amp; Pay Scale Loan Eligibility</h3><div class="mu sm-t">Standard limits by designation / pay scale level (applies after ${Number(co?.loanConfig?.minServiceMonths ?? 6)} months confirmed service)</div></div>
    </div>
    <div class="tw mt12"><table class="compact">
      <thead><tr><th>Level</th><th>Post / Designation</th><th>Monthly Gross Band</th><th class="n">Max Loan</th><th class="n">Max Sanctioned</th><th class="n">Max Tenure</th><th class="n">EMI Cap</th><th class="n">Min Service</th></tr></thead>
      <tbody>${rules.map(r => {
        const isMe = myCode && String(r.code).toUpperCase() === String(myCode).toUpperCase();
        const bandTxt = Number(r.maxGross) >= 9999999 ? `Above ${inr(Math.max(0, Number(r.minGross) - 1))}` : `${inr(r.minGross || 0)} – ${inr(r.maxGross)}`;
        return `<tr style="${isMe ? 'background:var(--blue-soft)' : ''}">
          <td><span class="code-tag">${esc(r.code)}</span>${isMe ? ' <span class="tag">You</span>' : ''}</td>
          <td><b>${esc(r.post)}</b></td>
          <td class="mono xs-t">${bandTxt}</td>
          <td class="n"><b>${r.maxGrossMultiple}&times;</b> gross</td>
          <td class="n"><b>${r.maxSanctionPct}%</b></td>
          <td class="n">${r.maxTenureMonths} mo</td>
          <td class="n">${r.maxEmiPct}%</td>
          <td class="n">${r.minServiceMonths ?? 6} mo</td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>
  </div>`;
}

/* Main View Router — Clean "My Loans" vs Accounts Department Management */
function loansV() {
  const co = curCo(); if (!co) return '';
  co.loans = co.loans || [];
  co.loanConfig = { ...defaultLoanConfig(), ...(co.loanConfig || {}) };
  const me = curEmp();
  const isAcct = canManageLoans(co);

  // Non-Accounts department user with no linked employee profile: strictly restricted
  if (!isAcct && !me) {
    return `<div class="top"><div><h2>Staff Loans</h2><div class="sub">Restricted module</div></div></div>
    <div class="card"><div class="empty">${ic('shield', 'i lg')}<div><b>Restricted to Accounts Department</b><p>Staff loan review, sanction, disbursement, and ledger access are visible only to Accounts / Finance department users.</p></div></div></div>`;
  }

  // Validate active subtab
  const validTabs = [
    ...(me ? ['my'] : []),
    ...(isAcct ? ['queue', 'ledger', 'policy'] : [])
  ];
  if (!validTabs.includes(loanSubTab)) loanSubTab = isAcct && !me ? 'queue' : (me ? 'my' : 'queue');

  // Simple pure Employee portal (no tabs, single employee only!)
  if (me && !isAcct) {
    return `<div class="top">
      <div><h2>My Loans</h2><div class="sub">Apply for a staff loan and track your application status</div></div>
      <button class="b pri" onclick="openApplyLoanModal('${co.id}','${me.id}',true)">${ic('plus')} Apply for Loan</button>
    </div>
    ${myLoansHtml(co, me)}`;
  }

  // Accounts / Finance Department Portal
  const scopedLoans = co.loans;
  const pendSanc = scopedLoans.filter(l => ['Pending GM Review', 'Pending Sanction', 'Accepted'].includes(l.status)).length;
  const pendDisb = scopedLoans.filter(l => ['Limit Sanctioned', 'Pending Disbursement'].includes(l.status)).length;
  const activeLoans = scopedLoans.filter(l => l.status === 'Disbursement Completed' && (Number(l.remainingBalance) || 0) > 0);
  const totDisbursed = scopedLoans.filter(l => ['Disbursement Completed', 'Closed'].includes(l.status)).reduce((s, l) => s + (Number(l.disbursedAmount || l.sanctionedAmount) || 0), 0);
  const totOutstanding = activeLoans.reduce((s, l) => s + (Number(l.remainingBalance) || 0), 0);

  const tabs = [
    ...(me ? [['my', 'My Loans', 'usr']] : []),
    ['queue', `Loan Requests (${pendSanc + pendDisb})`, 'loan'],
    ['ledger', `EMI Ledger (${activeLoans.length})`, 'bank'],
    ['policy', 'Settings', 'sliders']
  ];

  let body = '';
  if (loanSubTab === 'my' && me) {
    body = myLoansHtml(co, me);
  } else if (loanSubTab === 'queue') {
    const q = loanSearchQ.trim().toLowerCase();
    const list = scopedLoans.filter(l => {
      if (loanStatusFilter !== 'ALL' && l.status !== loanStatusFilter) return false;
      const e = getEmp(co, l.empId);
      if (q && !(l.refNo + ' ' + l.type + ' ' + (e?.name || '') + ' ' + (e?.code || '')).toLowerCase().includes(q)) return false;
      return true;
    }).slice().reverse();

    body = `<div class="grid mb16">
      <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Pending Review</span><span class="kic warn">${ic('clock')}</span></div><div class="kval">${pendSanc}</div><div class="ksub">Accounts review</div></div>
      <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Pending Payout</span><span class="kic info">${ic('bank')}</span></div><div class="kval">${pendDisb}</div><div class="ksub">Sanctioned loans</div></div>
      <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Total Disbursed</span><span class="kic ok">${ic('loan')}</span></div><div class="kval">${inr(totDisbursed)}</div><div class="ksub">Completed payouts</div></div>
      <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Outstanding</span><span class="kic">${ic('scale')}</span></div><div class="kval">${inr(totOutstanding)}</div><div class="ksub">${activeLoans.length} active EMI(s)</div></div>
    </div>
    <div class="row mb12" style="gap:8px;flex-wrap:wrap">
      <input id="ln_q_inp" style="min-width:200px" placeholder="Search employee, ID, type..." value="${esc(loanSearchQ)}" oninput="loanSearchQ=this.value;renderKeepFocus('ln_q_inp')">
      <select onchange="loanStatusFilter=this.value;render()">
        <option value="ALL" ${loanStatusFilter === 'ALL' ? 'selected' : ''}>All Statuses (${scopedLoans.length})</option>
        ${LOAN_STATUSES.map(st => `<option value="${st}" ${loanStatusFilter === st ? 'selected' : ''}>${st} (${scopedLoans.filter(l => l.status === st).length})</option>`).join('')}
      </select>
      <button class="b g sm" style="margin-left:auto" onclick="exportLoansCsv('${co.id}')">${ic('dl')} CSV</button>
    </div>
    <div class="card flush">
      ${list.length ? `<div class="tw"><table>
        <thead><tr><th>Ref / Date</th><th>Employee</th><th>Type</th><th class="n">Requested</th><th class="n">Sanctioned</th><th>Status</th><th></th></tr></thead>
        <tbody>${list.map(l => {
          const e = getEmp(co, l.empId);
          return `<tr>
            <td><span class="mono">${esc(l.refNo || l.id)}</span><br><span class="mu xs-t">${dateLabel(l.createdAt)}</span></td>
            <td><b>${esc(e?.name || '—')}</b><br><span class="mu xs-t">${esc(e?.code || '')} · ${esc(empDeptName(co, e))}</span></td>
            <td><b>${esc(l.type)}</b><br><span class="mu xs-t">${l.tenureMonths} mo</span></td>
            <td class="n">${inr(l.requestedAmount)}</td>
            <td class="n">${l.sanctionedAmount ? `<b style="color:var(--ok)">${inr(l.sanctionedAmount)}</b>` : '—'}</td>
            <td><span class="pill ${loanPillClass(l.status)}">${esc(l.status)}</span></td>
            <td class="n"><button class="b ${['Pending GM Review', 'Pending Sanction', 'Accepted', 'Limit Sanctioned', 'Pending Disbursement'].includes(l.status) ? 'pri' : 'g'} sm" onclick="openLoanDetailModal('${l.id}')">Review</button></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>` : `<div class="empty"><b>No loan applications yet</b><p>Submitted employee loan requests appear here for Accounts review, sanction, and disbursement.</p></div>`}
    </div>`;
  } else if (loanSubTab === 'ledger') {
    body = `<div class="card flush">
      <div class="card-hd" style="padding:16px 18px 0">
        <div><h3>Active EMI Ledger</h3><div class="mu sm-t">EMIs auto-deduct in monthly payroll and A4 payslips.</div></div>
        <button class="b g sm" onclick="exportLoansCsv('${co.id}')">${ic('dl')} Export CSV</button>
      </div>
      <div class="tw mt12"><table>
        <thead><tr><th>Ref / UTR</th><th>Employee</th><th class="n">Disbursed</th><th class="n">EMI / Mo</th><th class="n">Paid / Bal</th><th>Start</th><th>EMI Status</th><th></th></tr></thead>
        <tbody>${activeLoans.map(l => {
          const e = getEmp(co, l.empId);
          const paid = Math.max(0, (Number(l.totalPayable || l.sanctionedAmount) || 0) - (Number(l.remainingBalance) || 0));
          return `<tr>
            <td><span class="mono">${esc(l.refNo)}</span><br><span class="mu xs-t">${esc(l.utr || '—')}</span></td>
            <td><b>${esc(e?.name || '—')}</b><br><span class="mu xs-t">${esc(e?.code || '')}</span></td>
            <td class="n">${inr(l.disbursedAmount || l.sanctionedAmount)}</td>
            <td class="n"><b>${inr(l.emi)}</b></td>
            <td class="n">${inr(paid)}<br><b style="color:var(--warn)">Bal ${inr(l.remainingBalance)}</b></td>
            <td class="mono xs-t">${esc(l.emiStartMonth || '—')}</td>
            <td><span class="pill ${l.paused ? 'warn' : 'ok'}">${l.paused ? 'Paused' : 'Active'}</span></td>
            <td class="n">
              ${isAcct ? `<button class="b g sm" onclick="toggleLoanPause('${co.id}','${l.id}')">${l.paused ? 'Resume' : 'Pause'}</button> <button class="b pri sm" onclick="openManualLoanRepayModal('${co.id}','${l.id}')">Repay</button>` : ''}
              <button class="b g sm" onclick="openLoanDetailModal('${l.id}')">View</button>
            </td>
          </tr>`;
        }).join('') || '<tr><td colspan="8" class="mu">No active disbursed loans currently running.</td></tr>'}</tbody>
      </table></div>
    </div>`;
  } else if (loanSubTab === 'policy') {
    const cfg = co.loanConfig;
    const rules = getLoanGradeRules(co);
    body = `${loanPolicyNoticeHtml(co, null)}
    <div class="grid-2 mb16">
      <div class="card">
        <div class="card-hd"><h3>General Loan Policy</h3><button class="b pri sm" onclick="saveLoanPolicy('${co.id}')">Save Policy</button></div>
        <div class="fg">
          <label class="lb">Default Annual Interest (%)<input id="lc_int" type="number" step="0.25" min="0" value="${cfg.defaultInterestPct ?? 0}"></label>
          <label class="lb">Default Max Tenure (months)<input id="lc_ten" type="number" min="1" max="120" value="${cfg.maxTenureMonths ?? 48}"></label>
          <label class="lb">Default Max Multiple (× Gross)<input id="lc_mul" type="number" step="0.5" min="1" value="${cfg.maxSalaryMultiple ?? 5}"></label>
          <label class="lb">Default Max EMI Cap (% Gross)<input id="lc_cap" type="number" min="5" max="80" value="${cfg.maxEmiPctOfNet ?? 40}"></label>
          <label class="lb">Min Service / Probation (mo)<input id="lc_min" type="number" min="0" value="${cfg.minServiceMonths ?? 6}"></label>
          <label class="perm-item" style="align-self:end;padding:8px 10px"><input type="checkbox" id="lc_blockprob" ${cfg.blockProbation !== false ? 'checked' : ''}><span>Block Probation / Provisional Period (&lt; min months)</span></label>
        </div>
      </div>
      <div class="card">
        <div class="card-hd"><h3>Saved Rejection Reasons (${cfg.preRejectReasons.length})</h3></div>
        <div class="rej-add-row mb12">
          <input id="lc_new_rsn" placeholder="Add new rejection reason...">
          <button class="b pri sm" onclick="addLoanRejectReason('${co.id}')">${ic('plus')} Add</button>
        </div>
        <div style="display:grid;gap:6px;max-height:240px;overflow-y:auto">
          ${cfg.preRejectReasons.map((rsn, idx) => `<div class="rej-row">
            <span class="sm-t">${esc(rsn)}</span>
            <button type="button" class="b bad-g sm" title="Remove reason" onclick="removeLoanRejectReason('${co.id}',${idx})">${ic('trash')}</button>
          </div>`).join('')}
        </div>
      </div>
    </div>
    <div class="card flush">
      <div class="card-hd" style="padding:14px 18px 0">
        <div><h3>Post &amp; Pay Scale Loan Rules (${rules.length})</h3><div class="mu sm-t">Configure max loan multiple, max sanctioned %, tenure, EMI cap, and min service per level.</div></div>
        <div class="row" style="gap:6px">
          <button class="b g sm" onclick="resetLoanRules('${co.id}')">Reset Defaults</button>
          <button class="b pri sm" onclick="openLoanRuleModal('${co.id}')">${ic('plus')} Add Level</button>
        </div>
      </div>
      <div class="tw mt12"><table class="compact">
        <thead><tr><th>Level</th><th>Post / Designation</th><th>Gross Band (₹)</th><th class="n">Max Loan</th><th class="n">Max Sanctioned</th><th class="n">Tenure</th><th class="n">EMI Cap</th><th class="n">Min Svc</th><th></th></tr></thead>
        <tbody>${rules.map((r, idx) => {
          const bandTxt = Number(r.maxGross) >= 9999999 ? `Above ${inr(Math.max(0, Number(r.minGross) - 1))}` : `${inr(r.minGross || 0)} – ${inr(r.maxGross)}`;
          return `<tr>
            <td><span class="code-tag">${esc(r.code)}</span></td>
            <td><b>${esc(r.post)}</b></td>
            <td class="mono xs-t">${bandTxt}</td>
            <td class="n"><b>${r.maxGrossMultiple}&times;</b> gross</td>
            <td class="n"><b>${r.maxSanctionPct}%</b></td>
            <td class="n">${r.maxTenureMonths} mo</td>
            <td class="n">${r.maxEmiPct}%</td>
            <td class="n">${r.minServiceMonths ?? 6} mo</td>
            <td class="n"><button class="b g sm" onclick="openLoanRuleModal('${co.id}',${idx})">${ic('edit')}</button> <button class="b bad-g sm" onclick="deleteLoanRule('${co.id}',${idx})">${ic('trash')}</button></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>
    </div>`;
  }

  return `<div class="top">
    <div><h2>Staff Loans</h2><div class="sub">${loanSubTab === 'my' ? 'Apply for a loan and track your status' : 'Review loan requests, sanction limits, and track payouts'}</div></div>
    <button class="b pri" onclick="openApplyLoanModal('${co.id}','${me ? me.id : ''}',${!!me})">${ic('plus')} ${me ? 'Apply for Loan' : 'New Application'}</button>
  </div>
  <div class="subtabs">${tabs.map(([k, l, icon]) => `<button class="${loanSubTab === k ? 'on' : ''}" onclick="loanSubTab='${k}';render()">${ic(icon)} ${l}</button>`).join('')}</div>
  ${body}`;
}

function myLoansHtml(co, me) {
  const mine = co.loans.filter(l => l.empId === me.id).slice().reverse();
  const exp = getEmpLoanExposure(co, me.id);
  const el = getEmpLoanEligibility(co, me);
  return `${loanPolicyNoticeHtml(co, me)}
  <div class="grid mb16">
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Active Balance</span><span class="kic warn">${ic('loan')}</span></div><div class="kval">${inr(exp.outstanding)}</div><div class="ksub">${exp.activeCount} active loan${exp.activeCount === 1 ? '' : 's'}</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Monthly EMI</span><span class="kic">${ic('pay')}</span></div><div class="kval">${inr(exp.activeEmi)}</div><div class="ksub">Deducted via payroll</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">My Max Sanctioned</span><span class="kic ${el.eligible ? 'ok' : 'warn'}">${ic('scale')}</span></div><div class="kval"${el.eligible ? '' : ' style="font-size:17px"'}>${el.eligible ? inr(el.maxSanctionedAmount) : 'Not eligible'}</div><div class="ksub">${esc(el.rule.code)} · ${el.eligible ? `${el.maxSanctionPct}% of ${el.maxGrossMultiple}× gross` : `Eligible after ${el.minServiceMonths} mo`}</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Pending Requests</span><span class="kic ${exp.pendingCount ? 'warn' : 'ok'}">${ic('clock')}</span></div><div class="kval">${exp.pendingCount}</div><div class="ksub">In review</div></div>
  </div>
  <div class="card flush mb16">
    <div class="card-hd" style="padding:16px 18px 0"><h3>My Loan Applications (${mine.length})</h3></div>
    <div class="tw mt12"><table>
      <thead><tr><th>Loan ID</th><th>Type &amp; Purpose</th><th class="n">Requested</th><th class="n">Sanctioned</th><th class="n">EMI / Bal</th><th>Status</th><th></th></tr></thead>
      <tbody>${mine.map(l => `<tr>
        <td class="mono">${esc(l.refNo || l.id)}</td>
        <td class="wrap"><b>${esc(l.type)}</b><br><span class="mu xs-t">${esc(l.purpose)}</span></td>
        <td class="n">${inr(l.requestedAmount)}</td>
        <td class="n">${l.sanctionedAmount ? `<b>${inr(l.sanctionedAmount)}</b>` : '—'}</td>
        <td class="n">${l.status === 'Disbursement Completed' ? `${inr(l.emi)}/mo<br><span class="mu xs-t">Bal ${inr(l.remainingBalance)}</span>` : '—'}</td>
        <td><span class="pill ${loanPillClass(l.status)}">${loanStatusIcon(l.status)} ${esc(l.status)}</span>${l.status === 'Rejected' && l.rejectReasons?.length ? `<div class="xs-t" style="color:var(--bad);margin-top:3px">${esc(l.rejectReasons[0])}</div>` : ''}</td>
        <td class="n"><button class="b g sm" onclick="openLoanDetailModal('${l.id}')">View</button></td>
      </tr>`).join('') || '<tr><td colspan="7" class="mu">No loan applications yet. Tap <b>Apply for Loan</b> to submit a request.</td></tr>'}</tbody>
    </table></div>
  </div>
  ${loanEligibilityTableHtml(co, me)}`;
}

function openApplyLoanModal(coId, presetEmpId = null, selfOnly = false) {
  const co = getCo(coId || curCo()?.id); if (!co) return;
  const me = curEmp();
  // Always lock to the logged-in employee when selfOnly or when no headless admin is acting
  const allowPickOther = !selfOnly && !me && canManageLoans(co);
  const emps = allowPickOther ? co.emps.filter(e => e.status !== 'Exited') : (me ? [me] : []);
  if (!emps.length) { toast('No active employee found to apply for loan', 'err'); return; }
  const cfg = co.loanConfig || defaultLoanConfig();
  const initEmpId = (!allowPickOther && me) ? me.id : (presetEmpId && emps.some(e => e.id === presetEmpId) ? presetEmpId : emps[0].id);
  const initEmp = getEmp(co, initEmpId);

  const m = modal(`<div class="mhd"><div><h3>Apply for Loan</h3><div class="mu sm-t">Simple request form — sent directly to the Accounts department for review</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    ${allowPickOther
      ? `<label class="lb mb12">Employee *<select id="ln_emp">${emps.map(e => `<option value="${e.id}" ${e.id === initEmpId ? 'selected' : ''}>${esc(e.name)} (${esc(e.code)})</option>`).join('')}</select></label>`
      : `<input type="hidden" id="ln_emp" value="${initEmpId}"><div class="callout info mb12">${ic('usr')}<div><b>${esc(initEmp.name)}</b> (${esc(initEmp.code)}) &middot; ${esc(empDeptName(co, initEmp))}</div></div>`}
    <div class="fg">
      <label class="lb">Loan Type *<select id="ln_type">${LOAN_TYPES.map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
      <label class="lb">Amount (₹) *<input id="ln_amt" type="number" min="500" step="500" value="25000"></label>
      <label class="lb">Tenure (months) *<input id="ln_ten" type="number" min="1" max="${cfg.maxTenureMonths || 36}" value="12"></label>
      <label class="lb">Start Month<input id="ln_sm" type="month" value="${shiftM(monthLocal(), 1)}"></label>
      <label class="lb span2">Purpose *<textarea id="ln_why" rows="2" placeholder="Briefly explain why you need this loan"></textarea></label>
    </div>
    <div id="ln_preview" class="callout info mt12"></div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="ln_rev">Submit Loan Request</button></div>`);

  const updatePrev = () => {
    const emp = getEmp(co, m.querySelector('#ln_emp').value); if (!emp) return;
    const amt = Number(m.querySelector('#ln_amt').value || 0);
    const ten = Math.max(1, Number(m.querySelector('#ln_ten').value || 12));
    const rate = Number(cfg.defaultInterestPct || 0);
    const el = getEmpLoanEligibility(co, emp);
    const calc = calcLoanEmi(amt, rate, ten);
    const prev = m.querySelector('#ln_preview');
    const submitBtn = m.querySelector('#ln_rev');
    if (!el.eligible) {
      prev.className = 'callout warn mt12';
      prev.innerHTML = `${ic('info')}<div><b>Eligibility Requirement Not Met</b><br>${esc(el.reason)}</div>`;
      if (submitBtn) submitBtn.disabled = !allowPickOther;
      return;
    }
    if (submitBtn) submitBtn.disabled = false;
    const overAmt = el.maxSanctionedAmount > 0 && amt > el.maxSanctionedAmount;
    const overTen = ten > el.maxTenure;
    prev.className = `callout ${overAmt || overTen ? 'warn' : 'info'} mt12`;
    prev.innerHTML = `${ic(overAmt || overTen ? 'warn' : 'loan')}<div>
      <b>${esc(el.rule.code)} — ${esc(el.rule.post)}</b> · Gross <b>${inr(el.gross)}/mo</b> · Service <b>${el.serviceMonths} mo</b><br>
      Policy Cap: Max Loan <b>${inr(el.maxEligibleAmount)}</b> (${el.maxGrossMultiple}&times; gross) · Max Sanctioned Limit <b>${inr(el.maxSanctionedAmount)}</b> (${el.maxSanctionPct}%) · Max Tenure <b>${el.maxTenure} mo</b><br>
      Estimated EMI: <b>${inr(calc.emi)} / month</b> (${ten} mo${rate > 0 ? ` @ ${rate}% p.a.` : ', 0% interest'}) · Total repayable: <b>${inr(calc.totalPayable)}</b>
      ${overAmt ? `<br><span style="color:var(--warn)"><b>Note:</b> Requested amount exceeds the maximum sanctioned limit (${inr(el.maxSanctionedAmount)}). Accounts may cap sanction accordingly.</span>` : ''}
      ${overTen ? `<br><span style="color:var(--warn)"><b>Note:</b> Tenure exceeds the level maximum of ${el.maxTenure} months.</span>` : ''}
    </div>`;
  };
  ['ln_emp', 'ln_amt', 'ln_ten'].forEach(id => m.querySelector('#' + id)?.addEventListener('input', updatePrev));
  m.querySelector('#ln_emp')?.addEventListener('change', updatePrev);
  updatePrev();

  m.querySelector('#ln_rev').onclick = () => {
    const emp = getEmp(co, m.querySelector('#ln_emp').value); if (!emp) return;
    const el = getEmpLoanEligibility(co, emp);
    if (!el.eligible && !allowPickOther) {
      toast(`Loan applications require at least ${el.minServiceMonths} months of confirmed service`, 'err');
      return;
    }
    const type = m.querySelector('#ln_type').value;
    const amt = Math.round(Number(m.querySelector('#ln_amt').value || 0));
    const ten = Math.max(1, Math.min(Number(el.maxTenure || cfg.maxTenureMonths || 48), Math.round(Number(m.querySelector('#ln_ten').value || 12))));
    const startMonth = m.querySelector('#ln_sm').value || shiftM(monthLocal(), 1);
    const purpose = m.querySelector('#ln_why').value.trim();
    if (!(amt >= 500)) { toast('Enter amount of at least ₹500', 'err'); return; }
    if (!purpose) { toast('Please provide a short purpose', 'err'); return; }

    const rate = Number(cfg.defaultInterestPct || 0);
    const calc = calcLoanEmi(amt, rate, ten);
    const initStatus = 'Pending Sanction';

    reviewSubmitModal('Confirm Loan Request', [
      ['Applicant', `${esc(emp.name)} (${esc(emp.code)}) · ${el.serviceMonths} mo service`],
      ['Pay Scale Level', `${esc(el.rule.code)} — ${esc(el.rule.post)} (Gross ${inr(el.gross)}/mo)`],
      ['Policy Sanction Limit', `${inr(el.maxSanctionedAmount)} (${el.maxSanctionPct}% of ${el.maxGrossMultiple}× gross)`],
      ['Loan Type', esc(type)],
      ['Amount', `<b>${inr(amt)}</b> (${ten} months${rate > 0 ? ` @ ${rate}% p.a.` : ', 0% interest'})`],
      ['Estimated EMI', `${inr(calc.emi)} / month (starts ${startMonth})`],
      ['Sent To', 'Accounts Department (Pending Sanction)'],
      ['Purpose', esc(purpose)]
    ], !el.eligible ? `Note: ${el.reason}` : (amt > el.maxSanctionedAmount ? `Note: Requested amount exceeds standard max sanctioned limit (${inr(el.maxSanctionedAmount)}).` : ''), 'Submit Request', () => {
      co.loans = co.loans || [];
      const seq = co.loans.length + 1;
      const loan = {
        id: uid('ln'),
        refNo: `LN/${co.prefix}/${String(seq).padStart(3, '0')}`,
        empId: emp.id,
        type,
        requestedAmount: amt,
        tenureMonths: ten,
        interestPct: rate,
        purpose,
        status: initStatus,
        gmRecommendation: null,
        sanctionedAmount: 0,
        sanctionedTenure: ten,
        sanctionedInterestPct: rate,
        emi: calc.emi,
        totalPayable: calc.totalPayable,
        disbursedAmount: 0,
        disbursedDate: '',
        disburseMode: '',
        utr: '',
        emiStartMonth: startMonth,
        remainingBalance: 0,
        paused: false,
        repayments: [],
        rejectReasons: [],
        rejectNote: '',
        history: [{ at: nowStamp(), by: currentActorName(), action: 'Application Submitted', note: `${type} · ${inr(amt)} for ${ten} mo (${el.rule.code}, cap ${inr(el.maxSanctionedAmount)}) — routed to Accounts` }],
        createdAt: todayLocal()
      };
      co.loans.push(loan);
      addCoAudit(co, 'Loan Applied', `${loan.refNo} · ${emp.code} · ${inr(amt)} (${initStatus})`);
      saveDB(); m.remove(); toast(`Loan ${loan.refNo} submitted to Accounts`, 'ok'); render();
    });
  };
}

function openLoanDetailModal(loanId, coOverride = null) {
  const co = coOverride || curCo(); if (!co) return;
  const loan = getLoanById(co, loanId); if (!loan) return;
  const emp = getEmp(co, loan.empId); if (!emp) return;
  const me = curEmp();
  const isAcct = canManageLoans(co);
  const isSelf = me && me.id === loan.empId;
  if (!isAcct && !isSelf) { toast('Restricted to Accounts Department', 'err'); return; }

  const canAccept = isAcct && ['Pending GM Review', 'Pending Sanction'].includes(loan.status);
  const canSanction = isAcct && ['Pending GM Review', 'Pending Sanction', 'Accepted'].includes(loan.status);
  const canMoveDisb = isAcct && ['Accepted', 'Limit Sanctioned'].includes(loan.status);
  const canDisburse = isAcct && ['Limit Sanctioned', 'Pending Disbursement', 'Accepted'].includes(loan.status);
  const canReject = isAcct && ['Pending GM Review', 'Pending Sanction', 'Accepted', 'Limit Sanctioned', 'Pending Disbursement'].includes(loan.status);
  const canWithdraw = isSelf && ['Pending GM Review', 'Pending Sanction'].includes(loan.status);

  const exposure = getEmpLoanExposure(co, emp.id, loan.id);
  const el = getEmpLoanEligibility(co, emp);
  const infoRows = [
    ['Applicant', `<b>${esc(emp.name)}</b> (${esc(emp.code)}) · ${esc(empDeptName(co, emp))}`],
    ['Designation / Status', `${esc(emp.des)} · <span class="pill ${emp.status}">${esc(emp.status)}</span> · ${el.serviceMonths} mo service`],
    ['Loan Type', esc(loan.type)],
    ['Requested', `<b>${inr(loan.requestedAmount)}</b> · ${loan.tenureMonths} months @ ${loan.interestPct}% p.a.`],
    ['Purpose', esc(loan.purpose)],
    ...(isAcct ? [['Pay Scale Policy Limit', `<b>${esc(el.rule.code)}</b> (${esc(el.rule.post)}) · Gross <b>${inr(el.gross)}/mo</b><br>Max Loan: <b>${inr(el.maxEligibleAmount)}</b> (${el.maxGrossMultiple}&times;) · Max Sanctioned Limit: <b style="color:var(--ok)">${inr(el.maxSanctionedAmount)}</b> (${el.maxSanctionPct}%) · Max Tenure: ${el.maxTenure} mo`]] : []),
    ...(isAcct ? [['Existing Loans / EMI', `${exposure.activeCount} active loan(s)${exposure.outstanding ? ` (Bal ${inr(exposure.outstanding)}, EMI ${inr(exposure.activeEmi)}/mo)` : ' — None'}`]] : []),
    ['Bank A/C for Payout', emp.bank ? `${esc(emp.bankName || 'Bank')} · <span class="mono">${esc(emp.bank)}</span> / <span class="mono">${esc(emp.ifsc || '—')}</span>` : '<span style="color:var(--warn)">Not updated</span>'],
    ...(loan.gmRecommendation ? [['GM Note', `<span class="pill ${loan.gmRecommendation.decision === 'Recommended' ? 'ok' : 'bad'}">${esc(loan.gmRecommendation.decision)}</span> by ${esc(loan.gmRecommendation.by)} (${esc(loan.gmRecommendation.at)})${loan.gmRecommendation.note ? `<br><span class="xs-t mu">${esc(loan.gmRecommendation.note)}</span>` : ''}`]] : []),
    ...(loan.sanctionedAmount ? [['Sanctioned Amount', `<b style="color:var(--ok)">${inr(loan.sanctionedAmount)}</b> · ${loan.sanctionedTenure} mo @ ${loan.sanctionedInterestPct}% · EMI <b>${inr(loan.emi)}/mo</b> (Total ${inr(loan.totalPayable)})`]] : []),
    ...(loan.status === 'Disbursement Completed' || loan.status === 'Closed' ? [['Disbursement', `<b style="color:var(--ok)">${inr(loan.disbursedAmount)}</b> on ${dateLabel(loan.disbursedDate)} via ${esc(loan.disburseMode)} · Ref: <span class="mono">${esc(loan.utr || '—')}</span> · Remaining: <b>${inr(loan.remainingBalance)}</b>`]] : []),
    ...(loan.status === 'Rejected' ? [['Rejection Reason(s)', `<div style="color:var(--bad)"><b>${(loan.rejectReasons || []).map(esc).join('; ') || 'Declined'}</b>${loan.rejectNote ? `<br>${esc(loan.rejectNote)}` : ''}</div>`]] : [])
  ];

  const probAlert = isAcct && !el.eligible && ['Pending GM Review', 'Pending Sanction', 'Accepted'].includes(loan.status)
    ? `<div class="callout warn mb12">${ic('info')}<div><b>Eligibility Check — Minimum Service Not Met:</b> ${esc(el.reason)}</div></div>`
    : '';

  const repayHtml = (loan.repayments || []).length ? `<div class="card flush mt12"><div class="card-hd" style="padding:12px 14px 0"><b class="sm-t">Repayment Ledger (${loan.repayments.length})</b></div>
    <div class="tw mt8"><table class="compact"><thead><tr><th>Date</th><th>Month / Source</th><th>Ref / Note</th><th class="n">Amount</th><th class="n">Balance After</th></tr></thead>
    <tbody>${loan.repayments.slice().reverse().map(r => `<tr>
      <td>${esc(r.date)}</td><td>${esc(r.ym || '—')} · ${esc(r.source)}</td><td class="xs-t">${esc(r.note || '—')}</td>
      <td class="n"><b style="color:var(--ok)">${inr(r.amount)}</b></td><td class="n">${inr(r.balanceAfter)}</td>
    </tr>`).join('')}</tbody></table></div></div>` : '';

  const histHtml = `<div class="timeline mt8">${(loan.history || []).map(h => `<div class="tl-item"><span class="tl-dot ${/Approved|Accepted|Sanctioned|Completed|Recommended|Repayment/i.test(h.action) ? 'ok' : /Rejected|Withdrawn|Not Recommended/i.test(h.action) ? 'bad' : ''}"></span><div><b>${esc(h.action)}</b> by ${esc(h.by)}<div class="mu xs-t">${esc(h.at)}${h.note ? ' — ' + esc(h.note) : ''}</div></div></div>`).join('')}</div>`;

  const m = modal(`<div class="mhd"><div><h3>Loan ${esc(loan.refNo || loan.id)} <span class="pill ${loanPillClass(loan.status)}">${loanStatusIcon(loan.status)} ${esc(loan.status)}</span></h3><div class="mu sm-t">${esc(co.name)} · Submitted ${dateLabel(loan.createdAt)}</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    ${probAlert}
    <div class="card flush mb12"><div class="tw"><table class="compact">${infoRows.map(([k, v]) => `<tr><td class="mu" style="width:32%">${esc(k)}</td><td class="wrap">${v}</td></tr>`).join('')}</table></div></div>
    ${repayHtml}
    <div class="mt12"><b class="sm-t">Activity Timeline</b>${histHtml}</div>
    <div class="mft" style="flex-wrap:wrap">
      ${canWithdraw ? `<button class="b bad-g" id="ld_wd">Withdraw</button>` : ''}
      ${canReject ? `<button class="b bad" id="ld_rej">${ic('xCircle')} Reject</button>` : ''}
      ${canAccept ? `<button class="b g" id="ld_acc">Mark Accepted</button>` : ''}
      ${canSanction ? `<button class="b pri" id="ld_sanc">${ic('scale')} Sanction Loan</button>` : ''}
      ${canMoveDisb ? `<button class="b g" id="ld_pdisb">Pending Disbursement</button>` : ''}
      ${canDisburse ? `<button class="b ok" id="ld_disb">${ic('bank')} Complete Disbursement</button>` : ''}
      <button class="b g" onclick="closeM()">Close</button>
    </div>`, 'lg');

  m.querySelector('#ld_wd')?.addEventListener('click', () => {
    confirmDlg('Withdraw Loan Application?', `Withdraw <b>${esc(loan.refNo)}</b>?`, () => {
      loan.status = 'Withdrawn';
      loan.history.push({ at: nowStamp(), by: currentActorName(), action: 'Withdrawn', note: 'Withdrawn by applicant' });
      addCoAudit(co, 'Loan Withdrawn', loan.refNo);
      saveDB(); m.remove(); toast('Loan withdrawn', 'ok'); render();
    }, 'Withdraw', 'bad');
  });

  m.querySelector('#ld_acc')?.addEventListener('click', () => {
    loan.status = 'Accepted';
    const defSanc = el.maxSanctionedAmount > 0 ? Math.min(loan.requestedAmount, el.maxSanctionedAmount) : loan.requestedAmount;
    loan.sanctionedAmount = loan.sanctionedAmount || defSanc;
    loan.sanctionedTenure = loan.sanctionedTenure || Math.min(loan.tenureMonths, el.maxTenure);
    loan.sanctionedInterestPct = loan.sanctionedInterestPct ?? loan.interestPct ?? 0;
    const calc = calcLoanEmi(loan.sanctionedAmount, loan.sanctionedInterestPct, loan.sanctionedTenure);
    loan.emi = calc.emi; loan.totalPayable = calc.totalPayable;
    loan.history.push({ at: nowStamp(), by: currentActorName(), action: 'Accepted by Accounts', note: `Accepted ${inr(loan.sanctionedAmount)} for ${loan.sanctionedTenure} mo` });
    addCoAudit(co, 'Loan Accepted', `${loan.refNo} (${inr(loan.sanctionedAmount)})`);
    saveDB(); m.remove(); toast('Loan marked Accepted', 'ok'); render();
  });

  m.querySelector('#ld_sanc')?.addEventListener('click', () => {
    const capAmt = el.maxSanctionedAmount > 0 ? Math.min(loan.requestedAmount, el.maxSanctionedAmount) : loan.requestedAmount;
    const initSanc = loan.sanctionedAmount || capAmt;
    const sm = modal(`<div class="mhd"><h3>Sanction Loan Amount — ${esc(loan.refNo)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
      <div class="callout ${el.eligible ? 'info' : 'bad'} mb12">${ic(el.eligible ? 'loan' : 'warn')}<div>Applicant: <b>${esc(emp.name)}</b> (${esc(emp.code)}) · <b>${esc(el.rule.code)}</b> (Gross ${inr(el.gross)}/mo, ${el.serviceMonths} mo svc)<br>Requested: <b>${inr(loan.requestedAmount)}</b> · Max Sanctioned Policy Limit: <b>${inr(el.maxSanctionedAmount)}</b> (${el.maxSanctionPct}% of ${el.maxGrossMultiple}&times; gross)${!el.eligible ? `<br><b>Warning:</b> ${esc(el.reason)}` : ''}</div></div>
      <div class="fg">
        <label class="lb">Sanctioned Amount (₹) *<input id="sl_amt" type="number" min="500" value="${initSanc}"></label>
        <label class="lb">Tenure (months) *<input id="sl_ten" type="number" min="1" max="120" value="${loan.sanctionedTenure || Math.min(loan.tenureMonths, el.maxTenure)}"></label>
        <label class="lb">Annual Interest (%)<input id="sl_int" type="number" step="0.25" min="0" value="${loan.sanctionedInterestPct ?? loan.interestPct ?? 0}"></label>
        <label class="lb">EMI Start Month<input id="sl_sm" type="month" value="${loan.emiStartMonth || shiftM(monthLocal(), 1)}"></label>
        <label class="lb span2">Sanction Terms / Notes<textarea id="sl_note" placeholder="e.g. Sanctioned per ${esc(el.rule.code)} policy limit (${el.maxSanctionPct}% cap)"></textarea></label>
      </div>
      <div id="sl_prev" class="callout ok mt12"></div>
      <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="sl_ok">Confirm Limit Sanctioned</button></div>`);
    const upd = () => {
      const amt = Number(sm.querySelector('#sl_amt').value || 0);
      const ten = Number(sm.querySelector('#sl_ten').value || 1);
      const rate = Number(sm.querySelector('#sl_int').value || 0);
      const calc = calcLoanEmi(amt, rate, ten);
      const overCap = el.maxSanctionedAmount > 0 && amt > el.maxSanctionedAmount;
      const overEmi = el.maxMonthlyEmi > 0 && calc.emi > el.maxMonthlyEmi;
      sm.querySelector('#sl_prev').className = `callout ${overCap || overEmi ? 'warn' : 'ok'} mt12`;
      sm.querySelector('#sl_prev').innerHTML = `${ic(overCap || overEmi ? 'warn' : 'check')}<div>EMI: <b>${inr(calc.emi)}/mo</b> (cap ${inr(el.maxMonthlyEmi)}/mo) · Interest: <b>${inr(calc.totalInterest)}</b> · Total Payable: <b>${inr(calc.totalPayable)}</b>${overCap ? `<br><b>Above policy cap (${inr(el.maxSanctionedAmount)}):</b> Add remark below to document exception.` : ''}</div>`;
    };
    ['sl_amt', 'sl_ten', 'sl_int'].forEach(id => sm.querySelector('#' + id).addEventListener('input', upd));
    upd();
    sm.querySelector('#sl_ok').onclick = () => {
      const amt = Math.round(Number(sm.querySelector('#sl_amt').value || 0));
      const ten = Math.max(1, Math.round(Number(sm.querySelector('#sl_ten').value || 1)));
      const rate = Math.max(0, Number(sm.querySelector('#sl_int').value || 0));
      const note = sm.querySelector('#sl_note').value.trim();
      if (!(amt >= 500)) { toast('Enter valid sanction amount', 'err'); return; }
      if (el.maxSanctionedAmount > 0 && amt > el.maxSanctionedAmount && !note) {
        toast('Enter sanction remarks to override standard policy cap', 'err'); return;
      }
      const calc = calcLoanEmi(amt, rate, ten);
      loan.sanctionedAmount = amt; loan.sanctionedTenure = ten; loan.sanctionedInterestPct = rate;
      loan.emi = calc.emi; loan.totalPayable = calc.totalPayable;
      loan.emiStartMonth = sm.querySelector('#sl_sm').value || shiftM(monthLocal(), 1);
      loan.status = 'Limit Sanctioned';
      loan.history.push({ at: nowStamp(), by: currentActorName(), action: 'Limit Sanctioned', note: `${inr(amt)} · ${ten} mo @ ${rate}% (EMI ${inr(calc.emi)}/mo). ${note}` });
      addCoAudit(co, 'Loan Limit Sanctioned', `${loan.refNo}: ${inr(amt)} (${ten}m)`);
      saveDB(); sm.remove(); m.remove(); toast(`Sanctioned limit ${inr(amt)}`, 'ok'); render();
    };
  });

  m.querySelector('#ld_pdisb')?.addEventListener('click', () => {
    loan.status = 'Pending Disbursement';
    loan.history.push({ at: nowStamp(), by: currentActorName(), action: 'Moved to Pending Disbursement', note: `Awaiting Accounts payout of ${inr(loan.sanctionedAmount || loan.requestedAmount)}` });
    addCoAudit(co, 'Loan Pending Disbursement', loan.refNo);
    saveDB(); m.remove(); toast('Moved to Pending Disbursement', 'ok'); render();
  });

  m.querySelector('#ld_disb')?.addEventListener('click', () => {
    const defAmt = loan.sanctionedAmount || loan.requestedAmount;
    const dm = modal(`<div class="mhd"><h3>Complete Loan Disbursement — ${esc(loan.refNo)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
      <div class="callout info mb12">${ic('bank')}<div>Payee: <b>${esc(emp.name)}</b> · ${emp.bank ? `${esc(emp.bankName || 'Bank')} <span class="mono">${esc(emp.bank)}</span> (${esc(emp.ifsc || '—')})` : '<b>No bank details saved</b>'}</div></div>
      <div class="fg">
        <label class="lb">Disbursed Amount (₹) *<input id="db_amt" type="number" min="500" value="${defAmt}"></label>
        <label class="lb">Disbursement Date *<input id="db_dt" type="date" value="${todayLocal()}"></label>
        <label class="lb">Payment Mode<select id="db_mode"><option>NEFT / Bank Transfer</option><option>IMPS / RTGS</option><option>Cheque</option><option>Cash Voucher</option></select></label>
        <label class="lb">UTR / Reference No. *<input id="db_utr" placeholder="e.g. UTR1234567890"></label>
        <label class="lb">EMI Deduction Start Month<input id="db_sm" type="month" value="${loan.emiStartMonth || shiftM(monthLocal(), 1)}"></label>
      </div>
      <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b ok" id="db_ok">Confirm Disbursement Completed</button></div>`);
    dm.querySelector('#db_ok').onclick = () => {
      const amt = Math.round(Number(dm.querySelector('#db_amt').value || 0));
      const dt = dm.querySelector('#db_dt').value || todayLocal();
      const mode = dm.querySelector('#db_mode').value;
      const utr = dm.querySelector('#db_utr').value.trim();
      const sm = dm.querySelector('#db_sm').value || shiftM(monthLocal(), 1);
      if (!(amt >= 500) || !utr) { toast('Disbursed amount and UTR / reference are required', 'err'); return; }
      const calc = calcLoanEmi(amt, loan.sanctionedInterestPct ?? loan.interestPct ?? 0, loan.sanctionedTenure || loan.tenureMonths);
      loan.sanctionedAmount = amt;
      loan.disbursedAmount = amt;
      loan.disbursedDate = dt;
      loan.disburseMode = mode;
      loan.utr = utr;
      loan.emiStartMonth = sm;
      loan.emi = calc.emi;
      loan.totalPayable = calc.totalPayable;
      loan.remainingBalance = calc.totalPayable;
      loan.status = 'Disbursement Completed';
      loan.history.push({ at: nowStamp(), by: currentActorName(), action: 'Disbursement Completed', note: `${inr(amt)} via ${mode} (Ref: ${utr}) · EMI ${inr(calc.emi)}/mo from ${sm}` });
      emp.hist.push({ d: dt, t: 'Loan Disbursed', n: `${loan.refNo}: ${inr(amt)} (${inr(calc.emi)}/mo)` });
      addCoAudit(co, 'Loan Disbursed', `${loan.refNo} · ${emp.code} · ${inr(amt)} (${utr})`);
      saveDB(); dm.remove(); m.remove(); toast(`Disbursement completed (${loan.refNo})`, 'ok'); render();
    };
  });

  m.querySelector('#ld_rej')?.addEventListener('click', () => {
    const reasons = co.loanConfig?.preRejectReasons || defaultLoanConfig().preRejectReasons;
    const rm = modal(`<div class="mhd"><h3>Reject Loan Application — ${esc(loan.refNo)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
      <div class="sm-t mu mb8">Select one or more standard rejection reasons, or add a new reusable reason:</div>
      <div id="rj_list" style="display:grid;gap:6px;max-height:200px;overflow-y:auto" class="mb12">
        ${reasons.map(r => `<label class="emp-pick-item"><input type="checkbox" class="rj_cb" value="${esc(r)}"><span>${esc(r)}</span></label>`).join('')}
      </div>
      <div class="row mb12" style="gap:6px">
        <input id="rj_new" style="flex:1" placeholder="Type a new custom reason...">
        <button type="button" class="b g sm" id="rj_add">${ic('plus')} Add &amp; Select</button>
      </div>
      <label class="lb">Additional Remarks (optional)<textarea id="rj_note" rows="2" placeholder="Provide extra clarification for the employee"></textarea></label>
      <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b bad" id="rj_ok">Confirm Reject</button></div>`);
    rm.querySelector('#rj_add').onclick = () => {
      const txt = rm.querySelector('#rj_new').value.trim();
      if (!txt) return;
      co.loanConfig.preRejectReasons = co.loanConfig.preRejectReasons || [];
      if (!co.loanConfig.preRejectReasons.includes(txt)) {
        co.loanConfig.preRejectReasons.push(txt);
        addCoAudit(co, 'Loan Reject Reason Added', txt);
        saveDB();
      }
      const lbl = document.createElement('label');
      lbl.className = 'emp-pick-item';
      lbl.innerHTML = `<input type="checkbox" class="rj_cb" value="${esc(txt)}" checked><span>${esc(txt)}</span>`;
      rm.querySelector('#rj_list').appendChild(lbl);
      rm.querySelector('#rj_new').value = '';
    };
    rm.querySelector('#rj_ok').onclick = () => {
      const picked = [...rm.querySelectorAll('.rj_cb:checked')].map(cb => cb.value);
      const extra = rm.querySelector('#rj_note').value.trim();
      if (!picked.length && !extra) { toast('Select at least one rejection reason or enter remarks', 'err'); return; }
      loan.status = 'Rejected';
      loan.rejectReasons = picked.length ? picked : [extra];
      loan.rejectNote = picked.length ? extra : '';
      loan.history.push({ at: nowStamp(), by: currentActorName(), action: 'Rejected', note: [...picked, extra].filter(Boolean).join(' | ') });
      addCoAudit(co, 'Loan Rejected', `${loan.refNo}: ${loan.rejectReasons.join('; ')}`);
      saveDB(); rm.remove(); m.remove(); toast('Loan application rejected', 'ok'); render();
    };
  });
}

function toggleLoanPause(coId, loanId) {
  const co = getCo(coId); const l = getLoanById(co, loanId); if (!l) return;
  l.paused = !l.paused;
  l.history.push({ at: nowStamp(), by: currentActorName(), action: l.paused ? 'EMI Paused' : 'EMI Resumed', note: '' });
  addCoAudit(co, l.paused ? 'Loan EMI Paused' : 'Loan EMI Resumed', l.refNo);
  saveDB(); toast(l.paused ? 'EMI deduction paused' : 'EMI deduction resumed', 'ok'); render();
}

function openManualLoanRepayModal(coId, loanId) {
  const co = getCo(coId); const l = getLoanById(co, loanId); if (!l) return;
  const m = modal(`<div class="mhd"><h3>Record Manual Repayment / Foreclosure</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="callout info mb12">${ic('loan')}<div>${esc(l.refNo)} · Remaining Balance: <b>${inr(l.remainingBalance)}</b></div></div>
    <div class="fg">
      <label class="lb">Amount Received (₹) *<input id="rp_amt" type="number" min="1" max="${l.remainingBalance}" value="${Math.min(l.emi, l.remainingBalance)}"></label>
      <label class="lb">Date<input id="rp_dt" type="date" value="${todayLocal()}"></label>
      <label class="lb span2">Reference / Note<input id="rp_note" placeholder="e.g. Direct bank deposit / full foreclosure"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b ok" id="rp_ok">Record Payment</button></div>`);
  m.querySelector('#rp_ok').onclick = () => {
    const amt = Math.min(Number(l.remainingBalance), Math.round(Number(m.querySelector('#rp_amt').value || 0)));
    if (!(amt > 0)) { toast('Enter amount > 0', 'err'); return; }
    l.remainingBalance = Math.max(0, Number(l.remainingBalance) - amt);
    l.repayments.push({ date: m.querySelector('#rp_dt').value || todayLocal(), ym: monthLocal(), source: 'Manual', amount: amt, balanceAfter: l.remainingBalance, note: m.querySelector('#rp_note').value.trim() });
    l.history.push({ at: nowStamp(), by: currentActorName(), action: 'Manual Repayment', note: `${inr(amt)} received · Balance ${inr(l.remainingBalance)}` });
    if (l.remainingBalance === 0) {
      l.status = 'Closed';
      l.history.push({ at: nowStamp(), by: currentActorName(), action: 'Loan Closed', note: 'Balance cleared in full' });
    }
    addCoAudit(co, 'Loan Repayment', `${l.refNo}: ${inr(amt)} (bal ${inr(l.remainingBalance)})`);
    saveDB(); m.remove(); toast('Repayment recorded', 'ok'); render();
  };
}

function saveLoanPolicy(coId) {
  const co = getCo(coId); if (!co) return;
  const g = id => Number(document.getElementById(id)?.value || 0);
  const blockProb = !!document.getElementById('lc_blockprob')?.checked;
  Object.assign(co.loanConfig, {
    defaultInterestPct: Math.max(0, g('lc_int')),
    maxTenureMonths: Math.max(1, Math.min(120, Math.round(g('lc_ten') || 48))),
    maxSalaryMultiple: Math.max(1, g('lc_mul') || 5),
    maxEmiPctOfNet: Math.max(5, Math.min(80, g('lc_cap') || 40)),
    minServiceMonths: Math.max(0, Math.round(g('lc_min'))),
    blockProbation: blockProb
  });
  addCoAudit(co, 'Loan Policy Updated', `Max ${co.loanConfig.maxSalaryMultiple}x gross, EMI cap ${co.loanConfig.maxEmiPctOfNet}%, min service ${co.loanConfig.minServiceMonths}m${blockProb ? ' (probation blocked)' : ''}`);
  saveDB(); toast('Loan policy saved', 'ok'); render();
}

function openLoanRuleModal(coId, idx = null) {
  const co = getCo(coId); if (!co) return;
  co.loanConfig.gradeRules = getLoanGradeRules(co).slice();
  const isEdit = idx !== null && idx >= 0 && co.loanConfig.gradeRules[idx];
  const r = isEdit ? co.loanConfig.gradeRules[idx] : {
    id: uid('lr'), code: `L${co.loanConfig.gradeRules.length + 1}`, post: '',
    minGross: 0, maxGross: 50000, maxGrossMultiple: 2, maxSanctionPct: 75,
    maxTenureMonths: 12, maxEmiPct: 35, minServiceMonths: Number(co.loanConfig.minServiceMonths ?? 6)
  };
  const m = modal(`<div class="mhd"><h3>${isEdit ? `Edit Loan Rule — ${esc(r.code)}` : 'Add Post / Pay Scale Loan Rule'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Level Code *<input id="lr_code" value="${esc(r.code)}" placeholder="L1 / M1"></label>
      <label class="lb">Post / Designation *<input id="lr_post" value="${esc(r.post)}" placeholder="e.g. Executive / Staff"></label>
      <label class="lb">Min Monthly Gross (₹)<input id="lr_ming" type="number" min="0" value="${r.minGross || 0}"></label>
      <label class="lb">Max Monthly Gross (₹)<input id="lr_maxg" type="number" min="0" value="${r.maxGross || 0}"></label>
      <label class="lb">Max Loan Multiple (× Gross) *<input id="lr_mul" type="number" step="0.5" min="0.5" max="20" value="${r.maxGrossMultiple ?? 2}"></label>
      <label class="lb">Max Sanctioned Limit (%) *<input id="lr_pct" type="number" min="10" max="100" value="${r.maxSanctionPct ?? 75}"></label>
      <label class="lb">Max Tenure (months)<input id="lr_ten" type="number" min="1" max="120" value="${r.maxTenureMonths ?? 12}"></label>
      <label class="lb">Max EMI Cap (% Gross)<input id="lr_emi" type="number" min="5" max="80" value="${r.maxEmiPct ?? 35}"></label>
      <label class="lb">Min Service / Probation (mo)<input id="lr_svc" type="number" min="0" max="60" value="${r.minServiceMonths ?? 6}"></label>
    </div>
    <div id="lr_ex" class="callout info mt12"></div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="lr_ok">Save Level Rule</button></div>`);
  const updEx = () => {
    const sample = Math.max(16000, Number(m.querySelector('#lr_ming').value) || 16000);
    const mul = Number(m.querySelector('#lr_mul').value) || 2;
    const pct = Number(m.querySelector('#lr_pct').value) || 75;
    const elig = Math.round(sample * mul);
    const sanc = Math.round(elig * pct / 100);
    m.querySelector('#lr_ex').innerHTML = `${ic('info')}<div>Example at <b>${inr(sample)}</b> gross: Max Loan <b>${inr(elig)}</b> (${mul}&times;) &rarr; Max Sanctioned Limit <b>${inr(sanc)}</b> (${pct}%).</div>`;
  };
  ['lr_ming', 'lr_mul', 'lr_pct'].forEach(id => m.querySelector('#' + id).addEventListener('input', updEx));
  updEx();
  m.querySelector('#lr_ok').onclick = () => {
    const code = m.querySelector('#lr_code').value.trim().toUpperCase();
    const post = m.querySelector('#lr_post').value.trim();
    if (!code || !post) { toast('Level code and post name are required', 'err'); return; }
    const next = {
      id: r.id || uid('lr'), code, post,
      minGross: Math.max(0, Number(m.querySelector('#lr_ming').value) || 0),
      maxGross: Math.max(0, Number(m.querySelector('#lr_maxg').value) || 99999999),
      maxGrossMultiple: Math.max(0.5, Number(m.querySelector('#lr_mul').value) || 2),
      maxSanctionPct: Math.min(100, Math.max(10, Number(m.querySelector('#lr_pct').value) || 75)),
      maxTenureMonths: Math.max(1, Math.min(120, Math.round(Number(m.querySelector('#lr_ten').value) || 12))),
      maxEmiPct: Math.min(80, Math.max(5, Number(m.querySelector('#lr_emi').value) || 35)),
      minServiceMonths: Math.max(0, Math.round(Number(m.querySelector('#lr_svc').value) ?? 6))
    };
    if (isEdit) co.loanConfig.gradeRules[idx] = next;
    else co.loanConfig.gradeRules.push(next);
    addCoAudit(co, 'Loan Rule Updated', `${code}: ${next.maxGrossMultiple}x gross, ${next.maxSanctionPct}% cap`);
    saveDB(); m.remove(); toast(`Saved ${code} loan rule`, 'ok'); render();
  };
}

function deleteLoanRule(coId, idx) {
  const co = getCo(coId); if (!co) return;
  const r = co.loanConfig.gradeRules?.[idx]; if (!r) return;
  confirmDlg('Delete Loan Rule?', `Remove <b>${esc(r.code)} — ${esc(r.post)}</b>?`, () => {
    co.loanConfig.gradeRules.splice(idx, 1);
    addCoAudit(co, 'Loan Rule Deleted', r.code);
    saveDB(); toast('Rule removed', 'ok'); render();
  }, 'Delete', 'bad');
}

function resetLoanRules(coId) {
  const co = getCo(coId); if (!co) return;
  confirmDlg('Reset Loan Rules?', 'Restore default 5-level Post &amp; Pay Scale loan rules (including 6-month probation rule and L1 2&times; / 75% cap)?', () => {
    co.loanConfig.gradeRules = defaultLoanGradeRules();
    co.loanConfig.minServiceMonths = 6;
    co.loanConfig.blockProbation = true;
    addCoAudit(co, 'Loan Rules Reset', 'Restored default 5-level matrix');
    saveDB(); toast('Default loan rules restored', 'ok'); render();
  }, 'Reset', 'pri');
}

function addLoanRejectReason(coId) {
  const co = getCo(coId); if (!co) return;
  const inp = document.getElementById('lc_new_rsn');
  const txt = inp?.value.trim();
  if (!txt) { toast('Enter a reason first', 'err'); return; }
  co.loanConfig.preRejectReasons = co.loanConfig.preRejectReasons || [];
  if (!co.loanConfig.preRejectReasons.includes(txt)) {
    co.loanConfig.preRejectReasons.push(txt);
    addCoAudit(co, 'Loan Reject Reason Added', txt);
    saveDB(); toast('Reason added', 'ok'); render();
  }
}

function removeLoanRejectReason(coId, idx) {
  const co = getCo(coId); if (!co) return;
  const removed = co.loanConfig.preRejectReasons.splice(idx, 1)[0];
  addCoAudit(co, 'Loan Reject Reason Removed', removed || '');
  saveDB(); toast('Reason removed', 'ok'); render();
}

function exportLoansCsv(coId) {
  const co = getCo(coId); if (!co) return;
  const rows = (co.loans || []).map(l => {
    const e = getEmp(co, l.empId);
    return [l.refNo, e?.code || '', e?.name || '', empDeptName(co, e), l.type, l.requestedAmount, l.sanctionedAmount || 0, l.disbursedAmount || 0, l.emi || 0, l.remainingBalance || 0, l.tenureMonths, l.status, l.gmRecommendation?.decision || 'Pending', l.utr || '', (l.rejectReasons || []).join('; '), l.createdAt];
  });
  csvDownload(`${co.prefix}-staff-loans-${todayLocal()}.csv`, ['RefNo', 'EmpCode', 'Employee', 'Dept', 'Type', 'Requested', 'Sanctioned', 'Disbursed', 'EMI', 'RemainingBal', 'TenureMo', 'Status', 'GM_Rec', 'UTR', 'RejectReasons', 'AppliedDate'], rows);
}

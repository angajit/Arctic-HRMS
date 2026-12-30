/* ===== Arctic HRMS — Company Staff Loans, Auto Credit Appraisal & Payroll EMI Sync ===== */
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

function canManageLoans(co = curCo()) {
  if (!co) return false;
  if (isSA()) return true;
  const rk = currentRoleKey();
  if (['coAdmin', 'fin', 'upper'].includes(rk)) return true;
  return !!canPerm('manageLoans', co);
}

function canRecommendLoan(co = curCo()) {
  if (!co) return false;
  if (isSA()) return true;
  const rk = currentRoleKey();
  if (['coAdmin', 'gm', 'hr', 'upper'].includes(rk)) return true;
  return !!canPerm('recommendLoan', co);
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

/* Auto Credit Appraisal Engine — Uses Real Employment, Salary, Deductions, Attendance & GM Data */
function calcLoanAppraisal(co, emp, reqAmount, tenureMonths, interestPct, existingLoan = null) {
  const cfg = co.loanConfig || defaultLoanConfig();
  const amt = Math.max(0, Number(reqAmount) || 0);
  const ten = Math.max(1, Math.min(Number(cfg.maxTenureMonths || 36), Math.round(Number(tenureMonths) || 1)));
  const rate = interestPct !== undefined && interestPct !== '' ? Math.max(0, Number(interestPct)) : Number(cfg.defaultInterestPct || 0);
  const { emi, totalInterest, totalPayable } = calcLoanEmi(amt, rate, ten);
  const exposure = getEmpLoanExposure(co, emp.id, existingLoan?.id || null);

  // 1. Employment History & Tenure (20 pts)
  const tenureMo = monthsBetween(emp.doj || todayLocal());
  const minMo = Number(cfg.minServiceMonths || 3);
  const warnCount = (emp.hist || []).filter(h => /warn|suspend|notice|penalty|disciplinary|absent/i.test(`${h.t} ${h.n}`)).length;
  const promoCount = (emp.hist || []).filter(h => /promot|revis|increment|award|confirm/i.test(`${h.t} ${h.n}`)).length;
  let histScore = 0;
  if (emp.status === 'Active') histScore += 10;
  else if (emp.status === 'Probation') histScore += 4;
  else histScore += 0;
  if (tenureMo >= 24) histScore += 10;
  else if (tenureMo >= 12) histScore += 8;
  else if (tenureMo >= 6) histScore += 6;
  else if (tenureMo >= minMo) histScore += 4;
  histScore = Math.max(0, Math.min(20, histScore + Math.min(2, promoCount) - warnCount * 4));
  const histStatus = emp.status === 'Suspended' || emp.status === 'Exited' || emp.status === 'Notice' ? 'bad' : (tenureMo < minMo || emp.status === 'Probation') ? 'warn' : 'ok';

  // 2. Salary & Basic Structure (20 pts)
  const ym = monthLocal();
  const s = emp.salary || { basic: 0 };
  const fullBasic = Number(s.basic || 0);
  const fullDa = Math.round(s.daMode === 'flat' ? Number(s.daFlat || 0) : fullBasic * ((Number(s.daPct) || 0) / 100));
  const fullHra = Math.round(s.hraMode === 'flat' ? Number(s.hraFlat || 0) : fullBasic * ((Number(s.hraPct) || 0) / 100));
  const fixedGross = fullBasic + fullDa + fullHra + Number(s.conv || 0) + Number(s.spec || 0) + Number(s.medical || 0) + Number(s.hostel || 0) + Number(s.otherAllow || 0);
  const basicRatio = fixedGross > 0 ? Math.round((fullBasic / fixedGross) * 100) : 0;
  const curPay = calcEmployeePayroll(co, emp, ym);
  const netBeforeLoan = Math.max(0, (curPay.net || 0) + (curPay.loanEmi || 0)); // add back active EMI so we measure cleanly once
  const baseStatDed = (curPay.pf || 0) + (curPay.esic || 0) + (curPay.pt || 0) + (curPay.tds || 0) + (curPay.customDed || 0);
  let salScore = 0;
  if (fixedGross >= 50000) salScore = 16;
  else if (fixedGross >= 30000) salScore = 14;
  else if (fixedGross >= 18000) salScore = 11;
  else if (fixedGross > 0) salScore = 8;
  if (basicRatio >= 40) salScore += 4;
  else if (basicRatio >= 25) salScore += 2;
  salScore = Math.min(20, salScore);
  const salStatus = fixedGross <= 0 ? 'bad' : fixedGross < 12000 ? 'warn' : 'ok';

  // 3. Company Deductions & Repayment Capacity / FOIR (25 pts)
  const totalDedWithLoan = baseStatDed + exposure.activeEmi + emi;
  const emiCapPct = Number(cfg.maxEmiPctOfNet || 40);
  const emiToGrossPct = fixedGross > 0 ? Math.round(((exposure.activeEmi + emi) / fixedGross) * 100) : 100;
  const totDedRatio = fixedGross > 0 ? Math.round((totalDedWithLoan / fixedGross) * 100) : 100;
  const netAfterLoan = Math.max(0, fixedGross - totalDedWithLoan);
  let dedScore = 25;
  if (emiToGrossPct > emiCapPct + 15) dedScore = 3;
  else if (emiToGrossPct > emiCapPct) dedScore = 10;
  else if (emiToGrossPct > emiCapPct * 0.75) dedScore = 18;
  if (totDedRatio > 60) dedScore -= 6;
  else if (totDedRatio > 50) dedScore -= 3;
  if (exposure.activeCount > 0) dedScore -= Math.min(6, exposure.activeCount * 3);
  dedScore = Math.max(0, Math.min(25, dedScore));
  const dedStatus = emiToGrossPct > emiCapPct || totDedRatio > 60 ? 'bad' : (emiToGrossPct > emiCapPct * 0.75 || exposure.activeCount > 0) ? 'warn' : 'ok';

  // 4. Attendance & Discipline — Last 3 Months (20 pts)
  let workDays = 0, presDays = 0, lopTotal = 0, lateTotal = 0, loggedDays = 0;
  for (let i = 0; i < 3; i++) {
    const mYm = shiftM(ym, -i);
    Object.keys(co.att || {}).forEach(k => {
      if (k.startsWith(`${emp.id}|${mYm}-`)) loggedDays++;
    });
    const sm = monthlyMuster(co, emp.id, mYm);
    const mWork = sm.totalPresent + sm.L + sm.H + sm.A;
    workDays += mWork;
    presDays += sm.totalPresent + sm.L + sm.H * 0.5;
    lopTotal += sm.lopDays;
    lateTotal += sm.late;
  }
  const hasAttLogs = loggedDays > 0;
  const attPct = !hasAttLogs ? null : (workDays > 0 ? Math.round((presDays / workDays) * 100) : 100);
  let attScore = hasAttLogs ? 20 : 14;
  if (hasAttLogs && workDays > 0) {
    if (attPct < 75) attScore = 4;
    else if (attPct < 85) attScore = 10;
    else if (attPct < 92) attScore = 15;
    else attScore = 20;
    if (lateTotal >= 10) attScore -= 4;
    else if (lateTotal >= 5) attScore -= 2;
    if (lopTotal >= 6) attScore -= 3;
  }
  attScore = Math.max(0, Math.min(20, attScore));
  const attStatus = !hasAttLogs ? 'warn' : ((attPct < 80 || lopTotal >= 6) ? 'bad' : (attPct < 92 || lateTotal >= 5) ? 'warn' : 'ok');

  // 5. General Manager (GM) Recommendation (15 pts)
  const gmRec = existingLoan?.gmRecommendation || null;
  let gmScore = 6, gmLabel = 'Pending GM Review', gmStatus = 'warn';
  if (gmRec?.decision === 'Recommended') {
    gmScore = 15; gmLabel = `Recommended by ${gmRec.by}`; gmStatus = 'ok';
  } else if (gmRec?.decision === 'Not Recommended') {
    gmScore = 0; gmLabel = `Not Recommended by ${gmRec.by}`; gmStatus = 'bad';
  }

  const score = Math.max(0, Math.min(100, histScore + salScore + dedScore + attScore + gmScore));
  const grade = score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D';
  const gradeLabel = grade === 'A' ? 'Strong Eligibility' : grade === 'B' ? 'Good Eligibility' : grade === 'C' ? 'Moderate / Caution' : 'High Risk';

  // Auto-calculated safe sanctioned limit (min of salary multiple and EMI-cap capacity, minus existing balance)
  const capByMultiple = fixedGross * Number(cfg.maxSalaryMultiple || 6);
  const availEmiBudget = Math.max(0, Math.round(fixedGross * (emiCapPct / 100)) - exposure.activeEmi);
  let capByEmi = 0;
  if (availEmiBudget > 0) {
    if (rate === 0) capByEmi = availEmiBudget * ten;
    else {
      const r = rate / 12 / 100;
      capByEmi = Math.round(availEmiBudget * ((1 - Math.pow(1 + r, -ten)) / r));
    }
  }
  const rawLimit = Math.max(0, Math.min(capByMultiple, capByEmi) - exposure.outstanding);
  // Adjust down for risk grade
  const riskFactor = ['Notice', 'Suspended', 'Exited'].includes(emp.status) ? 0 : (gmRec?.decision === 'Not Recommended' ? 0.25 : grade === 'A' ? 1 : grade === 'B' ? 0.9 : grade === 'C' ? 0.65 : 0.35);
  const suggestedLimit = Math.max(0, Math.floor((rawLimit * riskFactor) / 1000) * 1000);

  let recommendation = 'Eligible for Full Sanction';
  if (['Notice', 'Suspended', 'Exited'].includes(emp.status) || fixedGross <= 0) recommendation = 'Ineligible — Reject';
  else if (gmRec?.decision === 'Not Recommended') recommendation = 'GM Declined — Review / Reject';
  else if (suggestedLimit <= 0) recommendation = 'Limit Exhausted — Reject / Reduce Tenure';
  else if (amt > suggestedLimit) recommendation = `Sanction Partial Limit (up to ${inr(suggestedLimit)})`;
  else if (!gmRec) recommendation = 'Await GM Recommendation';
  else if (score < 50) recommendation = 'High Risk — Hold or Reject';

  return {
    score, grade, gradeLabel, recommendation,
    suggestedLimit, emi, totalInterest, totalPayable, rate, tenureMonths: ten,
    fixedGross, fullBasic, basicRatio, netBeforeLoan, netAfterLoan,
    baseStatDed, activeEmi: exposure.activeEmi, existingOutstanding: exposure.outstanding, activeLoanCount: exposure.activeCount,
    emiToGrossPct, totDedRatio, emiCapPct,
    tenureMo, attPct, lopTotal, lateTotal,
    factors: [
      { key: 'Employment History', val: `${emp.status} · ${tenureMo} mo service${warnCount ? ` · ${warnCount} warning(s)` : ''}`, earned: histScore, max: 20, status: histStatus },
      { key: 'Salary & Basic Pay', val: `Gross ${inr(fixedGross)} · Basic ${inr(fullBasic)} (${basicRatio}%)`, earned: salScore, max: 20, status: salStatus },
      { key: 'Deductions & FOIR', val: `Existing ${inr(baseStatDed + exposure.activeEmi)} · EMI/Gross ${emiToGrossPct}% (cap ${emiCapPct}%)`, earned: dedScore, max: 25, status: dedStatus },
      { key: 'Attendance (3 Mo)', val: hasAttLogs ? `${attPct}% avg · ${lopTotal} LOP · ${lateTotal} late` : 'No attendance logs yet (neutral score)', earned: attScore, max: 20, status: attStatus },
      { key: 'GM Recommendation', val: gmLabel, earned: gmScore, max: 15, status: gmStatus }
    ]
  };
}

function appraisalCardHtml(a) {
  const col = a.score >= 80 ? 'ok' : a.score >= 65 ? 'info' : a.score >= 50 ? 'warn' : 'bad';
  const fillCol = a.score >= 80 ? 'var(--ok)' : a.score >= 65 ? 'var(--blue)' : a.score >= 50 ? 'var(--warn)' : 'var(--bad)';
  return `<div class="appraisal-card mb12">
    <div class="appraisal-top">
      <div>
        <div class="row" style="gap:8px">${ic('scale')} <b>Auto Credit Appraisal</b> <span class="pill ${col}">Grade ${a.grade} · ${esc(a.gradeLabel)}</span></div>
        <div class="mu xs-t mt4">${esc(a.recommendation)}</div>
      </div>
      <div class="appraisal-score">
        <b style="color:${fillCol}">${a.score}</b><span>/100</span>
      </div>
    </div>
    <div class="bar-bg mt8 mb12" style="height:8px"><div class="bar-fg" style="width:${a.score}%;background:${fillCol}"></div></div>
    <div class="appraisal-metrics mb12">
      <div><span class="mu xs-t">Suggested Safe Limit</span><b>${inr(a.suggestedLimit)}</b></div>
      <div><span class="mu xs-t">Proposed EMI</span><b>${inr(a.emi)}/mo</b></div>
      <div><span class="mu xs-t">Net Pay After EMI</span><b>${inr(a.netAfterLoan)}</b></div>
      <div><span class="mu xs-t">Total Ded. Ratio</span><b style="color:${a.totDedRatio > 55 ? 'var(--bad)' : 'inherit'}">${a.totDedRatio}%</b></div>
    </div>
    <div class="tw"><table class="compact">
      <thead><tr><th>Appraisal Factor</th><th>Employee Record Snapshot</th><th class="n">Score</th></tr></thead>
      <tbody>${a.factors.map(f => `<tr>
        <td><b>${esc(f.key)}</b></td>
        <td class="wrap sm-t">${esc(f.val)}</td>
        <td class="n"><span class="pill ${f.status}">${f.earned}/${f.max}</span></td>
      </tr>`).join('')}</tbody>
    </table></div>
  </div>`;
}

/* Main View Router — Clean "My Loans" vs Accounts/GM Management */
function loansV() {
  const co = curCo(); if (!co) return '';
  co.loans = co.loans || [];
  co.loanConfig = { ...defaultLoanConfig(), ...(co.loanConfig || {}) };
  const me = curEmp();
  const isAcct = canManageLoans(co);
  const isGM = canRecommendLoan(co);
  const canOps = isAcct || isGM;

  // Validate active subtab
  const validTabs = [
    ...(me ? ['my'] : []),
    ...(canOps ? ['queue', 'ledger'] : []),
    ...(isAcct || isSA() ? ['policy'] : [])
  ];
  if (!validTabs.includes(loanSubTab)) loanSubTab = me ? 'my' : 'queue';

  // Simple pure Employee portal (no tabs, no appraisal, no reject-reasons, single employee only!)
  if (me && !canOps) {
    return `<div class="top">
      <div><h2>My Loans</h2><div class="sub">Apply for a staff loan and track your application status</div></div>
      <button class="b pri" onclick="openApplyLoanModal('${co.id}','${me.id}',true)">${ic('plus')} Apply for Loan</button>
    </div>
    ${myLoansHtml(co, me)}`;
  }

  // Accounts / Finance / GM / HR / Upper Authority / Super Admin Portal
  const visIds = visibleEmpIds(co);
  const scopedLoans = isAcct || isSA() ? co.loans : co.loans.filter(l => visIds.includes(l.empId));
  const pendGM = scopedLoans.filter(l => l.status === 'Pending GM Review').length;
  const pendSanc = scopedLoans.filter(l => ['Pending Sanction', 'Accepted'].includes(l.status)).length;
  const pendDisb = scopedLoans.filter(l => ['Limit Sanctioned', 'Pending Disbursement'].includes(l.status)).length;
  const activeLoans = scopedLoans.filter(l => l.status === 'Disbursement Completed' && (Number(l.remainingBalance) || 0) > 0);
  const totDisbursed = scopedLoans.filter(l => ['Disbursement Completed', 'Closed'].includes(l.status)).reduce((s, l) => s + (Number(l.disbursedAmount || l.sanctionedAmount) || 0), 0);
  const totOutstanding = activeLoans.reduce((s, l) => s + (Number(l.remainingBalance) || 0), 0);

  const tabs = [
    ...(me ? [['my', 'My Loans', 'usr']] : []),
    ['queue', `Review Queue (${pendGM + pendSanc + pendDisb})`, 'loan'],
    ['ledger', `EMI Ledger (${activeLoans.length})`, 'bank'],
    ...(isAcct || isSA() ? [['policy', 'Settings', 'sliders']] : [])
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
      <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Pending Review</span><span class="kic warn">${ic('clock')}</span></div><div class="kval">${pendGM + pendSanc}</div><div class="ksub">${pendGM} GM · ${pendSanc} Accounts</div></div>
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
      ${isAcct || isSA() ? `<button class="b g sm" style="margin-left:auto" onclick="exportLoansCsv('${co.id}')">${ic('dl')} CSV</button>` : ''}
    </div>
    <div class="card flush">
      ${list.length ? `<div class="tw"><table>
        <thead><tr><th>Ref / Date</th><th>Employee</th><th>Type</th><th class="n">Req / Sanctioned</th><th>Score &amp; GM</th><th>Status</th><th></th></tr></thead>
        <tbody>${list.map(l => {
          const e = getEmp(co, l.empId);
          const ap = e ? calcLoanAppraisal(co, e, l.sanctionedAmount || l.requestedAmount, l.sanctionedTenure || l.tenureMonths, l.sanctionedInterestPct ?? l.interestPct, l) : null;
          const gmTxt = l.gmRecommendation ? l.gmRecommendation.decision : 'Pending';
          return `<tr>
            <td><span class="mono">${esc(l.refNo || l.id)}</span><br><span class="mu xs-t">${dateLabel(l.createdAt)}</span></td>
            <td><b>${esc(e?.name || '—')}</b><br><span class="mu xs-t">${esc(e?.code || '')} · ${esc(empDeptName(co, e))}</span></td>
            <td><b>${esc(l.type)}</b><br><span class="mu xs-t">${l.tenureMonths} mo</span></td>
            <td class="n">${inr(l.requestedAmount)}${l.sanctionedAmount ? `<br><b style="color:var(--ok)">Sanc: ${inr(l.sanctionedAmount)}</b>` : ''}</td>
            <td>${ap ? `<span class="pill ${ap.score >= 65 ? 'ok' : ap.score >= 50 ? 'warn' : 'bad'}">${ap.score}/100 (${ap.grade})</span>` : '—'}<br><span class="mu xs-t">GM: ${esc(gmTxt)}</span></td>
            <td><span class="pill ${loanPillClass(l.status)}">${esc(l.status)}</span></td>
            <td class="n"><button class="b ${['Pending GM Review', 'Pending Sanction', 'Accepted', 'Limit Sanctioned', 'Pending Disbursement'].includes(l.status) ? 'pri' : 'g'} sm" onclick="openLoanDetailModal('${l.id}')">Review</button></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>` : `<div class="empty"><b>No loan applications yet</b><p>Submitted employee loan requests appear here for GM recommendation, credit appraisal, sanction, and disbursement.</p></div>`}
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
    body = `<div class="grid-2">
      <div class="card">
        <div class="card-hd"><h3>Loan Policy Rules</h3><button class="b pri sm" onclick="saveLoanPolicy('${co.id}')">Save Policy</button></div>
        <div class="fg">
          <label class="lb">Default Annual Interest (%)<input id="lc_int" type="number" step="0.25" min="0" value="${cfg.defaultInterestPct ?? 0}"></label>
          <label class="lb">Max Tenure (months)<input id="lc_ten" type="number" min="1" max="120" value="${cfg.maxTenureMonths ?? 36}"></label>
          <label class="lb">Max Salary Multiple (× Gross)<input id="lc_mul" type="number" step="0.5" min="1" value="${cfg.maxSalaryMultiple ?? 6}"></label>
          <label class="lb">Max EMI Cap (% of Gross)<input id="lc_cap" type="number" min="5" max="80" value="${cfg.maxEmiPctOfNet ?? 40}"></label>
          <label class="lb">Min Service Tenure (months)<input id="lc_min" type="number" min="0" value="${cfg.minServiceMonths ?? 3}"></label>
        </div>
      </div>
      <div class="card">
        <div class="card-hd"><h3>Saved Rejection Reasons (${cfg.preRejectReasons.length})</h3></div>
        <div class="rej-add-row mb12">
          <input id="lc_new_rsn" placeholder="Add new rejection reason...">
          <button class="b pri sm" onclick="addLoanRejectReason('${co.id}')">${ic('plus')} Add</button>
        </div>
        <div style="display:grid;gap:6px">
          ${cfg.preRejectReasons.map((rsn, idx) => `<div class="rej-row">
            <span class="sm-t">${esc(rsn)}</span>
            <button type="button" class="b bad-g sm" title="Remove reason" onclick="removeLoanRejectReason('${co.id}',${idx})">${ic('trash')}</button>
          </div>`).join('')}
        </div>
      </div>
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
  return `<div class="grid mb16">
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Active Balance</span><span class="kic warn">${ic('loan')}</span></div><div class="kval">${inr(exp.outstanding)}</div><div class="ksub">${exp.activeCount} active loan(s)</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Monthly EMI</span><span class="kic">${ic('pay')}</span></div><div class="kval">${inr(exp.activeEmi)}</div><div class="ksub">Deducted via payroll</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Pending Requests</span><span class="kic ${exp.pendingCount ? 'warn' : 'ok'}">${ic('clock')}</span></div><div class="kval">${exp.pendingCount}</div><div class="ksub">In review</div></div>
  </div>
  <div class="card flush">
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
  </div>`;
}

function openApplyLoanModal(coId, presetEmpId = null, selfOnly = false) {
  const co = getCo(coId || curCo()?.id); if (!co) return;
  const me = curEmp();
  // Always lock to the logged-in employee when selfOnly or when no headless admin is acting
  const allowPickOther = !selfOnly && !me && (canManageLoans(co) || isSA());
  const emps = allowPickOther ? co.emps.filter(e => e.status !== 'Exited') : (me ? [me] : []);
  if (!emps.length) { toast('No active employee found to apply for loan', 'err'); return; }
  const cfg = co.loanConfig || defaultLoanConfig();
  const initEmpId = (!allowPickOther && me) ? me.id : (presetEmpId && emps.some(e => e.id === presetEmpId) ? presetEmpId : emps[0].id);
  const initEmp = getEmp(co, initEmpId);

  const m = modal(`<div class="mhd"><div><h3>Apply for Loan</h3><div class="mu sm-t">Simple request form — sent to GM &amp; Accounts for review</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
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
    const calc = calcLoanEmi(amt, rate, ten);
    m.querySelector('#ln_preview').innerHTML = `${ic('loan')}<div>Estimated EMI: <b>${inr(calc.emi)} / month</b> (${ten} months${rate > 0 ? ` @ ${rate}% p.a.` : ', 0% interest'}) &middot; Total repayable: <b>${inr(calc.totalPayable)}</b></div>`;
  };
  ['ln_emp', 'ln_amt', 'ln_ten'].forEach(id => m.querySelector('#' + id)?.addEventListener('input', updatePrev));
  m.querySelector('#ln_emp')?.addEventListener('change', updatePrev);
  updatePrev();

  m.querySelector('#ln_rev').onclick = () => {
    const emp = getEmp(co, m.querySelector('#ln_emp').value); if (!emp) return;
    const type = m.querySelector('#ln_type').value;
    const amt = Math.round(Number(m.querySelector('#ln_amt').value || 0));
    const ten = Math.max(1, Math.min(Number(cfg.maxTenureMonths || 36), Math.round(Number(m.querySelector('#ln_ten').value || 12))));
    const startMonth = m.querySelector('#ln_sm').value || shiftM(monthLocal(), 1);
    const purpose = m.querySelector('#ln_why').value.trim();
    if (!(amt >= 500)) { toast('Enter amount of at least ₹500', 'err'); return; }
    if (!purpose) { toast('Please provide a short purpose', 'err'); return; }

    const ap = calcLoanAppraisal(co, emp, amt, ten, cfg.defaultInterestPct || 0);
    const dept = getDept(co, emp.deptId);
    const hasGM = !!(dept?.gmId && dept.gmId !== emp.id) || co.emps.some(x => x.role === 'General Manager' && x.id !== emp.id && x.status !== 'Exited');
    const initStatus = hasGM ? 'Pending GM Review' : 'Pending Sanction';

    reviewSubmitModal('Confirm Loan Request', [
      ['Applicant', `${esc(emp.name)} (${esc(emp.code)})`],
      ['Loan Type', esc(type)],
      ['Amount', `<b>${inr(amt)}</b> (${ten} months${ap.rate > 0 ? ` @ ${ap.rate}% p.a.` : ', 0% interest'})`],
      ['Estimated EMI', `${inr(ap.emi)} / month (starts ${startMonth})`],
      ['Sent To', esc(initStatus)],
      ['Purpose', esc(purpose)]
    ], '', 'Submit Request', () => {
      co.loans = co.loans || [];
      const seq = co.loans.length + 1;
      const loan = {
        id: uid('ln'),
        refNo: `LN/${co.prefix}/${String(seq).padStart(3, '0')}`,
        empId: emp.id,
        type,
        requestedAmount: amt,
        tenureMonths: ten,
        interestPct: Number(cfg.defaultInterestPct || 0),
        purpose,
        status: initStatus,
        gmRecommendation: null,
        sanctionedAmount: 0,
        sanctionedTenure: ten,
        sanctionedInterestPct: Number(cfg.defaultInterestPct || 0),
        emi: ap.emi,
        totalPayable: ap.totalPayable,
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
        appraisalSnapshot: ap,
        history: [{ at: nowStamp(), by: currentActorName(), action: 'Application Submitted', note: `${type} · ${inr(amt)} for ${ten} mo — routed to ${initStatus}` }],
        createdAt: todayLocal()
      };
      co.loans.push(loan);
      addCoAudit(co, 'Loan Applied', `${loan.refNo} · ${emp.code} · ${inr(amt)} (${initStatus})`);
      saveDB(); m.remove(); toast(`Loan ${loan.refNo} submitted (${initStatus})`, 'ok'); render();
    });
  };
}

function openLoanDetailModal(loanId, coOverride = null) {
  const co = coOverride || curCo(); if (!co) return;
  const loan = getLoanById(co, loanId); if (!loan) return;
  const emp = getEmp(co, loan.empId); if (!emp) return;
  const me = curEmp();
  const isAcct = canManageLoans(co);
  const isGM = canRecommendLoan(co) && (!me || me.id !== loan.empId || isSA());
  const isSelf = me && me.id === loan.empId;

  const evalAmt = loan.sanctionedAmount || loan.requestedAmount;
  const evalTen = loan.sanctionedTenure || loan.tenureMonths;
  const evalRate = loan.sanctionedInterestPct ?? loan.interestPct ?? 0;
  const ap = calcLoanAppraisal(co, emp, evalAmt, evalTen, evalRate, loan);

  const canGmAct = isGM && ['Pending GM Review', 'Pending Sanction'].includes(loan.status) && !loan.gmRecommendation;
  const canAccept = isAcct && ['Pending GM Review', 'Pending Sanction'].includes(loan.status);
  const canSanction = isAcct && ['Pending GM Review', 'Pending Sanction', 'Accepted'].includes(loan.status);
  const canMoveDisb = isAcct && ['Accepted', 'Limit Sanctioned'].includes(loan.status);
  const canDisburse = isAcct && ['Limit Sanctioned', 'Pending Disbursement', 'Accepted'].includes(loan.status);
  const canReject = (isAcct || isSA()) && ['Pending GM Review', 'Pending Sanction', 'Accepted', 'Limit Sanctioned', 'Pending Disbursement'].includes(loan.status);
  const canWithdraw = isSelf && ['Pending GM Review', 'Pending Sanction'].includes(loan.status);

  const infoRows = [
    ['Applicant', `<b>${esc(emp.name)}</b> (${esc(emp.code)}) · ${esc(empDeptName(co, emp))}`],
    ['Designation / Status', `${esc(emp.des)} · <span class="pill ${emp.status}">${esc(emp.status)}</span>`],
    ['Loan Type', esc(loan.type)],
    ['Requested', `<b>${inr(loan.requestedAmount)}</b> · ${loan.tenureMonths} months @ ${loan.interestPct}% p.a.`],
    ['Purpose', esc(loan.purpose)],
    ['Bank A/C for Payout', emp.bank ? `${esc(emp.bankName || 'Bank')} · <span class="mono">${esc(emp.bank)}</span> / <span class="mono">${esc(emp.ifsc || '—')}</span>` : '<span style="color:var(--warn)">Not updated</span>'],
    ...(loan.gmRecommendation ? [['GM Recommendation', `<span class="pill ${loan.gmRecommendation.decision === 'Recommended' ? 'ok' : 'bad'}">${esc(loan.gmRecommendation.decision)}</span> by ${esc(loan.gmRecommendation.by)} (${esc(loan.gmRecommendation.at)})${loan.gmRecommendation.note ? `<br><span class="xs-t mu">${esc(loan.gmRecommendation.note)}</span>` : ''}`]] : []),
    ...(loan.sanctionedAmount ? [['Sanctioned Limit', `<b style="color:var(--ok)">${inr(loan.sanctionedAmount)}</b> · ${loan.sanctionedTenure} mo @ ${loan.sanctionedInterestPct}% · EMI <b>${inr(loan.emi)}/mo</b> (Total ${inr(loan.totalPayable)})`]] : []),
    ...(loan.status === 'Disbursement Completed' || loan.status === 'Closed' ? [['Disbursement', `<b style="color:var(--ok)">${inr(loan.disbursedAmount)}</b> on ${dateLabel(loan.disbursedDate)} via ${esc(loan.disburseMode)} · Ref: <span class="mono">${esc(loan.utr || '—')}</span> · Remaining: <b>${inr(loan.remainingBalance)}</b>`]] : []),
    ...(loan.status === 'Rejected' ? [['Rejection Reason(s)', `<div style="color:var(--bad)"><b>${(loan.rejectReasons || []).map(esc).join('; ') || 'Declined'}</b>${loan.rejectNote ? `<br>${esc(loan.rejectNote)}` : ''}</div>`]] : [])
  ];

  const repayHtml = (loan.repayments || []).length ? `<div class="card flush mt12"><div class="card-hd" style="padding:12px 14px 0"><b class="sm-t">Repayment Ledger (${loan.repayments.length})</b></div>
    <div class="tw mt8"><table class="compact"><thead><tr><th>Date</th><th>Month / Source</th><th>Ref / Note</th><th class="n">Amount</th><th class="n">Balance After</th></tr></thead>
    <tbody>${loan.repayments.slice().reverse().map(r => `<tr>
      <td>${esc(r.date)}</td><td>${esc(r.ym || '—')} · ${esc(r.source)}</td><td class="xs-t">${esc(r.note || '—')}</td>
      <td class="n"><b style="color:var(--ok)">${inr(r.amount)}</b></td><td class="n">${inr(r.balanceAfter)}</td>
    </tr>`).join('')}</tbody></table></div></div>` : '';

  const histHtml = `<div class="timeline mt8">${(loan.history || []).map(h => `<div class="tl-item"><span class="tl-dot ${/Approved|Accepted|Sanctioned|Completed|Recommended|Repayment/i.test(h.action) ? 'ok' : /Rejected|Withdrawn|Not Recommended/i.test(h.action) ? 'bad' : ''}"></span><div><b>${esc(h.action)}</b> by ${esc(h.by)}<div class="mu xs-t">${esc(h.at)}${h.note ? ' — ' + esc(h.note) : ''}</div></div></div>`).join('')}</div>`;

  const m = modal(`<div class="mhd"><div><h3>Loan ${esc(loan.refNo || loan.id)} <span class="pill ${loanPillClass(loan.status)}">${loanStatusIcon(loan.status)} ${esc(loan.status)}</span></h3><div class="mu sm-t">${esc(co.name)} · Submitted ${dateLabel(loan.createdAt)}</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    ${(isAcct || isGM || isSA()) ? appraisalCardHtml(ap) : ''}
    <div class="card flush mb12"><div class="tw"><table class="compact">${infoRows.map(([k, v]) => `<tr><td class="mu" style="width:32%">${esc(k)}</td><td class="wrap">${v}</td></tr>`).join('')}</table></div></div>
    ${repayHtml}
    <div class="mt12"><b class="sm-t">Activity Timeline</b>${histHtml}</div>
    <div class="mft" style="flex-wrap:wrap">
      ${canWithdraw ? `<button class="b bad-g" id="ld_wd">Withdraw</button>` : ''}
      ${canReject ? `<button class="b bad" id="ld_rej">${ic('xCircle')} Reject</button>` : ''}
      ${canGmAct ? `<button class="b warn" id="ld_gm">${ic('award')} GM Recommend / Decline</button>` : ''}
      ${canAccept ? `<button class="b g" id="ld_acc">Mark Accepted</button>` : ''}
      ${canSanction ? `<button class="b pri" id="ld_sanc">${ic('scale')} Sanction Limit</button>` : ''}
      ${canMoveDisb ? `<button class="b g" id="ld_pdisb">Pending Disbursement</button>` : ''}
      ${canDisburse ? `<button class="b ok" id="ld_disb">${ic('bank')} Complete Disbursement</button>` : ''}
      <button class="b g" onclick="closeM()">Close</button>
    </div>`, 'xl');

  m.querySelector('#ld_wd')?.addEventListener('click', () => {
    confirmDlg('Withdraw Loan Application?', `Withdraw <b>${esc(loan.refNo)}</b>?`, () => {
      loan.status = 'Withdrawn';
      loan.history.push({ at: nowStamp(), by: currentActorName(), action: 'Withdrawn', note: 'Withdrawn by applicant' });
      addCoAudit(co, 'Loan Withdrawn', loan.refNo);
      saveDB(); m.remove(); toast('Loan withdrawn', 'ok'); render();
    }, 'Withdraw', 'bad');
  });

  m.querySelector('#ld_gm')?.addEventListener('click', () => {
    const gmM = modal(`<div class="mhd"><h3>GM Recommendation — ${esc(loan.refNo)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
      <p class="sm-t mu" style="margin-top:0">Provide your recommendation based on employee conduct, reliability, and department standing.</p>
      <label class="lb mb12">Recommendation Decision<select id="gm_dec"><option value="Recommended">Recommended — Support Loan Request</option><option value="Not Recommended">Not Recommended — Advise Caution / Reject</option></select></label>
      <label class="lb">Remarks / Feedback *<textarea id="gm_note" placeholder="e.g. Reliable performer, consistent attendance, recommend sanctioning limit"></textarea></label>
      <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="gm_ok">Save Recommendation</button></div>`);
    gmM.querySelector('#gm_ok').onclick = () => {
      const dec = gmM.querySelector('#gm_dec').value;
      const note = gmM.querySelector('#gm_note').value.trim();
      if (!note) { toast('Please add recommendation remarks', 'err'); return; }
      loan.gmRecommendation = { decision: dec, by: currentActorName(), at: nowStamp(), note };
      if (loan.status === 'Pending GM Review') loan.status = 'Pending Sanction';
      loan.history.push({ at: nowStamp(), by: currentActorName(), action: `GM ${dec}`, note });
      addCoAudit(co, `Loan GM ${dec}`, `${loan.refNo}: ${note}`);
      saveDB(); gmM.remove(); m.remove(); toast(`GM feedback recorded (${dec})`, 'ok'); render();
    };
  });

  m.querySelector('#ld_acc')?.addEventListener('click', () => {
    loan.status = 'Accepted';
    loan.sanctionedAmount = loan.sanctionedAmount || loan.requestedAmount;
    loan.sanctionedTenure = loan.sanctionedTenure || loan.tenureMonths;
    loan.sanctionedInterestPct = loan.sanctionedInterestPct ?? loan.interestPct ?? 0;
    const calc = calcLoanEmi(loan.sanctionedAmount, loan.sanctionedInterestPct, loan.sanctionedTenure);
    loan.emi = calc.emi; loan.totalPayable = calc.totalPayable;
    loan.history.push({ at: nowStamp(), by: currentActorName(), action: 'Accepted by Accounts', note: `Accepted ${inr(loan.sanctionedAmount)} for ${loan.sanctionedTenure} mo` });
    addCoAudit(co, 'Loan Accepted', `${loan.refNo} (${inr(loan.sanctionedAmount)})`);
    saveDB(); m.remove(); toast('Loan marked Accepted', 'ok'); render();
  });

  m.querySelector('#ld_sanc')?.addEventListener('click', () => {
    const sm = modal(`<div class="mhd"><h3>Sanction Loan Limit — ${esc(loan.refNo)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
      <div class="callout info mb12">${ic('scale')}<div>Requested: <b>${inr(loan.requestedAmount)}</b> &middot; Auto-Suggested Safe Limit: <b>${inr(ap.suggestedLimit)}</b> (Score ${ap.score}/100, Grade ${ap.grade})</div></div>
      <div class="fg">
        <label class="lb">Sanctioned Limit (₹) *<input id="sl_amt" type="number" min="500" value="${ap.suggestedLimit > 0 ? Math.min(loan.requestedAmount, ap.suggestedLimit) : loan.requestedAmount}"></label>
        <label class="lb">Tenure (months) *<input id="sl_ten" type="number" min="1" max="120" value="${loan.sanctionedTenure || loan.tenureMonths}"></label>
        <label class="lb">Annual Interest (%)<input id="sl_int" type="number" step="0.25" min="0" value="${loan.sanctionedInterestPct ?? loan.interestPct ?? 0}"></label>
        <label class="lb">EMI Start Month<input id="sl_sm" type="month" value="${loan.emiStartMonth || shiftM(monthLocal(), 1)}"></label>
        <label class="lb span2">Sanction Terms / Notes<textarea id="sl_note" placeholder="e.g. Partial limit sanctioned per 40% salary deduction cap"></textarea></label>
      </div>
      <div id="sl_prev" class="callout ok mt12"></div>
      <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="sl_ok">Confirm Limit Sanctioned</button></div>`);
    const upd = () => {
      const amt = Number(sm.querySelector('#sl_amt').value || 0);
      const ten = Number(sm.querySelector('#sl_ten').value || 1);
      const rate = Number(sm.querySelector('#sl_int').value || 0);
      const calc = calcLoanEmi(amt, rate, ten);
      sm.querySelector('#sl_prev').innerHTML = `${ic('check')}<div>EMI: <b>${inr(calc.emi)}/mo</b> &middot; Interest: <b>${inr(calc.totalInterest)}</b> &middot; Total Payable: <b>${inr(calc.totalPayable)}</b></div>`;
    };
    ['sl_amt', 'sl_ten', 'sl_int'].forEach(id => sm.querySelector('#' + id).addEventListener('input', upd));
    upd();
    sm.querySelector('#sl_ok').onclick = () => {
      const amt = Math.round(Number(sm.querySelector('#sl_amt').value || 0));
      const ten = Math.max(1, Math.round(Number(sm.querySelector('#sl_ten').value || 1)));
      const rate = Math.max(0, Number(sm.querySelector('#sl_int').value || 0));
      if (!(amt >= 500)) { toast('Enter valid sanction amount', 'err'); return; }
      const calc = calcLoanEmi(amt, rate, ten);
      loan.sanctionedAmount = amt; loan.sanctionedTenure = ten; loan.sanctionedInterestPct = rate;
      loan.emi = calc.emi; loan.totalPayable = calc.totalPayable;
      loan.emiStartMonth = sm.querySelector('#sl_sm').value || shiftM(monthLocal(), 1);
      loan.status = 'Limit Sanctioned';
      loan.history.push({ at: nowStamp(), by: currentActorName(), action: 'Limit Sanctioned', note: `${inr(amt)} · ${ten} mo @ ${rate}% (EMI ${inr(calc.emi)}/mo). ${sm.querySelector('#sl_note').value.trim()}` });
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
  Object.assign(co.loanConfig, {
    defaultInterestPct: Math.max(0, g('lc_int')),
    maxTenureMonths: Math.max(1, Math.min(120, Math.round(g('lc_ten') || 36))),
    maxSalaryMultiple: Math.max(1, g('lc_mul') || 6),
    maxEmiPctOfNet: Math.max(5, Math.min(80, g('lc_cap') || 40)),
    minServiceMonths: Math.max(0, Math.round(g('lc_min')))
  });
  addCoAudit(co, 'Loan Policy Updated', `Max ${co.loanConfig.maxSalaryMultiple}x gross, EMI cap ${co.loanConfig.maxEmiPctOfNet}%`);
  saveDB(); toast('Loan policy saved', 'ok'); render();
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

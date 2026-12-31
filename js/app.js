/* ===== Arctic HRMS — Main Router, Chrome, Dashboard, Theme & Bootstrap ===== */
'use strict';

let tab = 'dash';

function go(nextTab) {
  flashTopLoader(220);
  tab = nextTab;
  closeAll();
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function renderKeepFocus(elId) {
  const prev = document.getElementById(elId);
  const start = prev?.selectionStart ?? null;
  const end = prev?.selectionEnd ?? null;
  render();
  const next = document.getElementById(elId);
  if (next) {
    next.focus();
    if (start !== null && end !== null && typeof next.setSelectionRange === 'function') {
      try { next.setSelectionRange(start, end); } catch (e) {}
    }
  }
}

function currentThemeId() {
  const cur = document.documentElement.getAttribute('data-theme');
  return THEMES.some(t => t.id === cur) ? cur : 'light';
}

function setTheme(themeId) {
  const valid = THEMES.some(t => t.id === themeId) ? themeId : 'light';
  document.documentElement.setAttribute('data-theme', valid);
  lsSet(THEME_KEY, valid);
  render();
}

function toggleTheme() {
  const cur = currentThemeId();
  setTheme(cur === 'dark' ? 'light' : 'dark');
}

function applySavedTheme() {
  const saved = lsGet(THEME_KEY);
  const valid = THEMES.some(t => t.id === saved) ? saved : 'light';
  document.documentElement.setAttribute('data-theme', valid);
}

function openThemeModal() {
  const cur = currentThemeId();
  const m = modal(`<div class="mhd"><div><h3>Workspace Theme</h3><div class="mu sm-t">Flat corporate color themes — saved automatically on this device</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="theme-grid">
      ${THEMES.map(t => `<button type="button" class="theme-opt ${cur === t.id ? 'on' : ''}" data-tid="${t.id}">
        <div class="theme-swatch" style="background:${t.bg};border-color:${t.nav}33">
          <span class="ts-nav" style="background:${t.nav}"></span>
          <span class="ts-body">
            <span class="ts-card" style="background:${t.card}"></span>
            <span class="ts-acc" style="background:${t.accent}"></span>
          </span>
        </div>
        <div class="theme-meta">
          <b>${esc(t.name)} ${cur === t.id ? `<span class="theme-chk">${ic('check')}</span>` : ''}</b>
          <span class="mu xs-t">${esc(t.desc)}</span>
        </div>
      </button>`).join('')}
    </div>
    <div class="mft"><span class="mu xs-t" style="margin-right:auto">A4 payslips always print in classic black &amp; white.</span><button class="b pri sm" onclick="closeM()">Done</button></div>`);
  m.querySelectorAll('.theme-opt').forEach(btn => {
    btn.onclick = () => {
      setTheme(btn.dataset.tid);
      m.remove();
      toast(`Theme changed to ${THEMES.find(x => x.id === btn.dataset.tid)?.name || btn.dataset.tid}`, 'ok');
    };
  });
}

function greetWord() {
  const h = new Date().getHours();
  return h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
}

/* Company Dashboard */
function dash() {
  const co = curCo(); if (!co) return '';
  const ids = visibleEmpIds(co);
  const me = curEmp();
  const actEmps = co.emps.filter(e => ids.includes(e.id) && e.status !== 'Exited');
  const today = todayLocal();
  const ym = monthLocal();
  const presentToday = actEmps.filter(e => ['P', 'WFH', 'OD', 'H'].includes(attStatusFor(co, e, today))).length;
  const pendAppr = pendingApprovalsForMeCount(co);
  const canSal = canPerm('viewSal', co) || isSA();
  const payrollBurn = actEmps.reduce((a, e) => { const c = calcEmployeePayroll(co, e, ym); return a + (c.frozen ? 0 : c.net); }, 0);
  const openTix = co.tickets.filter(t => t.status === 'Open' && (canPerm('resolveTix', co) || ids.includes(t.empId))).length;

  let kpis = [];
  if (me && me.role === 'Employee') {
    const sm = monthlyMuster(co, me.id, ym);
    const totAvail = co.leavePolicies.filter(p => p.code !== 'LOP' && p.active !== false).reduce((a, p) => a + getLeaveBalanceObj(co, me.id, p.code).available, 0);
    const myNet = calcEmployeePayroll(co, me, ym).net;
    kpis = [
      { ic: 'att', cls: '', lbl: 'Days Present', val: `${sm.totalPresent} d`, sub: `${sm.lopDays} LOP &middot; ${sm.late} late`, go: 'att' },
      { ic: 'lv', cls: 'ok', lbl: 'Leave Balance', val: `${totAvail} d`, sub: 'Available across policies', go: 'lv' },
      { ic: 'pay', cls: 'warn', lbl: `Est. Net Pay`, val: inr(myNet), sub: `${monthLabel(ym)} &middot; ${co.payrollRuns?.[ym]?.status || 'Draft'}`, go: 'pay' },
      { ic: 'desk', cls: '', lbl: 'Open Requests', val: openTix, sub: 'Helpdesk tickets', go: 'desk' }
    ];
  } else {
    kpis = [
      { ic: 'emp', cls: '', lbl: 'Active Workforce', val: actEmps.length, sub: `${co.depts.filter(d => !d.archived).length} departments &middot; ${co.shifts.length} shifts`, go: canModule('emp', co) ? 'emp' : 'dash' },
      { ic: 'att', cls: 'ok', lbl: 'Present Today', val: presentToday, sub: `${actEmps.length ? Math.round(presentToday / actEmps.length * 100) : 0}% attendance rate`, go: canModule('att', co) ? 'att' : 'dash' },
      { ic: 'appr', cls: pendAppr ? 'warn' : 'ok', lbl: 'Pending Approvals', val: pendAppr, sub: pendAppr ? 'Awaiting your review' : 'All caught up', go: canModule('appr', co) ? 'appr' : 'dash' },
      canSal
        ? { ic: 'pay', cls: '', lbl: 'Monthly Payroll', val: inr(payrollBurn), sub: `${monthLabel(ym)} &middot; ${co.payrollRuns?.[ym]?.status || 'Draft'}`, go: canModule('pay', co) ? 'pay' : 'dash' }
        : { ic: 'desk', cls: '', lbl: 'Open Tickets', val: openTix, sub: 'Helpdesk queue', go: canModule('desk', co) ? 'desk' : 'dash' }
    ];
  }

  // Department headcount breakdown (non-employee)
  let deptBlock = '';
  if (!me || me.role !== 'Employee') {
    const counts = {};
    actEmps.forEach(e => { const dn = empDeptName(co, e); counts[dn] = (counts[dn] || 0) + 1; });
    const entries = Object.entries(counts);
    const mx = Math.max(...entries.map(x => x[1]), 1);
    deptBlock = `<div class="card"><div class="card-hd"><h3>Headcount by Department</h3>${canModule('org', co) ? `<button class="b g sm" onclick="go('org')">Org Chart &rarr;</button>` : ''}</div>
      ${entries.length ? `<div style="display:grid;gap:11px">${entries.map(([k, n]) => `<div class="bar-row"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(k)}</span><div class="bar-bg"><div class="bar-fg" style="width:${Math.max(10, Math.round(n / mx * 100))}%"></div></div><b style="text-align:right">${n}</b></div>`).join('')}</div>` : '<div class="mu sm-t">No employees added yet. Add employees to view department analytics.</div>'}
    </div>`;
  }

  // Operational alerts (only shown when real actionable items exist)
  const alerts = [];
  if (!me || me.role !== 'Employee') {
    const pendDocs = (co.documents || []).filter(d => d.status === 'Pending Review').length;
    if (pendDocs && canModule('docs', co)) alerts.push({ txt: `${pendDocs} document(s) pending verification`, go: 'docs' });
    const actExits = (co.separations || []).filter(s => !['Settled', 'Withdrawn', 'Rejected'].includes(s.status)).length;
    if (actExits && canModule('exit', co)) alerts.push({ txt: `${actExits} active separation / FnF case(s)`, go: 'exit' });
    const expDocs = (co.documents || []).filter(d => d.expiryDate && d.expiryDate <= formatLocalDate(new Date(Date.now() + 30 * 86400000))).length;
    if (expDocs && canModule('docs', co)) alerts.push({ txt: `${expDocs} document(s) expiring within 30 days or expired`, go: 'docs' });
    const probEmps = actEmps.filter(e => e.status === 'Probation').length;
    if (probEmps && canModule('emp', co)) alerts.push({ txt: `${probEmps} employee(s) currently on probation`, go: 'emp' });
  } else {
    const unackedPol = (co.policies || []).filter(p => p.requiresAck && !(p.acks || []).some(a => a.empId === me.id)).length;
    if (unackedPol && canModule('docs', co)) alerts.push({ txt: `${unackedPol} mandatory company policy waiting for your acknowledgment`, go: 'docs' });
  }
  const alertsHtml = alerts.length ? `<div class="alert-strip sec">${alerts.map(a => `<button class="alert-item" onclick="go('${a.go}')">${ic('alertCircle', 'i sm')}<span>${esc(a.txt)}</span></button>`).join('')}</div>` : '';

  // Announcements & upcoming holidays
  const platNotices = (DB.platform.broadcasts || []).filter(b => b.active && (b.target === 'all' || (Array.isArray(b.target) && b.target.includes(co.id))));
  const combinedAnn = [
    ...platNotices.map(b => ({ title: `[Platform] ${b.title}`, body: b.body, date: b.date, pinned: b.priority === 'Urgent' || b.priority === 'Notice' })),
    ...co.announcements
  ];
  const upcomingHols = (co.holidays || []).filter(h => h.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const curMM = today.slice(5, 7), curYM = today.slice(0, 7);
  const bdays = actEmps.filter(e => e.dob && e.dob.slice(5, 7) === curMM);
  const annivs = actEmps.filter(e => e.doj && e.doj.slice(0, 4) < today.slice(0, 4) && e.doj.slice(5, 7) === curMM);
  const joiners = actEmps.filter(e => e.doj && e.doj.slice(0, 7) === curYM);
  const celebItems = [
    ...bdays.map(e => `${e.name} — Birthday (${e.dob.slice(8, 10)}/${e.dob.slice(5, 7)})`),
    ...annivs.map(e => `${e.name} — Work Anniversary (${Number(today.slice(0, 4)) - Number(e.doj.slice(0, 4))} yr)`),
    ...joiners.map(e => `${e.name} — Joined ${dateLabel(e.doj)}`)
  ].slice(0, 4);
  const annBlock = `<div class="card"><div class="card-hd"><h3>Notices, Holidays &amp; Milestones</h3>${canModule('desk', co) ? `<button class="b g sm" onclick="go('desk')">View All &rarr;</button>` : ''}</div>
    ${combinedAnn.length ? `<div class="timeline">${combinedAnn.slice(0, 2).map(a => `<div class="tl-item"><span class="tl-dot ${a.pinned ? 'warn' : ''}"></span><div><b>${esc(a.title)}</b><div class="mu sm-t">${esc(a.body)}</div><div class="mu xs-t mt8">${esc(a.date)}</div></div></div>`).join('')}</div>` : '<div class="mu sm-t">No announcements posted yet.</div>'}
    ${upcomingHols.length ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--bd)"><div class="xs-t mu mb8"><b>Upcoming Holidays</b></div>${upcomingHols.map(h => `<div class="chk-row"><span>${esc(h.name)}</span><span class="mono xs-t mu">${esc(dateLabel(h.date))}</span></div>`).join('')}</div>` : ''}
    ${celebItems.length ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--bd)"><div class="xs-t mu mb8"><b>${ic('gift', 'i sm')} This Month's Milestones</b></div>${celebItems.map(txt => `<div class="chk-row"><span>${esc(txt)}</span></div>`).join('')}</div>` : ''}
  </div>`;

  // Quick actions
  const qa = [];
  if (me) {
    const am = co.settings?.attMode || 'biometric_temp_manual';
    if (am === 'biometric_temp_manual') qa.push({ ic: 'att', lbl: 'Manual Punch (Temp)', fn: 'punchModal()' });
    else if (am === 'manual_allowed') qa.push({ ic: 'att', lbl: 'Mark Attendance', fn: 'punchModal()' });
    qa.push({ ic: 'lv', lbl: 'Apply Leave', fn: 'openApplyLeaveModal()' });
    if (canModule('loans', co)) qa.push({ ic: 'loan', lbl: 'My Loans', fn: "go('loans')" });
    else qa.push({ ic: 'exp', lbl: 'Submit Expense', fn: 'openNewExpenseModal()' });
    qa.push({ ic: 'doc', lbl: 'View Payslip', fn: `openPayslip('${co.id}','${me.id}','${ym}')` });
  } else {
    if (canModule('emp', co) && canPerm('editEmp', co)) qa.push({ ic: 'emp', lbl: 'Add Employee', fn: `openEmpFormModal('${co.id}')` });
    if (canModule('docs', co)) qa.push({ ic: 'folder', lbl: 'Documents & Letters', fn: "go('docs')" });
    if (canModule('shifts', co)) qa.push({ ic: 'shift', lbl: 'Shift Management', fn: "go('shifts')" });
    if (canModule('pay', co)) qa.push({ ic: 'pay', lbl: 'Payroll & Compliance', fn: "go('pay')" });
  }

  // Framed PENDING FOR APPROVAL box (exact enterprise box pattern, theme colors — no pink)
  const isPureEmp = !!(me && me.role === 'Employee');
  let pendingFrameHtml = '';
  if (!isPureEmp || pendAppr > 0) {
    const allApprItems = collectAllApprovalItems(co);
    const pLeaves = allApprItems.filter(x => x.kind === 'leave' && x.status === 'Pending' && canActOnStep(co, x.req, 'leave')).length;
    const pReg = allApprItems.filter(x => x.kind === 'regularization' && x.status === 'Pending' && canActOnStep(co, x.req, 'regularization')).length;
    const pExp = allApprItems.filter(x => x.kind === 'expense' && x.status === 'Pending' && canActOnStep(co, x.req, 'expense')).length;
    const pSal = allApprItems.filter(x => x.kind === 'salaryRevision' && x.status === 'Pending' && canActOnStep(co, x.req, 'salaryRevision')).length;
    const pLoans = (typeof canManageLoans === 'function' && canManageLoans(co))
      ? (co.loans || []).filter(l => ['Pending GM Review', 'Pending Sanction', 'Accepted', 'Limit Sanctioned', 'Pending Disbursement'].includes(l.status)).length
      : null;
    const pendChips = [
      { lbl: 'Leave Approvals', cnt: pLeaves, fn: "go('appr')" },
      { lbl: 'Attendance Reg.', cnt: pReg, fn: "go('appr')" },
      { lbl: 'Expense Claims', cnt: pExp, fn: "go('appr')" },
      { lbl: 'Salary Revisions', cnt: pSal, fn: "go('appr')" },
      ...(pLoans !== null ? [{ lbl: 'Staff Loans', cnt: pLoans, fn: "go('loans')" }] : [])
    ];
    pendingFrameHtml = `<div class="ent-frame sec">
      <div class="ent-frame-title">PENDING FOR APPROVAL</div>
      <div class="ent-frame-row">${pendChips.map(ch => `<button type="button" class="ent-pchip" onclick="${ch.fn}"><span>${esc(ch.lbl)}</span><span class="ent-chev">&raquo;</span><span class="ent-cnt ${ch.cnt > 0 ? 'bad' : 'ok'}">${ch.cnt}</span></button>`).join('')}</div>
    </div>`;
  }

  // Dense 3-column live workforce / leave matrix box
  let matrixHtml = '';
  if (isPureEmp) {
    const sm = monthlyMuster(co, me.id, ym);
    const balItems = co.leavePolicies.filter(p => p.code !== 'LOP' && p.active !== false).slice(0, 6).map(p => ({
      lbl: p.name, val: getLeaveBalanceObj(co, me.id, p.code).available, cls: 'navy'
    }));
    const mRows = [
      ...balItems,
      { lbl: 'Days Present (Mo)', val: sm.totalPresent, cls: 'ok' },
      { lbl: 'Late Marks (Mo)', val: sm.late, cls: sm.late > 0 ? 'warn' : 'ok' },
      { lbl: 'LOP Days (Mo)', val: sm.lopDays, cls: sm.lopDays > 0 ? 'bad' : 'ok' }
    ];
    matrixHtml = `<div class="ent-matrix sec">${mRows.map(r => `<div class="ent-mcell"><span>${esc(r.lbl)}</span><b class="ent-mbadge ${r.cls}">${r.val}</b></div>`).join('')}</div>`;
  } else {
    const allCoEmps = co.emps.filter(e => ids.includes(e.id));
    const inactiveCnt = allCoEmps.filter(e => e.status === 'Exited' || e.banned).length;
    const mgrCnt = actEmps.filter(e => ['Manager', 'General Manager', 'Upper Authority'].includes(e.role)).length;
    const hrCnt = actEmps.filter(e => e.role === 'HR Admin').length + (co.users || []).filter(u => u.role === 'HR Admin').length;
    const finCnt = actEmps.filter(e => e.role === 'Finance / Payroll Admin').length + (co.users || []).filter(u => u.role === 'Finance / Payroll Admin').length;
    const onLeaveToday = actEmps.filter(e => attStatusFor(co, e, today) === 'L').length;
    const onWfhOd = actEmps.filter(e => ['WFH', 'OD'].includes(attStatusFor(co, e, today))).length;
    const notCheckedIn = Math.max(0, actEmps.length - presentToday - onLeaveToday);
    const activeDepts = co.depts.filter(d => !d.archived).length;
    const activeShifts = co.shifts.length;
    const mRows = [
      { lbl: 'Active Employees', val: actEmps.length, cls: 'ok' },
      { lbl: 'Inactive / Exited', val: inactiveCnt, cls: inactiveCnt > 0 ? 'bad' : 'navy' },
      { lbl: 'Managers & GMs', val: mgrCnt, cls: 'navy' },
      { lbl: 'HR Admins', val: hrCnt, cls: 'ok' },
      { lbl: 'Accounts / Finance', val: finCnt, cls: 'ok' },
      { lbl: 'On Leave Today', val: onLeaveToday, cls: onLeaveToday > 0 ? 'warn' : 'ok' },
      { lbl: 'Checked-In Today', val: presentToday, cls: 'ok' },
      { lbl: 'Not Checked-In', val: notCheckedIn, cls: notCheckedIn > 0 ? 'bad' : 'ok' },
      { lbl: 'On WFH / OD', val: onWfhOd, cls: 'navy' },
      { lbl: 'Departments', val: activeDepts, cls: 'ok' },
      { lbl: 'Active Shifts', val: activeShifts, cls: 'navy' },
      { lbl: 'Open Tickets', val: openTix, cls: openTix > 0 ? 'bad' : 'ok' }
    ];
    matrixHtml = `<div class="ent-matrix sec">${mRows.map(r => `<div class="ent-mcell"><span>${esc(r.lbl)}</span><b class="ent-mbadge ${r.cls}">${r.val}</b></div>`).join('')}</div>`;
  }

  // Enterprise Vector Module Launcher Grid (clean corporate themed icons — zero pink)
  const modItems = ALL_MODULES.filter(m => canModule(m.key, co));
  const launcherHtml = `<div class="card sec">
    <div class="card-hd"><h3>Workspace Modules</h3><span class="xs-t mu">${modItems.length} enabled</span></div>
    <div class="mod-launch-grid">${modItems.map(m => `<button type="button" class="mod-ltile" onclick="go('${m.key}')"><span class="mod-lic">${ic(m.icon, 'i lg')}</span><span class="mod-llbl">${esc(m.label)}</span></button>`).join('')}</div>
  </div>`;

  const firstName = currentActorName().split(' ')[0];
  return `<div class="top">
    <div><h2>${greetWord()}, ${esc(firstName)}</h2><div class="sub">${esc(co.name)} &middot; ${dateLabel(today)}</div></div>
    <div class="row"><span class="tag">${esc(currentRoleLabel())}</span></div>
  </div>
  ${alertsHtml}
  ${pendingFrameHtml}
  ${matrixHtml}
  <div class="grid">${kpis.map(k => `<button class="kpi-tile" onclick="go('${k.go}')"><div class="kh"><span class="klbl">${k.lbl}</span><span class="kic ${k.cls}">${ic(k.ic)}</span></div><div class="kval">${k.val}</div><div class="ksub">${k.sub}</div></button>`).join('')}</div>
  ${launcherHtml}
  <div class="${deptBlock ? 'grid-2' : ''} sec">${deptBlock}${annBlock}</div>
  ${qa.length ? `<div class="mb12"><b>Quick Actions</b></div><div class="qa-grid">${qa.slice(0, 4).map(q => `<button class="qa-tile" onclick="${q.fn}">${ic(q.ic)}<span>${q.lbl}</span></button>`).join('')}</div>` : ''}`;
}

/* Navigation Definitions */
const SA_NAV = [
  { key: 'sa_dash', label: 'Platform Overview', icon: 'dash', grp: 'Platform' },
  { key: 'sa_cos', label: 'Organizations', icon: 'co', grp: 'Platform' },
  { key: 'sa_plans', label: 'Plans & Billing', icon: 'pay', grp: 'Platform' },
  { key: 'sa_users', label: 'Company Admins', icon: 'emp', grp: 'Access' },
  { key: 'sa_modules', label: 'Modules Matrix', icon: 'grid', grp: 'Access' },
  { key: 'sa_admins', label: 'Super Admins', icon: 'shield', grp: 'Access' },
  { key: 'sa_broadcast', label: 'Broadcasts & Notices', icon: 'desk', grp: 'Governance' },
  { key: 'sa_templates', label: 'Global Templates', icon: 'doc', grp: 'Governance' },
  { key: 'sa_reports', label: 'Platform Reports', icon: 'rep', grp: 'Operations' },
  { key: 'sa_security', label: 'Security & Policies', icon: 'settings', grp: 'Operations' },
  { key: 'sa_cloud', label: 'Cloud DB & Backups', icon: 'cloud', grp: 'System' },
  { key: 'sa_audit', label: 'Global Audit Log', icon: 'log', grp: 'System' }
];

function toggleProfMenu(ev) {
  ev.stopPropagation();
  document.getElementById('profMenu')?.classList.toggle('open');
}
document.addEventListener('click', () => document.getElementById('profMenu')?.classList.remove('open'));

function openNavPopup() {
  const inSA = isInSAMode();
  const co = curCo();
  const items = inSA ? SA_NAV : ALL_MODULES.filter(m => canModule(m.key, co));
  modal(`<div class="mhd"><div><h3>${inSA ? 'Super Admin Menu' : esc(co?.name || 'Menu')}</h3><div class="mu sm-t">${esc(currentActorName())} · ${esc(currentRoleLabel())}</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="pop-grid">${items.map(it => `<button class="pop-tile" onclick="go('${it.key}')">${ic(it.icon)}<span>${esc(it.label)}</span></button>`).join('')}</div>
    <div class="mft" style="justify-content:space-between">
      ${isViewingCo() ? `<button class="b sa sm" onclick="exitCompanyWorkspace()">&larr; Super Admin Console</button>` : '<span></span>'}
      <div class="row"><button class="b g sm" onclick="closeM();changePwModal(false)">${ic('key')} Password</button><button class="b bad-g sm" onclick="logout()">${ic('out')} Sign Out</button></div>
    </div>`);
}

function renderNavGroups(items, activeKey, badgeMap = {}) {
  const groups = {};
  items.forEach(it => { (groups[it.grp] = groups[it.grp] || []).push(it); });
  return Object.entries(groups).map(([grp, arr]) =>
    `<div class="nav-grp">${esc(grp)}</div>` +
    arr.map(it => `<button class="${activeKey === it.key ? 'on' : ''}" onclick="go('${it.key}')"><span class="nl">${ic(it.icon)}<span>${esc(it.label)}</span></span>${badgeMap[it.key] ? `<span class="nbadge">${badgeMap[it.key]}</span>` : ''}</button>`).join('')
  ).join('');
}

function render() {
  const nav = document.getElementById('nav');
  const main = document.getElementById('main');
  try {
    ensureDB();
    if (!validateSession()) {
      nav.style.display = 'none';
      main.innerHTML = loginView();
      saveDB(true);
      return;
    }

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const inSA = isInSAMode();
    const co = curCo();
    nav.style.display = '';
    nav.className = inSA ? 'sa-mode' : '';

    if (inSA) {
      const saValidTabs = ['sa_dash', 'sa_cos', 'sa_co_detail', 'sa_plans', 'sa_users', 'sa_modules', 'sa_admins', 'sa_broadcast', 'sa_templates', 'sa_reports', 'sa_security', 'sa_cloud', 'sa_audit'];
      if (!saValidTabs.includes(tab)) tab = 'sa_dash';
      nav.innerHTML = `<div class="nav-brand">${logoSvg(32)}<div class="nav-brand-txt"><b>${esc(DB.platform.name || 'Arctic HRMS')}</b><span>Super Admin Console</span></div></div>
        <div style="padding:0 8px 8px"><span class="sa-pill-badge">${ic('shield')} Platform Control</span></div>
        ${renderNavGroups(SA_NAV, tab === 'sa_co_detail' ? 'sa_cos' : tab, {})}
        <div class="nav-foot">
          <button onclick="openOnboardWizard()" style="background:rgba(99,102,241,.22);color:#E0E7FF"><span class="nl">${ic('plus')}<span>Onboard Organization</span></span></button>
          <button onclick="logout()"><span class="nl">${ic('out')}<span>Sign Out</span></span></button>
        </div>`;

      const saViews = {
        sa_dash: saDashV, sa_cos: saCompaniesV, sa_co_detail: saCoDetailV,
        sa_plans: saPlansV, sa_users: saUsersV, sa_modules: saModulesV,
        sa_admins: saAdminsV, sa_broadcast: saBroadcastV,
        sa_templates: saTemplatesV, sa_reports: saReportsV, sa_security: saSecurityV,
        sa_cloud: saCloudV, sa_audit: saAuditV
      };
      const bodyHtml = (saViews[tab] || saDashV)();
      main.innerHTML = `<header class="appbar sa-bar">
        <div class="appbar-l">
          <button class="icon-btn mob-menu-btn" onclick="openNavPopup()">${ic('menu')}</button>
          <span class="appbar-title">${esc(DB.platform.name || 'Arctic HRMS')} · Super Admin Console</span>
          <span class="live-chip hide-sm"><span class="live-dot"></span>LIVE</span>
          <span class="meta-chip hide-md">${esc(currentFyLabel())}</span>
        </div>
        <div class="appbar-r">
          <span class="clock-chip hide-md mono" id="live_clock">${liveClockStr()}</span>
          <button class="icon-btn" title="Choose Theme" onclick="openThemeModal()">${ic('palette')}</button>
          <button class="icon-btn" title="Toggle Dark Mode" onclick="toggleTheme()">${ic(isDark ? 'sun' : 'moon')}</button>
          <div class="prof-wrap">
            <button class="prof-btn" onclick="toggleProfMenu(event)"><span class="prof-av">${esc(initials(currentActorName()))}</span><span class="prof-meta"><b>${esc(currentActorName())}</b><span>Super Admin</span></span>${ic('chevD')}</button>
            <div id="profMenu" class="prof-menu" onclick="event.stopPropagation()">
              <div class="prof-head"><b>${esc(currentActorName())}</b><div class="mu xs-t">Platform Super Admin</div></div>
              <button onclick="document.getElementById('profMenu').classList.remove('open');openThemeModal()">${ic('palette')} Workspace Theme</button>
              <button onclick="go('sa_security')">${ic('settings')} Security &amp; Policies</button>
              <button onclick="go('sa_cloud')">${ic('cloud')} Cloud DB &amp; Backups</button>
              <button onclick="document.getElementById('profMenu').classList.remove('open');changePwModal(false)">${ic('key')} Change Password</button>
              <button class="danger" onclick="logout()">${ic('out')} Sign Out</button>
            </div>
          </div>
        </div>
      </header>
      <div class="page-body">${bodyHtml}</div>
      ${renderStatusBar(null)}
      <div class="bnav">
        <button class="${tab === 'sa_dash' ? 'on' : ''}" onclick="go('sa_dash')">${ic('dash')}<span>Home</span></button>
        <button class="${['sa_cos', 'sa_co_detail'].includes(tab) ? 'on' : ''}" onclick="go('sa_cos')">${ic('co')}<span>Orgs</span></button>
        <button class="${tab === 'sa_users' ? 'on' : ''}" onclick="go('sa_users')">${ic('emp')}<span>Users</span></button>
        <button class="${tab === 'sa_security' ? 'on' : ''}" onclick="go('sa_security')">${ic('settings')}<span>Policies</span></button>
        <button onclick="openNavPopup()">${ic('more')}<span>More</span></button>
      </div>`;
      saveDB(true);
      return;
    }

    // Company Tenant Workspace
    if (!canModule(tab, co)) tab = 'dash';
    const allowedMods = ALL_MODULES.filter(m => canModule(m.key, co));
    const pendAppr = pendingApprovalsForMeCount(co);
    const badgeMap = pendAppr ? { appr: pendAppr } : {};
    nav.innerHTML = `<div class="nav-brand">${co.logo ? `<img src="${co.logo}" style="width:32px;height:32px;object-fit:contain;background:#fff;border-radius:4px;padding:2px">` : logoSvg(32)}<div class="nav-brand-txt"><b>${esc(co.name)}</b><span>${esc(DB.platform.name || 'Arctic HRMS')} · ${esc(co.prefix)}</span></div></div>
      ${renderNavGroups(allowedMods, tab, badgeMap)}
      <div class="nav-foot">
        <button onclick="logout()"><span class="nl">${ic('out')}<span>Sign Out</span></span></button>
      </div>`;

    const views = { dash, onboard: onboardV, emp: empV, org: orgV, docs: docsV, att: attV, shifts: shiftsV, lv: lvV, tasks: tasksV, appr: apprV, perf: perfV, lms: lmsV, pay: payV, exp: expV, loans: loansV, assets: assetsV, exit: exitV, desk: deskV, rep: repV, usr: usrV, co: coV, log: logV };
    const bodyHtml = (views[tab] || dash)();
    const me = curEmp();

    const wmSrc = co.watermarkImg || co.logo || '';
    const wmLayer = (co.settings?.bgWatermark && wmSrc) ? `<img src="${wmSrc}" alt="" aria-hidden="true" class="workspace-wm" style="opacity:${Math.min(0.18, Math.max(0.02, (Number(co.settings?.watermarkOpacity) || 6) / 100)).toFixed(2)}">` : '';
    const mntBanner = DB.platform.settings?.maintenanceMode ? `<div class="sa-banner" style="background:#92400E"><div>${ic('warn')} <b>Maintenance Notice:</b> ${esc(DB.platform.settings.maintenanceMsg || 'Scheduled maintenance in progress.')}</div></div>` : '';

    const primaryMob = ['dash', 'att', 'lv', 'pay'].filter(k => canModule(k, co));
    main.innerHTML = `${mntBanner}
      <header class="appbar">
        <div class="appbar-l">
          <button class="icon-btn mob-menu-btn" onclick="openNavPopup()">${ic('menu')}</button>
          <span class="appbar-title">${esc(co.name)}</span>
          <span class="code-tag hide-sm">${esc(co.prefix)}</span>
          <span class="live-chip hide-sm"><span class="live-dot"></span>LIVE</span>
          <span class="meta-chip hide-md">${esc(currentFyLabel())}</span>
        </div>
        <div class="appbar-r">
          <span class="clock-chip hide-md mono" id="live_clock">${liveClockStr()}</span>
          ${canModule('appr', co) ? `<button class="icon-btn" title="Approvals Inbox" onclick="go('appr')">${ic('appr')}${pendAppr ? '<span class="dot"></span>' : ''}</button>` : ''}
          <button class="icon-btn" title="Choose Theme" onclick="openThemeModal()">${ic('palette')}</button>
          <button class="icon-btn" title="Toggle Dark Mode" onclick="toggleTheme()">${ic(isDark ? 'sun' : 'moon')}</button>
          <div class="prof-wrap">
            <button class="prof-btn" onclick="toggleProfMenu(event)"><span class="prof-av">${esc(initials(currentActorName()))}</span><span class="prof-meta"><b>${esc(currentActorName())}</b><span>${esc(currentRoleLabel())}</span></span>${ic('chevD')}</button>
            <div id="profMenu" class="prof-menu" onclick="event.stopPropagation()">
              <div class="prof-head"><b>${esc(currentActorName())}</b><div class="mu xs-t">${esc(currentRoleLabel())} · ${esc(co.name)}</div></div>
              ${me ? `<button onclick="document.getElementById('profMenu').classList.remove('open');openEmpProfileModal('${co.id}','${me.id}')">${ic('usr')} My Profile</button>` : ''}
              <button onclick="document.getElementById('profMenu').classList.remove('open');openThemeModal()">${ic('palette')} Workspace Theme</button>
              <button onclick="document.getElementById('profMenu').classList.remove('open');changePwModal(false)">${ic('key')} Change Password</button>
              <button class="danger" onclick="logout()">${ic('out')} Sign Out</button>
            </div>
          </div>
        </div>
      </header>
      <div class="ws-stage">${wmLayer}<div class="page-body">${bodyHtml}</div></div>
      ${renderStatusBar(co)}
      <div class="bnav">
        ${primaryMob.map(k => { const m = ALL_MODULES.find(x => x.key === k); return `<button class="${tab === k ? 'on' : ''}" onclick="go('${k}')">${ic(m.icon)}<span>${esc(m.short || m.label.split(' ')[0])}</span></button>`; }).join('')}
        <button onclick="openNavPopup()">${ic('more')}<span>More</span></button>
      </div>`;
    saveDB(true);
  } catch (err) {
    console.error(err);
    main.innerHTML = `<div class="page-body"><div class="card"><h3>Display Error</h3><p class="mu">${esc(err.message || err)}</p><button class="b pri" onclick="SESS=null;saveDB(true);render()">Back to Login</button></div></div>`;
  }
}

function currentFyLabel() {
  const d = new Date();
  const y = d.getFullYear(), m = d.getMonth() + 1;
  const start = m >= 4 ? y : y - 1;
  return `FY ${start}-${String(start + 1).slice(-2)}`;
}
function liveClockStr() {
  try {
    return new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' IST';
  } catch (e) {
    return new Date().toTimeString().slice(0, 8);
  }
}
let _clockTimer = null;
function startLiveClock() {
  if (_clockTimer) clearInterval(_clockTimer);
  _clockTimer = setInterval(() => {
    const el = document.getElementById('live_clock');
    if (el) el.textContent = liveClockStr();
  }, 1000);
}
function renderStatusBar(co) {
  const cfg = DB?.platform?.cloudConfig || {};
  const cloudOn = cfg.provider && cfg.provider !== 'none';
  const dbMode = cloudOn ? `CLOUD: ${String(cfg.provider).toUpperCase()}` : 'LOCAL ENGINE';
  const auditCnt = co ? (co.audit || []).length : (DB?.platform?.audit || []).length;
  const staffCnt = co ? (co.emps || []).filter(e => e.status !== 'Exited').length : (DB?.companies || []).reduce((a, c) => a + (c.emps || []).length, 0);
  const orgCnt = (DB?.companies || []).length;
  return `<footer class="sys-statusbar">
    <div class="sb-grp">
      <span class="sb-item"><span class="live-dot"></span><b>${dbMode}</b></span>
      <span class="sb-sep">|</span>
      <span class="sb-item mono">SCHEMA v3.2</span>
      <span class="sb-sep hide-sm">|</span>
      <span class="sb-item hide-sm mono">SAVED: <b id="sys_saved_lbl">${esc(_lastSavedAt || 'READY')}</b></span>
    </div>
    <div class="sb-grp">
      <span class="sb-item hide-md mono">${co ? `ORG: ${esc(co.prefix)} · STAFF: ${staffCnt} · AUDIT: ${auditCnt}` : `ORGS: ${orgCnt} · STAFF: ${staffCnt} · AUDIT: ${auditCnt}`}</span>
      <span class="sb-sep hide-md">|</span>
      <span class="sb-item hide-sm mono">SEC: SHA-256</span>
      <button type="button" class="sb-btn" onclick="manualStatusSync()">${ic('repeat', 'i sm')} Sync</button>
    </div>
  </footer>`;
}
function manualStatusSync() {
  const cfg = DB?.platform?.cloudConfig || {};
  if (cfg.provider && cfg.provider !== 'none') {
    cloudPush(false).then(() => render());
  } else {
    saveDB(true);
    flashTopLoader(200);
    toast('Local state verified & persisted', 'ok');
  }
}

applySavedTheme();
startLiveClock();
flashTopLoader(320);
render();

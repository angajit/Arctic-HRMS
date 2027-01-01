/* ===== Arctic HRMS — Main Router, Chrome, Dashboard, Theme & Bootstrap ===== */
'use strict';

let tab = 'dash';
let _initialTabPicked = false;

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
    actEmps.forEach(e => {
      const did = e.deptId || '';
      const dn = empDeptName(co, e);
      const k = did || dn;
      if (!counts[k]) counts[k] = { id: did, name: dn, n: 0 };
      counts[k].n++;
    });
    const entries = Object.values(counts).sort((a, b) => b.n - a.n);
    const mx = Math.max(...entries.map(x => x.n), 1);
    deptBlock = `<div class="card"><div class="card-hd"><h3>Headcount by Department</h3>${canModule('org', co) ? `<button class="b g sm" onclick="go('org')">Org Chart &rarr;</button>` : ''}</div>
      ${entries.length ? `<div style="display:grid;gap:6px">${entries.map(d => `<button type="button" class="bar-row bar-row-btn" onclick="empDeptFilter='${esc(d.id || 'All')}';empRoleFilter='All';empStatusFilter='Active';go('emp')" title="View ${esc(d.name)} employees"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(d.name)}</span><div class="bar-bg"><div class="bar-fg" style="width:${Math.max(10, Math.round(d.n / mx * 100))}%"></div></div><b style="text-align:right">${d.n}</b></button>`).join('')}</div>` : '<div class="mu sm-t">No employees added yet. Add employees to view department analytics.</div>'}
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
  const pendFeed = typeof pendingFeedApprovalsCount === 'function' ? pendingFeedApprovalsCount(co) : 0;
  if (pendFeed && canModule('feed', co)) alerts.push({ txt: `${pendFeed} news feed post${pendFeed === 1 ? '' : 's'} waiting for your approval`, go: 'feed', fn: "feedSubTab='pending';go('feed')" });
  const alertsHtml = alerts.length ? `<div class="alert-strip sec">${alerts.map(a => `<button class="alert-item" onclick="${a.fn ? a.fn : `go('${a.go}')`}">${ic('alertCircle', 'i sm')}<span>${esc(a.txt)}</span></button>`).join('')}</div>` : '';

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
    const am = typeof getAttMode === 'function' ? getAttMode(co) : 'biometric_with_manual';
    if (am === 'biometric_with_manual') {
      qa.push({ ic: 'att', lbl: 'Manual Punch', fn: 'punchModal()' });
      if (canModule('att', co)) qa.push({ ic: 'shift', lbl: canBulkManageAtt(co) ? 'Bulk Manual Entry' : 'In/Out (From → To)', fn: `openBulkCalendarActionModal('att','${today}','${today}',['${me.id}'])` });
    } else if (am === 'manual_allowed') {
      qa.push({ ic: 'att', lbl: 'Mark Attendance', fn: 'punchModal()' });
    }
    qa.push({ ic: 'lv', lbl: 'Apply Leave', fn: 'openApplyLeaveModal()' });
    if (canModule('loans', co)) qa.push({ ic: 'loan', lbl: 'My Loans', fn: "go('loans')" });
    else qa.push({ ic: 'exp', lbl: 'Submit Expense', fn: 'openNewExpenseModal()' });
    if (qa.length < 4) qa.push({ ic: 'doc', lbl: 'View Payslip', fn: `openPayslip('${co.id}','${me.id}','${ym}')` });
  } else {
    if (canModule('emp', co) && canPerm('editEmp', co)) qa.push({ ic: 'emp', lbl: 'Add Employee', fn: `openEmpFormModal('${co.id}')` });
    if (canModule('att', co)) qa.push({ ic: 'att', lbl: 'Bulk Manual Punch', fn: `openBulkCalendarActionModal('att','${today}','${today}',[])` });
    if (canModule('docs', co)) qa.push({ ic: 'folder', lbl: 'Documents & Letters', fn: "go('docs')" });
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
    const isAcctLoans = typeof canManageLoans === 'function' && canManageLoans(co);
    const pLoans = isAcctLoans
      ? (co.loans || []).filter(l => ['Pending GM Review', 'Pending Sanction', 'Accepted', 'Limit Sanctioned', 'Pending Disbursement'].includes(l.status)).length
      : null;
    const pendChips = [
      ...((canPerm('approveLv', co) || pLeaves > 0) ? [{ lbl: 'Leave Approvals', cnt: pLeaves, fn: "openApprovalsFiltered('leave','inbox')" }] : []),
      ...((canPerm('approveReg', co) || pReg > 0) ? [{ lbl: 'Attendance Reg.', cnt: pReg, fn: "openApprovalsFiltered('regularization','inbox')" }] : []),
      ...((canPerm('approveExp', co) || pExp > 0) ? [{ lbl: 'Expense Claims', cnt: pExp, fn: "openApprovalsFiltered('expense','inbox')" }] : []),
      ...((canPerm('approvePayroll', co) || canPerm('viewSal', co) || pSal > 0) ? [{ lbl: 'Salary Revisions', cnt: pSal, fn: "openApprovalsFiltered('salaryRevision','inbox')" }] : []),
      ...(pLoans !== null ? [{ lbl: 'Staff Loans', cnt: pLoans, fn: "go('loans')" }] : [])
    ];
    if (pendChips.length) {
      pendingFrameHtml = `<div class="ent-frame sec">
        <div class="ent-frame-title">PENDING FOR APPROVAL</div>
        <div class="ent-frame-row">${pendChips.map(ch => `<button type="button" class="ent-pchip" onclick="${ch.fn}"><span>${esc(ch.lbl)}</span><span class="ent-chev">&raquo;</span><span class="ent-cnt ${ch.cnt > 0 ? 'bad' : 'ok'}">${ch.cnt}</span></button>`).join('')}</div>
      </div>`;
    }
  }

  // Dense 3-column live workforce / leave matrix box (EVERY row clickable & detailed)
  let matrixHtml = '';
  const isOrgWide = isSA() || ['coAdmin', 'hr', 'fin', 'upper'].includes(currentRoleKey());
  if (isPureEmp) {
    const sm = monthlyMuster(co, me.id, ym);
    const balItems = co.leavePolicies.filter(p => p.code !== 'LOP' && p.active !== false).slice(0, 6).map(p => ({
      key: `emp_leave:${p.code}`, lbl: p.name, val: getLeaveBalanceObj(co, me.id, p.code).available, cls: 'navy'
    }));
    const mRows = [
      ...balItems,
      { key: 'emp_present', lbl: 'Days Present (Mo)', val: sm.totalPresent, cls: 'ok' },
      { key: 'emp_late', lbl: 'Late Marks (Mo)', val: sm.late, cls: sm.late > 0 ? 'warn' : 'ok' },
      { key: 'emp_lop', lbl: 'LOP Days (Mo)', val: sm.lopDays, cls: sm.lopDays > 0 ? 'bad' : 'ok' }
    ];
    matrixHtml = `<div class="ent-matrix sec">${mRows.map(r => `<button type="button" class="ent-mcell" onclick="openMatrixDetailModal('${esc(r.key)}')"><span>${esc(r.lbl)}</span><span class="ent-mright"><b class="ent-mbadge ${r.cls}">${r.val}</b><span class="ent-mchev" aria-hidden="true">&rsaquo;</span></span></button>`).join('')}</div>`;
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
      { key: 'active', lbl: isOrgWide ? 'Active Employees' : 'My Team (Active)', val: actEmps.length, cls: 'ok' },
      { key: 'inactive', lbl: 'Inactive / Exited', val: inactiveCnt, cls: inactiveCnt > 0 ? 'bad' : 'navy' },
      ...(isOrgWide ? [
        { key: 'managers', lbl: 'Managers & GMs', val: mgrCnt, cls: 'navy' },
        { key: 'hr', lbl: 'HR Admins', val: hrCnt, cls: 'ok' },
        { key: 'finance', lbl: 'Accounts / Finance', val: finCnt, cls: 'ok' }
      ] : []),
      { key: 'leave_today', lbl: 'On Leave Today', val: onLeaveToday, cls: onLeaveToday > 0 ? 'warn' : 'ok' },
      { key: 'checked_in', lbl: 'Checked-In Today', val: presentToday, cls: 'ok' },
      { key: 'not_checked_in', lbl: 'Not Checked-In', val: notCheckedIn, cls: notCheckedIn > 0 ? 'bad' : 'ok' },
      { key: 'wfh_od', lbl: 'On WFH / OD', val: onWfhOd, cls: 'navy' },
      { key: 'depts', lbl: 'Departments', val: activeDepts, cls: 'ok' },
      { key: 'shifts', lbl: 'Active Shifts', val: activeShifts, cls: 'navy' },
      { key: 'tickets', lbl: 'Open Tickets', val: openTix, cls: openTix > 0 ? 'bad' : 'ok' }
    ];
    matrixHtml = `<div class="ent-matrix sec">${mRows.map(r => `<button type="button" class="ent-mcell" onclick="openMatrixDetailModal('${r.key}')"><span>${esc(r.lbl)}</span><span class="ent-mright"><b class="ent-mbadge ${r.cls}">${r.val}</b><span class="ent-mchev" aria-hidden="true">&rsaquo;</span></span></button>`).join('')}</div>`;
  }

  // Enterprise Vector Module Launcher Grid (clean corporate themed icons — zero pink)
  const modItems = ALL_MODULES.filter(m => canModule(m.key, co));
  const launcherHtml = `<div class="card sec">
    <div class="card-hd"><h3>Workspace Modules</h3><span class="xs-t mu">${modItems.length} enabled</span></div>
    <div class="mod-launch-grid">${modItems.map(m => `<button type="button" class="mod-ltile" data-mod="${m.key}" onclick="go('${m.key}')"><span class="mod-lic">${ic(m.icon, 'i lg')}</span><span class="mod-llbl">${esc(m.label)}</span></button>`).join('')}</div>
  </div>`;

  // Employee reference-inspired summary: Quick-Action icon strip, Today's Attendance timeline & Leave Balance rings
  let empRefHtml = '';
  if (me && me.role === 'Employee') {
    const rec = co.att[`${me.id}|${today}`] || {};
    const sh = typeof empShiftForDate === 'function' ? empShiftForDate(co, me, today) : null;
    const toMins = t => {
      if (!t || !t.includes(':')) return null;
      const [h, mn] = t.split(':').map(Number);
      return Number.isFinite(h) && Number.isFinite(mn) ? h * 60 + mn : null;
    };
    const mIn = toMins(rec.in), mOut = toMins(rec.out);
    let durStr = '—';
    if (mIn !== null && mOut !== null) {
      let diff = mOut - mIn;
      if (diff < 0) diff += 1440;
      durStr = `${Math.floor(diff / 60)}h ${String(diff % 60).padStart(2, '0')}m`;
    }
    const todaySt = rec.status || attStatusFor(co, me, today);
    const stText = rec.in ? (rec.out ? 'Completed' : (todaySt === 'LATE' || rec.late ? 'Late' : 'Checked In')) : (['WO', 'HOL', 'L'].includes(todaySt) ? (todaySt === 'WO' ? 'Week Off' : todaySt === 'HOL' ? 'Holiday' : 'On Leave') : 'Not Checked In');
    const stCls = rec.in ? (rec.late ? 'warn' : 'ok') : (['WO', 'HOL', 'L'].includes(todaySt) ? 'info' : 'mu');
    const am = typeof getAttMode === 'function' ? getAttMode(co) : 'biometric_with_manual';
    const canPunch = am !== 'biometric_only';
    const qStrip = [
      ...(canPunch ? [{ ic: 'att', lbl: rec.in && !rec.out ? 'Clock Out' : 'Punch', fn: 'punchModal()', cls: 'blue' }] : []),
      { ic: 'lv', lbl: 'Leave', fn: 'openApplyLeaveModal()', cls: 'ok' },
      ...(canModule('loans', co) ? [{ ic: 'loan', lbl: 'Loans', fn: "go('loans')", cls: 'warn' }] : [{ ic: 'exp', lbl: 'Expenses', fn: 'openNewExpenseModal()', cls: 'warn' }]),
      { ic: 'doc', lbl: 'Payslip', fn: `openPayslip('${co.id}','${me.id}','${ym}')`, cls: 'purple' },
      ...(canModule('desk', co) ? [{ ic: 'megaphone', lbl: 'Notices', fn: "go('desk')", cls: 'info' }] : [])
    ];
    const ringColors = ['#2563EB', '#059669', '#D97706', '#7C3AED'];
    const ringPols = co.leavePolicies.filter(p => p.code !== 'LOP' && p.active !== false).slice(0, 4);
    const ringsHtml = ringPols.map((p, idx) => {
      const b = getLeaveBalanceObj(co, me.id, p.code);
      const total = Math.max(1, (Number(b.open) || 0) + (Number(b.acc) || 0) + (Number(b.adj) || 0), Number(b.available) || 0);
      const pct = Math.max(0, Math.min(100, Math.round((Number(b.available) || 0) / total * 100)));
      const r = 21, circ = (2 * Math.PI * r).toFixed(1), off = (circ * (1 - pct / 100)).toFixed(1);
      const col = ringColors[idx % ringColors.length];
      return `<button type="button" class="lv-ring-tile" onclick="openMatrixDetailModal('emp_leave:${esc(p.code)}')">
        <div class="lv-ring-svg"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="${r}" fill="none" stroke="var(--bg-soft)" stroke-width="4.5"/><circle cx="26" cy="26" r="${r}" fill="none" stroke="${col}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${off}" transform="rotate(-90 26 26)"/></svg><span>${b.available}</span></div>
        <div class="lv-ring-lbl">${esc(p.name.split(' ')[0])}</div>
      </button>`;
    }).join('');
    empRefHtml = `<div class="qstrip sec">${qStrip.map(q => `<button type="button" class="qstrip-item" onclick="${q.fn}"><span class="qstrip-ic ${q.cls}">${ic(q.ic)}</span><span>${esc(q.lbl)}</span></button>`).join('')}</div>
    <div class="grid-2 sec">
      <div class="card today-att-card">
        <div class="card-hd" style="margin-bottom:10px">
          <div><h3 style="margin:0">Today's Attendance</h3><div class="mu xs-t">${sh ? `${esc(sh.name)} (${esc(sh.start)}–${esc(sh.end)})` : dateLabel(today)}</div></div>
          <span class="pill ${stCls}">${esc(stText)}</span>
        </div>
        <div class="att-pair">
          <div class="att-slot"><span class="att-slot-lbl">Check In</span><b class="mono">${esc(rec.in || '--:--')}</b></div>
          <div class="att-slot"><span class="att-slot-lbl">Check Out</span><b class="mono">${esc(rec.out || '--:--')}</b></div>
          <div class="att-slot"><span class="att-slot-lbl">Total Hrs</span><b class="mono">${esc(durStr)}</b></div>
        </div>
        ${canPunch ? `<div class="row mt12" style="gap:8px"><button type="button" class="b ${rec.in && !rec.out ? 'ok' : 'pri'} sm" style="flex:1" onclick="punchModal()">${ic('clock')} ${rec.in ? (rec.out ? 'View Punch' : 'Clock Out') : 'Clock In'}</button><button type="button" class="b g sm" onclick="openRegModal('${today}')">Regularize</button></div>` : `<div class="row mt12"><button type="button" class="b g sm" style="flex:1" onclick="openRegModal('${today}')">Request Regularization</button></div>`}
      </div>
      <div class="card">
        <div class="card-hd" style="margin-bottom:10px">
          <div><h3 style="margin:0">Leave Summary</h3><div class="mu xs-t">Available days by category</div></div>
          <button type="button" class="b g sm" onclick="go('lv')">All &rarr;</button>
        </div>
        <div class="lv-rings-grid">${ringsHtml || '<div class="mu sm-t">No leave policies active.</div>'}</div>
      </div>
    </div>`;
  }

  const canSendAlert = typeof canManageAlertsAndRestrictions === 'function' && canManageAlertsAndRestrictions(co);
  const firstName = currentActorName().split(' ')[0];
  return `<div class="top">
    <div><h2>${greetWord()}, ${esc(firstName)}</h2><div class="sub">${esc(co.name)} &middot; ${dateLabel(today)}</div></div>
    <div class="row" style="gap:8px;flex-wrap:wrap">
      ${canSendAlert ? `<button type="button" class="b g sm" onclick="openManageAlertModal('${co.id}')">${ic('megaphone')} Send Notice</button>` : ''}
      <span class="tag">${esc(currentRoleLabel())}</span>
    </div>
  </div>
  ${alertsHtml}
  ${canSendAlert && typeof adminAlertsSectionHtml === 'function' ? adminAlertsSectionHtml(co) : ''}
  ${empRefHtml}
  ${pendingFrameHtml}
  ${matrixHtml}
  <div class="grid">${kpis.map(k => `<button class="kpi-tile" data-kcls="${esc(k.cls || 'blue')}" onclick="go('${k.go}')"><div class="kh"><span class="klbl">${k.lbl}</span><span class="kic ${k.cls}">${ic(k.ic)}</span></div><div class="kval">${k.val}</div><div class="ksub">${k.sub}</div></button>`).join('')}</div>
  ${launcherHtml}
  <div class="${deptBlock ? 'grid-2' : ''} sec">${deptBlock}${annBlock}</div>
  ${qa.length && !isPureEmp ? `<div class="mb12"><b>Quick Actions</b></div><div class="qa-grid">${qa.slice(0, 4).map(q => `<button class="qa-tile" onclick="${q.fn}">${ic(q.ic)}<span>${q.lbl}</span></button>`).join('')}</div>` : ''}`;
}

function openMatrixDetailModal(key) {
  const co = curCo(); if (!co) return;
  const ids = visibleEmpIds(co);
  const me = curEmp();
  const today = todayLocal();
  const ym = monthLocal();
  const allCoEmps = co.emps.filter(e => ids.includes(e.id));
  const actEmps = allCoEmps.filter(e => e.status !== 'Exited');
  const canBulk = canBulkManageAtt(co);

  let title = 'Details', subtitle = '', bodyHtml = '', footerBtns = '';
  let searchPlaceholder = '';
  let rawRows = [];

  const empRow = (e, metaHtml, badgeHtml, actionHtml = '') => ({
    searchTxt: `${e.name} ${e.code} ${empDeptName(co, e)} ${e.des || ''} ${e.role || ''}`.toLowerCase(),
    html: `<div class="mx-row">
      <button type="button" class="mx-row-main" onclick="closeM();openEmpProfileModal('${co.id}','${e.id}')">
        <span class="av sm">${esc(initials(e.name))}</span>
        <span class="mx-row-txt"><b>${esc(e.name)}</b> <span class="code-tag">${esc(e.code)}</span><br><span class="mu xs-t">${metaHtml}</span></span>
      </button>
      <div class="mx-row-r">${badgeHtml}${actionHtml}</div>
    </div>`
  });

  if (key.startsWith('emp_leave:') && me) {
    const code = key.slice('emp_leave:'.length);
    const pol = getLeavePolicy(co, code);
    const b = getLeaveBalanceObj(co, me.id, code);
    title = `${pol?.name || code} Balance`;
    subtitle = `${esc(me.name)} (${esc(me.code)}) · Policy code ${esc(code)}`;
    bodyHtml = `<div class="ent-matrix mb12">
      <div class="ent-mcell"><span>Opening / Quota</span><b class="ent-mbadge navy">${b.opening ?? b.entitled ?? 0}</b></div>
      <div class="ent-mcell"><span>Used (Approved)</span><b class="ent-mbadge warn">${b.used ?? 0}</b></div>
      <div class="ent-mcell"><span>Pending Approval</span><b class="ent-mbadge ${b.pending > 0 ? 'bad' : 'navy'}">${b.pending ?? 0}</b></div>
      <div class="ent-mcell"><span>Available Now</span><b class="ent-mbadge ok">${b.available ?? 0}</b></div>
    </div>
    <div class="mu sm-t">${pol?.paid === false ? 'Unpaid leave policy.' : 'Paid leave policy.'}${pol?.maxConsec ? ` Max consecutive: ${pol.maxConsec} day(s).` : ''}</div>`;
    footerBtns = `<button type="button" class="b g" onclick="closeM();lvSubTab='bal';go('lv')">View Leave Ledger</button><button type="button" class="b pri" onclick="closeM();openApplyLeaveModal()">Apply Leave</button>`;
  } else if ((key === 'emp_present' || key === 'emp_late' || key === 'emp_lop') && me) {
    const sm = monthlyMuster(co, me.id, ym);
    title = key === 'emp_present' ? 'Days Present This Month' : key === 'emp_late' ? 'Late Marks This Month' : 'LOP Days This Month';
    subtitle = `${esc(me.name)} · ${monthLabel(ym)}`;
    const dim = daysIn(ym);
    for (let d = 1; d <= dim; d++) {
      const iso = `${ym}-${pad2(d)}`;
      if (iso > today && key !== 'emp_present') continue;
      const st = attStatusFor(co, me, iso);
      const rec = co.att[`${me.id}|${iso}`];
      const match = key === 'emp_present'
        ? ['P', 'WFH', 'OD', 'H'].includes(st)
        : key === 'emp_late'
          ? !!rec?.late
          : st === 'A';
      if (!match) continue;
      const sh = empShiftForDate(co, me, iso);
      rawRows.push({
        searchTxt: `${iso} ${st} ${sh.code}`.toLowerCase(),
        html: `<div class="mx-row">
          <button type="button" class="mx-row-main" onclick="closeM();attEmpId='${me.id}';attMonth='${ym}';attSubTab='cal';go('att')">
            <span class="code-tag">${esc(sh.code)}</span>
            <span class="mx-row-txt"><b>${dateLabel(iso)}</b><br><span class="mu xs-t">${rec?.in ? `In ${esc(rec.in)}${rec.out ? ' · Out ' + esc(rec.out) : ''}` : 'No punch recorded'}${rec?.source ? ` · ${esc(rec.source)}` : ''}</span></span>
          </button>
          <div class="mx-row-r">${rec?.late ? `<span class="pill warn">Late ${rec.lateMin}m</span>` : `<span class="pill ${esc(st)}">${esc(ATT_MAP[st]?.code || st)}</span>`}</div>
        </div>`
      });
    }
    bodyHtml = `<div class="callout info mb12">${ic('att')}<div>Present: <b>${sm.totalPresent}d</b> &middot; Late: <b>${sm.late}</b> &middot; LOP: <b>${sm.lopDays}d</b> &middot; Leave: <b>${sm.L}d</b></div></div>`;
    footerBtns = `<button type="button" class="b g" onclick="closeM();openBulkCalendarActionModal('att','${today}','${today}',['${me.id}'])">Manual In/Out (From &rarr; To)</button><button type="button" class="b pri" onclick="closeM();attEmpId='${me.id}';attMonth='${ym}';attSubTab='cal';go('att')">Open Calendar</button>`;
  } else if (key === 'active') {
    title = 'Active Employees';
    subtitle = `${actEmps.length} active workforce record(s)`;
    searchPlaceholder = 'Filter by name, ID, department, role...';
    rawRows = actEmps.map(e => {
      const st = attStatusFor(co, e, today);
      return empRow(e, `${esc(empDeptName(co, e))} · ${esc(e.des || e.role)}`, `<span class="pill ${esc(st || 'Active')}">${esc(ATT_MAP[st]?.code || e.status)}</span>`);
    });
    footerBtns = `${canModule('emp', co) && canPerm('editEmp', co) ? `<button type="button" class="b g" onclick="closeM();openEmpFormModal('${co.id}')">${ic('plus')} Add Employee</button>` : ''}<button type="button" class="b pri" onclick="closeM();empDeptFilter='All';empRoleFilter='All';empStatusFilter='Active';go('emp')">Open Directory</button>`;
  } else if (key === 'inactive') {
    const list = allCoEmps.filter(e => e.status === 'Exited' || e.banned);
    title = 'Inactive / Exited Staff';
    subtitle = `${list.length} record(s)`;
    searchPlaceholder = 'Filter exited or suspended staff...';
    rawRows = list.map(e => empRow(e, `${esc(empDeptName(co, e))} · ${esc(e.des || '')}${e.exitDate ? ` · Exit ${dateLabel(e.exitDate)}` : ''}`, `<span class="pill ${e.banned ? 'Banned' : 'Exited'}">${e.banned ? 'Suspended' : 'Exited'}</span>`));
    footerBtns = `${canModule('exit', co) ? `<button type="button" class="b g" onclick="closeM();go('exit')">Separations &amp; FnF</button>` : ''}<button type="button" class="b pri" onclick="closeM();empDeptFilter='All';empRoleFilter='All';empStatusFilter='Inactive';go('emp')">View in Directory</button>`;
  } else if (key === 'managers') {
    const list = actEmps.filter(e => ['Manager', 'General Manager', 'Upper Authority'].includes(e.role));
    title = 'Managers, GMs &amp; Authorities';
    subtitle = `${list.length} reporting leader(s)`;
    searchPlaceholder = 'Filter managers...';
    rawRows = list.map(e => {
      const directs = actEmps.filter(x => x.mgrId === e.id).length;
      return empRow(e, `${esc(empDeptName(co, e))} · ${esc(e.des || '')} · ${directs} direct report(s)`, `<span class="tag">${esc(e.role)}</span>`);
    });
    footerBtns = `${canModule('org', co) ? `<button type="button" class="b g" onclick="closeM();orgSubTab='chart';go('org')">Open Org Chart</button>` : ''}<button type="button" class="b pri" onclick="closeM();empDeptFilter='All';empRoleFilter='Managers';empStatusFilter='Active';go('emp')">View in Directory</button>`;
  } else if (key === 'hr') {
    const hrEmps = actEmps.filter(e => e.role === 'HR Admin');
    const hrUsers = (co.users || []).filter(u => u.role === 'HR Admin');
    title = 'HR Admins';
    subtitle = `${hrEmps.length + hrUsers.length} HR Admin account(s)`;
    rawRows = [
      ...hrEmps.map(e => empRow(e, `${esc(empDeptName(co, e))} · ${esc(e.email)}`, `<span class="pill ok">Employee</span>`)),
      ...hrUsers.map(u => ({
        searchTxt: `${u.name} ${u.loginId || u.email} hr admin`.toLowerCase(),
        html: `<div class="mx-row"><button type="button" class="mx-row-main" onclick="closeM();go('usr')"><span class="av sm">${esc(initials(u.name))}</span><span class="mx-row-txt"><b>${esc(u.name)}</b> <span class="code-tag">${esc(u.username || u.loginId || 'ADMIN')}</span><br><span class="mu xs-t">${esc(u.email || '')} · Company Login</span></span></button><div class="mx-row-r"><span class="tag">HR Admin</span></div></div>`
      }))
    ];
    footerBtns = `${canModule('usr', co) ? `<button type="button" class="b g" onclick="closeM();go('usr')">Users &amp; Access</button>` : ''}<button type="button" class="b pri" onclick="closeM();empDeptFilter='All';empRoleFilter='HR Admin';empStatusFilter='Active';go('emp')">View in Directory</button>`;
  } else if (key === 'finance') {
    const finEmps = actEmps.filter(e => e.role === 'Finance / Payroll Admin');
    const finUsers = (co.users || []).filter(u => u.role === 'Finance / Payroll Admin');
    title = 'Accounts / Finance';
    subtitle = `${finEmps.length + finUsers.length} Accounts &amp; Payroll account(s)`;
    rawRows = [
      ...finEmps.map(e => empRow(e, `${esc(empDeptName(co, e))} · ${esc(e.email)}`, `<span class="pill ok">Employee</span>`)),
      ...finUsers.map(u => ({
        searchTxt: `${u.name} ${u.username || u.loginId || u.email} finance accounts`.toLowerCase(),
        html: `<div class="mx-row"><button type="button" class="mx-row-main" onclick="closeM();go('usr')"><span class="av sm">${esc(initials(u.name))}</span><span class="mx-row-txt"><b>${esc(u.name)}</b> <span class="code-tag">${esc(u.username || u.loginId || 'FIN')}</span><br><span class="mu xs-t">${esc(u.email || '')} · Company Login</span></span></button><div class="mx-row-r"><span class="tag">Accounts</span></div></div>`
      }))
    ];
    footerBtns = `${typeof canManageLoans === 'function' && canManageLoans(co) ? `<button type="button" class="b g" onclick="closeM();go('loans')">Staff Loans</button>` : ''}${canModule('pay', co) ? `<button type="button" class="b g" onclick="closeM();go('pay')">Payroll</button>` : ''}${canModule('usr', co) ? `<button type="button" class="b pri" onclick="closeM();go('usr')">Users &amp; Access</button>` : ''}`;
  } else if (key === 'leave_today') {
    const list = actEmps.filter(e => attStatusFor(co, e, today) === 'L');
    title = 'On Leave Today';
    subtitle = `${dateLabel(today)} · ${list.length} employee(s)`;
    rawRows = list.map(e => {
      const lv = (co.leaves || []).find(l => l.empId === e.id && l.status === 'Approved' && l.from <= today && l.to >= today);
      return empRow(e, `${esc(empDeptName(co, e))}${lv ? ` · ${esc(lv.policyCode)} (${dateLabel(lv.from)}–${dateLabel(lv.to)})` : ''}`, `<span class="pill warn">On Leave</span>`, `<button type="button" class="b g sm" onclick="closeM();attEmpId='${e.id}';attSubTab='cal';go('att')">Calendar</button>`);
    });
    footerBtns = `${canModule('lv', co) ? `<button type="button" class="b g" onclick="closeM();lvSubTab='reqs';go('lv')">Leave Requests</button>` : ''}<button type="button" class="b pri" onclick="closeM();attSubTab='cal';go('att')">Open Attendance</button>`;
  } else if (key === 'checked_in' || key === 'wfh_od') {
    const list = actEmps.filter(e => (key === 'wfh_od' ? ['WFH', 'OD'] : ['P', 'WFH', 'OD', 'H']).includes(attStatusFor(co, e, today)));
    title = key === 'wfh_od' ? 'On WFH / OD Today' : 'Checked-In Today';
    subtitle = `${dateLabel(today)} · ${list.length} employee(s)`;
    searchPlaceholder = 'Filter by name, shift, source...';
    rawRows = list.map(e => {
      const st = attStatusFor(co, e, today);
      const rec = co.att[`${e.id}|${today}`] || {};
      const sh = empShiftForDate(co, e, today);
      return empRow(e, `${esc(empDeptName(co, e))} · Shift ${esc(sh.code)}${rec.in ? ` · In ${esc(rec.in)}${rec.out ? '–' + esc(rec.out) : ''}` : ''}${rec.source ? ` · ${esc(rec.source)}` : ''}`, `<span class="pill ${rec.late ? 'warn' : 'ok'}">${esc(st)}${rec.late ? ` L+${rec.lateMin}m` : ''}</span>`, `<button type="button" class="b g sm" onclick="closeM();attEmpId='${e.id}';attSubTab='cal';go('att')">Calendar</button>`);
    });
    footerBtns = `${canBulk && canModule('att', co) ? `<button type="button" class="b g" onclick="closeM();openBulkCalendarActionModal('att','${today}','${today}',[])">Bulk Manual Entry</button>` : ''}<button type="button" class="b pri" onclick="closeM();attSubTab='cal';go('att')">Open Attendance</button>`;
  } else if (key === 'not_checked_in') {
    const list = actEmps.filter(e => !['P', 'WFH', 'OD', 'H', 'L'].includes(attStatusFor(co, e, today)));
    const missIds = JSON.stringify(list.map(e => e.id)).replace(/"/g, '&quot;');
    title = 'Not Checked-In Today';
    subtitle = `${dateLabel(today)} · ${list.length} employee(s) without biometric or manual punch`;
    searchPlaceholder = 'Filter missing staff...';
    rawRows = list.map(e => {
      const sh = empShiftForDate(co, e, today);
      const actBtn = canBulk && canModule('att', co)
        ? `<button type="button" class="b pri sm" onclick="closeM();openBulkCalendarActionModal('att','${today}','${today}',['${e.id}'])">Manual Punch</button>`
        : `<button type="button" class="b g sm" onclick="closeM();attEmpId='${e.id}';attSubTab='cal';go('att')">View</button>`;
      return empRow(e, `${esc(empDeptName(co, e))} · Shift ${esc(sh.code)} (${esc(sh.start)}–${esc(sh.end)})`, `<span class="pill bad">Missing</span>`, actBtn);
    });
    footerBtns = `${canBulk && list.length && canModule('att', co) ? `<button type="button" class="b pri" onclick="closeM();openBulkCalendarActionModal('att','${today}','${today}',${missIds})">Bulk Manual Punch (From &rarr; To)</button>` : ''}<button type="button" class="b g" onclick="closeM();attSubTab='cal';go('att')">Open Attendance</button>`;
  } else if (key === 'depts') {
    const depts = co.depts.filter(d => !d.archived);
    title = 'Departments';
    subtitle = `${depts.length} active department(s)`;
    searchPlaceholder = 'Filter departments...';
    rawRows = depts.map(d => {
      const cnt = actEmps.filter(e => e.deptId === d.id).length;
      const gm = d.gmId ? getEmp(co, d.gmId) : null;
      return {
        searchTxt: `${d.name} ${d.code} ${gm?.name || ''}`.toLowerCase(),
        html: `<div class="mx-row">
          <button type="button" class="mx-row-main" onclick="closeM();empDeptFilter='${d.id}';empRoleFilter='All';empStatusFilter='Active';go('emp')">
            <span class="code-tag">${esc(d.code)}</span>
            <span class="mx-row-txt"><b>${esc(d.name)}</b><br><span class="mu xs-t">${gm ? `GM/HOD: ${esc(gm.name)}` : 'No GM assigned'} · ${(d.subs || []).length} sub-dept(s)</span></span>
          </button>
          <div class="mx-row-r"><span class="pill ok">${cnt} staff</span>${canPerm('editOrg', co) ? `<button type="button" class="b g sm" onclick="closeM();openDeptModal('${co.id}','${d.id}')">Edit</button>` : ''}</div>
        </div>`
      };
    });
    footerBtns = `${canModule('org', co) ? `<button type="button" class="b pri" onclick="closeM();orgSubTab='depts';go('org')">Open Org Chart</button>` : ''}`;
  } else if (key === 'shifts') {
    const shifts = co.shifts || [];
    title = 'Active Shift Codes';
    subtitle = `${shifts.length} shift definition(s)`;
    rawRows = shifts.map(s => {
      const cnt = actEmps.filter(e => e.shiftId === s.id).length;
      return {
        searchTxt: `${s.code} ${s.name}`.toLowerCase(),
        html: `<div class="mx-row">
          <button type="button" class="mx-row-main" onclick="closeM();openShiftModal('${co.id}','${s.id}')">
            <span class="code-tag" style="background:${s.color || '#2563EB'}18;color:${s.color || '#2563EB'}">${esc(s.code)}</span>
            <span class="mx-row-txt"><b>${esc(s.name)}</b><br><span class="mu xs-t mono">${esc(s.start)}–${esc(s.end)}</span> <span class="mu xs-t">· ${s.grace || 0}m grace · ${s.breakMin || 0}m break</span></span>
          </button>
          <div class="mx-row-r"><span class="pill navy">${cnt} staff</span></div>
        </div>`
      };
    });
    footerBtns = `${canModule('shifts', co) ? `<button type="button" class="b pri" onclick="closeM();shiftSubTab='codes';go('shifts')">Open Shift Management</button>` : ''}`;
  } else if (key === 'tickets') {
    const tix = (co.tickets || []).filter(t => t.status === 'Open' && (canPerm('resolveTix', co) || ids.includes(t.empId)));
    title = 'Open Helpdesk Tickets';
    subtitle = `${tix.length} unresolved ticket(s)`;
    rawRows = tix.map(t => {
      const emp = getEmp(co, t.empId);
      return {
        searchTxt: `${t.subject || ''} ${t.category || ''} ${emp?.name || ''}`.toLowerCase(),
        html: `<div class="mx-row">
          <button type="button" class="mx-row-main" onclick="closeM();go('desk')">
            <span class="code-tag">${esc(t.category || 'HR')}</span>
            <span class="mx-row-txt"><b>${esc(t.subject || 'Ticket')}</b><br><span class="mu xs-t">${esc(emp?.name || '—')} · ${esc(t.createdAt || '')}</span></span>
          </button>
          <div class="mx-row-r"><span class="pill ${t.priority === 'High' ? 'bad' : 'warn'}">${esc(t.priority || 'Open')}</span></div>
        </div>`
      };
    });
    footerBtns = `${canModule('desk', co) ? `<button type="button" class="b pri" onclick="closeM();go('desk')">Open Helpdesk</button>` : ''}`;
  }

  const listHtml = rawRows.length
    ? `${searchPlaceholder && rawRows.length > 4 ? `<input id="mx_q" class="mx-search mb8" placeholder="${esc(searchPlaceholder)}">` : ''}<div class="mx-list" id="mx_list">${rawRows.map(r => `<div class="mx-item" data-txt="${esc(r.searchTxt)}">${r.html}</div>`).join('')}</div>`
    : (bodyHtml ? '' : `<div class="empty" style="padding:26px 12px"><b>No matching records right now</b><p class="mu sm-t">Use the button below to jump to the full section.</p></div>`);

  const m = modal(`<div class="mhd"><div><h3>${title}</h3><div class="mu sm-t">${subtitle}</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    ${bodyHtml}${listHtml}
    <div class="mft"><button type="button" class="b g" onclick="closeM()">Close</button>${footerBtns}</div>`, 'lg');

  const qInp = m.querySelector('#mx_q');
  if (qInp) {
    qInp.addEventListener('input', () => {
      const q = qInp.value.trim().toLowerCase();
      m.querySelectorAll('.mx-item').forEach(el => {
        el.style.display = (!q || (el.dataset.txt || '').includes(q)) ? '' : 'none';
      });
    });
  }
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
    <div class="pop-grid">${items.map(it => `<button class="pop-tile" data-mod="${it.key}" onclick="go('${it.key}')">${ic(it.icon)}<span>${esc(it.label)}</span></button>`).join('')}</div>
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
    arr.map(it => `<button data-mod="${it.key}" class="${activeKey === it.key ? 'on' : ''}" onclick="go('${it.key}')"><span class="nl">${ic(it.icon)}<span>${esc(it.label)}</span></span>${badgeMap[it.key] ? `<span class="nbadge">${badgeMap[it.key]}</span>` : ''}</button>`).join('')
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
    if (!_initialTabPicked && typeof landingTabForCo === 'function') {
      tab = landingTabForCo(co);
      _initialTabPicked = true;
    }
    if (!canModule(tab, co)) tab = 'dash';
    const allowedMods = ALL_MODULES.filter(m => canModule(m.key, co));
    const pendAppr = pendingApprovalsForMeCount(co);
    const pendFeedNav = typeof pendingFeedApprovalsCount === 'function' ? pendingFeedApprovalsCount(co) : 0;
    const badgeMap = { ...(pendAppr ? { appr: pendAppr } : {}), ...(pendFeedNav ? { feed: pendFeedNav } : {}) };
    nav.innerHTML = `<div class="nav-brand">${co.logo ? `<img src="${co.logo}" style="width:32px;height:32px;object-fit:contain;background:#fff;border-radius:4px;padding:2px">` : logoSvg(32)}<div class="nav-brand-txt"><b>${esc(co.name)}</b><span>${esc(DB.platform.name || 'Arctic HRMS')} · ${esc(co.prefix)}</span></div></div>
      ${renderNavGroups(allowedMods, tab, badgeMap)}
      <div class="nav-foot">
        <button onclick="logout()"><span class="nl">${ic('out')}<span>Sign Out</span></span></button>
      </div>`;

    const views = { dash, feed: feedV, onboard: onboardV, emp: empV, org: orgV, docs: docsV, att: attV, shifts: shiftsV, lv: lvV, tasks: tasksV, appr: apprV, perf: perfV, lms: lmsV, pay: payV, exp: expV, loans: loansV, assets: assetsV, exit: exitV, desk: deskV, rep: repV, usr: usrV, co: coV, log: logV };
    const bodyHtml = (views[tab] || dash)();
    const me = curEmp();

    const wmSrc = co.watermarkImg || co.logo || '';
    const wmLayer = (co.settings?.bgWatermark && wmSrc) ? `<img src="${wmSrc}" alt="" aria-hidden="true" class="workspace-wm" style="opacity:${Math.min(0.18, Math.max(0.02, (Number(co.settings?.watermarkOpacity) || 6) / 100)).toFixed(2)}">` : '';
    const mntBanner = DB.platform.settings?.maintenanceMode ? `<div class="sa-banner" style="background:#92400E"><div>${ic('warn')} <b>Maintenance Notice:</b> ${esc(DB.platform.settings.maintenanceMsg || 'Scheduled maintenance in progress.')}</div></div>` : '';

    const empAlertHtml = (me && typeof empAlertsBannerHtml === 'function') ? empAlertsBannerHtml(co, me) : '';
    const feedFirst = co.feedConfig?.enabled !== false && co.feedConfig?.openAsHome !== false;
    const primaryMob = (feedFirst ? ['feed', 'dash', 'att', 'lv'] : ['dash', 'feed', 'att', 'lv']).filter(k => canModule(k, co));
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
          ${canModule('feed', co) ? `<button class="icon-btn" title="News Feed" onclick="go('feed')">${ic('newspaper')}${pendFeedNav ? '<span class="dot"></span>' : ''}</button>` : ''}
          ${canModule('appr', co) ? `<button class="icon-btn" title="Approvals Inbox" onclick="go('appr')">${ic('appr')}${pendAppr ? '<span class="dot"></span>' : ''}</button>` : ''}
          <button class="icon-btn" title="Choose Theme" onclick="openThemeModal()">${ic('palette')}</button>
          <button class="icon-btn" title="Toggle Dark Mode" onclick="toggleTheme()">${ic(isDark ? 'sun' : 'moon')}</button>
          <div class="prof-wrap">
            <button class="prof-btn" onclick="toggleProfMenu(event)">${currentActorPhoto() ? `<span class="prof-av has-img"><img src="${currentActorPhoto()}" alt="${esc(currentActorName())}"></span>` : `<span class="prof-av">${esc(initials(currentActorName()))}</span>`}<span class="prof-meta"><span class="name-ver"><b>${esc(currentActorName())}</b>${verifiedBadge(currentActorVerified())}</span><span>${esc(currentRoleLabel())}</span></span>${ic('chevD')}</button>
            <div id="profMenu" class="prof-menu" onclick="event.stopPropagation()">
              <div class="prof-head"><b style="display:inline-flex;align-items:center;gap:4px">${esc(currentActorName())}${verifiedBadge(currentActorVerified())}</b><div class="mu xs-t">${esc(currentRoleLabel())} · ${esc(co.name)}</div></div>
              ${me ? `<button onclick="document.getElementById('profMenu').classList.remove('open');openEmpProfileModal('${co.id}','${me.id}')">${ic('usr')} My Profile</button>` : ''}
              <button onclick="document.getElementById('profMenu').classList.remove('open');openThemeModal()">${ic('palette')} Workspace Theme</button>
              <button onclick="document.getElementById('profMenu').classList.remove('open');changePwModal(false)">${ic('key')} Change Password</button>
              <button class="danger" onclick="logout()">${ic('out')} Sign Out</button>
            </div>
          </div>
        </div>
      </header>
      <div class="ws-stage">${wmLayer}<div class="page-body">${empAlertHtml}${bodyHtml}</div></div>
      ${renderStatusBar(co)}
      <div class="bnav">
        ${primaryMob.map(k => { const m = ALL_MODULES.find(x => x.key === k); return `<button class="${tab === k ? 'on' : ''}" onclick="go('${k}')">${ic(m.icon)}<span>${esc(m.short || m.label.split(' ')[0])}</span></button>`; }).join('')}
        <button onclick="openNavPopup()">${ic('more')}<span>More</span></button>
      </div>`;
    saveDB(true);
    if (me && typeof maybeShowEmpAlertPopup === 'function') {
      setTimeout(() => maybeShowEmpAlertPopup(co, me), 160);
    }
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

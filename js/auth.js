/* ===== Arctic HRMS — Authentication, RBAC & Hierarchy Approval Routing ===== */
'use strict';

function curSA() {
  return SESS?.type === 'sa' ? DB.platform.superAdmins.find(a => a.id === SESS.id) || null : null;
}
function isSA() { return SESS?.type === 'sa' && !!curSA(); }
function isInSAMode() { return isSA() && !SESS.viewingCompanyId; }
function isViewingCo() { return isSA() && !!SESS.viewingCompanyId; }
function curCo() {
  if (isSA()) return SESS.viewingCompanyId ? getCo(SESS.viewingCompanyId) : null;
  return SESS?.companyId ? getCo(SESS.companyId) : null;
}
function curUser() {
  const co = curCo();
  if (!co || SESS?.type !== 'user') return null;
  return co.users.find(u => u.id === SESS.id) || null;
}
function curEmp() {
  const co = curCo();
  if (!co || SESS?.type !== 'emp') return null;
  return getEmp(co, SESS.id);
}
function currentActorName() {
  if (isSA()) return curSA()?.name || 'Super Admin';
  if (SESS?.type === 'user') return curUser()?.name || 'Admin User';
  if (SESS?.type === 'emp') return curEmp()?.name || 'Employee';
  return 'System';
}
function currentRoleLabel() {
  if (isSA()) return 'Super Admin';
  if (SESS?.type === 'user') return curUser()?.role || 'Company User';
  if (SESS?.type === 'emp') return curEmp()?.role || 'Employee';
  return 'Guest';
}
function currentRoleKey() {
  if (isSA()) return 'sa';
  const r = currentRoleLabel();
  if (r === 'Company Admin') return 'coAdmin';
  if (r === 'HR Admin') return 'hr';
  if (r === 'Finance / Payroll Admin') return 'fin';
  if (r === 'Upper Authority') return 'upper';
  if (r === 'General Manager') return 'gm';
  if (r === 'Manager') return 'mgr';
  return 'emp';
}

function validateSession() {
  if (!SESS) return false;
  const maxIdleMin = Math.max(5, Number(DB?.platform?.settings?.sessionTimeoutMin) || 480);
  if (SESS.lastActivity && (Date.now() - SESS.lastActivity) > maxIdleMin * 60000) {
    SESS = null;
    try { lsDel(SESS_KEY); } catch (_) {}
    if (typeof toast === 'function') toast('Session expired due to inactivity. Please sign in again.', 'warn');
    return false;
  }
  SESS.lastActivity = Date.now();
  if (SESS.type === 'sa') {
    const a = DB.platform.superAdmins.find(x => x.id === SESS.id);
    if (!a || a.banned) { SESS = null; return false; }
    if (SESS.viewingCompanyId && !getCo(SESS.viewingCompanyId)) { SESS.viewingCompanyId = null; }
    return true;
  }
  const co = getCo(SESS.companyId);
  if (!co || co.status === 'Suspended') { SESS = null; return false; }
  if (SESS.type === 'user') {
    const u = co.users.find(x => x.id === SESS.id);
    if (!u || u.banned) { SESS = null; return false; }
    return true;
  }
  if (SESS.type === 'emp') {
    const e = getEmp(co, SESS.id);
    if (!e || e.banned || e.status === 'Exited') { SESS = null; return false; }
    return true;
  }
  SESS = null;
  return false;
}

/* Module & Granular Permission Checks */
function canModule(modKey, co = curCo()) {
  if (isSA()) return !co ? true : Boolean(co.modules[modKey] !== false || modKey === 'dash' || modKey === 'co');
  if (!co || co.modules[modKey] === false) return false;
  if (modKey === 'dash') return true;
  const u = curUser();
  if (u) {
    if (u.moduleAccess && typeof u.moduleAccess[modKey] === 'boolean') return u.moduleAccess[modKey];
    if (u.role === 'Company Admin') {
      if (modKey === 'loans') return typeof canManageLoans === 'function' ? canManageLoans(co) : false;
      return true;
    }
    if (modKey === 'onboard') return canPerm('manageOnboard', co);
    if (modKey === 'emp') return canPerm('viewEmp', co) || canPerm('editEmp', co);
    if (modKey === 'org') return canPerm('viewOrg', co) || canPerm('editOrg', co);
    if (modKey === 'docs') return canPerm('manageDocs', co);
    if (modKey === 'att') return canPerm('viewAtt', co) || canPerm('editAtt', co);
    if (modKey === 'shifts') return canPerm('manageShifts', co);
    if (modKey === 'lv') return canPerm('approveLv', co) || canPerm('adjustLv', co) || canPerm('manageLvPolicy', co);
    if (modKey === 'tasks') return canPerm('manageTasks', co);
    if (modKey === 'appr') return canPerm('approveLv', co) || canPerm('approveReg', co) || canPerm('approveExp', co) || (typeof canManageLoans === 'function' && canManageLoans(co)) || canPerm('approvePayroll', co) || canPerm('manageExits', co) || canPerm('manageDocs', co);
    if (modKey === 'perf') return canPerm('managePerf', co);
    if (modKey === 'lms') return canPerm('manageLms', co);
    if (modKey === 'pay') return canPerm('viewSal', co) || canPerm('editPayroll', co) || canPerm('approvePayroll', co) || canPerm('disbursePayroll', co);
    if (modKey === 'exp') return canPerm('approveExp', co);
    if (modKey === 'loans') return typeof canManageLoans === 'function' ? canManageLoans(co) : canPerm('manageLoans', co);
    if (modKey === 'assets') return canPerm('manageAssets', co);
    if (modKey === 'exit') return canPerm('manageExits', co);
    if (modKey === 'desk') return canPerm('resolveTix', co) || canPerm('postAnn', co);
    if (modKey === 'rep') return canPerm('viewReports', co);
    if (modKey === 'usr') return canPerm('manageUsers', co);
    if (modKey === 'co') return canPerm('editCompany', co);
    if (modKey === 'log') return canPerm('viewAudit', co);
    return false;
  }
  const e = curEmp();
  if (!e) return false;
  if (e.moduleOverrides && typeof e.moduleOverrides[modKey] === 'boolean') return e.moduleOverrides[modKey];
  if (['att', 'lv', 'tasks', 'pay', 'exp', 'loans', 'docs', 'perf', 'lms', 'assets', 'exit', 'desk'].includes(modKey)) return true;
  if (e.role === 'Employee') return false;
  if (modKey === 'appr') return true;
  if (modKey === 'emp') return ['Manager', 'General Manager', 'Upper Authority', 'HR Admin', 'Finance / Payroll Admin', 'Company Admin'].includes(e.role);
  if (modKey === 'org') return true;
  if (modKey === 'shifts') return canPerm('manageShifts', co);
  if (modKey === 'rep') return canPerm('viewReports', co);
  if (modKey === 'usr') return canPerm('manageUsers', co);
  if (modKey === 'co') return canPerm('editCompany', co);
  if (modKey === 'log') return canPerm('viewAudit', co);
  return false;
}

function canPerm(permKey, co = curCo()) {
  if (isSA()) return true;
  if (!co) return false;
  const u = curUser();
  if (u) {
    if (u.perms && typeof u.perms[permKey] === 'boolean') return u.perms[permKey];
    return Boolean(co.rolesConfig?.[u.role]?.[permKey]);
  }
  const e = curEmp();
  if (!e) return false;
  if (e.permOverrides && typeof e.permOverrides[permKey] === 'boolean') return e.permOverrides[permKey];
  return Boolean(co.rolesConfig?.[e.role]?.[permKey]);
}

/* Strict Hierarchy-Aware Employee Visibility Scoping */
function reporteeIds(co, rootEmpId) {
  const seen = new Set();
  const walk = mgrId => {
    co.emps.forEach(e => {
      if (e.mgrId === mgrId && !seen.has(e.id)) {
        seen.add(e.id);
        walk(e.id);
      }
    });
  };
  walk(rootEmpId);
  return [...seen];
}

function visibleEmpIds(co = curCo()) {
  if (!co) return [];
  if (isSA()) return co.emps.map(e => e.id);
  const u = curUser();
  if (u) {
    if (u.scope === 'company' || ['Company Admin', 'HR Admin', 'Finance / Payroll Admin', 'Upper Authority'].includes(u.role)) {
      return co.emps.map(e => e.id);
    }
    if (u.scope === 'dept' && u.deptId) {
      return co.emps.filter(e => e.deptId === u.deptId || (u.empIds || []).includes(e.id)).map(e => e.id);
    }
    if (u.scope === 'subdept' && u.subDeptId) {
      return co.emps.filter(e => e.subDeptId === u.subDeptId || (u.empIds || []).includes(e.id)).map(e => e.id);
    }
    return co.emps.filter(e => (u.empIds || []).includes(e.id)).map(e => e.id);
  }
  const e = curEmp();
  if (!e) return [];
  if (['Company Admin', 'HR Admin', 'Finance / Payroll Admin', 'Upper Authority'].includes(e.role)) {
    return co.emps.map(x => x.id);
  }
  if (e.role === 'General Manager') {
    const ids = new Set([e.id, ...reporteeIds(co, e.id)]);
    // All employees in departments where this employee is assigned as GM
    const gmDepts = co.depts.filter(d => d.gmId === e.id).map(d => d.id);
    if (gmDepts.length) {
      co.emps.forEach(x => { if (gmDepts.includes(x.deptId)) ids.add(x.id); });
    } else if (e.deptId) {
      // Fallback: GM's own department
      co.emps.forEach(x => { if (x.deptId === e.deptId) ids.add(x.id); });
    }
    return [...ids];
  }
  if (e.role === 'Manager') {
    const ids = new Set([e.id, ...reporteeIds(co, e.id)]);
    // Also include sub-departments where this manager is assigned lead
    co.depts.forEach(d => d.subs.forEach(sd => {
      if (sd.leadId === e.id) {
        co.emps.forEach(x => { if (x.subDeptId === sd.id) ids.add(x.id); });
      }
    }));
    return [...ids];
  }
  return [e.id];
}

/* Hierarchy-Based Multi-Level Approval Chain Builder */
function resolveApproverCandidates(co, targetEmp, levelKey) {
  const dept = targetEmp ? getDept(co, targetEmp.deptId) : null;
  if (levelKey === 'mgr') {
    return targetEmp?.mgrId ? [targetEmp.mgrId] : [];
  }
  if (levelKey === 'gm') {
    if (dept?.gmId) return [dept.gmId];
    return co.emps.filter(e => e.role === 'General Manager' && (!dept || e.deptId === dept.id) && e.status !== 'Exited').map(e => e.id);
  }
  if (levelKey === 'upper') {
    if (dept?.reportsToId) return [dept.reportsToId];
    return co.emps.filter(e => e.role === 'Upper Authority' && e.status !== 'Exited').map(e => e.id);
  }
  if (levelKey === 'hr') {
    return co.emps.filter(e => e.role === 'HR Admin' && e.status !== 'Exited').map(e => e.id);
  }
  if (levelKey === 'fin') {
    return co.emps.filter(e => e.role === 'Finance / Payroll Admin' && e.status !== 'Exited').map(e => e.id);
  }
  if (levelKey === 'coAdmin') {
    return co.users.filter(u => u.role === 'Company Admin' && !u.banned).map(u => 'u:' + u.id);
  }
  return [];
}

function buildApprovalChain(co, targetEmp, kind) {
  const cfg = co.approvals?.[kind] || { levels: ['mgr', 'gm'], allowSkipMissing: true };
  const steps = [];
  const usedEmpIds = new Set();
  const selfId = targetEmp?.id;

  (cfg.levels || []).forEach(lk => {
    const rawCands = resolveApproverCandidates(co, targetEmp, lk).filter(c => c !== selfId && !usedEmpIds.has(c));
    let label = APPROVER_ROLE_LABELS[lk] || lk;
    let assigneeName = '';
    if (rawCands.length) {
      const first = rawCands[0];
      if (String(first).startsWith('u:')) {
        const u = co.users.find(x => 'u:' + x.id === first);
        assigneeName = u ? u.name : label;
      } else {
        const ae = getEmp(co, first);
        assigneeName = ae ? `${ae.name} (${ae.code})` : label;
      }
      rawCands.forEach(c => usedEmpIds.add(c));
    } else if (cfg.allowSkipMissing && ['mgr', 'gm', 'upper'].includes(lk)) {
      return; // Skip missing hierarchy slot cleanly
    }
    steps.push({
      levelKey: lk,
      label,
      assigneeIds: rawCands,
      assigneeName: assigneeName || label,
      status: 'Pending',
      actedBy: '',
      actedAt: '',
      remarks: ''
    });
  });

  // Always guarantee at least 1 approval step (fallback HR / Company Admin)
  if (!steps.length) {
    steps.push({
      levelKey: 'coAdmin',
      label: 'HR / Company Admin',
      assigneeIds: [],
      assigneeName: 'Company Admin / HR Admin',
      status: 'Pending',
      actedBy: '',
      actedAt: '',
      remarks: ''
    });
  }
  return steps;
}

function canActOnStep(co, req, kind) {
  if (!req || !req.chain || req.status !== 'Pending') return false;
  const step = req.chain[req.currentLevel || 0];
  if (!step || step.status !== 'Pending') return false;

  if (isSA()) return true;
  const meEmp = curEmp();
  const meUser = curUser();

  // Prevent self-approval for employees (unless Super Admin)
  if (meEmp && req.empId && meEmp.id === req.empId) return false;

  if (meEmp && step.assigneeIds.includes(meEmp.id)) return true;
  if (meUser && step.assigneeIds.includes('u:' + meUser.id)) return true;

  // Loans are strictly handled by Accounts / Finance Department
  if (kind === 'loan') return typeof canManageLoans === 'function' && canManageLoans(co);

  // Fallback by permission/role matching the step level
  const rk = currentRoleKey();
  if (rk === 'coAdmin') return true;
  if (step.levelKey === 'hr' && rk === 'hr') return true;
  if (step.levelKey === 'fin' && rk === 'fin') return true;
  if (step.levelKey === 'upper' && rk === 'upper') return true;
  if (step.levelKey === 'gm' && (rk === 'gm' || rk === 'upper')) {
    return !meEmp || !req.empId || visibleEmpIds(co).includes(req.empId);
  }
  if (step.levelKey === 'mgr' && canPerm(kind === 'leave' ? 'approveLv' : kind === 'regularization' ? 'approveReg' : kind === 'shiftChange' ? 'manageShifts' : kind === 'expense' ? 'approveExp' : 'approvePayroll', co)) {
    if (!req.empId || visibleEmpIds(co).includes(req.empId)) return true;
  }
  // If step has no explicit assignee, let users with relevant approval permission act
  if (!step.assigneeIds.length) {
    const pMap = { leave: 'approveLv', regularization: 'approveReg', shiftChange: 'manageShifts', expense: 'approveExp', payroll: 'approvePayroll', salaryRevision: 'approvePayroll' };
    if (canPerm(pMap[kind] || 'approveLv', co)) return true;
  }
  return false;
}

/* Login Screen & Actions */
function loginView() {
  const remId = lsGet('arctic_rem_id') || '';
  const coCount = DB.companies.length;
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return `
  <div class="login-shell">
    <aside class="login-side">
      <div class="login-side-top">
        <div class="login-brand">
          ${logoSvg(40)}
          <div>
            <div class="login-brand-name">Arctic HRMS</div>
            <div class="login-brand-sub">Workforce &amp; Payroll Platform</div>
          </div>
        </div>
        <div class="login-eyebrow">Enterprise HR Suite</div>
        <h1>Unified HR operations for every organization.</h1>
        <p class="login-lead">A dedicated multi-company platform built for streamlined onboarding, structured reporting hierarchies, shift-based attendance, leave governance, and compliant payroll processing.</p>
        <div class="login-feats">
          <div class="login-feat"><span class="fi">${ic('shield')}</span><div><b>Dedicated Organization Workspaces</b><span>Strict company separation with role-based access and module controls.</span></div></div>
          <div class="login-feat"><span class="fi">${ic('org')}</span><div><b>Structured Org Hierarchy</b><span>Departments, sub-departments, General Managers, and escalation chains.</span></div></div>
          <div class="login-feat"><span class="fi">${ic('shift')}</span><div><b>Time, Shifts &amp; Leave Policies</b><span>Custom shift codes, attendance regularization, accruals, and holiday sync.</span></div></div>
          <div class="login-feat"><span class="fi">${ic('pay')}</span><div><b>Statutory Payroll &amp; Payslips</b><span>Editable pay runs, locked history, bank payout files, and formal A4 slips.</span></div></div>
        </div>
      </div>
      <div class="login-side-foot">
        <div class="login-trust">
          <span>${ic('check')} Multi-Company Isolation</span>
          <span>${ic('check')} Audit-Ready Logs</span>
          <span>${ic('check')} Mobile Friendly</span>
        </div>
        <div class="login-copy">&copy; ${new Date().getFullYear()} Arctic HRMS &middot; ${coCount} active ${coCount === 1 ? 'organization' : 'organizations'}</div>
      </div>
    </aside>

    <div class="login-right">
      <div class="login-mob-head">
        <div class="login-mob-brand">
          ${logoSvg(34)}
          <div>
            <div class="login-brand-name">Arctic HRMS</div>
            <div class="login-brand-sub">Workforce &amp; Payroll Platform</div>
          </div>
        </div>
        <div class="row" style="gap:6px">
          <button type="button" class="login-theme-btn" onclick="openThemeModal()" aria-label="Choose theme" title="Choose theme">${ic('palette')}</button>
          <button type="button" class="login-theme-btn" onclick="toggleTheme()" aria-label="Toggle dark mode">${ic(isDark ? 'sun' : 'moon')}</button>
        </div>
      </div>

      <div class="login-theme-bar desktop-only">
        <button type="button" class="login-theme-btn" onclick="openThemeModal()" aria-label="Choose theme" title="Choose theme">${ic('palette')}</button>
        <button type="button" class="login-theme-btn" onclick="toggleTheme()" aria-label="Toggle dark mode" title="Toggle light/dark mode">${ic(isDark ? 'sun' : 'moon')}</button>
      </div>

      <div class="login-main">
        <form class="login-card" onsubmit="return handleLogin(event)" novalidate>
          <div class="login-card-hd">
            <div class="login-portal-badge">${ic('lock')} Secure Portal Access</div>
            <h2>Welcome back</h2>
            <p>Sign in with your Employee ID, work email, or administrator account.</p>
          </div>

          <label class="lb login-lb">Employee ID, Username or Email
            <div class="inp-wrap">
              <span class="l-ic">${ic('usr')}</span>
              <input id="login_id" value="${esc(remId)}" placeholder="e.g. EMP001 or name@company.com" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="email" required>
            </div>
          </label>

          <label class="lb login-lb">Password
            <div class="inp-wrap">
              <span class="l-ic">${ic('lock')}</span>
              <input id="login_pw" type="password" placeholder="Enter your password" autocomplete="current-password" required>
              <button type="button" class="r-btn" id="login_eye" onclick="toggleLoginPw()" aria-label="Toggle password visibility">${ic('eyeOff')}</button>
            </div>
          </label>

          <div class="login-row-meta">
            <label class="login-rem"><input type="checkbox" id="login_rem" ${remId ? 'checked' : ''}><span>Remember my ID</span></label>
            <button type="button" class="login-link" onclick="forgotPwModal()">Need help signing in?</button>
          </div>

          <div id="login_err" class="login-err" role="alert"></div>

          <button class="login-submit" type="submit">Sign In to Portal ${ic('chevR')}</button>

          <div class="login-status-note">
            ${ic(coCount ? 'co' : 'shield')}
            <span>${coCount
              ? `<b>${coCount}</b> onboarded ${coCount === 1 ? 'organization' : 'organizations'} currently active. Use your company credentials to continue.`
              : 'No client organizations onboarded yet. Platform Administrators can sign in to set up the first company.'}</span>
          </div>
        </form>
      </div>

      <div class="login-right-foot">
        <span>Protected access &middot; Activity is logged for security</span>
        <span class="login-mob-copy">&copy; ${new Date().getFullYear()} Arctic HRMS</span>
      </div>
    </div>
  </div>`;
}

function toggleLoginPw() {
  const inp = document.getElementById('login_pw');
  const btn = document.getElementById('login_eye');
  if (!inp || !btn) return;
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  btn.innerHTML = ic(show ? 'eye' : 'eyeOff');
}

function forgotPwModal() {
  modal(`<div class="mhd"><h3>Sign-In &amp; Password Assistance</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <p style="margin-top:0;color:var(--tx-2)">For account security, password resets are handled by an authorized administrator:</p>
    <ul style="padding-left:18px;color:var(--tx-2);line-height:1.75;margin:0 0 12px">
      <li><b>Employees &amp; Managers:</b> Reach out to your company HR or Company Administrator.</li>
      <li><b>Company Administrators:</b> Contact your Arctic HRMS Platform Administrator.</li>
      <li><b>Platform Administrators:</b> Coordinate with your organization&rsquo;s system owner.</li>
    </ul>
    <div class="callout info sm-t">${ic('key')}<div>First-time users sign in with their issued temporary password and are prompted to set a private password immediately.</div></div>
    <div class="mft"><button class="b pri" onclick="closeM()">Understood</button></div>`);
}

function handleLogin(ev) {
  ev.preventDefault();
  ensureDB();
  const idInput = (document.getElementById('login_id')?.value || '').trim();
  const idLower = idInput.toLowerCase();
  const pw = document.getElementById('login_pw')?.value || '';
  const rem = document.getElementById('login_rem')?.checked;
  const errEl = document.getElementById('login_err');
  const fail = msg => {
    errEl.textContent = msg;
    const card = errEl.closest('form');
    card.classList.remove('shake');
    void card.offsetWidth;
    card.classList.add('shake');
    return false;
  };
  if (rem) lsSet('arctic_rem_id', idInput); else lsDel('arctic_rem_id');

  // 1. Platform Super Admin lookup
  const sa = DB.platform.superAdmins.find(a => a.id.toLowerCase() === idLower || (a.email || '').toLowerCase() === idLower);
  if (sa) {
    if (!verifyPw(pw, sa.pwHash)) return fail('Incorrect credentials.');
    if (sa.banned) return fail('This Super Admin account is disabled.');
    sa.lastLogin = nowStamp();
    SESS = { type: 'sa', id: sa.id, companyId: null, viewingCompanyId: null };
    tab = 'sa_dash';
    addPlatformAudit('Super Admin Login', `${sa.name} (${sa.id})`);
    saveDB();
    withBuffer('Signing in to Platform Console...', () => {
      toast(`Welcome, ${sa.name}`, 'ok');
      render();
    }, 340);
    return false;
  }

  // 2. Company Users (Company Admin, Dept Users, Payroll Users)
  for (const co of DB.companies) {
    const u = co.users.find(x => (x.username || '').toLowerCase() === idLower || (x.email || '').toLowerCase() === idLower);
    if (u) {
      if (!verifyPw(pw, u.pwHash)) return fail('Incorrect credentials.');
      if (co.status === 'Suspended') return fail(`Access suspended: ${co.name} is currently paused.`);
      if (u.banned) return fail(`Account banned${u.banReason ? ': ' + u.banReason : '.'}`);
      SESS = { type: 'user', id: u.id, companyId: co.id, viewingCompanyId: null };
      tab = 'dash';
      addCoAudit(co, 'User Signed In', `${u.name} (${u.username})`);
      saveDB();
      withBuffer(`Loading ${co.name}...`, () => {
        toast(`Welcome to ${co.name}, ${u.name}`, 'ok');
        render();
        if (u.mustChangePw) setTimeout(() => changePwModal(true), 120);
      }, 340);
      return false;
    }
  }

  // 3. Company Employees (by auto-generated Employee ID or work email, case-insensitive)
  for (const co of DB.companies) {
    const e = co.emps.find(x => (x.code || '').toLowerCase() === idLower || (x.email || '').toLowerCase() === idLower);
    if (e) {
      if (!verifyPw(pw, e.pwHash)) return fail('Incorrect credentials.');
      if (co.status === 'Suspended') return fail(`Access suspended: ${co.name} is currently paused.`);
      if (e.banned) return fail(`Account banned${e.banReason ? ': ' + e.banReason : '.'}`);
      if (e.status === 'Exited') return fail('This employee record is marked as Exited.');
      SESS = { type: 'emp', id: e.id, companyId: co.id, viewingCompanyId: null };
      tab = 'dash';
      addCoAudit(co, 'Employee Signed In', `${e.name} (${e.code})`);
      saveDB();
      withBuffer(`Loading ${co.name}...`, () => {
        toast(`Welcome to ${co.name}, ${e.name}`, 'ok');
        render();
        if (e.mustChangePw) setTimeout(() => changePwModal(true), 120);
      }, 340);
      return false;
    }
  }

  return fail('Account not found or incorrect credentials.');
}

function logout() {
  withBuffer('Signing out...', () => {
    const co = curCo();
    if (isSA()) addPlatformAudit('Super Admin Logout', currentActorName());
    else if (co) addCoAudit(co, 'Signed Out', currentActorName());
    SESS = null;
    saveDB();
    closeAll();
    render();
  }, 240);
}

function changePwModal(forced = false) {
  const m = modal(`<div class="mhd"><div><h3>${forced ? 'Set Your New Password' : 'Change Password'}</h3><div class="mu sm-t">${forced ? 'You must update your temporary password before continuing.' : 'Minimum 8 characters required.'}</div></div>${forced ? '' : `<button class="mclose" onclick="closeM()">${ic('close')}</button>`}</div>
    <div class="fg full">
      ${forced || isSA() ? '' : `<label class="lb">Current Password *<input id="cp_old" type="password"></label>`}
      <label class="lb">New Password (min 8 chars) *<input id="cp_new" type="password" autocomplete="new-password"></label>
      <label class="lb">Confirm New Password *<input id="cp_cfm" type="password" autocomplete="new-password"></label>
    </div>
    <div id="cp_err" style="color:var(--bad);font-size:12.5px;margin-top:8px"></div>
    <div class="mft">${forced ? `<button class="b g" onclick="logout()">Sign Out</button>` : `<button class="b g" onclick="closeM()">Cancel</button>`}<button class="b pri" id="cp_ok">Update Password</button></div>`, '', forced ? () => {} : null);

  if (forced) m.onclick = null;
  m.querySelector('#cp_ok').onclick = () => {
    const err = m.querySelector('#cp_err');
    const nw = m.querySelector('#cp_new').value;
    const cf = m.querySelector('#cp_cfm').value;
    let target = null;
    if (SESS.type === 'sa') target = curSA();
    else if (SESS.type === 'user') target = curUser();
    else target = curEmp();
    if (!target) return;
    if (!forced && !isSA()) {
      const old = m.querySelector('#cp_old').value;
      if (!verifyPw(old, target.pwHash)) { err.textContent = 'Current password is incorrect.'; return; }
    }
    const minL = minPwLen();
    if (nw.length < minL) { err.textContent = `New password must be at least ${minL} characters long.`; return; }
    if (nw !== cf) { err.textContent = 'Passwords do not match.'; return; }
    target.pwHash = hashPw(nw);
    target.mustChangePw = false;
    if (SESS.type === 'sa') { target.isDefaultCredential = false; addPlatformAudit('Super Admin Password Changed', target.id); }
    else addCoAudit(curCo(), 'Password Changed', currentActorName());
    saveDB();
    m.remove();
    toast('Password updated successfully', 'ok');
    render();
  };
}

function resetAccountPwModal(co, targetType, targetId) {
  let obj = null, label = '';
  const defPw = co ? (co.settings.defaultPw || DEFAULT_TEMP_PW) : (DB.platform.defaultPassword || DEFAULT_TEMP_PW);
  if (targetType === 'sa') { obj = DB.platform.superAdmins.find(a => a.id === targetId); label = obj?.name; }
  else if (targetType === 'user') { obj = co?.users.find(u => u.id === targetId); label = obj?.name; }
  else { obj = getEmp(co, targetId); label = `${obj?.name} (${obj?.code})`; }
  if (!obj) return;
  const minL = minPwLen();

  const m = modal(`<div class="mhd"><h3>Reset Password — ${esc(label)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg full">
      <label class="lb">New Temporary Password (min ${minL} chars) *<input id="rp_pw" value="${esc(defPw)}"></label>
      <label class="perm-item"><input type="checkbox" id="rp_force" checked><span>Force user to change password on next login</span></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="rp_ok">Reset Password</button></div>`);
  m.querySelector('#rp_ok').onclick = () => {
    const pw = m.querySelector('#rp_pw').value;
    if (pw.length < minL) { toast(`Password must be at least ${minL} characters`, 'err'); return; }
    obj.pwHash = hashPw(pw);
    obj.mustChangePw = !!m.querySelector('#rp_force').checked;
    if (targetType === 'sa') { obj.isDefaultCredential = false; addPlatformAudit('Password Reset', `Super Admin ${obj.id}`); }
    else addCoAudit(co, 'Password Reset', `${label}`);
    saveDB();
    m.remove();
    toast(`Password reset for ${label}. Temp password: ${pw}`, 'ok');
    render();
  };
}

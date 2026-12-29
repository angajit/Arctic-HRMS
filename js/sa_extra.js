/* ===== Arctic HRMS — Extended Super Admin Platform Modules ===== */
'use strict';

/* === 1. PLANS & BILLING === */
function getPlan(planId) {
  return DB.platform.plans.find(p => p.id === planId) || DB.platform.plans[0] || null;
}

function saPlansV() {
  const plans = DB.platform.plans;
  const cos = DB.companies;
  const mrr = cos.filter(c => c.status === 'Active' && c.subscription?.status !== 'Expired').reduce((s, c) => {
    const p = getPlan(c.subscription?.planId);
    return s + (Number(p?.priceMonthly) || 0);
  }, 0);
  const trials = cos.filter(c => c.subscription?.status === 'Trial').length;
  const pastDue = cos.filter(c => ['Past Due', 'Expired'].includes(c.subscription?.status)).length;

  return `<div class="top">
    <div><h2>Plans &amp; Subscriptions</h2><div class="sub">Define subscription tiers, employee/admin seat limits, included modules, and track organization renewals</div></div>
    <button class="b sa" onclick="openPlanModal()">${ic('plus')} Create Plan</button>
  </div>
  <div class="grid">
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Active Plans</span><span class="kic sa">${ic('grid')}</span></div><div class="kval">${plans.length}</div><div class="ksub">Configurable tiers</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Estimated MRR</span><span class="kic ok">${ic('pay')}</span></div><div class="kval">${inr(mrr)}</div><div class="ksub">Active organizations</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Trials</span><span class="kic">${ic('co')}</span></div><div class="kval">${trials}</div><div class="ksub">Organizations on trial</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Past Due / Expired</span><span class="kic ${pastDue ? 'bad' : 'ok'}">${ic('warn')}</span></div><div class="kval">${pastDue}</div><div class="ksub">Requires follow-up</div></div>
  </div>

  <div class="grid-3 sec">${plans.map(p => {
    const subscribers = cos.filter(c => c.subscription?.planId === p.id).length;
    const modCnt = ALL_MODULES.filter(m => p.modules?.[m.key] !== false).length;
    return `<div class="card" style="display:flex;flex-direction:column;gap:10px">
      <div class="row sp">
        <div><span class="code-tag">${esc(p.code)}</span> <b style="font-size:16px;margin-left:4px">${esc(p.name)}</b></div>
        <span class="tag">${subscribers} org${subscribers === 1 ? '' : 's'}</span>
      </div>
      <div style="font-size:24px;font-weight:800">${inr(p.priceMonthly)} <span class="mu sm-t" style="font-weight:500">/ month</span></div>
      <div class="mu sm-t">${esc(p.desc || '—')}</div>
      <div class="sm-t" style="display:grid;gap:4px;padding:10px;border-radius:10px;background:var(--bg)">
        <div>Max Employees: <b>${p.maxEmployees}</b></div>
        <div>Max Admin Users: <b>${p.maxAdmins}</b></div>
        <div>Modules Included: <b>${modCnt} / ${ALL_MODULES.length}</b></div>
      </div>
      <div class="row mt8" style="margin-top:auto">
        <button class="b g sm" onclick="openPlanModal('${p.id}')">${ic('edit')} Edit Plan</button>
        ${plans.length > 1 ? `<button class="b bad-g sm" onclick="deletePlan('${p.id}')">${ic('trash')}</button>` : ''}
      </div>
    </div>`;
  }).join('')}</div>

  <div class="card flush">
    <div class="card-hd" style="padding:16px 18px 0"><h3>Organization Subscription Status</h3></div>
    <div class="tw mt12"><table>
      <thead><tr><th>Organization</th><th>Plan</th><th>Billing</th><th>Employee Seats</th><th>Admin Seats</th><th>Renewal Date</th><th>Status</th><th></th></tr></thead>
      <tbody>${cos.map(c => {
        const sub = c.subscription || {};
        const p = getPlan(sub.planId);
        const empUsed = c.emps.filter(e => e.status !== 'Exited').length;
        const empMax = sub.maxEmployees || p?.maxEmployees || 100;
        const overEmp = empUsed > empMax;
        return `<tr>
          <td><b>${esc(c.name)}</b><br><span class="mu xs-t">${esc(c.prefix)}</span></td>
          <td><b>${esc(p?.name || 'Custom')}</b></td>
          <td>${esc(sub.billingCycle || 'Monthly')}</td>
          <td><b style="${overEmp ? 'color:var(--bad)' : ''}">${empUsed}</b> / ${empMax}</td>
          <td>${c.users.length} / ${sub.maxAdmins || p?.maxAdmins || 10}</td>
          <td class="mono">${esc(sub.renewalDate || '—')}</td>
          <td><span class="pill ${sub.status === 'Active' ? 'ok' : sub.status === 'Trial' ? 'info' : 'bad'}">${esc(sub.status || 'Active')}</span></td>
          <td class="n"><button class="b g sm" onclick="openSACompanyDetail('${c.id}','plan')">Manage Plan</button></td>
        </tr>`;
      }).join('') || '<tr><td colspan="8" class="mu">No organizations onboarded yet.</td></tr>'}</tbody>
    </table></div>
  </div>`;
}

function openPlanModal(planId = null) {
  const p = planId ? DB.platform.plans.find(x => x.id === planId) : null;
  const mods = p?.modules || { ...DEFAULT_MODULES_ON };
  const m = modal(`<div class="mhd"><h3>${p ? `Edit Plan — ${esc(p.name)}` : 'Create Subscription Plan'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Plan Name *<input id="pl_n" value="${esc(p?.name || '')}" placeholder="e.g. Professional"></label>
      <label class="lb">Plan Code *<input id="pl_c" value="${esc(p?.code || '')}" placeholder="e.g. PRO" style="text-transform:uppercase"></label>
      <label class="lb">Monthly Price (₹)<input id="pl_pr" type="number" min="0" value="${p?.priceMonthly ?? 2999}"></label>
      <label class="lb">Max Employees<input id="pl_me" type="number" min="1" value="${p?.maxEmployees ?? 50}"></label>
      <label class="lb">Max Admin Users<input id="pl_ma" type="number" min="1" value="${p?.maxAdmins ?? 5}"></label>
      <label class="lb span2">Description<input id="pl_d" value="${esc(p?.desc || '')}"></label>
    </div>
    <div class="mt12"><b class="sm-t">Modules Included in This Plan</b>
      <div class="perm-grid mt8">${ALL_MODULES.map(md => `<label class="perm-item"><input type="checkbox" class="pl_mod" value="${md.key}" ${mods[md.key] !== false ? 'checked' : ''} ${md.key === 'dash' ? 'disabled checked' : ''}><span>${esc(md.label)}</span></label>`).join('')}</div>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b sa" id="pl_ok">${p ? 'Save Plan' : 'Create Plan'}</button></div>`, 'lg');
  m.querySelector('#pl_ok').onclick = () => {
    const name = m.querySelector('#pl_n').value.trim();
    const code = m.querySelector('#pl_c').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!name || !code) { toast('Name and code required', 'err'); return; }
    const modules = {}; m.querySelectorAll('.pl_mod').forEach(cb => { modules[cb.value] = cb.checked; }); modules.dash = true;
    const data = {
      name, code,
      priceMonthly: Math.max(0, Number(m.querySelector('#pl_pr').value) || 0),
      maxEmployees: Math.max(1, Number(m.querySelector('#pl_me').value) || 25),
      maxAdmins: Math.max(1, Number(m.querySelector('#pl_ma').value) || 3),
      desc: m.querySelector('#pl_d').value.trim(),
      modules
    };
    if (p) { Object.assign(p, data); addPlatformAudit('Plan Updated', `${name} (${code})`); }
    else { DB.platform.plans.push({ id: uid('plan'), ...data }); addPlatformAudit('Plan Created', `${name} (${code})`); }
    saveDB(); m.remove(); toast('Plan saved', 'ok'); render();
  };
}

function deletePlan(planId) {
  if (DB.platform.plans.length <= 1) return;
  const p = DB.platform.plans.find(x => x.id === planId); if (!p) return;
  const used = DB.companies.filter(c => c.subscription?.planId === planId).length;
  if (used > 0) { toast(`Reassign ${used} organization(s) before deleting this plan`, 'err'); return; }
  confirmDlg('Delete Plan?', `Delete subscription plan <b>${esc(p.name)}</b>?`, () => {
    DB.platform.plans = DB.platform.plans.filter(x => x.id !== planId);
    addPlatformAudit('Plan Deleted', p.name); saveDB(); toast('Plan deleted', 'ok'); render();
  }, 'Delete', 'bad');
}

/* === 2. GLOBAL USER DIRECTORY (ACROSS ALL COMPANIES) === */
let guQ = '', guCo = 'ALL', guType = 'ALL';

function saUsersV() {
  const records = [];
  DB.companies.forEach(c => {
    c.users.forEach(u => records.push({ kind: 'user', co: c, id: u.id, login: u.username, name: u.name, email: u.email, role: u.role, banned: !!u.banned, mustChangePw: !!u.mustChangePw, status: u.banned ? 'Banned' : 'Active' }));
    c.emps.forEach(e => records.push({ kind: 'emp', co: c, id: e.id, login: e.code, name: e.name, email: e.email, role: e.role, banned: !!e.banned, mustChangePw: !!e.mustChangePw, status: e.banned ? 'Banned' : e.status }));
  });
  const q = guQ.toLowerCase();
  const filtered = records.filter(r => {
    if (guCo !== 'ALL' && r.co.id !== guCo) return false;
    if (guType !== 'ALL' && r.kind !== guType) return false;
    if (q && !(r.name + r.login + r.email + r.role + r.co.name).toLowerCase().includes(q)) return false;
    return true;
  });

  return `<div class="top">
    <div><h2>Global User Directory</h2><div class="sub">Search, reset passwords, ban, or manage every admin and employee across all client organizations</div></div>
    <button class="b g" onclick="exportGlobalUsersCsv()">${ic('dl')} Export All Users CSV</button>
  </div>
  <div class="row mb12">
    <input id="gu_q_inp" style="min-width:230px" placeholder="Search name, ID, email, role..." value="${esc(guQ)}" oninput="guQ=this.value;renderKeepFocus('gu_q_inp')">
    <select onchange="guCo=this.value;render()"><option value="ALL">All Organizations (${DB.companies.length})</option>${DB.companies.map(c => `<option value="${c.id}" ${guCo === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <select onchange="guType=this.value;render()"><option value="ALL" ${guType === 'ALL' ? 'selected' : ''}>All Accounts (${records.length})</option><option value="user" ${guType === 'user' ? 'selected' : ''}>Company Admins / Dept Users</option><option value="emp" ${guType === 'emp' ? 'selected' : ''}>Employees</option></select>
  </div>
  <div class="card flush">
    ${filtered.length ? `<div class="tw"><table>
      <thead><tr><th>Organization</th><th>Login / ID</th><th>Name &amp; Email</th><th>Account Type</th><th>Role</th><th>Status</th><th></th></tr></thead>
      <tbody>${filtered.map(r => `<tr>
        <td><button class="login-link" onclick="openSACompanyDetail('${r.co.id}','overview')">${esc(r.co.name)}</button></td>
        <td><span class="code-tag">${esc(r.login)}</span></td>
        <td><b>${esc(r.name)}</b><br><span class="mu xs-t">${esc(r.email || '—')}</span></td>
        <td><span class="tag">${r.kind === 'user' ? 'Admin User' : 'Employee'}</span></td>
        <td>${esc(r.role)}</td>
        <td><span class="pill ${r.status}">${esc(r.status)}</span>${r.mustChangePw ? ' <span class="pill warn">Temp Pw</span>' : ''}</td>
        <td class="n">
          <button class="b g sm" onclick="resetAccountPwModal(getCo('${r.co.id}'),'${r.kind}','${r.id}')">Reset Pw</button>
          <button class="b bad-g sm" onclick="toggleBan(getCo('${r.co.id}'),'${r.kind}','${r.id}')">${r.banned ? 'Unban' : 'Ban'}</button>
        </td>
      </tr>`).join('')}</tbody>
    </table></div>` : `<div class="empty"><b>No users match</b><p>Onboard organizations and add admins or employees to manage them here.</p></div>`}
  </div>`;
}

function exportGlobalUsersCsv() {
  const rows = [];
  DB.companies.forEach(c => {
    c.users.forEach(u => rows.push([c.prefix, c.name, 'AdminUser', u.username, u.name, u.email, u.role, u.banned ? 'Banned' : 'Active']));
    c.emps.forEach(e => rows.push([c.prefix, c.name, 'Employee', e.code, e.name, e.email, e.role, e.banned ? 'Banned' : e.status]));
  });
  csvDownload(`arctic-global-users-${todayLocal()}.csv`, ['OrgPrefix', 'Organization', 'Type', 'LoginID', 'Name', 'Email', 'Role', 'Status'], rows);
}

/* === 3. CROSS-ORG APPROVALS & PAYROLL OVERSIGHT === */
function saApprovalsV() {
  const pendingRows = [];
  const payrollRows = [];
  DB.companies.forEach(c => {
    collectAllApprovalItems(c).filter(x => x.status === 'Pending').forEach(x => {
      const e = getEmp(c, x.empId);
      pendingRows.push({ co: c, emp: e, item: x });
    });
    Object.entries(c.payrollRuns || {}).forEach(([ym, run]) => {
      if (['Draft', 'In Review', 'Approved'].includes(run.status)) {
        payrollRows.push({ co: c, ym, run });
      }
    });
  });

  return `<div class="top">
    <div><h2>Cross-Organization Approvals</h2><div class="sub">Monitor pending requests and open payroll runs across every onboarded organization</div></div>
  </div>
  <div class="grid">
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Pending Requests</span><span class="kic ${pendingRows.length ? 'warn' : 'ok'}">${ic('appr')}</span></div><div class="kval">${pendingRows.length}</div><div class="ksub">Leaves, fixes, expenses &amp; revisions</div></div>
    <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Open Payroll Runs</span><span class="kic sa">${ic('pay')}</span></div><div class="kval">${payrollRows.length}</div><div class="ksub">Draft, In Review, or Approved</div></div>
  </div>
  <div class="card flush sec">
    <div class="card-hd" style="padding:16px 18px 0"><h3>Pending Approval Items (${pendingRows.length})</h3></div>
    <div class="tw mt12"><table>
      <thead><tr><th>Organization</th><th>Type</th><th>Employee</th><th>Summary</th><th>Submitted</th><th></th></tr></thead>
      <tbody>${pendingRows.map(({ co, emp, item }) => `<tr>
        <td><b>${esc(co.name)}</b></td>
        <td><span class="tag">${esc(item.label)}</span></td>
        <td>${esc(emp?.name || '—')} <span class="mu xs-t">${esc(emp?.code || '')}</span></td>
        <td class="wrap">${esc(item.summary)}</td>
        <td class="xs-t">${esc(item.createdAt || '—')}</td>
        <td class="n">
          <button class="b pri sm" onclick="openApprovalFromSA('${co.id}','${item.kind}','${item.id}')">Review &amp; Act</button>
          <button class="b sa sm" onclick="enterCompanyWorkspace('${co.id}','appr')">Inbox</button>
        </td>
      </tr>`).join('') || '<tr><td colspan="6" class="mu">Zero pending approval items across the platform.</td></tr>'}</tbody>
    </table></div>
  </div>
  <div class="card flush">
    <div class="card-hd" style="padding:16px 18px 0"><h3>Unfinalized Payroll Runs (${payrollRows.length})</h3></div>
    <div class="tw mt12"><table>
      <thead><tr><th>Organization</th><th>Month</th><th>Status</th><th>Edits</th><th></th></tr></thead>
      <tbody>${payrollRows.map(({ co, ym, run }) => `<tr>
        <td><b>${esc(co.name)}</b></td>
        <td class="mono">${esc(ym)}</td>
        <td><span class="pill ${run.status.replace(/\s/g, '')}">${esc(run.status)}</span></td>
        <td>${Object.keys(run.overrides || {}).length} overrides</td>
        <td class="n"><button class="b pri sm" onclick="payMonth='${ym}';enterCompanyWorkspace('${co.id}','pay')">Open Payroll &rarr;</button></td>
      </tr>`).join('') || '<tr><td colspan="5" class="mu">All payroll runs are locked or disbursed.</td></tr>'}</tbody>
    </table></div>
  </div>`;
}

/* === 4. BROADCASTS & PLATFORM NOTICES === */
function saBroadcastV() {
  const list = DB.platform.broadcasts;
  return `<div class="top">
    <div><h2>Broadcasts &amp; Notices</h2><div class="sub">Publish announcements or maintenance alerts across all or selected client organizations</div></div>
    <button class="b sa" onclick="openBroadcastModal()">${ic('plus')} New Broadcast</button>
  </div>
  <div class="card flush"><div class="tw"><table>
    <thead><tr><th>Title &amp; Message</th><th>Target</th><th>Priority</th><th>Date</th><th>Status</th><th></th></tr></thead>
    <tbody>${list.map((b, i) => `<tr>
      <td class="wrap"><b>${esc(b.title)}</b><br><span class="mu sm-t">${esc(b.body)}</span></td>
      <td>${b.target === 'all' ? '<span class="tag">All Organizations</span>' : `<span class="tag">${(b.target || []).length} selected</span>`}</td>
      <td><span class="pill ${b.priority === 'Urgent' ? 'bad' : b.priority === 'Notice' ? 'warn' : 'info'}">${esc(b.priority)}</span></td>
      <td class="xs-t">${esc(b.date)}</td>
      <td><span class="pill ${b.active ? 'ok' : 'mu'}">${b.active ? 'Live' : 'Paused'}</span></td>
      <td class="n">
        <button class="b g sm" onclick="DB.platform.broadcasts[${i}].active=!DB.platform.broadcasts[${i}].active;saveDB();render()">${b.active ? 'Pause' : 'Resume'}</button>
        <button class="b bad-g sm" onclick="DB.platform.broadcasts.splice(${i},1);addPlatformAudit('Broadcast Deleted','${esc(b.title)}');saveDB();render()">${ic('trash')}</button>
      </td>
    </tr>`).join('') || '<tr><td colspan="6" class="mu">No platform broadcasts yet.</td></tr>'}</tbody>
  </table></div></div>`;
}

function openBroadcastModal() {
  const m = modal(`<div class="mhd"><h3>Publish Platform Broadcast</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg full">
      <label class="lb">Title *<input id="bc_t" placeholder="e.g. Scheduled Update This Sunday"></label>
      <label class="lb">Message *<textarea id="bc_b" placeholder="Enter announcement message shown inside client dashboards..."></textarea></label>
      <label class="lb">Priority<select id="bc_p"><option>Info</option><option>Notice</option><option>Urgent</option></select></label>
      <label class="lb">Target Audience<select id="bc_tg" onchange="document.getElementById('bc_cos').style.display=this.value==='selected'?'grid':'none'"><option value="all">All Onboarded Organizations</option><option value="selected">Selected Organizations</option></select></label>
      <div id="bc_cos" class="emp-pick" style="display:none">${DB.companies.map(c => `<label class="perm-item"><input type="checkbox" class="bc_co" value="${c.id}" checked><span>${esc(c.name)}</span></label>`).join('') || '<span class="mu sm-t">No organizations yet.</span>'}</div>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b sa" id="bc_ok">${ic('send')} Publish Broadcast</button></div>`);
  m.querySelector('#bc_ok').onclick = () => {
    const title = m.querySelector('#bc_t').value.trim(), body = m.querySelector('#bc_b').value.trim();
    if (!title || !body) { toast('Title and message required', 'err'); return; }
    const tg = m.querySelector('#bc_tg').value;
    const target = tg === 'all' ? 'all' : [...m.querySelectorAll('.bc_co:checked')].map(cb => cb.value);
    DB.platform.broadcasts.unshift({ id: uid('bc'), title, body, priority: m.querySelector('#bc_p').value, target, date: todayLocal(), by: currentActorName(), active: true });
    addPlatformAudit('Broadcast Published', `${title} (${tg})`);
    saveDB(); m.remove(); toast('Broadcast published', 'ok'); render();
  };
}

/* === 5. GLOBAL ONBOARDING TEMPLATES === */
function saTemplatesV() {
  const t = DB.platform.templates;
  return `<div class="top">
    <div><h2>Global Onboarding Templates</h2><div class="sub">Reusable defaults for shifts, leave policies, holidays, and statutory payroll rates</div></div>
    ${DB.companies.length ? `<button class="b sa" onclick="openPushTemplateModal()">${ic('send')} Push to Existing Org</button>` : ''}
  </div>
  <div class="grid-2 sec">
    <div class="card flush">
      <div class="card-hd" style="padding:14px 16px 0"><h3>Default Shift Codes (${t.shifts.length})</h3><button class="b g sm" onclick="addTplShift()">${ic('plus')} Add</button></div>
      <div class="tw mt8"><table class="compact">
        <thead><tr><th>Code</th><th>Name</th><th>Timings</th><th>Grace</th><th></th></tr></thead>
        <tbody>${t.shifts.map((s, i) => `<tr><td><span class="code-tag">${esc(s.code)}</span></td><td>${esc(s.name)}</td><td class="mono">${esc(s.start)}–${esc(s.end)}</td><td>${s.grace}m</td><td class="n">${t.shifts.length > 1 ? `<button class="b bad-g sm" onclick="DB.platform.templates.shifts.splice(${i},1);saveDB();render()">×</button>` : ''}</td></tr>`).join('')}</tbody>
      </table></div>
    </div>
    <div class="card flush">
      <div class="card-hd" style="padding:14px 16px 0"><h3>Default Leave Policies (${t.leavePolicies.length})</h3><button class="b g sm" onclick="addTplLeave()">${ic('plus')} Add</button></div>
      <div class="tw mt8"><table class="compact">
        <thead><tr><th>Code</th><th>Name</th><th class="n">Quota</th><th class="n">Accrual/mo</th><th></th></tr></thead>
        <tbody>${t.leavePolicies.map((p, i) => `<tr><td><span class="code-tag">${esc(p.code)}</span></td><td>${esc(p.name)}</td><td class="n">${p.quota}</td><td class="n">${p.monthlyAccrual}</td><td class="n">${p.code !== 'LOP' ? `<button class="b bad-g sm" onclick="DB.platform.templates.leavePolicies.splice(${i},1);saveDB();render()">×</button>` : ''}</td></tr>`).join('')}</tbody>
      </table></div>
    </div>
  </div>
  <div class="grid-2">
    <div class="card flush">
      <div class="card-hd" style="padding:14px 16px 0"><h3>Default Holidays (${t.holidays.length})</h3><button class="b g sm" onclick="addTplHol()">${ic('plus')} Add</button></div>
      <div class="tw mt8"><table class="compact">
        <thead><tr><th>Date</th><th>Holiday</th><th>Type</th><th></th></tr></thead>
        <tbody>${t.holidays.map((h, i) => `<tr><td class="mono">${esc(h.date)}</td><td>${esc(h.name)}</td><td>${esc(h.type)}</td><td class="n"><button class="b bad-g sm" onclick="DB.platform.templates.holidays.splice(${i},1);saveDB();render()">×</button></td></tr>`).join('') || '<tr><td colspan="4" class="mu">None</td></tr>'}</tbody>
      </table></div>
    </div>
    <div class="card">
      <div class="card-hd"><h3>Default Statutory Payroll Rates</h3><button class="b sa sm" onclick="saveTplPayroll()">Save Rates</button></div>
      <div class="fg">
        <label class="lb">PF Employee %<input id="tp_pfr" type="number" step="0.1" value="${t.payroll.pfRate}"></label>
        <label class="lb">PF Employer %<input id="tp_pfer" type="number" step="0.1" value="${t.payroll.pfErRate}"></label>
        <label class="lb">PF Cap (₹)<input id="tp_pfc" type="number" value="${t.payroll.pfCap}"></label>
        <label class="lb">ESIC Emp %<input id="tp_esr" type="number" step="0.05" value="${t.payroll.esicEmpRate}"></label>
        <label class="lb">ESIC Er %<input id="tp_eser" type="number" step="0.05" value="${t.payroll.esicErRate}"></label>
        <label class="lb">ESIC Cap (₹)<input id="tp_est" type="number" value="${t.payroll.esicThreshold}"></label>
        <label class="lb">PT Default (₹)<input id="tp_pt" type="number" value="${t.payroll.ptDefault}"></label>
        <label class="lb">Pay Day<input id="tp_pd" type="number" min="1" max="31" value="${t.payroll.payDayOfMonth}"></label>
      </div>
    </div>
  </div>`;
}
function addTplShift() {
  const m = modal(`<div class="mhd"><h3>Add Template Shift Code</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg"><label class="lb">Code *<input id="ts_c" style="text-transform:uppercase"></label><label class="lb">Name *<input id="ts_n"></label><label class="lb">Start<input id="ts_s" type="time" value="09:00"></label><label class="lb">End<input id="ts_e" type="time" value="18:00"></label><label class="lb">Grace (m)<input id="ts_g" type="number" value="15"></label></div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b sa" id="ts_ok">Add Shift</button></div>`);
  m.querySelector('#ts_ok').onclick = () => {
    const code = m.querySelector('#ts_c').value.trim().toUpperCase(), name = m.querySelector('#ts_n').value.trim();
    if (!code || !name) return;
    DB.platform.templates.shifts.push({ id: uid('sh'), code, name, start: m.querySelector('#ts_s').value, end: m.querySelector('#ts_e').value, grace: Number(m.querySelector('#ts_g').value) || 15, breakMin: 30, fullDayHrs: 8, halfDayHrs: 4, wo: [0], color: '#2563EB', active: true });
    saveDB(); m.remove(); toast('Template shift added', 'ok'); render();
  };
}
function addTplLeave() {
  const m = modal(`<div class="mhd"><h3>Add Template Leave Policy</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg"><label class="lb">Code *<input id="tl_c" style="text-transform:uppercase"></label><label class="lb">Name *<input id="tl_n"></label><label class="lb">Quota/yr<input id="tl_q" type="number" value="10"></label><label class="lb">Accrual/mo<input id="tl_a" type="number" step="0.01" value="0.83"></label></div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b sa" id="tl_ok">Add Policy</button></div>`);
  m.querySelector('#tl_ok').onclick = () => {
    const code = m.querySelector('#tl_c').value.trim().toUpperCase(), name = m.querySelector('#tl_n').value.trim();
    if (!code || !name) return;
    DB.platform.templates.leavePolicies.push({ id: uid('lp'), code, name, quota: Number(m.querySelector('#tl_q').value) || 0, monthlyAccrual: Number(m.querySelector('#tl_a').value) || 0, carryForward: 0, paid: true, requiresApproval: true, maxConsec: 10, color: '#2563EB', active: true });
    saveDB(); m.remove(); toast('Template policy added', 'ok'); render();
  };
}
function addTplHol() {
  const m = modal(`<div class="mhd"><h3>Add Template Holiday</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg"><label class="lb">Date *<input id="th_d" type="date" value="${todayLocal()}"></label><label class="lb">Name *<input id="th_n"></label><label class="lb">Type<select id="th_t"><option>National</option><option>Festival</option><option>Company</option></select></label></div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b sa" id="th_ok">Add Holiday</button></div>`);
  m.querySelector('#th_ok').onclick = () => {
    const date = m.querySelector('#th_d').value, name = m.querySelector('#th_n').value.trim();
    if (!date || !name) return;
    DB.platform.templates.holidays.push({ id: uid('hol'), date, name, type: m.querySelector('#th_t').value, optional: false });
    saveDB(); m.remove(); toast('Template holiday added', 'ok'); render();
  };
}
function saveTplPayroll() {
  const g = id => Number(document.getElementById(id)?.value || 0);
  Object.assign(DB.platform.templates.payroll, { pfRate: g('tp_pfr'), pfErRate: g('tp_pfer'), pfCap: g('tp_pfc'), esicEmpRate: g('tp_esr'), esicErRate: g('tp_eser'), esicThreshold: g('tp_est'), ptDefault: g('tp_pt'), payDayOfMonth: Math.max(1, Math.min(31, g('tp_pd'))) });
  addPlatformAudit('Template Rates Updated', 'Default payroll statutory rates saved');
  saveDB(); toast('Default payroll rates saved', 'ok'); render();
}
function openPushTemplateModal() {
  const m = modal(`<div class="mhd"><h3>Push Global Templates to Organization</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg full">
      <label class="lb">Target Organization<select id="pt_co">${DB.companies.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
      <label class="perm-item"><input type="checkbox" id="pt_sh" checked><span>Merge missing shift codes</span></label>
      <label class="perm-item"><input type="checkbox" id="pt_lv" checked><span>Merge missing leave policies</span></label>
      <label class="perm-item"><input type="checkbox" id="pt_hl" checked><span>Merge missing holidays</span></label>
      <label class="perm-item"><input type="checkbox" id="pt_pr"><span>Overwrite statutory payroll rates</span></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b sa" id="pt_ok">Apply Templates</button></div>`);
  m.querySelector('#pt_ok').onclick = () => {
    const co = getCo(m.querySelector('#pt_co').value); if (!co) return;
    const t = DB.platform.templates;
    if (m.querySelector('#pt_sh').checked) t.shifts.forEach(s => { if (!co.shifts.some(x => x.code === s.code)) co.shifts.push({ ...s, id: uid('sh') }); });
    if (m.querySelector('#pt_lv').checked) t.leavePolicies.forEach(p => { if (!co.leavePolicies.some(x => x.code === p.code)) co.leavePolicies.push({ ...p, id: uid('lp') }); });
    if (m.querySelector('#pt_hl').checked) t.holidays.forEach(h => { if (!co.holidays.some(x => x.date === h.date)) co.holidays.push({ ...h, id: uid('hol') }); });
    if (m.querySelector('#pt_pr').checked) Object.assign(co.settings, t.payroll);
    addPlatformAudit('Templates Pushed', co.name);
    addCoAudit(co, 'Global Templates Applied', 'Updated by Super Admin');
    saveDB(); m.remove(); toast(`Templates applied to ${co.name}`, 'ok'); render();
  };
}

/* === 6. PLATFORM REPORTS & COMPLIANCE === */
function saReportsV() {
  const ym = monthLocal();
  const reps = [
    ['Organizations Master CSV', 'All onboarded companies, statutory IDs, plans, employee counts & status', () => csvDownload(`arctic-organizations-${todayLocal()}.csv`, ['Prefix', 'Name', 'Legal', 'City', 'State', 'GSTIN', 'CIN', 'PAN', 'TAN', 'Plan', 'Status', 'Employees', 'Admins'], DB.companies.map(c => [c.prefix, c.name, c.legal, c.city, c.state, c.gstin, c.cin, c.pan, c.tan, getPlan(c.subscription?.planId)?.name || '', c.status, c.emps.length, c.users.length]))],
    [`Cross-Org Payroll Summary (${ym})`, 'Monthly headcount, gross, deductions, net payout & run status per org', () => csvDownload(`arctic-payroll-summary-${ym}.csv`, ['Prefix', 'Organization', 'Employees', 'RunStatus', 'TotalGross', 'TotalDed', 'TotalNet'], DB.companies.map(c => { const rows = c.emps.filter(e => e.status !== 'Exited').map(e => calcEmployeePayroll(c, e, ym)).filter(x => !x.frozen); return [c.prefix, c.name, rows.length, c.payrollRuns?.[ym]?.status || 'Draft', rows.reduce((a, r) => a + r.gross, 0), rows.reduce((a, r) => a + r.ded, 0), rows.reduce((a, r) => a + r.net, 0)]; }))],
    ['Subscriptions & Revenue Report', 'Plan tiers, billing cycles, renewal dates, seat usage & monthly value', () => csvDownload(`arctic-subscriptions-${todayLocal()}.csv`, ['Org', 'Plan', 'MonthlyPrice', 'Cycle', 'Status', 'RenewalDate', 'EmployeesUsed', 'EmployeesMax', 'AdminsUsed', 'AdminsMax'], DB.companies.map(c => { const p = getPlan(c.subscription?.planId); return [c.name, p?.name || '', p?.priceMonthly || 0, c.subscription?.billingCycle, c.subscription?.status, c.subscription?.renewalDate, c.emps.length, c.subscription?.maxEmployees, c.users.length, c.subscription?.maxAdmins]; }))],
    ['Global User Directory CSV', 'Every admin account and employee across all client organizations', exportGlobalUsersCsv],
    ['Statutory Compliance Gap Check', 'Flag organizations missing GSTIN, PAN, TAN, PF/ESIC codes, or logo PNG', () => csvDownload(`arctic-compliance-gaps-${todayLocal()}.csv`, ['Org', 'MissingFields'], DB.companies.map(c => { const m = []; if (!c.gstin) m.push('GSTIN'); if (!c.pan) m.push('PAN'); if (!c.tan) m.push('TAN'); if (!c.pfCode) m.push('PFCode'); if (!c.esicCode) m.push('ESICCode'); if (!c.logo) m.push('LogoPNG'); return [c.name, m.join('; ') || 'Complete']; }))],
    ['Global Audit Log CSV', 'Complete cross-company platform audit trail', () => csvDownload(`arctic-platform-audit-${todayLocal()}.csv`, ['Time', 'Actor', 'Role', 'Action', 'Detail'], DB.platform.audit.map(a => [a.t, a.by, a.role, a.action, a.detail]))]
  ];
  window._saRepFns = reps.map(r => r[2]);
  return `<div class="top"><div><h2>Platform Reports &amp; Exports</h2><div class="sub">Executive cross-tenant analytics, billing reports, and statutory compliance checks</div></div></div>
  <div class="grid-2">${reps.map((r, i) => `<div class="card row sp"><div><b>${esc(r[0])}</b><div class="mu sm-t mt8">${esc(r[1])}</div></div><button class="b sa sm" onclick="window._saRepFns[${i}]()">${ic('dl')} CSV</button></div>`).join('')}</div>`;
}

/* === 7. SECURITY, BRANDING & PLATFORM POLICIES === */
function saSecurityV() {
  const s = DB.platform.settings;
  const defPwAdmins = DB.platform.superAdmins.filter(a => a.isDefaultCredential).length;
  return `<div class="top">
    <div><h2>Security &amp; Portal Policies</h2><div class="sub">Configure platform branding, password standards, maintenance mode, and seat enforcement</div></div>
    <button class="b sa" onclick="savePlatformSettings()">Save Policies</button>
  </div>
  <div class="grid-2">
    <div class="card">
      <div class="card-hd"><h3>Portal Branding &amp; Contact</h3></div>
      <div class="fg full">
        <label class="lb">Platform Name<input id="psg_name" value="${esc(DB.platform.name)}"></label>
        <label class="lb">Platform Tagline<input id="psg_tag" value="${esc(DB.platform.tagline)}"></label>
        <label class="lb">Support Email<input id="psg_sup" type="email" value="${esc(s.supportEmail || '')}"></label>
        <label class="lb">Login Footer Text<input id="psg_ft" value="${esc(s.footerText || '')}"></label>
      </div>
    </div>
    <div class="card">
      <div class="card-hd"><h3>Password &amp; Access Rules</h3></div>
      <div class="fg">
        <label class="lb">Default Temp Password<input id="psg_dpw" value="${esc(DB.platform.defaultPassword)}"></label>
        <label class="lb">Minimum Password Length<input id="psg_min" type="number" min="6" max="20" value="${s.minPasswordLength || 8}"></label>
        <label class="lb">Session Timeout (minutes)<input id="psg_to" type="number" min="15" value="${s.sessionTimeoutMin || 480}"></label>
      </div>
      <div style="display:grid;gap:8px;margin-top:12px">
        <label class="perm-item"><input type="checkbox" id="psg_force" ${DB.platform.forceFirstLoginPwChange ? 'checked' : ''}><span>Force password change on first login for new accounts</span></label>
        <label class="perm-item"><input type="checkbox" id="psg_seat" ${s.enforceSeatLimits ? 'checked' : ''}><span>Enforce subscription employee seat limits when adding staff</span></label>
        <label class="perm-item"><input type="checkbox" id="psg_mnt" ${s.maintenanceMode ? 'checked' : ''}><span><b>Enable Maintenance Mode banner</b> for client workspaces</span></label>
      </div>
      <label class="lb mt12">Maintenance Message<textarea id="psg_mmsg">${esc(s.maintenanceMsg || '')}</textarea></label>
      ${defPwAdmins ? `<div class="callout warn mt12">${ic('warn')}<div><b>${defPwAdmins}</b> Super Admin account(s) still use the default password. Update it under <b>Super Admins</b>.</div></div>` : ''}
    </div>
  </div>
  <div class="card mt16" style="border-color:rgba(220,38,38,.3)">
    <div class="card-hd"><h3 style="color:var(--bad)">Danger Zone</h3></div>
    <div class="row sp">
      <div class="mu sm-t">Clear all organizations, employees, attendance, leaves, and payroll records from local storage. Platform Super Admin accounts are preserved.</div>
      <button class="b bad-g sm" onclick="factoryResetPortal()">${ic('trash')} Reset All Client Data</button>
    </div>
  </div>`;
}
function savePlatformSettings() {
  const g = id => (document.getElementById(id)?.value || '').trim();
  const dpw = g('psg_dpw');
  if (dpw.length < 6) { toast('Default password must be at least 6 characters', 'err'); return; }
  DB.platform.name = g('psg_name') || 'Arctic HRMS';
  DB.platform.tagline = g('psg_tag') || 'Workforce & Payroll Platform';
  DB.platform.defaultPassword = dpw;
  DB.platform.forceFirstLoginPwChange = !!document.getElementById('psg_force')?.checked;
  Object.assign(DB.platform.settings, {
    supportEmail: g('psg_sup'),
    footerText: g('psg_ft'),
    minPasswordLength: Math.max(6, Math.min(20, Number(g('psg_min')) || 8)),
    sessionTimeoutMin: Math.max(15, Number(g('psg_to')) || 480),
    enforceSeatLimits: !!document.getElementById('psg_seat')?.checked,
    maintenanceMode: !!document.getElementById('psg_mnt')?.checked,
    maintenanceMsg: g('psg_mmsg')
  });
  addPlatformAudit('Platform Policies Updated', `Maintenance: ${DB.platform.settings.maintenanceMode ? 'ON' : 'OFF'}`);
  saveDB(); toast('Platform policies saved', 'ok'); render();
}
function factoryResetPortal() {
  confirmDlg('Reset All Client Organizations?', 'This permanently wipes all onboarded companies, employees, payroll, leaves, and attendance from browser storage. Export a JSON backup first!', () => {
    DB.companies = [];
    DB.platform.broadcasts = [];
    SESS.viewingCompanyId = null;
    saSelectedCoId = null;
    addPlatformAudit('Portal Client Data Reset', 'All client organizations cleared');
    saveDB(); toast('All client data cleared', 'ok'); go('sa_dash');
  }, 'Yes, Wipe Client Data', 'bad');
}

/* === 8. CROSS-ORG MODULE MATRIX (shown inside saModulesV) === */
function crossOrgModulesMatrixHtml() {
  if (!DB.companies.length) return '';
  return `<div class="card flush mt16">
    <div class="card-hd" style="padding:16px 18px 0">
      <div><h3>Cross-Organization Module Matrix</h3><div class="mu sm-t">Toggle modules ON/OFF live for any onboarded organization from a single screen.</div></div>
    </div>
    <div class="tw mt12"><table>
      <thead><tr><th>Organization</th>${ALL_MODULES.filter(m => m.key !== 'dash').map(m => `<th class="ctr" title="${esc(m.label)}">${esc(m.label.split(' ')[0].slice(0, 5))}</th>`).join('')}</tr></thead>
      <tbody>${DB.companies.map(c => `<tr>
        <td><b>${esc(c.name)}</b><br><span class="mu xs-t">${esc(c.prefix)}</span></td>
        ${ALL_MODULES.filter(m => m.key !== 'dash').map(m => `<td class="ctr"><input type="checkbox" ${c.modules[m.key] !== false ? 'checked' : ''} onchange="toggleMatrixMod('${c.id}','${m.key}',this.checked)" style="width:16px;height:16px;cursor:pointer;accent-color:var(--sa-accent)"></td>`).join('')}
      </tr>`).join('')}</tbody>
    </table></div>
  </div>`;
}
function toggleMatrixMod(coId, modKey, val) {
  const co = getCo(coId); if (!co) return;
  co.modules[modKey] = val;
  addPlatformAudit('Module Toggled', `${co.prefix}: ${modKey} → ${val ? 'ON' : 'OFF'}`);
  addCoAudit(co, 'Module Access Updated', `${modKey} ${val ? 'enabled' : 'disabled'} by Super Admin`);
  saveDB(); toast(`${co.prefix}: ${modKey} ${val ? 'enabled' : 'disabled'}`, 'ok');
}

/* === 9. EXTRA TABS INSIDE COMPANY DETAIL (PLAN, DESK, AUDIT) === */
function saCoPlanHtml(co) {
  const sub = co.subscription || {};
  const plans = DB.platform.plans;
  const curPlan = getPlan(sub.planId);
  const empUsed = co.emps.filter(e => e.status !== 'Exited').length;
  return `<div class="card">
    <div class="card-hd">
      <div><h3>Subscription &amp; Seat Limits — ${esc(co.name)}</h3><div class="mu sm-t">Assign a plan, adjust seat caps, track renewal date, and optionally sync plan modules.</div></div>
      <div class="row">
        <button class="b g sm" onclick="applyPlanModulesToCo('${co.id}')">Apply Plan Modules</button>
        <button class="b sa sm" onclick="saveCoPlan('${co.id}')">Save Subscription</button>
      </div>
    </div>
    <div class="grid mb16">
      <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Employees Used</span></div><div class="kval">${empUsed} / ${sub.maxEmployees || curPlan?.maxEmployees || 100}</div></div>
      <div class="kpi-tile" style="cursor:default"><div class="kh"><span class="klbl">Admin Users Used</span></div><div class="kval">${co.users.length} / ${sub.maxAdmins || curPlan?.maxAdmins || 10}</div></div>
    </div>
    <div class="fg">
      <label class="lb">Plan<select id="cp_plan">${plans.map(p => `<option value="${p.id}" ${sub.planId === p.id ? 'selected' : ''}>${esc(p.name)} (${inr(p.priceMonthly)}/mo · ${p.maxEmployees} emp)</option>`).join('')}</select></label>
      <label class="lb">Status<select id="cp_st">${['Active', 'Trial', 'Past Due', 'Expired'].map(st => `<option ${sub.status === st ? 'selected' : ''}>${st}</option>`).join('')}</select></label>
      <label class="lb">Billing Cycle<select id="cp_cy"><option ${sub.billingCycle === 'Monthly' ? 'selected' : ''}>Monthly</option><option ${sub.billingCycle === 'Annual' ? 'selected' : ''}>Annual</option></select></label>
      <label class="lb">Renewal Date<input id="cp_rn" type="date" value="${esc(sub.renewalDate || '')}"></label>
      <label class="lb">Max Employees Override<input id="cp_me" type="number" min="1" value="${sub.maxEmployees || curPlan?.maxEmployees || 100}"></label>
      <label class="lb">Max Admins Override<input id="cp_ma" type="number" min="1" value="${sub.maxAdmins || curPlan?.maxAdmins || 10}"></label>
      <label class="lb span2">Billing / Account Notes<textarea id="cp_nt">${esc(sub.notes || '')}</textarea></label>
    </div>
  </div>`;
}
function saveCoPlan(coId) {
  const co = getCo(coId); if (!co) return;
  const g = id => (document.getElementById(id)?.value || '').trim();
  const planId = g('cp_plan');
  co.subscription = {
    planId, status: g('cp_st'), billingCycle: g('cp_cy'), renewalDate: g('cp_rn'),
    maxEmployees: Math.max(1, Number(g('cp_me')) || 100), maxAdmins: Math.max(1, Number(g('cp_ma')) || 10),
    notes: g('cp_nt')
  };
  addPlatformAudit('Subscription Updated', `${co.name} → ${getPlan(planId)?.name} (${co.subscription.status})`);
  saveDB(); toast('Subscription saved', 'ok'); render();
}
function applyPlanModulesToCo(coId) {
  const co = getCo(coId); if (!co) return;
  const plan = getPlan(document.getElementById('cp_plan')?.value || co.subscription?.planId);
  if (!plan) return;
  co.modules = { ...plan.modules, dash: true };
  addPlatformAudit('Plan Modules Applied', `${co.name} ← ${plan.name}`);
  addCoAudit(co, 'Modules Updated from Plan', plan.name);
  saveDB(); toast(`Applied ${plan.name} modules to ${co.name}`, 'ok'); render();
}

function saCoDeskHtml(co) {
  return `<div class="grid-2">
    <div class="card">
      <div class="card-hd"><h3>Announcements (${co.announcements.length})</h3></div>
      ${co.announcements.length ? `<div class="timeline">${co.announcements.map(a => `<div class="tl-item"><span class="tl-dot"></span><div><b>${esc(a.title)}</b><div class="mu sm-t">${esc(a.body)}</div><div class="mu xs-t">${esc(a.date)} · ${esc(a.by)}</div></div></div>`).join('')}</div>` : '<div class="mu sm-t">No announcements posted.</div>'}
    </div>
    <div class="card flush">
      <div class="card-hd" style="padding:14px 16px 0"><h3>Support Tickets (${co.tickets.length})</h3></div>
      <div class="tw mt8"><table class="compact">
        <thead><tr><th>Subject</th><th>Priority</th><th>Status</th></tr></thead>
        <tbody>${co.tickets.map(t => `<tr><td class="wrap"><b>${esc(t.subject)}</b><br><span class="mu xs-t">${esc(t.category)}</span></td><td>${esc(t.priority)}</td><td><span class="pill ${t.status.replace(/\s/g, '')}">${esc(t.status)}</span></td></tr>`).join('') || '<tr><td colspan="3" class="mu">No tickets.</td></tr>'}</tbody>
      </table></div>
    </div>
  </div>`;
}

function saCoAuditHtml(co) {
  return `<div class="card flush">
    <div class="card-hd" style="padding:14px 16px 0">
      <h3>Audit Log — ${esc(co.name)} (${co.audit.length})</h3>
      <button class="b g sm" onclick="csvDownload('${co.prefix}-audit.csv',['Time','Actor','Role','Action','Detail'],getCo('${co.id}').audit.map(a=>[a.t,a.by,a.role,a.action,a.detail]))">${ic('dl')} CSV</button>
    </div>
    <div class="tw mt8"><table>
      <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Detail</th></tr></thead>
      <tbody>${co.audit.slice(0, 100).map(a => `<tr><td class="xs-t">${esc(a.t)}</td><td>${esc(a.by)}</td><td><span class="tag">${esc(a.role)}</span></td><td><b>${esc(a.action)}</b></td><td class="wrap">${esc(a.detail)}</td></tr>`).join('') || '<tr><td colspan="5" class="mu">No events yet.</td></tr>'}</tbody>
    </table></div>
  </div>`;
}

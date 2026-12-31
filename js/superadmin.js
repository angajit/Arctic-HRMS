/* ===== Arctic HRMS — Isolated Super Admin Platform Console ===== */
'use strict';

let saCoSearch = '', saCoStatus = 'All';
let saSelectedCoId = null, saCoSubTab = 'overview';

function openSACompanyDetail(coId, subTab = 'overview') {
  saSelectedCoId = coId;
  saCoSubTab = subTab;
  tab = 'sa_co_detail';
  closeAll();
  render();
}

function exitCompanyWorkspace() {
  if (!isSA()) return;
  SESS.viewingCompanyId = null;
  tab = saSelectedCoId ? 'sa_co_detail' : 'sa_cos';
  saveDB();
  closeAll();
  render();
}

function openSAMatrixDetailModal(key) {
  const cos = DB.companies || [];
  let title = 'Platform Details', subtitle = '', rows = [], footerBtns = '';
  if (key === 'active_cos' || key === 'suspended_cos') {
    const isSusp = key === 'suspended_cos';
    const list = cos.filter(c => isSusp ? c.status !== 'Active' : c.status === 'Active');
    title = isSusp ? 'Suspended Organizations' : 'Active Organizations';
    subtitle = `${list.length} organization(s)`;
    rows = list.map(c => `<div class="mx-row">
      <button type="button" class="mx-row-main" onclick="closeM();openSACompanyDetail('${c.id}')">
        <span class="code-tag">${esc(c.prefix)}</span>
        <span class="mx-row-txt"><b>${esc(c.name)}</b><br><span class="mu xs-t">${c.users.length} admin(s) · ${c.emps.filter(e => e.status !== 'Exited').length} active staff</span></span>
      </button>
      <div class="mx-row-r"><span class="pill ${c.status === 'Active' ? 'ok' : 'bad'}">${esc(c.status)}</span></div>
    </div>`);
    footerBtns = `<button type="button" class="b pri" onclick="closeM();saCoStatus='${isSusp ? 'Suspended' : 'Active'}';go('sa_cos')">Open Organizations</button>`;
  } else if (key === 'admins') {
    const list = [];
    cos.forEach(c => (c.users || []).forEach(u => list.push({ co: c, u })));
    title = 'Company Admins';
    subtitle = `${list.length} client admin login(s) across ${cos.length} org(s)`;
    rows = list.map(({ co, u }) => `<div class="mx-row">
      <button type="button" class="mx-row-main" onclick="closeM();openSACompanyDetail('${co.id}','admins')">
        <span class="av sm">${esc(initials(u.name))}</span>
        <span class="mx-row-txt"><b>${esc(u.name)}</b> <span class="code-tag">${esc(u.username || u.loginId || 'ADMIN')}</span><br><span class="mu xs-t">${esc(co.name)} · ${esc(u.role)}</span></span>
      </button>
      <div class="mx-row-r"><span class="pill ${u.banned ? 'bad' : 'ok'}">${u.banned ? 'Suspended' : 'Active'}</span></div>
    </div>`);
    footerBtns = `<button type="button" class="b pri" onclick="closeM();go('sa_users')">Manage Company Admins</button>`;
  } else if (key === 'super_admins') {
    const list = DB.platform.superAdmins || [];
    title = 'Platform Super Admins';
    subtitle = `${list.length} platform-level account(s)`;
    rows = list.map(a => `<div class="mx-row">
      <button type="button" class="mx-row-main" onclick="closeM();go('sa_admins')">
        <span class="av sm">${esc(initials(a.name))}</span>
        <span class="mx-row-txt"><b>${esc(a.name)}</b> <span class="code-tag">${esc(a.loginId || a.id)}</span><br><span class="mu xs-t">${esc(a.email || '')}</span></span>
      </button>
      <div class="mx-row-r"><span class="pill ok">Super Admin</span></div>
    </div>`);
    footerBtns = `<button type="button" class="b pri" onclick="closeM();go('sa_admins')">Manage Super Admins</button>`;
  } else if (key === 'total_staff' || key === 'active_staff') {
    const activeOnly = key === 'active_staff';
    const tot = cos.reduce((s, c) => s + (activeOnly ? c.emps.filter(e => e.status !== 'Exited').length : c.emps.length), 0);
    title = activeOnly ? 'Active Staff Across Orgs' : 'Total Staff Across Orgs';
    subtitle = `${tot} employee record(s) across ${cos.length} organization(s)`;
    rows = cos.map(c => {
      const a = c.emps.filter(e => e.status !== 'Exited').length;
      const t = c.emps.length;
      return `<div class="mx-row">
        <button type="button" class="mx-row-main" onclick="closeM();openSACompanyDetail('${c.id}')">
          <span class="code-tag">${esc(c.prefix)}</span>
          <span class="mx-row-txt"><b>${esc(c.name)}</b><br><span class="mu xs-t">${a} active · ${t - a} exited/inactive</span></span>
        </button>
        <div class="mx-row-r"><span class="pill navy">${activeOnly ? a : t} staff</span></div>
      </div>`;
    });
    footerBtns = `<button type="button" class="b pri" onclick="closeM();go('sa_reports')">Open Platform Reports</button>`;
  }

  modal(`<div class="mhd"><div><h3>${title}</h3><div class="mu sm-t">${subtitle}</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    ${rows.length ? `<div class="mx-list">${rows.join('')}</div>` : '<div class="empty" style="padding:24px 12px"><b>No records found</b></div>'}
    <div class="mft"><button type="button" class="b g" onclick="closeM()">Close</button>${footerBtns}</div>`, 'lg');
}

function saDashV() {
  const cos = DB.companies;
  const activeCos = cos.filter(c => c.status === 'Active').length;
  const totEmps = cos.reduce((s, c) => s + c.emps.length, 0);
  const activeEmps = cos.reduce((s, c) => s + c.emps.filter(e => e.status !== 'Exited').length, 0);
  const cloud = DB.platform.cloudConfig;
  const me = curSA();

  const totAdmins = cos.reduce((s, c) => s + c.users.length, 0);
  const suspendedCos = cos.length - activeCos;
  const saModGrid = `<div class="card sec">
    <div class="card-hd"><h3>Platform Console Modules</h3><span class="xs-t mu">${SA_NAV.length} controls</span></div>
    <div class="mod-launch-grid">${SA_NAV.map(m => `<button type="button" class="mod-ltile sa" onclick="go('${m.key}')"><span class="mod-lic">${ic(m.icon, 'i lg')}</span><span class="mod-llbl">${esc(m.label)}</span></button>`).join('')}</div>
  </div>`;
  const saMatrix = `<div class="ent-matrix sec">
    <button type="button" class="ent-mcell" onclick="openSAMatrixDetailModal('active_cos')"><span>Active Organizations</span><span class="ent-mright"><b class="ent-mbadge ok">${activeCos}</b><span class="ent-mchev" aria-hidden="true">&rsaquo;</span></span></button>
    <button type="button" class="ent-mcell" onclick="openSAMatrixDetailModal('suspended_cos')"><span>Suspended Orgs</span><span class="ent-mright"><b class="ent-mbadge ${suspendedCos > 0 ? 'bad' : 'navy'}">${suspendedCos}</b><span class="ent-mchev" aria-hidden="true">&rsaquo;</span></span></button>
    <button type="button" class="ent-mcell" onclick="openSAMatrixDetailModal('admins')"><span>Company Admins</span><span class="ent-mright"><b class="ent-mbadge ok">${totAdmins}</b><span class="ent-mchev" aria-hidden="true">&rsaquo;</span></span></button>
    <button type="button" class="ent-mcell" onclick="openSAMatrixDetailModal('super_admins')"><span>Super Admins</span><span class="ent-mright"><b class="ent-mbadge navy">${DB.platform.superAdmins.length}</b><span class="ent-mchev" aria-hidden="true">&rsaquo;</span></span></button>
    <button type="button" class="ent-mcell" onclick="openSAMatrixDetailModal('total_staff')"><span>Total Staff Across Orgs</span><span class="ent-mright"><b class="ent-mbadge navy">${totEmps}</b><span class="ent-mchev" aria-hidden="true">&rsaquo;</span></span></button>
    <button type="button" class="ent-mcell" onclick="openSAMatrixDetailModal('active_staff')"><span>Active Staff</span><span class="ent-mright"><b class="ent-mbadge ok">${activeEmps}</b><span class="ent-mchev" aria-hidden="true">&rsaquo;</span></span></button>
  </div>`;

  return `
  <div class="top">
    <div>
      <h2>Platform Overview</h2>
      <div class="sub">Super Admin console for onboarding organizations, assigning modules, and creating Company Admin logins.</div>
    </div>
    <div class="row top-actions">
      <button class="b sa" onclick="openOnboardWizard()">${ic('plus')} Onboard Organization</button>
    </div>
  </div>
  ${me?.isDefaultCredential ? `<div class="callout warn mb16">${ic('warn')}<div><b>Security Notice:</b> Your account is using the initial default password. Update it under your profile menu &rarr; <b>Change Password</b> before going live.</div></div>` : ''}
  ${saMatrix}
  <div class="grid">
    <button class="kpi-tile" onclick="go('sa_cos')"><div class="kh"><span class="klbl">Organizations</span><span class="kic sa">${ic('co')}</span></div><div class="kval">${cos.length}</div><div class="ksub">${activeCos} active &middot; ${suspendedCos} suspended</div></button>
    <button class="kpi-tile" onclick="go('sa_users')"><div class="kh"><span class="klbl">Company Admins</span><span class="kic">${ic('emp')}</span></div><div class="kval">${totAdmins}</div><div class="ksub">Client admin accounts created</div></button>
    <button class="kpi-tile" onclick="go('sa_admins')"><div class="kh"><span class="klbl">Super Admins</span><span class="kic ok">${ic('shield')}</span></div><div class="kval">${DB.platform.superAdmins.length}</div><div class="ksub">Platform-level accounts</div></button>
    <button class="kpi-tile" onclick="go('sa_cloud')"><div class="kh"><span class="klbl">Data Storage</span><span class="kic ${cloud.provider !== 'none' ? 'ok' : 'warn'}">${ic('cloud')}</span></div><div class="kval" style="font-size:18px">${cloud.provider === 'none' ? 'Local' : cloud.provider.toUpperCase()}</div><div class="ksub">${cloud.lastSync ? 'Synced ' + cloud.lastSync : 'Configure database sync'}</div></button>
  </div>
  ${saModGrid}

  <div class="card sec">
    <div class="card-hd">
      <h3>Onboarded Organizations</h3>
      <button class="b g sm" onclick="go('sa_cos')">View Directory &rarr;</button>
    </div>
    ${cos.length ? `<div class="tw"><table>
      <thead><tr><th>Organization</th><th>ID Format</th><th>Company Admins</th><th>Modules</th><th>Status</th><th></th></tr></thead>
      <tbody>${cos.map(c => {
        const modOn = ALL_MODULES.filter(m => c.modules[m.key] !== false).length;
        return `<tr>
          <td><span class="nm">${c.logo ? `<img src="${c.logo}" style="width:34px;height:26px;object-fit:contain;border-radius:6px;border:1px solid var(--bd);background:#fff;padding:1px">` : av(c.name, '#4338CA')}<span><b>${esc(c.name)}</b><br><span class="mu xs-t">${esc(c.city || '—')}${c.state ? ', ' + esc(c.state) : ''}</span></span></span></td>
          <td><span class="code-tag">${esc(c.prefix)}</span><br><span class="mu xs-t">${esc(c.settings.idPattern)}</span></td>
          <td><b>${c.users.length}</b> <span class="mu xs-t">admin${c.users.length === 1 ? '' : 's'}</span></td>
          <td>${modOn}/${ALL_MODULES.length}</td>
          <td><span class="pill ${c.status}">${c.status}</span></td>
          <td class="n">
            <button class="b sa sm" onclick="openSACompanyDetail('${c.id}','overview')">Manage</button>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>` : `<div class="empty"><b>No organizations onboarded yet</b><p>Use <b>Onboard Organization</b> to register a client company and create its Company Admin login. Each company's admin manages its own employees, departments, attendance, leaves, and payroll.</p><div class="row" style="justify-content:center;margin-top:12px"><button class="b sa" onclick="openOnboardWizard()">${ic('plus')} Onboard First Organization</button></div></div>`}
  </div>

  <div class="grid-2">
    <div class="card">
      <div class="card-hd"><h3>Onboarding Credentials</h3><button class="b g sm" onclick="editPlatformDefaults()">Edit</button></div>
      <div class="fg">
        <div class="lb">Default Temporary Password<div style="margin-top:3px"><span class="code-tag">${esc(DB.platform.defaultPassword)}</span></div></div>
        <div class="lb">First-Login Password Reset<div style="margin-top:3px"><span class="pill ${DB.platform.forceFirstLoginPwChange ? 'ok' : 'warn'}">${DB.platform.forceFirstLoginPwChange ? 'Required' : 'Optional'}</span></div></div>
      </div>
      <div class="mu sm-t mt12">Each onboarded organization receives its own Company Admin login to set up employees, shifts, policies, and payroll independently.</div>
    </div>
    <div class="card">
      <div class="card-hd"><h3>Recent Platform Activity</h3><button class="b g sm" onclick="go('sa_audit')">Audit Log &rarr;</button></div>
      <div class="timeline">${DB.platform.audit.slice(0, 5).map(a => `<div class="tl-item"><span class="tl-dot"></span><div><b>${esc(a.action)}</b> &mdash; ${esc(a.detail)}<div class="mu xs-t">${esc(a.t)} &middot; ${esc(a.by)}</div></div></div>`).join('') || '<div class="mu sm-t">No activity recorded yet.</div>'}</div>
    </div>
  </div>`;
}

function editPlatformDefaults() {
  const m = modal(`<div class="mhd"><h3>Platform Default Policies</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg full">
      <label class="lb">Default Temporary Password for New Companies / Users (min ${minPwLen()} chars)<input id="pd_pw" value="${esc(DB.platform.defaultPassword)}"></label>
      <label class="perm-item"><input type="checkbox" id="pd_force" ${DB.platform.forceFirstLoginPwChange ? 'checked' : ''}><span>Force password change on first login by default</span></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b sa" id="pd_ok">Save Defaults</button></div>`);
  m.querySelector('#pd_ok').onclick = () => {
    const pw = m.querySelector('#pd_pw').value.trim();
    const minL = minPwLen();
    if (pw.length < minL) { toast(`Default password must be at least ${minL} characters`, 'err'); return; }
    DB.platform.defaultPassword = pw;
    DB.platform.forceFirstLoginPwChange = !!m.querySelector('#pd_force').checked;
    addPlatformAudit('Platform Defaults Updated', `Default temp password policy updated`);
    saveDB(); m.remove(); toast('Defaults updated', 'ok'); render();
  };
}

function saCompaniesV() {
  const list = DB.companies.filter(c => {
    const q = saCoSearch.toLowerCase();
    const okQ = !q || (c.name + c.legal + c.prefix + c.city + c.domain).toLowerCase().includes(q);
    const okS = saCoStatus === 'All' || c.status === saCoStatus;
    return okQ && okS;
  });
  return `
  <div class="top">
    <div><h2>Organizations</h2><div class="sub">Onboard client organizations, assign module access, manage plans &amp; Company Admin logins</div></div>
    <div class="row">
      <button class="b sa" onclick="openOnboardWizard()">${ic('plus')} Onboard Organization</button>
    </div>
  </div>
  <div class="row mb16">
    <input id="sa_co_q_inp" style="min-width:240px" placeholder="Search company, prefix, city..." value="${esc(saCoSearch)}" oninput="saCoSearch=this.value;renderKeepFocus('sa_co_q_inp')">
    <select onchange="saCoStatus=this.value;render()"><option ${saCoStatus === 'All' ? 'selected' : ''}>All</option><option ${saCoStatus === 'Active' ? 'selected' : ''}>Active</option><option ${saCoStatus === 'Suspended' ? 'selected' : ''}>Suspended</option></select>
  </div>
  <div class="card flush">
    ${list.length ? `<div class="tw"><table>
      <thead><tr><th>Company &amp; Legal Entity</th><th>ID Prefix</th><th>Email Domain</th><th>Company Admins</th><th>Modules</th><th>Status</th><th></th></tr></thead>
      <tbody>${list.map(c => {
        const modOn = ALL_MODULES.filter(m => c.modules[m.key] !== false).length;
        return `<tr>
          <td><span class="nm">${c.logo ? `<img src="${c.logo}" style="width:32px;height:32px;object-fit:contain;border-radius:7px;border:1px solid var(--bd);background:#fff">` : av(c.name, '#4338CA')}<span><b>${esc(c.name)}</b><br><span class="mu xs-t">${esc(c.legal)}</span></span></span></td>
          <td><span class="code-tag">${esc(c.prefix)}</span></td>
          <td class="mono">${esc(c.domain)}</td>
          <td>${c.users.length}</td>
          <td>${modOn}/${ALL_MODULES.length}</td>
          <td><span class="pill ${c.status}">${c.status}</span></td>
          <td class="n">
            <button class="b sa sm" onclick="openSACompanyDetail('${c.id}','overview')">Manage</button>
            <button class="b bad-g sm" title="Delete Organization" aria-label="Delete ${esc(c.name)}" onclick="deleteCompanyPrompt('${c.id}')">${ic('trash', 'i sm')}</button>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>` : `<div class="empty"><b>No organizations match</b><p>Click "Onboard Organization" to register a client organization and create its Company Admin account.</p></div>`}
  </div>`;
}

/* 3-Step Company Onboarding Wizard */
let wizData = null;
function openOnboardWizard() {
  wizData = {
    step: 1,
    name: '', legal: '', industry: 'IT / Software', prefix: '', domain: '',
    email: '', phone: '', mobile: '', addr: '', city: '', state: '', pin: '', country: 'India',
    gstin: '', cin: '', pan: '', tan: '', pfCode: '', esicCode: '', logo: '',
    defaultPw: DB.platform.defaultPassword || DEFAULT_TEMP_PW,
    forcePwChange: DB.platform.forceFirstLoginPwChange,
    idPattern: '{PREFIX}{SEQ}',
    modules: { ...DB.platform.defaultModules },
    adminName: '', adminUsername: '', adminEmail: '',
    initDepts: 'Operations, Human Resources, Finance & Accounts'
  };
  renderOnboardWizard();
}

function uploadWizLogo(inp) {
  const f = inp.files?.[0]; if (!f || !wizData) return;
  resizeImageToFixedPng(f, LOGO_FIXED_W, LOGO_FIXED_H, dataUrl => {
    wizData.logo = dataUrl;
    toast(`Logo standardized to ${LOGO_FIXED_W}×${LOGO_FIXED_H} PNG`, 'ok');
    const prev = document.getElementById('wz_logo_prev');
    if (prev) prev.innerHTML = `<img src="${dataUrl}" alt="Logo preview">`;
  });
}

function renderOnboardWizard() {
  closeAll();
  const w = wizData;
  const stepper = `<div class="stepper">
    <span class="step ${w.step === 1 ? 'cur' : 'done'}">1. Company & Statutory</span><span class="step-arr">&rarr;</span>
    <span class="step ${w.step === 2 ? 'cur' : w.step > 2 ? 'done' : ''}">2. Modules, IDs & Depts</span><span class="step-arr">&rarr;</span>
    <span class="step ${w.step === 3 ? 'cur' : ''}">3. Admin & Review Submit</span>
  </div>`;
  let body = '';
  if (w.step === 1) {
    body = `<div class="fg">
      <label class="lb">Company Name *<input id="wz_name" value="${esc(w.name)}" placeholder="e.g. Horizon Logistics"></label>
      <label class="lb">Legal Entity Name *<input id="wz_legal" value="${esc(w.legal)}" placeholder="e.g. Horizon Logistics Pvt Ltd"></label>
      <label class="lb">Industry<input id="wz_ind" value="${esc(w.industry)}"></label>
      <label class="lb">Short ID Prefix *<input id="wz_pref" value="${esc(w.prefix)}" placeholder="e.g. HL (gives HL1, HL2)" maxlength="6" style="text-transform:uppercase"></label>
      <label class="lb">Company Email Domain<input id="wz_dom" value="${esc(w.domain)}" placeholder="e.g. horizon.in"></label>
      <label class="lb">Company Email<input id="wz_em" type="email" value="${esc(w.email)}" placeholder="hr@horizon.in"></label>
      <label class="lb">Phone / Landline<input id="wz_ph" value="${esc(w.phone)}"></label>
      <label class="lb">Mobile<input id="wz_mb" value="${esc(w.mobile)}"></label>
      <label class="lb span2">Registered Address<input id="wz_ad" value="${esc(w.addr)}"></label>
      <label class="lb">City *<input id="wz_ci" value="${esc(w.city)}"></label>
      <label class="lb">State *<input id="wz_st" value="${esc(w.state)}"></label>
      <label class="lb">PIN Code<input id="wz_pin" value="${esc(w.pin)}"></label>
      <label class="lb">GSTIN<input id="wz_gst" value="${esc(w.gstin)}" style="text-transform:uppercase"></label>
      <label class="lb">CIN<input id="wz_cin" value="${esc(w.cin)}" style="text-transform:uppercase"></label>
      <label class="lb">PAN<input id="wz_pan" value="${esc(w.pan)}" style="text-transform:uppercase"></label>
      <label class="lb">TAN<input id="wz_tan" value="${esc(w.tan)}" style="text-transform:uppercase"></label>
      <label class="lb">PF Establishment Code<input id="wz_pf" value="${esc(w.pfCode)}"></label>
      <label class="lb">ESIC Code<input id="wz_esic" value="${esc(w.esicCode)}"></label>
    </div>
    <div class="brand-upload-box mt12">
      <div class="row sp">
        <div><b class="sm-t">Company Logo PNG (Optional · Fixed 320 &times; 120 px)</b><div class="mu xs-t">Automatically fitted into a fixed transparent PNG for official payslips.</div></div>
        <div class="row">
          <label class="b pri sm">${ic('up')} Upload PNG<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" style="display:none" onchange="uploadWizLogo(this)"></label>
          ${w.logo ? `<button type="button" class="b bad-g sm" onclick="wizData.logo='';document.getElementById('wz_logo_prev').textContent='320 × 120 PNG'">Clear</button>` : ''}
        </div>
      </div>
      <div class="brand-preview-frame logo-box" id="wz_logo_prev">${w.logo ? `<img src="${w.logo}" alt="Logo preview">` : '320 × 120 PNG'}</div>
    </div>`;
  } else if (w.step === 2) {
    const sampleP = w.prefix || 'E';
    body = `<div class="fg mb16">
      <label class="lb">Easy ID Format Preset
        <select onchange="document.getElementById('wz_pat').value=this.value;document.getElementById('wz_id_prev').textContent=formatEmpId(this.value,'${esc(sampleP)}',1)+', '+formatEmpId(this.value,'${esc(sampleP)}',2)">
          ${EMP_ID_PRESETS.map(([pat, lbl]) => `<option value="${esc(pat)}" ${w.idPattern === pat ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
        </select>
      </label>
      <label class="lb">ID Pattern (Preview: <b id="wz_id_prev" class="mono">${esc(formatEmpId(w.idPattern, sampleP, 1))}, ${esc(formatEmpId(w.idPattern, sampleP, 2))}</b>)
        <input id="wz_pat" value="${esc(w.idPattern)}" oninput="document.getElementById('wz_id_prev').textContent=formatEmpId(this.value,'${esc(sampleP)}',1)+', '+formatEmpId(this.value,'${esc(sampleP)}',2)">
        <span class="hint">Tokens: {PREFIX}, {SEQ}, {SEQ2}, {SEQ3}, {YY}</span>
      </label>
      <label class="lb">Default Temp Password (min ${minPwLen()} chars)<input id="wz_dpw" value="${esc(w.defaultPw)}"></label>
      <label class="lb">Initial Departments (comma-separated)<input id="wz_depts" value="${esc(w.initDepts)}" placeholder="Operations, HR, Finance"></label>
    </div>
    <label class="perm-item mb16"><input type="checkbox" id="wz_force" ${w.forcePwChange ? 'checked' : ''}><span>Force password change on first login for new users/employees</span></label>
    <div class="mb12"><b>Enabled Modules for This Company</b><div class="mu sm-t">Super Admin can modify these anytime inside Organization Detail.</div></div>
    <div class="perm-grid">${ALL_MODULES.map(m => `<label class="perm-item"><input type="checkbox" class="wz_mod" value="${m.key}" ${w.modules[m.key] !== false ? 'checked' : ''}><span>${esc(m.label)} <span class="mu xs-t">(${m.grp})</span></span></label>`).join('')}</div>`;
  } else {
    const autoUser = w.adminUsername || (w.prefix.toLowerCase() + '.admin');
    const autoMail = w.adminEmail || ('admin@' + (w.domain || slugify(w.name) + '.com'));
    const modCount = ALL_MODULES.filter(m => w.modules[m.key] !== false).length;
    body = `<div class="fg mb16">
      <label class="lb">Company Admin Full Name *<input id="wz_an" value="${esc(w.adminName)}" placeholder="e.g. Rajesh Kumar"></label>
      <label class="lb">Company Admin Login ID *<input id="wz_au" value="${esc(autoUser)}"></label>
      <label class="lb span2">Company Admin Email<input id="wz_ae" value="${esc(autoMail)}"></label>
    </div>
    <div class="callout info mb12">${ic('key')}<div>Company Admin temporary password will be: <span class="code-tag">${esc(w.defaultPw)}</span>${w.forcePwChange ? ' (forced change on first login)' : ''}.</div></div>
    <div class="card flush"><div class="tw"><table class="compact">
      <tr><td class="mu" style="width:36%">Company</td><td><b>${esc(w.name)}</b> (${esc(w.legal)})</td></tr>
      <tr><td class="mu">Location</td><td>${esc(w.city)}, ${esc(w.state)} ${esc(w.pin)}</td></tr>
      <tr><td class="mu">Employee ID Format</td><td><span class="code-tag">${esc(formatEmpId(w.idPattern, w.prefix || 'E', 1))}</span>, <span class="code-tag">${esc(formatEmpId(w.idPattern, w.prefix || 'E', 2))}</span></td></tr>
      <tr><td class="mu">Enabled Modules</td><td><b>${modCount} / ${ALL_MODULES.length}</b> modules enabled</td></tr>
      <tr><td class="mu">Initial Departments</td><td>${esc(w.initDepts || 'None (can add later)')}</td></tr>
    </table></div></div>`;
  }

  modal(`<div class="mhd"><div><h3>Onboard New Organization</h3><div class="mu sm-t">Step ${w.step} of 3</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    ${stepper}
    ${body}
    <div class="mft">
      ${w.step > 1 ? `<button class="b g" onclick="saveWizStep(${w.step - 1})">&larr; Back</button>` : `<button class="b g" onclick="closeM()">Cancel</button>`}
      ${w.step < 3 ? `<button class="b sa" onclick="saveWizStep(${w.step + 1})">Next Step &rarr;</button>` : `<button class="b ok" onclick="finalizeOnboardCompany()">${ic('check')} Confirm & Onboard Organization</button>`}
    </div>`, 'lg');
}

function saveWizStep(nextStep) {
  const g = id => (document.getElementById(id)?.value || '').trim();
  const w = wizData;
  if (w.step === 1) {
    w.name = g('wz_name'); w.legal = g('wz_legal') || w.name; w.industry = g('wz_ind');
    w.prefix = g('wz_pref').toUpperCase().replace(/[^A-Z0-9]/g, '') || w.name.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'E';
    w.domain = g('wz_dom').toLowerCase() || ((slugify(w.name).slice(0, 18) || 'company') + '.com');
    w.email = g('wz_em'); w.phone = g('wz_ph'); w.mobile = g('wz_mb');
    w.addr = g('wz_ad'); w.city = g('wz_ci'); w.state = g('wz_st'); w.pin = g('wz_pin');
    w.gstin = g('wz_gst').toUpperCase(); w.cin = g('wz_cin').toUpperCase(); w.pan = g('wz_pan').toUpperCase();
    w.tan = g('wz_tan').toUpperCase(); w.pfCode = g('wz_pf'); w.esicCode = g('wz_esic');
    if (nextStep > 1 && (!w.name || !w.city || !w.state || !w.prefix)) {
      toast('Company name, prefix, city, and state are required', 'err');
      return;
    }
  } else if (w.step === 2) {
    w.idPattern = g('wz_pat') || '{PREFIX}{SEQ}';
    w.defaultPw = g('wz_dpw') || DEFAULT_TEMP_PW;
    w.forcePwChange = !!document.getElementById('wz_force')?.checked;
    w.initDepts = g('wz_depts');
    document.querySelectorAll('.wz_mod').forEach(cb => { w.modules[cb.value] = cb.checked; });
    w.modules.dash = true;
    const minL = minPwLen();
    if (nextStep > 2 && w.defaultPw.length < minL) {
      toast(`Default password must be at least ${minL} characters`, 'err');
      return;
    }
  }
  w.step = nextStep;
  renderOnboardWizard();
}

function finalizeOnboardCompany() {
  const g = id => (document.getElementById(id)?.value || '').trim();
  const w = wizData;
  w.adminName = g('wz_an');
  w.adminUsername = g('wz_au');
  w.adminEmail = g('wz_ae');
  if (!w.adminName || !w.adminUsername) { toast('Company Admin name and login ID are required', 'err'); return; }
  if (isGlobalIdTaken(w.adminUsername)) { toast('That Admin Login ID is already in use', 'err'); return; }

  const co = createEmptyCompany({
    name: w.name, legal: w.legal, industry: w.industry, prefix: w.prefix, domain: w.domain,
    email: w.email, phone: w.phone, mobile: w.mobile, addr: w.addr, city: w.city, state: w.state, pin: w.pin,
    gstin: w.gstin, cin: w.cin, pan: w.pan, tan: w.tan, pfCode: w.pfCode, esicCode: w.esicCode,
    logo: w.logo || '',
    defaultPw: w.defaultPw, forcePwChange: w.forcePwChange, modules: w.modules,
    settings: { idPattern: w.idPattern, defaultPw: w.defaultPw, forcePwChange: w.forcePwChange }
  });

  if (w.initDepts) {
    w.initDepts.split(',').map(s => s.trim()).filter(Boolean).forEach(dn => {
      co.depts.push({ id: uid('d'), code: dn.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'DEP', name: dn, gmId: null, reportsToId: null, archived: false, subs: [] });
    });
  }

  co.users.push({
    id: uid('u'), username: w.adminUsername, name: w.adminName, email: w.adminEmail || (`admin@${co.domain}`),
    pwHash: hashPw(w.defaultPw), mustChangePw: w.forcePwChange,
    type: 'coAdmin', role: 'Company Admin', deptId: '', subDeptId: '',
    scope: 'company', empIds: [], moduleAccess: {}, perms: {}, banned: false, banReason: '', createdAt: todayLocal()
  });

  DB.companies.push(co);
  addPlatformAudit('Company Onboarded', `${co.name} (${co.prefix}) — Admin: ${w.adminUsername}`);
  addCoAudit(co, 'Company Onboarded', `Created by Super Admin with admin ${w.adminUsername}`);
  saveDB();
  closeAll();
  toast(`Onboarded ${co.name}! Admin login: ${w.adminUsername} / ${w.defaultPw}`, 'ok');
  openSACompanyDetail(co.id, 'overview');
}

function isGlobalIdTaken(idStr) {
  const l = String(idStr || '').trim().toLowerCase();
  if (!l) return false;
  if (DB.platform.superAdmins.some(a => a.id.toLowerCase() === l || (a.email || '').toLowerCase() === l)) return true;
  for (const co of DB.companies) {
    if (co.users.some(u => (u.username || '').toLowerCase() === l || (u.email || '').toLowerCase() === l)) return true;
    if (co.emps.some(e => (e.code || '').toLowerCase() === l || (e.email || '').toLowerCase() === l)) return true;
  }
  return false;
}

/* Company Onboarding Detail Inside Super Admin Console */
function saCoDetailV() {
  const co = getCo(saSelectedCoId);
  if (!co) { tab = 'sa_cos'; return saCompaniesV(); }
  const tabs = [
    ['overview', 'Profile & Statutory', 'co'],
    ['plan', 'Plan & Billing', 'pay'],
    ['modules', 'Module Access', 'grid'],
    ['admins', `Company Admins (${co.users.length})`, 'usr'],
    ['audit', `Audit (${co.audit.length})`, 'log']
  ];
  if (!tabs.some(t => t[0] === saCoSubTab)) saCoSubTab = 'overview';
  let content = '';
  if (saCoSubTab === 'overview') content = companySettingsFormHtml(co, true);
  else if (saCoSubTab === 'plan') content = saCoPlanHtml(co);
  else if (saCoSubTab === 'modules') content = saCoModulesHtml(co);
  else if (saCoSubTab === 'admins') content = saCoAdminsHtml(co);
  else if (saCoSubTab === 'audit') content = saCoAuditHtml(co);

  return `
  <div class="top">
    <div>
      <button class="b g sm mb12" onclick="go('sa_cos')">&larr; All Organizations</button>
      <div class="row" style="gap:10px">
        ${co.logo ? `<img src="${co.logo}" style="width:40px;height:40px;object-fit:contain;border-radius:10px;border:1px solid var(--bd);background:#fff;padding:2px">` : av(co.name, '#4338CA')}
        <div>
          <h2 style="display:flex;align-items:center;gap:8px">${esc(co.name)} <span class="pill ${co.status}">${co.status}</span></h2>
          <div class="sub">${esc(co.legal)} · Prefix <span class="code-tag">${esc(co.prefix)}</span> · ${co.users.length} admin account(s)</div>
        </div>
      </div>
    </div>
    <div class="row">
      <button class="b g" onclick="toggleCompanyStatus('${co.id}')">${co.status === 'Active' ? 'Suspend Organization' : 'Activate Organization'}</button>
      <button class="b bad-g" onclick="deleteCompanyPrompt('${co.id}')">${ic('trash')} Delete</button>
    </div>
  </div>
  <div class="subtabs sa-tabs">${tabs.map(([k, l, icon]) => `<button class="${saCoSubTab === k ? 'on' : ''}" onclick="saCoSubTab='${k}';render()">${ic(icon)} ${l}</button>`).join('')}</div>
  ${content}`;
}

function saCoAdminsHtml(co) {
  return `<div class="card flush">
    <div class="card-hd" style="padding:16px 18px 0">
      <div><h3>Company Admin Accounts — ${esc(co.name)}</h3><div class="mu sm-t">These admin logins manage the organization's own employees, departments, attendance, leaves, and payroll.</div></div>
      <button class="b sa sm" onclick="openCoUserModal('${co.id}')">${ic('plus')} Add Company Admin</button>
    </div>
    <div class="tw mt12"><table>
      <thead><tr><th>Username</th><th>Name &amp; Email</th><th>Role</th><th>Status</th><th></th></tr></thead>
      <tbody>${co.users.map(u => `<tr>
        <td><span class="code-tag">${esc(u.username)}</span></td>
        <td><b>${esc(u.name)}</b><br><span class="mu xs-t">${esc(u.email || '—')}</span></td>
        <td><span class="tag">${esc(u.role)}</span></td>
        <td><span class="pill ${u.banned ? 'Banned' : 'Active'}">${u.banned ? 'Suspended' : 'Active'}</span></td>
        <td class="n">
          <button class="b g sm" onclick="openCoUserModal('${co.id}','${u.id}')">Edit</button>
          <button class="b g sm" onclick="resetAccountPwModal(getCo('${co.id}'),'user','${u.id}')">Reset Password</button>
          <button class="b bad-g sm" onclick="toggleBan(getCo('${co.id}'),'user','${u.id}')">${u.banned ? 'Restore' : 'Suspend'}</button>
        </td>
      </tr>`).join('') || '<tr><td colspan="5" class="mu">No Company Admin created yet. Click "Add Company Admin" to create login credentials.</td></tr>'}</tbody>
    </table></div>
  </div>`;
}

function saCoModulesHtml(co) {
  return `<div class="card">
    <div class="card-hd">
      <div><h3>Module Availability — ${esc(co.name)}</h3><div class="mu sm-t">Control which portal modules are enabled for this company. Disabled modules disappear for all users in this company.</div></div>
      <div class="row">
        <button class="b g sm" onclick="setAllCoModules('${co.id}',true)">Enable All</button>
        <button class="b sa sm" onclick="saveCoModules('${co.id}')">Save Modules</button>
      </div>
    </div>
    <div class="perm-grid">${ALL_MODULES.map(m => `<label class="perm-item"><input type="checkbox" class="saco_mod" value="${m.key}" ${co.modules[m.key] !== false ? 'checked' : ''} ${m.key === 'dash' ? 'disabled checked' : ''}><span><b>${esc(m.label)}</b><br><span class="mu xs-t">${m.grp} module</span></span></label>`).join('')}</div>
  </div>`;
}
function setAllCoModules(coId, val) {
  const co = getCo(coId); if (!co) return;
  ALL_MODULES.forEach(m => { co.modules[m.key] = m.key === 'dash' ? true : val; });
  addPlatformAudit('Company Modules Updated', `${co.name}: all set to ${val}`);
  saveDB(); toast('All modules updated', 'ok'); render();
}
function saveCoModules(coId) {
  const co = getCo(coId); if (!co) return;
  document.querySelectorAll('.saco_mod').forEach(cb => { co.modules[cb.value] = cb.checked; });
  co.modules.dash = true;
  addPlatformAudit('Company Modules Updated', `${co.name}`);
  addCoAudit(co, 'Modules Updated', 'Modified by Super Admin');
  saveDB(); toast('Module assignments saved', 'ok'); render();
}

function toggleCompanyStatus(coId) {
  const co = getCo(coId); if (!co) return;
  const next = co.status === 'Active' ? 'Suspended' : 'Active';
  confirmDlg(`${next} Company?`, `Are you sure you want to mark <b>${esc(co.name)}</b> as <b>${next}</b>? ${next === 'Suspended' ? 'Company users will not be able to log in until reactivated.' : ''}`, () => {
    co.status = next;
    addPlatformAudit(`Company ${next}`, co.name);
    addCoAudit(co, `Company ${next}`, 'Changed by Super Admin');
    saveDB(); toast(`${co.name} marked ${next}`, 'ok'); render();
  }, next, next === 'Suspended' ? 'bad' : 'ok');
}

function deleteCompanyPrompt(coId) {
  const co = getCo(coId); if (!co) return;
  confirmDlg('Delete Company Permanently?', `This will permanently delete <b>${esc(co.name)}</b> and all of its employees, attendance, leaves, and payroll records.`, () => {
    DB.companies = DB.companies.filter(c => c.id !== coId);
    if (SESS.viewingCompanyId === coId) SESS.viewingCompanyId = null;
    saSelectedCoId = null;
    addPlatformAudit('Company Deleted', `${co.name} (${co.prefix})`);
    saveDB(); tab = 'sa_cos'; toast('Company deleted', 'ok'); render();
  }, 'Delete Permanently', 'bad');
}

/* Super Admin — Platform Users */
function saAdminsV() {
  return `<div class="top">
    <div><h2>Platform Super Admins</h2><div class="sub">Super Admin accounts are completely separate from client companies</div></div>
    <button class="b sa" onclick="addSuperAdminModal()">${ic('plus')} Add Super Admin</button>
  </div>
  <div class="card flush"><div class="tw"><table>
    <thead><tr><th>User ID</th><th>Name</th><th>Email</th><th>Last Login</th><th>Status</th><th>Credential</th><th></th></tr></thead>
    <tbody>${DB.platform.superAdmins.map(a => `<tr>
      <td class="mono"><b>${esc(a.id)}</b></td>
      <td>${esc(a.name)}</td>
      <td>${esc(a.email || '—')}</td>
      <td class="xs-t">${esc(a.lastLogin || 'Never')}</td>
      <td><span class="pill ${a.banned ? 'Banned' : 'Active'}">${a.banned ? 'Disabled' : 'Active'}</span></td>
      <td>${a.isDefaultCredential ? '<span class="pill warn">Default Pw</span>' : '<span class="pill ok">Custom Pw</span>'}</td>
      <td class="n">
        <button class="b g sm" onclick="resetAccountPwModal(null,'sa','${esc(a.id)}')">Reset Pw</button>
        ${a.id !== SESS.id ? `<button class="b bad-g sm" onclick="toggleSABan('${esc(a.id)}')">${a.banned ? 'Enable' : 'Disable'}</button>` : ''}
      </td>
    </tr>`).join('')}</tbody>
  </table></div></div>`;
}
function addSuperAdminModal() {
  const minL = minPwLen();
  const m = modal(`<div class="mhd"><h3>Add Platform Super Admin</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg full">
      <label class="lb">Full Name *<input id="nsa_n"></label>
      <label class="lb">Login User ID *<input id="nsa_id"></label>
      <label class="lb">Email<input id="nsa_em" type="email"></label>
      <label class="lb">Password (min ${minL} chars) *<input id="nsa_pw" type="password"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b sa" id="nsa_ok">Create Super Admin</button></div>`);
  m.querySelector('#nsa_ok').onclick = () => {
    const n = m.querySelector('#nsa_n').value.trim(), id = m.querySelector('#nsa_id').value.trim(), em = m.querySelector('#nsa_em').value.trim(), pw = m.querySelector('#nsa_pw').value;
    if (!n || !id || pw.length < minL) { toast(`Name, ID, and ${minL}+ char password required`, 'err'); return; }
    if (isGlobalIdTaken(id)) { toast('That ID is already in use', 'err'); return; }
    DB.platform.superAdmins.push({ id, name: n, email: em, pwHash: hashPw(pw), isDefaultCredential: false, banned: false, lastLogin: '', createdAt: todayLocal() });
    addPlatformAudit('Super Admin Added', `${n} (${id})`);
    saveDB(); m.remove(); toast('Super Admin created', 'ok'); render();
  };
}
function toggleSABan(id) {
  const a = DB.platform.superAdmins.find(x => x.id === id);
  if (!a || a.id === SESS.id) return;
  a.banned = !a.banned;
  addPlatformAudit(a.banned ? 'Super Admin Disabled' : 'Super Admin Enabled', a.id);
  saveDB(); toast(a.banned ? 'Disabled' : 'Enabled', 'ok'); render();
}

/* Super Admin — Global Module Defaults & Live Cross-Org Matrix */
function saModulesV() {
  return `<div class="top">
    <div><h2>Modules &amp; Feature Matrix</h2><div class="sub">Set default modules for new organizations and toggle live module access across existing tenants</div></div>
    <button class="b sa" onclick="savePlatformDefaultModules()">Save Default Template</button>
  </div>
  <div class="card">
    <div class="card-hd"><h3>Default Template (New Organizations)</h3></div>
    <div class="perm-grid">${ALL_MODULES.map(m => `<label class="perm-item"><input type="checkbox" class="pm_def" value="${m.key}" ${DB.platform.defaultModules[m.key] !== false ? 'checked' : ''} ${m.key === 'dash' ? 'disabled checked' : ''}><span><b>${esc(m.label)}</b><br><span class="mu xs-t">${m.grp}</span></span></label>`).join('')}</div>
  </div>
  ${crossOrgModulesMatrixHtml()}`;
}
function savePlatformDefaultModules() {
  document.querySelectorAll('.pm_def').forEach(cb => { DB.platform.defaultModules[cb.value] = cb.checked; });
  DB.platform.defaultModules.dash = true;
  addPlatformAudit('Default Module Template Updated', 'Applied to future company onboarding');
  saveDB(); toast('Default template saved', 'ok'); render();
}

/* Super Admin — Cloud Database & Backup Sync */
function saCloudV() {
  const c = DB.platform.cloudConfig;
  return `<div class="top">
    <div><h2>Cloud Database & Backup Sync</h2><div class="sub">Connect Firebase Firestore, Supabase, or any custom REST endpoint — or export/import full JSON backups</div></div>
  </div>
  <div class="grid-2">
    <div class="card">
      <div class="card-hd"><h3>Cloud Database Connector</h3><span class="pill ${c.provider === 'none' ? 'warn' : 'ok'}">${c.provider === 'none' ? 'Local Only' : esc(c.provider.toUpperCase())}</span></div>
      <div class="fg full">
        <label class="lb">Database Provider
          <select id="cl_prov" onchange="DB.platform.cloudConfig.provider=this.value;render()">
            <option value="none" ${c.provider === 'none' ? 'selected' : ''}>None (Browser LocalStorage Only)</option>
            <option value="firestore" ${c.provider === 'firestore' ? 'selected' : ''}>Firebase Firestore (REST API)</option>
            <option value="supabase" ${c.provider === 'supabase' ? 'selected' : ''}>Supabase (PostgREST Table)</option>
            <option value="custom_rest" ${c.provider === 'custom_rest' ? 'selected' : ''}>Custom HTTPS REST Endpoint</option>
          </select>
        </label>
        ${c.provider === 'firestore' ? `<label class="lb">Firebase Project ID<input id="cl_proj" value="${esc(c.projectId)}" placeholder="my-arctic-hrms"></label>` : ''}
        ${c.provider === 'supabase' || c.provider === 'custom_rest' ? `<label class="lb">${c.provider === 'supabase' ? 'Supabase Project URL' : 'REST Endpoint URL'}<input id="cl_url" value="${esc(c.url)}" placeholder="https://xyz.supabase.co"></label>` : ''}
        ${c.provider !== 'none' ? `
          <label class="lb">${c.provider === 'firestore' ? 'Collection Name' : c.provider === 'supabase' ? 'Table Name (cols: id text PK, data jsonb, updated_at timestamptz)' : 'Resource / Collection'}<input id="cl_col" value="${esc(c.collection || 'arctic_hrms')}"></label>
          <label class="lb">${c.provider === 'firestore' ? 'Web API Key (optional for public rules)' : 'API Key / Bearer Token'}<input id="cl_key" type="password" value="${esc(c.apiKey || '')}"></label>
          <label class="perm-item"><input type="checkbox" id="cl_auto" ${c.autoSync ? 'checked' : ''}><span>Auto-push changes to cloud after saves</span></label>
        ` : ''}
      </div>
      <div class="row mt16">
        <button class="b sa" onclick="saveCloudConfig()">Save Config</button>
        ${c.provider !== 'none' ? `<button class="b ok" onclick="saveCloudConfig(true);cloudPush()">${ic('up')} Push to Cloud</button><button class="b g" onclick="saveCloudConfig(true);cloudPull()">${ic('dl')} Pull from Cloud</button>` : ''}
      </div>
      ${c.lastSync ? `<div class="mu sm-t mt8">Last synced: <b>${esc(c.lastSync)}</b></div>` : ''}
    </div>
    <div class="card">
      <div class="card-hd"><h3>Full Backup & Restore</h3></div>
      <p class="mu sm-t">Download a complete snapshot of all companies, employees, attendance, leaves, shifts, payroll runs, and audit logs. Passwords are stored as SHA-256 hashes.</p>
      <div class="row mt12">
        <button class="b pri" onclick="exportBackupJSON()">${ic('dl')} Export JSON Backup</button>
        <label class="b g" style="cursor:pointer">${ic('up')} Import JSON Backup<input type="file" accept=".json,application/json" style="display:none" onchange="importBackupJSON(this)"></label>
      </div>
      <hr style="border:0;border-top:1px solid var(--bd);margin:18px 0">
      <div class="callout info sm-t">${ic('shield')}<div><b>Production Security Note:</b> For public multi-user production launch, use server-side authentication and row-level security rules (e.g., Firebase Auth + Firestore Security Rules or Supabase Auth + RLS) rather than exposing writable keys in the browser.</div></div>
    </div>
  </div>`;
}
function saveCloudConfig(silent = false) {
  const c = DB.platform.cloudConfig;
  const prov = document.getElementById('cl_prov')?.value || c.provider;
  c.provider = prov;
  if (document.getElementById('cl_proj')) c.projectId = document.getElementById('cl_proj').value.trim();
  if (document.getElementById('cl_url')) c.url = document.getElementById('cl_url').value.trim();
  if (document.getElementById('cl_col')) c.collection = document.getElementById('cl_col').value.trim() || 'arctic_hrms';
  if (document.getElementById('cl_key')) c.apiKey = document.getElementById('cl_key').value.trim();
  if (document.getElementById('cl_auto')) c.autoSync = !!document.getElementById('cl_auto').checked;
  addPlatformAudit('Cloud Config Updated', `Provider: ${prov}`);
  saveDB(true);
  if (!silent) { toast('Cloud configuration saved', 'ok'); render(); }
}

/* Super Admin — Global Audit Log */
let saAuditQ = '';
function saAuditV() {
  const q = saAuditQ.toLowerCase();
  const rows = DB.platform.audit.filter(a => !q || (a.action + a.detail + a.by + a.role).toLowerCase().includes(q));
  return `<div class="top">
    <div><h2>Global Platform Audit Log</h2><div class="sub">Cross-company events, onboarding, security resets & payroll locks</div></div>
    <button class="b g" onclick="csvDownload('platform-audit-${todayLocal()}.csv',['Time','Actor','Role','Action','Detail'],DB.platform.audit.map(a=>[a.t,a.by,a.role,a.action,a.detail]))">${ic('dl')} Export CSV</button>
  </div>
  <div class="row mb12"><input id="sa_audit_q_inp" style="min-width:260px" placeholder="Search audit logs..." value="${esc(saAuditQ)}" oninput="saAuditQ=this.value;renderKeepFocus('sa_audit_q_inp')"></div>
  <div class="card flush"><div class="tw"><table>
    <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Detail</th></tr></thead>
    <tbody>${rows.map(a => `<tr><td class="xs-t">${esc(a.t)}</td><td>${esc(a.by)}</td><td><span class="tag">${esc(a.role)}</span></td><td><b>${esc(a.action)}</b></td><td class="wrap">${esc(a.detail)}</td></tr>`).join('') || '<tr><td colspan="5" class="mu">No matching events.</td></tr>'}</tbody>
  </table></div></div>`;
}

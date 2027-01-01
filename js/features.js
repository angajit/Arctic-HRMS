/* ===== Arctic HRMS — Employees, Users & Access, Expenses, Helpdesk, Reports, Settings & Audit ===== */
'use strict';

let empSearch = '', empDeptFilter = 'All', empStatusFilter = 'Active', empRoleFilter = 'All';

/* === EMPLOYEES === */
function empV() {
  const co = curCo(); if (!co) return '';
  const canEdit = canPerm('editEmp', co);
  return `<div class="top">
    <div><h2>Employee Directory</h2><div class="sub">Auto-generated Employee IDs (${esc(co.settings.idPattern)}), KYC profiles, shifts, salary &amp; access controls</div></div>
    ${canEdit ? `<div class="row"><button class="b g" onclick="openImportEmpsModal('${co.id}')">${ic('up')} Bulk Import CSV</button><button class="b pri" onclick="openEmpFormModal('${co.id}')">${ic('plus')} Add Employee</button></div>` : ''}
  </div>
  ${employeesTableHtml(co, canEdit)}`;
}

function downloadEmpCsvTemplate() {
  csvDownload('employee-import-template.csv',
    ['Name', 'Email', 'Department', 'Designation', 'Role', 'DOJ', 'Basic', 'Phone', 'EmploymentType', 'WorkLocation', 'NoticeDays', 'BankName', 'BankAccount', 'IFSC', 'PAN', 'UAN'],
    [['Aarav Mehta', '', 'Operations', 'Executive', 'Employee', todayLocal(), 22000, '9876543210', 'Full-Time', 'Head Office', 30, 'HDFC Bank', '', '', '', '']]);
}

function openImportEmpsModal(coId) {
  const co = getCo(coId); if (!co) return;
  const m = modal(`<div class="mhd"><div><h3>Bulk Import Employees (CSV)</h3><div class="mu sm-t">Create multiple employees at once with auto-generated IDs and default temp password <span class="code-tag">${esc(co.settings.defaultPw)}</span>.</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="callout info mb12">${ic('info')}<div>Upload a UTF-8 CSV matching the template headers. Blank departments automatically assign to your first active department.</div></div>
    <div class="row mb12"><button class="b g sm" onclick="downloadEmpCsvTemplate()">${ic('dl')} Download Template CSV</button></div>
    <label class="lb">Select CSV File *<input id="imp_file" type="file" accept=".csv,text/csv"></label>
    <div id="imp_prev" class="mu sm-t mt12"></div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="imp_ok" disabled>Import Employees</button></div>`);
  let parsedRows = [];
  const parseCsvLine = line => {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (ch === ',' && !q) { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  m.querySelector('#imp_file').onchange = ev => {
    const f = ev.target.files?.[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const lines = String(r.result || '').replace(/\r/g, '').split('\n').filter(l => l.trim());
      if (lines.length < 2) { m.querySelector('#imp_prev').textContent = 'No data rows found in CSV.'; return; }
      const hdrs = parseCsvLine(lines[0]).map(h => h.toLowerCase());
      parsedRows = lines.slice(1).map(l => {
        const cols = parseCsvLine(l);
        const obj = {}; hdrs.forEach((h, i) => { obj[h] = cols[i] || ''; });
        return obj;
      }).filter(o => o.name);
      m.querySelector('#imp_prev').innerHTML = `Ready to import <b>${parsedRows.length}</b> employee record(s).`;
      m.querySelector('#imp_ok').disabled = !parsedRows.length;
    };
    r.readAsText(f);
  };
  m.querySelector('#imp_ok').onclick = () => {
    const defDept = co.depts.find(d => !d.archived);
    if (!defDept) { toast('Create a department in Organization Chart first', 'err'); return; }
    const defShift = co.shifts[0];
    let created = 0;
    parsedRows.forEach(row => {
      const basic = Math.max(0, Number(row.basic) || 0);
      const dept = co.depts.find(d => !d.archived && (d.name.toLowerCase() === (row.department || '').toLowerCase() || d.code.toLowerCase() === (row.department || '').toLowerCase())) || defDept;
      const role = ROLES.includes(row.role) ? row.role : 'Employee';
      const code = generateEmpCode(co);
      const email = (row.email || `${slugify(row.name).slice(0, 14)}.${code.slice(-4)}@${co.domain}`).toLowerCase();
      if (isGlobalIdTaken(code) || isGlobalIdTaken(email)) return;
      const emp = {
        id: uid('e'), code, name: row.name, email,
        phone: row.phone || '', pemail: '', gender: '', dob: '', addr: '', emg: '',
        doj: row.doj || todayLocal(), status: 'Active', exitDate: '',
        employmentType: row.employmenttype || 'Full-Time', workLocation: row.worklocation || co.city || '',
        confirmDate: '', bloodGroup: '', noticePeriodDays: Number(row.noticedays) || 30,
        deptId: dept.id, subDeptId: '', des: row.designation || 'Staff', role,
        mgrId: null, shiftId: defShift?.id || '', wo: [...(defShift?.wo || [0])],
        pwHash: hashPw(co.settings.defaultPw), mustChangePw: !!co.settings.forcePwChange,
        banned: false, banReason: '', frozen: false, freezeReason: '',
        bankName: row.bankname || '', bank: row.bankaccount || '', ifsc: (row.ifsc || '').toUpperCase(),
        pan: (row.pan || '').toUpperCase(), uan: row.uan || '', esicNo: '',
        moduleOverrides: {}, permOverrides: {},
        salary: {
          basic, daMode: 'pct', daPct: 10, daFlat: 0, hraMode: 'pct', hraPct: 40, hraFlat: 0,
          conv: 1600, spec: Math.round(basic * 0.1), medical: 0, hostel: 0, otherAllow: 0,
          pfEnabled: true, pfCapApply: true, esicEnabled: basic * 1.6 <= co.settings.esicThreshold,
          ptEnabled: true, ptAmount: co.settings.ptDefault || 200, tdsFlat: 0
        },
        bonus: {}, customEarn: {}, customDed: {},
        hist: [{ d: todayLocal(), t: 'Imported', n: `Bulk imported with ID ${code}` }]
      };
      co.emps.push(emp);
      ensureEmpBalances(co, emp.id);
      created++;
    });
    addCoAudit(co, 'Employees Bulk Imported', `${created} employee(s) imported via CSV`);
    saveDB(); m.remove(); toast(`Imported ${created} employee(s)`, 'ok'); render();
  };
}

function employeesTableHtml(co, canEdit = false) {
  const ids = visibleEmpIds(co);
  const canSal = canPerm('viewSal', co) || isSA();
  const q = empSearch.toLowerCase();
  const list = co.emps.filter(e => {
    if (!ids.includes(e.id) && !isSA()) return false;
    if (empDeptFilter !== 'All' && e.deptId !== empDeptFilter) return false;
    if (empStatusFilter === 'Inactive') {
      if (e.status !== 'Exited' && !e.banned) return false;
    } else if (empStatusFilter !== 'All' && e.status !== empStatusFilter) return false;
    if (empRoleFilter === 'Managers') {
      if (!['Manager', 'General Manager', 'Upper Authority'].includes(e.role)) return false;
    } else if (empRoleFilter !== 'All' && e.role !== empRoleFilter) return false;
    if (q && !(e.name + e.code + e.email + e.des + empDeptName(co, e) + (e.workLocation || '')).toLowerCase().includes(q)) return false;
    return true;
  });

  return `<div class="row mb12">
    <input id="emp_q_inp" style="min-width:220px" placeholder="Search name, ID, email, role..." value="${esc(empSearch)}" oninput="empSearch=this.value;renderKeepFocus('emp_q_inp')">
    <select onchange="empDeptFilter=this.value;render()"><option value="All">All Departments</option>${co.depts.filter(d => !d.archived).map(d => `<option value="${d.id}" ${empDeptFilter === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>
    <select onchange="empRoleFilter=this.value;render()"><option value="All" ${empRoleFilter === 'All' ? 'selected' : ''}>All Roles</option><option value="Managers" ${empRoleFilter === 'Managers' ? 'selected' : ''}>Managers &amp; GMs</option>${ROLES.map(r => `<option value="${esc(r)}" ${empRoleFilter === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
    <select onchange="empStatusFilter=this.value;render()"><option value="All" ${empStatusFilter === 'All' ? 'selected' : ''}>All Statuses</option><option value="Active" ${empStatusFilter === 'Active' ? 'selected' : ''}>Active</option><option value="Probation" ${empStatusFilter === 'Probation' ? 'selected' : ''}>Probation</option><option value="Notice" ${empStatusFilter === 'Notice' ? 'selected' : ''}>Notice</option><option value="Suspended" ${empStatusFilter === 'Suspended' ? 'selected' : ''}>Suspended</option><option value="Exited" ${empStatusFilter === 'Exited' ? 'selected' : ''}>Exited</option><option value="Inactive" ${empStatusFilter === 'Inactive' ? 'selected' : ''}>Inactive / Exited</option></select>
    ${canEdit ? `<button class="b pri sm" style="margin-left:auto" onclick="openEmpFormModal('${co.id}')">${ic('plus')} Add Employee</button>` : ''}
  </div>
  <div class="card flush">
    ${list.length ? `<div class="tw"><table>
      <thead><tr><th>Employee ID</th><th>Name & Email</th><th>Dept / Sub-Dept</th><th>Designation & Role</th><th>Shift</th><th class="n">Basic</th><th>Status</th><th></th></tr></thead>
      <tbody>${list.map(e => `<tr>
        <td><span class="code-tag">${esc(e.code)}</span></td>
        <td><span class="nm">${av(e.name, null, e.photo)}<span><span class="name-ver"><b>${esc(e.name)}</b>${verifiedBadge(e.verified)}</span><br><span class="mu xs-t">${esc(e.email)}</span></span></span></td>
        <td>${esc(empDeptName(co, e))}<br><span class="mu xs-t">${esc(empSubDeptName(co, e))}</span></td>
        <td>${esc(e.des)}<br><span class="tag">${esc(e.role)}</span></td>
        <td><span class="code-tag" style="background:${getShift(co, e.shiftId)?.color || '#2563EB'}20;color:${getShift(co, e.shiftId)?.color || '#2563EB'}">${esc(getShift(co, e.shiftId)?.code || '—')}</span></td>
        <td class="n">${canSal || curEmp()?.id === e.id ? inr(e.salary?.basic) : '—'}</td>
        <td><span class="pill ${e.banned ? 'Banned' : e.frozen ? 'Frozen' : e.status}">${e.banned ? 'Suspended' : e.frozen ? 'Held' : esc(e.status)}</span>${typeof activeRestrictionKeys === 'function' && activeRestrictionKeys(e).length ? `<div class="xs-t mt8" style="color:var(--bad)">${ic('lock', 'i sm')} ${activeRestrictionKeys(e).length} restriction${activeRestrictionKeys(e).length === 1 ? '' : 's'}</div>` : ''}</td>
        <td class="n"><button class="b g sm" onclick="openEmpProfileModal('${co.id}','${e.id}')">Open</button></td>
      </tr>`).join('')}</tbody>
    </table></div>` : `<div class="empty"><b>No employees found</b><p>${co.emps.length ? 'Try adjusting your filters.' : `Click "Add Employee" to generate login IDs under ${esc(co.name)}.`}</p></div>`}
  </div>`;
}

function openEmpFormModal(coId, empId = null) {
  const co = getCo(coId); if (!co) return;
  const e = empId ? getEmp(co, empId) : null;
  const activeDepts = co.depts.filter(d => !d.archived || d.id === e?.deptId);
  const canSetRole = isSA() || canPerm('manageUsers', co);
  const previewCode = e ? e.code : formatEmpId(co.settings.idPattern, co.prefix, (co.empSeq || 0) + 1);

  const m = modal(`<div class="mhd"><div><h3>${e ? `Edit Employee — ${esc(e.name)}` : 'Add New Employee'}</h3><div class="mu sm-t">${e ? `Employee ID: ${esc(e.code)}` : `Auto-generated Employee ID: ${esc(previewCode)} · Temp Pw: ${esc(co.settings.defaultPw)}`}</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Full Name *<input id="ef_name" value="${esc(e?.name || '')}"></label>
      <label class="lb">Work Email (auto if blank)<input id="ef_email" type="email" value="${esc(e?.email || '')}" placeholder="name@${esc(co.domain)}"></label>
      <label class="lb">Personal Email<input id="ef_pem" type="email" value="${esc(e?.pemail || '')}"></label>
      <label class="lb">Phone<input id="ef_ph" value="${esc(e?.phone || '')}"></label>
      <label class="lb">Department *<select id="ef_dept">${activeDepts.map(d => `<option value="${d.id}" ${e?.deptId === d.id ? 'selected' : ''}>${esc(d.name)} (${esc(d.code)})</option>`).join('') || '<option value="">No departments yet</option>'}</select></label>
      <label class="lb">Sub-Department<select id="ef_sub"></select></label>
      <label class="lb">Designation *<input id="ef_des" value="${esc(e?.des || '')}" placeholder="e.g. Software Engineer"></label>
      <label class="lb">Access Role<select id="ef_role" ${canSetRole ? '' : 'disabled'}>${ROLES.map(r => `<option ${e?.role === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
      <label class="lb">Reporting Manager<select id="ef_mgr"><option value="">— None / Top Level —</option>${co.emps.filter(x => x.id !== empId && x.status !== 'Exited').map(x => `<option value="${x.id}" ${e?.mgrId === x.id ? 'selected' : ''}>${esc(x.name)} (${esc(x.code)} · ${esc(x.role)})</option>`).join('')}</select></label>
      <label class="lb">Default Shift Code<select id="ef_shift">${co.shifts.map(s => `<option value="${s.id}" ${(e?.shiftId || co.shifts[0]?.id) === s.id ? 'selected' : ''}>${esc(s.code)} — ${esc(s.name)}</option>`).join('')}</select></label>
      <label class="lb">Employment Type<select id="ef_type">${['Full-Time', 'Contract', 'Intern', 'Part-Time', 'Consultant'].map(t => `<option ${(e?.employmentType || 'Full-Time') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="lb">Work Location<input id="ef_loc" value="${esc(e?.workLocation || '')}" placeholder="${esc(co.city || 'Head Office')}"></label>
      <label class="lb">Date of Joining *<input id="ef_doj" type="date" value="${esc(e?.doj || todayLocal())}"></label>
      <label class="lb">Confirmation Date<input id="ef_cfd" type="date" value="${esc(e?.confirmDate || '')}"></label>
      <label class="lb">Employment Status<select id="ef_st">${['Active', 'Probation', 'Notice', 'Suspended', 'Exited'].map(st => `<option ${(e?.status || 'Active') === st ? 'selected' : ''}>${st}</option>`).join('')}</select></label>
      <label class="lb">Notice Period (days)<input id="ef_npd" type="number" min="0" max="180" value="${e?.noticePeriodDays ?? 30}"></label>
      <label class="lb">Monthly Basic Pay (₹) *<input id="ef_basic" type="number" min="0" value="${e?.salary?.basic ?? ''}"></label>
      <label class="lb">Date of Birth<input id="ef_dob" type="date" value="${esc(e?.dob || '')}"></label>
      <label class="lb">Gender<select id="ef_gen"><option value="">—</option>${['Male', 'Female', 'Other', 'Prefer not to say'].map(g => `<option ${e?.gender === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <label class="lb">Blood Group<select id="ef_bg"><option value="">—</option>${['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(b => `<option ${e?.bloodGroup === b ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
      <label class="lb">Emergency Contact<input id="ef_emg" value="${esc(e?.emg || '')}" placeholder="Name & phone"></label>
      <label class="lb">Bank Name<input id="ef_bn" value="${esc(e?.bankName || '')}"></label>
      <label class="lb">Bank Account No.<input id="ef_bk" value="${esc(e?.bank || '')}"></label>
      <label class="lb">IFSC Code<input id="ef_ifsc" value="${esc(e?.ifsc || '')}" style="text-transform:uppercase"></label>
      <label class="lb">PAN<input id="ef_pan" value="${esc(e?.pan || '')}" style="text-transform:uppercase"></label>
      <label class="lb">UAN / PF No.<input id="ef_uan" value="${esc(e?.uan || '')}"></label>
      <label class="lb">ESIC No.<input id="ef_esic" value="${esc(e?.esicNo || '')}"></label>
      <label class="lb">Family / Nominee<input id="ef_nom" value="${esc(e?.nominee || '')}" placeholder="Name & relationship"></label>
      <label class="lb">Education / Qualification<input id="ef_edu" value="${esc(e?.education || '')}" placeholder="e.g. B.Tech, MBA"></label>
      <label class="lb">Previous Employer<input id="ef_prev" value="${esc(e?.prevEmployer || '')}" placeholder="Company & last role"></label>
      <label class="lb span2">Address<input id="ef_addr" value="${esc(e?.addr || '')}"></label>
    </div>
    ${!e ? `<div class="callout info mt12">${ic('key')}<div>Employee can sign in with <b>${esc(previewCode)}</b> or their email using temporary password <span class="code-tag">${esc(co.settings.defaultPw)}</span>${co.settings.forcePwChange ? ' (forced password change on first login)' : ''}.</div></div>` : ''}
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="ef_ok">${e ? 'Save Changes' : 'Create Employee'}</button></div>`, 'xl');

  const syncSubs = () => {
    const dId = m.querySelector('#ef_dept').value;
    const d = getDept(co, dId);
    const sel = m.querySelector('#ef_sub');
    sel.innerHTML = `<option value="">— None —</option>` + (d?.subs || []).map(sd => `<option value="${sd.id}" ${e?.subDeptId === sd.id ? 'selected' : ''}>${esc(sd.name)} (${esc(sd.code)})</option>`).join('');
  };
  m.querySelector('#ef_dept').onchange = syncSubs;
  syncSubs();

  m.querySelector('#ef_ok').onclick = () => {
    const g = id => (m.querySelector('#' + id)?.value || '').trim();
    const name = g('ef_name'), deptId = g('ef_dept'), des = g('ef_des') || 'Staff', basic = Number(g('ef_basic'));
    if (!name || !(basic >= 0) || g('ef_basic') === '') { toast('Name and monthly basic pay are required', 'err'); return; }
    if (!activeDepts.length) { toast('Create a department in Organization Chart first', 'err'); return; }
    if (!e && DB.platform.settings?.enforceSeatLimits) {
      const actCnt = co.emps.filter(x => x.status !== 'Exited').length;
      const maxSeats = co.subscription?.maxEmployees || 100;
      if (actCnt >= maxSeats) { toast(`Seat limit reached (${actCnt}/${maxSeats}). Upgrade plan in Super Admin.`, 'err'); return; }
    }
    const common = {
      name, deptId, subDeptId: g('ef_sub'), des,
      mgrId: g('ef_mgr') || null, shiftId: g('ef_shift'),
      doj: g('ef_doj') || todayLocal(), status: g('ef_st'),
      employmentType: g('ef_type') || 'Full-Time', workLocation: g('ef_loc'),
      confirmDate: g('ef_cfd'), noticePeriodDays: Math.max(0, Number(g('ef_npd')) || 0),
      phone: g('ef_ph'), pemail: g('ef_pem'), gender: g('ef_gen'), dob: g('ef_dob'),
      bloodGroup: g('ef_bg'), emg: g('ef_emg'),
      bankName: g('ef_bn'), bank: g('ef_bk'),
      ifsc: g('ef_ifsc').toUpperCase(), pan: g('ef_pan').toUpperCase(),
      uan: g('ef_uan'), esicNo: g('ef_esic'), addr: g('ef_addr'),
      nominee: g('ef_nom'), education: g('ef_edu'), prevEmployer: g('ef_prev')
    };
    if (e) {
      Object.assign(e, common, { email: (g('ef_email') || e.email).toLowerCase() });
      if (canSetRole) e.role = g('ef_role');
      e.salary.basic = basic;
      if (e.status === 'Exited' && !e.exitDate) e.exitDate = todayLocal();
      addCoAudit(co, 'Employee Updated', `${e.name} (${e.code})`);
      saveDB(); m.remove(); toast('Employee updated', 'ok'); render();
    } else {
      const code = generateEmpCode(co);
      const email = (g('ef_email') || `${slugify(name).slice(0, 14)}.${code.slice(-4)}@${co.domain}`).toLowerCase();
      if (isGlobalIdTaken(code) || isGlobalIdTaken(email)) { toast('Generated ID or email already exists', 'err'); return; }
      const sh = getShift(co, g('ef_shift'));
      const newEmp = {
        id: uid('e'), code, ...common, email, exitDate: '',
        role: canSetRole ? g('ef_role') : 'Employee',
        wo: [...(sh?.wo || [0])],
        pwHash: hashPw(co.settings.defaultPw), mustChangePw: !!co.settings.forcePwChange,
        banned: false, banReason: '', frozen: false, freezeReason: '',
        moduleOverrides: {}, permOverrides: {},
        salary: {
          basic, daMode: 'pct', daPct: 10, daFlat: 0, hraMode: 'pct', hraPct: 40, hraFlat: 0,
          conv: 1600, spec: Math.round(basic * 0.1), medical: 0, hostel: 0, otherAllow: 0,
          pfEnabled: true, pfCapApply: true, esicEnabled: basic * 1.6 <= co.settings.esicThreshold,
          ptEnabled: true, ptAmount: co.settings.ptDefault || 200, tdsFlat: 0
        },
        bonus: {}, customEarn: {}, customDed: {},
        hist: [{ d: todayLocal(), t: 'Employee Created', n: `ID ${code} generated under ${co.name}` }]
      };
      co.emps.push(newEmp);
      ensureEmpBalances(co, newEmp.id);
      addCoAudit(co, 'Employee Created', `${newEmp.name} (${newEmp.code}) — role ${newEmp.role}`);
      saveDB(); m.remove();
      toast(`Created ${newEmp.code} | Default Pw: ${co.settings.defaultPw}`, 'ok');
      render();
    }
  };
}

function openEmpProfileModal(coId, empId) {
  const co = getCo(coId); const e = getEmp(co, empId); if (!co || !e) return;
  const canEdit = canPerm('editEmp', co) || isSA();
  const canSal = canPerm('viewSal', co) || isSA() || curEmp()?.id === e.id;
  const canEditSal = canPerm('editPayroll', co) || isSA();
  const canUsers = canPerm('manageUsers', co) || isSA();
  const canDocs = canManageDocs(co);
  const canPhoto = canManageProfilePhoto(co);
  const canVer = canVerifyProfile(co);
  const mgr = getEmp(co, e.mgrId);
  const sh = getShift(co, e.shiftId);
  const c = calcEmployeePayroll(co, e, monthLocal());
  const paidPols = co.leavePolicies.filter(p => p.code !== 'LOP' && p.active !== false);
  const empAssets = (co.assets || []).filter(a => a.assignedTo === e.id && a.status === 'Assigned');
  const empDocs = (co.documents || []).filter(d => d.empId === e.id);
  const empGoals = (co.goals || []).filter(g => g.empId === e.id);
  const loanExp = typeof getEmpLoanExposure === 'function' ? getEmpLoanExposure(co, e.id) : { activeCount: 0, outstanding: 0 };

  const m = modal(`<div class="mhd">
    <div class="row" style="gap:12px;align-items:center;flex-wrap:wrap">
      <div class="pf-av-wrap">${av(e.name, null, e.photo)}</div>
      <div>
        <h3 style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">${esc(e.name)}${verifiedBadge(e.verified)} <span class="pill ${e.banned ? 'Banned' : e.frozen ? 'Frozen' : e.status}">${e.banned ? 'Suspended' : e.frozen ? 'Held' : esc(e.status)}</span></h3>
        <div class="mu sm-t"><span class="code-tag">${esc(e.code)}</span> · ${esc(e.des)} · ${esc(e.role)} · ${esc(e.employmentType || 'Full-Time')}</div>
        ${(canPhoto || canVer) ? `<div class="row mt8" style="gap:6px;flex-wrap:wrap">
          ${canPhoto ? `<label class="b g sm pf-photo-btn">${ic('image', 'i sm')} ${e.photo ? 'Change Photo' : 'Upload Photo'}<input type="file" accept="image/png,image/jpeg,image/webp" style="display:none" onchange="uploadProfilePhoto('${co.id}','emp','${e.id}',this,'profile')"></label>` : ''}
          ${canPhoto && e.photo ? `<button type="button" class="b bad-g sm" onclick="removeProfilePhoto('${co.id}','emp','${e.id}','profile')">${ic('trash', 'i sm')} Remove</button>` : ''}
          ${canVer ? `<select class="vb-sel" aria-label="Verification Badge" onchange="setProfileVerified('${co.id}','emp','${e.id}',this.value,'profile')">
            <option value="" ${!verifiedTier(e.verified) ? 'selected' : ''}>No Badge</option>
            <option value="blue" ${verifiedTier(e.verified) === 'blue' ? 'selected' : ''}>Blue Tick</option>
            <option value="gold" ${verifiedTier(e.verified) === 'gold' ? 'selected' : ''}>Gold Tick</option>
          </select>` : ''}
        </div>` : ''}
      </div>
    </div>
    <button class="mclose" onclick="closeM()">${ic('close')}</button>
  </div>
  <div class="fg mb16">
    <div class="lb">Work Email<span style="color:var(--tx)">${esc(e.email)}</span></div>
    <div class="lb">Phone / Emergency<span style="color:var(--tx)">${esc(e.phone || '—')}${e.emg ? ' · ' + esc(e.emg) : ''}</span></div>
    <div class="lb">Department / Sub-Dept<span style="color:var(--tx)">${esc(empDeptName(co, e))} / ${esc(empSubDeptName(co, e))}</span></div>
    <div class="lb">Reporting Manager<span style="color:var(--tx)">${mgr ? `${esc(mgr.name)} (${esc(mgr.code)})` : '—'}</span></div>
    <div class="lb">Shift Code<span style="color:var(--tx)">${esc(sh?.code || '—')} (${esc(sh?.start)}–${esc(sh?.end)})</span></div>
    <div class="lb">Joined / Notice Period<span style="color:var(--tx)">${dateLabel(e.doj)} · ${e.noticePeriodDays ?? 30}d</span></div>
    <div class="lb">Location / DOB<span style="color:var(--tx)">${esc(e.workLocation || '—')} · ${e.dob ? dateLabel(e.dob) : '—'}</span></div>
    <div class="lb">Bank & IFSC<span style="color:var(--tx)">${esc(e.bank || '—')} ${e.ifsc ? '/ ' + esc(e.ifsc) : ''}</span></div>
    <div class="lb">PAN / UAN<span style="color:var(--tx)">${esc(e.pan || '—')} / ${esc(e.uan || '—')}</span></div>
    <div class="lb">Family / Nominee<span style="color:var(--tx)">${esc(e.nominee || '—')}</span></div>
    <div class="lb">Education / Prev. Employer<span style="color:var(--tx)">${esc(e.education || '—')}${e.prevEmployer ? ' · ' + esc(e.prevEmployer) : ''}</span></div>
    ${canSal ? `<div class="lb">Monthly Basic<span style="color:var(--tx);font-weight:700">${inr(e.salary?.basic)}</span></div><div class="lb">Est. Net (${monthLocal()})<span style="color:var(--ok);font-weight:700">${inr(c.net)}</span></div>` : ''}
  </div>
  <div class="g4 mb12">
    <div class="stat"><div class="sl">Active Loans</div><div class="sv sm">${loanExp.activeCount}${loanExp.outstanding ? ` · ${inr(loanExp.outstanding)}` : ''}</div></div>
    <div class="stat"><div class="sl">Assigned Assets</div><div class="sv sm">${empAssets.length}</div></div>
    <div class="stat"><div class="sl">Vault Documents</div><div class="sv sm">${empDocs.length}</div></div>
    <div class="stat"><div class="sl">Active Goals</div><div class="sv sm">${empGoals.length}</div></div>
  </div>
  <div class="card sec" style="padding:12px 14px"><b class="sm-t">Leave Balances</b><div class="row mt8">${paidPols.map(p => `<span class="tag">${esc(p.code)}: <b>${getLeaveBalanceObj(co, e.id, p.code).available}</b> avail</span>`).join('')}</div></div>
  ${typeof empProfileAlertsAndRestrictionsHtml === 'function' ? empProfileAlertsAndRestrictionsHtml(co, e) : ''}
  <div class="card" style="padding:12px 14px"><b class="sm-t">History Timeline</b><div class="timeline">${(e.hist || []).slice().reverse().slice(0, 6).map(h => `<div class="tl-item"><span class="tl-dot"></span><div><b>${esc(h.t)}</b> — ${esc(h.n)}<div class="mu xs-t">${esc(h.d)}</div></div></div>`).join('') || '<div class="mu sm-t">No history entries.</div>'}</div></div>
  <div class="mft">
    ${canEdit ? `<button class="b pri sm" onclick="closeM();openEmpFormModal('${co.id}','${e.id}')">${ic('edit')} Edit Profile</button>` : ''}
    ${canEditSal ? `<button class="b g sm" onclick="closeM();openEmpSalaryModal('${co.id}','${e.id}')">${ic('pay')} Salary Structure</button>` : ''}
    ${canSal ? `<button class="b g sm" onclick="openPayslip('${co.id}','${e.id}','${monthLocal()}')">${ic('doc')} Payslip</button>` : ''}
    <button class="b g sm" onclick="closeM();openIdCardModal('${co.id}','${e.id}')">${ic('shield')} ID Card</button>
    ${canDocs ? `<button class="b g sm" onclick="closeM();quickHrLetter('${e.id}','employment')">${ic('printer')} Issue Letter</button>` : ''}
    ${canUsers ? `<button class="b g sm" onclick="openUserOverrideModal('${co.id}','emp','${e.id}')">${ic('shield')} Access &amp; Perms</button><button class="b g sm" onclick="resetAccountPwModal(getCo('${co.id}'),'emp','${e.id}')">${ic('key')} Reset Password</button><button class="b bad-g sm" onclick="toggleBan(getCo('${co.id}'),'emp','${e.id}')">${e.banned ? 'Restore Access' : 'Suspend Access'}</button>` : ''}
    <button class="b g sm" onclick="closeM()">Close</button>
  </div>`, 'xl');
}

/* === USERS, ROLES & GRANULAR MODULE/PERMISSION ASSIGNMENT === */
function roleVisibilitySummaryHtml() {
  const rows = [
    ['Super Admin', 'Separate Platform Console only (Orgs, Plans, Company Admins, Modules, Global Policies, Backups, Audit).', 'No client employee payroll/loan internals unless explicitly entered for support.'],
    ['Company Admin', 'Full company setup, Org Chart, Access Control, Employees, Attendance, Shifts, Leaves, Payroll, Reports, Audit.', 'Staff Loan management & approvals (strictly Accounts / Finance department).'],
    ['HR Admin', 'Onboarding, Employees, Org Chart, Documents/Letters/ID Cards, Attendance, Shifts, Leaves, Exits, Payroll edits, Notices.', 'Staff Loan review/sanction/disbursement (sees only own My Loans if employee).'],
    ['Finance / Payroll Admin', 'Payroll Run/Approve/Disburse, NEFT, TDS, Reimbursements, FnF Payouts, Staff Loans (Full Queue, Limits, Disbursement, Rules).', 'Cannot edit company users/roles, org chart, or shift/leave policies.'],
    ['Upper Authority', 'Org-wide oversight, Level-2/3 Approvals, Payroll Approval, Reports, Performance, Exits, Audit.', 'No user-role editing; Staff Loans restricted to Accounts (own My Loans only).'],
    ['General Manager (GM)', 'Department-scoped staff, Attendance & Bulk Entry, Shifts, Leave/Reg/Expense Approvals, Performance, LMS, Dept Reports.', 'Other departments, Company Settings, Access Control, Staff Loans queue (own only).'],
    ['Manager', 'Direct reportees & sub-dept team, Leave/Reg/Expense Approvals, Tasks, Goals.', 'Other teams, Company Payroll, HR/Finance admin lists, Access Control, Loan queue.'],
    ['Employee', 'Self-service only: Own Attendance/Manual Punch, Leave, My Payslips & Tax, My Loans (with 6-mo rule), My Letters/ID, Expenses, Desk.', 'All other employees, Bulk Entry for staff, Approvals Inbox, Company Payroll, Admin Settings.']
  ];
  return `<div class="card flush sec">
    <div class="card-hd" style="padding:14px 18px 0"><div><h3>Role Visibility Matrix</h3><div class="mu sm-t">Quick audit of what each user type can see vs what stays restricted by default.</div></div></div>
    <div class="tw mt12"><table class="compact">
      <thead><tr><th style="width:18%">User Type</th><th style="width:42%">Can See / Manage</th><th style="width:40%">Hidden / Restricted</th></tr></thead>
      <tbody>${rows.map(([role, canSee, hidden]) => `<tr>
        <td><b>${esc(role)}</b></td>
        <td class="wrap sm-t">${esc(canSee)}</td>
        <td class="wrap sm-t mu">${esc(hidden)}</td>
      </tr>`).join('')}</tbody>
    </table></div>
  </div>`;
}

function usrV() {
  const co = curCo(); if (!co) return '';
  return `<div class="top">
    <div><h2>Access Control</h2><div class="sub">Assign company admins, departmental users, and exact module/action permissions per user</div></div>
    <button class="b pri" onclick="openCoUserModal('${co.id}')">${ic('plus')} Add Company / Dept User</button>
  </div>
  ${usersAccessHtml(co, canPerm('manageUsers', co) || isSA())}
  ${roleVisibilitySummaryHtml()}`;
}

function defaultModCheckedForRole(role, modKey) {
  if (role === 'Company Admin') return modKey !== 'loans';
  if (modKey === 'dash') return true;
  if (role === 'Employee') return ['att', 'lv', 'tasks', 'pay', 'exp', 'loans', 'docs', 'perf', 'lms', 'assets', 'exit', 'desk'].includes(modKey);
  const rp = defaultRolePerms(role);
  const map = {
    onboard: rp.manageOnboard,
    emp: rp.viewEmp || rp.editEmp, org: rp.viewOrg || rp.editOrg, docs: rp.manageDocs,
    att: rp.viewAtt || rp.editAtt, shifts: rp.manageShifts,
    lv: rp.approveLv || rp.adjustLv || rp.manageLvPolicy, tasks: rp.manageTasks,
    appr: rp.approveLv || rp.approveReg || rp.approveExp || rp.manageLoans || rp.approvePayroll || rp.manageExits,
    perf: rp.managePerf, lms: rp.manageLms,
    pay: rp.viewSal || rp.editPayroll || rp.approvePayroll || rp.disbursePayroll,
    exp: rp.approveExp, loans: rp.manageLoans,
    assets: rp.manageAssets, exit: rp.manageExits,
    desk: rp.resolveTix || rp.postAnn, rep: rp.viewReports,
    usr: rp.manageUsers, co: rp.editCompany, log: rp.viewAudit
  };
  return Boolean(map[modKey]);
}

function changeEmpRole(coId, empId, role) {
  const co = getCo(coId); const e = getEmp(co, empId); if (!co || !e) return;
  e.role = role;
  addCoAudit(co, 'Role Changed', `${e.code} -> ${role}`);
  saveDB(); toast('Role updated', 'ok'); render();
}

function usersAccessHtml(co, canEdit = true) {
  const canVer = canVerifyProfile(co);
  return `<div class="card flush sec">
    <div class="card-hd" style="padding:16px 18px 0"><h3>Company Admin &amp; Departmental Users (${co.users.length})</h3>${canEdit ? `<button class="b pri sm" onclick="openCoUserModal('${co.id}')">${ic('plus')} Add User</button>` : ''}</div>
    <div class="tw mt12"><table>
      <thead><tr><th>Login ID</th><th>Name &amp; Email</th><th>Role / Type</th><th>Scope</th><th>Status</th><th></th></tr></thead>
      <tbody>${co.users.map(u => `<tr>
        <td><span class="code-tag">${esc(u.username)}</span></td>
        <td><span class="nm">${av(u.name, null, u.photo)}<span><b>${esc(u.name)}</b>${verifiedBadge(u.verified)}<br><span class="mu xs-t">${esc(u.email || '—')}</span></span></span></td>
        <td><span class="tag">${esc(u.role)}</span></td>
        <td class="sm-t">${u.scope === 'company' ? 'Entire Company' : u.scope === 'dept' ? `Dept: ${esc(getDept(co, u.deptId)?.name || '—')}` : u.scope === 'subdept' ? 'Sub-Dept' : `${(u.empIds || []).length} selected`}</td>
        <td><span class="pill ${u.banned ? 'Banned' : 'Active'}">${u.banned ? 'Suspended' : 'Active'}</span></td>
        <td class="n">${canEdit ? `${canVer ? `<select class="vb-sel" aria-label="Badge" onchange="setProfileVerified('${co.id}','user','${u.id}',this.value)"><option value="" ${!verifiedTier(u.verified) ? 'selected' : ''}>No Badge</option><option value="blue" ${verifiedTier(u.verified) === 'blue' ? 'selected' : ''}>Blue</option><option value="gold" ${verifiedTier(u.verified) === 'gold' ? 'selected' : ''}>Gold</option></select> ` : ''}<button class="b g sm" onclick="openCoUserModal('${co.id}','${u.id}')">Edit &amp; Access</button> <button class="b g sm" onclick="resetAccountPwModal(getCo('${co.id}'),'user','${u.id}')">Reset Password</button> <button class="b bad-g sm" onclick="toggleBan(getCo('${co.id}'),'user','${u.id}')">${u.banned ? 'Restore Access' : 'Suspend Access'}</button>` : ''}</td>
      </tr>`).join('') || '<tr><td colspan="6" class="mu">No company admin/departmental users yet.</td></tr>'}</tbody>
    </table></div>
  </div>
  <div class="card flush">
    <div class="card-hd" style="padding:16px 18px 0"><h3>Employee Login Accounts &amp; Per-Employee Access Overrides</h3></div>
    <div class="tw mt12"><table>
      <thead><tr><th>Employee ID</th><th>Name</th><th>Department</th><th>Role</th><th>Status</th><th></th></tr></thead>
      <tbody>${co.emps.map(e => `<tr>
        <td><span class="code-tag">${esc(e.code)}</span></td>
        <td><span class="nm">${av(e.name, null, e.photo)}<span><b>${esc(e.name)}</b>${verifiedBadge(e.verified)}<br><span class="mu xs-t">${esc(e.email)}</span></span></span></td>
        <td>${esc(empDeptName(co, e))}</td>
        <td>${canEdit ? `<select onchange="changeEmpRole('${co.id}','${e.id}',this.value)">${ROLES.map(r => `<option ${e.role === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>` : esc(e.role)}</td>
        <td><span class="pill ${e.banned ? 'Banned' : e.status}">${e.banned ? 'Suspended' : esc(e.status)}</span></td>
        <td class="n">${canEdit ? `${canVer ? `<select class="vb-sel" aria-label="Badge" onchange="setProfileVerified('${co.id}','emp','${e.id}',this.value)"><option value="" ${!verifiedTier(e.verified) ? 'selected' : ''}>No Badge</option><option value="blue" ${verifiedTier(e.verified) === 'blue' ? 'selected' : ''}>Blue</option><option value="gold" ${verifiedTier(e.verified) === 'gold' ? 'selected' : ''}>Gold</option></select> ` : ''}<button class="b g sm" onclick="openUserOverrideModal('${co.id}','emp','${e.id}')">Access &amp; Perms</button> <button class="b g sm" onclick="resetAccountPwModal(getCo('${co.id}'),'emp','${e.id}')">Reset Password</button>` : ''}</td>
      </tr>`).join('') || '<tr><td colspan="6" class="mu">No employees yet.</td></tr>'}</tbody>
    </table></div>
  </div>`;
}

function openCoUserModal(coId, userId = null) {
  const co = getCo(coId); if (!co) return;
  const u = userId ? co.users.find(x => x.id === userId) : null;
  const baseRole = u?.role || 'HR Admin';
  const defPerms = u?.perms || {};
  const defMods = u?.moduleAccess || {};
  const empIds = new Set(u?.empIds || []);
  const minL = minPwLen();
  const canPhoto = canManageProfilePhoto(co);
  const canVer = canVerifyProfile(co);

  const m = modal(`<div class="mhd"><h3>${u ? `Edit User — ${esc(u.name)}` : 'Add Company / Departmental User'}${u ? verifiedBadge(u.verified) : ''}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    ${u && (canPhoto || canVer) ? `<div class="row mb12" style="gap:12px;align-items:center;flex-wrap:wrap">
      <div class="pf-av-wrap">${av(u.name, null, u.photo)}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">
        ${canPhoto ? `<label class="b g sm pf-photo-btn">${ic('image', 'i sm')} ${u.photo ? 'Change Photo' : 'Upload Photo'}<input type="file" accept="image/png,image/jpeg,image/webp" style="display:none" onchange="uploadProfilePhoto('${co.id}','user','${u.id}',this,'user')"></label>` : ''}
        ${canPhoto && u.photo ? `<button type="button" class="b bad-g sm" onclick="removeProfilePhoto('${co.id}','user','${u.id}','user')">${ic('trash', 'i sm')} Remove</button>` : ''}
        ${canVer ? `<select class="vb-sel" aria-label="Verification Badge" onchange="setProfileVerified('${co.id}','user','${u.id}',this.value,'user')">
          <option value="" ${!verifiedTier(u.verified) ? 'selected' : ''}>No Badge</option>
          <option value="blue" ${verifiedTier(u.verified) === 'blue' ? 'selected' : ''}>Blue Tick</option>
          <option value="gold" ${verifiedTier(u.verified) === 'gold' ? 'selected' : ''}>Gold Tick</option>
        </select>` : ''}
      </div>
    </div>` : ''}
    <div class="fg">
      <label class="lb">Full Name *<input id="cu_n" value="${esc(u?.name || '')}"></label>
      <label class="lb">Login Username / ID *<input id="cu_u" value="${esc(u?.username || '')}" ${u ? 'readonly' : ''} placeholder="e.g. hr.manager"></label>
      <label class="lb">Email<input id="cu_em" type="email" value="${esc(u?.email || '')}"></label>
      <label class="lb">Role<select id="cu_r">${ROLES.filter(r => r !== 'Employee').map(r => `<option ${baseRole === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
      <label class="lb">Employee Scope<select id="cu_sc"><option value="company" ${(u?.scope || 'company') === 'company' ? 'selected' : ''}>Entire Company</option><option value="dept" ${u?.scope === 'dept' ? 'selected' : ''}>Specific Department</option><option value="selected" ${u?.scope === 'selected' ? 'selected' : ''}>Selected Employees</option></select></label>
      <label class="lb">Department (if Dept scope)<select id="cu_dp"><option value="">— None —</option>${co.depts.filter(d => !d.archived).map(d => `<option value="${d.id}" ${u?.deptId === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>
      ${u ? '' : `<label class="lb span2">Temporary Password (min ${minL} chars)<input id="cu_pw" value="${esc(co.settings.defaultPw)}"></label>`}
    </div>
    <div id="cu_epick_wrap" class="mt12" style="display:${u?.scope === 'selected' ? 'block' : 'none'}">
      <b class="sm-t">Assign Specific Employees</b>
      <div class="emp-pick mt8">${co.emps.map(e => `<label class="perm-item"><input type="checkbox" class="cu_ec" value="${e.id}" ${empIds.has(e.id) ? 'checked' : ''}><span>${esc(e.name)} (${esc(e.code)})</span></label>`).join('')}</div>
    </div>
    <div class="mt12"><b class="sm-t">Module Access (check which modules this user can see)</b>
      <div class="perm-grid mt8">${ALL_MODULES.filter(md => co.modules[md.key] !== false).map(md => {
        const chk = defMods[md.key] !== undefined ? defMods[md.key] : defaultModCheckedForRole(baseRole, md.key);
        return `<label class="perm-item"><input type="checkbox" class="cu_mod" value="${md.key}" ${chk ? 'checked' : ''}><span>${esc(md.label)}</span></label>`;
      }).join('')}</div>
    </div>
    <div class="mt12"><b class="sm-t">Action Permissions</b>
      <div class="perm-grid mt8">${GRANULAR_PERMS.map(([k, l]) => {
        const checked = defPerms[k] !== undefined ? defPerms[k] : defaultRolePerms(baseRole)[k];
        return `<label class="perm-item"><input type="checkbox" class="cu_pm" value="${k}" ${checked ? 'checked' : ''}><span>${esc(l)}</span></label>`;
      }).join('')}</div>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="cu_ok">${u ? 'Save User' : 'Create User'}</button></div>`, 'xl');

  m.querySelector('#cu_sc').onchange = () => {
    m.querySelector('#cu_epick_wrap').style.display = m.querySelector('#cu_sc').value === 'selected' ? 'block' : 'none';
  };
  m.querySelector('#cu_ok').onclick = () => {
    const name = m.querySelector('#cu_n').value.trim(), username = m.querySelector('#cu_u').value.trim();
    if (!name || !username) { toast('Name and username required', 'err'); return; }
    if (!u && isGlobalIdTaken(username)) { toast('Login ID already in use', 'err'); return; }
    const pw = u ? '' : m.querySelector('#cu_pw').value;
    if (!u && pw.length < minL) { toast(`Password must be at least ${minL} characters`, 'err'); return; }
    const moduleAccess = {}; m.querySelectorAll('.cu_mod').forEach(cb => { moduleAccess[cb.value] = cb.checked; });
    const perms = {}; m.querySelectorAll('.cu_pm').forEach(cb => { perms[cb.value] = cb.checked; });
    const selEmps = [...m.querySelectorAll('.cu_ec:checked')].map(cb => cb.value);
    const data = {
      name, email: m.querySelector('#cu_em').value.trim().toLowerCase(),
      role: m.querySelector('#cu_r').value, scope: m.querySelector('#cu_sc').value,
      deptId: m.querySelector('#cu_dp').value || '', empIds: selEmps, moduleAccess, perms
    };
    if (u) { Object.assign(u, data); addCoAudit(co, 'User Updated', username); }
    else {
      co.users.push({ id: uid('u'), username, pwHash: hashPw(pw), mustChangePw: !!co.settings.forcePwChange, type: 'deptUser', subDeptId: '', banned: false, banReason: '', createdAt: todayLocal(), ...data });
      addCoAudit(co, 'User Created', `${username} (${data.role})`);
    }
    saveDB(); m.remove(); toast(u ? 'User updated' : `User created (${username})`, 'ok'); render();
  };
}

function openUserOverrideModal(coId, kind, id) {
  const co = getCo(coId); const e = getEmp(co, id); if (!co || !e) return;
  const modOv = e.moduleOverrides || {}, permOv = e.permOverrides || {};
  const m = modal(`<div class="mhd"><div><h3>Module &amp; Permission Assignment — ${esc(e.name)}</h3><div class="mu sm-t">Override exactly which options this user can access regardless of default role (${esc(e.role)}).</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <b class="sm-t">Modules Visibility</b>
    <div class="perm-grid mt8 mb16">${ALL_MODULES.filter(md => co.modules[md.key] !== false).map(md => {
      const def = modOv[md.key] !== undefined ? modOv[md.key] : defaultModCheckedForRole(e.role, md.key);
      return `<label class="perm-item"><input type="checkbox" class="ov_m" value="${md.key}" ${def ? 'checked' : ''}><span>${esc(md.label)}</span></label>`;
    }).join('')}</div>
    <b class="sm-t">Action Permissions</b>
    <div class="perm-grid mt8">${GRANULAR_PERMS.map(([k, l]) => {
      const checked = permOv[k] !== undefined ? permOv[k] : !!co.rolesConfig?.[e.role]?.[k];
      return `<label class="perm-item"><input type="checkbox" class="ov_p" value="${k}" ${checked ? 'checked' : ''}><span>${esc(l)}</span></label>`;
    }).join('')}</div>
    <div class="mft"><button class="b g" id="ov_clr">Reset to Role Defaults</button><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="ov_ok">Save Overrides</button></div>`, 'xl');
  m.querySelector('#ov_clr').onclick = () => { e.moduleOverrides = {}; e.permOverrides = {}; addCoAudit(co, 'Permissions Reset', e.code); saveDB(); m.remove(); toast('Reset to role defaults', 'ok'); render(); };
  m.querySelector('#ov_ok').onclick = () => {
    const mo = {}, po = {};
    m.querySelectorAll('.ov_m').forEach(cb => { mo[cb.value] = cb.checked; });
    m.querySelectorAll('.ov_p').forEach(cb => { po[cb.value] = cb.checked; });
    e.moduleOverrides = mo; e.permOverrides = po;
    addCoAudit(co, 'Permissions Overridden', e.code);
    saveDB(); m.remove(); toast('User access updated', 'ok'); render();
  };
}

function toggleBan(co, kind, id) {
  const obj = kind === 'user' ? co.users.find(u => u.id === id) : getEmp(co, id);
  if (!obj) return;
  obj.banned = !obj.banned;
  addCoAudit(co, obj.banned ? 'Access Suspended' : 'Access Restored', obj.name || obj.username);
  saveDB(); toast(obj.banned ? 'Access suspended' : 'Access restored', 'ok'); closeAll(); render();
}

/* === EXPENSES === */
function expV() {
  const co = curCo(); if (!co) return '';
  const ids = visibleEmpIds(co);
  const me = curEmp();
  const list = co.expenses.filter(x => ids.includes(x.empId)).slice().reverse();
  const canPayExp = canPerm('disbursePayroll', co) || canPerm('approveExp', co) || isSA();
  return `<div class="top">
    <div><h2>Expenses & Reimbursements</h2><div class="sub">Submit claims with review & approval workflow — approved claims sync into payroll or can be marked paid directly</div></div>
    ${me ? `<button class="b pri" onclick="openNewExpenseModal()">${ic('plus')} New Expense Claim</button>` : ''}
  </div>
  <div class="card flush"><div class="tw"><table>
    <thead><tr><th>Employee</th><th>Date</th><th>Category</th><th>Receipt Ref</th><th>Note</th><th class="n">Amount</th><th>Reimbursed</th><th>Status</th><th></th></tr></thead>
    <tbody>${list.map(x => {
      const e = getEmp(co, x.empId);
      return `<tr>
        <td><b>${esc(e?.name || '—')}</b><br><span class="mu xs-t">${esc(e?.code || '')}</span></td>
        <td>${dateLabel(x.date)}</td>
        <td>${esc(x.category)}</td>
        <td class="mono">${esc(x.billNo || '—')}</td>
        <td class="wrap">${esc(x.note || '—')}</td>
        <td class="n"><b>${inr(x.amount)}</b></td>
        <td class="xs-t">${x.paidMonth ? `<span class="pill ok">Paid ${esc(x.paidMonth)}</span>` : '—'}</td>
        <td><span class="pill ${x.status}">${esc(x.status)}</span></td>
        <td class="n">${canPayExp && x.status === 'Approved' && !x.paidMonth ? `<button class="b ok sm" onclick="markExpensePaid('${x.id}')">Mark Paid</button> ` : ''}<button class="b g sm" onclick="openApprovalDetail('expense','${x.id}')">Review</button></td>
      </tr>`;
    }).join('') || '<tr><td colspan="9" class="mu">No expense claims yet.</td></tr>'}</tbody>
  </table></div></div>`;
}

function markExpensePaid(expId) {
  const co = curCo(); if (!co) return;
  if (!(canPerm('disbursePayroll', co) || canPerm('approveExp', co) || isSA())) {
    toast('Reimbursement payout permission required', 'err'); return;
  }
  const x = (co.expenses || []).find(i => i.id === expId);
  if (!x || x.status !== 'Approved' || x.paidMonth) return;
  const ym = (typeof payMonth === 'string' && payMonth) ? payMonth : monthLocal();
  x.paidMonth = ym;
  if (!Array.isArray(x.history)) x.history = [];
  x.history.push({ at: nowStamp(), by: currentActorName(), action: 'Reimbursed / Paid', note: `Marked paid for ${ym}` });
  const e = getEmp(co, x.empId);
  addCoAudit(co, 'Expense Paid', `${e?.code || x.empId} ${x.category} ${inr(x.amount)} (${ym})`);
  saveDB(); toast(`Marked paid for ${ym}`, 'ok'); render();
}

function openNewExpenseModal() {
  const co = curCo(), me = curEmp(); if (!me) return;
  if (typeof checkRestriction === 'function' && checkRestriction(me, 'submitExpense', 'Expense claims')) return;
  const kmRate = Number(co.expensePolicy?.kmRate || 8);
  const m = modal(`<div class="mhd"><h3>New Expense Claim</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Category *<select id="ex_c" onchange="document.getElementById('ex_km_wrap').style.display=this.value==='Local Conveyance (KM)'?'block':'none'"><option>Travel</option><option>Local Conveyance (KM)</option><option>Food & Meals</option><option>Lodging</option><option>Internet / Mobile</option><option>Client Entertainment</option><option>Office Supplies</option><option>Other</option></select></label>
      <label class="lb">Amount (₹) *<input id="ex_a" type="number" min="1"></label>
      <label class="lb" id="ex_km_wrap" style="display:none">Distance (KM · ₹${kmRate}/km)<input id="ex_km" type="number" min="0" step="0.5" placeholder="Auto-calculates amount" oninput="document.getElementById('ex_a').value=Math.round((Number(this.value)||0)*${kmRate})"></label>
      <label class="lb">Expense Date *<input id="ex_d" type="date" value="${todayLocal()}"></label>
      <label class="lb">Bill / Invoice No.<input id="ex_b" placeholder="e.g. INV-2041"></label>
      <label class="lb span2">Description / Note *<textarea id="ex_n" placeholder="Business purpose of expense"></textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="ex_rev">Review & Submit &rarr;</button></div>`);
  m.querySelector('#ex_rev').onclick = () => {
    const cat = m.querySelector('#ex_c').value, amt = Number(m.querySelector('#ex_a').value), date = m.querySelector('#ex_d').value, bill = m.querySelector('#ex_b').value.trim(), note = m.querySelector('#ex_n').value.trim();
    if (!(amt > 0) || !date || !note) { toast('Amount, date, and note required', 'err'); return; }
    const chain = buildApprovalChain(co, me, 'expense');
    reviewSubmitModal('Review Expense Claim', [
      ['Employee', `${esc(me.name)} (${esc(me.code)})`],
      ['Category', esc(cat)], ['Date', dateLabel(date)], ['Bill Ref', esc(bill || '—')],
      ['Amount', `<b>${inr(amt)}</b>`], ['Description', esc(note)],
      ['Approval Chain', chain.map(s => esc(s.assigneeName)).join(' &rarr; ')]
    ], '', 'Submit Claim', () => {
      co.expenses.push({ id: uid('exp'), empId: me.id, date, billNo: bill, category: cat, amount: amt, note, status: 'Pending', paidMonth: null, currentLevel: 0, chain, history: [{ at: nowStamp(), by: me.name, action: 'Submitted', note }], createdAt: todayLocal() });
      addCoAudit(co, 'Expense Submitted', `${me.code} ${cat} ${inr(amt)}`);
      saveDB(); m.remove(); toast('Expense claim submitted', 'ok'); render();
    });
  };
}

/* === HELPDESK, NOTICES & SUGGESTION BOX === */
function deskV() {
  const co = curCo(); if (!co) return '';
  const me = curEmp();
  const canRes = canPerm('resolveTix', co);
  const canAnn = canPerm('postAnn', co);
  const ids = visibleEmpIds(co);
  const tix = co.tickets.filter(t => canRes || ids.includes(t.empId)).slice().reverse();
  const platBcs = (DB.platform.broadcasts || []).filter(b => b.active && (b.target === 'all' || (Array.isArray(b.target) && b.target.includes(co.id))));
  return `<div class="top">
    <div><h2>Helpdesk &amp; Notices</h2><div class="sub">Company notices, policy updates, threaded support tickets &amp; suggestion box</div></div>
    <div class="row">
      ${me ? `<button class="b pri" onclick="openNewTicketModal()">${ic('plus')} Raise Ticket</button>` : ''}
      ${canAnn ? `<button class="b g" onclick="openNewAnnModal()">${ic('plus')} Post Announcement</button>` : ''}
    </div>
  </div>
  ${platBcs.length ? `<div class="callout warn mb16">${ic('warn')}<div style="display:grid;gap:4px"><b>Platform Notices</b>${platBcs.map(b => `<div><b>${esc(b.title)}:</b> ${esc(b.body)} <span class="xs-t">(${esc(b.date)})</span></div>`).join('')}</div></div>` : ''}
  ${canRes && tix.length ? `<div class="stat-grid"><div class="stat"><div class="sl">Total Tickets</div><div class="sv">${tix.length}</div></div><div class="stat"><div class="sl">Open</div><div class="sv ${tix.some(x => x.status === 'Open') ? 'warn-t' : ''}">${tix.filter(x => x.status === 'Open').length}</div></div><div class="stat"><div class="sl">In Progress</div><div class="sv">${tix.filter(x => x.status === 'In Progress').length}</div></div><div class="stat"><div class="sl">Resolved</div><div class="sv ok-t">${tix.filter(x => x.status === 'Resolved').length}</div></div></div>` : ''}
  <div class="card sec">
    <div class="card-hd"><h3>Announcements (${co.announcements.length})</h3></div>
    ${co.announcements.length ? `<div class="timeline">${co.announcements.map((a, i) => `<div class="tl-item" style="justify-content:space-between"><div><div class="row" style="gap:6px">${a.pinned ? '<span class="pill warn">Pinned</span>' : ''}<b>${esc(a.title)}</b><span class="mu xs-t">${esc(a.date)} · ${esc(a.by)}</span></div><div class="mt8" style="color:var(--tx-2)">${esc(a.body)}</div></div>${canAnn ? `<button class="b bad-g sm" onclick="deleteAnnouncement(${i})">${ic('trash')}</button>` : ''}</div>`).join('')}</div>` : '<div class="mu sm-t">No announcements posted yet.</div>'}
  </div>
  <div class="card flush"><div class="card-hd" style="padding:16px 18px 0"><h3>Support Tickets (${tix.length})</h3></div>
    <div class="tw mt12"><table>
      <thead><tr><th>Raised By</th><th>Category</th><th>Priority</th><th>Subject</th><th>Replies</th><th>Status</th><th></th></tr></thead>
      <tbody>${tix.map(t => {
        const e = getEmp(co, t.empId);
        return `<tr><td>${esc(e?.name || '—')}</td><td>${esc(t.category)}</td><td><span class="pill ${t.priority === 'High' ? 'bad' : 'info'}">${esc(t.priority)}</span></td><td class="wrap"><b>${esc(t.subject)}</b></td><td>${(t.replies || []).length}</td><td><span class="pill ${t.status.replace(/\s/g, '')}">${esc(t.status)}</span></td><td class="n"><button class="b g sm" onclick="openTicketModal('${co.id}','${t.id}')">Open</button></td></tr>`;
      }).join('') || '<tr><td colspan="7" class="mu">No tickets.</td></tr>'}</tbody>
    </table></div>
  </div>
  ${typeof suggestionsHtml === 'function' ? suggestionsHtml(co) : ''}`;
}

function openNewTicketModal() {
  const co = curCo(), me = curEmp(); if (!me) return;
  const m = modal(`<div class="mhd"><h3>Raise Support Ticket</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Category<select id="tk_c"><option>HR</option><option>Payroll</option><option>Attendance / Shift</option><option>IT / Access</option><option>Other</option></select></label>
      <label class="lb">Priority<select id="tk_p"><option>Normal</option><option>High</option><option>Low</option></select></label>
      <label class="lb span2">Subject *<input id="tk_s" placeholder="Brief summary"></label>
      <label class="lb span2">Details *<textarea id="tk_d"></textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="tk_ok">Submit Ticket</button></div>`);
  m.querySelector('#tk_ok').onclick = () => {
    const s = m.querySelector('#tk_s').value.trim(), d = m.querySelector('#tk_d').value.trim();
    if (!s || !d) { toast('Subject and details required', 'err'); return; }
    co.tickets.push({ id: uid('tk'), empId: me.id, category: m.querySelector('#tk_c').value, priority: m.querySelector('#tk_p').value, subject: s, status: 'Open', replies: [{ by: me.name, role: me.role, text: d, at: nowStamp() }], createdAt: todayLocal() });
    addCoAudit(co, 'Ticket Raised', `${me.code}: ${s}`);
    saveDB(); m.remove(); toast('Ticket raised', 'ok'); render();
  };
}

function openTicketModal(coId, tId) {
  const co = getCo(coId); const t = co?.tickets.find(x => x.id === tId); if (!t) return;
  const canRes = canPerm('resolveTix', co);
  const canReopen = canRes || (curEmp()?.id === t.empId);
  const m = modal(`<div class="mhd"><div><h3>${esc(t.subject)} <span class="pill ${t.status.replace(/\s/g, '')}">${esc(t.status)}</span></h3><div class="mu sm-t">${esc(t.category)} · ${esc(t.priority)} priority</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="timeline mb12">${(t.replies || []).map(r => `<div class="tl-item"><span class="tl-dot"></span><div><b>${esc(r.by)}</b> <span class="tag">${esc(r.role)}</span> <span class="mu xs-t">${esc(r.at)}</span><div class="mt8">${esc(r.text)}</div></div></div>`).join('')}</div>
    <label class="lb">Reply<textarea id="tkr_txt" placeholder="Write a response..."></textarea></label>
    <div class="mft">
      ${canRes && t.status !== 'Resolved' ? `<button class="b ok sm" id="tkr_res">Reply & Resolve</button>` : ''}
      ${canReopen && t.status === 'Resolved' ? `<button class="b warn sm" id="tkr_reopen">Reopen Ticket</button>` : ''}
      <button class="b g" onclick="closeM()">Close</button>
      <button class="b pri" id="tkr_send">Send Reply</button>
    </div>`);
  const pushReply = txt => { if (!txt) return; t.replies.push({ by: currentActorName(), role: currentRoleLabel(), text: txt, at: nowStamp() }); };
  m.querySelector('#tkr_send').onclick = () => { const txt = m.querySelector('#tkr_txt').value.trim(); if (!txt) return; pushReply(txt); if (t.status === 'Open' && canRes) t.status = 'In Progress'; saveDB(); m.remove(); render(); };
  m.querySelector('#tkr_res')?.addEventListener('click', () => { const txt = m.querySelector('#tkr_txt').value.trim(); if (txt) pushReply(txt); t.status = 'Resolved'; addCoAudit(co, 'Ticket Resolved', t.subject); saveDB(); m.remove(); toast('Ticket resolved', 'ok'); render(); });
  m.querySelector('#tkr_reopen')?.addEventListener('click', () => { const txt = m.querySelector('#tkr_txt').value.trim(); if (txt) pushReply(txt); t.status = 'Open'; addCoAudit(co, 'Ticket Reopened', t.subject); saveDB(); m.remove(); toast('Ticket reopened', 'ok'); render(); });
}

function openNewAnnModal() {
  const co = curCo();
  const m = modal(`<div class="mhd"><h3>Post Company Announcement</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg full">
      <label class="lb">Title *<input id="an_t"></label>
      <label class="lb">Message *<textarea id="an_b"></textarea></label>
      <label class="perm-item"><input type="checkbox" id="an_pin"><span>Pin announcement to top</span></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="an_ok">Post</button></div>`);
  m.querySelector('#an_ok').onclick = () => {
    const t = m.querySelector('#an_t').value.trim(), b = m.querySelector('#an_b').value.trim();
    if (!t || !b) { toast('Title and message required', 'err'); return; }
    co.announcements.unshift({ id: uid('an'), title: t, body: b, pinned: !!m.querySelector('#an_pin').checked, date: todayLocal(), by: currentActorName() });
    addCoAudit(co, 'Announcement Posted', t);
    saveDB(); m.remove(); toast('Announcement posted', 'ok'); render();
  };
}

function deleteAnnouncement(i) {
  const co = curCo(); const a = co?.announcements?.[i]; if (!a) return;
  confirmDlg('Delete Notice', `Remove announcement "${a.title}"?`, () => {
    co.announcements.splice(i, 1);
    addCoAudit(co, 'Announcement Deleted', a.title);
    saveDB(); toast('Notice removed', 'ok'); render();
  });
}

/* === REPORTS & EXPORTS === */
function repV() {
  const co = curCo(); if (!co) return '';
  const canSal = canPerm('viewSal', co) || isSA();
  const canLoans = typeof canManageLoans === 'function' ? canManageLoans(co) : isSA();
  const totalEver = co.emps.length;
  const exitedCount = co.emps.filter(e => e.status === 'Exited').length;
  const activeCount = totalEver - exitedCount;
  const attrRate = totalEver ? Math.round((exitedCount / totalEver) * 1000) / 10 : 0;
  const monthlyBurn = canSal ? co.emps.filter(e => e.status !== 'Exited').reduce((s, e) => s + (calcEmployeePayroll(co, e, payMonth).gross || 0), 0) : 0;

  const reports = [
    ['Employee Master Directory', 'All employees, IDs, departments, KYC, shifts, bank & statutory fields', () => csvDownload(`${co.prefix}-employees.csv`, ['Code', 'Name', 'Email', 'Department', 'SubDept', 'Designation', 'Role', 'Type', 'Location', 'Shift', 'DOJ', 'NoticeDays', 'Status', 'Basic', 'Bank', 'IFSC', 'PAN', 'UAN'], co.emps.map(e => [e.code, e.name, e.email, empDeptName(co, e), empSubDeptName(co, e), e.des, e.role, e.employmentType || 'Full-Time', e.workLocation || '', getShift(co, e.shiftId)?.code, e.doj, e.noticePeriodDays ?? 30, e.status, canSal ? e.salary?.basic : '', canSal ? e.bank : '', canSal ? e.ifsc : '', e.pan, e.uan]))],
    ['Pre-Joining & Onboarding Pipeline', 'Candidate offers, joining dates, stage status & converted Employee IDs', exportOnboardingCSV],
    ['Attrition & Headcount Analysis', 'Department-wise active, exited headcount & attrition percentage', () => {
      const rows = co.depts.filter(d => !d.archived).map(d => {
        const all = co.emps.filter(e => e.deptId === d.id);
        const ex = all.filter(e => e.status === 'Exited').length;
        return [d.code, d.name, all.length - ex, ex, all.length, all.length ? ((ex / all.length) * 100).toFixed(1) + '%' : '0%'];
      });
      csvDownload(`${co.prefix}-attrition-${todayLocal()}.csv`, ['DeptCode', 'Department', 'Active', 'Exited', 'Total', 'AttritionRate'], rows);
    }],
    [`Attendance Muster (${attMonth})`, 'Monthly present, WFH, OD, half-days, leave, LOP & late counts', exportAttMusterCsv],
    ['Shift Roster & Codes', 'Configured shift codes and each employee assigned default shift', () => csvDownload(`${co.prefix}-shift-roster.csv`, ['Code', 'Name', 'Department', 'ShiftCode', 'ShiftName', 'Timings', 'WeeklyOff'], co.emps.map(e => { const sh = getShift(co, e.shiftId); return [e.code, e.name, empDeptName(co, e), sh.code, sh.name, `${sh.start}-${sh.end}`, (e.wo || sh.wo || [0]).map(d => DAYS_SHORT[d]).join('/')]; }))],
    ['Leave Balances Ledger', 'Opening, accrued, adjusted, used, pending and available balances', () => { const ps = co.leavePolicies.filter(p => p.code !== 'LOP'); const hdr = ['Code', 'Name', 'Dept', ...ps.flatMap(p => [`${p.code}_Avail`, `${p.code}_Used`])]; csvDownload(`${co.prefix}-leave-balances.csv`, hdr, co.emps.map(e => [e.code, e.name, empDeptName(co, e), ...ps.flatMap(p => { const b = getLeaveBalanceObj(co, e.id, p.code); return [b.available, b.used]; })])); }],
    ['Timesheets & Billable Hours', 'Logged daily hours, projects, billable flag & approval status', exportTimesheetsCSV],
    ...(canSal ? [
      [`Payroll Register (${payMonth})`, 'Complete earnings, statutory deductions, net pay & CTC register', () => exportPayrollRegisterCsv(co.id, payMonth)],
      [`Department Costing (${payMonth})`, 'Department-wise monthly Gross, Employer PF/ESIC & Net payout', () => {
        const rows = co.depts.filter(d => !d.archived).map(d => {
          const emps = co.emps.filter(e => e.deptId === d.id && e.status !== 'Exited');
          const tot = emps.reduce((a, e) => { const c = calcEmployeePayroll(co, e, payMonth); return { g: a.g + c.gross, n: a.n + c.net, ctc: a.ctc + c.monthlyCtc }; }, { g: 0, n: 0, ctc: 0 });
          return [d.code, d.name, emps.length, tot.g, tot.n, tot.ctc];
        });
        csvDownload(`${co.prefix}-dept-costing-${payMonth}.csv`, ['DeptCode', 'Department', 'Headcount', 'TotalGross', 'TotalNet', 'TotalCTC'], rows);
      }],
      [`Statutory Compliance ECR (${payMonth})`, 'EPF (EPS 8.33% / EPF 3.67%), ESIC, PT & TDS register', () => exportStatutoryCSV(co.id, payMonth)],
      ['Tax Declarations (TDS)', 'Old vs New regime tax estimates & monthly TDS deductions', exportTaxDeclCSV],
      [`Bank Payout NEFT (${payMonth})`, 'Beneficiary bank account, IFSC and net transfer amounts', () => exportNeftPayoutCsv(co.id, payMonth)]
    ] : []),
    ['Reimbursement Claims', 'All submitted, approved, rejected & reimbursed claims', () => csvDownload(`${co.prefix}-expenses.csv`, ['ID', 'Employee', 'Date', 'Category', 'BillNo', 'Amount', 'Status', 'PaidMonth', 'Note'], co.expenses.map(x => [x.id, getEmp(co, x.empId)?.code || '', x.date, x.category, x.billNo, x.amount, x.status, x.paidMonth || '', x.note]))],
    ...(canLoans ? [['Staff Loans Register', 'Loan applications, sanctioned limits, disbursements & EMI balances', () => exportLoansCsv(co.id)]] : []),
    ['Employee Document Vault', 'KYC documents, categories, verification status & expiry dates', exportDocsCSV],
    ['Asset Register', 'Company hardware, asset tags, serial numbers, warranty & assignees', exportAssetsCSV],
    ['Performance Appraisals', 'Goal cycles, self ratings, manager ratings & recommendations', exportPerfCSV],
    ['LMS Training Completions', 'Course enrollments, assessment quiz scores & completion dates', exportLmsCSV],
    ['Separation & FnF Register', 'Resignations, notice periods, clearance status & net FnF settlements', exportExitsCSV],
    ['Audit Trail', 'Timestamped security, payroll, leave & employee change log', () => csvDownload(`${co.prefix}-audit.csv`, ['Time', 'Actor', 'Role', 'Action', 'Detail'], co.audit.map(a => [a.t, a.by, a.role, a.action, a.detail]))]
  ];
  window._repFns = reports.map(r => r[2]);
  return `<div class="top"><div><h2>Reports &amp; Exports</h2><div class="sub">Role-gated MIS dashboards, attrition analytics &amp; CSV exports for compliance and audits</div></div></div>
  <div class="stat-grid">
    <div class="stat"><div class="sl">Active Headcount</div><div class="sv">${activeCount}</div></div>
    <div class="stat"><div class="sl">Exited Staff</div><div class="sv">${exitedCount}</div></div>
    <div class="stat"><div class="sl">Attrition Rate</div><div class="sv ${attrRate > 15 ? 'warn-t' : ''}">${attrRate}%</div></div>
    ${canSal ? `<div class="stat"><div class="sl">Monthly Gross Cost</div><div class="sv">${inr(monthlyBurn)}</div></div>` : `<div class="stat"><div class="sl">Open Reports</div><div class="sv">${reports.length}</div></div>`}
  </div>
  <div class="grid-2">${reports.map((r, i) => `<div class="card row sp"><div><b>${esc(r[0])}</b><div class="mu sm-t mt8">${esc(r[1])}</div></div><button class="b pri sm" onclick="window._repFns[${i}]()">${ic('dl')} CSV</button></div>`).join('')}</div>`;
}

/* === COMPANY SETTINGS === */
function coV() {
  const co = curCo(); if (!co) return '';
  return `<div class="top"><div><h2>Company Settings</h2><div class="sub">Legal profile, statutory IDs, branding logo, Employee ID pattern & default password</div></div></div>
  ${companySettingsFormHtml(co, canPerm('editCompany', co) || isSA())}`;
}

function companySettingsFormHtml(co, canEdit = false) {
  const ro = canEdit ? '' : 'readonly';
  return `<div class="card">
    <div class="card-hd">
      <div class="row" style="gap:10px">${co.logo ? `<img src="${co.logo}" style="width:42px;height:42px;object-fit:contain;border-radius:8px;border:1px solid var(--bd);background:#fff;padding:2px">` : av(co.name)}<h3>${esc(co.name)} — Profile & Statutory Details</h3></div>
      ${canEdit ? `<button class="b pri sm" onclick="saveCompanyProfile('${co.id}')">Save Company Details</button>` : ''}
    </div>
    <div class="fg">
      <label class="lb">Display Name *<input id="cs_name" value="${esc(co.name)}" ${ro}></label>
      <label class="lb">Legal Entity Name *<input id="cs_legal" value="${esc(co.legal)}" ${ro}></label>
      <label class="lb">Industry<input id="cs_ind" value="${esc(co.industry)}" ${ro}></label>
      <label class="lb">Employee ID Prefix *<input id="cs_pref" value="${esc(co.prefix)}" ${ro} style="text-transform:uppercase"></label>
      <label class="lb">ID Pattern${canEdit ? ` <select style="margin-bottom:6px" onchange="document.getElementById('cs_pat').value=this.value">${EMP_ID_PRESETS.map(([pat, lbl]) => `<option value="${esc(pat)}" ${co.settings.idPattern === pat ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}</select>` : ''}<input id="cs_pat" value="${esc(co.settings.idPattern)}" ${ro}><span class="hint">Shortest default: {PREFIX}{SEQ} (e.g. ${esc(formatEmpId(co.settings.idPattern, co.prefix, 1))}, ${esc(formatEmpId(co.settings.idPattern, co.prefix, 2))}). Tokens: {PREFIX}, {SEQ}, {SEQ2}, {SEQ3}, {YY}</span></label>
      <label class="lb">Email Domain<input id="cs_dom" value="${esc(co.domain)}" ${ro}></label>
      <label class="lb">Company Email<input id="cs_em" value="${esc(co.email)}" ${ro}></label>
      <label class="lb">Phone<input id="cs_ph" value="${esc(co.phone)}" ${ro}></label>
      <label class="lb">Mobile<input id="cs_mb" value="${esc(co.mobile)}" ${ro}></label>
      <label class="lb">Default Temp Password<input id="cs_dpw" value="${esc(co.settings.defaultPw)}" ${ro}></label>
      <label class="lb span2">Registered Address<input id="cs_ad" value="${esc(co.addr)}" ${ro}></label>
      <label class="lb">City<input id="cs_ci" value="${esc(co.city)}" ${ro}></label>
      <label class="lb">State<input id="cs_st" value="${esc(co.state)}" ${ro}></label>
      <label class="lb">PIN Code<input id="cs_pin" value="${esc(co.pin)}" ${ro}></label>
      <label class="lb">Country<input id="cs_cnt" value="${esc(co.country || 'India')}" ${ro}></label>
      <label class="lb">GSTIN<input id="cs_gst" value="${esc(co.gstin)}" ${ro}></label>
      <label class="lb">CIN<input id="cs_cin" value="${esc(co.cin)}" ${ro}></label>
      <label class="lb">PAN<input id="cs_pan" value="${esc(co.pan)}" ${ro}></label>
      <label class="lb">TAN<input id="cs_tan" value="${esc(co.tan)}" ${ro}></label>
      <label class="lb">PF Code<input id="cs_pf" value="${esc(co.pfCode)}" ${ro}></label>
      <label class="lb">ESIC Code<input id="cs_esic" value="${esc(co.esicCode)}" ${ro}></label>
      <label class="lb">Attendance Capture Mode<select id="cs_attmode" ${canEdit ? '' : 'disabled'}>
        <option value="biometric_with_manual" ${(co.settings.attMode || 'biometric_with_manual') === 'biometric_with_manual' || co.settings.attMode === 'biometric_temp_manual' ? 'selected' : ''}>Office Biometric + Manual Punch Fallback</option>
        <option value="biometric_only" ${co.settings.attMode === 'biometric_only' ? 'selected' : ''}>Biometric Device Only (Disable Mobile Punch)</option>
        <option value="manual_allowed" ${co.settings.attMode === 'manual_allowed' ? 'selected' : ''}>Web / Mobile Manual Punch Allowed</option>
      </select></label>
      <label class="lb">Attendance Notice Note<input id="cs_bionote" value="${esc(co.settings.biometricDeviceNote || '')}" placeholder="e.g. If not recorded on biometric, use Manual Punch or Bulk Entry" ${ro}></label>
    </div>
    <div class="brand-upload-grid">
      <div class="brand-upload-box">
        <div>
          <b class="sm-t">Company Logo (Fixed PNG · 320 &times; 120 px)</b>
          <div class="mu xs-t">Any PNG/JPG/WebP/SVG is auto-fitted to a crisp 320&times;120 transparent PNG for payslips &amp; headers.</div>
        </div>
        <div class="brand-preview-frame logo-box">${co.logo ? `<img src="${co.logo}" alt="${esc(co.name)} logo">` : '320 × 120 PNG'}</div>
        ${canEdit ? `<div class="row">
          <label class="b pri sm">${ic('up')} Upload Logo PNG<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" style="display:none" onchange="uploadCoLogo('${co.id}',this)"></label>
          ${co.logo ? `<button type="button" class="b bad-g sm" onclick="removeCoLogo('${co.id}')">${ic('trash')} Remove</button>` : ''}
        </div>` : ''}
      </div>
      <div class="brand-upload-box">
        <div>
          <b class="sm-t">Authorised Signature (Optional PNG · 260 &times; 80 px)</b>
          <div class="mu xs-t">Leave empty for a blank manual signing box on printed payslips, or upload a scanned signature PNG.</div>
        </div>
        <div class="brand-preview-frame sig-box">${co.signatureImg ? `<img src="${co.signatureImg}" alt="Authorised signature">` : 'Blank / Manual Sign'}</div>
        ${canEdit ? `<div class="row">
          <label class="b g sm">${ic('up')} Upload Signature PNG<input type="file" accept="image/png,image/jpeg,image/webp" style="display:none" onchange="uploadCoSig('${co.id}',this)"></label>
          ${co.signatureImg ? `<button type="button" class="b bad-g sm" onclick="removeCoSig('${co.id}')">${ic('trash')} Remove</button>` : ''}
        </div>` : ''}
      </div>
      <div class="brand-upload-box" style="grid-column:1/-1">
        <div>
          <b class="sm-t">Background Watermark Logo (Transparent PNG Auto-Fit · Workspace &amp; A4 Documents)</b>
          <div class="mu xs-t">Upload any PNG/JPG logo (white background is auto-removed cleanly) to render subtly behind the company workspace, A4 payslips &amp; formal HR letters.</div>
        </div>
        <div class="wm-settings-row">
          <div class="brand-preview-frame wm-box">${(co.watermarkImg || co.logo) ? `<img src="${co.watermarkImg || co.logo}" alt="Watermark preview" id="wm_prev_img" style="opacity:${Math.min(0.45, Math.max(0.08, (Number(co.settings.watermarkOpacity) || 6) / 100 * 3)).toFixed(2)}">` : 'No Watermark Set'}</div>
          <div class="wm-controls">
            ${canEdit ? `<div class="row">
              <label class="b pri sm">${ic('up')} Upload Watermark<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" style="display:none" onchange="uploadCoWatermark('${co.id}',this)"></label>
              ${co.logo && co.watermarkImg !== co.logo ? `<button type="button" class="b g sm" onclick="useLogoAsWatermark('${co.id}')">Use Company Logo</button>` : ''}
              ${co.watermarkImg ? `<button type="button" class="b bad-g sm" onclick="removeCoWatermark('${co.id}')">${ic('trash')} Remove</button>` : ''}
            </div>
            <label class="chk-box mt8"><input type="checkbox" id="cs_bgwm" ${co.settings.bgWatermark ? 'checked' : ''}><span>Show watermark in portal workspace background</span></label>
            <label class="chk-box"><input type="checkbox" id="cs_docwm" ${co.settings.docWatermark !== false ? 'checked' : ''}><span>Show watermark on printed A4 payslips &amp; HR letters</span></label>
            <label class="lb mt8" style="max-width:280px">Watermark Opacity: <b id="cs_wmop_val" class="mono">${Math.min(18, Math.max(3, Number(co.settings.watermarkOpacity) || 6))}%</b>
              <input type="range" id="cs_wmop" min="3" max="18" step="1" value="${Math.min(18, Math.max(3, Number(co.settings.watermarkOpacity) || 6))}" oninput="updateWmOpacityPreview(this.value)">
            </label>` : `<div class="mu sm-t">Portal background: <b>${co.settings.bgWatermark ? 'Enabled' : 'Off'}</b> · A4 documents: <b>${co.settings.docWatermark !== false ? 'Enabled' : 'Off'}</b> · Opacity: <b>${Number(co.settings.watermarkOpacity) || 6}%</b></div>`}
          </div>
        </div>
      </div>
    </div>
    ${canEdit ? `<label class="perm-item mt12"><input type="checkbox" id="cs_fpw" ${co.settings.forcePwChange ? 'checked' : ''}><span>Force password change on first login for newly created accounts</span></label>` : ''}
  </div>
  ${typeof feedAdminSettingsHtml === 'function' ? feedAdminSettingsHtml(co) : ''}
  ${typeof verifiedBadgeAdminSettingsHtml === 'function' ? verifiedBadgeAdminSettingsHtml(co) : ''}`;
}

function uploadCoLogo(coId, inp) {
  const co = getCo(coId); const f = inp.files?.[0]; if (!co || !f) return;
  resizeImageToFixedPng(f, LOGO_FIXED_W, LOGO_FIXED_H, dataUrl => {
    co.logo = dataUrl;
    addCoAudit(co, 'Logo Updated', `${f.name} (standardized to ${LOGO_FIXED_W}×${LOGO_FIXED_H} PNG)`);
    saveDB(); toast(`Logo saved as fixed ${LOGO_FIXED_W}×${LOGO_FIXED_H} PNG`, 'ok'); render();
  });
}
function removeCoLogo(coId) {
  const co = getCo(coId); if (!co) return;
  co.logo = ''; addCoAudit(co, 'Logo Removed', co.name); saveDB(); toast('Logo removed', 'ok'); render();
}
function uploadCoWatermark(coId, inp) {
  const co = getCo(coId); const f = inp.files?.[0]; if (!co || !f) return;
  prepareWatermarkPng(f, WM_MAX_W, WM_MAX_H, (dataUrl, meta) => {
    co.watermarkImg = dataUrl;
    co.settings.bgWatermark = true;
    co.settings.docWatermark = true;
    addCoAudit(co, 'Watermark Updated', `${f.name} (transparent ${meta.width}×${meta.height} PNG)`);
    saveDB(); toast('Background watermark enabled & saved', 'ok'); render();
  });
}
function useLogoAsWatermark(coId) {
  const co = getCo(coId); if (!co || !co.logo) return;
  co.watermarkImg = co.logo;
  co.settings.bgWatermark = true;
  co.settings.docWatermark = true;
  addCoAudit(co, 'Watermark Enabled', 'Reused company logo as background watermark');
  saveDB(); toast('Company logo enabled as background watermark', 'ok'); render();
}
function removeCoWatermark(coId) {
  const co = getCo(coId); if (!co) return;
  co.watermarkImg = '';
  co.settings.bgWatermark = false;
  addCoAudit(co, 'Watermark Removed', co.name);
  saveDB(); toast('Background watermark removed', 'ok'); render();
}
function updateWmOpacityPreview(val) {
  const lbl = document.getElementById('cs_wmop_val');
  if (lbl) lbl.textContent = val + '%';
  const prev = document.getElementById('wm_prev_img');
  if (prev) prev.style.opacity = Math.min(0.45, Math.max(0.08, Number(val) / 100 * 3)).toFixed(2);
  const bg = document.querySelector('.workspace-wm');
  if (bg) bg.style.opacity = (Number(val) / 100).toFixed(2);
}
function uploadCoSig(coId, inp) {
  const co = getCo(coId); const f = inp.files?.[0]; if (!co || !f) return;
  resizeImageToFixedPng(f, SIG_FIXED_W, SIG_FIXED_H, dataUrl => {
    co.signatureImg = dataUrl;
    addCoAudit(co, 'Signature Updated', `${f.name} (standardized to ${SIG_FIXED_W}×${SIG_FIXED_H} PNG)`);
    saveDB(); toast(`Signature saved as fixed ${SIG_FIXED_W}×${SIG_FIXED_H} PNG`, 'ok'); render();
  });
}
function removeCoSig(coId) {
  const co = getCo(coId); if (!co) return;
  co.signatureImg = ''; addCoAudit(co, 'Signature Removed', co.name); saveDB(); toast('Signature removed', 'ok'); render();
}

function saveCompanyProfile(coId) {
  const co = getCo(coId); if (!co) return;
  const g = id => (document.getElementById(id)?.value || '').trim();
  const dpw = g('cs_dpw');
  if (!g('cs_name') || !g('cs_pref')) { toast('Company name and prefix required', 'err'); return; }
  const minL = minPwLen();
  if (dpw.length < minL) { toast(`Default password must be at least ${minL} characters`, 'err'); return; }
  Object.assign(co, {
    name: g('cs_name'), legal: g('cs_legal') || g('cs_name'), industry: g('cs_ind'),
    prefix: g('cs_pref').toUpperCase().replace(/[^A-Z0-9]/g, ''),
    domain: g('cs_dom').toLowerCase(), email: g('cs_em'), phone: g('cs_ph'), mobile: g('cs_mb'),
    addr: g('cs_ad'), city: g('cs_ci'), state: g('cs_st'), pin: g('cs_pin'), country: g('cs_cnt') || 'India',
    gstin: g('cs_gst').toUpperCase(), cin: g('cs_cin').toUpperCase(), pan: g('cs_pan').toUpperCase(),
    tan: g('cs_tan').toUpperCase(), pfCode: g('cs_pf'), esicCode: g('cs_esic')
  });
  co.settings.idPattern = g('cs_pat') || '{PREFIX}{SEQ}';
  co.settings.defaultPw = dpw;
  co.settings.forcePwChange = !!document.getElementById('cs_fpw')?.checked;
  const bgCb = document.getElementById('cs_bgwm');
  if (bgCb) co.settings.bgWatermark = !!bgCb.checked;
  const docCb = document.getElementById('cs_docwm');
  if (docCb) co.settings.docWatermark = !!docCb.checked;
  const opEl = document.getElementById('cs_wmop');
  if (opEl) co.settings.watermarkOpacity = Math.min(18, Math.max(3, Number(opEl.value) || 6));
  const amEl = document.getElementById('cs_attmode');
  if (amEl) co.settings.attMode = amEl.value;
  const bnEl = document.getElementById('cs_bionote');
  if (bnEl) co.settings.biometricDeviceNote = bnEl.value.trim();
  addCoAudit(co, 'Company Profile Updated', co.name);
  saveDB(); toast('Company settings saved', 'ok'); render();
}

/* === COMPANY AUDIT LOG === */
let coAuditQ = '';
function logV() {
  const co = curCo(); if (!co) return '';
  const q = coAuditQ.toLowerCase();
  const rows = co.audit.filter(a => !q || (a.action + a.detail + a.by + a.role).toLowerCase().includes(q));
  return `<div class="top">
    <div><h2>Company Audit Log</h2><div class="sub">Every employee, attendance, leave, approval, payroll & security action</div></div>
    <button class="b g" onclick="csvDownload('${co.prefix}-audit.csv',['Time','Actor','Role','Action','Detail'],curCo().audit.map(a=>[a.t,a.by,a.role,a.action,a.detail]))">${ic('dl')} Export CSV</button>
  </div>
  <div class="row mb12"><input id="co_audit_q_inp" style="min-width:250px" placeholder="Search logs..." value="${esc(coAuditQ)}" oninput="coAuditQ=this.value;renderKeepFocus('co_audit_q_inp')"></div>
  <div class="card flush"><div class="tw"><table>
    <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Detail</th></tr></thead>
    <tbody>${rows.map(a => `<tr><td class="xs-t">${esc(a.t)}</td><td>${esc(a.by)}</td><td><span class="tag">${esc(a.role)}</span></td><td><b>${esc(a.action)}</b></td><td class="wrap">${esc(a.detail)}</td></tr>`).join('') || '<tr><td colspan="5" class="mu">No matching entries.</td></tr>'}</tbody>
  </table></div></div>`;
}

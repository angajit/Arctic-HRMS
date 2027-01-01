/* ===== Arctic HRMS — Departments, Sub-Departments, GM & Upper Authority Hierarchy ===== */
'use strict';

let orgSubTab = 'depts';

function orgV() {
  const co = curCo();
  if (!co) return '';
  const canEdit = canPerm('editOrg', co);
  return `<div class="top">
    <div><h2>Organization Chart</h2><div class="sub">Departments, sub-departments, General Managers, branches/geofence, grades &amp; lifecycle events</div></div>
    ${canEdit ? `<button class="b pri" onclick="openDeptModal('${co.id}')">${ic('plus')} Add Department</button>` : ''}
  </div>
  <div class="subtabs">
    <button class="${orgSubTab === 'depts' ? 'on' : ''}" onclick="orgSubTab='depts';render()">${ic('co')} Departments &amp; Sub-Depts</button>
    <button class="${orgSubTab === 'tree' ? 'on' : ''}" onclick="orgSubTab='tree';render()">${ic('org')} Reporting Org Chart</button>
    <button class="${orgSubTab === 'meta' ? 'on' : ''}" onclick="orgSubTab='meta';render()">${ic('mapPin')} Branches, Grades &amp; Events</button>
  </div>
  ${orgSubTab === 'tree' ? orgTreeHtml(co) : orgSubTab === 'meta' ? branchesGradesHtml(co, canEdit) : orgContentHtml(co, canEdit)}`;
}

function orgContentHtml(co, canEdit = true) {
  const activeDepts = co.depts.filter(d => !d.archived);
  const archDepts = co.depts.filter(d => d.archived);
  return `
  <div class="card sec">
    <div class="card-hd">
      <div><h3>Departments (${activeDepts.length})</h3><div class="mu sm-t">Assign a General Manager (GM) per department and specify the Upper Authority the GM reports to. Tap any staff count to inspect employees.</div></div>
      ${canEdit ? `<button class="b pri sm" onclick="openDeptModal('${co.id}')">${ic('plus')} Add Department</button>` : ''}
    </div>
    ${activeDepts.length ? `<div style="display:grid;gap:12px">${activeDepts.map(d => {
      const gm = getEmp(co, d.gmId);
      const upper = getEmp(co, d.reportsToId);
      const dEmps = co.emps.filter(e => e.deptId === d.id && e.status !== 'Exited');
      const dLbl = `${dEmps.length} employee${dEmps.length === 1 ? '' : 's'}`;
      return `<div class="org-node gm">
        <div class="row sp" style="align-items:flex-start">
          <div>
            <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">
              <span class="code-tag">${esc(d.code)}</span>
              <b style="font-size:15.5px">${esc(d.name)}</b>
              <button type="button" class="org-cnt-btn" onclick="openDeptStaffModal('${co.id}','${d.id}')" title="View all employees in ${esc(d.name)}">${dLbl} &rsaquo;</button>
            </div>
            <div class="row mt8 sm-t" style="gap:14px;flex-wrap:wrap">
              <span><b>General Manager:</b> ${gm ? `<button type="button" class="org-link-btn" onclick="openEmpProfileModal('${co.id}','${gm.id}')">${esc(gm.name)}</button> <span class="mu">(${esc(gm.code)})</span>` : '<span class="mu">Unassigned</span>'}</span>
              <span><b>GM Reports To:</b> ${upper ? `<button type="button" class="org-link-btn" onclick="openEmpProfileModal('${co.id}','${upper.id}')">${esc(upper.name)}</button> <span class="mu">(${esc(upper.des || upper.role)})</span>` : '<span class="mu">Unassigned</span>'}</span>
            </div>
          </div>
          ${canEdit ? `<div class="row" style="gap:6px;flex-wrap:wrap">
            <button class="b g sm" onclick="openSubDeptModal('${co.id}','${d.id}')">${ic('plus')} Sub-Dept</button>
            <button class="b g sm" onclick="openDeptModal('${co.id}','${d.id}')">${ic('edit')} Edit / Assign GM</button>
            <button class="b bad-g sm" onclick="archiveDept('${co.id}','${d.id}')">Archive</button>
          </div>` : ''}
        </div>
        ${d.subs.length ? `<div class="org-children">${d.subs.map(sd => {
          const lead = getEmp(co, sd.leadId);
          const sdCnt = dEmps.filter(e => e.subDeptId === sd.id).length;
          return `<div class="org-node sub">
            <div class="row sp" style="flex-wrap:wrap;gap:8px;align-items:center">
              <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
                <span class="code-tag" style="background:var(--ok-soft);color:var(--ok)">${esc(sd.code)}</span>
                <b>${esc(sd.name)}</b>
                <button type="button" class="org-cnt-btn" onclick="openDeptStaffModal('${co.id}','${d.id}','${sd.id}')" title="View staff in ${esc(sd.name)}">${sdCnt} staff &rsaquo;</button>
                <span class="mu sm-t">Lead: ${lead ? `<button type="button" class="org-link-btn" onclick="openEmpProfileModal('${co.id}','${lead.id}')">${esc(lead.name)}</button>` : 'Unassigned'}</span>
              </div>
              ${canEdit ? `<div class="row" style="gap:6px">
                <button class="b g sm" onclick="openSubDeptModal('${co.id}','${d.id}','${sd.id}')">Edit</button>
                <button class="b bad-g sm" onclick="deleteSubDept('${co.id}','${d.id}','${sd.id}')">${ic('trash')}</button>
              </div>` : ''}
            </div>
          </div>`;
        }).join('')}</div>` : `<div class="mu sm-t mt8">No sub-departments yet.</div>`}
      </div>`;
    }).join('')}</div>` : `<div class="empty"><b>No departments created yet</b><p>Add departments, assign General Managers, and link who each GM reports to.</p></div>`}
  </div>
  ${archDepts.length ? `<div class="card">
    <div class="card-hd"><h3>Archived Departments (${archDepts.length})</h3></div>
    <div class="row">${archDepts.map(d => `<span class="tag">${esc(d.code)} · ${esc(d.name)} ${canEdit ? `<button class="b g sm" style="padding:2px 6px;margin-left:6px" onclick="restoreDept('${co.id}','${d.id}')">Restore</button>` : ''}</span>`).join('')}</div>
  </div>` : ''}`;
}

function orgTreeHtml(co) {
  const activeDepts = co.depts.filter(d => !d.archived);
  const upperIds = [...new Set(activeDepts.map(d => d.reportsToId).filter(Boolean))];
  const upperEmps = co.emps.filter(e => upperIds.includes(e.id) || e.role === 'Upper Authority');
  const uniqueUppers = [...new Map(upperEmps.map(e => [e.id, e])).values()];
  const assignedDeptIds = new Set();

  const deptCard = d => {
    const gm = getEmp(co, d.gmId);
    const emps = co.emps.filter(e => e.deptId === d.id && e.status !== 'Exited');
    return `<div class="org-node gm">
      <div class="row sp" style="flex-wrap:wrap;gap:6px">
        <div>
          <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
            <span class="code-tag">${esc(d.code)}</span> <b>${esc(d.name)}</b>
            <button type="button" class="org-cnt-btn" onclick="openDeptStaffModal('${co.id}','${d.id}')">${emps.length} staff &rsaquo;</button>
          </div>
          <div class="mu sm-t mt8">GM: <b>${gm ? `<button type="button" class="org-link-btn" onclick="openEmpProfileModal('${co.id}','${gm.id}')">${esc(gm.name)}</button> (${esc(gm.des || 'GM')})` : 'Unassigned'}</b></div>
        </div>
      </div>
      ${d.subs.length ? `<div class="org-children">${d.subs.map(sd => {
        const lead = getEmp(co, sd.leadId);
        const sEmps = emps.filter(e => e.subDeptId === sd.id);
        return `<div class="org-node sub">
          <div class="row sp" style="flex-wrap:wrap;gap:6px">
            <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
              <span class="code-tag" style="background:var(--ok-soft);color:var(--ok)">${esc(sd.code)}</span>
              <b>${esc(sd.name)}</b>
              <span class="mu sm-t">&middot; Lead: ${lead ? `<button type="button" class="org-link-btn" onclick="openEmpProfileModal('${co.id}','${lead.id}')">${esc(lead.name)}</button>` : 'Unassigned'}</span>
            </div>
            <button type="button" class="org-cnt-btn" onclick="openDeptStaffModal('${co.id}','${d.id}','${sd.id}')">${sEmps.length} staff &rsaquo;</button>
          </div>
          ${sEmps.length ? `<div class="row mt8" style="gap:6px;flex-wrap:wrap">${sEmps.slice(0, 12).map(e => `<button type="button" class="tag org-emp-chip" onclick="openEmpProfileModal('${co.id}','${e.id}')">${esc(e.name)} <span class="mu">(${esc(e.des)})</span></button>`).join('')}${sEmps.length > 12 ? `<button type="button" class="org-cnt-btn" onclick="openDeptStaffModal('${co.id}','${d.id}','${sd.id}')">+${sEmps.length - 12} more &rsaquo;</button>` : ''}</div>` : ''}
        </div>`;
      }).join('')}</div>` : ''}
    </div>`;
  };

  let html = `<div class="card"><div class="card-hd"><div><h3>Organization Hierarchy Tree</h3><div class="mu sm-t">Upper Authority &rarr; Department General Manager (GM) &rarr; Sub-Department Leads &rarr; Employees. Click any staff count or name to view details.</div></div></div><div class="org-tree">`;
  uniqueUppers.forEach(u => {
    const uDepts = activeDepts.filter(d => d.reportsToId === u.id);
    uDepts.forEach(d => assignedDeptIds.add(d.id));
    const uVer = typeof effectiveVerifiedTier === 'function' ? effectiveVerifiedTier(co, u) : '';
    html += `<div class="org-node upper">
      <div class="row sp" style="flex-wrap:wrap;gap:8px">
        <span class="nm">${av(u.name, '#4F46E5', u.photo)}<div><span class="name-ver"><b><button type="button" class="org-link-btn" onclick="openEmpProfileModal('${co.id}','${u.id}')">${esc(u.name)}</button></b>${typeof verifiedBadge === 'function' ? verifiedBadge(uVer) : ''}</span> <span class="code-tag">${esc(u.code)}</span><div class="mu sm-t">${esc(u.des)} · <span class="tag">Upper Authority (Above GM)</span></div></div></span>
        <span class="tag">${uDepts.length} dept${uDepts.length === 1 ? '' : 's'} reporting</span>
      </div>
      ${uDepts.length ? `<div class="org-children">${uDepts.map(deptCard).join('')}</div>` : `<div class="mu sm-t mt8">No departments assigned to report here yet.</div>`}
    </div>`;
  });

  const orphanDepts = activeDepts.filter(d => !assignedDeptIds.has(d.id));
  if (orphanDepts.length) {
    html += `<div class="org-node"><div class="mu sm-t mb12"><b>Departments without an assigned Upper Authority above GM</b></div><div class="org-tree">${orphanDepts.map(deptCard).join('')}</div></div>`;
  }
  if (!uniqueUppers.length && !activeDepts.length) {
    html += `<div class="empty"><b>Org chart is empty</b><p>Add departments and assign employees as General Managers and Upper Authorities.</p></div>`;
  }
  html += `</div></div>`;
  return html;
}

function openDeptStaffModal(coId, deptId, subId = null) {
  const co = getCo(coId);
  const d = getDept(co, deptId);
  if (!co || !d) return;
  const sd = subId ? (d.subs || []).find(x => x.id === subId) : null;
  const gm = getEmp(co, d.gmId);
  const lead = sd?.leadId ? getEmp(co, sd.leadId) : null;
  const list = (co.emps || []).filter(e =>
    e.status !== 'Exited' &&
    e.deptId === d.id &&
    (!sd || e.subDeptId === sd.id)
  );
  // Sort: GM first, Sub-dept Lead next, Managers next, then alphabetical
  const rank = e => {
    if (gm && e.id === gm.id) return 0;
    if (lead && e.id === lead.id) return 1;
    if (e.role === 'Upper Authority') return 0;
    if (e.role === 'General Manager') return 2;
    if (['Manager', 'HR Admin', 'Finance / Payroll Admin'].includes(e.role)) return 3;
    return 4;
  };
  list.sort((a, b) => rank(a) - rank(b) || String(a.name || '').localeCompare(String(b.name || '')));

  const title = sd ? `${sd.name}` : d.name;
  const code = sd ? `${d.code} / ${sd.code}` : d.code;
  const metaLine = sd
    ? `Department: <b>${esc(d.name)}</b> &middot; Lead: <b>${lead ? esc(lead.name) : 'Unassigned'}</b>`
    : `GM: <b>${gm ? esc(gm.name) : 'Unassigned'}</b> &middot; ${d.subs.length} sub-dept${d.subs.length === 1 ? '' : 's'}`;

  const renderRows = q => {
    const ql = String(q || '').trim().toLowerCase();
    const filtered = ql ? list.filter(e => {
      const sh = getShift(co, e.shiftId);
      const mgr = getEmp(co, e.mgrId);
      return `${e.name} ${e.code} ${e.des || ''} ${e.role || ''} ${e.email || ''} ${e.phone || ''} ${sh?.code || ''} ${mgr?.name || ''}`.toLowerCase().includes(ql);
    }) : list;
    if (!filtered.length) {
      return `<div class="empty" style="padding:28px 12px"><b>No employees found</b><p>${list.length ? 'Try a different search keyword.' : 'No active employees are assigned here yet.'}</p></div>`;
    }
    return filtered.map(e => {
      const mgr = getEmp(co, e.mgrId);
      const sh = getShift(co, e.shiftId);
      const isGm = gm && e.id === gm.id;
      const isLead = lead && e.id === lead.id;
      const vTier = typeof effectiveVerifiedTier === 'function' ? effectiveVerifiedTier(co, e) : '';
      const subName = !sd && e.subDeptId ? ((d.subs || []).find(x => x.id === e.subDeptId)?.name || '') : '';
      return `<div class="org-staff-row" onclick="closeM();openEmpProfileModal('${co.id}','${e.id}')">
        <div class="org-staff-l">
          ${av(e.name, null, e.photo)}
          <div style="min-width:0;flex:1">
            <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
              <span class="name-ver"><b>${esc(e.name)}</b>${typeof verifiedBadge === 'function' ? verifiedBadge(vTier) : ''}</span>
              <span class="code-tag">${esc(e.code)}</span>
              ${isGm ? '<span class="pill ok">GM</span>' : isLead ? '<span class="pill info">Lead</span>' : ''}
              <span class="pill ${e.banned ? 'Banned' : e.frozen ? 'Frozen' : e.status}">${e.banned ? 'Suspended' : e.frozen ? 'Held' : esc(e.status)}</span>
            </div>
            <div class="sm-t" style="color:var(--tx-2);margin-top:2px">${esc(e.des || e.role)} &middot; <span class="mu">${esc(e.role)}</span>${subName ? ` &middot; <span class="mu">${esc(subName)}</span>` : ''}</div>
            <div class="xs-t mu" style="margin-top:2px">
              ${sh ? `Shift: <b>${esc(sh.code)}</b> &middot; ` : ''}Reports to: <b>${mgr ? esc(mgr.name) : '—'}</b>
              ${e.phone ? ` &middot; ${esc(e.phone)}` : ''}
            </div>
            ${e.email ? `<div class="xs-t mu">${esc(e.email)}</div>` : ''}
          </div>
        </div>
        <button type="button" class="b g sm" style="flex-shrink:0" onclick="event.stopPropagation();closeM();openEmpProfileModal('${co.id}','${e.id}')">Details &rsaquo;</button>
      </div>`;
    }).join('');
  };

  const m = modal(`<div class="mhd">
    <div>
      <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><span class="code-tag">${esc(code)}</span><h3 style="margin:0">${esc(title)}</h3><span class="tag">${list.length} employee${list.length === 1 ? '' : 's'}</span></div>
      <div class="mu sm-t" style="margin-top:4px">${metaLine}</div>
    </div>
    <button class="mclose" onclick="closeM()">${ic('close')}</button>
  </div>
  ${list.length > 4 ? `<div class="mb12"><input id="org_st_q" placeholder="Search name, ID, designation, shift, phone, email..." style="width:100%"></div>` : ''}
  <div class="org-staff-list" id="org_st_list">${renderRows('')}</div>
  <div class="mft" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
    <button type="button" class="b g sm" onclick="closeM();empDeptFilter='${d.id}';empRoleFilter='All';empStatusFilter='Active';go('emp')">${ic('emp')} Open in Directory</button>
    <button type="button" class="b pri sm" onclick="closeM()">Close</button>
  </div>`, 'lg');

  const qInp = m.querySelector('#org_st_q');
  const listEl = m.querySelector('#org_st_list');
  if (qInp && listEl) {
    qInp.addEventListener('input', () => { listEl.innerHTML = renderRows(qInp.value); });
  }
}

function openDeptModal(coId, deptId = null) {
  const co = getCo(coId); if (!co) return;
  const d = deptId ? getDept(co, deptId) : null;
  const empOpts = `<option value="">— Unassigned —</option>` + co.emps.filter(e => e.status !== 'Exited').map(e => `<option value="${e.id}">${esc(e.name)} (${esc(e.code)} · ${esc(e.role)})</option>`).join('');

  const m = modal(`<div class="mhd"><h3>${d ? 'Edit Department & Hierarchy' : 'Add Department'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Department Name *<input id="dp_n" value="${esc(d?.name || '')}" placeholder="e.g. Operations"></label>
      <label class="lb">Department Code *<input id="dp_c" value="${esc(d?.code || '')}" placeholder="e.g. OPS" style="text-transform:uppercase"></label>
      <label class="lb">General Manager (GM) of Department<select id="dp_gm">${empOpts}</select><span class="hint">GM automatically gets visibility & approval scope for this department.</span></label>
      <label class="lb">GM Reports To (Upper Authority)<select id="dp_up">${empOpts}</select><span class="hint">Executive / Director / VP above the GM for escalations & approvals.</span></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="dp_ok">${d ? 'Save Changes' : 'Create Department'}</button></div>`);
  if (d?.gmId) m.querySelector('#dp_gm').value = d.gmId;
  if (d?.reportsToId) m.querySelector('#dp_up').value = d.reportsToId;

  m.querySelector('#dp_ok').onclick = () => {
    const name = m.querySelector('#dp_n').value.trim();
    const code = m.querySelector('#dp_c').value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const gmId = m.querySelector('#dp_gm').value || null;
    const reportsToId = m.querySelector('#dp_up').value || null;
    if (!name || !code) { toast('Name and Department Code are required', 'err'); return; }
    if (gmId && reportsToId && gmId === reportsToId) { toast('GM cannot report to themselves', 'err'); return; }
    if (co.depts.some(x => x.id !== deptId && x.code === code)) { toast('Department code already exists', 'err'); return; }
    if (d) {
      Object.assign(d, { name, code, gmId, reportsToId });
      addCoAudit(co, 'Department Updated', `${name} (${code})`);
    } else {
      co.depts.push({ id: uid('d'), code, name, gmId, reportsToId, archived: false, subs: [] });
      addCoAudit(co, 'Department Created', `${name} (${code})`);
    }
    // Keep GM employee's manager synced to Upper Authority if set
    if (gmId && reportsToId) {
      const gmEmp = getEmp(co, gmId);
      if (gmEmp && gmEmp.mgrId !== reportsToId) gmEmp.mgrId = reportsToId;
    }
    saveDB(); m.remove(); toast(d ? 'Department updated' : 'Department created', 'ok'); render();
  };
}

function openSubDeptModal(coId, deptId, subId = null) {
  const co = getCo(coId); const d = getDept(co, deptId); if (!co || !d) return;
  const sd = subId ? d.subs.find(x => x.id === subId) : null;
  const empOpts = `<option value="">— Unassigned —</option>` + co.emps.filter(e => e.status !== 'Exited').map(e => `<option value="${e.id}">${esc(e.name)} (${esc(e.code)})</option>`).join('');
  const m = modal(`<div class="mhd"><h3>${sd ? 'Edit Sub-Department' : 'Add Sub-Department'} — ${esc(d.name)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Sub-Department Name *<input id="sd_n" value="${esc(sd?.name || '')}" placeholder="e.g. Quality Assurance"></label>
      <label class="lb">Code *<input id="sd_c" value="${esc(sd?.code || '')}" placeholder="e.g. QA" style="text-transform:uppercase"></label>
      <label class="lb span2">Sub-Department Lead / Manager<select id="sd_ld">${empOpts}</select></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="sd_ok">${sd ? 'Save' : 'Add Sub-Department'}</button></div>`);
  if (sd?.leadId) m.querySelector('#sd_ld').value = sd.leadId;
  m.querySelector('#sd_ok').onclick = () => {
    const name = m.querySelector('#sd_n').value.trim();
    const code = m.querySelector('#sd_c').value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const leadId = m.querySelector('#sd_ld').value || null;
    if (!name || !code) { toast('Name and code required', 'err'); return; }
    if (d.subs.some(x => x.id !== subId && x.code === code)) { toast('Sub-department code already exists in this department', 'err'); return; }
    if (sd) { Object.assign(sd, { name, code, leadId }); addCoAudit(co, 'Sub-Department Updated', `${d.code}/${code} ${name}`); }
    else { d.subs.push({ id: uid('sd'), code, name, leadId }); addCoAudit(co, 'Sub-Department Added', `${d.code}/${code} ${name}`); }
    saveDB(); m.remove(); toast('Sub-department saved', 'ok'); render();
  };
}

function archiveDept(coId, deptId) {
  const co = getCo(coId); const d = getDept(co, deptId); if (!d) return;
  confirmDlg('Archive Department?', `Archive <b>${esc(d.name)}</b>? Existing employees stay linked and you can restore it later.`, () => {
    d.archived = true; addCoAudit(co, 'Department Archived', d.name); saveDB(); toast('Archived', 'ok'); render();
  }, 'Archive', 'warn');
}
function restoreDept(coId, deptId) {
  const co = getCo(coId); const d = getDept(co, deptId); if (!d) return;
  d.archived = false; addCoAudit(co, 'Department Restored', d.name); saveDB(); toast('Restored', 'ok'); render();
}
function deleteSubDept(coId, deptId, subId) {
  const co = getCo(coId); const d = getDept(co, deptId); const sd = d?.subs.find(x => x.id === subId); if (!sd) return;
  confirmDlg('Delete Sub-Department?', `Delete <b>${esc(sd.name)}</b>? Employees assigned to it will remain in ${esc(d.name)}.`, () => {
    d.subs = d.subs.filter(x => x.id !== subId);
    co.emps.forEach(e => { if (e.subDeptId === subId) e.subDeptId = ''; });
    addCoAudit(co, 'Sub-Department Deleted', `${d.code}/${sd.code} ${sd.name}`);
    saveDB(); toast('Deleted', 'ok'); render();
  }, 'Delete', 'bad');
}

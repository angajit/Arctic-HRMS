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
      <div><h3>Departments (${activeDepts.length})</h3><div class="mu sm-t">Assign a General Manager (GM) per department and specify the Upper Authority the GM reports to.</div></div>
      ${canEdit ? `<button class="b pri sm" onclick="openDeptModal('${co.id}')">${ic('plus')} Add Department</button>` : ''}
    </div>
    ${activeDepts.length ? `<div style="display:grid;gap:12px">${activeDepts.map(d => {
      const gm = getEmp(co, d.gmId);
      const upper = getEmp(co, d.reportsToId);
      const dEmps = co.emps.filter(e => e.deptId === d.id && e.status !== 'Exited');
      return `<div class="org-node gm">
        <div class="row sp" style="align-items:flex-start">
          <div>
            <div class="row" style="gap:8px">
              <span class="code-tag">${esc(d.code)}</span>
              <b style="font-size:15.5px">${esc(d.name)}</b>
              <span class="tag">${dEmps.length} employees</span>
            </div>
            <div class="row mt8 sm-t" style="gap:16px">
              <span><b>General Manager:</b> ${gm ? `${esc(gm.name)} <span class="mu">(${esc(gm.code)})</span>` : '<span class="mu">Unassigned</span>'}</span>
              <span><b>GM Reports To:</b> ${upper ? `${esc(upper.name)} <span class="mu">(${esc(upper.des || upper.role)})</span>` : '<span class="mu">Unassigned</span>'}</span>
            </div>
          </div>
          ${canEdit ? `<div class="row">
            <button class="b g sm" onclick="openSubDeptModal('${co.id}','${d.id}')">${ic('plus')} Sub-Dept</button>
            <button class="b g sm" onclick="openDeptModal('${co.id}','${d.id}')">${ic('edit')} Edit / Assign GM</button>
            <button class="b bad-g sm" onclick="archiveDept('${co.id}','${d.id}')">Archive</button>
          </div>` : ''}
        </div>
        ${d.subs.length ? `<div class="org-children">${d.subs.map(sd => {
          const lead = getEmp(co, sd.leadId);
          const sdCnt = dEmps.filter(e => e.subDeptId === sd.id).length;
          return `<div class="org-node sub">
            <div class="row sp">
              <div>
                <span class="code-tag" style="background:var(--ok-soft);color:var(--ok)">${esc(sd.code)}</span>
                <b>${esc(sd.name)}</b>
                <span class="tag">${sdCnt} staff</span>
                <span class="mu sm-t" style="margin-left:8px">Lead: ${lead ? esc(lead.name) : 'Unassigned'}</span>
              </div>
              ${canEdit ? `<div class="row">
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
      <div class="row sp">
        <div>
          <span class="code-tag">${esc(d.code)}</span> <b>${esc(d.name)}</b>
          <span class="tag">${emps.length} staff</span>
          <div class="mu sm-t mt8">GM: <b>${gm ? `${esc(gm.name)} (${esc(gm.des || 'GM')})` : 'Unassigned'}</b></div>
        </div>
      </div>
      ${d.subs.length ? `<div class="org-children">${d.subs.map(sd => {
        const lead = getEmp(co, sd.leadId);
        const sEmps = emps.filter(e => e.subDeptId === sd.id);
        return `<div class="org-node sub">
          <div class="row sp"><div><span class="code-tag" style="background:var(--ok-soft);color:var(--ok)">${esc(sd.code)}</span> <b>${esc(sd.name)}</b> <span class="mu sm-t">· Lead: ${lead ? esc(lead.name) : 'Unassigned'}</span></div><span class="tag">${sEmps.length} staff</span></div>
          ${sEmps.length ? `<div class="row mt8" style="gap:6px">${sEmps.slice(0, 12).map(e => `<span class="tag">${esc(e.name)} <span class="mu">(${esc(e.des)})</span></span>`).join('')}${sEmps.length > 12 ? `<span class="tag">+${sEmps.length - 12} more</span>` : ''}</div>` : ''}
        </div>`;
      }).join('')}</div>` : ''}
    </div>`;
  };

  let html = `<div class="card"><div class="card-hd"><div><h3>Organization Hierarchy Tree</h3><div class="mu sm-t">Upper Authority &rarr; Department General Manager (GM) &rarr; Sub-Department Leads &rarr; Employees</div></div></div><div class="org-tree">`;
  uniqueUppers.forEach(u => {
    const uDepts = activeDepts.filter(d => d.reportsToId === u.id);
    uDepts.forEach(d => assignedDeptIds.add(d.id));
    html += `<div class="org-node upper">
      <div class="row sp">
        <span class="nm">${av(u.name, '#4F46E5')}<div><b>${esc(u.name)}</b> <span class="code-tag">${esc(u.code)}</span><div class="mu sm-t">${esc(u.des)} · <span class="tag">Upper Authority (Above GM)</span></div></div></span>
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

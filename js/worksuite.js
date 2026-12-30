/* ===== Arctic HRMS — Worksuite Modules: Onboarding, Tasks & Timesheets, LMS, Tax/TDS, Gratuity, Branches/Grades, Lifecycle, Comp-Off & Suggestions ===== */
'use strict';

let onbFilter = 'ALL', tasksSubTab = 'tasks', taskFilter = 'ALL', lmsSubTab = 'catalog';

function canManageOnboard(co = curCo()) { return !!co && (isSA() || canPerm('manageOnboard', co) || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey())); }
function canManageTasks(co = curCo()) { return !!co && (isSA() || canPerm('manageTasks', co) || ['coAdmin', 'hr', 'upper', 'gm', 'mgr'].includes(currentRoleKey())); }
function canManageLms(co = curCo()) { return !!co && (isSA() || canPerm('manageLms', co) || ['coAdmin', 'hr', 'upper', 'gm'].includes(currentRoleKey())); }

const CAND_STAGES = ['Offer Drafted', 'Offer Sent', 'Offer Accepted', 'Pre-Joining Docs', 'Converted', 'Declined'];
const PREJOIN_CHECKLIST = ['Signed Offer Letter', 'PAN & Aadhaar Proof', 'Bank Account Proof', 'Education Certificates', 'Relieving / Experience Letter', 'Passport Photograph'];
const TASK_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const TASK_STATUSES = ['To Do', 'In Progress', 'Review', 'Done'];
const LIFECYCLE_TYPES = ['Confirmation', 'Promotion', 'Transfer', 'Increment'];

/* =========================================================================
   1. PRE-JOINING & ONBOARDING (onboardV)
   ========================================================================= */
function onboardV() {
  const co = curCo(); if (!co) return '';
  const all = co.candidates || [];
  const canMgr = canManageOnboard(co);
  const list = onbFilter === 'ALL' ? all : all.filter(c => c.status === onbFilter);

  return `<div class="top">
    <div><h2>Pre-Joining &amp; Onboarding</h2><div class="sub">Offer letters, candidate acceptance tracking, pre-joining checklists &amp; one-click employee conversion</div></div>
    <div class="row">
      <button class="b g sm" onclick="exportOnboardingCSV()">${ic('dl')} Export CSV</button>
      ${canMgr ? `<button class="b pri" onclick="openCandidateModal()">${ic('plus')} Add Candidate</button>` : ''}
    </div>
  </div>
  <div class="stat-grid">
    <div class="stat"><div class="sl">Total Pipeline</div><div class="sv">${all.length}</div></div>
    <div class="stat"><div class="sl">Offer Sent / Accepted</div><div class="sv">${all.filter(c => ['Offer Sent', 'Offer Accepted'].includes(c.status)).length}</div></div>
    <div class="stat"><div class="sl">Pre-Joining Docs</div><div class="sv">${all.filter(c => c.status === 'Pre-Joining Docs').length}</div></div>
    <div class="stat"><div class="sl">Converted to Staff</div><div class="sv">${all.filter(c => c.status === 'Converted').length}</div></div>
  </div>
  <div class="card">
    <div class="row-b mb12 wrap g8">
      <h3 style="margin:0">Candidate Pipeline</h3>
      <select onchange="onbFilter=this.value;render()">
        <option value="ALL" ${onbFilter === 'ALL' ? 'selected' : ''}>All Stages</option>
        ${CAND_STAGES.map(s => `<option ${onbFilter === s ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
    </div>
    ${!list.length ? `<div class="empty">${ic('userPlus', 'i lg')}<div>No candidates in the onboarding pipeline yet.</div><div class="xs mut mt6">Add a candidate to issue an offer letter, track pre-joining documents, and convert them to an employee with one click.</div></div>` :
    `<div class="tw"><table><thead><tr><th>Candidate</th><th>Role &amp; Dept</th><th>DOJ</th><th>Offer CTC / Basic</th><th>Checklist</th><th>Stage</th><th>Action</th></tr></thead><tbody>
      ${list.map(c => {
        const done = Object.values(c.checklist || {}).filter(Boolean).length;
        const tot = PREJOIN_CHECKLIST.length;
        const stCls = c.status === 'Converted' ? 'ok' : c.status === 'Declined' ? 'bad' : c.status === 'Offer Accepted' ? 'info' : 'warn';
        return `<tr>
          <td><b>${esc(c.name)}</b><div class="xs mut">${esc(c.email || c.phone || '—')}</div></td>
          <td>${esc(c.des)}<div class="xs mut">${esc(getDept(co, c.deptId)?.name || '—')}</div></td>
          <td class="xs">${esc(dateLabel(c.doj))}</td>
          <td class="mono xs">${inr(c.basic)}/mo</td>
          <td class="xs mono">${done}/${tot}</td>
          <td><span class="pill ${stCls}">${esc(c.status)}</span></td>
          <td class="nowrap">
            <button class="b g sm" onclick="openCandidateDetailModal('${esc(c.id)}')">${canMgr ? 'Manage' : 'View'}</button>
            ${canMgr && c.status !== 'Converted' && c.status !== 'Declined' ? `<button class="b pri sm" onclick="convertCandidateToEmp('${esc(c.id)}')">Convert</button>` : ''}
          </td>
        </tr>`;
      }).join('')}
    </tbody></table></div>`}
  </div>`;
}

function openCandidateModal(id = '') {
  const co = curCo();
  const c = id ? co.candidates.find(x => x.id === id) : null;
  const depts = co.depts.filter(d => !d.archived);
  modal(`<div class="mhd"><h3>${c ? 'Edit Candidate' : 'Add Pre-Joining Candidate'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      <label class="f">Candidate Name *<input id="cd_name" value="${esc(c?.name || '')}"></label>
      <label class="f">Email<input id="cd_email" type="email" value="${esc(c?.email || '')}"></label>
      <label class="f">Phone<input id="cd_phone" value="${esc(c?.phone || '')}"></label>
      <label class="f">Designation *<input id="cd_des" value="${esc(c?.des || '')}" placeholder="e.g. Sales Executive"></label>
      <label class="f">Department<select id="cd_dept">${depts.map(d => `<option value="${esc(d.id)}" ${c?.deptId === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('') || '<option value="">Default</option>'}</select></label>
      <label class="f">Grade / Level<select id="cd_grd"><option value="">— None —</option>${(co.grades || []).map(g => `<option value="${esc(g.code)}" ${c?.grade === g.code ? 'selected' : ''}>${esc(g.code)} — ${esc(g.name)}</option>`).join('')}</select></label>
      <label class="f">Branch / Location<select id="cd_br"><option value="">${esc(co.city || 'Head Office')}</option>${(co.branches || []).map(b => `<option value="${esc(b.name)}" ${c?.branch === b.name ? 'selected' : ''}>${esc(b.name)} (${esc(b.code)})</option>`).join('')}</select></label>
      <label class="f">Proposed DOJ *<input id="cd_doj" type="date" value="${esc(c?.doj || addDaysLocal(todayLocal(), 15))}"></label>
      <label class="f">Offered Monthly Basic (₹) *<input id="cd_basic" type="number" min="0" value="${c?.basic ?? 25000}"></label>
      <label class="f">Stage<select id="cd_st">${CAND_STAGES.filter(s => s !== 'Converted').map(s => `<option ${(c?.status || 'Offer Drafted') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <label class="f" style="grid-column:1/-1">Offer Terms / Notes<textarea id="cd_notes" rows="2">${esc(c?.notes || '')}</textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" onclick="saveCandidate('${esc(id)}')">Save Candidate</button></div>`, 'lg');
}

function saveCandidate(id) {
  const co = curCo();
  const g = k => (document.getElementById(k)?.value || '').trim();
  const name = g('cd_name'), des = g('cd_des');
  if (!name || !des) return toast('Name and designation are required', 'err');
  const obj = {
    name, email: g('cd_email'), phone: g('cd_phone'), des,
    deptId: g('cd_dept') || co.depts.find(d => !d.archived)?.id || '',
    grade: g('cd_grd'), branch: g('cd_br'), doj: g('cd_doj') || todayLocal(),
    basic: Math.max(0, Number(g('cd_basic')) || 0),
    status: g('cd_st') || 'Offer Drafted', notes: g('cd_notes')
  };
  if (id) {
    const c = co.candidates.find(x => x.id === id);
    if (c) Object.assign(c, obj);
    addCoAudit(co, 'Candidate Updated', name);
  } else {
    co.candidates.unshift({ id: uid('cand'), ...obj, checklist: {}, createdAt: todayLocal(), acceptedAt: '' });
    addCoAudit(co, 'Candidate Added', `${name} (${des})`);
  }
  saveDB(); closeM(); toast('Candidate saved', 'ok'); render();
}

function openCandidateDetailModal(id) {
  const co = curCo();
  const c = co.candidates.find(x => x.id === id); if (!c) return;
  const canMgr = canManageOnboard(co);
  const locked = c.status === 'Converted';
  modal(`<div class="mhd"><h3>Onboarding — ${esc(c.name)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g3 mb12 xs">
      <div><b>Designation:</b> ${esc(c.des)}</div>
      <div><b>Department:</b> ${esc(getDept(co, c.deptId)?.name || '—')}</div>
      <div><b>Proposed DOJ:</b> ${esc(dateLabel(c.doj))}</div>
      <div><b>Basic Offer:</b> <span class="mono">${inr(c.basic)}/mo</span></div>
      <div><b>Stage:</b> <span class="pill ${locked ? 'ok' : 'info'}">${esc(c.status)}</span></div>
      <div><b>Accepted On:</b> ${esc(c.acceptedAt ? dateLabel(c.acceptedAt) : 'Pending')}</div>
    </div>
    <div class="card mb12" style="padding:12px">
      <b class="sm">Pre-Joining Document Checklist</b>
      <div class="g2 mt6">${PREJOIN_CHECKLIST.map((item, i) => `
        <label class="chk-box"><input type="checkbox" ${c.checklist?.[item] ? 'checked' : ''} ${canMgr && !locked ? '' : 'disabled'} onchange="toggleCandChecklist('${esc(c.id)}',${i},this.checked)"><span>${esc(item)}</span></label>`).join('')}
      </div>
    </div>
    <div class="mft wrap g6">
      <button class="b g sm" onclick="previewCandidateOffer('${esc(c.id)}')">${ic('printer')} Preview Offer Letter</button>
      ${canMgr && !locked ? `
        <button class="b g sm" onclick="openCandidateModal('${esc(c.id)}')">Edit</button>
        ${c.status === 'Offer Drafted' ? `<button class="b g sm" onclick="setCandStatus('${esc(c.id)}','Offer Sent')">Mark Offer Sent</button>` : ''}
        ${!c.acceptedAt ? `<button class="b g sm" onclick="setCandStatus('${esc(c.id)}','Offer Accepted')">Mark Accepted</button>` : ''}
        <button class="b pri sm" onclick="closeM();convertCandidateToEmp('${esc(c.id)}')">Convert to Employee</button>
      ` : ''}
      <button class="b g sm" onclick="closeM()">Close</button>
    </div>`, 'lg');
}

function toggleCandChecklist(id, idx, val) {
  const co = curCo(); const c = co.candidates.find(x => x.id === id); if (!c) return;
  c.checklist = c.checklist || {};
  c.checklist[PREJOIN_CHECKLIST[idx]] = val;
  if (val && c.status === 'Offer Accepted') c.status = 'Pre-Joining Docs';
  saveDB();
}
function setCandStatus(id, st) {
  const co = curCo(); const c = co.candidates.find(x => x.id === id); if (!c) return;
  c.status = st;
  if (st === 'Offer Accepted') c.acceptedAt = todayLocal();
  addCoAudit(co, 'Candidate Stage Updated', `${c.name} → ${st}`);
  saveDB(); closeM(); toast(`Candidate marked ${st}`, 'ok'); render();
}
function previewCandidateOffer(id) {
  const co = curCo(); const c = co.candidates.find(x => x.id === id); if (!c) return;
  const fakeEmp = { name: c.name, code: 'TBD', des: c.des, deptId: c.deptId, doj: c.doj, addr: c.branch || co.city, workLocation: c.branch || co.city, employmentType: 'Full-Time', noticePeriodDays: 30, salary: { basic: c.basic, daMode: 'pct', daPct: 10, hraMode: 'pct', hraPct: 40, conv: 1600, spec: Math.round(c.basic * 0.1) } };
  const html = buildHrLetterHtml(co, fakeEmp, 'offer', { showLogo: true, showSig: false });
  modal(`<div class="mhd"><h3>Offer Letter Preview — ${esc(c.name)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="letter-stage">${html}</div>
    <div class="mft"><button class="b g" onclick="closeM()">Close</button><button class="b pri" onclick="printElementById('printableLetter','Offer-${esc(c.name)}')">${ic('printer')} Print / Save PDF</button></div>`, 'xl');
}
function convertCandidateToEmp(id) {
  const co = curCo(); const c = co.candidates.find(x => x.id === id);
  if (!c || c.status === 'Converted') return;
  const defDept = getDept(co, c.deptId) || co.depts.find(d => !d.archived);
  if (!defDept) return toast('Create a department in Organization Chart first', 'err');
  confirmDlg('Convert to Employee', `Generate an Employee ID and portal login for ${c.name} (${c.des}) joining on ${dateLabel(c.doj)}?`, () => {
    const code = generateEmpCode(co);
    const email = (c.email || `${slugify(c.name).slice(0, 14)}.${code.slice(-4)}@${co.domain}`).toLowerCase();
    const sh = co.shifts[0];
    const emp = {
      id: uid('e'), code, name: c.name, email, phone: c.phone || '', pemail: '', gender: '', dob: '', addr: '', emg: '',
      doj: c.doj || todayLocal(), status: 'Probation', exitDate: '',
      employmentType: 'Full-Time', workLocation: c.branch || co.city || '', grade: c.grade || '',
      confirmDate: addDaysLocal(c.doj || todayLocal(), 180), bloodGroup: '', noticePeriodDays: 30,
      deptId: defDept.id, subDeptId: '', des: c.des, role: 'Employee', mgrId: defDept.gmId || null,
      shiftId: sh?.id || '', wo: [...(sh?.wo || [0])],
      pwHash: hashPw(co.settings.defaultPw), mustChangePw: !!co.settings.forcePwChange,
      banned: false, banReason: '', frozen: false, freezeReason: '',
      bankName: '', bank: '', ifsc: '', pan: '', uan: '', esicNo: '',
      moduleOverrides: {}, permOverrides: {},
      salary: {
        basic: c.basic, daMode: 'pct', daPct: 10, daFlat: 0, hraMode: 'pct', hraPct: 40, hraFlat: 0,
        conv: 1600, spec: Math.round(c.basic * 0.1), medical: 0, hostel: 0, otherAllow: 0,
        pfEnabled: true, pfCapApply: true, esicEnabled: c.basic * 1.6 <= co.settings.esicThreshold,
        ptEnabled: true, ptAmount: co.settings.ptDefault || 200, tdsFlat: 0
      },
      bonus: {}, customEarn: {}, customDed: {},
      hist: [{ d: todayLocal(), t: 'Onboarded', n: `Converted from pre-joining candidate (${code})` }]
    };
    co.emps.push(emp);
    ensureEmpBalances(co, emp.id);
    c.status = 'Converted'; c.empId = emp.id; c.empCode = code;
    addCoAudit(co, 'Candidate Converted', `${c.name} → ${code}`);
    saveDB(); toast(`Onboarded ${code} · Temp Pw: ${co.settings.defaultPw}`, 'ok'); render();
  });
}
function exportOnboardingCSV() {
  const co = curCo();
  csvDownload(`${co.prefix}-onboarding-${todayLocal()}.csv`, ['Name', 'Email', 'Designation', 'Department', 'ProposedDOJ', 'Basic', 'Stage', 'EmpCode'],
    (co.candidates || []).map(c => [c.name, c.email, c.des, getDept(co, c.deptId)?.name || '', c.doj, c.basic, c.status, c.empCode || '']));
}

/* =========================================================================
   2. TASKS, DAILY TO-DO & TIMESHEETS (tasksV)
   ========================================================================= */
function tasksV() {
  const co = curCo(); if (!co) return '';
  const me = curEmp();
  const canMgr = canManageTasks(co);
  const visIds = visibleEmpIds(co);
  const allTasks = (co.tasks || []).filter(t => canMgr && (isSA() || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey()) || visIds.includes(t.assigneeId)) || (me && t.assigneeId === me.id));
  const filteredTasks = taskFilter === 'ALL' ? allTasks : taskFilter === 'OVERDUE' ? allTasks.filter(t => t.dueDate < todayLocal() && t.status !== 'Done') : allTasks.filter(t => t.status === taskFilter);
  const allTs = (co.timesheets || []).filter(x => (isSA() || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey())) || visIds.includes(x.empId) || (me && x.empId === me.id));

  const tabs = [
    ['tasks', `Tasks & To-Do (${allTasks.filter(t => t.status !== 'Done').length} open)`, 'checkSquare'],
    ['timesheets', `Timesheets (${allTs.filter(x => x.status === 'Submitted').length} pending)`, 'clock']
  ];
  let body = '';
  if (tasksSubTab === 'tasks') {
    const doneCount = allTasks.filter(t => t.status === 'Done').length;
    const overdue = allTasks.filter(t => t.dueDate && t.dueDate < todayLocal() && t.status !== 'Done').length;
    const rate = allTasks.length ? Math.round((doneCount / allTasks.length) * 100) : 0;
    body = `
    <div class="stat-grid">
      <div class="stat"><div class="sl">Open Tasks</div><div class="sv">${allTasks.length - doneCount}</div></div>
      <div class="stat"><div class="sl">Overdue</div><div class="sv ${overdue ? 'bad-t' : ''}">${overdue}</div></div>
      <div class="stat"><div class="sl">Completed</div><div class="sv">${doneCount}</div></div>
      <div class="stat"><div class="sl">Completion Rate</div><div class="sv">${rate}%</div></div>
    </div>
    <div class="card">
      <div class="row-b mb12 wrap g8">
        <div class="row g6 wrap">
          <select onchange="taskFilter=this.value;render()">
            <option value="ALL" ${taskFilter === 'ALL' ? 'selected' : ''}>All Statuses</option>
            <option value="OVERDUE" ${taskFilter === 'OVERDUE' ? 'selected' : ''}>Overdue Only</option>
            ${TASK_STATUSES.map(s => `<option ${taskFilter === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <button class="b pri sm" onclick="openTaskModal()">${ic('plus')} New Task / To-Do</button>
      </div>
      ${!filteredTasks.length ? `<div class="empty">${ic('checkSquare', 'i lg')}<div>No tasks match this filter.</div></div>` :
      `<div class="tw"><table><thead><tr><th>Task &amp; Project</th><th>Assignee</th><th>Priority</th><th>Due Date</th><th>Progress</th><th>Status</th><th>Action</th></tr></thead><tbody>
        ${filteredTasks.map(t => {
          const e = getEmp(co, t.assigneeId);
          const isLate = t.dueDate && t.dueDate < todayLocal() && t.status !== 'Done';
          const pCls = t.priority === 'Urgent' || t.priority === 'High' ? 'bad' : t.priority === 'Medium' ? 'warn' : 'mu';
          return `<tr>
            <td><b>${esc(t.title)}</b><div class="xs mut">${esc(t.project || 'General')}${t.recurring && t.recurring !== 'None' ? ' · ' + esc(t.recurring) : ''}${(t.subtasks || []).length ? ` · ${t.subtasks.filter(s => s.done).length}/${t.subtasks.length} items` : ''}</div></td>
            <td class="xs">${esc(e?.name || 'Unassigned')}<div class="mut mono">${esc(e?.code || '')}</div></td>
            <td><span class="pill ${pCls}">${esc(t.priority)}</span></td>
            <td class="xs ${isLate ? 'bad-t' : ''}">${esc(dateLabel(t.dueDate))}${isLate ? ' (Overdue)' : ''}</td>
            <td style="min-width:100px"><div class="goal-bar"><span style="width:${Number(t.progress) || 0}%"></span></div><div class="xs mut mono mt4">${Number(t.progress) || 0}%</div></td>
            <td><span class="pill ${t.status === 'Done' ? 'ok' : t.status === 'Review' ? 'warn' : 'info'}">${esc(t.status)}</span></td>
            <td class="nowrap">
              <button class="b g sm" onclick="openTaskModal('${esc(t.id)}')">Open</button>
              <button class="b g sm" onclick="deleteTask('${esc(t.id)}')">${ic('trash', 'i sm')}</button>
            </td>
          </tr>`;
        }).join('')}
      </tbody></table></div>`}
    </div>`;
  } else {
    const billableHrs = allTs.filter(x => x.billable).reduce((s, x) => s + (Number(x.hours) || 0), 0);
    const totalHrs = allTs.reduce((s, x) => s + (Number(x.hours) || 0), 0);
    body = `
    <div class="stat-grid">
      <div class="stat"><div class="sl">Total Hours Logged</div><div class="sv">${totalHrs.toFixed(1)}h</div></div>
      <div class="stat"><div class="sl">Billable Hours</div><div class="sv">${billableHrs.toFixed(1)}h</div></div>
      <div class="stat"><div class="sl">Non-Billable</div><div class="sv">${(totalHrs - billableHrs).toFixed(1)}h</div></div>
      <div class="stat"><div class="sl">Pending Approval</div><div class="sv">${allTs.filter(x => x.status === 'Submitted').length}</div></div>
    </div>
    <div class="card">
      <div class="row-b mb12 wrap g8">
        <div><h3 style="margin:0">Timesheet Logs</h3><div class="xs mut">Track billable &amp; non-billable hours against projects and tasks.</div></div>
        <div class="row g6">
          <button class="b g sm" onclick="exportTimesheetsCSV()">${ic('dl')} Export CSV</button>
          <button class="b pri sm" onclick="openTimesheetModal()">${ic('plus')} Log Hours</button>
        </div>
      </div>
      ${!allTs.length ? `<div class="empty">${ic('clock', 'i lg')}<div>No timesheet entries logged yet.</div></div>` :
      `<div class="tw"><table><thead><tr><th>Date</th><th>Employee</th><th>Project / Task</th><th>Hours</th><th>Billable</th><th>Status</th><th>Action</th></tr></thead><tbody>
        ${allTs.map(x => {
          const e = getEmp(co, x.empId);
          return `<tr>
            <td class="mono xs">${esc(x.date)}</td>
            <td class="xs"><b>${esc(e?.name || '—')}</b><div class="mut mono">${esc(e?.code || '')}</div></td>
            <td><b>${esc(x.project)}</b><div class="xs mut">${esc(x.activity || '')}</div></td>
            <td class="mono"><b>${Number(x.hours).toFixed(1)}h</b></td>
            <td><span class="pill ${x.billable ? 'ok' : 'mu'}">${x.billable ? 'Billable' : 'Internal'}</span></td>
            <td><span class="pill ${x.status === 'Approved' ? 'ok' : x.status === 'Rejected' ? 'bad' : 'warn'}">${esc(x.status)}</span></td>
            <td class="nowrap">
              ${canMgr && x.status === 'Submitted' ? `<button class="b sm" onclick="decideTimesheet('${esc(x.id)}','Approved')">Approve</button> <button class="b g sm" onclick="decideTimesheet('${esc(x.id)}','Rejected')">Reject</button>` : ''}
              ${(canMgr || (me && x.empId === me.id && x.status !== 'Approved')) ? `<button class="b g sm" onclick="deleteTimesheet('${esc(x.id)}')">${ic('trash', 'i sm')}</button>` : ''}
            </td>
          </tr>`;
        }).join('')}
      </tbody></table></div>`}
    </div>`;
  }

  return `<div class="top"><div><h2>Tasks &amp; Timesheets</h2><div class="sub">Daily to-dos, assigned tasks with checklists, recurring schedules &amp; billable time tracking</div></div></div>
  <div class="tabs mb14">${tabs.map(([k, l, icon]) => `<button class="tab ${tasksSubTab === k ? 'on' : ''}" onclick="tasksSubTab='${k}';render()">${ic(icon, 'i sm')} ${l}</button>`).join('')}</div>${body}`;
}

function openTaskModal(id = '') {
  const co = curCo(), me = curEmp();
  const canMgr = canManageTasks(co);
  const t = id ? co.tasks.find(x => x.id === id) : null;
  const emps = co.emps.filter(e => e.status !== 'Exited');
  const subsTxt = (t?.subtasks || []).map(s => `${s.done ? '[x]' : '[ ]'} ${s.text}`).join('\n');
  modal(`<div class="mhd"><h3>${t ? 'Update Task' : 'Create Task / Daily To-Do'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      <label class="f" style="grid-column:1/-1">Task Title *<input id="tk_title" value="${esc(t?.title || '')}" placeholder="e.g. Complete monthly stock reconciliation"></label>
      <label class="f">Project / Category<input id="tk_proj" value="${esc(t?.project || 'General')}"></label>
      ${canMgr ? `<label class="f">Assign To<select id="tk_emp">${emps.map(e => `<option value="${esc(e.id)}" ${(t?.assigneeId || me?.id) === e.id ? 'selected' : ''}>${esc(e.code)} — ${esc(e.name)}</option>`).join('')}</select></label>` : `<input type="hidden" id="tk_emp" value="${esc(t?.assigneeId || me?.id || '')}">`}
      <label class="f">Priority<select id="tk_prio">${TASK_PRIORITIES.map(p => `<option ${(t?.priority || 'Medium') === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      <label class="f">Due Date<input id="tk_due" type="date" value="${esc(t?.dueDate || todayLocal())}"></label>
      <label class="f">Status<select id="tk_stat">${TASK_STATUSES.map(s => `<option ${(t?.status || 'To Do') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <label class="f">Recurring<select id="tk_rec">${['None', 'Daily', 'Weekly', 'Monthly'].map(r => `<option ${(t?.recurring || 'None') === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
      <label class="f">Progress (%)<input id="tk_prog" type="number" min="0" max="100" value="${Number(t?.progress || 0)}"></label>
      <label class="f">Est. Hours<input id="tk_est" type="number" step="0.5" min="0" value="${t?.estHours || ''}"></label>
      <label class="f" style="grid-column:1/-1">Subtasks Checklist (one per line, prefix [x] when done)<textarea id="tk_subs" rows="3" placeholder="[ ] Verify invoices\n[ ] Upload summary">${esc(subsTxt)}</textarea></label>
      <label class="f" style="grid-column:1/-1">Description<textarea id="tk_desc" rows="2">${esc(t?.desc || '')}</textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" onclick="saveTask('${esc(id)}')">Save Task</button></div>`, 'lg');
}

function saveTask(id) {
  const co = curCo(), me = curEmp();
  const title = document.getElementById('tk_title').value.trim();
  if (!title) return toast('Task title required', 'err');
  const subtasks = document.getElementById('tk_subs').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => ({
    done: /^\[x\]/i.test(l), text: l.replace(/^\[(x| )\]\s*/i, '')
  }));
  const status = document.getElementById('tk_stat').value;
  const progress = status === 'Done' ? 100 : Math.min(100, Math.max(0, Number(document.getElementById('tk_prog').value) || 0));
  const obj = {
    title, project: document.getElementById('tk_proj').value.trim() || 'General',
    assigneeId: document.getElementById('tk_emp').value || me?.id || '',
    priority: document.getElementById('tk_prio').value,
    dueDate: document.getElementById('tk_due').value || todayLocal(),
    status, recurring: document.getElementById('tk_rec').value,
    progress, estHours: Number(document.getElementById('tk_est').value) || 0,
    subtasks, desc: document.getElementById('tk_desc').value.trim()
  };
  if (id) { const t = co.tasks.find(x => x.id === id); if (t) Object.assign(t, obj); }
  else co.tasks.unshift({ id: uid('tsk'), ...obj, createdBy: currentActorName(), createdAt: todayLocal() });
  saveDB(); closeM(); toast('Task saved', 'ok'); render();
}
function deleteTask(id) {
  confirmDlg('Delete Task', 'Remove this task?', () => {
    const co = curCo(); co.tasks = co.tasks.filter(x => x.id !== id); saveDB(); render();
  });
}

function openTimesheetModal() {
  const co = curCo(), me = curEmp();
  const canMgr = canManageTasks(co);
  const emps = co.emps.filter(e => e.status !== 'Exited');
  if (!me && !emps.length) return toast('No employees found', 'err');
  modal(`<div class="mhd"><h3>Log Timesheet Hours</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      ${me && !canMgr ? `<input type="hidden" id="ts_emp" value="${esc(me.id)}">` : `<label class="f">Employee<select id="ts_emp">${emps.map(e => `<option value="${esc(e.id)}" ${me?.id === e.id ? 'selected' : ''}>${esc(e.code)} — ${esc(e.name)}</option>`).join('')}</select></label>`}
      <label class="f">Date<input id="ts_date" type="date" value="${todayLocal()}"></label>
      <label class="f">Project / Client *<input id="ts_proj" placeholder="e.g. Internal HR Ops / Client X"></label>
      <label class="f">Hours Worked *<input id="ts_hrs" type="number" step="0.5" min="0.5" max="24" value="8"></label>
      <label class="chk-box" style="margin-top:18px"><input id="ts_bill" type="checkbox" checked><span>Billable Activity</span></label>
      <label class="f" style="grid-column:1/-1">Activity Summary *<input id="ts_act" placeholder="What work was completed?"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" onclick="saveTimesheet()">Submit Entry</button></div>`);
}
function saveTimesheet() {
  const co = curCo(), me = curEmp();
  const project = document.getElementById('ts_proj').value.trim();
  const activity = document.getElementById('ts_act').value.trim();
  const hours = Number(document.getElementById('ts_hrs').value) || 0;
  if (!project || !activity || hours <= 0) return toast('Project, activity, and hours are required', 'err');
  co.timesheets.unshift({
    id: uid('ts'), empId: document.getElementById('ts_emp').value || me?.id || '',
    date: document.getElementById('ts_date').value || todayLocal(),
    project, activity, hours, billable: document.getElementById('ts_bill').checked,
    status: 'Submitted', createdAt: todayLocal()
  });
  saveDB(); closeM(); toast('Timesheet submitted', 'ok'); render();
}
function decideTimesheet(id, st) {
  const co = curCo(); const x = co.timesheets.find(t => t.id === id); if (!x) return;
  x.status = st; x.reviewedBy = currentActorName();
  addCoAudit(co, `Timesheet ${st}`, `${getEmp(co, x.empId)?.code || ''} ${x.hours}h on ${x.project}`);
  saveDB(); toast(`Timesheet ${st}`, 'ok'); render();
}
function deleteTimesheet(id) {
  const co = curCo(); co.timesheets = co.timesheets.filter(t => t.id !== id); saveDB(); render();
}
function exportTimesheetsCSV() {
  const co = curCo();
  csvDownload(`${co.prefix}-timesheets-${todayLocal()}.csv`, ['Date', 'EmpID', 'Name', 'Project', 'Activity', 'Hours', 'Billable', 'Status'],
    (co.timesheets || []).map(x => { const e = getEmp(co, x.empId); return [x.date, e?.code || '', e?.name || '', x.project, x.activity, x.hours, x.billable ? 'Yes' : 'No', x.status]; }));
}

/* =========================================================================
   3. LEARNING MANAGEMENT SYSTEM — LMS (lmsV)
   ========================================================================= */
function lmsV() {
  const co = curCo(); if (!co) return '';
  const me = curEmp();
  const canMgr = canManageLms(co);
  const courses = co.courses || [];
  const enrolls = co.enrollments || [];

  const tabs = [
    ['catalog', `Courses (${courses.length})`, 'bookOpen'],
    ...(canMgr ? [['tracker', `Completion Tracker (${enrolls.length})`, 'award']] : [])
  ];
  if (!tabs.some(t => t[0] === lmsSubTab)) lmsSubTab = tabs[0][0];

  let body = '';
  if (lmsSubTab === 'catalog') {
    body = `<div class="card">
      <div class="row-b mb12 wrap g8">
        <div><h3 style="margin:0">Training &amp; Course Library</h3><div class="xs mut">Structured lessons, video/document modules, quizzes, and printable completion certificates.</div></div>
        ${canMgr ? `<button class="b pri sm" onclick="openCourseModal()">${ic('plus')} Add Course</button>` : ''}
      </div>
      ${!courses.length ? `<div class="empty">${ic('bookOpen', 'i lg')}<div>No training courses published yet.</div></div>` :
      `<div class="doc-grid">${courses.map(c => {
        const myEnr = me ? enrolls.find(x => x.courseId === c.id && x.empId === me.id) : null;
        const compCount = enrolls.filter(x => x.courseId === c.id && x.completed).length;
        return `<div class="doc-card">
          <div class="row-b"><span class="pill info">${esc(c.category || 'General')}</span>${c.mandatory ? '<span class="pill warn">Mandatory</span>' : ''}</div>
          <div class="doc-title">${esc(c.title)}</div>
          <div class="xs mut mt4">${(c.lessons || []).length} lesson(s) · ${esc(c.duration || '30 min')}${c.passScore ? ` · Quiz pass ${c.passScore}%` : ''}</div>
          <div class="sm doc-excerpt mt8">${esc((c.desc || '').slice(0, 140))}</div>
          <div class="row-b mt12 wrap g6">
            <span class="xs ${myEnr?.completed ? 'ok-t' : 'mut'}">${me ? (myEnr?.completed ? `Completed (${myEnr.score ?? 100}%)` : `${(myEnr?.doneLessons || []).length}/${(c.lessons || []).length} done`) : `${compCount} completed`}</span>
            <div class="row g6">
              <button class="b pri sm" onclick="openCoursePlayerModal('${esc(c.id)}')">${me ? (myEnr?.completed ? 'Review' : 'Start / Learn') : 'Preview'}</button>
              ${myEnr?.completed ? `<button class="b g sm" onclick="printLmsCert('${esc(c.id)}','${esc(me.id)}')">${ic('award', 'i sm')}</button>` : ''}
              ${canMgr ? `<button class="b g sm" onclick="openCourseModal('${esc(c.id)}')">Edit</button><button class="b g sm" onclick="deleteCourse('${esc(c.id)}')">${ic('trash', 'i sm')}</button>` : ''}
            </div>
          </div>
        </div>`;
      }).join('')}</div>`}
    </div>`;
  } else {
    body = `<div class="card">
      <div class="row-b mb12">
        <h3 style="margin:0">Employee Training Completions</h3>
        <button class="b g sm" onclick="exportLmsCSV()">${ic('dl')} Export CSV</button>
      </div>
      ${!enrolls.length ? `<div class="empty">No course activity recorded yet.</div>` :
      `<div class="tw"><table><thead><tr><th>Employee</th><th>Course</th><th>Progress</th><th>Quiz Score</th><th>Status</th><th>Certificate</th></tr></thead><tbody>
        ${enrolls.map(x => {
          const e = getEmp(co, x.empId), c = courses.find(cs => cs.id === x.courseId);
          return `<tr>
            <td><b>${esc(e?.name || '—')}</b><div class="xs mut mono">${esc(e?.code || '')}</div></td>
            <td>${esc(c?.title || '—')}</td>
            <td class="mono xs">${(x.doneLessons || []).length}/${(c?.lessons || []).length}</td>
            <td class="mono xs">${x.score !== undefined ? x.score + '%' : '—'}</td>
            <td><span class="pill ${x.completed ? 'ok' : 'warn'}">${x.completed ? 'Completed' : 'In Progress'}</span></td>
            <td>${x.completed ? `<button class="b g sm" onclick="printLmsCert('${esc(x.courseId)}','${esc(x.empId)}')">${ic('printer', 'i sm')} Print</button>` : '—'}</td>
          </tr>`;
        }).join('')}
      </tbody></table></div>`}
    </div>`;
  }
  return `<div class="top"><div><h2>Learning Management (LMS)</h2><div class="sub">Employee onboarding courses, SOP training, auto-graded quizzes &amp; certificates</div></div></div>
  <div class="tabs mb14">${tabs.map(([k, l, icon]) => `<button class="tab ${lmsSubTab === k ? 'on' : ''}" onclick="lmsSubTab='${k}';render()">${ic(icon, 'i sm')} ${l}</button>`).join('')}</div>${body}`;
}

function openCourseModal(id = '') {
  const co = curCo(); const c = id ? co.courses.find(x => x.id === id) : null;
  const lessonsTxt = (c?.lessons || []).map(l => `${l.title} | ${l.url || ''}`).join('\n');
  const quizTxt = (c?.quiz || []).map(q => `${q.q} | ${q.options.join(';')} | ${q.answer}`).join('\n');
  modal(`<div class="mhd"><h3>${c ? 'Edit Course' : 'Create LMS Course'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      <label class="f" style="grid-column:1/-1">Course Title *<input id="lc_title" value="${esc(c?.title || '')}" placeholder="e.g. Workplace Safety & POSH Compliance"></label>
      <label class="f">Category<input id="lc_cat" value="${esc(c?.category || 'Compliance')}"></label>
      <label class="f">Est. Duration<input id="lc_dur" value="${esc(c?.duration || '45 min')}"></label>
      <label class="f">Quiz Pass Score (%)<input id="lc_pass" type="number" min="0" max="100" value="${c?.passScore ?? 60}"></label>
      <label class="chk-box" style="margin-top:18px"><input id="lc_mand" type="checkbox" ${c?.mandatory ? 'checked' : ''}><span>Mandatory for all staff</span></label>
      <label class="f" style="grid-column:1/-1">Description<textarea id="lc_desc" rows="2">${esc(c?.desc || '')}</textarea></label>
      <label class="f" style="grid-column:1/-1">Sequential Lessons (Title | Optional Video/PDF URL, one per line)<textarea id="lc_les" rows="4" placeholder="Module 1: Overview | https://...\nModule 2: Safety Rules | ">${esc(lessonsTxt)}</textarea></label>
      <label class="f" style="grid-column:1/-1">Quiz Questions (Question | OptA;OptB;OptC | ExactAnswer, one per line)<textarea id="lc_quiz" rows="3" placeholder="What is the emergency exit number? | 100;101;112 | 112">${esc(quizTxt)}</textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" onclick="saveCourse('${esc(id)}')">Save Course</button></div>`, 'xl');
}
function saveCourse(id) {
  const co = curCo();
  const title = document.getElementById('lc_title').value.trim();
  if (!title) return toast('Course title required', 'err');
  const lessons = document.getElementById('lc_les').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [lt, url] = l.split('|').map(s => (s || '').trim());
    return { title: lt, url: url || '' };
  });
  const quiz = document.getElementById('lc_quiz').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [q, opts, ans] = l.split('|').map(s => (s || '').trim());
    return { q, options: (opts || '').split(';').map(o => o.trim()).filter(Boolean), answer: ans || '' };
  }).filter(q => q.q && q.options.length >= 2);
  const obj = {
    title, category: document.getElementById('lc_cat').value.trim() || 'General',
    duration: document.getElementById('lc_dur').value.trim() || '30 min',
    passScore: Math.min(100, Math.max(0, Number(document.getElementById('lc_pass').value) || 60)),
    mandatory: document.getElementById('lc_mand').checked,
    desc: document.getElementById('lc_desc').value.trim(),
    lessons, quiz
  };
  if (id) { const c = co.courses.find(x => x.id === id); if (c) Object.assign(c, obj); }
  else co.courses.unshift({ id: uid('crs'), ...obj, createdAt: todayLocal() });
  addCoAudit(co, 'LMS Course Saved', title);
  saveDB(); closeM(); toast('Course saved', 'ok'); render();
}
function deleteCourse(id) {
  confirmDlg('Delete Course', 'Delete this course and its enrollment progress?', () => {
    const co = curCo();
    co.courses = co.courses.filter(x => x.id !== id);
    co.enrollments = co.enrollments.filter(x => x.courseId !== id);
    saveDB(); render();
  });
}
function openCoursePlayerModal(courseId) {
  const co = curCo(), me = curEmp();
  const c = co.courses.find(x => x.id === courseId); if (!c) return;
  let enr = me ? co.enrollments.find(x => x.courseId === courseId && x.empId === me.id) : null;
  if (me && !enr) { enr = { courseId, empId: me.id, doneLessons: [], completed: false }; co.enrollments.push(enr); saveDB(); }
  const doneSet = new Set(enr?.doneLessons || []);
  modal(`<div class="mhd"><h3>${esc(c.title)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <p class="sm mut">${esc(c.desc || '')}</p>
    <div class="card mb12" style="padding:12px">
      <b class="sm">Lessons (${(c.lessons || []).length})</b>
      ${(c.lessons || []).length ? (c.lessons || []).map((l, i) => `
        <div class="chk-row">
          <label class="chk-box"><input type="checkbox" class="lms_les_cb" value="${i}" ${doneSet.has(i) ? 'checked' : ''} ${me ? '' : 'disabled'}><span>${i + 1}. ${esc(l.title)}</span></label>
          ${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" class="xs">Open Resource &rarr;</a>` : ''}
        </div>`).join('') : '<div class="xs mut mt6">No lessons attached yet.</div>'}
    </div>
    ${(c.quiz || []).length ? `<div class="card mb12" style="padding:12px">
      <b class="sm">Assessment Quiz (Pass: ${c.passScore}%)</b>
      ${c.quiz.map((q, qi) => `<div class="mt8"><div class="sm"><b>Q${qi + 1}.</b> ${esc(q.q)}</div>
        <div class="row wrap g8 mt4">${q.options.map(opt => `<label class="chk-box"><input type="radio" name="lms_q_${qi}" value="${esc(opt)}"><span>${esc(opt)}</span></label>`).join('')}</div></div>`).join('')}
    </div>` : ''}
    <div class="mft"><button class="b g" onclick="closeM()">Close</button>${me ? `<button class="b pri" onclick="submitCourseProgress('${esc(courseId)}')">${(c.quiz || []).length ? 'Save & Submit Quiz' : 'Save & Complete'}</button>` : ''}</div>`, 'lg');
}
function submitCourseProgress(courseId) {
  const co = curCo(), me = curEmp(); if (!me) return;
  const c = co.courses.find(x => x.id === courseId);
  const enr = co.enrollments.find(x => x.courseId === courseId && x.empId === me.id);
  if (!c || !enr) return;
  enr.doneLessons = [...document.querySelectorAll('.lms_les_cb:checked')].map(cb => Number(cb.value));
  const allLesDone = enr.doneLessons.length >= (c.lessons || []).length;
  let score = 100;
  if ((c.quiz || []).length) {
    let right = 0;
    c.quiz.forEach((q, qi) => {
      const sel = document.querySelector(`input[name="lms_q_${qi}"]:checked`)?.value || '';
      if (sel.toLowerCase() === (q.answer || '').toLowerCase()) right++;
    });
    score = Math.round((right / c.quiz.length) * 100);
    enr.score = score;
  }
  const passed = score >= (c.passScore || 0);
  if (allLesDone && passed) {
    enr.completed = true; enr.completedAt = todayLocal();
    addCoAudit(co, 'LMS Completed', `${me.code} completed ${c.title} (${score}%)`);
    toast(`Course completed! Score: ${score}%`, 'ok');
  } else {
    toast(!allLesDone ? 'Progress saved. Complete all lessons to finish.' : `Score ${score}% is below pass mark (${c.passScore}%).`, 'warn');
  }
  saveDB(); closeM(); render();
}
function printLmsCert(courseId, empId) {
  const co = curCo(), c = co.courses.find(x => x.id === courseId), e = getEmp(co, empId);
  const enr = co.enrollments.find(x => x.courseId === courseId && x.empId === empId);
  if (!c || !e || !enr?.completed) return;
  const html = letterHeadHtml(co, 'CERTIFICATE OF COMPLETION', `${co.prefix}/LMS/${e.code}`, enr.completedAt || todayLocal(), `
    <p style="text-align:center;font-size:15px;margin-top:26px">This is to certify that</p>
    <p style="text-align:center;font-size:24px;font-weight:700;margin:10px 0">${esc(e.name)}</p>
    <p style="text-align:center;font-size:13px">Employee ID: <span class="mono">${esc(e.code)}</span> · ${esc(e.des)} (${esc(empDeptName(co, e))})</p>
    <p style="text-align:center;font-size:15px;margin-top:20px">has successfully completed the training program</p>
    <p style="text-align:center;font-size:19px;font-weight:700;margin:10px 0">"${esc(c.title)}"</p>
    <p style="text-align:center;font-size:13px;margin-top:16px">Assessment Score: <b>${enr.score ?? 100}%</b> · Completed on <b>${esc(dateLabel(enr.completedAt))}</b></p>
  `, { showLogo: true, showSig: false });
  modal(`<div class="mhd"><h3>Training Certificate</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div><div class="letter-stage">${html}</div><div class="mft"><button class="b g" onclick="closeM()">Close</button><button class="b pri" onclick="printElementById('printableLetter','Cert-${esc(e.code)}')">${ic('printer')} Print / Save PDF</button></div>`, 'xl');
}
function exportLmsCSV() {
  const co = curCo();
  csvDownload(`${co.prefix}-lms-completions-${todayLocal()}.csv`, ['EmpID', 'Name', 'Course', 'Score', 'Completed', 'CompletedOn'],
    (co.enrollments || []).map(x => { const e = getEmp(co, x.empId), c = co.courses.find(cs => cs.id === x.courseId); return [e?.code || '', e?.name || '', c?.title || '', x.score ?? '', x.completed ? 'Yes' : 'No', x.completedAt || '']; }));
}

/* =========================================================================
   4. INDIAN INCOME TAX (TDS) DECLARATIONS & FORM 16 SUMMARY
   ========================================================================= */
function calcIndianIncomeTax(annualGross, decl = {}) {
  const gross = Math.max(0, Number(annualGross) || 0) + Math.max(0, Number(decl.otherIncome) || 0);
  // New Regime FY 2025-26/2026-27 simplified slabs (Std Deduction ₹75,000, rebate up to ₹12L)
  const newTaxable = Math.max(0, gross - 75000);
  let newTax = 0;
  const nSlabs = [[400000, 0], [400000, 0.05], [400000, 0.10], [400000, 0.15], [400000, 0.20], [400000, 0.25], [Infinity, 0.30]];
  let rem = newTaxable;
  for (const [band, rate] of nSlabs) { if (rem <= 0) break; const take = Math.min(rem, band); newTax += take * rate; rem -= take; }
  if (newTaxable <= 1200000) newTax = 0;
  newTax = Math.round(newTax * 1.04);

  // Old Regime (Std Deduction ₹50,000 + 80C/80D/NPS/HRA/24b)
  const ded80c = Math.min(150000, Number(decl.sec80c) || 0);
  const ded80d = Math.min(75000, Number(decl.sec80d) || 0);
  const dedNps = Math.min(50000, Number(decl.nps) || 0);
  const ded24b = Math.min(200000, Number(decl.homeLoanInt) || 0);
  const dedHra = Math.max(0, Number(decl.hraExemption) || 0);
  const oldDed = 50000 + ded80c + ded80d + dedNps + ded24b + dedHra;
  const oldTaxable = Math.max(0, gross - oldDed);
  let oldTax = 0;
  const oSlabs = [[250000, 0], [250000, 0.05], [500000, 0.20], [Infinity, 0.30]];
  let remO = oldTaxable;
  for (const [band, rate] of oSlabs) { if (remO <= 0) break; const take = Math.min(remO, band); oldTax += take * rate; remO -= take; }
  if (oldTaxable <= 500000) oldTax = 0;
  oldTax = Math.round(oldTax * 1.04);

  const chosen = decl.regime === 'Old' ? 'Old' : 'New';
  const chosenTax = chosen === 'Old' ? oldTax : newTax;
  return { gross, newTaxable, newTax, oldDed, oldTaxable, oldTax, chosen, chosenTax, monthlyTds: Math.round(chosenTax / 12) };
}

function taxDeclHtml(co) {
  const me = curEmp();
  const canEdit = isSA() || canPerm('editPayroll', co);
  const visIds = visibleEmpIds(co);
  const list = (co.taxDeclarations || []).filter(d => canEdit || visIds.includes(d.empId) || d.empId === me?.id);
  return `<div class="card">
    <div class="row-b mb12 wrap g8">
      <div><h3 style="margin:0">Income Tax Declarations (TDS) &amp; Form 16 Estimate</h3><div class="xs mut">New vs Old regime tax comparison, 80C/80D/NPS/HRA declarations, monthly TDS sync &amp; printable summary.</div></div>
      <div class="row g6">
        ${canEdit ? `<button class="b g sm" onclick="exportTaxDeclCSV()">${ic('dl')} Export CSV</button>` : ''}
        <button class="b pri sm" onclick="openTaxDeclModal()">${ic('plus')} ${canEdit ? 'Add / Edit Declaration' : 'Submit My Declaration'}</button>
      </div>
    </div>
    ${!list.length ? `<div class="empty">${ic('calculator', 'i lg')}<div>No investment declarations submitted yet.</div></div>` :
    `<div class="tw"><table><thead><tr><th>Employee</th><th>Regime</th><th>Annual Gross</th><th>Old / New Tax</th><th>Monthly TDS</th><th>Status</th><th>Action</th></tr></thead><tbody>
      ${list.map(d => {
        const e = getEmp(co, d.empId);
        const calc = calcIndianIncomeTax(d.annualGross || (Number(e?.salary?.basic || 0) * 1.6 * 12), d);
        return `<tr>
          <td><b>${esc(e?.name || '—')}</b><div class="xs mut mono">${esc(e?.code || '')} · ${esc(d.fy || 'FY 2026-27')}</div></td>
          <td><span class="tag">${esc(d.regime)}</span></td>
          <td class="mono xs">${inr(calc.gross)}</td>
          <td class="mono xs">${inr(calc.oldTax)} / ${inr(calc.newTax)}</td>
          <td class="mono"><b>${inr(calc.monthlyTds)}</b></td>
          <td><span class="pill ${d.status === 'Verified' ? 'ok' : 'warn'}">${esc(d.status)}</span></td>
          <td class="nowrap">
            <button class="b g sm" onclick="printForm16Summary('${esc(d.id)}')">${ic('printer', 'i sm')} Summary</button>
            ${canEdit ? `<button class="b pri sm" onclick="applyTaxTds('${esc(d.id)}')">Verify &amp; Apply TDS</button>` : ''}
            <button class="b g sm" onclick="openTaxDeclModal('${esc(d.id)}')">Edit</button>
          </td>
        </tr>`;
      }).join('')}
    </tbody></table></div>`}
  </div>`;
}

function openTaxDeclModal(id = '') {
  const co = curCo(), me = curEmp();
  const canEdit = isSA() || canPerm('editPayroll', co);
  const d = id ? co.taxDeclarations.find(x => x.id === id) : null;
  const emps = co.emps.filter(e => e.status !== 'Exited');
  const defEmp = d ? getEmp(co, d.empId) : (me || emps[0]);
  const estAnnual = defEmp ? Math.round(Number(defEmp.salary?.basic || 0) * 1.65 * 12) : 0;
  modal(`<div class="mhd"><h3>Income Tax Declaration</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      ${canEdit && !d ? `<label class="f">Employee<select id="tx_emp">${emps.map(e => `<option value="${esc(e.id)}" ${defEmp?.id === e.id ? 'selected' : ''}>${esc(e.code)} — ${esc(e.name)}</option>`).join('')}</select></label>` : `<input type="hidden" id="tx_emp" value="${esc(d?.empId || me?.id || '')}">`}
      <label class="f">Tax Regime<select id="tx_reg"><option ${(d?.regime || 'New') === 'New' ? 'selected' : ''}>New</option><option ${d?.regime === 'Old' ? 'selected' : ''}>Old</option></select></label>
      <label class="f">Financial Year<input id="tx_fy" value="${esc(d?.fy || 'FY 2026-27')}"></label>
      <label class="f">Annual Gross Income (₹)<input id="tx_gr" type="number" min="0" value="${d?.annualGross ?? estAnnual}"></label>
      <label class="f">Sec 80C (PF/PPF/ELSS/LIC, max 1.5L)<input id="tx_80c" type="number" min="0" value="${d?.sec80c || 0}"></label>
      <label class="f">Sec 80D (Health Insurance, max 75k)<input id="tx_80d" type="number" min="0" value="${d?.sec80d || 0}"></label>
      <label class="f">NPS 80CCD(1B) (max 50k)<input id="tx_nps" type="number" min="0" value="${d?.nps || 0}"></label>
      <label class="f">HRA Exemption Claimed<input id="tx_hra" type="number" min="0" value="${d?.hraExemption || 0}"></label>
      <label class="f">Home Loan Interest Sec 24(b) (max 2L)<input id="tx_hl" type="number" min="0" value="${d?.homeLoanInt || 0}"></label>
      <label class="f">Other Income (FD / Prev Employer)<input id="tx_oth" type="number" min="0" value="${d?.otherIncome || 0}"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" onclick="saveTaxDecl('${esc(id)}')">Save Declaration</button></div>`, 'lg');
}
function saveTaxDecl(id) {
  const co = curCo(), me = curEmp();
  const empId = document.getElementById('tx_emp').value || me?.id;
  if (!empId) return toast('Employee required', 'err');
  const obj = {
    empId, regime: document.getElementById('tx_reg').value,
    fy: document.getElementById('tx_fy').value.trim() || 'FY 2026-27',
    annualGross: Number(document.getElementById('tx_gr').value) || 0,
    sec80c: Number(document.getElementById('tx_80c').value) || 0,
    sec80d: Number(document.getElementById('tx_80d').value) || 0,
    nps: Number(document.getElementById('tx_nps').value) || 0,
    hraExemption: Number(document.getElementById('tx_hra').value) || 0,
    homeLoanInt: Number(document.getElementById('tx_hl').value) || 0,
    otherIncome: Number(document.getElementById('tx_oth').value) || 0
  };
  if (id) { const d = co.taxDeclarations.find(x => x.id === id); if (d) Object.assign(d, obj); }
  else co.taxDeclarations.unshift({ id: uid('tx'), ...obj, status: 'Pending Review', createdAt: todayLocal() });
  addCoAudit(co, 'Tax Declaration Saved', `${getEmp(co, empId)?.code || empId} (${obj.regime} Regime)`);
  saveDB(); closeM(); toast('Tax declaration saved', 'ok'); render();
}
function applyTaxTds(id) {
  const co = curCo(); const d = co.taxDeclarations.find(x => x.id === id);
  const e = d ? getEmp(co, d.empId) : null; if (!d || !e) return;
  const calc = calcIndianIncomeTax(d.annualGross, d);
  d.status = 'Verified';
  e.salary.tdsFlat = calc.monthlyTds;
  addCoAudit(co, 'TDS Applied from Declaration', `${e.code}: ${inr(calc.monthlyTds)}/mo (${calc.chosen} Regime)`);
  saveDB(); toast(`Verified & applied monthly TDS: ${inr(calc.monthlyTds)}`, 'ok'); render();
}
function printForm16Summary(id) {
  const co = curCo(); const d = co.taxDeclarations.find(x => x.id === id);
  const e = d ? getEmp(co, d.empId) : null; if (!d || !e) return;
  const c = calcIndianIncomeTax(d.annualGross, d);
  const html = letterHeadHtml(co, `ANNUAL TAX & TDS COMPUTATION (${d.fy})`, `${co.prefix}/TDS/${e.code}`, todayLocal(), `
    <table class="letter-tbl">
      <tr><td><b>Employee Name</b></td><td>${esc(e.name)}</td><td><b>PAN</b></td><td class="mono">${esc(e.pan || '—')}</td></tr>
      <tr><td><b>Employee ID</b></td><td class="mono">${esc(e.code)}</td><td><b>Regime Selected</b></td><td><b>${esc(c.chosen)} Regime</b></td></tr>
    </table>
    <table class="letter-tbl">
      <tr><th>Particulars</th><th style="text-align:right">Old Regime</th><th style="text-align:right">New Regime</th></tr>
      <tr><td>Total Gross Income (incl. Other)</td><td style="text-align:right" class="mono">${inr(c.gross)}</td><td style="text-align:right" class="mono">${inr(c.gross)}</td></tr>
      <tr><td>Less: Deductions &amp; Standard Deduction</td><td style="text-align:right" class="mono">${inr(c.oldDed)}</td><td style="text-align:right" class="mono">${inr(75000)}</td></tr>
      <tr><td>Net Taxable Income</td><td style="text-align:right" class="mono">${inr(c.oldTaxable)}</td><td style="text-align:right" class="mono">${inr(c.newTaxable)}</td></tr>
      <tr><td><b>Annual Tax (incl. 4% Cess)</b></td><td style="text-align:right" class="mono"><b>${inr(c.oldTax)}</b></td><td style="text-align:right" class="mono"><b>${inr(c.newTax)}</b></td></tr>
    </table>
    <p><b>Estimated Monthly TDS (${esc(c.chosen)} Regime): ${inr(c.monthlyTds)}</b> (${esc(numWords(c.monthlyTds))})</p>
    <p class="xs">Note: Provisional Form 16 Part-B style estimate generated from employee declaration. Final statutory Form 16 must be downloaded from TRACES.</p>
  `, { showLogo: true, showSig: false });
  modal(`<div class="mhd"><h3>Tax / Form 16 Estimate</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div><div class="letter-stage">${html}</div><div class="mft"><button class="b g" onclick="closeM()">Close</button><button class="b pri" onclick="printElementById('printableLetter','Tax-${esc(e.code)}')">${ic('printer')} Print / Save PDF</button></div>`, 'xl');
}
function exportTaxDeclCSV() {
  const co = curCo();
  csvDownload(`${co.prefix}-tax-declarations-${todayLocal()}.csv`, ['EmpID', 'Name', 'FY', 'Regime', 'Gross', 'OldTax', 'NewTax', 'MonthlyTDS', 'Status'],
    (co.taxDeclarations || []).map(d => { const e = getEmp(co, d.empId); const c = calcIndianIncomeTax(d.annualGross, d); return [e?.code || '', e?.name || '', d.fy, d.regime, c.gross, c.oldTax, c.newTax, c.monthlyTds, d.status]; }));
}

/* =========================================================================
   5. GRATUITY ESTIMATOR (Payment of Gratuity Act formula)
   ========================================================================= */
function calcGratuity(co, emp, asOfIso = todayLocal()) {
  const cfg = co.gratuityConfig || { enabled: true, divisor: 26, daysPerYear: 15, minYears: 5 };
  const s = emp?.salary || { basic: 0 };
  const basic = Number(s.basic || 0);
  const da = s.daMode === 'flat' ? Number(s.daFlat || 0) : basic * ((Number(s.daPct) || 0) / 100);
  const yearsRaw = Math.max(0, daysBetweenLocal(emp?.doj || asOfIso, asOfIso) / 365.25);
  const completedYears = Math.floor(yearsRaw) + ((yearsRaw - Math.floor(yearsRaw)) >= 0.5 ? 1 : 0);
  const eligible = completedYears >= (Number(cfg.minYears) || 5);
  const amount = Math.round(((basic + da) * (Number(cfg.daysPerYear) || 15) / (Number(cfg.divisor) || 26)) * completedYears);
  return { basic: Math.round(basic), da: Math.round(da), yearsRaw: Number(yearsRaw.toFixed(2)), completedYears, eligible, amount, formula: `(Basic+DA) × ${cfg.daysPerYear}/${cfg.divisor} × ${completedYears} yrs` };
}
function openGratuityModal(empId = '') {
  const co = curCo();
  const emps = co.emps.filter(e => e.status !== 'Exited');
  const e = getEmp(co, empId) || emps[0];
  if (!e) return toast('No employees found', 'err');
  const g = calcGratuity(co, e);
  modal(`<div class="mhd"><h3>Gratuity Estimator</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <label class="f mb12">Employee<select onchange="closeM();openGratuityModal(this.value)">${emps.map(x => `<option value="${esc(x.id)}" ${x.id === e.id ? 'selected' : ''}>${esc(x.code)} — ${esc(x.name)}</option>`).join('')}</select></label>
    <div class="stat-grid">
      <div class="stat"><div class="sl">Last Basic + DA</div><div class="sv sm">${inr(g.basic + g.da)}</div></div>
      <div class="stat"><div class="sl">Service</div><div class="sv sm">${g.yearsRaw} yrs (${g.completedYears} rounded)</div></div>
      <div class="stat"><div class="sl">Eligibility (≥5 yrs)</div><div class="sv sm ${g.eligible ? 'ok-t' : 'warn-t'}">${g.eligible ? 'Eligible' : 'Not Yet'}</div></div>
      <div class="stat"><div class="sl">Estimated Gratuity</div><div class="sv sm">${inr(g.amount)}</div></div>
    </div>
    <div class="xs mut">Formula: <span class="mono">${esc(g.formula)}</span></div>
    <div class="mft"><button class="b g" onclick="closeM()">Close</button></div>`, 'lg');
}

/* =========================================================================
   6. BRANCHES / GEOFENCE, GRADES & LIFECYCLE EVENTS (Confirmation/Promotion/Transfer)
   ========================================================================= */
function branchesGradesHtml(co, canEdit) {
  const brs = co.branches || [], grds = co.grades || [], evs = co.lifecycleEvents || [];
  return `<div class="grid-2 sec">
    <div class="card">
      <div class="card-hd"><h3>Branches &amp; Geofence Locations (${brs.length})</h3>${canEdit ? `<button class="b g sm" onclick="openBranchModal()">${ic('plus')} Add Branch</button>` : ''}</div>
      ${!brs.length ? '<div class="xs mut">No branches configured yet.</div>' : `<div class="tw"><table><thead><tr><th>Code</th><th>Branch / City</th><th>Geo Radius</th><th></th></tr></thead><tbody>${brs.map((b, i) => `<tr><td class="mono xs"><b>${esc(b.code)}</b></td><td>${esc(b.name)}<div class="xs mut">${esc(b.city || '')}${b.state ? ', ' + esc(b.state) : ''}</div></td><td class="mono xs">${b.radiusM ? b.radiusM + 'm' : '—'}</td><td class="n">${canEdit ? `<button class="b g sm" onclick="deleteBranch(${i})">${ic('trash', 'i sm')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`}
    </div>
    <div class="card">
      <div class="card-hd"><h3>Grades, Levels &amp; Limits (${grds.length})</h3>${canEdit ? `<button class="b g sm" onclick="openGradeModal()">${ic('plus')} Add Grade</button>` : ''}</div>
      ${!grds.length ? '<div class="xs mut">No grades configured yet.</div>' : `<div class="tw"><table><thead><tr><th>Code</th><th>Grade / Level</th><th>Basic Band</th><th>Travel Cap</th><th></th></tr></thead><tbody>${grds.map((g, i) => `<tr><td class="mono xs"><b>${esc(g.code)}</b></td><td>${esc(g.name)}</td><td class="mono xs">${inr(g.minBasic)}–${inr(g.maxBasic)}</td><td class="mono xs">${g.travelLimit ? inr(g.travelLimit) : '—'}</td><td class="n">${canEdit ? `<button class="b g sm" onclick="deleteGrade(${i})">${ic('trash', 'i sm')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`}
    </div>
  </div>
  <div class="card">
    <div class="card-hd"><h3>Employee Lifecycle Events (Confirmation, Promotion, Transfer, Increment)</h3>${canEdit ? `<button class="b pri sm" onclick="openLifecycleModal()">${ic('plus')} Record Event</button>` : ''}</div>
    ${!evs.length ? '<div class="xs mut">No confirmations, promotions, transfers, or increments recorded yet.</div>' : `<div class="tw"><table><thead><tr><th>Date</th><th>Employee</th><th>Event</th><th>Details</th><th>Letter</th></tr></thead><tbody>${evs.map(ev => {
      const e = getEmp(co, ev.empId);
      const lType = ev.type === 'Confirmation' ? 'confirmation' : ev.type === 'Promotion' ? 'promotion' : ev.type === 'Transfer' ? 'transfer' : 'increment';
      return `<tr><td class="mono xs">${esc(ev.date)}</td><td><b>${esc(e?.name || '—')}</b><div class="xs mut mono">${esc(e?.code || '')}</div></td><td><span class="tag">${esc(ev.type)}</span></td><td class="xs">${esc(ev.detail)}</td><td><button class="b g sm" onclick="quickHrLetter('${esc(ev.empId)}','${lType}')">${ic('printer', 'i sm')} Letter</button></td></tr>`;
    }).join('')}</tbody></table></div>`}
  </div>`;
}
function openBranchModal() {
  modal(`<div class="mhd"><h3>Add Branch / Geo-Location</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      <label class="f">Branch Code *<input id="br_c" placeholder="HQ / DEL"></label>
      <label class="f">Branch Name *<input id="br_n" placeholder="Head Office"></label>
      <label class="f">City<input id="br_ci"></label>
      <label class="f">State<input id="br_st"></label>
      <label class="f">Latitude (optional)<input id="br_lat" type="number" step="0.0001"></label>
      <label class="f">Longitude (optional)<input id="br_lng" type="number" step="0.0001"></label>
      <label class="f">Geofence Radius (meters)<input id="br_rad" type="number" value="200"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" onclick="saveBranch()">Save Branch</button></div>`);
}
function saveBranch() {
  const co = curCo();
  const code = document.getElementById('br_c').value.trim().toUpperCase(), name = document.getElementById('br_n').value.trim();
  if (!code || !name) return toast('Code and name required', 'err');
  co.branches.push({ id: uid('br'), code, name, city: document.getElementById('br_ci').value.trim(), state: document.getElementById('br_st').value.trim(), lat: document.getElementById('br_lat').value, lng: document.getElementById('br_lng').value, radiusM: Number(document.getElementById('br_rad').value) || 0 });
  addCoAudit(co, 'Branch Added', `${code} — ${name}`); saveDB(); closeM(); toast('Branch added', 'ok'); render();
}
function deleteBranch(i) { const co = curCo(); co.branches.splice(i, 1); saveDB(); render(); }

function openGradeModal() {
  modal(`<div class="mhd"><h3>Add Grade / Level</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      <label class="f">Grade Code *<input id="gr_c" placeholder="L1 / M2"></label>
      <label class="f">Grade Name *<input id="gr_n" placeholder="Associate / Senior Manager"></label>
      <label class="f">Min Basic (₹)<input id="gr_min" type="number" value="15000"></label>
      <label class="f">Max Basic (₹)<input id="gr_max" type="number" value="40000"></label>
      <label class="f">Travel Claim Limit / Trip (₹)<input id="gr_trv" type="number" value="5000"></label>
      <label class="f">Default Notice Days<input id="gr_npd" type="number" value="30"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" onclick="saveGrade()">Save Grade</button></div>`);
}
function saveGrade() {
  const co = curCo();
  const code = document.getElementById('gr_c').value.trim().toUpperCase(), name = document.getElementById('gr_n').value.trim();
  if (!code || !name) return toast('Code and name required', 'err');
  co.grades.push({ id: uid('gr'), code, name, minBasic: Number(document.getElementById('gr_min').value) || 0, maxBasic: Number(document.getElementById('gr_max').value) || 0, travelLimit: Number(document.getElementById('gr_trv').value) || 0, noticeDays: Number(document.getElementById('gr_npd').value) || 30 });
  addCoAudit(co, 'Grade Added', `${code} — ${name}`); saveDB(); closeM(); toast('Grade added', 'ok'); render();
}
function deleteGrade(i) { const co = curCo(); co.grades.splice(i, 1); saveDB(); render(); }

function openLifecycleModal() {
  const co = curCo(); const emps = co.emps.filter(e => e.status !== 'Exited');
  if (!emps.length) return toast('No active employees', 'err');
  modal(`<div class="mhd"><h3>Record Employee Lifecycle Event</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      <label class="f">Employee *<select id="lc_emp">${emps.map(e => `<option value="${esc(e.id)}">${esc(e.code)} — ${esc(e.name)}</option>`).join('')}</select></label>
      <label class="f">Event Type *<select id="lc_type">${LIFECYCLE_TYPES.map(t => `<option>${t}</option>`).join('')}</select></label>
      <label class="f">Effective Date<input id="lc_date" type="date" value="${todayLocal()}"></label>
      <label class="f">New Designation (if Promotion)<input id="lc_des" placeholder="Optional"></label>
      <label class="f">New Location / Dept (if Transfer)<input id="lc_loc" placeholder="Optional"></label>
      <label class="f">New Basic Pay ₹ (if Increment)<input id="lc_basic" type="number" min="0" placeholder="Optional"></label>
      <label class="f" style="grid-column:1/-1">Remarks / Justification<textarea id="lc_note" rows="2"></textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" onclick="saveLifecycleEvent()">Apply &amp; Record</button></div>`, 'lg');
}
function saveLifecycleEvent() {
  const co = curCo();
  const emp = getEmp(co, document.getElementById('lc_emp').value);
  const type = document.getElementById('lc_type').value;
  const date = document.getElementById('lc_date').value || todayLocal();
  const des = document.getElementById('lc_des').value.trim();
  const loc = document.getElementById('lc_loc').value.trim();
  const basicRaw = document.getElementById('lc_basic').value.trim();
  const note = document.getElementById('lc_note').value.trim();
  if (!emp) return;
  let detail = note || type;
  if (type === 'Confirmation') { emp.status = 'Active'; emp.confirmDate = date; detail = `Probation confirmed effective ${dateLabel(date)}`; }
  if (des) { emp.des = des; detail = `Designation → ${des}`; }
  if (loc) { emp.workLocation = loc; detail += ` · Location → ${loc}`; }
  if (basicRaw !== '') { const nb = Number(basicRaw) || 0; detail += ` · Basic ${inr(emp.salary.basic)} → ${inr(nb)}`; emp.salary.basic = nb; }
  co.lifecycleEvents.unshift({ id: uid('lce'), empId: emp.id, type, date, detail, by: currentActorName() });
  emp.hist = emp.hist || []; emp.hist.push({ d: date, t: type, n: detail });
  addCoAudit(co, `Lifecycle: ${type}`, `${emp.code} — ${detail}`);
  saveDB(); closeM(); toast(`${type} recorded for ${emp.name}`, 'ok'); render();
}

/* =========================================================================
   7. COMP-OFF CREDITS (Holiday / Week-off Worked -> Leave Balance)
   ========================================================================= */
function compOffsHtml(co) {
  const me = curEmp(), canAppr = canPerm('approveLv', co) || isSA();
  const visIds = visibleEmpIds(co);
  const list = (co.compOffs || []).filter(x => canAppr && (isSA() || visIds.includes(x.empId)) || (me && x.empId === me.id));
  return `<div class="card">
    <div class="row-b mb12 wrap g8">
      <div><h3 style="margin:0">Compensatory Off (Comp-Off) Requests</h3><div class="xs mut">Request credit for working on a holiday or weekly off. Approved credits add automatically to CL/EL balance.</div></div>
      <button class="b pri sm" onclick="openCompOffModal()">${ic('plus')} Claim Comp-Off</button>
    </div>
    ${!list.length ? `<div class="empty">No comp-off requests submitted yet.</div>` : `<div class="tw"><table><thead><tr><th>Employee</th><th>Worked Date</th><th>Days</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead><tbody>${list.map(x => {
      const e = getEmp(co, x.empId);
      return `<tr><td><b>${esc(e?.name || '—')}</b><div class="xs mut mono">${esc(e?.code || '')}</div></td><td class="mono xs">${esc(x.date)}</td><td class="mono">${x.days}</td><td class="xs">${esc(x.reason)}</td><td><span class="pill ${x.status === 'Approved' ? 'ok' : x.status === 'Rejected' ? 'bad' : 'warn'}">${esc(x.status)}</span></td><td class="nowrap">${canAppr && x.status === 'Pending' ? `<button class="b sm" onclick="decideCompOff('${esc(x.id)}','Approved')">Approve</button> <button class="b g sm" onclick="decideCompOff('${esc(x.id)}','Rejected')">Reject</button>` : '—'}</td></tr>`;
    }).join('')}</tbody></table></div>`}
  </div>`;
}
function openCompOffModal() {
  const co = curCo(), me = curEmp();
  const emps = co.emps.filter(e => e.status !== 'Exited');
  if (!me && !emps.length) return toast('No employees found', 'err');
  modal(`<div class="mhd"><h3>Claim Compensatory Off</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      ${me ? `<input type="hidden" id="co_emp" value="${esc(me.id)}">` : `<label class="f">Employee<select id="co_emp">${emps.map(e => `<option value="${esc(e.id)}">${esc(e.code)} — ${esc(e.name)}</option>`).join('')}</select></label>`}
      <label class="f">Worked Date (Holiday / Week-off) *<input id="co_dt" type="date" value="${todayLocal()}"></label>
      <label class="f">Credit Days<select id="co_dy"><option value="1">1.0 Full Day</option><option value="0.5">0.5 Half Day</option></select></label>
      <label class="f" style="grid-column:1/-1">Work / Justification *<textarea id="co_rsn" rows="2"></textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" onclick="saveCompOff()">Submit Claim</button></div>`);
}
function saveCompOff() {
  const co = curCo(), me = curEmp();
  const reason = document.getElementById('co_rsn').value.trim();
  if (!reason) return toast('Reason is required', 'err');
  co.compOffs.unshift({ id: uid('coff'), empId: document.getElementById('co_emp').value || me?.id || '', date: document.getElementById('co_dt').value || todayLocal(), days: Number(document.getElementById('co_dy').value) || 1, reason, status: 'Pending', createdAt: todayLocal() });
  saveDB(); closeM(); toast('Comp-off claim submitted', 'ok'); render();
}
function decideCompOff(id, st) {
  const co = curCo(); const x = co.compOffs.find(c => c.id === id); if (!x) return;
  x.status = st;
  if (st === 'Approved') {
    const targetCode = co.leavePolicies.find(p => p.code === 'CL')?.code || co.leavePolicies.find(p => p.paid && p.code !== 'LOP')?.code;
    if (targetCode) {
      ensureEmpBalances(co, x.empId);
      co.balances[x.empId][targetCode].adj = (Number(co.balances[x.empId][targetCode].adj) || 0) + Number(x.days || 1);
    }
  }
  addCoAudit(co, `Comp-Off ${st}`, `${getEmp(co, x.empId)?.code || ''} ${x.days}d (${x.date})`);
  saveDB(); toast(`Comp-off ${st}`, 'ok'); render();
}

/* =========================================================================
   8. EMPLOYEE SUGGESTION BOX
   ========================================================================= */
function suggestionsHtml(co) {
  const canRes = canPerm('resolveTix', co) || isSA();
  const list = co.suggestions || [];
  return `<div class="card mt16">
    <div class="card-hd"><h3>Employee Suggestion Box (${list.length})</h3><button class="b g sm" onclick="openSuggestionModal()">${ic('messageSquare', 'i sm')} Submit Suggestion</button></div>
    ${!list.length ? '<div class="xs mut">No suggestions submitted yet.</div>' : `<div class="tw"><table><thead><tr><th>Date</th><th>Submitted By</th><th>Suggestion</th><th>Status</th>${canRes ? '<th>Action</th>' : ''}</tr></thead><tbody>${list.map(s => `<tr><td class="mono xs">${esc(s.date)}</td><td class="xs">${s.anonymous ? 'Anonymous' : esc(s.by)}</td><td class="sm">${esc(s.text)}</td><td><span class="pill ${s.status === 'Actioned' ? 'ok' : 'info'}">${esc(s.status)}</span></td>${canRes ? `<td class="nowrap"><button class="b g sm" onclick="updateSuggestionStatus('${esc(s.id)}','Actioned')">Mark Actioned</button></td>` : ''}</tr>`).join('')}</tbody></table></div>`}
  </div>`;
}
function openSuggestionModal() {
  modal(`<div class="mhd"><h3>Submit Suggestion</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <label class="f">Your Idea or Feedback *<textarea id="sg_txt" rows="4" placeholder="Share suggestions to improve workplace, policies, or tools..."></textarea></label>
    <label class="chk-box mt8"><input id="sg_anon" type="checkbox"><span>Submit anonymously</span></label>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" onclick="saveSuggestion()">Submit</button></div>`);
}
function saveSuggestion() {
  const co = curCo(); const text = document.getElementById('sg_txt').value.trim();
  if (!text) return toast('Enter your suggestion', 'err');
  co.suggestions.unshift({ id: uid('sg'), text, anonymous: document.getElementById('sg_anon').checked, by: currentActorName(), date: todayLocal(), status: 'Open' });
  saveDB(); closeM(); toast('Suggestion submitted', 'ok'); render();
}
function updateSuggestionStatus(id, st) {
  const co = curCo(); const s = co.suggestions.find(x => x.id === id); if (!s) return;
  s.status = st; saveDB(); toast('Updated', 'ok'); render();
}

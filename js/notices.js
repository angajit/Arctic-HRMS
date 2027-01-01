/* ===== Arctic HRMS — Employee Notice Alerts & Admin-Managed Profile Restrictions ===== */
'use strict';

const PROFILE_RESTRICTIONS = [
  ['manualPunch', 'Manual Punch In / Out', 'Prevents recording manual check-in or check-out'],
  ['regularization', 'Attendance Regularization', 'Prevents submitting missed punch / regularization requests'],
  ['applyLeave', 'Leave Applications', 'Prevents submitting new leave requests'],
  ['applyLoan', 'Staff Loan Requests', 'Prevents submitting new loan applications'],
  ['submitExpense', 'Expense Claims', 'Prevents submitting reimbursement claims'],
  ['viewPayslip', 'Payslip Access', 'Prevents opening or downloading personal payslips'],
  ['editProfile', 'Profile & ID Details', 'Prevents editing personal or ID card information'],
  ['raiseTicket', 'Helpdesk Tickets', 'Prevents raising new support tickets']
];

const ALERT_TONES = [
  ['notice', 'Office Notice', 'megaphone'],
  ['info', 'Information', 'info'],
  ['warn', 'Attention', 'warn'],
  ['urgent', 'Urgent', 'alertCircle']
];

function canManageAlertsAndRestrictions(co = curCo()) {
  if (!co) return false;
  if (typeof isManagingDirectorActor === 'function' && isManagingDirectorActor()) return false;
  const rk = currentRoleKey();
  return isSA() || rk === 'coAdmin' || rk === 'hr' || canPerm('manageUsers', co) || canPerm('editCompany', co);
}

function canManageRestrictions(co = curCo()) {
  if (!co) return false;
  if (typeof isManagingDirectorActor === 'function' && isManagingDirectorActor()) return false;
  const rk = currentRoleKey();
  return isSA() || rk === 'coAdmin' || rk === 'hr' || canPerm('manageUsers', co) || canPerm('editEmp', co);
}

function _alertToneMeta(tone) {
  return ALERT_TONES.find(t => t[0] === tone) || ALERT_TONES[0];
}

function getActiveAlertsForEmp(co, emp) {
  if (!co || !emp) return [];
  co.empAlerts = Array.isArray(co.empAlerts) ? co.empAlerts : [];
  const today = todayLocal();
  return co.empAlerts.filter(a => {
    if (!a || a.active === false) return false;
    if (a.startsAt && a.startsAt > today) return false;
    if (a.endsAt && a.endsAt < today) return false;
    const matchTarget = a.target === 'all' || (Array.isArray(a.target) && a.target.includes(emp.id));
    if (!matchTarget) return false;
    if (Array.isArray(a.dismissedBy) && a.dismissedBy.includes(emp.id)) return false;
    return true;
  }).slice().reverse();
}

function dismissEmpAlert(coId, alertId, empId) {
  const co = getCo(coId);
  const a = (co?.empAlerts || []).find(x => x.id === alertId);
  if (!a || !empId) return;
  a.dismissedBy = Array.isArray(a.dismissedBy) ? a.dismissedBy : [];
  if (!a.dismissedBy.includes(empId)) a.dismissedBy.push(empId);
  const card = document.querySelector(`[data-emp-alert="${alertId}"]`);
  addCoAudit(co, 'Notice Dismissed', `${a.title} by ${getEmp(co, empId)?.code || empId}`);
  saveDB();
  if (card) {
    card.classList.add('is-closing');
    setTimeout(() => render(), 180);
  } else {
    render();
  }
}

function empAlertsBannerHtml(co, emp) {
  const items = getActiveAlertsForEmp(co, emp);
  if (!items.length) return '';
  return `<div class="notice-stack mb12">${items.map(a => {
    const [tone, defLabel, iconName] = _alertToneMeta(a.tone);
    const label = a.label || defLabel;
    const canClose = a.dismissible !== false;
    return `<div class="notice-card tone-${esc(tone)}" data-emp-alert="${esc(a.id)}" role="status" aria-live="polite">
      <div class="notice-card-ic">${ic(iconName)}</div>
      <div class="notice-card-body">
        <div class="notice-card-title">${esc(a.title)}</div>
        <div class="notice-card-msg">${esc(a.message)}</div>
        <div class="notice-card-ft">
          <span class="notice-card-tag">${ic('checkCircle', 'i sm')}<span>${esc(label)}</span></span>
          <button type="button" class="notice-card-link" onclick="openEmpAlertDetailModal('${co.id}','${esc(a.id)}')">See Details</button>
        </div>
      </div>
      ${canClose ? `<button type="button" class="notice-card-close" title="Dismiss notice" aria-label="Dismiss notice" onclick="dismissEmpAlert('${co.id}','${esc(a.id)}','${esc(emp.id)}')">${ic('close')}</button>` : ''}
    </div>`;
  }).join('')}</div>`;
}

let _shownPopupAlertIds = new Set();

function maybeShowEmpAlertPopup(co, emp) {
  if (!co || !emp) return;
  if (document.querySelector('.mask')) return;
  const pending = getActiveAlertsForEmp(co, emp).filter(a => a.popup !== false && !_shownPopupAlertIds.has(`${emp.id}|${a.id}`));
  if (!pending.length) return;
  const a = pending[0];
  _shownPopupAlertIds.add(`${emp.id}|${a.id}`);
  const [tone, defLabel, iconName] = _alertToneMeta(a.tone);
  const label = a.label || defLabel;
  const canClose = a.dismissible !== false;
  const m = modal(`<div class="mhd">
    <div class="row" style="gap:10px;align-items:center">
      <div class="notice-card-ic tone-${esc(tone)}" style="width:42px;height:42px;border-radius:11px">${ic(iconName)}</div>
      <div><h3 style="margin:0">${esc(a.title)}</h3><div class="mu xs-t">${esc(label)}${a.createdAt ? ` &middot; ${dateLabel(a.createdAt)}` : ''}</div></div>
    </div>
    ${canClose ? `<button class="mclose" aria-label="Dismiss notice" title="Dismiss notice" id="nap_x">${ic('close')}</button>` : ''}
  </div>
  <div class="notice-detail-body">${esc(a.message).replace(/\n/g, '<br>')}</div>
  ${a.endsAt ? `<div class="mu xs-t mt12">Shown through ${dateLabel(a.endsAt)}</div>` : ''}
  <div class="mft">
    ${canClose ? `<button class="b pri" id="nap_ok">Got it</button>` : ''}
  </div>`);
  const dismiss = () => {
    m.remove();
    dismissEmpAlert(co.id, a.id, emp.id);
  };
  m.querySelector('#nap_x')?.addEventListener('click', dismiss);
  m.querySelector('#nap_ok')?.addEventListener('click', dismiss);
}

function openEmpAlertDetailModal(coId, alertId) {
  const co = getCo(coId);
  const a = (co?.empAlerts || []).find(x => x.id === alertId);
  if (!a) return;
  const me = curEmp();
  const [tone, defLabel, iconName] = _alertToneMeta(a.tone);
  const label = a.label || defLabel;
  const canDismiss = me && a.dismissible !== false && !(a.dismissedBy || []).includes(me.id);
  const m = modal(`<div class="mhd">
    <div class="row" style="gap:10px;align-items:center">
      <div class="notice-card-ic tone-${esc(tone)}" style="width:40px;height:40px;border-radius:10px">${ic(iconName)}</div>
      <div><h3 style="margin:0">${esc(a.title)}</h3><div class="mu xs-t">${esc(label)} &middot; Posted ${dateLabel(a.createdAt || todayLocal())}${a.by ? ` by ${esc(a.by)}` : ''}</div></div>
    </div>
    <button class="mclose" onclick="closeM()">${ic('close')}</button>
  </div>
  <div class="notice-detail-body">${esc(a.message).replace(/\n/g, '<br>')}</div>
  ${a.endsAt ? `<div class="mu xs-t mt12">Shown through ${dateLabel(a.endsAt)}</div>` : ''}
  <div class="mft">
    ${canDismiss ? `<button class="b g" id="na_dismiss">${ic('close')} Dismiss</button>` : ''}
    <button class="b pri" onclick="closeM()">Close</button>
  </div>`);
  m.querySelector('#na_dismiss')?.addEventListener('click', () => {
    m.remove();
    dismissEmpAlert(co.id, a.id, me.id);
  });
}

function openManageAlertModal(coId, alertId = null, presetEmpId = null) {
  const co = getCo(coId || curCo()?.id); if (!co) return;
  if (!canManageAlertsAndRestrictions(co)) { toast('Permission required to manage notices', 'err'); return; }
  co.empAlerts = Array.isArray(co.empAlerts) ? co.empAlerts : [];
  const existing = alertId ? co.empAlerts.find(x => x.id === alertId) : null;
  const initTargetAll = existing ? existing.target === 'all' : !presetEmpId;
  const initIds = existing && Array.isArray(existing.target) ? existing.target : (presetEmpId ? [presetEmpId] : []);
  const emps = (co.emps || []).filter(e => e.status !== 'Exited');

  const m = modal(`<div class="mhd">
    <div><h3>${existing ? 'Edit Employee Notice' : 'Send Employee Notice'}</h3><div class="mu sm-t">Displays a dismissible notice box on the employee's screen when they open the app.</div></div>
    <button class="mclose" onclick="closeM()">${ic('close')}</button>
  </div>
  <div class="fg">
    <label class="lb span2">Title *<input id="ea_title" maxlength="100" placeholder="e.g. Holiday Notice / Policy Update / Document Submission" value="${esc(existing?.title || '')}"></label>
    <label class="lb span2">Message *<textarea id="ea_msg" rows="3" placeholder="Write the notice message clearly...">${esc(existing?.message || '')}</textarea></label>
    <label class="lb">Category Label<input id="ea_lbl" maxlength="32" placeholder="e.g. Office Notice" value="${esc(existing?.label || 'Office Notice')}"></label>
    <label class="lb">Style<select id="ea_tone">${ALERT_TONES.map(([k, l]) => `<option value="${k}" ${(existing?.tone || 'notice') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    <label class="lb">Start Date (optional)<input id="ea_start" type="date" value="${esc(existing?.startsAt || '')}"></label>
    <label class="lb">End Date (optional)<input id="ea_end" type="date" value="${esc(existing?.endsAt || '')}"></label>
    <label class="lb span2">Recipients
      <select id="ea_scope">
        <option value="all" ${initTargetAll ? 'selected' : ''}>All Employees</option>
        <option value="selected" ${!initTargetAll ? 'selected' : ''}>Selected Employees</option>
      </select>
    </label>
    <div id="ea_pick_wrap" class="span2" style="${initTargetAll ? 'display:none' : ''}">
      <div class="mu xs-t mb8">Select employees who should see this notice:</div>
      <div class="emp-pick-grid">${emps.map(e => `<label class="emp-pick-item"><input type="checkbox" class="ea_emp_cb" value="${e.id}" ${initIds.includes(e.id) ? 'checked' : ''}><span><b>${esc(e.name)}</b> <span class="mu xs-t">(${esc(e.code)})</span></span></label>`).join('')}</div>
    </div>
    <label class="perm-item span2"><input type="checkbox" id="ea_popup" ${existing?.popup !== false ? 'checked' : ''}><span>Show as pop-up text box when employee opens portal</span></label>
    <label class="perm-item span2"><input type="checkbox" id="ea_dis" ${existing?.dismissible !== false ? 'checked' : ''}><span>Allow employees to dismiss with the &times; button</span></label>
    ${existing ? `<label class="perm-item span2"><input type="checkbox" id="ea_reset_dis"><span>Show again to employees who already dismissed this notice</span></label>` : ''}
  </div>
  <div class="mft">
    ${existing ? `<button class="b bad-g" id="ea_del">${ic('trash')} Remove Notice</button>` : ''}
    <button class="b g" onclick="closeM()">Cancel</button>
    <button class="b pri" id="ea_save">${existing ? 'Save Changes' : 'Send Notice'}</button>
  </div>`, 'lg');

  m.querySelector('#ea_scope').onchange = ev => {
    m.querySelector('#ea_pick_wrap').style.display = ev.target.value === 'selected' ? '' : 'none';
  };
  m.querySelector('#ea_del')?.addEventListener('click', () => {
    m.remove();
    deleteEmpAlert(co.id, existing.id);
  });
  m.querySelector('#ea_save').onclick = () => {
    const title = m.querySelector('#ea_title').value.trim();
    const message = m.querySelector('#ea_msg').value.trim();
    if (!title || !message) { toast('Title and message are required', 'err'); return; }
    const scope = m.querySelector('#ea_scope').value;
    const picked = [...m.querySelectorAll('.ea_emp_cb:checked')].map(cb => cb.value);
    if (scope === 'selected' && !picked.length) { toast('Select at least one employee', 'err'); return; }
    const startsAt = m.querySelector('#ea_start').value;
    const endsAt = m.querySelector('#ea_end').value;
    if (startsAt && endsAt && endsAt < startsAt) { toast('End date cannot be before start date', 'err'); return; }

    const payload = {
      title,
      message,
      label: m.querySelector('#ea_lbl').value.trim() || 'Office Notice',
      tone: m.querySelector('#ea_tone').value,
      startsAt,
      endsAt,
      target: scope === 'all' ? 'all' : picked,
      popup: !!m.querySelector('#ea_popup').checked,
      dismissible: !!m.querySelector('#ea_dis').checked,
      updatedAt: todayLocal()
    };

    if (existing) {
      Object.assign(existing, payload);
      if (m.querySelector('#ea_reset_dis')?.checked) {
        existing.dismissedBy = [];
        _shownPopupAlertIds.forEach(k => { if (k.endsWith(`|${existing.id}`)) _shownPopupAlertIds.delete(k); });
      }
      addCoAudit(co, 'Notice Updated', title);
      toast('Notice updated', 'ok');
    } else {
      co.empAlerts.push({
        id: uid('al'),
        ...payload,
        dismissedBy: [],
        active: true,
        by: currentActorName(),
        createdAt: todayLocal()
      });
      addCoAudit(co, 'Notice Created', `${title} (${scope === 'all' ? 'All Employees' : `${picked.length} selected`})`);
      toast('Notice sent', 'ok');
    }
    saveDB(); m.remove(); render();
  };
}

function toggleEmpAlertActive(coId, alertId) {
  const co = getCo(coId);
  const a = (co?.empAlerts || []).find(x => x.id === alertId);
  if (!a || !canManageAlertsAndRestrictions(co)) return;
  a.active = a.active === false;
  addCoAudit(co, a.active ? 'Notice Activated' : 'Notice Paused', a.title);
  saveDB(); toast(a.active ? 'Notice active' : 'Notice hidden', 'ok'); render();
}

function deleteEmpAlert(coId, alertId) {
  const co = getCo(coId);
  const idx = (co?.empAlerts || []).findIndex(x => x.id === alertId);
  if (idx < 0 || !canManageAlertsAndRestrictions(co)) return;
  const a = co.empAlerts[idx];
  confirmDlg('Remove Notice?', `Remove <b>${esc(a.title)}</b> from all employee screens?`, () => {
    co.empAlerts.splice(idx, 1);
    addCoAudit(co, 'Notice Removed', a.title);
    saveDB(); toast('Notice removed', 'ok'); render();
  }, 'Remove', 'bad');
}

function adminAlertsSectionHtml(co) {
  if (!canManageAlertsAndRestrictions(co)) return '';
  const list = (co.empAlerts || []).slice().reverse();
  const today = todayLocal();
  return `<div class="card sec">
    <div class="card-hd">
      <div><h3>Employee Notice Alerts (${list.length})</h3><div class="mu sm-t">Dismissible notice boxes displayed when employees open the app.</div></div>
      <button class="b pri sm" onclick="openManageAlertModal('${co.id}')">${ic('plus')} New Notice Alert</button>
    </div>
    ${list.length ? `<div class="tw"><table>
      <thead><tr><th>Notice</th><th>Recipients</th><th>Schedule</th><th>Dismissed</th><th>Status</th><th></th></tr></thead>
      <tbody>${list.map(a => {
        const recTxt = a.target === 'all' ? 'All Employees' : `${(a.target || []).length} employee${(a.target || []).length === 1 ? '' : 's'}`;
        const schTxt = (a.startsAt || a.endsAt) ? `${a.startsAt ? dateLabel(a.startsAt) : 'Now'} – ${a.endsAt ? dateLabel(a.endsAt) : 'Open'}` : 'Active until removed';
        const expired = a.endsAt && a.endsAt < today;
        const statusCls = a.active === false ? 'mu' : expired ? 'warn' : 'ok';
        const statusLbl = a.active === false ? 'Hidden' : expired ? 'Ended' : 'Active';
        return `<tr>
          <td class="wrap"><b>${esc(a.title)}</b><div class="mu xs-t">${esc(a.message)}</div></td>
          <td>${esc(recTxt)}</td>
          <td class="xs-t">${esc(schTxt)}</td>
          <td class="mono xs-t">${(a.dismissedBy || []).length}</td>
          <td><span class="pill ${statusCls}">${statusLbl}</span></td>
          <td class="n" style="white-space:nowrap">
            <button class="b g sm" title="Edit" onclick="openManageAlertModal('${co.id}','${esc(a.id)}')">${ic('edit')}</button>
            <button class="b g sm" onclick="toggleEmpAlertActive('${co.id}','${esc(a.id)}')">${a.active === false ? 'Show' : 'Hide'}</button>
            <button class="b bad-g sm" title="Remove" onclick="deleteEmpAlert('${co.id}','${esc(a.id)}')">${ic('trash')}</button>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>` : '<div class="mu sm-t">No employee notice alerts configured. Click <b>New Notice Alert</b> to display one.</div>'}
  </div>`;
}

/* === PROFILE RESTRICTIONS (ADMIN-MANAGED) === */
function activeRestrictionKeys(emp) {
  if (!emp || !emp.restrictions || typeof emp.restrictions !== 'object') return [];
  if (emp.restrictionUntil && emp.restrictionUntil < todayLocal()) return [];
  return PROFILE_RESTRICTIONS.map(([k]) => k).filter(k => !!emp.restrictions[k]);
}

function hasRestriction(emp, key) {
  if (!emp || !emp.restrictions) return false;
  if (emp.restrictionUntil && emp.restrictionUntil < todayLocal()) return false;
  return !!emp.restrictions[key];
}

function checkRestriction(emp, key, actionLabel = 'This action') {
  if (!hasRestriction(emp, key)) return false;
  const note = emp.restrictionNote ? ` — ${emp.restrictionNote}` : '';
  const until = emp.restrictionUntil ? ` (until ${dateLabel(emp.restrictionUntil)})` : '';
  toast(`${actionLabel} is currently restricted by your admin${until}${note}`, 'err');
  return true;
}

function openEmpRestrictionsModal(coId, empId) {
  const co = getCo(coId); const e = getEmp(co, empId);
  if (!co || !e || !canManageRestrictions(co)) return;
  const r = e.restrictions || {};
  const activeCount = activeRestrictionKeys(e).length;
  const m = modal(`<div class="mhd">
    <div><h3>Profile Restrictions — ${esc(e.name)}</h3><div class="mu sm-t">Control which actions are restricted for ${esc(e.code)}. Changes take effect immediately.</div></div>
    <button class="mclose" onclick="closeM()">${ic('close')}</button>
  </div>
  <div class="restrict-list mb12">${PROFILE_RESTRICTIONS.map(([k, lbl, desc]) => `<label class="restrict-item">
    <input type="checkbox" class="rst_cb" value="${k}" ${r[k] ? 'checked' : ''}>
    <div><b>${esc(lbl)}</b><div class="mu xs-t">${esc(desc)}</div></div>
  </label>`).join('')}</div>
  <div class="fg">
    <label class="lb">Effective Until (optional)<input id="rst_until" type="date" value="${esc(e.restrictionUntil || '')}"></label>
    <label class="lb">Reason / Note (shown to employee)<input id="rst_note" placeholder="e.g. Contact HR before submitting requests" value="${esc(e.restrictionNote || '')}"></label>
  </div>
  <div class="mft">
    ${activeCount ? `<button class="b bad-g" id="rst_clear">Clear All</button>` : ''}
    <button class="b g" onclick="closeM()">Cancel</button>
    <button class="b pri" id="rst_save">Save Restrictions</button>
  </div>`, 'lg');

  m.querySelector('#rst_clear')?.addEventListener('click', () => {
    e.restrictions = {};
    e.restrictionNote = '';
    e.restrictionUntil = '';
    e.hist = e.hist || [];
    e.hist.push({ d: todayLocal(), t: 'Restrictions Cleared', n: `Cleared by ${currentActorName()}` });
    addCoAudit(co, 'Restrictions Cleared', e.code);
    saveDB(); m.remove(); toast('All profile restrictions cleared', 'ok'); openEmpProfileModal(co.id, e.id);
  });

  m.querySelector('#rst_save').onclick = () => {
    const next = {};
    const pickedLabels = [];
    m.querySelectorAll('.rst_cb').forEach(cb => {
      if (cb.checked) {
        next[cb.value] = true;
        const meta = PROFILE_RESTRICTIONS.find(x => x[0] === cb.value);
        if (meta) pickedLabels.push(meta[1]);
      }
    });
    const until = m.querySelector('#rst_until').value;
    const note = m.querySelector('#rst_note').value.trim();
    e.restrictions = next;
    e.restrictionUntil = pickedLabels.length ? until : '';
    e.restrictionNote = pickedLabels.length ? note : '';
    e.hist = e.hist || [];
    e.hist.push({
      d: todayLocal(),
      t: pickedLabels.length ? 'Restrictions Updated' : 'Restrictions Cleared',
      n: pickedLabels.length ? `${pickedLabels.join(', ')}${until ? ` (until ${until})` : ''}` : `Cleared by ${currentActorName()}`
    });
    addCoAudit(co, 'Restrictions Updated', `${e.code}: ${pickedLabels.length ? pickedLabels.join(', ') : 'None'}`);
    saveDB(); m.remove(); toast(pickedLabels.length ? 'Profile restrictions saved' : 'No restrictions active', 'ok'); openEmpProfileModal(co.id, e.id);
  };
}

function empProfileAlertsAndRestrictionsHtml(co, e) {
  const canRst = canManageRestrictions(co);
  const canAlt = canManageAlertsAndRestrictions(co);
  const rstKeys = activeRestrictionKeys(e);
  const empAlerts = (co.empAlerts || []).filter(a =>
    a.active !== false &&
    (!a.endsAt || a.endsAt >= todayLocal()) &&
    (a.target === 'all' || (Array.isArray(a.target) && a.target.includes(e.id)))
  );

  if (!canRst && !canAlt && !rstKeys.length) return '';

  const rstTags = rstKeys.map(k => {
    const meta = PROFILE_RESTRICTIONS.find(x => x[0] === k);
    return `<span class="pill bad">${ic('lock', 'i sm')} ${esc(meta ? meta[1] : k)}</span>`;
  }).join('');

  return `<div class="card sec" style="padding:12px 14px">
    <div class="card-hd" style="margin-bottom:8px">
      <b class="sm-t">Restrictions &amp; Notices</b>
      <div class="row" style="gap:6px">
        ${canAlt ? `<button type="button" class="b g sm" onclick="closeM();openManageAlertModal('${co.id}',null,'${e.id}')">${ic('megaphone')} Send Notice</button>` : ''}
        ${canRst ? `<button type="button" class="b ${rstKeys.length ? 'bad-g' : 'g'} sm" onclick="closeM();openEmpRestrictionsModal('${co.id}','${e.id}')">${ic('lock')} ${rstKeys.length ? `Manage (${rstKeys.length})` : 'Add Restrictions'}</button>` : ''}
      </div>
    </div>
    ${rstKeys.length
      ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:${e.restrictionNote || e.restrictionUntil ? '6px' : '0'}">${rstTags}</div>${(e.restrictionNote || e.restrictionUntil) ? `<div class="mu xs-t">${e.restrictionUntil ? `Effective until ${dateLabel(e.restrictionUntil)}` : ''}${e.restrictionUntil && e.restrictionNote ? ' · ' : ''}${esc(e.restrictionNote || '')}</div>` : ''}`
      : `<div class="mu xs-t">No active restrictions on this profile.</div>`}
    ${canAlt && empAlerts.length ? `<div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--bd)">
      <div class="mu xs-t mb8"><b>Active Notices (${empAlerts.length})</b></div>
      <div style="display:grid;gap:6px">${empAlerts.map(a => `<div class="row" style="justify-content:space-between;gap:8px">
        <span class="xs-t"><b>${esc(a.title)}</b>${(a.dismissedBy || []).includes(e.id) ? ' <span class="mu">(dismissed)</span>' : ''}${a.endsAt ? ` <span class="mu">· until ${dateLabel(a.endsAt)}</span>` : ''}</span>
        <span class="row" style="gap:4px"><button type="button" class="b g sm" onclick="closeM();openManageAlertModal('${co.id}','${esc(a.id)}')">${ic('edit')}</button><button type="button" class="b bad-g sm" onclick="deleteEmpAlert('${co.id}','${esc(a.id)}')">${ic('trash')}</button></span>
      </div>`).join('')}</div>
    </div>` : ''}
  </div>`;
}

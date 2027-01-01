/* ===== Arctic HRMS — Enterprise Modules: Documents & Letters, Assets, Performance, Separation & FnF ===== */
'use strict';

let docsSubTab = 'policies', assetsSubTab = 'my', perfSubTab = 'goals', exitSubTab = 'my';
let letterTypeState = 'offer', letterEmpIdState = '', letterShowLogo = true, letterShowSig = false;

const DOC_CATEGORIES = ['ID Proof (Aadhaar)', 'PAN Card', 'Passport / Visa', 'Education Certificate', 'Offer / Appointment', 'Experience / Relieving', 'Bank Proof / Cheque', 'Medical / Insurance', 'Address Proof', 'Other'];
const ASSET_CATEGORIES = ['Laptop', 'Desktop / Monitor', 'Mobile Phone', 'Access Card / ID', 'SIM Card', 'Vehicle', 'Tools / Equipment', 'Furniture', 'Uniform / PPE', 'Other'];
const ASSET_STATUSES = ['Available', 'Assigned', 'Under Repair', 'Retired'];
const EXIT_TYPES = ['Resignation', 'Termination', 'Retirement', 'Contract Completion', 'Absconding'];
const EXIT_STATUSES = ['Pending Review', 'Notice Period', 'Clearance Pending', 'Settled', 'Withdrawn', 'Rejected'];

function canManageDocs(co = curCo()) { return !!co && (isSA() || canPerm('manageDocs', co) || ['coAdmin', 'hr'].includes(currentRoleKey())); }
function canManageAssets(co = curCo()) { return !!co && (isSA() || canPerm('manageAssets', co) || ['coAdmin', 'hr'].includes(currentRoleKey())); }
function canManagePerf(co = curCo()) { return !!co && (isSA() || canPerm('managePerf', co) || ['coAdmin', 'hr', 'upper', 'gm', 'mgr'].includes(currentRoleKey())); }
function canManageExits(co = curCo()) { return !!co && (isSA() || canPerm('manageExits', co) || ['coAdmin', 'hr', 'fin', 'upper'].includes(currentRoleKey())); }

function addDaysLocal(iso, days) {
  const d = parseLocalDate(iso || todayLocal());
  d.setDate(d.getDate() + (Number(days) || 0));
  return formatLocalDate(d);
}

function daysBetweenLocal(fromIso, toIso = todayLocal()) {
  if (!fromIso || !toIso) return 0;
  const a = parseLocalDate(fromIso);
  const b = parseLocalDate(toIso);
  return Math.round((b - a) / 86400000);
}

function generateAssetTag(co) {
  co.assetSeq = (Number(co.assetSeq) || 0) + 1;
  return `${co.prefix || 'CMP'}-AST-${String(co.assetSeq).padStart(3, '0')}`;
}

function letterHeadHtml(co, title, refNo, dateIso, bodyHtml, opts = {}) {
  const showLogo = opts.showLogo !== false && !!co.logo;
  const showSig = !!opts.showSig;
  const wmSrc = co.watermarkImg || co.logo || '';
  const showWm = opts.showWm !== false && co.settings?.docWatermark !== false && !!wmSrc;
  const wmOp = Math.min(0.18, Math.max(0.02, (Number(co.settings?.watermarkOpacity) || 6) / 100));
  const regParts = [];
  if (co.cin) regParts.push(`CIN: ${esc(co.cin)}`);
  if (co.gstin) regParts.push(`GSTIN: ${esc(co.gstin)}`);
  if (co.pan) regParts.push(`PAN: ${esc(co.pan)}`);
  const addrLine = [co.addr, co.city, co.state, co.pin].filter(Boolean).join(', ');
  const contactLine = [co.phone || co.mobile, co.email, co.website].filter(Boolean).join('  |  ');
  const sigImg = showSig && co.signatureImg ? `<img src="${co.signatureImg}" alt="Authorised Signatory" class="letter-sig-img">` : '<div class="letter-sig-space"></div>';

  return `<div class="letter-a4" id="printableLetter">
    <div class="letter-inner">
      ${showWm ? `<img src="${wmSrc}" alt="" aria-hidden="true" class="letter-wm" style="opacity:${wmOp.toFixed(2)}">` : ''}
      <div class="letter-hd">
        <div class="letter-hd-left">
          ${showLogo ? `<img src="${co.logo}" alt="${esc(co.name)} logo" class="letter-logo">` : ''}
          <div>
            <div class="letter-co-name">${esc(co.legal || co.name)}</div>
            ${addrLine ? `<div class="letter-co-meta">${esc(addrLine)}</div>` : ''}
            ${contactLine ? `<div class="letter-co-meta">${esc(contactLine)}</div>` : ''}
            ${regParts.length ? `<div class="letter-co-reg">${regParts.join('  ·  ')}</div>` : ''}
          </div>
        </div>
      </div>
      <div class="letter-rule"></div>
      <div class="letter-ref-row">
        <span><b>Ref:</b> ${esc(refNo)}</span>
        <span><b>Date:</b> ${esc(dateLabel(dateIso || todayLocal()))}</span>
      </div>
      <div class="letter-title">${esc(title)}</div>
      <div class="letter-body">${bodyHtml}</div>
      ${showSig ? `
      <div class="letter-sig-block">
        <div>
          <div class="letter-for">For ${esc(co.legal || co.name)}</div>
          ${sigImg}
          <div class="letter-sig-line">Authorised Signatory</div>
          <div class="letter-co-meta">Human Resources Department</div>
        </div>
      </div>` : `
      <div class="letter-auto-note">This is a computer-generated document issued by ${esc(co.legal || co.name)} and does not require a physical signature.</div>`}
    </div>
  </div>`;
}

function printElementById(elId, docTitle = 'Document') {
  const el = document.getElementById(elId);
  if (!el) return;
  const win = window.open('', '_blank', 'width=920,height=720');
  if (!win) { window.print(); return; }
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(docTitle)}</title>
    <link rel="stylesheet" href="styles.css">
    <style>body{background:#fff!important;margin:0;padding:12px}.letter-a4{box-shadow:none!important;margin:0 auto!important;max-width:100%!important}@media print{@page{margin:10mm}body{padding:0}}</style>
  </head><body>${el.outerHTML}<script>setTimeout(()=>window.print(),350);<\/script></body></html>`);
  win.document.close();
}

/* =========================================================================
   1. DOCUMENTS, POLICIES & FORMAL HR LETTERS (docsV)
   ========================================================================= */
let letterQuery = '', idCardOrient = 'h', idCardEmpIdState = '', idCardValidYears = 2, idCardShowWm = true, idCardShowSig = true;

const LETTER_TYPES = [
  ['offer', 'Appointment / Offer Letter', 'APPT'],
  ['confirmation', 'Confirmation Letter', 'CNF'],
  ['promotion', 'Promotion Letter', 'PRM'],
  ['increment', 'Increment / Revision Letter', 'INC'],
  ['transfer', 'Transfer / Relocation Letter', 'TRF'],
  ['employment', 'Employment Verification', 'EMP'],
  ['bonafide', 'Bonafide / NOC Letter', 'NOC'],
  ['salary', 'Salary Certificate', 'SAL'],
  ['relieving', 'Experience & Relieving Letter', 'REL'],
  ['termination', 'Termination Letter', 'TRM']
];
function letterTypeLabel(type) {
  return (LETTER_TYPES.find(t => t[0] === type) || [type, 'HR Letter'])[1];
}
function letterTypeCode(type) {
  return (LETTER_TYPES.find(t => t[0] === type) || [type, 'HR Letter', 'LTR'])[2];
}
function generateLetterRef(co, type) {
  co.letterSeq = (Number(co.letterSeq) || 0) + 1;
  return `${co.prefix || 'HR'}/${new Date().getFullYear()}/${letterTypeCode(type)}/${String(co.letterSeq).padStart(3, '0')}`;
}

function docsV() {
  const co = curCo();
  if (!co) return '';
  const me = curEmp();
  const canMgr = canManageDocs(co);
  const policies = co.policies || [];
  const allDocs = co.documents || [];
  const allIssued = co.issuedLetters || [];
  const visIds = visibleEmpIds(co);
  const visibleDocs = canMgr ? allDocs : allDocs.filter(d => d.empId === me?.id || visIds.includes(d.empId));
  const visibleLetters = (canMgr ? allIssued : allIssued.filter(l => l.empId === me?.id)).slice().reverse();
  const pendingDocs = allDocs.filter(d => d.status === 'Pending Review').length;

  const tabs = [
    ['policies', `Policies (${policies.length})`, 'doc'],
    ['vault', canMgr ? `Document Vault (${visibleDocs.length}${pendingDocs ? ` · ${pendingDocs} pending` : ''})` : 'My Documents', 'folder'],
    ['letters', canMgr ? `Issued Letters (${allIssued.length})` : `My Issued Letters (${visibleLetters.length})`, 'printer'],
    ['idcards', canMgr ? 'ID Cards' : 'My ID Card', 'shield']
  ];
  if (!tabs.some(t => t[0] === docsSubTab)) docsSubTab = tabs[0][0];

  let body = '';
  if (docsSubTab === 'policies') {
    const ackedCount = me ? policies.filter(p => (p.acks || []).some(a => a.empId === me.id)).length : 0;
    const reqAckCount = policies.filter(p => p.requiresAck).length;
    body = `
    <div class="stat-grid">
      <div class="stat"><div class="sl">Published Policies</div><div class="sv">${policies.length}</div></div>
      <div class="stat"><div class="sl">Mandatory Acknowledgment</div><div class="sv">${reqAckCount}</div></div>
      ${me ? `<div class="stat"><div class="sl">My Acknowledgments</div><div class="sv">${ackedCount} / ${policies.length}</div></div>` : `<div class="stat"><div class="sl">Total Active Staff</div><div class="sv">${co.emps.filter(e => e.status !== 'Exited').length}</div></div>`}
    </div>
    <div class="card">
      <div class="row-b mb12">
        <div><h3 style="margin:0">Company Policy Library</h3><div class="xs mut">HR policies, employee handbook, code of conduct, and compliance notices.</div></div>
        ${canMgr ? `<button class="b" onclick="openPolicyModal()">${ic('plus')} Add Policy</button>` : ''}
      </div>
      ${!policies.length ? `<div class="empty">${ic('doc', 'i lg')}<div>No company policies published yet.</div>${canMgr ? '<div class="xs mut mt6">Add Leave, Attendance, Code of Conduct, or Remote Work policies for employees to read and acknowledge.</div>' : ''}</div>` :
      `<div class="doc-grid">${policies.map(p => {
        const acks = p.acks || [];
        const myAck = me ? acks.find(a => a.empId === me.id) : null;
        const activeEmpCount = co.emps.filter(e => e.status !== 'Exited').length;
        return `<div class="doc-card">
          <div class="row-b">
            <span class="pill info">${esc(p.category || 'HR Policy')}</span>
            <span class="xs mut mono">v${esc(p.version || '1.0')}</span>
          </div>
          <div class="doc-title">${esc(p.title)}</div>
          <div class="xs mut">Effective: ${esc(dateLabel(p.effectiveDate))}${p.requiresAck ? ' · Mandatory acknowledgment' : ''}</div>
          <div class="sm mt8 doc-excerpt">${esc((p.content || '').slice(0, 180))}${(p.content || '').length > 180 ? '…' : ''}</div>
          <div class="row-b mt12 wrap g6">
            <span class="xs ${myAck ? 'ok-t' : 'mut'}">${me ? (myAck ? `${ic('checkCircle', 'i sm')} Acknowledged ${esc(dateLabel(myAck.date))}` : (p.requiresAck ? 'Pending your acknowledgment' : 'Read only')) : `${acks.length} / ${activeEmpCount} acknowledged`}</span>
            <div class="row g6">
              <button class="b g sm" onclick="viewPolicyModal('${esc(p.id)}')">View</button>
              ${me && p.requiresAck && !myAck ? `<button class="b sm" onclick="ackPolicy('${esc(p.id)}')">Acknowledge</button>` : ''}
              ${canMgr ? `<button class="b g sm" onclick="openPolicyModal('${esc(p.id)}')">Edit</button><button class="b g sm" onclick="deletePolicy('${esc(p.id)}')">${ic('trash', 'i sm')}</button>` : ''}
            </div>
          </div>
        </div>`;
      }).join('')}</div>`}
    </div>`;
  } else if (docsSubTab === 'vault') {
    const expiringSoon = visibleDocs.filter(d => d.expiryDate && daysBetweenLocal(todayLocal(), d.expiryDate) <= 30 && daysBetweenLocal(todayLocal(), d.expiryDate) >= 0).length;
    const expired = visibleDocs.filter(d => d.expiryDate && d.expiryDate < todayLocal()).length;
    body = `
    <div class="stat-grid">
      <div class="stat"><div class="sl">Stored Documents</div><div class="sv">${visibleDocs.length}</div></div>
      <div class="stat"><div class="sl">Verified</div><div class="sv">${visibleDocs.filter(d => d.status === 'Verified').length}</div></div>
      <div class="stat"><div class="sl">Pending Review</div><div class="sv">${visibleDocs.filter(d => d.status === 'Pending Review').length}</div></div>
      <div class="stat"><div class="sl">Expiring ≤30d / Expired</div><div class="sv ${expired ? 'bad-t' : expiringSoon ? 'warn-t' : ''}">${expiringSoon} / ${expired}</div></div>
    </div>
    <div class="card">
      <div class="row-b mb12 wrap g8">
        <div><h3 style="margin:0">${canMgr ? 'Employee Document Vault' : 'My Uploaded Documents'}</h3><div class="xs mut">KYC records, certificates, issued HR letters, bank proofs, and expiry tracking.</div></div>
        <div class="row g6">
          ${canMgr ? `<button class="b g sm" onclick="exportDocsCSV()">${ic('dl')} Export CSV</button>` : ''}
          <button class="b sm" onclick="openDocUploadModal()">${ic('plus')} Add Document</button>
        </div>
      </div>
      ${!visibleDocs.length ? `<div class="empty">${ic('folder', 'i lg')}<div>No documents uploaded yet.</div></div>` :
      `<div class="tw"><table><thead><tr><th>Document</th>${canMgr ? '<th>Employee</th>' : ''}<th>Category</th><th>Ref / No.</th><th>Expiry</th><th>Status</th><th>Action</th></tr></thead><tbody>
        ${visibleDocs.map(d => {
          const emp = getEmp(co, d.empId);
          const daysLeft = d.expiryDate ? daysBetweenLocal(todayLocal(), d.expiryDate) : null;
          const expHtml = !d.expiryDate ? '—' : daysLeft < 0 ? `<span class="bad-t">Expired (${esc(dateLabel(d.expiryDate))})</span>` : daysLeft <= 30 ? `<span class="warn-t">${esc(dateLabel(d.expiryDate))} (${daysLeft}d)</span>` : esc(dateLabel(d.expiryDate));
          const stCls = d.status === 'Verified' ? 'ok' : (d.status === 'Re-upload Required' || d.status === 'Revoked') ? 'bad' : 'warn';
          return `<tr>
            <td><b>${esc(d.title)}</b><div class="xs mut">${esc(dateLabel(d.uploadedAt))}${d.fileName ? ' · ' + esc(d.fileName) : ''}</div></td>
            ${canMgr ? `<td>${esc(emp?.name || '—')}<div class="xs mut mono">${esc(emp?.code || '')}</div></td>` : ''}
            <td>${esc(d.category)}</td>
            <td class="mono xs">${esc(d.docNo || '—')}</td>
            <td class="xs">${expHtml}</td>
            <td><span class="pill ${stCls}">${esc(d.status)}</span>${d.remarks ? `<div class="xs mut">${esc(d.remarks)}</div>` : ''}</td>
            <td class="nowrap">
              ${d.issuedLetterId ? `<button class="b g sm" onclick="openIssuedLetterModal('${esc(d.issuedLetterId)}')">View Letter</button>` : `<button class="b g sm" onclick="viewDocModal('${esc(d.id)}')">View</button>`}
              ${canMgr && !d.issuedLetterId && d.status !== 'Verified' ? `<button class="b sm" onclick="verifyDoc('${esc(d.id)}', 'Verified')">Verify</button>` : ''}
              ${canMgr && !d.issuedLetterId && d.status !== 'Re-upload Required' ? `<button class="b g sm" onclick="flagDocReupload('${esc(d.id)}')">Return</button>` : ''}
              ${(!d.issuedLetterId && (canMgr || (me && d.empId === me.id && d.status !== 'Verified'))) ? `<button class="b g sm" onclick="deleteDoc('${esc(d.id)}')">${ic('trash', 'i sm')}</button>` : ''}
            </td>
          </tr>`;
        }).join('')}
      </tbody></table></div>`}
    </div>`;
  } else if (docsSubTab === 'letters') {
    const q = letterQuery.toLowerCase();
    const rows = visibleLetters.filter(l => {
      if (!q) return true;
      const emp = getEmp(co, l.empId);
      return `${l.refNo} ${l.title} ${l.typeLabel} ${emp?.name || ''} ${emp?.code || ''} ${l.issuedBy || ''} ${l.status}`.toLowerCase().includes(q);
    });
    const issuedActive = visibleLetters.filter(l => l.status === 'Issued').length;
    const revokedCnt = visibleLetters.filter(l => l.status === 'Revoked').length;
    body = `
    <div class="stat-grid">
      <div class="stat"><div class="sl">${canMgr ? 'Total Issued' : 'My Issued Letters'}</div><div class="sv">${visibleLetters.length}</div></div>
      <div class="stat"><div class="sl">Active / Valid</div><div class="sv ok-t">${issuedActive}</div></div>
      <div class="stat"><div class="sl">Revoked</div><div class="sv ${revokedCnt ? 'bad-t' : ''}">${revokedCnt}</div></div>
    </div>
    <div class="card">
      <div class="row-b mb12 wrap g8">
        <div>
          <h3 style="margin:0">${canMgr ? 'Issued HR Letters Register' : 'My Issued Letters'}</h3>
          <div class="xs mut">${canMgr ? 'Letters are generated only when formally issued — each issued letter gets a permanent Ref No., frozen A4 copy, Vault sync, timeline log, and cloud backup sync.' : 'Official HR letters formally issued to you by your organization. Draft templates are not visible here.'}</div>
        </div>
        <div class="row g6">
          ${canMgr ? `<button class="b g sm" onclick="exportIssuedLettersCSV()">${ic('dl')} Export CSV</button>` : ''}
          ${canMgr ? `<button class="b pri sm" onclick="openIssueLetterModal()">${ic('plus')} Issue New Letter</button>` : ''}
        </div>
      </div>
      <div class="row mb12">
        <input id="ltr_q_inp" style="min-width:240px" placeholder="Search ref no., employee, letter type..." value="${esc(letterQuery)}" oninput="letterQuery=this.value;renderKeepFocus('ltr_q_inp')">
      </div>
      ${!rows.length ? `<div class="empty">${ic('printer', 'i lg')}<div><b>${visibleLetters.length ? 'No matching issued letters' : 'No HR letters issued yet'}</b><p>${canMgr ? 'Click "Issue New Letter" to select an employee, fill details, confirm, and auto-sync the issued letter.' : 'Letters formally issued to you by HR will appear here automatically.'}</p></div></div>` :
      `<div class="tw"><table>
        <thead><tr><th>Ref No.</th>${canMgr ? '<th>Employee</th>' : ''}<th>Letter Type</th><th>Effective Date</th><th>Issued On / By</th><th>Status</th><th class="n">Action</th></tr></thead>
        <tbody>${rows.map(l => {
          const emp = getEmp(co, l.empId);
          return `<tr>
            <td><span class="code-tag">${esc(l.refNo)}</span></td>
            ${canMgr ? `<td><b>${esc(emp?.name || l.empName || '—')}</b><div class="xs mut mono">${esc(emp?.code || l.empCode || '')}</div></td>` : ''}
            <td><b>${esc(l.typeLabel || letterTypeLabel(l.type))}</b>${l.subject ? `<div class="xs mut">${esc(l.subject)}</div>` : ''}</td>
            <td>${esc(dateLabel(l.effectiveDate))}</td>
            <td class="xs">${esc(l.issuedAt)}<div class="mut">${esc(l.issuedBy || '—')}</div></td>
            <td><span class="pill ${l.status === 'Issued' ? 'ok' : 'bad'}">${esc(l.status)}</span>${l.revokeReason ? `<div class="xs bad-t">${esc(l.revokeReason)}</div>` : ''}</td>
            <td class="n nowrap">
              <button class="b g sm" onclick="openIssuedLetterModal('${esc(l.id)}')">${ic('printer', 'i sm')} View / Print</button>
              ${canMgr && l.status === 'Issued' ? `<button class="b bad-g sm" onclick="revokeIssuedLetterModal('${esc(l.id)}')">Revoke</button>` : ''}
            </td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`}
    </div>`;
  } else if (docsSubTab === 'idcards') {
    body = idCardsTabHtml(co, me, canMgr);
  }

  return `<div class="tabs mb14">${tabs.map(([k, l, icon]) => `<button class="tab ${docsSubTab === k ? 'on' : ''}" onclick="docsSubTab='${k}';render()">${ic(icon, 'i sm')} ${l}</button>`).join('')}</div>${body}`;
}

function buildHrLetterHtml(co, emp, type, opts = {}) {
  const ym = monthLocal();
  const sal = calcEmployeePayroll(co, emp, ym);
  const fullGross = Math.round(emp.salary?.basic ? (
    Number(emp.salary.basic || 0) +
    (emp.salary.daMode === 'flat' ? Number(emp.salary.daFlat || 0) : Number(emp.salary.basic || 0) * ((Number(emp.salary.daPct) || 0) / 100)) +
    (emp.salary.hraMode === 'flat' ? Number(emp.salary.hraFlat || 0) : Number(emp.salary.basic || 0) * ((Number(emp.salary.hraPct) || 0) / 100)) +
    Number(emp.salary.conv || 0) + Number(emp.salary.spec || 0) + Number(emp.salary.medical || 0) + Number(emp.salary.hostel || 0) + Number(emp.salary.otherAllow || 0)
  ) : 0);
  const dept = empDeptName(co, emp);
  const issueDate = opts.issueDate || todayLocal();
  const effDate = opts.effectiveDate || (type === 'offer' ? emp.doj : type === 'confirmation' ? (emp.confirmDate || todayLocal()) : (type === 'relieving' || type === 'termination') ? (emp.exitDate || todayLocal()) : todayLocal());
  const refNo = opts.refNo || `${co.prefix || 'HR'}/${new Date().getFullYear()}/${letterTypeCode(type)}/${emp.code}`;
  const loc = opts.location || emp.workLocation || co.city || 'Head Office';
  const des = opts.designation || emp.des;
  const noteBlock = opts.customNote ? `<p>${esc(opts.customNote)}</p>` : '';

  if (type === 'offer') {
    return letterHeadHtml(co, 'APPOINTMENT & OFFER LETTER', refNo, issueDate, `
      <p>To,<br><b>${esc(emp.name)}</b><br>Employee ID: ${esc(emp.code)}<br>${esc(emp.addr || loc)}</p>
      <p>Dear <b>${esc(emp.name)}</b>,</p>
      <p>We are pleased to confirm your appointment with <b>${esc(co.legal || co.name)}</b> as <b>${esc(des)}</b> in the <b>${esc(dept)}</b> department, effective <b>${esc(dateLabel(effDate))}</b>.</p>
      <table class="letter-tbl">
        <tr><th>Particulars</th><th>Details</th></tr>
        <tr><td>Employee ID</td><td class="mono">${esc(emp.code)}</td></tr>
        <tr><td>Designation</td><td>${esc(des)}</td></tr>
        <tr><td>Department</td><td>${esc(dept)}</td></tr>
        <tr><td>Employment Type</td><td>${esc(emp.employmentType || 'Full-Time')}</td></tr>
        <tr><td>Work Location</td><td>${esc(loc)}</td></tr>
        <tr><td>Date of Joining</td><td>${esc(dateLabel(emp.doj))}</td></tr>
        <tr><td>Notice Period</td><td>${esc(emp.noticePeriodDays ?? 30)} Days</td></tr>
        <tr><td>Monthly Gross Compensation</td><td><b>${inr(fullGross)}</b> (${esc(numWords(fullGross))})</td></tr>
      </table>
      ${noteBlock}
      <p>Your employment will be governed by the company's service rules, confidentiality obligations, and policies published in the HRMS portal. Please retain a copy of this letter for your records.</p>
      <p>We welcome you to ${esc(co.name)} and wish you a rewarding career with us.</p>
    `, opts);
  }
  if (type === 'employment') {
    return letterHeadHtml(co, 'TO WHOMSOEVER IT MAY CONCERN — EMPLOYMENT VERIFICATION', refNo, issueDate, `
      <p>This is to certify that <b>${esc(emp.name)}</b> (Employee ID: <span class="mono">${esc(emp.code)}</span>) is currently employed with <b>${esc(co.legal || co.name)}</b> in the capacity of <b>${esc(des)}</b> in the <b>${esc(dept)}</b> department.</p>
      <table class="letter-tbl">
        <tr><td>Date of Joining</td><td>${esc(dateLabel(emp.doj))}</td></tr>
        <tr><td>Employment Status</td><td>${esc(emp.status)} (${esc(emp.employmentType || 'Full-Time')})</td></tr>
        <tr><td>Work Location</td><td>${esc(loc)}</td></tr>
        <tr><td>Official Email</td><td>${esc(emp.email || '—')}</td></tr>
      </table>
      ${noteBlock}
      <p>This certificate is issued at the request of the employee for general verification purposes only.</p>
    `, opts);
  }
  if (type === 'bonafide') {
    return letterHeadHtml(co, 'BONAFIDE / NO OBJECTION CERTIFICATE', refNo, issueDate, `
      <p>This is to certify that <b>${esc(emp.name)}</b> (Employee ID: <span class="mono">${esc(emp.code)}</span>) is a bonafide employee of <b>${esc(co.legal || co.name)}</b> working as <b>${esc(des)}</b> (${esc(dept)}) since <b>${esc(dateLabel(emp.doj))}</b>.</p>
      ${noteBlock}
      <p>The company has no objection to the employee submitting this certificate for personal administrative, banking, address proof, or travel documentation purposes. This letter does not constitute a financial guarantee by the company.</p>
    `, opts);
  }
  if (type === 'salary') {
    return letterHeadHtml(co, 'SALARY CERTIFICATE', refNo, issueDate, `
      <p>This is to certify that <b>${esc(emp.name)}</b> (Employee ID: <span class="mono">${esc(emp.code)}</span>) is employed with <b>${esc(co.legal || co.name)}</b> as <b>${esc(des)}</b> since <b>${esc(dateLabel(emp.doj))}</b>.</p>
      <p>His/her current monthly compensation structure (reference month: ${esc(monthLabel(ym))}) is summarised below:</p>
      <table class="letter-tbl">
        <tr><th>Component</th><th style="text-align:right">Amount (INR)</th></tr>
        <tr><td>Monthly Fixed Gross Salary</td><td style="text-align:right" class="mono">${inr(fullGross)}</td></tr>
        <tr><td>Estimated Monthly Net Payable</td><td style="text-align:right" class="mono">${inr(sal.net)}</td></tr>
        <tr><td>Annualized Gross Compensation</td><td style="text-align:right" class="mono">${inr(fullGross * 12)}</td></tr>
      </table>
      <p><b>In Words (Monthly Gross):</b> ${esc(numWords(fullGross))}</p>
      ${noteBlock}
      <p>This certificate is issued strictly upon the request of the employee for verification purposes.</p>
    `, opts);
  }
  if (type === 'confirmation') {
    return letterHeadHtml(co, 'PROBATION CONFIRMATION LETTER', refNo, issueDate, `
      <p>To,<br><b>${esc(emp.name)}</b><br>Employee ID: ${esc(emp.code)}<br>Department: ${esc(dept)}</p>
      <p>Dear <b>${esc(emp.name)}</b>,</p>
      <p>Consequent to the satisfactory review of your performance during your probation period, we are pleased to confirm your employment with <b>${esc(co.legal || co.name)}</b> as <b>${esc(des)}</b> effective <b>${esc(dateLabel(effDate))}</b>.</p>
      ${noteBlock}
      <p>All other terms and conditions of your appointment remain unchanged. We congratulate you on your confirmation and look forward to your continued contribution.</p>
    `, opts);
  }
  if (type === 'promotion') {
    return letterHeadHtml(co, 'LETTER OF PROMOTION', refNo, issueDate, `
      <p>To,<br><b>${esc(emp.name)}</b><br>Employee ID: ${esc(emp.code)}<br>Department: ${esc(dept)}</p>
      <p>Dear <b>${esc(emp.name)}</b>,</p>
      <p>In recognition of your consistent performance and dedication, management is pleased to promote you to the position of <b>${esc(des)}</b> in the <b>${esc(dept)}</b> department, effective <b>${esc(dateLabel(effDate))}</b>.</p>
      <table class="letter-tbl">
        <tr><td>Revised Designation</td><td><b>${esc(des)}</b></td></tr>
        <tr><td>Department</td><td>${esc(dept)}</td></tr>
        <tr><td>Revised Monthly Gross</td><td class="mono"><b>${inr(fullGross)}</b></td></tr>
      </table>
      ${noteBlock}
      <p>We congratulate you on this well-earned advancement and wish you continued success in your expanded role.</p>
    `, opts);
  }
  if (type === 'increment') {
    return letterHeadHtml(co, 'COMPENSATION REVISION / INCREMENT LETTER', refNo, issueDate, `
      <p>To,<br><b>${esc(emp.name)}</b><br>Employee ID: ${esc(emp.code)}<br>${esc(des)} · ${esc(dept)}</p>
      <p>Dear <b>${esc(emp.name)}</b>,</p>
      <p>Following the periodic performance review, we are pleased to inform you that your monthly compensation has been revised as summarised below, effective <b>${esc(dateLabel(effDate))}</b>:</p>
      <table class="letter-tbl">
        <tr><th>Component</th><th style="text-align:right">Revised Monthly (INR)</th></tr>
        <tr><td>Basic Pay</td><td style="text-align:right" class="mono">${inr(emp.salary?.basic || 0)}</td></tr>
        <tr><td>Monthly Fixed Gross</td><td style="text-align:right" class="mono"><b>${inr(fullGross)}</b></td></tr>
        <tr><td>Annualized Gross</td><td style="text-align:right" class="mono"><b>${inr(fullGross * 12)}</b></td></tr>
      </table>
      ${noteBlock}
      <p>This revision is strictly confidential and governed by existing company service rules.</p>
    `, opts);
  }
  if (type === 'transfer') {
    return letterHeadHtml(co, 'LETTER OF TRANSFER / RELOCATION', refNo, issueDate, `
      <p>To,<br><b>${esc(emp.name)}</b><br>Employee ID: ${esc(emp.code)}</p>
      <p>Dear <b>${esc(emp.name)}</b>,</p>
      <p>You are hereby informed that, owing to organizational requirements, you are transferred to <b>${esc(loc)}</b> under the <b>${esc(dept)}</b> department in the role of <b>${esc(des)}</b>, effective <b>${esc(dateLabel(effDate))}</b>.</p>
      ${noteBlock}
      <p>Please complete handover of pending assignments at your previous location and report to your designated Reporting Manager at the new posting. All other service terms remain unchanged.</p>
    `, opts);
  }
  if (type === 'termination') {
    return letterHeadHtml(co, 'NOTICE OF TERMINATION OF EMPLOYMENT', refNo, issueDate, `
      <p>To,<br><b>${esc(emp.name)}</b><br>Employee ID: ${esc(emp.code)}<br>Department: ${esc(dept)}</p>
      <p>Dear <b>${esc(emp.name)}</b>,</p>
      <p>This serves as formal notice that your employment with <b>${esc(co.legal || co.name)}</b> as <b>${esc(des)}</b> stands terminated effective close of business hours on <b>${esc(dateLabel(effDate))}</b>.</p>
      ${noteBlock}
      <p>You are requested to return all company property, assets, and access credentials to HR/Administration prior to completion of your Full &amp; Final settlement.</p>
    `, opts);
  }
  return letterHeadHtml(co, 'EXPERIENCE & RELIEVING LETTER', refNo, issueDate, `
    <p>To,<br><b>${esc(emp.name)}</b><br>Employee ID: ${esc(emp.code)}</p>
    <p>This is to certify that <b>${esc(emp.name)}</b> was employed with <b>${esc(co.legal || co.name)}</b> from <b>${esc(dateLabel(emp.doj))}</b> to <b>${esc(dateLabel(effDate))}</b>. At the time of separation, he/she held the designation of <b>${esc(des)}</b> in the <b>${esc(dept)}</b> department.</p>
    ${noteBlock}
    <p>He/she has been formally relieved from duties at the close of business hours on <b>${esc(dateLabel(effDate))}</b>, and all handover formalities have been recorded in the organization's HRMS.</p>
    <p>We appreciate his/her contributions during the tenure and wish him/her success in all future endeavors.</p>
  `, opts);
}

function quickHrLetter(empId, type = 'employment') {
  docsSubTab = 'letters';
  openIssueLetterModal(empId, type);
}

function openIssueLetterModal(preEmpId = '', preType = 'offer') {
  const co = curCo(); if (!co) return;
  if (!canManageDocs(co)) { toast('HR / Document management permission required', 'err'); return; }
  const emps = co.emps.slice().sort((a, b) => a.name.localeCompare(b.name));
  if (!emps.length) { toast('Add at least one employee before issuing a letter', 'err'); return; }
  const selEmp = preEmpId || emps[0].id;
  const m = modal(`<div class="mhd"><div><h3>Issue Official HR Letter</h3><div class="mu sm-t">Generating will issue a permanent Ref No., save a frozen A4 record, sync to the employee's Document Vault &amp; Timeline, and trigger cloud sync.</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      <label class="lb">Employee *<select id="il_emp">${emps.map(e => `<option value="${esc(e.id)}" ${e.id === selEmp ? 'selected' : ''}>${esc(e.code)} — ${esc(e.name)} (${esc(e.des)})</option>`).join('')}</select></label>
      <label class="lb">Letter Type *<select id="il_type">${LETTER_TYPES.map(([k, lbl]) => `<option value="${k}" ${k === preType ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}</select></label>
      <label class="lb">Effective Date *<input id="il_eff" type="date" value="${todayLocal()}"></label>
      <label class="lb">Subject / Reference Note<input id="il_sub" placeholder="e.g. Annual FY 2026-27 Revision"></label>
      <label class="lb span2">Additional Clause / Remarks (optional — printed inside letter)<textarea id="il_note" rows="3" placeholder="Optional custom paragraph or terms..."></textarea></label>
    </div>
    <div class="row mt12" style="gap:16px">
      <label class="chk-box"><input type="checkbox" id="il_logo" ${co.logo ? 'checked' : ''}><span>Include Company Logo</span></label>
      <label class="chk-box"><input type="checkbox" id="il_sig"><span>Include Signature Space</span></label>
      <label class="chk-box"><input type="checkbox" id="il_wm" ${(co.watermarkImg || co.logo) && co.settings?.docWatermark !== false ? 'checked' : ''}><span>Include Watermark</span></label>
    </div>
    <div class="callout info mt12">${ic('shield')}<div>Once issued, this letter is locked as a permanent record synced to the employee's portal. Corrections require revoking (with reason) and re-issuing.</div></div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="il_go">${ic('printer')} Issue &amp; Sync Letter</button></div>`, 'lg');

  m.querySelector('#il_go').onclick = () => {
    const empId = m.querySelector('#il_emp').value;
    const type = m.querySelector('#il_type').value;
    const effectiveDate = m.querySelector('#il_eff').value || todayLocal();
    const subject = m.querySelector('#il_sub').value.trim();
    const customNote = m.querySelector('#il_note').value.trim();
    const opts = {
      showLogo: !!m.querySelector('#il_logo').checked,
      showSig: !!m.querySelector('#il_sig').checked,
      showWm: !!m.querySelector('#il_wm').checked,
      effectiveDate,
      customNote
    };
    const res = issueHrLetter(co.id, empId, type, { ...opts, subject });
    if (!res.ok) { toast(res.error, 'err'); return; }
    m.remove();
    toast(`Issued ${res.letter.refNo} & synced to employee`, 'ok');
    render();
    openIssuedLetterModal(res.letter.id);
  };
}

function issueHrLetter(coId, empId, type, opts = {}) {
  const co = getCo(coId); const emp = getEmp(co, empId);
  if (!co || !emp) return { ok: false, error: 'Employee not found' };
  const refNo = generateLetterRef(co, type);
  const typeLabel = letterTypeLabel(type);
  const issueDate = todayLocal();
  const effectiveDate = opts.effectiveDate || issueDate;
  const html = buildHrLetterHtml(co, emp, type, {
    showLogo: opts.showLogo !== false,
    showSig: !!opts.showSig,
    showWm: opts.showWm !== false,
    issueDate,
    effectiveDate,
    refNo,
    customNote: opts.customNote || ''
  });
  const letter = {
    id: uid('ltr'),
    refNo,
    empId: emp.id,
    empCode: emp.code,
    empName: emp.name,
    type,
    typeLabel,
    title: typeLabel,
    subject: opts.subject || '',
    effectiveDate,
    issueDate,
    issuedAt: nowStamp(),
    issuedBy: currentActorName(),
    status: 'Issued',
    revokedAt: '',
    revokedBy: '',
    revokeReason: '',
    htmlSnapshot: html
  };
  if (!Array.isArray(co.issuedLetters)) co.issuedLetters = [];
  co.issuedLetters.push(letter);
  // Auto-sync into Employee Document Vault
  if (!Array.isArray(co.documents)) co.documents = [];
  co.documents.push({
    id: uid('doc'),
    empId: emp.id,
    title: `${typeLabel} (${refNo})`,
    category: type === 'relieving' ? 'Experience / Relieving' : 'Offer / Appointment',
    docNo: refNo,
    expiryDate: '',
    uploadedAt: issueDate,
    fileName: `${emp.code}-${type}.pdf`,
    status: 'Verified',
    remarks: `Auto-synced issued letter by ${currentActorName()}`,
    issuedLetterId: letter.id
  });
  // Auto-sync into Employee Timeline
  if (!Array.isArray(emp.hist)) emp.hist = [];
  emp.hist.push({ d: issueDate, t: 'Letter Issued', n: `${typeLabel} (${refNo})${opts.subject ? ' — ' + opts.subject : ''}` });
  addCoAudit(co, 'Letter Issued', `${emp.code} ${typeLabel} (${refNo})`);
  saveDB();
  return { ok: true, letter };
}

function openIssuedLetterModal(letterId) {
  const co = curCo(); if (!co) return;
  const l = (co.issuedLetters || []).find(x => x.id === letterId);
  if (!l) { toast('Issued letter not found', 'err'); return; }
  const me = curEmp();
  if (!canManageDocs(co) && me?.id !== l.empId) { toast('Access denied', 'err'); return; }
  const revBanner = l.status === 'Revoked' ? `<div class="callout bad mb12"><b>REVOKED</b> — Cancelled on ${esc(l.revokedAt)} by ${esc(l.revokedBy)}: ${esc(l.revokeReason)}</div>` : '';
  const stampedHtml = l.status === 'Revoked'
    ? l.htmlSnapshot.replace('class="letter-inner"', 'class="letter-inner letter-revoked"')
    : l.htmlSnapshot;
  modal(`<div class="mhd"><div><h3>${esc(l.typeLabel)} <span class="pill ${l.status === 'Issued' ? 'ok' : 'bad'}">${esc(l.status)}</span></h3><div class="mu sm-t mono">${esc(l.refNo)} · Issued ${esc(l.issuedAt)} by ${esc(l.issuedBy || '—')}</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    ${revBanner}
    <div class="letter-stage">${stampedHtml}</div>
    <div class="mft">
      ${canManageDocs(co) && l.status === 'Issued' ? `<button class="b bad-g sm" onclick="closeM();revokeIssuedLetterModal('${esc(l.id)}')">Revoke Letter</button>` : ''}
      <button class="b pri sm" onclick="printElementById('printableLetter', '${esc(l.refNo.replace(/\//g, '-'))}')">${ic('printer')} Print / Save PDF</button>
      <button class="b g sm" onclick="closeM()">Close</button>
    </div>`, 'xl');
}

function revokeIssuedLetterModal(letterId) {
  const co = curCo(); if (!co || !canManageDocs(co)) return;
  const l = (co.issuedLetters || []).find(x => x.id === letterId);
  if (!l || l.status !== 'Issued') return;
  const m = modal(`<div class="mhd"><h3>Revoke Issued Letter</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <p class="sm">Revoking <b class="mono">${esc(l.refNo)}</b> (${esc(l.typeLabel)} — ${esc(l.empName)}) keeps the audit trail intact and marks the synced Vault record as <b>Revoked</b>.</p>
    <label class="lb">Reason for Revocation *<textarea id="rv_rsn" rows="3" placeholder="e.g. Incorrect effective date; re-issued with updated reference"></textarea></label>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b bad" id="rv_ok">Confirm Revoke</button></div>`);
  m.querySelector('#rv_ok').onclick = () => {
    const reason = m.querySelector('#rv_rsn').value.trim();
    if (!reason) { toast('Revocation reason is required', 'err'); return; }
    revokeIssuedLetter(co.id, letterId, reason);
    m.remove();
    toast(`Letter ${l.refNo} revoked`, 'ok');
    render();
  };
}

function revokeIssuedLetter(coId, letterId, reason) {
  const co = getCo(coId); if (!co) return false;
  const l = (co.issuedLetters || []).find(x => x.id === letterId);
  if (!l || l.status !== 'Issued') return false;
  l.status = 'Revoked';
  l.revokedAt = nowStamp();
  l.revokedBy = currentActorName();
  l.revokeReason = reason;
  const doc = (co.documents || []).find(d => d.issuedLetterId === letterId);
  if (doc) { doc.status = 'Revoked'; doc.remarks = `Revoked: ${reason}`; }
  const emp = getEmp(co, l.empId);
  if (emp) {
    if (!Array.isArray(emp.hist)) emp.hist = [];
    emp.hist.push({ d: todayLocal(), t: 'Letter Revoked', n: `${l.typeLabel} (${l.refNo}) — ${reason}` });
  }
  addCoAudit(co, 'Letter Revoked', `${l.empCode} ${l.refNo}: ${reason}`);
  saveDB();
  return true;
}

function exportIssuedLettersCSV() {
  const co = curCo(); if (!co) return;
  csvDownload(`${co.prefix}-issued-letters.csv`, ['RefNo', 'EmployeeID', 'EmployeeName', 'Type', 'Subject', 'EffectiveDate', 'IssuedAt', 'IssuedBy', 'Status', 'RevokeReason'],
    (co.issuedLetters || []).map(l => [l.refNo, l.empCode, l.empName, l.typeLabel, l.subject || '', l.effectiveDate, l.issuedAt, l.issuedBy, l.status, l.revokeReason || '']));
}

/* =========================================================================
   OFFICIAL EMPLOYEE ID CARD GENERATOR (Reference Portrait + CR-80 + Generate Animation)
   ========================================================================= */
let idCardLayout = 'portrait', idCardAccent = '#A91D22', idCardShowLogo = true, idCardShowBack = true, idCardDeptLine = '', idCardLastGeneratedId = '';
let _idGenTimer = null;

function fmtDobSlash(iso) {
  if (!iso) return '—';
  const parts = String(iso).split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return dateLabel(iso);
}

function idGeoCornerSvg() {
  return `<svg class="ido-hex" viewBox="0 0 180 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M0 0L24 14L48 0M24 14V42L48 56L72 42V14L48 0M48 56V84L24 98L0 84V56L24 42M72 42L96 56L120 42V14L96 0L72 14M96 56V84L72 98L48 84M120 42L144 56L168 42V14L144 0L120 14M0 28L24 14M72 14L96 28L120 14M96 28V56M24 70L48 56M48 28L72 42M120 14L144 28L168 14" stroke="#94A3B8" stroke-opacity="0.42" stroke-width="0.9"/>
  </svg>`;
}

function idSideArcsSvg() {
  return `<svg class="ido-arcs" viewBox="0 0 90 180" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M-20 10C52 38 64 118 32 174" stroke="#94A3B8" stroke-opacity="0.28" stroke-width="1"/>
    <path d="M-12 22C46 48 54 116 26 168" stroke="#94A3B8" stroke-opacity="0.22" stroke-width="1"/>
    <path d="M-4 34C40 58 44 114 20 162" stroke="#94A3B8" stroke-opacity="0.18" stroke-width="1"/>
    <path d="M4 46C34 68 34 112 14 156" stroke="#94A3B8" stroke-opacity="0.14" stroke-width="1"/>
  </svg>`;
}

function buildOfficialPortraitCardHtml(co, emp, opts = {}) {
  const accent = /^#[0-9a-fA-F]{6}$/.test(opts.accent || '') ? opts.accent : '#A91D22';
  const validYears = Math.max(1, Number(opts.validYears) || 2);
  const issueIso = opts.issueDate || todayLocal();
  const validDate = parseLocalDate(issueIso);
  validDate.setFullYear(validDate.getFullYear() + validYears);
  const validStr = opts.validThru || formatLocalDate(validDate);
  const deptName = empDeptName(co, emp);
  const deptSub = (opts.deptLine || '').trim() || (deptName && deptName !== '—' ? `DEPARTMENT OF ${deptName.toUpperCase()}` : 'OFFICIAL STAFF IDENTITY');
  const locLine = (opts.locLine || emp.workLocation || [co.city, co.state].filter(Boolean).join(', ') || '').toUpperCase();
  const addrLine = [co.addr, co.city, co.state, co.pin].filter(Boolean).join(', ');
  const contactLine = [co.phone || co.mobile, co.email].filter(Boolean).join(' · ');
  const wmSrc = co.watermarkImg || co.logo || '';
  const showLogo = opts.showLogo !== false && !!co.logo;
  const showWm = opts.showWm !== false && !!wmSrc;
  const showSig = opts.showSig !== false;
  const includeBack = opts.showBack !== false;
  const photoHtml = emp.photo
    ? `<img src="${emp.photo}" alt="${esc(emp.name)}" class="ido-photo">`
    : `<div class="ido-photo ido-photo-ph">${esc(initials(emp.name))}</div>`;

  const front = `<div class="ido-card ido-front" style="--id-accent:${accent}">
    ${idGeoCornerSvg()}
    ${idSideArcsSvg()}
    ${showWm ? `<img src="${wmSrc}" alt="" aria-hidden="true" class="ido-wm">` : ''}
    <div class="ido-logo-wrap">
      ${showLogo ? `<img src="${co.logo}" alt="${esc(co.name)}" class="ido-logo">` : `<div class="ido-logo-txt">${esc(co.prefix || initials(co.name))}</div>`}
    </div>
    <div class="ido-org-block">
      <div class="ido-org-name">${esc(co.legal || co.name)}</div>
      <div class="ido-org-dept">${esc(deptSub)}</div>
      ${locLine ? `<div class="ido-org-loc">${esc(locLine)}</div>` : ''}
    </div>
    <div class="ido-title-rule">
      <span class="ido-line"></span>
      <span class="ido-badge">IDENTITY CARD</span>
      <span class="ido-line"></span>
    </div>
    <div class="ido-photo-frame">${photoHtml}</div>
    <table class="ido-kv">
      <tr><td class="k">NAME</td><td class="c">:</td><td class="v">${esc(emp.name)}</td></tr>
      <tr><td class="k">D.O.B.</td><td class="c">:</td><td class="v">${esc(fmtDobSlash(emp.dob))}</td></tr>
      <tr><td class="k">GENDER</td><td class="c">:</td><td class="v">${esc(emp.gender || '—')}</td></tr>
      <tr><td class="k">EMPLOYEE ID</td><td class="c">:</td><td class="v mono">${esc(emp.code)}</td></tr>
      <tr><td class="k">DESIGNATION</td><td class="c">:</td><td class="v">${esc(emp.des)}</td></tr>
    </table>
    <div class="ido-sigs">
      <div class="ido-sig-col">
        ${showSig && co.signatureImg ? `<img src="${co.signatureImg}" alt="Authorized Signatory" class="ido-sig-img">` : '<div class="ido-sig-gap"></div>'}
        <div class="ido-sig-lbl">Authorized Signatory</div>
      </div>
      <div class="ido-sig-col">
        <div class="ido-sig-gap"></div>
        <div class="ido-sig-lbl">Signature of Card Holder</div>
      </div>
    </div>
  </div>`;

  if (!includeBack) return `<div class="id-pair official">${front}</div>`;

  const back = `<div class="ido-card ido-back" style="--id-accent:${accent}">
    ${idGeoCornerSvg()}
    ${showWm ? `<img src="${wmSrc}" alt="" aria-hidden="true" class="ido-wm">` : ''}
    <div class="ido-back-hd">
      <div class="ido-org-name sm">${esc(co.legal || co.name)}</div>
      <div class="ido-org-loc">OFFICIAL EMPLOYEE CREDENTIAL — BACK</div>
    </div>
    <div class="ido-title-rule">
      <span class="ido-line"></span>
      <span class="ido-badge">CARD DETAILS</span>
      <span class="ido-line"></span>
    </div>
    <table class="ido-kv back-kv">
      <tr><td class="k">CARD NO.</td><td class="c">:</td><td class="v mono">${esc(opts.cardNo || `${co.prefix}/ID/${emp.code}`)}</td></tr>
      <tr><td class="k">DEPARTMENT</td><td class="c">:</td><td class="v">${esc(deptName)}</td></tr>
      <tr><td class="k">DATE OF JOIN</td><td class="c">:</td><td class="v">${esc(fmtDobSlash(emp.doj))}</td></tr>
      <tr><td class="k">BLOOD GROUP</td><td class="c">:</td><td class="v">${esc(emp.bloodGroup || '—')}</td></tr>
      <tr><td class="k">EMERGENCY</td><td class="c">:</td><td class="v">${esc(emp.emg || emp.phone || '—')}</td></tr>
      <tr><td class="k">ISSUED ON</td><td class="c">:</td><td class="v">${esc(fmtDobSlash(issueIso))}</td></tr>
      <tr><td class="k">VALID THRU</td><td class="c">:</td><td class="v"><b>${esc(fmtDobSlash(validStr))}</b></td></tr>
    </table>
    <div class="ido-terms">
      <b>Instructions:</b> This Identity Card is the sole property of <b>${esc(co.legal || co.name)}</b> and is non-transferable. It must be displayed while on duty. Loss must be reported immediately to HR / Administration. If found, please return to the address below.
    </div>
    <div class="ido-back-addr">
      ${addrLine ? `<div><b>Reg. Office:</b> ${esc(addrLine)}</div>` : ''}
      ${contactLine ? `<div>${esc(contactLine)}</div>` : ''}
    </div>
    <div class="ido-barcode-wrap">
      ${empBarcodeSvg(emp.code, 26)}
      <div class="mono ido-bc-lbl">${esc(emp.code)}</div>
    </div>
  </div>`;

  return `<div class="id-pair official">${front}${back}</div>`;
}

function buildIdCardPairHtml(co, emp, opts = {}) {
  if (opts.layout === 'cr80h' || opts.orient === 'h') {
    const validYears = Math.max(1, Number(opts.validYears) || 2);
    const issueIso = opts.issueDate || todayLocal();
    const validDate = parseLocalDate(issueIso);
    validDate.setFullYear(validDate.getFullYear() + validYears);
    const validStr = opts.validThru || formatLocalDate(validDate);
    const dept = empDeptName(co, emp);
    const addrLine = [co.addr, co.city, co.state, co.pin].filter(Boolean).join(', ');
    const contactLine = [co.phone || co.mobile, co.email].filter(Boolean).join(' · ');
    const wmSrc = co.watermarkImg || co.logo || '';
    const showWm = opts.showWm !== false && !!wmSrc;
    const showSig = opts.showSig !== false;
    const photoHtml = emp.photo
      ? `<img src="${emp.photo}" alt="${esc(emp.name)}" class="id-photo">`
      : `<div class="id-photo id-photo-ph">${esc(initials(emp.name))}</div>`;

    return `<div class="id-pair h">
      <div class="id-card id-front h">
        ${showWm ? `<img src="${wmSrc}" alt="" aria-hidden="true" class="id-wm">` : ''}
        <div class="id-top">
          ${opts.showLogo !== false && co.logo ? `<img src="${co.logo}" alt="${esc(co.name)}" class="id-co-logo">` : ''}
          <div class="id-co-txt">
            <div class="id-co-name">${esc(co.name)}</div>
            <div class="id-co-sub">EMPLOYEE IDENTITY CARD</div>
          </div>
        </div>
        <div class="id-f-body">
          <div class="id-photo-wrap">${photoHtml}</div>
          <div class="id-f-info">
            <div class="id-emp-name">${esc(emp.name)}</div>
            <div class="id-emp-des">${esc(emp.des)}</div>
            <div class="id-emp-id mono">${esc(emp.code)}</div>
            <div class="id-meta-grid">
              <div><span>DEPT</span><b>${esc(dept)}</b></div>
              <div><span>DOB</span><b>${esc(fmtDobSlash(emp.dob))}</b></div>
              <div><span>BLOOD</span><b>${esc(emp.bloodGroup || '—')}</b></div>
              <div><span>VALID</span><b>${esc(fmtDobSlash(validStr))}</b></div>
            </div>
          </div>
        </div>
        <div class="id-barcode-bar">${empBarcodeSvg(emp.code, 22)}<span class="mono">${esc(emp.code)}</span></div>
      </div>
      ${opts.showBack !== false ? `<div class="id-card id-back h">
        ${showWm ? `<img src="${wmSrc}" alt="" aria-hidden="true" class="id-wm">` : ''}
        <div class="id-top back">
          <div class="id-co-txt">
            <div class="id-co-name">${esc(co.legal || co.name)}</div>
            <div class="id-co-sub">OFFICIAL EMPLOYEE CREDENTIAL</div>
          </div>
        </div>
        <div class="id-b-body">
          <div class="id-b-row"><span>CARD NO.</span><b class="mono">${esc(opts.cardNo || `${co.prefix}/ID/${emp.code}`)}</b></div>
          <div class="id-b-row"><span>EMERGENCY</span><b>${esc(emp.emg || emp.phone || '—')}</b></div>
          <div class="id-b-row"><span>LOCATION</span><b>${esc(emp.workLocation || co.city || 'Head Office')}</b></div>
          <div class="id-b-row"><span>ISSUED ON</span><b>${esc(fmtDobSlash(issueIso))}</b></div>
          <div class="id-b-terms">This card is the property of <b>${esc(co.legal || co.name)}</b> and is non-transferable. If found, please return to HR / Administration.</div>
          ${addrLine ? `<div class="id-b-addr"><b>Reg. Office:</b> ${esc(addrLine)}</div>` : ''}
          ${contactLine ? `<div class="id-b-addr">${esc(contactLine)}</div>` : ''}
        </div>
        <div class="id-b-foot">
          <div class="id-sig-wrap">
            ${showSig && co.signatureImg ? `<img src="${co.signatureImg}" alt="Signatory" class="id-sig-img">` : '<div class="id-sig-gap"></div>'}
            <div class="id-sig-line">Authorized Signatory</div>
          </div>
          <span class="id-foot-tag mono">${esc(co.prefix)} · HR DEPT</span>
        </div>
      </div>` : ''}
    </div>`;
  }
  return buildOfficialPortraitCardHtml(co, emp, opts);
}

function generateIdCardRecord(coId, empId, opts = {}) {
  const co = getCo(coId); const emp = getEmp(co, empId);
  if (!co || !emp) return { ok: false, error: 'Employee not found' };
  const issueDate = todayLocal();
  const validYears = Math.max(1, Number(opts.validYears) || 2);
  const vd = parseLocalDate(issueIsoOr(issueDate));
  vd.setFullYear(vd.getFullYear() + validYears);
  const validThru = formatLocalDate(vd);
  if (!Array.isArray(co.issuedIdCards)) co.issuedIdCards = [];
  const cardNo = `${co.prefix || 'ID'}/ID/${new Date().getFullYear()}/${emp.code}`;
  const layout = opts.layout === 'cr80h' ? 'cr80h' : 'portrait';
  const htmlSnapshot = buildIdCardPairHtml(co, emp, {
    ...opts, layout, cardNo, issueDate, validThru, validYears
  });
  // Mark any previous active card for this employee as Superseded
  co.issuedIdCards.forEach(c => {
    if (c.empId === emp.id && c.status === 'Active') c.status = 'Superseded';
  });
  const rec = {
    id: uid('idc'),
    cardNo,
    empId: emp.id,
    empCode: emp.code,
    empName: emp.name,
    des: emp.des,
    deptName: empDeptName(co, emp),
    layout,
    accent: opts.accent || '#A91D22',
    issueDate,
    validThru,
    issuedAt: nowStamp(),
    issuedBy: currentActorName(),
    status: 'Active',
    htmlSnapshot
  };
  co.issuedIdCards.push(rec);
  if (!Array.isArray(emp.hist)) emp.hist = [];
  emp.hist.push({ d: issueDate, t: 'ID Card Generated', n: `Card ${cardNo} (${layout === 'portrait' ? 'Official Portrait' : 'CR-80 Horizontal'}) valid thru ${validThru}` });
  addCoAudit(co, 'ID Card Generated', `${emp.code} (${cardNo})`);
  saveDB();
  return { ok: true, card: rec };
}
function issueIsoOr(d) { return d || todayLocal(); }

function triggerGenerateIdCard(coId, empId, targetStageId = 'idCardPrintArea', reopenModal = false) {
  const co = getCo(coId); const emp = getEmp(co, empId);
  if (!co || !emp) return;
  const stage = document.getElementById(targetStageId);
  if (!stage) return;
  const opts = {
    layout: idCardLayout,
    accent: idCardAccent,
    validYears: idCardValidYears,
    deptLine: idCardDeptLine,
    showLogo: idCardShowLogo,
    showWm: idCardShowWm,
    showSig: idCardShowSig,
    showBack: idCardShowBack
  };
  clearTimeout(_idGenTimer);
  stage.innerHTML = `<div class="id-gen-anim">
    <div class="id-gen-card-sk">
      <div class="sk-scan"></div>
      <div class="sk-icon">${ic('shield', 'i lg')}</div>
      <div class="sk-title">Generating Official ID Card</div>
      <div class="sk-sub mono">${esc(emp.code)} · ${esc(emp.name)}</div>
      <div class="sk-bar"><span id="id_gen_fill"></span></div>
      <div class="sk-steps">
        <div class="sk-st on" id="id_st_1">1. Verifying employee profile &amp; photo</div>
        <div class="sk-st" id="id_st_2">2. Applying ${esc(co.name)} branding &amp; seals</div>
        <div class="sk-st" id="id_st_3">3. Rendering card &amp; syncing to portal</div>
      </div>
    </div>
  </div>`;
  setTimeout(() => {
    const f = document.getElementById('id_gen_fill'); if (f) f.style.width = '42%';
    document.getElementById('id_st_2')?.classList.add('on');
  }, 260);
  setTimeout(() => {
    const f = document.getElementById('id_gen_fill'); if (f) f.style.width = '82%';
    document.getElementById('id_st_3')?.classList.add('on');
  }, 580);
  _idGenTimer = setTimeout(() => {
    const f = document.getElementById('id_gen_fill'); if (f) f.style.width = '100%';
    const res = generateIdCardRecord(co.id, emp.id, opts);
    if (!res.ok) { toast(res.error, 'err'); return; }
    idCardLastGeneratedId = res.card.id;
    toast(`ID Card ${res.card.cardNo} generated & synced`, 'ok');
    if (reopenModal) {
      stage.innerHTML = `<div class="id-reveal">${res.card.htmlSnapshot}</div>`;
    } else {
      render();
      const s2 = document.getElementById(targetStageId);
      if (s2) s2.querySelector('.id-pair')?.classList.add('id-reveal');
    }
  }, 950);
}

function getMissingIdFields(emp) {
  if (!emp) return [];
  const miss = [];
  if (!emp.dob) miss.push('D.O.B.');
  if (!emp.gender) miss.push('Gender');
  if (!emp.bloodGroup) miss.push('Blood Group');
  if (!emp.emg && !emp.phone) miss.push('Emergency Contact');
  if (!emp.workLocation) miss.push('Work Location');
  if (!emp.photo) miss.push('Photo');
  return miss;
}

function openEditIdDetailsModal(coId, empId, reopenIdModal = false) {
  const co = getCo(coId); const emp = getEmp(co, empId); if (!co || !emp) return;
  const canHrEdit = canManageDocs(co) || canPerm('editEmp', co);
  const isSelf = curEmp()?.id === emp.id;
  if (!canHrEdit && !isSelf) { toast('Not allowed to edit these details', 'err'); return; }
  if (!canHrEdit && isSelf && typeof checkRestriction === 'function' && checkRestriction(emp, 'editProfile', 'Editing profile details')) return;
  const m = modal(`<div class="mhd"><div><h3>Update ID Card Details — ${esc(emp.name)}</h3><div class="mu sm-t mono">${esc(emp.code)} · Missing fields filled here sync straight to the employee profile &amp; ID card.</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="fg">
      ${canHrEdit ? `<label class="lb">Full Name *<input id="idd_name" value="${esc(emp.name || '')}"></label>` : `<div class="lb">Full Name<span style="color:var(--tx);font-weight:600">${esc(emp.name)}</span></div>`}
      ${canHrEdit ? `<label class="lb">Designation *<input id="idd_des" value="${esc(emp.des || '')}"></label>` : `<div class="lb">Designation<span style="color:var(--tx);font-weight:600">${esc(emp.des)}</span></div>`}
      <label class="lb">Date of Birth (D.O.B.)<input id="idd_dob" type="date" value="${esc(emp.dob || '')}"></label>
      <label class="lb">Gender<select id="idd_gen"><option value="">— Select —</option>${['Male', 'Female', 'Other', 'Prefer not to say'].map(g => `<option ${emp.gender === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <label class="lb">Blood Group<select id="idd_bg"><option value="">— Select —</option>${['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(b => `<option ${emp.bloodGroup === b ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
      <label class="lb">Emergency Contact<input id="idd_emg" value="${esc(emp.emg || '')}" placeholder="Name & phone"></label>
      <label class="lb">Phone Number<input id="idd_ph" value="${esc(emp.phone || '')}" placeholder="Employee contact"></label>
      <label class="lb">Work Location<input id="idd_loc" value="${esc(emp.workLocation || '')}" placeholder="${esc(co.city || 'Branch / Office')}"></label>
      ${canHrEdit ? `<label class="lb">Date of Joining<input id="idd_doj" type="date" value="${esc(emp.doj || '')}"></label>` : ''}
    </div>
    <div class="callout info mt12">${ic('shield')}<div>After saving, click <b>Regenerate ID Card</b> (HR) so the issued card snapshot updates with the new fields.</div></div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="idd_ok">Save ID Details</button></div>`, 'lg');
  m.querySelector('#idd_ok').onclick = () => {
    const g = id => (m.querySelector('#' + id)?.value || '').trim();
    if (canHrEdit) {
      if (g('idd_name')) emp.name = g('idd_name');
      if (g('idd_des')) emp.des = g('idd_des');
      if (g('idd_doj')) emp.doj = g('idd_doj');
    }
    emp.dob = g('idd_dob');
    emp.gender = g('idd_gen');
    emp.bloodGroup = g('idd_bg');
    emp.emg = g('idd_emg');
    emp.phone = g('idd_ph');
    emp.workLocation = g('idd_loc');
    addCoAudit(co, 'ID Card Details Updated', `${emp.code} ${emp.name}`);
    saveDB();
    m.remove();
    toast('ID card details saved to employee profile', 'ok');
    if (reopenIdModal) openIdCardModal(coId, empId);
    else render();
  };
}

function idCardsTabHtml(co, me, canMgr) {
  const activeEmps = co.emps.filter(e => e.status !== 'Exited').sort((a, b) => a.name.localeCompare(b.name));
  const allCards = (co.issuedIdCards || []).slice().reverse();

  if (!canMgr) {
    if (!me) return '<div class="empty">No employee profile linked to this account.</div>';
    const myCard = allCards.find(c => c.empId === me.id && c.status === 'Active');
    const missMe = getMissingIdFields(me);
    return `<div class="card">
      <div class="row-b mb12 wrap g8">
        <div><h3 style="margin:0">My Official ID Card</h3><div class="xs mut">Identity card generated &amp; issued by ${esc(co.name)} HR.</div></div>
        <div class="row g6">
          <button class="b g sm" onclick="openEditIdDetailsModal('${co.id}','${me.id}',false)">${ic('edit')} Update Details</button>
          ${myCard ? `<button class="b pri sm" onclick="printIdCardById('idCardPrintArea','ID-${esc(me.code)}')">${ic('printer')} Print ID Card</button>` : ''}
        </div>
      </div>
      ${missMe.length ? `<div class="callout warn mb12">${ic('warn')}<div>Missing profile fields for your ID card: <b>${esc(missMe.join(', '))}</b>. <button type="button" class="b g sm" style="margin-left:8px" onclick="openEditIdDetailsModal('${co.id}','${me.id}',false)">Fill Missing Fields</button></div></div>` : ''}
      <div class="id-stage" id="idCardPrintArea">${myCard ? myCard.htmlSnapshot : `<div class="empty">${ic('shield', 'i lg')}<div><b>ID Card not generated yet</b><p>Fill your details — HR / Admin will upload your photo and generate your official ID card.</p></div></div>`}</div>
    </div>`;
  }

  if (!activeEmps.length) return `<div class="card"><div class="empty">${ic('shield', 'i lg')}<div><b>No active employees yet</b><p>Add employees in the Employee Directory to generate official ID cards.</p></div></div></div>`;
  if (!idCardEmpIdState || !activeEmps.some(e => e.id === idCardEmpIdState)) idCardEmpIdState = activeEmps[0].id;
  const selEmp = getEmp(co, idCardEmpIdState);
  const shownCard = allCards.find(c => c.id === idCardLastGeneratedId && c.empId === selEmp.id)
    || allCards.find(c => c.empId === selEmp.id && c.status === 'Active');
  const missSel = getMissingIdFields(selEmp);
  const canChgPhoto = canManageProfilePhoto(co);

  return `<div class="card sec">
    <div class="row-b mb12 wrap g8">
      <div><h3 style="margin:0">Official ID Card Generator</h3><div class="xs mut">Configure layout &amp; branding, update any missing employee fields, then click <b>Generate ID Card</b>.</div></div>
      <div class="row g6">
        <button class="b g sm" onclick="printAllIdCards('${co.id}')">${ic('printer')} Bulk Print All (${activeEmps.length})</button>
        ${shownCard ? `<button class="b g sm" onclick="printIdCardById('idCardPrintArea','ID-${esc(selEmp.code)}')">${ic('printer')} Print Card</button>` : ''}
        <button class="b pri sm" onclick="triggerGenerateIdCard('${co.id}','${selEmp.id}','idCardPrintArea',false)">${ic('shield')} ${shownCard ? 'Regenerate ID Card' : 'Generate ID Card'}</button>
      </div>
    </div>
    ${missSel.length ? `<div class="callout warn mb12">${ic('warn')}<div>Missing ID card fields for <b>${esc(selEmp.name)}</b>: <b>${esc(missSel.join(', '))}</b>. <button type="button" class="b pri sm" style="margin-left:8px" onclick="openEditIdDetailsModal('${co.id}','${selEmp.id}',false)">${ic('edit')} Update Missing Fields</button></div></div>` : ''}
    <div class="g4 mb12">
      <label class="f">Employee
        <select onchange="idCardEmpIdState=this.value;idCardLastGeneratedId='';render()">${activeEmps.map(e => `<option value="${esc(e.id)}" ${e.id === idCardEmpIdState ? 'selected' : ''}>${esc(e.code)} — ${esc(e.name)}</option>`).join('')}</select>
      </label>
      <label class="f">Card Design
        <select onchange="idCardLayout=this.value;render()">
          <option value="portrait" ${idCardLayout === 'portrait' ? 'selected' : ''}>Official Portrait (Vertical)</option>
          <option value="cr80h" ${idCardLayout === 'cr80h' ? 'selected' : ''}>CR-80 Horizontal (Landscape)</option>
        </select>
      </label>
      <label class="f">Accent Color
        <select onchange="idCardAccent=this.value;render()">
          <option value="#A91D22" ${idCardAccent === '#A91D22' ? 'selected' : ''}>Official Crimson (#A91D22)</option>
          <option value="#102147" ${idCardAccent === '#102147' ? 'selected' : ''}>Corporate Navy (#102147)</option>
          <option value="#0F766E" ${idCardAccent === '#0F766E' ? 'selected' : ''}>Medical Teal (#0F766E)</option>
          <option value="#334155" ${idCardAccent === '#334155' ? 'selected' : ''}>Executive Slate (#334155)</option>
        </select>
      </label>
      <label class="f">Validity (Years)
        <select onchange="idCardValidYears=Number(this.value)||2;render()">${[1, 2, 3, 5].map(y => `<option value="${y}" ${idCardValidYears === y ? 'selected' : ''}>${y} Year${y > 1 ? 's' : ''}</option>`).join('')}</select>
      </label>
    </div>
    <div class="g2 mb12">
      <label class="f">Department Heading Override (optional)
        <input value="${esc(idCardDeptLine)}" placeholder="Auto: DEPARTMENT OF ${esc((empDeptName(co, selEmp) || 'OPERATIONS').toUpperCase())}" oninput="idCardDeptLine=this.value">
      </label>
      <div class="row" style="align-items:flex-end;gap:8px;flex-wrap:wrap">
        <button type="button" class="b g sm" onclick="openEditIdDetailsModal('${co.id}','${selEmp.id}',false)">${ic('edit')} Edit DOB / Gender / Details</button>
        ${canChgPhoto ? `<label class="b g sm">${ic('up')} ${selEmp.photo ? 'Replace Photo' : 'Upload Photo'}<input type="file" accept="image/png,image/jpeg,image/webp" style="display:none" onchange="uploadEmpPhoto('${co.id}','${selEmp.id}',this)"></label>` : ''}
        ${canChgPhoto && selEmp.photo ? `<button class="b bad-g sm" onclick="removeEmpPhoto('${co.id}','${selEmp.id}')">${ic('trash', 'i sm')} Remove Photo</button>` : ''}
      </div>
    </div>
    <div class="row mb12" style="gap:16px;flex-wrap:wrap">
      <label class="chk-box"><input type="checkbox" ${idCardShowLogo ? 'checked' : ''} onchange="idCardShowLogo=this.checked;render()"><span>Include Company Logo</span></label>
      <label class="chk-box"><input type="checkbox" ${idCardShowWm ? 'checked' : ''} onchange="idCardShowWm=this.checked;render()"><span>Include Watermark</span></label>
      <label class="chk-box"><input type="checkbox" ${idCardShowSig ? 'checked' : ''} onchange="idCardShowSig=this.checked;render()"><span>Include Signature PNG</span></label>
      <label class="chk-box"><input type="checkbox" ${idCardShowBack ? 'checked' : ''} onchange="idCardShowBack=this.checked;render()"><span>Include Back Side</span></label>
    </div>
    <div class="id-stage" id="idCardPrintArea">
      ${shownCard ? shownCard.htmlSnapshot : `<div class="empty">${ic('shield', 'i lg')}<div><b>Ready to generate ID card for ${esc(selEmp.name)} (${esc(selEmp.code)})</b><p>Select options above and click <b>Generate ID Card</b> to create, animate, and auto-sync the official card.</p><button class="b pri mt8" onclick="triggerGenerateIdCard('${co.id}','${selEmp.id}','idCardPrintArea',false)">${ic('shield')} Generate ID Card</button></div></div>`}
    </div>
  </div>
  <div class="card flush">
    <div class="card-hd" style="padding:14px 16px 10px"><h3>Issued ID Cards Register (${allCards.length})</h3></div>
    ${allCards.length ? `<div class="tw"><table>
      <thead><tr><th>Card No.</th><th>Employee</th><th>Layout</th><th>Issued On</th><th>Valid Thru</th><th>Status</th><th class="n">Action</th></tr></thead>
      <tbody>${allCards.map(c => `<tr>
        <td><span class="code-tag">${esc(c.cardNo)}</span></td>
        <td><b>${esc(c.empName)}</b><div class="xs mut mono">${esc(c.empCode)} · ${esc(c.des)}</div></td>
        <td class="xs">${c.layout === 'portrait' ? 'Official Portrait' : 'CR-80 Horizontal'}</td>
        <td class="xs">${esc(c.issuedAt)}<div class="mut">${esc(c.issuedBy || '—')}</div></td>
        <td class="xs">${esc(fmtDobSlash(c.validThru))}</td>
        <td><span class="pill ${c.status === 'Active' ? 'ok' : 'mu'}">${esc(c.status)}</span></td>
        <td class="n nowrap"><button class="b g sm" onclick="viewIssuedIdCard('${esc(c.id)}')">${ic('printer', 'i sm')} View / Print</button></td>
      </tr>`).join('')}</tbody>
    </table></div>` : `<div class="empty"><b>No ID cards generated yet</b><p>Generated employee cards appear here automatically and sync to each employee's portal.</p></div>`}
  </div>`;
}

function viewIssuedIdCard(cardId) {
  const co = curCo(); if (!co) return;
  const c = (co.issuedIdCards || []).find(x => x.id === cardId);
  if (!c) { toast('ID card record not found', 'err'); return; }
  modal(`<div class="mhd"><div><h3>Issued ID Card — ${esc(c.empName)} <span class="pill ${c.status === 'Active' ? 'ok' : 'mu'}">${esc(c.status)}</span></h3><div class="mu sm-t mono">${esc(c.cardNo)} · Issued ${esc(c.issuedAt)} · Valid thru ${esc(fmtDobSlash(c.validThru))}</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="id-stage" id="idViewModalArea">${c.htmlSnapshot}</div>
    <div class="mft">
      ${(canManageDocs(co) || canPerm('editEmp', co)) ? `<button class="b g sm" onclick="closeM();openEditIdDetailsModal('${co.id}','${c.empId}',true)">${ic('edit')} Edit Details</button>` : ''}
      <button class="b pri sm" onclick="printIdCardById('idViewModalArea','ID-${esc(c.empCode)}')">${ic('printer')} Print / Save PDF</button>
      <button class="b g sm" onclick="closeM()">Close</button>
    </div>`, 'lg');
}

function openIdCardModal(coId, empId) {
  const co = getCo(coId); const emp = getEmp(co, empId); if (!co || !emp) return;
  const canGen = canManageDocs(co) || canPerm('editEmp', co);
  const canChgPhoto = canManageProfilePhoto(co);
  const canPhoto = canGen || curEmp()?.id === emp.id;
  const existing = (co.issuedIdCards || []).slice().reverse().find(c => c.empId === emp.id && c.status === 'Active');
  const miss = getMissingIdFields(emp);
  modal(`<div class="mhd"><div><h3>Employee ID Card — ${esc(emp.name)}</h3><div class="mu sm-t mono">${esc(emp.code)} · ${esc(emp.des)} · Official Identity Card</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    ${miss.length && canPhoto ? `<div class="callout warn mb12">${ic('warn')}<div>Missing fields: <b>${esc(miss.join(', '))}</b>. <button type="button" class="b g sm" style="margin-left:8px" onclick="closeM();openEditIdDetailsModal('${co.id}','${emp.id}',true)">${ic('edit')} Fill Missing Fields</button></div></div>` : ''}
    <div class="id-stage" id="idModalPrintArea">${existing ? existing.htmlSnapshot : `<div class="empty">${ic('shield', 'i lg')}<div><b>ID Card not generated yet</b><p>${canGen ? 'Click <b>Generate ID Card</b> below to run verification, create the card, and sync it automatically.' : 'Ask HR / Admin to upload your photo and generate your official ID card.'}</p></div></div>`}</div>
    <div class="mft">
      ${canPhoto ? `<button class="b g sm" onclick="closeM();openEditIdDetailsModal('${co.id}','${emp.id}',true)">${ic('edit')} Edit Details</button>` : ''}
      ${canChgPhoto ? `<label class="b g sm">${ic('up')} ${emp.photo ? 'Replace Photo' : 'Upload Photo'}<input type="file" accept="image/png,image/jpeg,image/webp" style="display:none" onchange="uploadEmpPhoto('${co.id}','${emp.id}',this,true)"></label>` : ''}
      ${canGen ? `<button class="b pri sm" onclick="triggerGenerateIdCard('${co.id}','${emp.id}','idModalPrintArea',true)">${ic('shield')} ${existing ? 'Regenerate ID Card' : 'Generate ID Card'}</button>` : ''}
      <button class="b g sm" onclick="printIdCardById('idModalPrintArea','ID-${esc(emp.code)}')">${ic('printer')} Print / Save PDF</button>
      <button class="b g sm" onclick="closeM()">Close</button>
    </div>`, 'lg');
}

function uploadEmpPhoto(coId, empId, inp, reopenModal = false) {
  const co = getCo(coId); const emp = getEmp(co, empId); const f = inp.files?.[0];
  if (!co || !emp || !f) return;
  if (!canManageProfilePhoto(co)) { toast('Only Admin or HR can change profile photos', 'err'); return; }
  resizePhotoForIdCard(f, 240, 300, dataUrl => {
    emp.photo = dataUrl;
    addCoAudit(co, 'Employee Photo Updated', `${emp.code} ${emp.name}`);
    saveDB();
    toast('Employee photo updated', 'ok');
    if (reopenModal) { closeM(); openIdCardModal(coId, empId); }
    else render();
  });
}

function removeEmpPhoto(coId, empId) {
  const co = getCo(coId); const emp = getEmp(co, empId); if (!co || !emp) return;
  if (!canManageProfilePhoto(co)) { toast('Only Admin or HR can remove profile photos', 'err'); return; }
  emp.photo = '';
  addCoAudit(co, 'Employee Photo Removed', `${emp.code} ${emp.name}`);
  saveDB(); toast('Photo removed', 'ok'); render();
}

function printIdCardById(elId, title = 'Employee ID Card') {
  const el = document.getElementById(elId); if (!el) return;
  const win = window.open('', '_blank', 'width=920,height=720');
  if (!win) { window.print(); return; }
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
    <link rel="stylesheet" href="styles.css">
    <style>body{background:#fff!important;margin:0;padding:18px;display:flex;justify-content:center}.ido-card,.id-card{box-shadow:none!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}@media print{@page{size:A4;margin:10mm}body{padding:0}}</style>
  </head><body>${el.innerHTML}<script>setTimeout(()=>window.print(),350);<\/script></body></html>`);
  win.document.close();
}

function printAllIdCards(coId) {
  const co = getCo(coId); if (!co) return;
  const emps = co.emps.filter(e => e.status !== 'Exited').sort((a, b) => a.name.localeCompare(b.name));
  if (!emps.length) return;
  const win = window.open('', '_blank', 'width=1024,height=780');
  if (!win) { toast('Allow popups to print bulk ID cards', 'err'); return; }
  const html = emps.map(e => `<div class="id-cut-block">${buildIdCardPairHtml(co, e, { layout: idCardLayout, accent: idCardAccent, deptLine: idCardDeptLine, validYears: idCardValidYears, showLogo: idCardShowLogo, showWm: idCardShowWm, showSig: idCardShowSig, showBack: idCardShowBack })}</div>`).join('');
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(co.name)} - Employee ID Cards</title>
    <link rel="stylesheet" href="styles.css">
    <style>body{background:#fff!important;margin:0;padding:12px}.id-cut-block{border-bottom:1px dashed #94A3B8;padding:14px 0;page-break-inside:avoid;display:flex;justify-content:center}.ido-card,.id-card{box-shadow:none!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}@media print{@page{size:A4;margin:8mm}body{padding:0}}</style>
  </head><body>${html}<script>setTimeout(()=>window.print(),450);<\/script></body></html>`);
  win.document.close();
}

function openPolicyModal(id = '') {
  const co = curCo();
  const p = id ? (co.policies || []).find(x => x.id === id) : null;
  modal(`<div class="mhd"><h3>${p ? 'Edit Policy' : 'Publish Company Policy'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      <label class="f" style="grid-column:1/-1">Policy Title *<input id="polTitle" value="${esc(p?.title || '')}" placeholder="e.g. Attendance & Punctuality Policy"></label>
      <label class="f">Category<select id="polCat">${['HR Policy', 'Leave & Time', 'Payroll & Expense', 'Code of Conduct', 'IT & Security', 'Health & Safety', 'Compliance'].map(c => `<option ${(p?.category || 'HR Policy') === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="f">Version<input id="polVer" value="${esc(p?.version || '1.0')}"></label>
      <label class="f">Effective Date<input id="polDate" type="date" value="${esc(p?.effectiveDate || todayLocal())}"></label>
      <label class="chk-box" style="margin-top:18px"><input id="polAck" type="checkbox" ${p ? (p.requiresAck ? 'checked' : '') : 'checked'}> <span>Require employee acknowledgment</span></label>
      <label class="f" style="grid-column:1/-1">Policy Summary / Content *<textarea id="polBody" rows="7" placeholder="Write the official policy details, rules, and exceptions...">${esc(p?.content || '')}</textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="savePolicy('${esc(id)}')">Save Policy</button></div>`, 'lg');
}

function savePolicy(id) {
  const co = curCo();
  const title = document.getElementById('polTitle').value.trim();
  const content = document.getElementById('polBody').value.trim();
  if (!title || !content) return toast('Policy title and content are required', 'err');
  const obj = {
    title,
    category: document.getElementById('polCat').value,
    version: document.getElementById('polVer').value.trim() || '1.0',
    effectiveDate: document.getElementById('polDate').value || todayLocal(),
    requiresAck: document.getElementById('polAck').checked,
    content
  };
  if (id) {
    const p = co.policies.find(x => x.id === id);
    if (!p) return;
    Object.assign(p, obj);
    addCoAudit(co, 'Policy Updated', `${title} (v${obj.version})`);
  } else {
    co.policies.unshift({ id: uid('pol'), ...obj, createdAt: todayLocal(), acks: [] });
    addCoAudit(co, 'Policy Published', `${title} (v${obj.version})`);
  }
  saveDB(); closeM(); toast('Policy saved', 'ok'); render();
}

function viewPolicyModal(id) {
  const co = curCo();
  const p = (co.policies || []).find(x => x.id === id);
  if (!p) return;
  const me = curEmp();
  const myAck = me ? (p.acks || []).find(a => a.empId === me.id) : null;
  modal(`<div class="mhd"><h3>${esc(p.title)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="row wrap g8 mb12"><span class="pill info">${esc(p.category)}</span><span class="xs mut mono">Version ${esc(p.version)}</span><span class="xs mut">Effective ${esc(dateLabel(p.effectiveDate))}</span></div>
    <div class="policy-text">${esc(p.content).replace(/\n/g, '<br>')}</div>
    ${canManageDocs(co) ? `<div class="xs mut mt12">Acknowledged by <b>${(p.acks || []).length}</b> employee(s).</div>` : ''}
    <div class="mft">
      <button class="b g" onclick="closeM()">Close</button>
      ${me && p.requiresAck && !myAck ? `<button class="b" onclick="ackPolicy('${esc(p.id)}');closeM()">I Have Read &amp; Acknowledge</button>` : ''}
    </div>`, 'lg');
}

function ackPolicy(id) {
  const co = curCo(), me = curEmp();
  const p = (co?.policies || []).find(x => x.id === id);
  if (!p || !me) return;
  p.acks = p.acks || [];
  if (!p.acks.some(a => a.empId === me.id)) {
    p.acks.push({ empId: me.id, name: me.name, date: todayLocal() });
    addCoAudit(co, 'Policy Acknowledged', `${me.code} acknowledged ${p.title}`);
    saveDB(); toast('Policy acknowledged', 'ok'); render();
  }
}

function deletePolicy(id) {
  confirmDlg('Delete Policy', 'Remove this policy from the company library? Existing acknowledgments will be removed.', () => {
    const co = curCo();
    const p = co.policies.find(x => x.id === id);
    co.policies = co.policies.filter(x => x.id !== id);
    addCoAudit(co, 'Policy Deleted', p?.title || id);
    saveDB(); toast('Policy deleted', 'ok'); render();
  });
}

function openDocUploadModal() {
  const co = curCo(), me = curEmp();
  const canMgr = canManageDocs(co);
  const emps = co.emps.slice().sort((a, b) => a.name.localeCompare(b.name));
  if (!canMgr && !me) return toast('No employee profile linked', 'err');
  modal(`<div class="mhd"><h3>Add Document</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      ${canMgr ? `<label class="f">Employee *<select id="dcEmp">${emps.map(e => `<option value="${esc(e.id)}">${esc(e.code)} — ${esc(e.name)}</option>`).join('')}</select></label>` : `<input type="hidden" id="dcEmp" value="${esc(me.id)}">`}
      <label class="f">Category<select id="dcCat">${DOC_CATEGORIES.map(c => `<option>${c}</option>`).join('')}</select></label>
      <label class="f">Document Title *<input id="dcTitle" placeholder="e.g. PAN Card Copy"></label>
      <label class="f">Document / Reference No.<input id="dcNo" placeholder="Optional ID number"></label>
      <label class="f">Expiry Date (if applicable)<input id="dcExp" type="date"></label>
      <label class="f">External Link (Drive / URL)<input id="dcUrl" placeholder="https://... (optional)"></label>
      <label class="f" style="grid-column:1/-1">Attach File (PDF / Image, max 1 MB)<input id="dcFile" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp"></label>
      <label class="f" style="grid-column:1/-1">Notes<textarea id="dcNotes" rows="2"></textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveDocUpload()">Save Document</button></div>`, 'lg');
}

function saveDocUpload() {
  const co = curCo(), me = curEmp();
  const empId = document.getElementById('dcEmp').value || me?.id;
  const title = document.getElementById('dcTitle').value.trim();
  const cat = document.getElementById('dcCat').value;
  const docNo = document.getElementById('dcNo').value.trim();
  const expiryDate = document.getElementById('dcExp').value;
  const url = document.getElementById('dcUrl').value.trim();
  const notes = document.getElementById('dcNotes').value.trim();
  const fileEl = document.getElementById('dcFile');
  if (!empId || !title) return toast('Employee and document title are required', 'err');
  const f = fileEl?.files?.[0];
  if (f && f.size > 1024 * 1024) return toast('File must be 1 MB or smaller for browser storage', 'err');

  const commit = (dataUrl, fileName) => {
    const status = canManageDocs(co) ? 'Verified' : 'Pending Review';
    co.documents.unshift({
      id: uid('doc'), empId, category: cat, title, docNo, expiryDate, url, notes,
      fileName: fileName || '', fileData: dataUrl || '',
      status, remarks: '', uploadedAt: todayLocal(), uploadedBy: currentActorName()
    });
    const emp = getEmp(co, empId);
    addCoAudit(co, 'Document Added', `${title} (${cat}) for ${emp?.code || empId}`);
    saveDB(); closeM(); toast('Document saved', 'ok'); render();
  };

  if (f) {
    const r = new FileReader();
    r.onload = () => commit(String(r.result || ''), f.name);
    r.readAsDataURL(f);
  } else {
    commit('', '');
  }
}

function viewDocModal(id) {
  const co = curCo();
  const d = (co.documents || []).find(x => x.id === id);
  if (!d) return;
  const emp = getEmp(co, d.empId);
  const preview = d.fileData
    ? (d.fileData.startsWith('data:image/') ? `<img src="${d.fileData}" alt="${esc(d.title)}" style="max-width:100%;max-height:420px;border:1px solid var(--bd);border-radius:4px">` : `<div class="note">Attached file: <b>${esc(d.fileName || 'Document')}</b> — <a href="${d.fileData}" download="${esc(d.fileName || d.title)}" class="b sm" style="display:inline-flex;margin-left:8px">Download</a></div>`)
    : (d.url ? `<div class="note">Reference link: <a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${esc(d.url)}</a></div>` : '<div class="xs mut">No binary attachment stored (metadata record only).</div>');
  modal(`<div class="mhd"><h3>${esc(d.title)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2 mb12 xs">
      <div><b>Employee:</b> ${esc(emp?.name || '—')} (${esc(emp?.code || '')})</div>
      <div><b>Category:</b> ${esc(d.category)}</div>
      <div><b>Reference No:</b> <span class="mono">${esc(d.docNo || '—')}</span></div>
      <div><b>Status:</b> ${esc(d.status)}</div>
      <div><b>Uploaded:</b> ${esc(dateLabel(d.uploadedAt))} by ${esc(d.uploadedBy || '—')}</div>
      <div><b>Expiry:</b> ${esc(d.expiryDate ? dateLabel(d.expiryDate) : '—')}</div>
    </div>
    ${d.notes ? `<div class="xs mut mb12"><b>Notes:</b> ${esc(d.notes)}</div>` : ''}
    ${d.remarks ? `<div class="note warn mb12"><b>HR Remarks:</b> ${esc(d.remarks)}</div>` : ''}
    <div style="text-align:center">${preview}</div>
    <div class="mft"><button class="b g" onclick="closeM()">Close</button></div>`, 'lg');
}

function verifyDoc(id, status) {
  const co = curCo();
  const d = co.documents.find(x => x.id === id);
  if (!d) return;
  d.status = status;
  d.verifiedBy = currentActorName();
  d.verifiedAt = todayLocal();
  addCoAudit(co, 'Document Verified', `${d.title} marked ${status}`);
  saveDB(); toast(`Document marked ${status}`, 'ok'); render();
}

function flagDocReupload(id) {
  modal(`<div class="mhd"><h3>Request Re-upload</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <label class="f">Reason / Feedback for Employee *<textarea id="docRetRsn" rows="3" placeholder="e.g. Image blurry or document expired"></textarea></label>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b r" onclick="submitDocReturn('${esc(id)}')">Return Document</button></div>`);
}

function submitDocReturn(id) {
  const rsn = document.getElementById('docRetRsn').value.trim();
  if (!rsn) return toast('Enter a reason', 'err');
  const co = curCo();
  const d = co.documents.find(x => x.id === id);
  if (!d) return;
  d.status = 'Re-upload Required';
  d.remarks = rsn;
  addCoAudit(co, 'Document Returned', `${d.title}: ${rsn}`);
  saveDB(); closeM(); toast('Document returned for re-upload', 'ok'); render();
}

function deleteDoc(id) {
  confirmDlg('Delete Document', 'Remove this document record permanently?', () => {
    const co = curCo();
    const d = co.documents.find(x => x.id === id);
    co.documents = co.documents.filter(x => x.id !== id);
    addCoAudit(co, 'Document Deleted', d?.title || id);
    saveDB(); toast('Document deleted', 'ok'); render();
  });
}

function exportDocsCSV() {
  const co = curCo();
  csvDownload(`${co.prefix}_documents_${todayLocal()}.csv`,
    ['Employee ID', 'Employee Name', 'Category', 'Title', 'Reference No', 'Status', 'Expiry Date', 'Uploaded On'],
    (co.documents || []).map(d => {
      const e = getEmp(co, d.empId);
      return [e?.code || '', e?.name || '', d.category, d.title, d.docNo || '', d.status, d.expiryDate || '', d.uploadedAt || ''];
    }));
}

/* =========================================================================
   2. ASSET REGISTER (assetsV)
   ========================================================================= */
function assetsV() {
  const co = curCo();
  if (!co) return '';
  const me = curEmp();
  const canMgr = canManageAssets(co);
  const all = co.assets || [];

  if (!canMgr) assetsSubTab = 'my';
  else if (!me && assetsSubTab === 'my') assetsSubTab = 'all';

  const reqs = co.assetRequests || [];
  const visReqs = canMgr ? reqs : reqs.filter(r => r.empId === me?.id);
  const warrantyDue = all.filter(a => a.warrantyExpiry && daysBetweenLocal(todayLocal(), a.warrantyExpiry) <= 30).length;

  const tabs = [
    ...(me ? [['my', `My Assigned Assets (${all.filter(a => a.assignedTo === me.id && a.status === 'Assigned').length})`, 'laptop']] : []),
    ['reqs', `Asset Requests (${visReqs.filter(r => r.status === 'Pending').length} pending)`, 'plus'],
    ...(canMgr ? [['all', `Inventory Register (${all.length})`, 'layers']] : [])
  ];
  if (!tabs.length) return `<div class="empty">No assets module view available.</div>`;
  if (!tabs.some(t => t[0] === assetsSubTab)) assetsSubTab = tabs[0][0];

  if (assetsSubTab === 'reqs') {
    return `<div class="tabs mb14">${tabs.map(([k, l, icon]) => `<button class="tab ${assetsSubTab === k ? 'on' : ''}" onclick="assetsSubTab='${k}';render()">${ic(icon, 'i sm')} ${l}</button>`).join('')}</div>
    <div class="card">
      <div class="row-b mb12 wrap g8">
        <div><h3 style="margin:0">Asset Requests</h3><div class="xs mut">Request laptops, phones, access cards, or replacements with HR approval tracking.</div></div>
        <button class="b pri sm" onclick="openAssetRequestModal()">${ic('plus')} Request Asset</button>
      </div>
      ${!visReqs.length ? `<div class="empty">${ic('laptop', 'i lg')}<div>No asset requests submitted yet.</div></div>` :
      `<div class="tw"><table><thead><tr><th>Date</th><th>Employee</th><th>Category</th><th>Justification</th><th>Status</th><th>Action</th></tr></thead><tbody>
        ${visReqs.map(r => {
          const e = getEmp(co, r.empId);
          return `<tr><td class="mono xs">${esc(r.date)}</td><td><b>${esc(e?.name || '—')}</b><div class="xs mut mono">${esc(e?.code || '')}</div></td><td>${esc(r.category)}</td><td class="xs">${esc(r.reason)}</td><td><span class="pill ${r.status === 'Approved' ? 'ok' : r.status === 'Rejected' ? 'bad' : 'warn'}">${esc(r.status)}</span></td><td class="nowrap">${canMgr && r.status === 'Pending' ? `<button class="b sm" onclick="decideAssetRequest('${esc(r.id)}','Approved')">Approve</button> <button class="b g sm" onclick="decideAssetRequest('${esc(r.id)}','Rejected')">Reject</button>` : '—'}</td></tr>`;
        }).join('')}
      </tbody></table></div>`}
    </div>`;
  }

  const list = assetsSubTab === 'my' ? all.filter(a => a.assignedTo === me?.id && a.status === 'Assigned') : all;
  const totalVal = all.reduce((s, a) => s + (Number(a.cost) || 0), 0);

  return `
  <div class="tabs mb14">${tabs.map(([k, l, icon]) => `<button class="tab ${assetsSubTab === k ? 'on' : ''}" onclick="assetsSubTab='${k}';render()">${ic(icon, 'i sm')} ${l}</button>`).join('')}</div>
  ${canMgr && assetsSubTab === 'all' ? `
  <div class="stat-grid">
    <div class="stat"><div class="sl">Total Assets</div><div class="sv">${all.length}</div></div>
    <div class="stat"><div class="sl">Assigned</div><div class="sv">${all.filter(a => a.status === 'Assigned').length}</div></div>
    <div class="stat"><div class="sl">Available</div><div class="sv">${all.filter(a => a.status === 'Available').length}</div></div>
    <div class="stat"><div class="sl">Warranty Due ≤30d</div><div class="sv ${warrantyDue ? 'warn-t' : ''}">${warrantyDue}</div></div>
    <div class="stat"><div class="sl">Register Value</div><div class="sv">${inr(totalVal)}</div></div>
  </div>` : ''}
  <div class="card">
    <div class="row-b mb12 wrap g8">
      <div><h3 style="margin:0">${assetsSubTab === 'my' ? 'My Assigned Company Assets' : 'Company Asset Register'}</h3><div class="xs mut">${assetsSubTab === 'my' ? 'Hardware, ID cards, and equipment currently assigned to you.' : 'Track company hardware, serial numbers, warranty/AMC expiry, and employee handovers.'}</div></div>
      ${canMgr && assetsSubTab === 'all' ? `<div class="row g6"><button class="b g sm" onclick="exportAssetsCSV()">${ic('dl')} Export CSV</button><button class="b pri sm" onclick="openAssetModal()">${ic('plus')} Add Asset</button></div>` : `<button class="b pri sm" onclick="openAssetRequestModal()">${ic('plus')} Request Asset</button>`}
    </div>
    ${!list.length ? `<div class="empty">${ic('laptop', 'i lg')}<div>${assetsSubTab === 'my' ? 'No company assets are currently assigned to you.' : 'No assets registered yet.'}</div></div>` :
    `<div class="tw"><table><thead><tr><th>Asset Tag</th><th>Item &amp; Model</th><th>Category</th><th>Serial No.</th>${assetsSubTab === 'all' ? '<th>Assigned To</th><th>Status</th><th>Value</th><th>Action</th>' : '<th>Assigned On</th><th>Condition</th><th>Warranty</th>'}</tr></thead><tbody>
      ${list.map(a => {
        const emp = a.assignedTo ? getEmp(co, a.assignedTo) : null;
        const stCls = a.status === 'Assigned' ? 'info' : a.status === 'Available' ? 'ok' : a.status === 'Under Repair' ? 'warn' : 'mu';
        return `<tr>
          <td class="mono xs"><b>${esc(a.tag)}</b></td>
          <td><b>${esc(a.name)}</b><div class="xs mut">${esc(a.brand || '')}</div></td>
          <td>${esc(a.category)}</td>
          <td class="mono xs">${esc(a.serialNo || '—')}</td>
          ${assetsSubTab === 'all' ? `
            <td>${emp ? `${esc(emp.name)}<div class="xs mut mono">${esc(emp.code)} · ${esc(dateLabel(a.assignedDate))}</div>` : '—'}</td>
            <td><span class="pill ${stCls}">${esc(a.status)}</span></td>
            <td class="mono xs">${a.cost ? inr(a.cost) : '—'}</td>
            <td class="nowrap">
              ${a.status === 'Available' ? `<button class="b sm" onclick="openAssignAssetModal('${esc(a.id)}')">Assign</button>` : ''}
              ${a.status === 'Assigned' ? `<button class="b g sm" onclick="returnAssetModal('${esc(a.id)}')">Return</button>` : ''}
              <button class="b g sm" onclick="openAssetModal('${esc(a.id)}')">Edit</button>
              <button class="b g sm" onclick="deleteAsset('${esc(a.id)}')">${ic('trash', 'i sm')}</button>
            </td>` : `
            <td class="xs">${esc(dateLabel(a.assignedDate))}</td>
            <td class="xs">${esc(a.condition || 'Good')}</td>
            <td class="xs">${a.warrantyExpiry ? esc(dateLabel(a.warrantyExpiry)) : '—'}</td>`}
        </tr>`;
      }).join('')}
    </tbody></table></div>`}
  </div>`;
}

function openAssetModal(id = '') {
  const co = curCo();
  const a = id ? (co.assets || []).find(x => x.id === id) : null;
  modal(`<div class="mhd"><h3>${a ? `Edit Asset — ${esc(a.tag)}` : 'Register New Asset'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      <label class="f">Asset Name *<input id="asName" value="${esc(a?.name || '')}" placeholder="e.g. ThinkPad E14 Gen 5"></label>
      <label class="f">Category<select id="asCat">${ASSET_CATEGORIES.map(c => `<option ${(a?.category || 'Laptop') === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="f">Brand / Model<input id="asBrand" value="${esc(a?.brand || '')}" placeholder="e.g. Lenovo"></label>
      <label class="f">Serial Number<input id="asSer" value="${esc(a?.serialNo || '')}"></label>
      <label class="f">Purchase Date<input id="asPur" type="date" value="${esc(a?.purchaseDate || todayLocal())}"></label>
      <label class="f">Purchase Cost (INR)<input id="asCost" type="number" min="0" value="${esc(a?.cost || '')}"></label>
      <label class="f">Warranty Expiry<input id="asWar" type="date" value="${esc(a?.warrantyExpiry || '')}"></label>
      <label class="f">Condition<select id="asCond">${['New', 'Good', 'Fair', 'Damaged'].map(c => `<option ${(a?.condition || 'New') === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      ${a ? `<label class="f">Status<select id="asStat">${ASSET_STATUSES.map(s => `<option ${a.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>` : ''}
      <label class="f" style="grid-column:1/-1">Notes<textarea id="asNotes" rows="2">${esc(a?.notes || '')}</textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveAsset('${esc(id)}')">Save Asset</button></div>`, 'lg');
}

function saveAsset(id) {
  const co = curCo();
  const name = document.getElementById('asName').value.trim();
  if (!name) return toast('Asset name is required', 'err');
  const fields = {
    name,
    category: document.getElementById('asCat').value,
    brand: document.getElementById('asBrand').value.trim(),
    serialNo: document.getElementById('asSer').value.trim(),
    purchaseDate: document.getElementById('asPur').value,
    cost: Number(document.getElementById('asCost').value) || 0,
    warrantyExpiry: document.getElementById('asWar').value,
    condition: document.getElementById('asCond').value,
    notes: document.getElementById('asNotes').value.trim()
  };
  if (id) {
    const a = co.assets.find(x => x.id === id);
    if (!a) return;
    const newSt = document.getElementById('asStat')?.value || a.status;
    Object.assign(a, fields, { status: newSt });
    if (newSt !== 'Assigned') { a.assignedTo = ''; a.assignedDate = ''; }
    addCoAudit(co, 'Asset Updated', `${a.tag} (${name})`);
  } else {
    const tag = generateAssetTag(co);
    co.assets.unshift({ id: uid('ast'), tag, ...fields, status: 'Available', assignedTo: '', assignedDate: '', history: [{ d: todayLocal(), act: 'Registered', by: currentActorName() }] });
    addCoAudit(co, 'Asset Added', `${tag} — ${name}`);
  }
  saveDB(); closeM(); toast('Asset saved', 'ok'); render();
}

function openAssignAssetModal(id) {
  const co = curCo();
  const a = co.assets.find(x => x.id === id);
  if (!a) return;
  const activeEmps = co.emps.filter(e => e.status !== 'Exited').sort((x, y) => x.name.localeCompare(y.name));
  if (!activeEmps.length) return toast('No active employees to assign asset to', 'err');
  modal(`<div class="mhd"><h3>Assign Asset — ${esc(a.tag)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="sm mb12"><b>${esc(a.name)}</b> ${a.serialNo ? `· S/N: <span class="mono">${esc(a.serialNo)}</span>` : ''}</div>
    <label class="f">Assign To Employee *<select id="aaEmp">${activeEmps.map(e => `<option value="${esc(e.id)}">${esc(e.code)} — ${esc(e.name)} (${esc(empDeptName(co, e))})</option>`).join('')}</select></label>
    <label class="f">Handover Date<input id="aaDate" type="date" value="${todayLocal()}"></label>
    <label class="f">Handover Condition / Notes<input id="aaNote" placeholder="e.g. Charger and bag included"></label>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="confirmAssignAsset('${esc(id)}')">Assign Asset</button></div>`);
}

function confirmAssignAsset(id) {
  const co = curCo();
  const a = co.assets.find(x => x.id === id);
  const empId = document.getElementById('aaEmp').value;
  const emp = getEmp(co, empId);
  if (!a || !emp) return;
  a.assignedTo = empId;
  a.assignedDate = document.getElementById('aaDate').value || todayLocal();
  a.status = 'Assigned';
  a.history = a.history || [];
  a.history.unshift({ d: a.assignedDate, act: `Assigned to ${emp.code} (${emp.name})`, note: document.getElementById('aaNote').value.trim(), by: currentActorName() });
  addCoAudit(co, 'Asset Assigned', `${a.tag} → ${emp.code} (${emp.name})`);
  saveDB(); closeM(); toast(`Assigned to ${emp.name}`, 'ok'); render();
}

function returnAssetModal(id) {
  const co = curCo();
  const a = co.assets.find(x => x.id === id);
  if (!a) return;
  const emp = getEmp(co, a.assignedTo);
  modal(`<div class="mhd"><h3>Return Asset — ${esc(a.tag)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="sm mb12">Returning <b>${esc(a.name)}</b> from <b>${esc(emp?.name || '—')}</b>.</div>
    <label class="f">Condition on Return<select id="raCond">${['Good', 'Fair', 'Damaged'].map(c => `<option>${c}</option>`).join('')}</select></label>
    <label class="f">New Status<select id="raStat"><option>Available</option><option>Under Repair</option><option>Retired</option></select></label>
    <label class="f">Return Notes<input id="raNote" placeholder="Accessories checked, data wiped, etc."></label>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="confirmReturnAsset('${esc(id)}')">Confirm Return</button></div>`);
}

function confirmReturnAsset(id) {
  const co = curCo();
  const a = co.assets.find(x => x.id === id);
  if (!a) return;
  const emp = getEmp(co, a.assignedTo);
  a.condition = document.getElementById('raCond').value;
  a.status = document.getElementById('raStat').value;
  a.history = a.history || [];
  a.history.unshift({ d: todayLocal(), act: `Returned from ${emp?.code || 'employee'} (${a.condition})`, note: document.getElementById('raNote').value.trim(), by: currentActorName() });
  a.assignedTo = '';
  a.assignedDate = '';
  addCoAudit(co, 'Asset Returned', `${a.tag} returned from ${emp?.code || '—'} → ${a.status}`);
  saveDB(); closeM(); toast('Asset marked returned', 'ok'); render();
}

function deleteAsset(id) {
  confirmDlg('Delete Asset', 'Remove this asset from the register permanently?', () => {
    const co = curCo();
    const a = co.assets.find(x => x.id === id);
    co.assets = co.assets.filter(x => x.id !== id);
    addCoAudit(co, 'Asset Deleted', a?.tag || id);
    saveDB(); toast('Asset deleted', 'ok'); render();
  });
}

function exportAssetsCSV() {
  const co = curCo();
  csvDownload(`${co.prefix}_assets_${todayLocal()}.csv`,
    ['Asset Tag', 'Name', 'Category', 'Brand/Model', 'Serial No', 'Status', 'Assigned ID', 'Assigned Name', 'Cost', 'Warranty Expiry', 'Condition'],
    (co.assets || []).map(a => {
      const e = a.assignedTo ? getEmp(co, a.assignedTo) : null;
      return [a.tag, a.name, a.category, a.brand || '', a.serialNo || '', a.status, e?.code || '', e?.name || '', a.cost || 0, a.warrantyExpiry || '', a.condition || ''];
    }));
}

/* =========================================================================
   3. PERFORMANCE, GOALS & APPRAISALS (perfV)
   ========================================================================= */
function perfV() {
  const co = curCo();
  if (!co) return '';
  const me = curEmp();
  const canMgr = canManagePerf(co);
  const canHrOrAdmin = isSA() || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey());
  const visIds = visibleEmpIds(co);
  const cycles = co.reviewCycles || [];
  const goals = (co.goals || []).filter(g => canHrOrAdmin || visIds.includes(g.empId) || g.empId === me?.id);
  const appraisals = (co.appraisals || []).filter(a => canHrOrAdmin || visIds.includes(a.empId) || a.empId === me?.id);

  const tabs = [
    ['goals', `Goals & KPIs (${goals.length})`, 'target'],
    ['appraisals', `Appraisals (${appraisals.length})`, 'award'],
    ...(canHrOrAdmin ? [['cycles', `Review Cycles (${cycles.length})`, 'calendar']] : [])
  ];
  if (!tabs.some(t => t[0] === perfSubTab)) perfSubTab = tabs[0][0];

  let body = '';
  if (perfSubTab === 'goals') {
    const avgProg = goals.length ? Math.round(goals.reduce((s, g) => s + (Number(g.progress) || 0), 0) / goals.length) : 0;
    body = `
    <div class="stat-grid">
      <div class="stat"><div class="sl">Active Goals</div><div class="sv">${goals.length}</div></div>
      <div class="stat"><div class="sl">Completed</div><div class="sv">${goals.filter(g => g.status === 'Completed').length}</div></div>
      <div class="stat"><div class="sl">At Risk</div><div class="sv ${goals.some(g => g.status === 'At Risk') ? 'warn-t' : ''}">${goals.filter(g => g.status === 'At Risk').length}</div></div>
      <div class="stat"><div class="sl">Average Progress</div><div class="sv">${avgProg}%</div></div>
    </div>
    <div class="card">
      <div class="row-b mb12 wrap g8">
        <div><h3 style="margin:0">Goals &amp; Key Performance Indicators</h3><div class="xs mut">Track individual targets, weightages, and completion progress.</div></div>
        <div class="row g6">
          ${canMgr ? `<button class="b g sm" onclick="exportPerfCSV()">${ic('dl')} Export CSV</button>` : ''}
          <button class="b sm" onclick="openGoalModal()">${ic('plus')} Add Goal</button>
        </div>
      </div>
      ${!goals.length ? `<div class="empty">${ic('target', 'i lg')}<div>No goals assigned yet.</div></div>` :
      `<div class="tw"><table><thead><tr><th>Goal / KPI</th><th>Employee</th><th>Cycle</th><th>Weight</th><th>Progress</th><th>Status</th><th>Action</th></tr></thead><tbody>
        ${goals.map(g => {
          const e = getEmp(co, g.empId);
          const cy = cycles.find(c => c.id === g.cycleId);
          const stCls = g.status === 'Completed' ? 'ok' : g.status === 'At Risk' ? 'bad' : 'info';
          return `<tr>
            <td><b>${esc(g.title)}</b>${g.target ? `<div class="xs mut">Target: ${esc(g.target)}</div>` : ''}</td>
            <td>${esc(e?.name || '—')}<div class="xs mut mono">${esc(e?.code || '')}</div></td>
            <td class="xs">${esc(cy?.name || 'General')}</td>
            <td class="mono xs">${Number(g.weight || 0)}%</td>
            <td style="min-width:120px"><div class="goal-bar"><span style="width:${Math.min(100, Math.max(0, Number(g.progress) || 0))}%"></span></div><div class="xs mut mono mt4">${Number(g.progress || 0)}%</div></td>
            <td><span class="pill ${stCls}">${esc(g.status)}</span></td>
            <td class="nowrap">
              <button class="b g sm" onclick="openGoalModal('${esc(g.id)}')">Update</button>
              ${(canMgr || (me && g.empId === me.id)) ? `<button class="b g sm" onclick="deleteGoal('${esc(g.id)}')">${ic('trash', 'i sm')}</button>` : ''}
            </td>
          </tr>`;
        }).join('')}
      </tbody></table></div>`}
    </div>`;
  } else if (perfSubTab === 'appraisals') {
    body = `
    <div class="card">
      <div class="row-b mb12 wrap g8">
        <div><h3 style="margin:0">Performance Appraisals</h3><div class="xs mut">Self-evaluation followed by Manager / GM rating and recommendation.</div></div>
        <button class="b sm" onclick="openAppraisalModal()">${ic('plus')} ${canMgr ? 'Start Appraisal' : 'Submit Self-Review'}</button>
      </div>
      ${!appraisals.length ? `<div class="empty">${ic('award', 'i lg')}<div>No appraisal records yet.</div></div>` :
      `<div class="tw"><table><thead><tr><th>Employee</th><th>Cycle</th><th>Self Rating</th><th>Manager Rating</th><th>Recommendation</th><th>Status</th><th>Action</th></tr></thead><tbody>
        ${appraisals.map(a => {
          const e = getEmp(co, a.empId);
          const cy = cycles.find(c => c.id === a.cycleId);
          const stCls = a.status === 'Completed' ? 'ok' : a.status === 'Pending Manager Review' ? 'warn' : 'info';
          return `<tr>
            <td><b>${esc(e?.name || '—')}</b><div class="xs mut mono">${esc(e?.code || '')} · ${esc(e?.des || '')}</div></td>
            <td class="xs">${esc(cy?.name || '—')}</td>
            <td class="mono">${a.selfRating ? `${a.selfRating}/5` : '—'}</td>
            <td class="mono">${a.mgrRating ? `<b>${a.mgrRating}/5</b>` : '—'}</td>
            <td class="xs">${esc(a.recommendation || '—')}</td>
            <td><span class="pill ${stCls}">${esc(a.status)}</span></td>
            <td><button class="b g sm" onclick="openAppraisalModal('${esc(a.id)}')">${canMgr && a.status !== 'Completed' ? 'Review' : 'View'}</button></td>
          </tr>`;
        }).join('')}
      </tbody></table></div>`}
    </div>`;
  } else if (perfSubTab === 'cycles' && canHrOrAdmin) {
    body = `
    <div class="card">
      <div class="row-b mb12">
        <div><h3 style="margin:0">Review Cycles</h3><div class="xs mut">Define quarterly, half-yearly, or annual appraisal periods.</div></div>
        <button class="b sm" onclick="openCycleModal()">${ic('plus')} New Cycle</button>
      </div>
      ${!cycles.length ? `<div class="empty">${ic('calendar', 'i lg')}<div>No review cycles created yet.</div></div>` :
      `<div class="tw"><table><thead><tr><th>Cycle Name</th><th>Period</th><th>Status</th><th>Action</th></tr></thead><tbody>
        ${cycles.map(c => `<tr>
          <td><b>${esc(c.name)}</b></td>
          <td class="xs">${esc(dateLabel(c.startDate))} — ${esc(dateLabel(c.endDate))}</td>
          <td><span class="pill ${c.status === 'Open' ? 'ok' : 'mu'}">${esc(c.status)}</span></td>
          <td class="nowrap">
            <button class="b g sm" onclick="toggleCycleStatus('${esc(c.id)}')">${c.status === 'Open' ? 'Close' : 'Reopen'}</button>
            <button class="b g sm" onclick="openCycleModal('${esc(c.id)}')">Edit</button>
          </td>
        </tr>`).join('')}
      </tbody></table></div>`}
    </div>`;
  }

  return `<div class="tabs mb14">${tabs.map(([k, l, icon]) => `<button class="tab ${perfSubTab === k ? 'on' : ''}" onclick="perfSubTab='${k}';render()">${ic(icon, 'i sm')} ${l}</button>`).join('')}</div>${body}`;
}

function openCycleModal(id = '') {
  const co = curCo();
  const c = id ? (co.reviewCycles || []).find(x => x.id === id) : null;
  modal(`<div class="mhd"><h3>${c ? 'Edit Review Cycle' : 'New Review Cycle'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <label class="f">Cycle Name *<input id="cyName" value="${esc(c?.name || '')}" placeholder="e.g. Annual Review FY 2026-27"></label>
    <div class="g2">
      <label class="f">Start Date<input id="cyStart" type="date" value="${esc(c?.startDate || todayLocal())}"></label>
      <label class="f">End Date<input id="cyEnd" type="date" value="${esc(c?.endDate || addDaysLocal(todayLocal(), 90))}"></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveCycle('${esc(id)}')">Save Cycle</button></div>`);
}

function saveCycle(id) {
  const co = curCo();
  const name = document.getElementById('cyName').value.trim();
  if (!name) return toast('Cycle name required', 'err');
  const startDate = document.getElementById('cyStart').value;
  const endDate = document.getElementById('cyEnd').value;
  if (id) {
    const c = co.reviewCycles.find(x => x.id === id);
    if (c) Object.assign(c, { name, startDate, endDate });
  } else {
    co.reviewCycles.unshift({ id: uid('cy'), name, startDate, endDate, status: 'Open', createdAt: todayLocal() });
  }
  addCoAudit(co, 'Review Cycle Saved', name);
  saveDB(); closeM(); toast('Review cycle saved', 'ok'); render();
}

function toggleCycleStatus(id) {
  const co = curCo();
  const c = co.reviewCycles.find(x => x.id === id);
  if (!c) return;
  c.status = c.status === 'Open' ? 'Closed' : 'Open';
  addCoAudit(co, 'Review Cycle Status', `${c.name} → ${c.status}`);
  saveDB(); render();
}

function openGoalModal(id = '') {
  const co = curCo(), me = curEmp();
  const canMgr = canManagePerf(co);
  const g = id ? (co.goals || []).find(x => x.id === id) : null;
  const visIds = visibleEmpIds(co);
  const emps = co.emps.filter(e => e.status !== 'Exited' && (isSA() || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey()) || visIds.includes(e.id) || e.id === me?.id));
  modal(`<div class="mhd"><h3>${g ? 'Update Goal / KPI' : 'Add Goal / KPI'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      ${canMgr && !g ? `<label class="f">Employee *<select id="glEmp">${emps.map(e => `<option value="${esc(e.id)}">${esc(e.code)} — ${esc(e.name)}</option>`).join('')}</select></label>` : `<input type="hidden" id="glEmp" value="${esc(g?.empId || me?.id || '')}">`}
      <label class="f">Review Cycle<select id="glCy"><option value="">General</option>${(co.reviewCycles || []).map(c => `<option value="${esc(c.id)}" ${g?.cycleId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="f" style="grid-column:1/-1">Goal Title *<input id="glTitle" value="${esc(g?.title || '')}" placeholder="e.g. Maintain 98% on-time delivery"></label>
      <label class="f">Target Metric<input id="glTarget" value="${esc(g?.target || '')}" placeholder="e.g. 98% or ₹10L revenue"></label>
      <label class="f">Weightage (%)<input id="glWt" type="number" min="0" max="100" value="${esc(g?.weight ?? 20)}"></label>
      <label class="f">Progress (%)<input id="glProg" type="number" min="0" max="100" value="${esc(g?.progress ?? 0)}"></label>
      <label class="f">Status<select id="glStat">${['On Track', 'At Risk', 'Completed'].map(s => `<option ${(g?.status || 'On Track') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveGoal('${esc(id)}')">Save Goal</button></div>`, 'lg');
}

function saveGoal(id) {
  const co = curCo(), me = curEmp();
  const title = document.getElementById('glTitle').value.trim();
  const empId = document.getElementById('glEmp').value || me?.id;
  if (!title || !empId) return toast('Goal title and employee required', 'err');
  const progress = Math.min(100, Math.max(0, Number(document.getElementById('glProg').value) || 0));
  const status = progress === 100 ? 'Completed' : document.getElementById('glStat').value;
  const obj = {
    empId, cycleId: document.getElementById('glCy').value, title,
    target: document.getElementById('glTarget').value.trim(),
    weight: Math.min(100, Math.max(0, Number(document.getElementById('glWt').value) || 0)),
    progress, status
  };
  if (id) {
    const g = co.goals.find(x => x.id === id);
    if (g) Object.assign(g, obj, { updatedAt: todayLocal() });
  } else {
    co.goals.unshift({ id: uid('gl'), ...obj, createdAt: todayLocal(), updatedAt: todayLocal() });
  }
  addCoAudit(co, 'Goal Saved', title);
  saveDB(); closeM(); toast('Goal saved', 'ok'); render();
}

function deleteGoal(id) {
  confirmDlg('Delete Goal', 'Remove this KPI goal?', () => {
    const co = curCo();
    co.goals = co.goals.filter(x => x.id !== id);
    saveDB(); toast('Goal deleted', 'ok'); render();
  });
}

function openAppraisalModal(id = '') {
  const co = curCo(), me = curEmp();
  const canMgr = canManagePerf(co);
  const a = id ? (co.appraisals || []).find(x => x.id === id) : null;
  const visIds = visibleEmpIds(co);
  const emps = co.emps.filter(e => e.status !== 'Exited' && (isSA() || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey()) || visIds.includes(e.id) || e.id === me?.id));
  const isSelf = !a ? !canMgr : (me && a.empId === me.id && a.status !== 'Completed');
  const canReview = canMgr && (!a || a.empId !== me?.id || isSA() || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey()));
  modal(`<div class="mhd"><h3>${a ? 'Performance Appraisal' : (canMgr ? 'Start Appraisal' : 'Submit Self-Review')}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      ${!a && canMgr ? `<label class="f">Employee *<select id="apEmp">${emps.map(e => `<option value="${esc(e.id)}">${esc(e.code)} — ${esc(e.name)}</option>`).join('')}</select></label>` : `<input type="hidden" id="apEmp" value="${esc(a?.empId || me?.id || '')}">`}
      ${!a ? `<label class="f">Review Cycle<select id="apCy">${(co.reviewCycles || []).map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}${!(co.reviewCycles || []).length ? '<option value="">Annual Review</option>' : ''}</select></label>` : `<div class="xs"><b>Employee:</b> ${esc(getEmp(co, a.empId)?.name || '—')}</div>`}
      <label class="f">Self Rating (1–5)<select id="apSelfR" ${a && !isSelf && !canReview ? 'disabled' : ''}>${['', 1, 2, 3, 4, 5].map(v => `<option value="${v}" ${String(a?.selfRating || '') === String(v) ? 'selected' : ''}>${v ? `${v} / 5` : 'Not rated'}</option>`).join('')}</select></label>
      <label class="f">Manager Rating (1–5)<select id="apMgrR" ${!canReview ? 'disabled' : ''}>${['', 1, 2, 3, 4, 5].map(v => `<option value="${v}" ${String(a?.mgrRating || '') === String(v) ? 'selected' : ''}>${v ? `${v} / 5` : 'Pending'}</option>`).join('')}</select></label>
      <label class="f" style="grid-column:1/-1">Self-Assessment Summary<textarea id="apSelfC" rows="3" ${a && !isSelf && !canReview ? 'readonly' : ''}>${esc(a?.selfComments || '')}</textarea></label>
      ${canReview ? `
        <label class="f" style="grid-column:1/-1">Manager / GM Feedback<textarea id="apMgrC" rows="3">${esc(a?.mgrComments || '')}</textarea></label>
        <label class="f">Recommendation<select id="apRec">${['Continue', 'Merit Increment', 'Promotion', 'Training Plan', 'PIP'].map(r => `<option ${(a?.recommendation || 'Continue') === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        <label class="f">Status<select id="apStat">${['Pending Manager Review', 'Completed'].map(s => `<option ${(a?.status || 'Pending Manager Review') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      ` : (a?.mgrComments ? `<div class="note" style="grid-column:1/-1"><b>Manager Feedback:</b> ${esc(a.mgrComments)}<div class="xs mut mt4">Recommendation: ${esc(a.recommendation || '—')}</div></div>` : '')}
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button>${(isSelf || canReview) ? `<button class="b" onclick="saveAppraisal('${esc(id)}')">Save Appraisal</button>` : ''}</div>`, 'lg');
}

function saveAppraisal(id) {
  const co = curCo(), me = curEmp();
  const canMgr = canManagePerf(co);
  const empId = document.getElementById('apEmp').value || me?.id;
  if (!empId) return toast('Employee required', 'err');
  const selfRating = Number(document.getElementById('apSelfR').value) || 0;
  const selfComments = document.getElementById('apSelfC').value.trim();
  const mgrRatingEl = document.getElementById('apMgrR');
  const mgrRating = mgrRatingEl && !mgrRatingEl.disabled ? (Number(mgrRatingEl.value) || 0) : 0;
  const mgrComments = document.getElementById('apMgrC')?.value.trim() || '';
  const recommendation = document.getElementById('apRec')?.value || '';
  const status = document.getElementById('apStat')?.value || 'Pending Manager Review';

  if (id) {
    const a = co.appraisals.find(x => x.id === id);
    if (!a) return;
    if (selfRating) a.selfRating = selfRating;
    a.selfComments = selfComments;
    if (canMgr && mgrRatingEl && !mgrRatingEl.disabled) {
      a.mgrRating = mgrRating;
      a.mgrComments = mgrComments;
      a.recommendation = recommendation;
      a.status = mgrRating ? status : a.status;
      a.reviewedBy = currentActorName();
      a.reviewedAt = todayLocal();
    }
  } else {
    co.appraisals.unshift({
      id: uid('apr'), empId, cycleId: document.getElementById('apCy')?.value || '',
      selfRating, selfComments,
      mgrRating: canMgr ? mgrRating : 0,
      mgrComments: canMgr ? mgrComments : '',
      recommendation: canMgr ? recommendation : '',
      status: canMgr && mgrRating ? status : 'Pending Manager Review',
      createdAt: todayLocal(), reviewedBy: canMgr && mgrRating ? currentActorName() : ''
    });
  }
  addCoAudit(co, 'Appraisal Updated', `${getEmp(co, empId)?.code || empId} (${status})`);
  saveDB(); closeM(); toast('Appraisal saved', 'ok'); render();
}

function exportPerfCSV() {
  const co = curCo();
  csvDownload(`${co.prefix}_appraisals_${todayLocal()}.csv`,
    ['Employee ID', 'Name', 'Cycle', 'Self Rating', 'Manager Rating', 'Recommendation', 'Status'],
    (co.appraisals || []).map(a => {
      const e = getEmp(co, a.empId);
      const cy = (co.reviewCycles || []).find(c => c.id === a.cycleId);
      return [e?.code || '', e?.name || '', cy?.name || '', a.selfRating || '', a.mgrRating || '', a.recommendation || '', a.status];
    }));
}

/* =========================================================================
   4. SEPARATION, CLEARANCE & FULL & FINAL (FnF) SETTLEMENT (exitV)
   ========================================================================= */
function calcFnfBreakdown(co, sep) {
  const emp = getEmp(co, sep.empId);
  if (!emp) return null;
  const lwd = sep.lwd || todayLocal();
  const ym = lwd.slice(0, 7);
  const dim = daysIn(ym);
  const workedDays = Math.min(dim, Number(lwd.slice(8, 10)) || dim);
  const sal = emp.salary || { basic: 0 };
  const fullBasic = Number(sal.basic || 0);
  const fullDa = Math.round(sal.daMode === 'flat' ? Number(sal.daFlat || 0) : fullBasic * ((Number(sal.daPct) || 0) / 100));
  const fullHra = Math.round(sal.hraMode === 'flat' ? Number(sal.hraFlat || 0) : fullBasic * ((Number(sal.hraPct) || 0) / 100));
  const fullGross = fullBasic + fullDa + fullHra + Number(sal.conv || 0) + Number(sal.spec || 0) + Number(sal.medical || 0) + Number(sal.hostel || 0) + Number(sal.otherAllow || 0);

  const proRataPay = Math.round((fullGross * workedDays) / (dim || 30));
  const paidLeaveDays = (co.leavePolicies || []).filter(lp => lp.paid && lp.code !== 'LOP').reduce((sum, lp) => {
    const bal = getLeaveBalanceObj(co, emp.id, lp.code);
    return sum + Math.max(0, bal.closing);
  }, 0);
  const perDayBasic = fullBasic / 30;
  const leaveEncash = sep.includeLeaveEncash !== false ? Math.round(Math.min(60, paidLeaveDays) * perDayBasic) : 0;
  const bonusGratuity = Math.round(Number(sep.bonusGratuity || 0));

  const loanExposure = typeof getEmpLoanExposure === 'function' ? getEmpLoanExposure(co, emp.id) : { outstanding: 0 };
  const loanRecovery = Math.round(loanExposure.outstanding || 0);
  const noticeReq = Number(emp.noticePeriodDays ?? 30);
  const noticeServed = Math.max(0, daysBetweenLocal(sep.resignDate || todayLocal(), lwd));
  const noticeShortfallDays = sep.type === 'Resignation' ? Math.max(0, noticeReq - noticeServed) : 0;
  const noticeRecovery = sep.waiveNotice ? 0 : Math.round(noticeShortfallDays * (fullGross / 30));
  const otherRecovery = Math.round(Number(sep.otherRecovery || 0));

  const pendingAssets = (co.assets || []).filter(a => a.assignedTo === emp.id && a.status === 'Assigned');
  const totalPayable = proRataPay + leaveEncash + bonusGratuity;
  const totalDeductions = loanRecovery + noticeRecovery + otherRecovery;
  const netFnf = totalPayable - totalDeductions;

  return {
    workedDays, dim, fullGross, fullBasic,
    proRataPay, paidLeaveDays: Number(paidLeaveDays.toFixed(1)), leaveEncash, bonusGratuity,
    loanRecovery, noticeReq, noticeServed, noticeShortfallDays, noticeRecovery, otherRecovery,
    pendingAssets, totalPayable, totalDeductions, netFnf
  };
}

function exitV() {
  const co = curCo();
  if (!co) return '';
  const me = curEmp();
  const canMgr = canManageExits(co);
  const all = co.separations || [];

  if (!canMgr) exitSubTab = 'my';
  else if (!me && exitSubTab === 'my') exitSubTab = 'all';

  const tabs = [
    ...(me ? [['my', 'My Separation', 'userMinus']] : []),
    ...(canMgr ? [['all', `Separation Queue (${all.filter(s => !['Settled', 'Withdrawn', 'Rejected'].includes(s.status)).length} active)`, 'briefcase']] : [])
  ];
  if (!tabs.length) return `<div class="empty">No separation records available.</div>`;
  if (!tabs.some(t => t[0] === exitSubTab)) exitSubTab = tabs[0][0];

  const list = exitSubTab === 'my' ? all.filter(s => s.empId === me?.id) : all;
  return `
  <div class="tabs mb14">${tabs.map(([k, l, icon]) => `<button class="tab ${exitSubTab === k ? 'on' : ''}" onclick="exitSubTab='${k}';render()">${ic(icon, 'i sm')} ${l}</button>`).join('')}</div>
  <div class="card">
    <div class="row-b mb12 wrap g8">
      <div><h3 style="margin:0">${exitSubTab === 'my' ? 'Resignation & Offboarding Status' : 'Separation & Full & Final (FnF) Queue'}</h3><div class="xs mut">Notice period tracking, asset &amp; loan clearance checks, and printable FnF settlements.</div></div>
      <div class="row g6">
        ${canMgr && exitSubTab === 'all' ? `<button class="b g sm" onclick="openGratuityModal()">${ic('calculator', 'i sm')} Gratuity Calc</button><button class="b g sm" onclick="exportExitsCSV()">${ic('dl')} Export CSV</button>` : ''}
        <button class="b pri sm" onclick="openExitModal()">${ic('plus')} ${exitSubTab === 'my' ? 'Submit Resignation' : 'Initiate Separation'}</button>
      </div>
    </div>
    ${!list.length ? `<div class="empty">${ic('userMinus', 'i lg')}<div>${exitSubTab === 'my' ? 'No separation or resignation requests submitted.' : 'No employee separations in the queue.'}</div></div>` :
    `<div class="tw"><table><thead><tr><th>Employee</th><th>Type</th><th>Notice / LWD</th><th>Clearance</th><th>Est. Net FnF</th><th>Status</th><th>Action</th></tr></thead><tbody>
      ${list.map(s => {
        const e = getEmp(co, s.empId);
        const fnf = calcFnfBreakdown(co, s);
        const stCls = s.status === 'Settled' ? 'ok' : ['Rejected', 'Withdrawn'].includes(s.status) ? 'bad' : 'warn';
        const clearOk = fnf && fnf.pendingAssets.length === 0 && fnf.loanRecovery === 0;
        return `<tr>
          <td><b>${esc(e?.name || '—')}</b><div class="xs mut mono">${esc(e?.code || '')} · ${esc(e?.des || '')}</div></td>
          <td>${esc(s.type)}</td>
          <td class="xs">Req: ${esc(dateLabel(s.resignDate))}<div class="mut">LWD: <b>${esc(dateLabel(s.lwd))}</b></div></td>
          <td class="xs">${clearOk ? `<span class="ok-t">${ic('checkCircle', 'i sm')} Clear</span>` : `${fnf?.pendingAssets.length ? `<div class="bad-t">${fnf.pendingAssets.length} asset(s) due</div>` : ''}${fnf?.loanRecovery ? `<div class="warn-t">Loan ${inr(fnf.loanRecovery)}</div>` : ''}`}</td>
          <td class="mono xs"><b>${fnf ? (fnf.netFnf < 0 ? '-' + inr(Math.abs(fnf.netFnf)) : inr(fnf.netFnf)) : '—'}</b></td>
          <td><span class="pill ${stCls}">${esc(s.status)}</span></td>
          <td class="nowrap">
            <button class="b g sm" onclick="viewExitDetailModal('${esc(s.id)}')">${canMgr ? 'Manage / FnF' : 'Details'}</button>
            ${s.status === 'Settled' && canMgr ? `<button class="b g sm" onclick="quickHrLetter('${esc(s.empId)}', 'relieving')">Letter</button>` : ''}
          </td>
        </tr>`;
      }).join('')}
    </tbody></table></div>`}
  </div>`;
}

function openExitModal() {
  const co = curCo(), me = curEmp();
  const canMgr = canManageExits(co);
  const activeEmps = co.emps.filter(e => e.status !== 'Exited').sort((a, b) => a.name.localeCompare(b.name));
  const defEmp = canMgr ? activeEmps[0] : me;
  if (!defEmp) return toast('No active employee found', 'err');
  const defLwd = addDaysLocal(todayLocal(), defEmp.noticePeriodDays ?? 30);
  modal(`<div class="mhd"><h3>${canMgr ? 'Initiate Separation' : 'Submit Resignation'}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      ${canMgr ? `<label class="f">Employee *<select id="exEmp">${activeEmps.map(e => `<option value="${esc(e.id)}">${esc(e.code)} — ${esc(e.name)} (${e.noticePeriodDays ?? 30}d notice)</option>`).join('')}</select></label>` : `<input type="hidden" id="exEmp" value="${esc(me.id)}">`}
      ${canMgr ? `<label class="f">Separation Type<select id="exType">${EXIT_TYPES.map(t => `<option>${t}</option>`).join('')}</select></label>` : `<input type="hidden" id="exType" value="Resignation">`}
      <label class="f">Request / Notice Date<input id="exDate" type="date" value="${todayLocal()}"></label>
      <label class="f">Proposed Last Working Day<input id="exLwd" type="date" value="${defLwd}"></label>
      <label class="f" style="grid-column:1/-1">Reason / Comments *<textarea id="exRsn" rows="3" placeholder="Provide reason for separation or handover notes..."></textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="submitExitRequest()">Submit</button></div>`, 'lg');
}

function submitExitRequest() {
  const co = curCo(), me = curEmp();
  const empId = document.getElementById('exEmp').value || me?.id;
  const type = document.getElementById('exType').value || 'Resignation';
  const resignDate = document.getElementById('exDate').value || todayLocal();
  const lwd = document.getElementById('exLwd').value || resignDate;
  const reason = document.getElementById('exRsn').value.trim();
  if (!empId || !reason) return toast('Employee and reason are required', 'err');
  const existing = (co.separations || []).find(s => s.empId === empId && !['Settled', 'Withdrawn', 'Rejected'].includes(s.status));
  if (existing) return toast('An active separation request already exists for this employee', 'err');
  const emp = getEmp(co, empId);
  co.separations.unshift({
    id: uid('sep'), empId, type, resignDate, lwd, reason,
    status: canManageExits(co) ? 'Notice Period' : 'Pending Review',
    waiveNotice: false, includeLeaveEncash: true, bonusGratuity: 0, otherRecovery: 0,
    revokeLoginOnSettle: true, createdAt: todayLocal(), createdBy: currentActorName()
  });
  if (canManageExits(co) && emp && emp.status === 'Active') emp.status = 'Notice';
  addCoAudit(co, 'Separation Initiated', `${emp?.code || empId} — ${type} (LWD ${lwd})`);
  saveDB(); closeM(); toast('Separation request submitted', 'ok'); render();
}

function viewExitDetailModal(id) {
  const co = curCo();
  const sep = co.separations.find(x => x.id === id);
  if (!sep) return;
  const emp = getEmp(co, sep.empId);
  const canMgr = canManageExits(co);
  const fnf = calcFnfBreakdown(co, sep);
  const locked = ['Settled', 'Withdrawn', 'Rejected'].includes(sep.status);

  modal(`<div class="mhd"><h3>Separation &amp; FnF — ${esc(emp?.name || 'Employee')}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g3 mb12 xs">
      <div><b>Employee ID:</b> <span class="mono">${esc(emp?.code || '')}</span></div>
      <div><b>Type:</b> ${esc(sep.type)}</div>
      <div><b>Status:</b> <span class="pill ${sep.status === 'Settled' ? 'ok' : locked ? 'bad' : 'warn'}">${esc(sep.status)}</span></div>
      <div><b>Request Date:</b> ${esc(dateLabel(sep.resignDate))}</div>
      <div><b>Last Working Day:</b> ${esc(dateLabel(sep.lwd))}</div>
      <div><b>Notice Served:</b> ${fnf.noticeServed} / ${fnf.noticeReq} days</div>
    </div>
    <div class="note mb12"><b>Reason:</b> ${esc(sep.reason)}</div>
    <div class="g2 mb12">
      <div class="card" style="padding:12px">
        <h4 style="margin:0 0 8px">Clearance Checklist</h4>
        <div class="chk-row"><span>Assigned Assets</span><span class="${fnf.pendingAssets.length ? 'bad-t' : 'ok-t'}">${fnf.pendingAssets.length ? `${fnf.pendingAssets.length} pending return` : 'All returned'}</span></div>
        <div class="chk-row"><span>Active Staff Loans</span><span class="${fnf.loanRecovery ? 'warn-t' : 'ok-t'}">${fnf.loanRecovery ? inr(fnf.loanRecovery) + ' recovered in FnF' : 'No dues'}</span></div>
        <div class="chk-row"><span>Notice Shortfall</span><span class="${fnf.noticeShortfallDays && !sep.waiveNotice ? 'warn-t' : 'ok-t'}">${fnf.noticeShortfallDays} day(s)${sep.waiveNotice ? ' (waived)' : ''}</span></div>
      </div>
      <div class="card" style="padding:12px">
        <h4 style="margin:0 0 8px">FnF Estimate</h4>
        <div class="chk-row"><span>Pro-rata Salary (${fnf.workedDays}/${fnf.dim}d)</span><span class="mono">${inr(fnf.proRataPay)}</span></div>
        <div class="chk-row"><span>Leave Encashment (${fnf.paidLeaveDays}d)</span><span class="mono">${inr(fnf.leaveEncash)}</span></div>
        <div class="chk-row"><span>Bonus / Gratuity</span><span class="mono">${inr(fnf.bonusGratuity)}</span></div>
        <div class="chk-row"><span>Less: Loan + Notice + Other</span><span class="mono bad-t">-${inr(fnf.totalDeductions)}</span></div>
        <div class="chk-row" style="border-top:1px solid var(--bd);padding-top:6px;margin-top:4px"><b>Net Settlement</b><b class="mono">${fnf.netFnf < 0 ? '-' + inr(Math.abs(fnf.netFnf)) : inr(fnf.netFnf)}</b></div>
      </div>
    </div>
    ${canMgr && !locked ? `
    <div class="g2 mb12">
      <label class="f">Last Working Day<input id="fnfLwd" type="date" value="${esc(sep.lwd)}"></label>
      <label class="f">Status<select id="fnfStat">${['Pending Review', 'Notice Period', 'Clearance Pending', 'Rejected'].map(st => `<option ${sep.status === st ? 'selected' : ''}>${st}</option>`).join('')}</select></label>
      <label class="f">Bonus / Gratuity (INR)<input id="fnfBon" type="number" min="0" value="${Number(sep.bonusGratuity || 0)}"></label>
      <label class="f">Other Recovery (Damage / Adv.)<input id="fnfRec" type="number" min="0" value="${Number(sep.otherRecovery || 0)}"></label>
      <label class="chk-box"><input id="fnfEnc" type="checkbox" ${sep.includeLeaveEncash !== false ? 'checked' : ''}> <span>Include Paid Leave Encashment</span></label>
      <label class="chk-box"><input id="fnfWaive" type="checkbox" ${sep.waiveNotice ? 'checked' : ''}> <span>Waive Notice Shortfall Recovery</span></label>
    </div>` : ''}
    <div class="mft wrap g6">
      <button class="b g" onclick="printFnfStatement('${esc(sep.id)}')">${ic('printer')} Print FnF Statement</button>
      ${canMgr && !locked ? `<button class="b g" onclick="saveExitChanges('${esc(sep.id)}')">Save Draft</button><button class="b r" onclick="finalizeExitSettlement('${esc(sep.id)}')">Finalize &amp; Settle FnF</button>` : ''}
      ${!canMgr && !locked ? `<button class="b g" onclick="withdrawExit('${esc(sep.id)}')">Withdraw Request</button>` : ''}
      <button class="b g" onclick="closeM()">Close</button>
    </div>`, 'xl');
}

function saveExitChanges(id) {
  const co = curCo();
  const sep = co.separations.find(x => x.id === id);
  if (!sep) return;
  sep.lwd = document.getElementById('fnfLwd').value || sep.lwd;
  sep.status = document.getElementById('fnfStat').value;
  sep.bonusGratuity = Math.max(0, Number(document.getElementById('fnfBon').value) || 0);
  sep.otherRecovery = Math.max(0, Number(document.getElementById('fnfRec').value) || 0);
  sep.includeLeaveEncash = document.getElementById('fnfEnc').checked;
  sep.waiveNotice = document.getElementById('fnfWaive').checked;
  const emp = getEmp(co, sep.empId);
  if (emp && sep.status === 'Notice Period' && emp.status === 'Active') emp.status = 'Notice';
  addCoAudit(co, 'Separation Updated', `${emp?.code || sep.empId} → ${sep.status}`);
  saveDB(); closeM(); toast('Separation record updated', 'ok'); render();
}

function finalizeExitSettlement(id) {
  saveExitChanges(id);
  const co = curCo();
  const sep = co.separations.find(x => x.id === id);
  const emp = sep ? getEmp(co, sep.empId) : null;
  if (!sep || !emp) return;
  const fnf = calcFnfBreakdown(co, sep);
  const warn = fnf.pendingAssets.length ? `Warning: ${fnf.pendingAssets.length} company asset(s) are still assigned. ` : '';
  confirmDlg('Finalize Full & Final Settlement', `${warn}Mark ${emp.name} (${emp.code}) as Exited, close active loans as recovered in FnF (${inr(fnf.loanRecovery)}), and revoke portal login access?`, () => {
    sep.status = 'Settled';
    sep.settledAt = todayLocal();
    sep.settledBy = currentActorName();
    sep.snapshot = fnf;
    emp.status = 'Exited';
    emp.exitDate = sep.lwd;
    emp.banned = true;
    emp.banReason = `Separated (${sep.type}) on ${sep.lwd}`;
    emp.hist = emp.hist || [];
    emp.hist.push({ d: sep.lwd, t: 'Exited', n: `FnF settled (${inr(fnf.netFnf)}) — ${sep.type}` });
    (co.loans || []).forEach(l => {
      if (l.empId === emp.id && l.status === 'Disbursement Completed' && Number(l.remainingBalance) > 0) {
        l.repayments = l.repayments || [];
        l.repayments.push({ d: todayLocal(), ym: sep.lwd.slice(0, 7), amount: Number(l.remainingBalance), source: 'FnF Settlement', by: currentActorName() });
        l.remainingBalance = 0;
        l.status = 'Closed';
      }
    });
    addCoAudit(co, 'FnF Settled & Exited', `${emp.code} (${emp.name}) Net FnF ${inr(fnf.netFnf)}`);
    saveDB(); toast('Full & Final settled and employee marked Exited', 'ok'); render();
  });
}

function withdrawExit(id) {
  confirmDlg('Withdraw Resignation', 'Cancel this separation request?', () => {
    const co = curCo();
    const sep = co.separations.find(x => x.id === id);
    if (!sep) return;
    sep.status = 'Withdrawn';
    saveDB(); closeM(); toast('Request withdrawn', 'ok'); render();
  });
}

function printFnfStatement(id) {
  const co = curCo();
  const sep = co.separations.find(x => x.id === id);
  const emp = sep ? getEmp(co, sep.empId) : null;
  if (!sep || !emp) return;
  const fnf = sep.snapshot || calcFnfBreakdown(co, sep);
  const html = letterHeadHtml(co, 'FULL & FINAL SETTLEMENT STATEMENT', `${co.prefix}/FNF/${emp.code}`, sep.settledAt || todayLocal(), `
    <table class="letter-tbl">
      <tr><td><b>Employee Name</b></td><td>${esc(emp.name)}</td><td><b>Employee ID</b></td><td class="mono">${esc(emp.code)}</td></tr>
      <tr><td><b>Department</b></td><td>${esc(empDeptName(co, emp))}</td><td><b>Designation</b></td><td>${esc(emp.des)}</td></tr>
      <tr><td><b>Date of Joining</b></td><td>${esc(dateLabel(emp.doj))}</td><td><b>Last Working Day</b></td><td>${esc(dateLabel(sep.lwd))}</td></tr>
      <tr><td><b>Separation Type</b></td><td>${esc(sep.type)}</td><td><b>Settlement Status</b></td><td>${esc(sep.status)}</td></tr>
    </table>
    <table class="letter-tbl">
      <tr><th>Earnings / Payable</th><th style="text-align:right">Amount (INR)</th><th>Deductions / Recoveries</th><th style="text-align:right">Amount (INR)</th></tr>
      <tr><td>Pro-rata Salary (${fnf.workedDays}/${fnf.dim} days)</td><td style="text-align:right" class="mono">${fmt(fnf.proRataPay)}</td><td>Staff Loan Recovery</td><td style="text-align:right" class="mono">${fmt(fnf.loanRecovery)}</td></tr>
      <tr><td>Leave Encashment (${fnf.paidLeaveDays} days)</td><td style="text-align:right" class="mono">${fmt(fnf.leaveEncash)}</td><td>Notice Shortfall (${fnf.noticeShortfallDays} days)</td><td style="text-align:right" class="mono">${fmt(fnf.noticeRecovery)}</td></tr>
      <tr><td>Bonus / Gratuity / Ex-Gratia</td><td style="text-align:right" class="mono">${fmt(fnf.bonusGratuity)}</td><td>Asset / Other Recovery</td><td style="text-align:right" class="mono">${fmt(fnf.otherRecovery)}</td></tr>
      <tr><td><b>Total Payable</b></td><td style="text-align:right" class="mono"><b>${fmt(fnf.totalPayable)}</b></td><td><b>Total Recoveries</b></td><td style="text-align:right" class="mono"><b>${fmt(fnf.totalDeductions)}</b></td></tr>
    </table>
    <p style="margin-top:14px;font-size:14px"><b>Net Full &amp; Final ${fnf.netFnf >= 0 ? 'Payable' : 'Recoverable'}: ${inr(Math.abs(fnf.netFnf))}</b><br>
    <span class="xs">(${esc(numWords(Math.abs(fnf.netFnf)))})</span></p>
  `, { showLogo: true, showSig: false });
  modal(`<div class="mhd"><h3>FnF Statement Preview</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="letter-stage">${html}</div>
    <div class="mft"><button class="b g" onclick="closeM()">Close</button><button class="b" onclick="printElementById('printableLetter', 'FnF-${esc(emp.code)}')">${ic('printer')} Print / Save PDF</button></div>`, 'xl');
}

function exportExitsCSV() {
  const co = curCo();
  csvDownload(`${co.prefix}_separations_${todayLocal()}.csv`,
    ['Employee ID', 'Name', 'Type', 'Request Date', 'Last Working Day', 'Status', 'Net FnF'],
    (co.separations || []).map(s => {
      const e = getEmp(co, s.empId);
      const fnf = s.snapshot || calcFnfBreakdown(co, s);
      return [e?.code || '', e?.name || '', s.type, s.resignDate, s.lwd, s.status, fnf ? fnf.netFnf : 0];
    }));
}

function openAssetRequestModal() {
  const co = curCo(), me = curEmp();
  const canMgr = canManageAssets(co);
  const emps = co.emps.filter(e => e.status !== 'Exited');
  if (!me && !emps.length) return toast('No employees found', 'err');
  modal(`<div class="mhd"><h3>Request Company Asset</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="g2">
      ${me && !canMgr ? `<input type="hidden" id="ar_emp" value="${esc(me.id)}">` : `<label class="f">Employee<select id="ar_emp">${emps.map(e => `<option value="${esc(e.id)}" ${me?.id === e.id ? 'selected' : ''}>${esc(e.code)} — ${esc(e.name)}</option>`).join('')}</select></label>`}
      <label class="f">Asset Category<select id="ar_cat">${ASSET_CATEGORIES.map(c => `<option>${c}</option>`).join('')}</select></label>
      <label class="f" style="grid-column:1/-1">Justification / Specification *<textarea id="ar_rsn" rows="3" placeholder="Explain why this asset is needed..."></textarea></label>
    </div>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" onclick="saveAssetRequest()">Submit Request</button></div>`);
}
function saveAssetRequest() {
  const co = curCo(), me = curEmp();
  const reason = document.getElementById('ar_rsn').value.trim();
  if (!reason) return toast('Justification required', 'err');
  co.assetRequests = co.assetRequests || [];
  co.assetRequests.unshift({ id: uid('areq'), empId: document.getElementById('ar_emp').value || me?.id || '', category: document.getElementById('ar_cat').value, reason, date: todayLocal(), status: 'Pending' });
  saveDB(); closeM(); toast('Asset request submitted', 'ok'); render();
}
function decideAssetRequest(id, st) {
  const co = curCo(); const r = (co.assetRequests || []).find(x => x.id === id); if (!r) return;
  r.status = st; r.decidedBy = currentActorName();
  addCoAudit(co, `Asset Request ${st}`, `${getEmp(co, r.empId)?.code || ''} — ${r.category}`);
  saveDB(); toast(`Asset request ${st}`, 'ok'); render();
}

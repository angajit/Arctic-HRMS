/* ===== Arctic HRMS — Company News Feed, Photos & Approval Workflow ===== */
'use strict';

let feedSubTab = 'all'; // 'all' | 'pending' | 'mine'
let feedCatFilter = 'ALL';
let _feedDraftPhotos = [];
let _feedDraftText = '';
let _feedDraftCat = 'Update';
let _feedDraftPin = false;
let _feedOpenComments = new Set();

const FEED_CATEGORIES = ['Update', 'Achievement', 'Event', 'Announcement', 'Photo', 'Appreciation'];

function _feedEnsure(co) {
  co.feedPosts = Array.isArray(co.feedPosts) ? co.feedPosts : [];
  co.feedConfig = (co.feedConfig && typeof co.feedConfig === 'object') ? co.feedConfig : { directPostEmpIds: [], requireApprovalEmpIds: [] };
  if (!Array.isArray(co.feedConfig.directPostEmpIds)) co.feedConfig.directPostEmpIds = [];
  if (!Array.isArray(co.feedConfig.requireApprovalEmpIds)) co.feedConfig.requireApprovalEmpIds = [];
}

function _feedActorId() {
  if (isSA()) return `sa:${curSA()?.id || 'sa'}`;
  const u = curUser();
  if (u) return `u:${u.id}`;
  const e = curEmp();
  if (e) return `e:${e.id}`;
  return 'anon';
}

function _isUpperMgmtForFeed(co = curCo()) {
  if (!co) return false;
  if (isSA()) return true;
  const u = curUser();
  if (u) return ['Company Admin', 'Upper Authority', 'General Manager', 'HR Admin', 'Finance / Payroll Admin'].includes(u.role);
  const e = curEmp();
  if (!e) return false;
  if (['Company Admin', 'Upper Authority', 'General Manager', 'HR Admin', 'Finance / Payroll Admin'].includes(e.role)) return true;
  if ((co.depts || []).some(d => !d.archived && d.gmId === e.id)) return true;
  return false;
}

function _canManageFeedRules(co = curCo()) {
  if (!co) return false;
  if (typeof isManagingDirectorActor === 'function' && isManagingDirectorActor()) return false;
  const rk = currentRoleKey();
  return isSA() || rk === 'coAdmin' || rk === 'hr' || canPerm('manageUsers', co);
}

function _canPinFeedPost(co = curCo()) {
  return _isUpperMgmtForFeed(co);
}

function canPostDirectlyToFeed(co = curCo()) {
  if (!co) return false;
  _feedEnsure(co);
  if (isSA()) return true;
  const me = curEmp();
  if (me) {
    if (co.feedConfig.requireApprovalEmpIds.includes(me.id)) return false;
    if (co.feedConfig.directPostEmpIds.includes(me.id)) return true;
  }
  return _isUpperMgmtForFeed(co);
}

function _feedApproverLabelFor(co, emp) {
  if (!co || !emp) return 'Upper Management';
  if (emp.mgrId) {
    const m = getEmp(co, emp.mgrId);
    if (m && m.status !== 'Exited') return m.name;
  }
  if (emp.deptId) {
    const d = (co.depts || []).find(x => x.id === emp.deptId);
    if (d?.gmId) {
      const gm = getEmp(co, d.gmId);
      if (gm && gm.status !== 'Exited') return gm.name;
    }
  }
  return 'Upper Management';
}

function canApproveFeedPost(co, post) {
  if (!co || !post || post.status !== 'Pending') return false;
  if (post.authorActorId === _feedActorId()) return false; // no self-approval
  if (isSA()) return true;
  const rk = currentRoleKey();
  if (['coAdmin', 'hr', 'upper'].includes(rk)) return true;
  const me = curEmp();
  if (!me || !post.authorEmpId) return false;
  const author = getEmp(co, post.authorEmpId);
  if (!author) return false;
  if (author.mgrId === me.id) return true;
  if (author.deptId) {
    const d = (co.depts || []).find(x => x.id === author.deptId);
    if (d?.gmId === me.id) return true;
  }
  if (typeof reporteeIds === 'function' && reporteeIds(co, me.id).includes(author.id)) return true;
  return false;
}

function pendingFeedApprovalsCount(co = curCo()) {
  if (!co) return 0;
  _feedEnsure(co);
  return co.feedPosts.filter(p => p.status === 'Pending' && canApproveFeedPost(co, p)).length;
}

function _canDeleteFeedPost(co, post) {
  if (!co || !post) return false;
  if (post.authorActorId === _feedActorId()) return true;
  if (isSA()) return true;
  const rk = currentRoleKey();
  return ['coAdmin', 'hr', 'upper'].includes(rk);
}

function _feedCompressImage(file, cb) {
  if (!file || !file.type.startsWith('image/')) { toast('Select an image file (JPG, PNG, WebP)', 'err'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => toast('Could not read image file', 'err');
    img.onload = () => {
      try {
        const maxSide = 1080;
        let w = img.width, h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w >= h) { h = Math.round(h * maxSide / w); w = maxSide; }
          else { w = Math.round(w * maxSide / h); h = maxSide; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        cb(canvas.toDataURL('image/jpeg', 0.78));
      } catch (err) {
        toast('Could not process image', 'err');
      }
    };
    img.src = String(reader.result || '');
  };
  reader.readAsDataURL(file);
}

function feedAddPhotos(input) {
  const files = [...(input?.files || [])];
  if (!files.length) return;
  const remain = 4 - _feedDraftPhotos.length;
  if (remain <= 0) { toast('Maximum 4 photos per post', 'warn'); input.value = ''; return; }
  const slice = files.slice(0, remain);
  let left = slice.length;
  slice.forEach(f => {
    _feedCompressImage(f, dataUrl => {
      _feedDraftPhotos.push(dataUrl);
      left--;
      if (left === 0) {
        input.value = '';
        renderFeedDraftPreviews();
      }
    });
  });
}

function feedRemoveDraftPhoto(idx) {
  _feedDraftPhotos.splice(idx, 1);
  renderFeedDraftPreviews();
}

function renderFeedDraftPreviews() {
  const wrap = document.getElementById('fd_previews');
  if (!wrap) return;
  if (!_feedDraftPhotos.length) { wrap.innerHTML = ''; wrap.style.display = 'none'; return; }
  wrap.style.display = 'grid';
  wrap.innerHTML = _feedDraftPhotos.map((src, i) => `<div class="feed-draft-ph">
    <img src="${src}" alt="Attachment ${i + 1}">
    <button type="button" class="feed-ph-x" onclick="feedRemoveDraftPhoto(${i})" aria-label="Remove photo">${ic('close')}</button>
  </div>`).join('');
}

function submitFeedPost(coId) {
  const co = getCo(coId); if (!co) return;
  _feedEnsure(co);
  const txtEl = document.getElementById('fd_txt');
  const catEl = document.getElementById('fd_cat');
  const pinEl = document.getElementById('fd_pin');
  const body = (txtEl?.value || '').trim();
  const category = catEl?.value || 'Update';
  const photos = _feedDraftPhotos.slice();
  if (!body && !photos.length) { toast('Write a message or attach a photo to post', 'err'); return; }

  const me = curEmp();
  const direct = canPostDirectlyToFeed(co);
  const pinned = _canPinFeedPost(co) && direct && !!pinEl?.checked;
  const approverLbl = direct ? '' : _feedApproverLabelFor(co, me);

  const post = {
    id: uid('fp'),
    authorActorId: _feedActorId(),
    authorEmpId: me?.id || null,
    authorName: currentActorName(),
    authorRole: currentRoleLabel(),
    authorDes: me?.des || currentRoleLabel(),
    authorDept: me ? empDeptName(co, me) : 'Management',
    category,
    body,
    photos,
    pinned,
    status: direct ? 'Published' : 'Pending',
    approverLabel: approverLbl,
    approvedBy: direct ? currentActorName() : '',
    approvedAt: direct ? nowStamp() : '',
    rejectReason: '',
    likes: [],
    comments: [],
    createdAt: nowStamp(),
    createdIso: todayLocal()
  };

  co.feedPosts.push(post);
  addCoAudit(co, direct ? 'Feed Post Published' : 'Feed Post Submitted', `${post.authorName} · ${category}${photos.length ? ` (${photos.length} photo${photos.length === 1 ? '' : 's'})` : ''}`);
  _feedDraftPhotos = [];
  _feedDraftText = '';
  _feedDraftCat = 'Update';
  _feedDraftPin = false;
  saveDB();

  if (direct) {
    feedSubTab = 'all';
    toast('Post published to the feed', 'ok');
  } else {
    feedSubTab = 'mine';
    toast(`Post submitted — awaiting approval from ${approverLbl}`, 'ok');
  }
  render();
}

function approveFeedPost(coId, postId) {
  const co = getCo(coId); if (!co) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p || !canApproveFeedPost(co, p)) { toast('Not authorized to approve this post', 'err'); return; }
  p.status = 'Published';
  p.approvedBy = currentActorName();
  p.approvedAt = nowStamp();
  p.rejectReason = '';
  addCoAudit(co, 'Feed Post Approved', `${p.authorName} (${p.category}) approved by ${p.approvedBy}`);
  saveDB();
  toast('Post approved and published', 'ok');
  render();
}

function rejectFeedPost(coId, postId) {
  const co = getCo(coId); if (!co) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p || !canApproveFeedPost(co, p)) { toast('Not authorized to reject this post', 'err'); return; }
  const m = modal(`<div class="mhd"><h3>Reject Post</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="sm-t mu mb8">Declining post by <b>${esc(p.authorName)}</b>. Add an optional note so they can update and repost:</div>
    <label class="lb"><textarea id="fp_rej_rsn" rows="3" placeholder="Optional reason..."></textarea></label>
    <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b bad" id="fp_rej_ok">Reject Post</button></div>`);
  m.querySelector('#fp_rej_ok').onclick = () => {
    const rsn = m.querySelector('#fp_rej_rsn').value.trim();
    p.status = 'Rejected';
    p.rejectReason = rsn;
    p.approvedBy = currentActorName();
    p.approvedAt = nowStamp();
    addCoAudit(co, 'Feed Post Rejected', `${p.authorName}${rsn ? ': ' + rsn : ''}`);
    saveDB(); m.remove(); toast('Post rejected', 'ok'); render();
  };
}

function togglePinFeedPost(coId, postId) {
  const co = getCo(coId); if (!co || !_canPinFeedPost(co)) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p) return;
  p.pinned = !p.pinned;
  addCoAudit(co, p.pinned ? 'Feed Post Pinned' : 'Feed Post Unpinned', p.authorName);
  saveDB(); toast(p.pinned ? 'Post pinned to top' : 'Post unpinned', 'ok'); render();
}

function deleteFeedPost(coId, postId) {
  const co = getCo(coId); if (!co) return;
  const idx = (co.feedPosts || []).findIndex(x => x.id === postId);
  if (idx < 0) return;
  const p = co.feedPosts[idx];
  if (!_canDeleteFeedPost(co, p)) return;
  confirmDlg('Delete Post?', `Delete this post by <b>${esc(p.authorName)}</b>?`, () => {
    co.feedPosts.splice(idx, 1);
    addCoAudit(co, 'Feed Post Deleted', `${p.authorName} (${p.category})`);
    saveDB(); toast('Post deleted', 'ok'); render();
  }, 'Delete', 'bad');
}

function toggleFeedLike(coId, postId) {
  const co = getCo(coId); if (!co) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p || p.status !== 'Published') return;
  p.likes = Array.isArray(p.likes) ? p.likes : [];
  const aid = _feedActorId();
  const i = p.likes.indexOf(aid);
  if (i >= 0) p.likes.splice(i, 1);
  else p.likes.push(aid);
  saveDB(true);
  render();
}

function toggleFeedComments(postId) {
  if (_feedOpenComments.has(postId)) _feedOpenComments.delete(postId);
  else _feedOpenComments.add(postId);
  render();
}

function addFeedComment(coId, postId) {
  const co = getCo(coId); if (!co) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p || p.status !== 'Published') return;
  const inp = document.getElementById(`fc_inp_${postId}`);
  const text = (inp?.value || '').trim();
  if (!text) return;
  p.comments = Array.isArray(p.comments) ? p.comments : [];
  p.comments.push({
    id: uid('fc'),
    actorId: _feedActorId(),
    authorName: currentActorName(),
    text,
    at: nowStamp()
  });
  _feedOpenComments.add(postId);
  saveDB();
  render();
}

function deleteFeedComment(coId, postId, commentId) {
  const co = getCo(coId); if (!co) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p || !Array.isArray(p.comments)) return;
  const idx = p.comments.findIndex(c => c.id === commentId);
  if (idx < 0) return;
  const c = p.comments[idx];
  const canDel = c.actorId === _feedActorId() || isSA() || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey());
  if (!canDel) return;
  p.comments.splice(idx, 1);
  saveDB();
  render();
}

function openFeedPhotoModal(coId, postId, photoIdx) {
  const co = getCo(coId);
  const p = (co?.feedPosts || []).find(x => x.id === postId);
  const src = p?.photos?.[photoIdx];
  if (!src) return;
  modal(`<div class="mhd"><span class="sm-t"><b>${esc(p.authorName)}</b> &middot; ${esc(p.createdAt)}</span><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div style="text-align:center"><img src="${src}" alt="Post photo" style="max-width:100%;max-height:76dvh;border-radius:8px;object-fit:contain"></div>`, 'lg');
}

function openFeedRulesModal(coId) {
  const co = getCo(coId || curCo()?.id);
  if (!co || !_canManageFeedRules(co)) return;
  _feedEnsure(co);
  const emps = (co.emps || []).filter(e => e.status !== 'Exited');
  const m = modal(`<div class="mhd">
    <div><h3>Feed Posting Rules</h3><div class="mu sm-t">By default, Upper Management posts directly and employees require manager approval. Override any individual below.</div></div>
    <button class="mclose" onclick="closeM()">${ic('close')}</button>
  </div>
  ${emps.length ? `<div class="tw" style="max-height:55dvh;overflow-y:auto"><table class="compact">
    <thead><tr><th>Employee</th><th>Role</th><th>Default</th><th>Posting Mode</th></tr></thead>
    <tbody>${emps.map(e => {
      const defDirect = ['Company Admin', 'Upper Authority', 'General Manager', 'HR Admin', 'Finance / Payroll Admin'].includes(e.role) || (co.depts || []).some(d => !d.archived && d.gmId === e.id);
      const curMode = co.feedConfig.requireApprovalEmpIds.includes(e.id) ? 'approval' : co.feedConfig.directPostEmpIds.includes(e.id) ? 'direct' : 'default';
      return `<tr>
        <td><b>${esc(e.name)}</b><br><span class="mu xs-t">${esc(e.code)} &middot; ${esc(empDeptName(co, e))}</span></td>
        <td><span class="tag">${esc(e.role)}</span></td>
        <td class="xs-t mu">${defDirect ? 'Direct' : 'Approval'}</td>
        <td><select class="fr_sel" data-emp="${e.id}">
          <option value="default" ${curMode === 'default' ? 'selected' : ''}>Default (${defDirect ? 'Direct' : 'Approval'})</option>
          <option value="direct" ${curMode === 'direct' ? 'selected' : ''}>Allow Direct Post</option>
          <option value="approval" ${curMode === 'approval' ? 'selected' : ''}>Require Approval</option>
        </select></td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>` : '<div class="mu sm-t">No active employees yet.</div>'}
  <div class="mft"><button class="b g" onclick="closeM()">Cancel</button><button class="b pri" id="fr_save">Save Rules</button></div>`, 'lg');

  m.querySelector('#fr_save').onclick = () => {
    const direct = [], reqApp = [];
    m.querySelectorAll('.fr_sel').forEach(sel => {
      const id = sel.getAttribute('data-emp');
      if (sel.value === 'direct') direct.push(id);
      else if (sel.value === 'approval') reqApp.push(id);
    });
    co.feedConfig.directPostEmpIds = direct;
    co.feedConfig.requireApprovalEmpIds = reqApp;
    addCoAudit(co, 'Feed Rules Updated', `${direct.length} direct override(s), ${reqApp.length} approval override(s)`);
    saveDB(); m.remove(); toast('Feed posting rules saved', 'ok'); render();
  };
}

function _feedPostCardHtml(co, p, mode = 'all') {
  const aid = _feedActorId();
  const liked = (p.likes || []).includes(aid);
  const likeCnt = (p.likes || []).length;
  const cmtCnt = (p.comments || []).length;
  const openCmt = _feedOpenComments.has(p.id);
  const canApp = mode === 'pending' && canApproveFeedPost(co, p);
  const canPin = p.status === 'Published' && _canPinFeedPost(co);
  const canDel = _canDeleteFeedPost(co, p);
  const photos = Array.isArray(p.photos) ? p.photos : [];
  const phGridCls = photos.length === 1 ? 'g1' : photos.length === 2 ? 'g2' : 'gm';

  const statusPill = p.status === 'Pending'
    ? `<span class="pill warn">Pending Approval</span>`
    : p.status === 'Rejected'
      ? `<span class="pill bad">Rejected</span>`
      : '';

  return `<article class="card feed-card${p.pinned ? ' is-pinned' : ''}">
    <div class="feed-card-hd">
      <span class="nm">
        ${av(p.authorName)}
        <div>
          <div class="feed-author-row"><b>${esc(p.authorName)}</b>${p.pinned ? `<span class="feed-pin-tag">${ic('pin', 'i sm')} Pinned</span>` : ''}${statusPill}</div>
          <div class="mu xs-t">${esc(p.authorDes || p.authorRole)}${p.authorDept ? ` &middot; ${esc(p.authorDept)}` : ''} &middot; ${esc(p.createdAt)}</div>
        </div>
      </span>
      <div class="row" style="gap:6px;align-items:center">
        <span class="tag">${esc(p.category)}</span>
        ${canPin ? `<button type="button" class="b g sm" style="padding:4px 7px" title="${p.pinned ? 'Unpin' : 'Pin to top'}" onclick="togglePinFeedPost('${co.id}','${p.id}')">${ic('pin', 'i sm')}</button>` : ''}
        ${canDel ? `<button type="button" class="b bad-g sm" style="padding:4px 7px" title="Delete post" onclick="deleteFeedPost('${co.id}','${p.id}')">${ic('trash', 'i sm')}</button>` : ''}
      </div>
    </div>

    ${p.body ? `<div class="feed-body">${esc(p.body).replace(/\n/g, '<br>')}</div>` : ''}

    ${photos.length ? `<div class="feed-photos ${phGridCls}">${photos.map((src, i) => `<button type="button" class="feed-photo-btn" onclick="openFeedPhotoModal('${co.id}','${p.id}',${i})"><img src="${src}" alt="Photo ${i + 1}" loading="lazy"></button>`).join('')}</div>` : ''}

    ${p.status === 'Pending' && mode === 'mine' ? `<div class="feed-status-note">Waiting for approval from <b>${esc(p.approverLabel || 'your reporting manager')}</b>.</div>` : ''}
    ${p.status === 'Rejected' && p.rejectReason ? `<div class="feed-status-note bad">Reason: ${esc(p.rejectReason)}</div>` : ''}
    ${p.status === 'Published' && p.approvedBy && p.approvedBy !== p.authorName ? `<div class="mu xs-t mt8">Approved by ${esc(p.approvedBy)}</div>` : ''}

    ${canApp ? `<div class="feed-approve-bar">
      <button type="button" class="b ok sm" onclick="approveFeedPost('${co.id}','${p.id}')">${ic('checkCircle')} Approve &amp; Publish</button>
      <button type="button" class="b bad-g sm" onclick="rejectFeedPost('${co.id}','${p.id}')">${ic('xCircle')} Reject</button>
    </div>` : ''}

    ${p.status === 'Published' ? `<div class="feed-actions">
      <button type="button" class="feed-act-btn${liked ? ' on' : ''}" onclick="toggleFeedLike('${co.id}','${p.id}')">${ic('heart', 'i sm')} <span>${likeCnt ? likeCnt : 'Like'}</span></button>
      <button type="button" class="feed-act-btn${openCmt ? ' on' : ''}" onclick="toggleFeedComments('${p.id}')">${ic('messageSquare', 'i sm')} <span>${cmtCnt ? `${cmtCnt} Comment${cmtCnt === 1 ? '' : 's'}` : 'Comment'}</span></button>
    </div>
    ${openCmt ? `<div class="feed-comments">
      ${(p.comments || []).map(c => {
        const canDelC = c.actorId === aid || isSA() || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey());
        return `<div class="feed-cmt">
          ${av(c.authorName)}
          <div class="feed-cmt-body">
            <div class="row" style="justify-content:space-between;gap:6px">
              <b>${esc(c.authorName)}</b>
              <span class="mu xs-t">${esc(c.at)}${canDelC ? ` <button type="button" class="feed-cmt-del" onclick="deleteFeedComment('${co.id}','${p.id}','${c.id}')" title="Delete">&times;</button>` : ''}</span>
            </div>
            <div>${esc(c.text)}</div>
          </div>
        </div>`;
      }).join('')}
      <div class="feed-cmt-form">
        <input id="fc_inp_${p.id}" placeholder="Write a comment..." onkeydown="if(event.key==='Enter'){event.preventDefault();addFeedComment('${co.id}','${p.id}');}">
        <button type="button" class="b pri sm" onclick="addFeedComment('${co.id}','${p.id}')">Send</button>
      </div>
    </div>` : ''}` : ''}
  </article>`;
}

function feedV() {
  const co = curCo(); if (!co) return '';
  _feedEnsure(co);
  const me = curEmp();
  const aid = _feedActorId();
  const direct = canPostDirectlyToFeed(co);
  const approverLbl = direct ? '' : _feedApproverLabelFor(co, me);
  const pendList = co.feedPosts.filter(p => p.status === 'Pending' && canApproveFeedPost(co, p)).slice().reverse();
  const canShowPending = pendList.length > 0 || _isUpperMgmtForFeed(co) || (me && (co.emps || []).some(e => e.mgrId === me.id));
  if (feedSubTab === 'pending' && !canShowPending) feedSubTab = 'all';

  const mineList = co.feedPosts.filter(p => p.authorActorId === aid).slice().reverse();
  const pubSorted = co.feedPosts.filter(p => p.status === 'Published' && (feedCatFilter === 'ALL' || p.category === feedCatFilter))
    .slice()
    .reverse()
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

  const composerHtml = `<div class="card feed-composer sec">
    <div class="feed-comp-top">
      ${av(currentActorName())}
      <textarea id="fd_txt" rows="3" placeholder="Share an update, photo, achievement, or announcement with the team..." oninput="_feedDraftText=this.value">${esc(_feedDraftText)}</textarea>
    </div>
    <div id="fd_previews" class="feed-draft-grid" style="display:${_feedDraftPhotos.length ? 'grid' : 'none'}">
      ${_feedDraftPhotos.map((src, i) => `<div class="feed-draft-ph"><img src="${src}" alt="Attachment ${i + 1}"><button type="button" class="feed-ph-x" onclick="feedRemoveDraftPhoto(${i})" aria-label="Remove photo">${ic('close')}</button></div>`).join('')}
    </div>
    <div class="feed-comp-bar">
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <label class="b g sm feed-photo-lbl">${ic('image')} Photo<input type="file" accept="image/*" multiple style="display:none" onchange="feedAddPhotos(this)"></label>
        <select id="fd_cat" onchange="_feedDraftCat=this.value">${FEED_CATEGORIES.map(c => `<option ${_feedDraftCat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        ${_canPinFeedPost(co) && direct ? `<label class="login-rem xs-t"><input type="checkbox" id="fd_pin" ${_feedDraftPin ? 'checked' : ''} onchange="_feedDraftPin=this.checked"><span>Pin</span></label>` : ''}
      </div>
      <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
        <span class="mu xs-t">${direct ? 'Posts directly' : `Approval: ${esc(approverLbl)}`}</span>
        <button type="button" class="b pri sm" onclick="submitFeedPost('${co.id}')">${ic('send')} ${direct ? 'Post' : 'Submit for Approval'}</button>
      </div>
    </div>
  </div>`;

  let bodyHtml = '';
  if (feedSubTab === 'all') {
    bodyHtml = `${composerHtml}
    <div class="feed-cats mb12">
      <button type="button" class="feed-cat-chip${feedCatFilter === 'ALL' ? ' on' : ''}" onclick="feedCatFilter='ALL';render()">All</button>
      ${FEED_CATEGORIES.map(c => `<button type="button" class="feed-cat-chip${feedCatFilter === c ? ' on' : ''}" onclick="feedCatFilter='${c}';render()">${esc(c)}</button>`).join('')}
    </div>
    <div class="feed-list">
      ${pubSorted.map(p => _feedPostCardHtml(co, p, 'all')).join('') || `<div class="card"><div class="empty">${ic('newspaper', 'i lg')}<div><b>No posts yet</b><p>Share the first update, milestone, or photo with your team.</p></div></div></div>`}
    </div>`;
  } else if (feedSubTab === 'pending') {
    bodyHtml = `<div class="feed-list">
      ${pendList.map(p => _feedPostCardHtml(co, p, 'pending')).join('') || `<div class="card"><div class="empty">${ic('checkCircle', 'i lg')}<div><b>All caught up</b><p>No posts are currently waiting for your approval.</p></div></div></div>`}
    </div>`;
  } else {
    bodyHtml = `<div class="feed-list">
      ${mineList.map(p => _feedPostCardHtml(co, p, 'mine')).join('') || `<div class="card"><div class="empty">${ic('newspaper', 'i lg')}<div><b>You haven&rsquo;t posted yet</b><p>Create a post from the <b>All Posts</b> tab.</p></div></div></div>`}
    </div>`;
  }

  return `<div class="top">
    <div><h2>Company News Feed</h2><div class="sub">Share updates, achievements, events, and photos across ${esc(co.name)}</div></div>
    ${_canManageFeedRules(co) ? `<button type="button" class="b g sm" onclick="openFeedRulesModal('${co.id}')">${ic('sliders')} Posting Rules</button>` : ''}
  </div>
  <div class="subtabs">
    <button class="${feedSubTab === 'all' ? 'on' : ''}" onclick="feedSubTab='all';render()">${ic('newspaper')} All Posts</button>
    ${canShowPending ? `<button class="${feedSubTab === 'pending' ? 'on' : ''}" onclick="feedSubTab='pending';render()">${ic('clock')} Pending Approval (${pendList.length})</button>` : ''}
    <button class="${feedSubTab === 'mine' ? 'on' : ''}" onclick="feedSubTab='mine';render()">${ic('usr')} My Posts (${mineList.length})</button>
  </div>
  <div class="feed-shell">${bodyHtml}</div>`;
}

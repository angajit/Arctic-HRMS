/* ===== Arctic HRMS — Social Company News Feed (Instagram / Facebook Style) & Approval Workflow ===== */
'use strict';

let feedSubTab = 'all'; // 'all' | 'pending' | 'mine'
let feedCatFilter = 'ALL';
let _feedDraftPhotos = [];
let _feedDraftText = '';
let _feedDraftCat = 'Update';
let _feedDraftPin = false;
let _feedOpenComments = new Set();
let _feedCarouselIdx = {};
let _feedComposerExpanded = false;
let _feedOpenRxPicker = null;
let _rxHoldTimer = null;
let _rxHoldPostId = null;
let _rxHoldCoId = null;
let _rxSuppressClick = false;

const FEED_CATEGORIES = ['Update', 'Achievement', 'Event', 'Announcement', 'Photo', 'Appreciation'];

/* Custom flat-vector LinkedIn-style reaction icons (zero system emojis) */
const FEED_REACTIONS = [
  { key: 'like',       label: 'Like',       color: '#0A66C2', bg: '#0A66C2' },
  { key: 'celebrate',  label: 'Celebrate',  color: '#44712E', bg: '#44712E' },
  { key: 'support',    label: 'Support',    color: '#6F4D9C', bg: '#7E57C2' },
  { key: 'love',       label: 'Love',       color: '#C93A34', bg: '#DF4942' },
  { key: 'insightful', label: 'Insightful', color: '#B27600', bg: '#E6A100' },
  { key: 'funny',      label: 'Funny',      color: '#0C7580', bg: '#108F9C' }
];
const _rxMeta = k => FEED_REACTIONS.find(r => r.key === k) || FEED_REACTIONS[0];

const _RX_GLYPHS = {
  like: '<path fill="#fff" d="M9.6 15.1H12v9.4H9.6a1.4 1.4 0 01-1.4-1.4v-6.6a1.4 1.4 0 011.4-1.4zm3.9.2l3.4-6.4a1.65 1.65 0 011.55-.9c.88 0 1.45.72 1.33 1.6l-.53 3.7h3.6c1.25 0 2.13 1.16 1.85 2.38l-1.32 5.95a2.1 2.1 0 01-2.05 1.64H15.2a1.7 1.7 0 01-1.7-1.7V15.3z"/>',
  celebrate: '<path fill="#fff" d="M16 6.2v2.4M11.6 7.8l1.2 1.8M20.4 7.8l-1.2 1.8" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><path fill="#fff" d="M11.2 18.8l3.7-6.2a1.25 1.25 0 012.15 1.28l-1.7 3 2.75-2.65a1.15 1.15 0 011.6 1.64l-2.75 2.75 2.2-1.25a1.1 1.1 0 011.1 1.9l-4.5 2.7c-1.85 1.1-4.15.6-5.2-1.15a3.5 3.5 0 01-.35-2.02z"/><path fill="#fff" fill-opacity=".68" d="M9.5 17.5l2.7-4.8a1.15 1.15 0 00-1.95-1.2l-2.9 4.9c-.75 1.3-.3 3.05.95 3.85l.65.4a4.2 4.2 0 01.55-3.15z"/>',
  support: '<path fill="#fff" d="M16 9.1c-.9-1.4-2.9-1.5-3.8-.1-.85 1.3-.3 2.9 1 3.9l2.8 2.2 2.8-2.2c1.3-1 1.85-2.6 1-3.9-.9-1.4-2.9-1.3-3.8.1z"/><path fill="#fff" fill-opacity=".92" d="M8.8 17.6l2.4-.9 4.1 1.7h3.4c1 0 1.8.8 1.8 1.8v.1l-6.1 2.2a3.3 3.3 0 01-2.3-.05L7.6 20.6l1.2-3z"/><path fill="#fff" fill-opacity=".75" d="M6.4 16.9l2-.7c.55-.2 1.1.25 1 .82l-.7 3.8c-.1.5-.62.8-1.1.62l-1.55-.6a1.1 1.1 0 01-.65-1.35l1-2.59z"/>',
  love: '<path fill="#fff" d="M16 23.6l-1.25-1.12C10.2 18.4 7.3 15.8 7.3 12.65 7.3 10.02 9.35 8 11.95 8c1.5 0 2.95.72 4.05 1.9C17.1 8.72 18.55 8 20.05 8c2.6 0 4.65 2.02 4.65 4.65 0 3.15-2.9 5.75-7.45 9.83L16 23.6z"/>',
  insightful: '<path stroke="#fff" stroke-width="1.5" stroke-linecap="round" d="M16 5.2v1.6M9.6 8l1.1 1.1M22.4 8l-1.1 1.1M7 14h1.6M23.4 14H25"/><path fill="#fff" d="M16 8.8a5.2 5.2 0 00-3.35 9.18c.58.48.95 1.16.95 1.92v.35h4.8v-.35c0-.76.37-1.44.95-1.92A5.2 5.2 0 0016 8.8z"/><rect fill="#fff" x="13.5" y="21.2" width="5" height="1.7" rx=".85"/><rect fill="#fff" x="14.2" y="23.6" width="3.6" height="1.4" rx=".7"/>',
  funny: '<path fill="#fff" fill-opacity=".2" d="M16 6.2a9.8 9.8 0 100 19.6 9.8 9.8 0 000-19.6z"/><path stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none" d="M10.4 13.8l2.2-1.4-2.2-1.4M21.6 13.8l-2.2-1.4 2.2-1.4"/><path fill="#fff" d="M10.3 16.8h11.4c.5 0 .85.47.72.95-.78 2.95-3.37 5.05-6.42 5.05s-5.64-2.1-6.42-5.05c-.13-.48.22-.95.72-.95z"/>'
};

function _rxSvg(key, size = 24, cls = '') {
  const r = _rxMeta(key);
  const glyph = _RX_GLYPHS[r.key] || _RX_GLYPHS.like;
  return `<svg class="rx-svg${cls ? ' ' + cls : ''}" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15.2" fill="${r.bg}"/>${glyph}</svg>`;
}

function _closeAllRxTrays() {
  _feedOpenRxPicker = null;
  document.querySelectorAll('.fb-rx-tray.open').forEach(el => {
    el.classList.remove('open');
    el.querySelectorAll('.fb-rx-opt.drag-hi').forEach(b => b.classList.remove('drag-hi'));
  });
}

function _rxCancelHold() {
  if (_rxHoldTimer) { clearTimeout(_rxHoldTimer); _rxHoldTimer = null; }
}

function rxBtnDown(ev, coId, postId) {
  if (ev.type === 'mousedown' && ev.button !== 0) return;
  _rxSuppressClick = false;
  _rxHoldCoId = coId;
  _rxHoldPostId = postId;
  _rxCancelHold();
  _rxHoldTimer = setTimeout(() => {
    _rxSuppressClick = true;
    _rxHoldTimer = null;
    _closeAllRxTrays();
    _feedOpenRxPicker = postId;
    const tray = document.getElementById(`rx_tray_${postId}`);
    if (tray) tray.classList.add('open');
    try { navigator.vibrate?.(12); } catch (e) {}
  }, 340);
}

function rxBtnMove(ev) {
  if (!_rxHoldPostId || _feedOpenRxPicker !== _rxHoldPostId) return;
  const pt = ev.touches ? ev.touches[0] : ev;
  if (!pt) return;
  if (ev.cancelable) ev.preventDefault();
  const el = document.elementFromPoint(pt.clientX, pt.clientY);
  const opt = el?.closest?.('.fb-rx-opt');
  const tray = document.getElementById(`rx_tray_${_rxHoldPostId}`);
  if (!tray) return;
  tray.querySelectorAll('.fb-rx-opt.drag-hi').forEach(b => { if (b !== opt) b.classList.remove('drag-hi'); });
  if (opt && tray.contains(opt)) opt.classList.add('drag-hi');
}

function rxBtnUp(ev, coId, postId) {
  const wasTimerPending = !!_rxHoldTimer;
  _rxCancelHold();
  if (!wasTimerPending && _feedOpenRxPicker === postId) {
    const tray = document.getElementById(`rx_tray_${postId}`);
    const hi = tray?.querySelector('.fb-rx-opt.drag-hi');
    if (hi) {
      const k = hi.getAttribute('data-rx');
      if (k) {
        if (ev?.cancelable) ev.preventDefault();
        setFeedReaction(coId, postId, k);
      }
    }
  }
  _rxHoldPostId = null;
  _rxHoldCoId = null;
}

function rxBtnClick(ev, coId, postId) {
  if (_rxSuppressClick) {
    _rxSuppressClick = false;
    ev.preventDefault();
    ev.stopPropagation();
    return;
  }
  toggleFeedLike(coId, postId);
}

document.addEventListener('click', () => {
  if (_feedOpenRxPicker) _closeAllRxTrays();
});

function _feedEnsure(co) {
  co.feedPosts = Array.isArray(co.feedPosts) ? co.feedPosts : [];
  co.feedConfig = (co.feedConfig && typeof co.feedConfig === 'object' && !Array.isArray(co.feedConfig))
    ? co.feedConfig
    : { enabled: true, openAsHome: true, directPostEmpIds: [], requireApprovalEmpIds: [] };
  if (typeof co.feedConfig.enabled !== 'boolean') co.feedConfig.enabled = true;
  if (typeof co.feedConfig.openAsHome !== 'boolean') co.feedConfig.openAsHome = true;
  if (!Array.isArray(co.feedConfig.directPostEmpIds)) co.feedConfig.directPostEmpIds = [];
  if (!Array.isArray(co.feedConfig.requireApprovalEmpIds)) co.feedConfig.requireApprovalEmpIds = [];
}

function isFeedCompanyAdmin(co = curCo()) {
  if (!co) return false;
  if (typeof isManagingDirectorActor === 'function' && isManagingDirectorActor()) return false;
  return isSA() || currentRoleKey() === 'coAdmin';
}

function toggleFeedEnabled(coId, on) {
  const co = getCo(coId);
  if (!co || !isFeedCompanyAdmin(co)) { toast('Only Company Admin can change News Feed visibility', 'err'); return; }
  _feedEnsure(co);
  co.feedConfig.enabled = !!on;
  if (!on && tab === 'feed') tab = 'dash';
  addCoAudit(co, on ? 'News Feed Enabled' : 'News Feed Removed', `By ${currentActorName()}`);
  saveDB();
  toast(on ? 'News Feed enabled for the organization' : 'News Feed removed from the portal', 'ok');
  render();
}

function toggleFeedOpenAsHome(coId, on) {
  const co = getCo(coId);
  if (!co || !isFeedCompanyAdmin(co)) { toast('Only Company Admin can change the default landing screen', 'err'); return; }
  _feedEnsure(co);
  co.feedConfig.openAsHome = !!on;
  addCoAudit(co, 'News Feed Launch Mode', on ? 'Opens as first screen' : 'Icon / menu option only');
  saveDB();
  toast(on ? 'News Feed will open first after sign-in' : 'Dashboard will open first; News Feed stays as an icon', 'ok');
  render();
}

function feedAdminSettingsHtml(co) {
  if (!co || !isFeedCompanyAdmin(co)) return '';
  _feedEnsure(co);
  const enabled = co.feedConfig.enabled !== false;
  const openFirst = co.feedConfig.openAsHome !== false;
  return `<div class="card sec">
    <div class="card-hd">
      <div><h3>News Feed Controls</h3><div class="mu sm-t">Admin-only settings to show/remove the News Feed and control whether it opens first on login.</div></div>
      <span class="pill ${enabled ? 'ok' : 'mu'}">${enabled ? 'Active' : 'Removed'}</span>
    </div>
    <div style="display:grid;gap:10px">
      <label class="perm-item" style="justify-content:space-between;padding:10px 12px">
        <span><b>Enable News Feed</b><br><span class="mu xs-t">Turn off to completely remove the News Feed option from all users.</span></span>
        <input type="checkbox" ${enabled ? 'checked' : ''} onchange="toggleFeedEnabled('${co.id}',this.checked)">
      </label>
      <label class="perm-item" style="justify-content:space-between;padding:10px 12px;opacity:${enabled ? 1 : .55}">
        <span><b>Open News Feed as first screen</b><br><span class="mu xs-t">When off, users land on Dashboard and News Feed appears only as an icon/menu option.</span></span>
        <input type="checkbox" ${openFirst ? 'checked' : ''} ${enabled ? '' : 'disabled'} onchange="toggleFeedOpenAsHome('${co.id}',this.checked)">
      </label>
    </div>
  </div>`;
}

function openFeedSettingsModal(coId) {
  const co = getCo(coId || curCo()?.id);
  if (!co || !isFeedCompanyAdmin(co)) return;
  _feedEnsure(co);
  const enabled = co.feedConfig.enabled !== false;
  const openFirst = co.feedConfig.openAsHome !== false;
  const m = modal(`<div class="mhd">
    <div><h3>News Feed Settings</h3><div class="mu sm-t">Visible to Company Admin only.</div></div>
    <button class="mclose" onclick="closeM()">${ic('close')}</button>
  </div>
  <div style="display:grid;gap:10px">
    <label class="perm-item" style="justify-content:space-between;padding:12px">
      <span><b>Open on login (first screen)</b><br><span class="mu xs-t">When off, the app opens Dashboard and News Feed stays as an icon option.</span></span>
      <input type="checkbox" id="fs_home" ${openFirst ? 'checked' : ''}>
    </label>
    <label class="perm-item" style="justify-content:space-between;padding:12px">
      <span><b>Show News Feed in portal</b><br><span class="mu xs-t">Uncheck to remove the News Feed option from the entire company. You can re-enable it anytime in Company Settings.</span></span>
      <input type="checkbox" id="fs_en" ${enabled ? 'checked' : ''}>
    </label>
  </div>
  <div class="mft">
    <button class="b g" onclick="closeM();openFeedRulesModal('${co.id}')">${ic('sliders')} Posting Rules</button>
    <button class="b pri" id="fs_save">Save Settings</button>
  </div>`);
  m.querySelector('#fs_save').onclick = () => {
    const nextEn = !!m.querySelector('#fs_en').checked;
    const nextHome = !!m.querySelector('#fs_home').checked;
    co.feedConfig.enabled = nextEn;
    co.feedConfig.openAsHome = nextHome;
    addCoAudit(co, 'News Feed Settings', `enabled=${nextEn}, openAsHome=${nextHome}`);
    if (!nextEn && tab === 'feed') tab = 'dash';
    saveDB(); m.remove();
    toast(!nextEn ? 'News Feed removed (re-enable in Company Settings)' : nextHome ? 'News Feed set as first screen' : 'News Feed set to icon option only', 'ok');
    render();
  };
}

function _feedRelativeTime(p) {
  const ts = Number(p?.createdTs);
  if (Number.isFinite(ts) && ts > 0) {
    const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
    if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
  }
  return p?.createdAt || '';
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
  if (post.authorActorId === _feedActorId()) return false;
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
  if (!co || co.feedConfig?.enabled === false) return 0;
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
  _feedComposerExpanded = true;
  slice.forEach(f => {
    _feedCompressImage(f, dataUrl => {
      _feedDraftPhotos.push(dataUrl);
      left--;
      if (left === 0) {
        input.value = '';
        render();
      }
    });
  });
}

function feedRemoveDraftPhoto(idx) {
  _feedDraftPhotos.splice(idx, 1);
  render();
}

function feedStartCompose(cat = null) {
  if (cat) _feedDraftCat = cat;
  _feedComposerExpanded = true;
  render();
  setTimeout(() => document.getElementById('fd_txt')?.focus(), 40);
}

function feedCollapseComposer() {
  if (!_feedDraftText.trim() && !_feedDraftPhotos.length) {
    _feedComposerExpanded = false;
    render();
  }
}

function submitFeedPost(coId) {
  const co = getCo(coId); if (!co) return;
  _feedEnsure(co);
  const txtEl = document.getElementById('fd_txt');
  const catEl = document.getElementById('fd_cat');
  const pinEl = document.getElementById('fd_pin');
  const body = (txtEl?.value || '').trim();
  const category = catEl?.value || _feedDraftCat || 'Update';
  const photos = _feedDraftPhotos.slice();
  if (!body && !photos.length) { toast('Write a caption or attach a photo to post', 'err'); return; }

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
    createdTs: Date.now(),
    createdIso: todayLocal()
  };

  co.feedPosts.push(post);
  addCoAudit(co, direct ? 'Feed Post Published' : 'Feed Post Submitted', `${post.authorName} · ${category}${photos.length ? ` (${photos.length} photo${photos.length === 1 ? '' : 's'})` : ''}`);
  _feedDraftPhotos = [];
  _feedDraftText = '';
  _feedDraftCat = 'Update';
  _feedDraftPin = false;
  _feedComposerExpanded = false;
  saveDB();

  if (direct) {
    feedSubTab = 'all';
    toast('Shared to the feed', 'ok');
  } else {
    feedSubTab = 'mine';
    toast(`Submitted — awaiting approval from ${approverLbl}`, 'ok');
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
    <div class="sm-t mu mb8">Declining post by <b>${esc(p.authorName)}</b>. Add an optional note:</div>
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
  saveDB(); toast(p.pinned ? 'Pinned to top' : 'Unpinned', 'ok'); render();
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

function _postReactionsMap(p) {
  const map = {};
  (Array.isArray(p?.likes) ? p.likes : []).forEach(id => { map[id] = 'love'; });
  if (p?.reactions && typeof p.reactions === 'object') {
    Object.entries(p.reactions).forEach(([id, k]) => {
      if (k && FEED_REACTIONS.some(r => r.key === k)) map[id] = k;
    });
  }
  return map;
}

function _feedAuthorRecordByActorId(co, aid) {
  if (!co || !aid) return null;
  const s = String(aid);
  if (s.startsWith('sa:')) return null;
  const raw = s.replace(/^[eu]:/, '');
  if (s.startsWith('u:')) {
    return (co.users || []).find(u => u.id === raw) || (co.emps || []).find(e => e.userId === raw) || null;
  }
  const emp = (co.emps || []).find(e => e.id === raw || e.id === s || e.userId === raw);
  if (emp) return emp;
  return (co.users || []).find(u => u.id === raw || u.id === s) || null;
}

function _feedAuthorRecord(co, p) {
  if (!co || !p) return null;
  if (p.authorEmpId) {
    const e = (co.emps || []).find(x => x.id === p.authorEmpId);
    if (e) return e;
  }
  const byId = _feedAuthorRecordByActorId(co, p.authorActorId);
  if (byId) return byId;
  const nm = String(p.authorName || '').trim().toLowerCase();
  if (nm) {
    return (co.emps || []).find(e => String(e.name || '').trim().toLowerCase() === nm)
      || (co.users || []).find(u => String(u.name || '').trim().toLowerCase() === nm)
      || null;
  }
  return null;
}

function _feedAuthorVerified(co, rec, fallbackName = '', post = null) {
  if (!badgesEnabled(co)) return '';
  if (rec) {
    const directOv = verifiedTier(rec.verified);
    if (directOv === 'none') return '';
    if (directOv === 'gold' || directOv === 'blue') return directOv;
    // Check explicit override on linked emp/user record with same userId, email, or name
    const em = String(rec.email || '').trim().toLowerCase();
    const nm = String(rec.name || fallbackName || '').trim().toLowerCase();
    const pool = [...(co?.users || []), ...(co?.emps || [])];
    for (const x of pool) {
      if (x === rec) continue;
      if ((rec.userId && x.id === rec.userId) || (x.userId && x.userId === rec.id) || (em && String(x.email || '').trim().toLowerCase() === em) || (nm && String(x.name || '').trim().toLowerCase() === nm)) {
        const xt = verifiedTier(x.verified);
        if (xt === 'none') return '';
        if (xt === 'gold' || xt === 'blue') return xt;
      }
    }
    return defaultVerifiedTier(co, rec);
  }
  if (post) return defaultVerifiedTier(co, { role: post.authorRole, des: post.authorDes });
  return 'blue';
}

function _isMdText(des, role) {
  if (role === 'Upper Authority') return true;
  return /\b(managing director|m\.?d\.?)\b/i.test(String(des || ''));
}

function _feedAuthorSubtitle(co, p) {
  const rec = _feedAuthorRecord(co, p);
  const role = rec?.role || p.authorRole || '';
  const des = (rec?.des || p.authorDes || role || '').trim();
  const isEmpRec = rec && 'code' in rec;
  const dept = (isEmpRec ? empDeptName(co, rec) : (p.authorDept || '')).trim();
  if (_isMdText(des, role) || _isMdText(p.authorDes, p.authorRole)) return 'Managing Director';
  const cleanDept = dept && !['—', '-', 'Management'].includes(dept) ? dept : (dept === 'Management' && !des ? dept : '');
  if (des && cleanDept && cleanDept.toLowerCase() !== des.toLowerCase()) return `${des}, ${cleanDept}`;
  return des || cleanDept || role || 'Team';
}

function _actorNameById(co, aid) {
  if (!aid) return 'Team Member';
  if (aid === _feedActorId()) return currentActorName();
  const s = String(aid);
  if (s.startsWith('sa:')) return 'Platform Admin';
  const rec = _feedAuthorRecordByActorId(co, aid);
  if (rec) return rec.name || rec.email || 'User';
  return 'Team Member';
}

function setFeedReaction(coId, postId, rxKey = 'like', keepIfSet = false) {
  const co = getCo(coId); if (!co) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p || p.status !== 'Published') return;
  const aid = _feedActorId();
  const map = _postReactionsMap(p);
  if (map[aid] === rxKey && !keepIfSet) {
    delete map[aid];
  } else if (!keepIfSet || !map[aid]) {
    map[aid] = rxKey;
  }
  p.reactions = map;
  p.likes = Object.keys(map);
  _closeAllRxTrays();
  saveDB(true);
  render();
}

function toggleFeedLike(coId, postId, forceLike = false) {
  const co = getCo(coId); if (!co) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p || p.status !== 'Published') return;
  const aid = _feedActorId();
  const map = _postReactionsMap(p);
  if (forceLike) {
    map[aid] = 'love';
  } else if (map[aid]) {
    delete map[aid];
  } else {
    map[aid] = 'like';
  }
  p.reactions = map;
  p.likes = Object.keys(map);
  _closeAllRxTrays();
  saveDB(true);
  render();
}

function toggleFeedRxPicker(ev, postId) {
  if (ev) ev.stopPropagation();
  const willOpen = _feedOpenRxPicker !== postId;
  _closeAllRxTrays();
  _feedOpenRxPicker = willOpen ? postId : null;
  if (willOpen) document.getElementById(`rx_tray_${postId}`)?.classList.add('open');
}

function openReactionsModal(coId, postId) {
  const co = getCo(coId); if (!co) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p) return;
  const map = _postReactionsMap(p);
  const entries = Object.entries(map);
  if (!entries.length) return;
  const counts = {};
  entries.forEach(([, k]) => { counts[k] = (counts[k] || 0) + 1; });
  const chips = FEED_REACTIONS.filter(r => counts[r.key]).map(r =>
    `<span class="rx-sum-chip" style="--rxc:${r.color}">${_rxSvg(r.key, 16)} <b>${counts[r.key]}</b> ${esc(r.label)}</span>`
  ).join('');
  modal(`<div class="mhd"><h3>Reactions (${entries.length})</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div class="rx-sum-bar">${chips}</div>
    <div class="rx-people-list">${entries.map(([id, k]) => {
      const r = _rxMeta(k);
      const rec = _feedAuthorRecordByActorId(co, id);
      const nm = _actorNameById(co, id);
      const vTier = _feedAuthorVerified(co, rec, nm);
      return `<div class="rx-person-row"><div class="rx-person-av">${av(nm, null, rec?.photo)}<span class="rx-person-svg">${_rxSvg(r.key, 18)}</span></div><div style="flex:1;min-width:0"><span class="name-ver"><b>${esc(nm)}</b>${verifiedBadge(vTier)}</span><div class="xs-t mu">${esc(r.label)}</div></div></div>`;
    }).join('')}</div>
    <div class="mft"><button class="b pri sm" onclick="closeM()">Close</button></div>`);
}

function feedDoubleTapLike(coId, postId) {
  const burst = document.getElementById(`fh_burst_${postId}`);
  if (burst) {
    burst.classList.remove('pop');
    void burst.offsetWidth;
    burst.classList.add('pop');
  }
  setTimeout(() => toggleFeedLike(coId, postId, true), 260);
}

function feedSlidePhoto(postId, delta, total) {
  const cur = _feedCarouselIdx[postId] || 0;
  const next = (cur + delta + total) % total;
  _feedCarouselIdx[postId] = next;
  const track = document.getElementById(`fp_track_${postId}`);
  if (track) track.style.transform = `translateX(-${next * 100}%)`;
  const dots = document.querySelectorAll(`#fp_dots_${postId} span`);
  dots.forEach((d, i) => d.classList.toggle('on', i === next));
}

function shareFeedPost(coId, postId) {
  const co = getCo(coId);
  const p = (co?.feedPosts || []).find(x => x.id === postId);
  if (!p) return;
  const txt = `${p.authorName}: ${p.body || ''}`.trim();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => toast('Post copied to clipboard', 'ok')).catch(() => toast('Post ready to share', 'ok'));
  } else {
    toast('Post ready to share', 'ok');
  }
}

function toggleFeedComments(postId) {
  if (_feedOpenComments.has(postId)) _feedOpenComments.delete(postId);
  else _feedOpenComments.add(postId);
  render();
  if (_feedOpenComments.has(postId)) setTimeout(() => document.getElementById(`fc_inp_${postId}`)?.focus(), 40);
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
  modal(`<div class="mhd"><span class="sm-t"><b>${esc(p.authorName)}</b> &middot; ${esc(_feedRelativeTime(p))}</span><button class="mclose" onclick="closeM()">${ic('close')}</button></div>
    <div style="text-align:center"><img src="${src}" alt="Post photo" style="max-width:100%;max-height:76dvh;border-radius:8px;object-fit:contain"></div>`, 'lg');
}

function openFeedRulesModal(coId) {
  const co = getCo(coId || curCo()?.id);
  if (!co || !_canManageFeedRules(co)) return;
  _feedEnsure(co);
  const emps = (co.emps || []).filter(e => e.status !== 'Exited');
  const m = modal(`<div class="mhd">
    <div><h3>Feed Posting Rules</h3><div class="mu sm-t">Upper Management posts directly; standard users require reporting manager approval. Override any individual below.</div></div>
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
  const rxMap = _postReactionsMap(p);
  const myRxKey = rxMap[aid] || '';
  const myRx = myRxKey ? _rxMeta(myRxKey) : null;
  const rxIds = Object.keys(rxMap);
  const rxTotal = rxIds.length;
  const rxCounts = {};
  Object.values(rxMap).forEach(k => { rxCounts[k] = (rxCounts[k] || 0) + 1; });
  const topRx = FEED_REACTIONS.filter(r => rxCounts[r.key]).sort((a, b) => rxCounts[b.key] - rxCounts[a.key]).slice(0, 3);
  const cmtCnt = (p.comments || []).length;
  const openCmt = _feedOpenComments.has(p.id);
  const canApp = mode === 'pending' && canApproveFeedPost(co, p);
  const canPin = p.status === 'Published' && _canPinFeedPost(co);
  const canDel = _canDeleteFeedPost(co, p);
  const photos = Array.isArray(p.photos) ? p.photos : [];
  const slideIdx = Math.min(_feedCarouselIdx[p.id] || 0, Math.max(0, photos.length - 1));
  const relTime = _feedRelativeTime(p);

  const statusPill = p.status === 'Pending'
    ? `<span class="pill warn">Pending Approval</span>`
    : p.status === 'Rejected'
      ? `<span class="pill bad">Rejected</span>`
      : '';

  const mediaHtml = photos.length ? `<div class="ig-media" ondblclick="feedDoubleTapLike('${co.id}','${p.id}')">
    <div class="ig-track" id="fp_track_${p.id}" style="transform:translateX(-${slideIdx * 100}%)">
      ${photos.map((src, i) => `<div class="ig-slide"><img src="${src}" alt="Post photo ${i + 1}" loading="lazy" onclick="openFeedPhotoModal('${co.id}','${p.id}',${i})"></div>`).join('')}
    </div>
    ${photos.length > 1 ? `
      <button type="button" class="ig-nav prev" onclick="event.stopPropagation();feedSlidePhoto('${p.id}',-1,${photos.length})" aria-label="Previous photo">&lsaquo;</button>
      <button type="button" class="ig-nav next" onclick="event.stopPropagation();feedSlidePhoto('${p.id}',1,${photos.length})" aria-label="Next photo">&rsaquo;</button>
      <div class="ig-dots" id="fp_dots_${p.id}">${photos.map((_, i) => `<span class="${i === slideIdx ? 'on' : ''}"></span>`).join('')}</div>
    ` : ''}
    <div class="ig-heart-burst" id="fh_burst_${p.id}">${ic('heart')}</div>
  </div>` : '';

  const rxSummaryHtml = p.status === 'Published' && (rxTotal > 0 || cmtCnt > 0) ? `<div class="fb-stats-row">
    ${rxTotal > 0 ? `<button type="button" class="fb-rx-summary" onclick="openReactionsModal('${co.id}','${p.id}')" title="See who reacted">
      <span class="fb-rx-stack">${topRx.map(r => `<span class="fb-rx-dot">${_rxSvg(r.key, 19)}</span>`).join('')}</span>
      <span class="fb-rx-cnt">${rxTotal}${myRxKey && rxTotal === 1 ? ' · You' : ''}</span>
    </button>` : '<span></span>'}
    ${cmtCnt ? `<button type="button" class="ig-cmt-cnt" onclick="toggleFeedComments('${p.id}')">${cmtCnt} comment${cmtCnt === 1 ? '' : 's'}</button>` : ''}
  </div>` : '';

  const rxTrayHtml = `<div class="fb-rx-tray${_feedOpenRxPicker === p.id ? ' open' : ''}" id="rx_tray_${p.id}" onclick="event.stopPropagation()">
    ${FEED_REACTIONS.map(r => `<button type="button" class="fb-rx-opt${myRxKey === r.key ? ' on' : ''}" data-rx="${r.key}" title="${esc(r.label)}" aria-label="${esc(r.label)}" onclick="setFeedReaction('${co.id}','${p.id}','${r.key}')">
      ${_rxSvg(r.key, 34)}
      <span class="fb-rx-tip">${esc(r.label)}</span>
    </button>`).join('')}
  </div>`;

  const authorRec = _feedAuthorRecord(co, p);
  const authorVer = _feedAuthorVerified(co, authorRec, p.authorName, p);
  const authorSub = _feedAuthorSubtitle(co, p);
  return `<article class="ig-card${p.pinned ? ' is-pinned' : ''}">
    <div class="ig-hd">
      <div class="ig-author">
        <div class="ig-av-ring">${av(p.authorName, null, authorRec?.photo)}</div>
        <div class="ig-author-meta">
          <div class="ig-author-name"><span class="name-ver"><b>${esc(p.authorName)}</b>${verifiedBadge(authorVer)}</span>${p.pinned ? `<span class="ig-pin">${ic('pin', 'i sm')} Pinned</span>` : ''}${statusPill}</div>
          <div class="ig-author-sub">${esc(authorSub)} &middot; ${esc(relTime)} &middot; <span class="ig-cat-txt">${esc(p.category)}</span></div>
        </div>
      </div>
      <div class="row" style="gap:4px;align-items:center">
        ${canPin ? `<button type="button" class="ig-more-btn" title="${p.pinned ? 'Unpin' : 'Pin to top'}" onclick="togglePinFeedPost('${co.id}','${p.id}')">${ic('pin', 'i sm')}</button>` : ''}
        ${canDel ? `<button type="button" class="ig-more-btn del" title="Delete post" onclick="deleteFeedPost('${co.id}','${p.id}')">${ic('trash', 'i sm')}</button>` : ''}
      </div>
    </div>

    ${mediaHtml ? `${p.body ? `<div class="ig-caption-top">${esc(p.body).replace(/\n/g, '<br>')}</div>` : ''}${mediaHtml}` : (p.body ? `<div class="ig-text-hero">${esc(p.body).replace(/\n/g, '<br>')}</div>` : '')}

    ${rxSummaryHtml}

    ${p.status === 'Published' ? `<div class="fb-action-bar">
      <div class="fb-rx-wrap">
        ${rxTrayHtml}
        <button type="button" class="fb-act-btn fb-like-hold${myRx ? ' reacted' : ''}" style="${myRx ? `--rxc:${myRx.color}` : ''}"
          aria-label="${myRx ? esc(myRx.label) : 'Like'} (hold for more reactions)"
          title="Click to like · Hold for more reactions"
          onmousedown="rxBtnDown(event,'${co.id}','${p.id}')"
          onmouseup="rxBtnUp(event,'${co.id}','${p.id}')"
          onmouseleave="_rxCancelHold()"
          ontouchstart="rxBtnDown(event,'${co.id}','${p.id}')"
          ontouchmove="rxBtnMove(event)"
          ontouchend="rxBtnUp(event,'${co.id}','${p.id}')"
          ontouchcancel="_rxCancelHold()"
          oncontextmenu="event.preventDefault()"
          onclick="rxBtnClick(event,'${co.id}','${p.id}')">
          ${myRx ? `${_rxSvg(myRx.key, 19, 'act-ic')}<span>${esc(myRx.label)}</span>` : `${ic('thumbUp', 'i sm')}<span>Like</span>`}
        </button>
      </div>
      <button type="button" class="fb-act-btn${openCmt ? ' on' : ''}" onclick="toggleFeedComments('${p.id}')">${ic('messageSquare', 'i sm')}<span>Comment</span></button>
      <button type="button" class="fb-act-btn" onclick="shareFeedPost('${co.id}','${p.id}')">${ic('copy', 'i sm')}<span>Share</span></button>
    </div>` : ''}

    <div class="ig-body">
      ${p.status === 'Pending' && mode === 'mine' ? `<div class="feed-status-note mt8">Waiting for approval from <b>${esc(p.approverLabel || 'your reporting manager')}</b>.</div>` : ''}
      ${p.status === 'Rejected' && p.rejectReason ? `<div class="feed-status-note bad mt8">Reason: ${esc(p.rejectReason)}</div>` : ''}
      ${p.status === 'Published' && p.approvedBy && p.approvedBy !== p.authorName ? `<div class="mu xs-t mt8">Approved by ${esc(p.approvedBy)}</div>` : ''}

      ${canApp ? `<div class="feed-approve-bar mt8">
        <button type="button" class="b ok sm" style="flex:1" onclick="approveFeedPost('${co.id}','${p.id}')">${ic('checkCircle')} Approve &amp; Publish</button>
        <button type="button" class="b bad-g sm" onclick="rejectFeedPost('${co.id}','${p.id}')">${ic('xCircle')} Reject</button>
      </div>` : ''}

      ${p.status === 'Published' && (openCmt || cmtCnt > 0) ? `<div class="ig-comments">
        ${(openCmt ? (p.comments || []) : (p.comments || []).slice(-2)).map(c => {
          const canDelC = c.actorId === aid || isSA() || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey());
          const cRec = _feedAuthorRecordByActorId(co, c.actorId);
          const cVer = _feedAuthorVerified(co, cRec, c.authorName);
          return `<div class="ig-cmt"><span><span class="name-ver"><b>${esc(c.authorName)}</b>${verifiedBadge(cVer)}</span> ${esc(c.text)}</span>${canDelC ? `<button type="button" class="feed-cmt-del" onclick="deleteFeedComment('${co.id}','${p.id}','${c.id}')" title="Delete">&times;</button>` : ''}</div>`;
        }).join('')}
        ${!openCmt && cmtCnt > 2 ? `<button type="button" class="ig-view-all" onclick="toggleFeedComments('${p.id}')">View all ${cmtCnt} comments</button>` : ''}
      </div>` : ''}

      ${p.status === 'Published' ? `<div class="ig-cmt-form">
        <input id="fc_inp_${p.id}" placeholder="Add a comment..." onkeydown="if(event.key==='Enter'){event.preventDefault();addFeedComment('${co.id}','${p.id}');}">
        <button type="button" class="ig-post-cmt" onclick="addFeedComment('${co.id}','${p.id}')">Post</button>
      </div>` : ''}
    </div>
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

  const firstName = currentActorName().split(' ')[0];
  const myPhoto = currentActorPhoto();
  const myVer = currentActorVerified();
  const composerHtml = `<div class="ig-composer">
    ${!_feedComposerExpanded && !_feedDraftPhotos.length && !_feedDraftText.trim() ? `
      <div class="fb-comp-row">
        ${av(currentActorName(), null, myPhoto)}
        <button type="button" class="fb-comp-pill" onclick="feedStartCompose()">What&rsquo;s on your mind, ${esc(firstName)}?</button>
      </div>
      <div class="fb-comp-actions">
        <label class="fb-comp-act">${ic('image', 'i sm')} <span>Photo</span><input type="file" accept="image/*" multiple style="display:none" onchange="feedAddPhotos(this)"></label>
        <button type="button" class="fb-comp-act" onclick="feedStartCompose('Achievement')">${ic('award', 'i sm')} <span>Achievement</span></button>
        <button type="button" class="fb-comp-act" onclick="feedStartCompose('Event')">${ic('calendar', 'i sm')} <span>Event</span></button>
        <button type="button" class="fb-comp-act" onclick="feedStartCompose('Announcement')">${ic('megaphone', 'i sm')} <span>Update</span></button>
      </div>
    ` : `
      <div class="ig-comp-hd">
        <span class="nm">${av(currentActorName(), null, myPhoto)}<span><span class="name-ver"><b>${esc(currentActorName())}</b>${verifiedBadge(myVer)}</span><br><span class="mu xs-t">${direct ? 'Posts directly to feed' : `Approval: ${esc(approverLbl)}`}</span></span></span>
        <button type="button" class="ig-more-btn" onclick="_feedDraftText='';_feedDraftPhotos=[];feedCollapseComposer()" title="Cancel">${ic('close', 'i sm')}</button>
      </div>
      <textarea id="fd_txt" rows="3" placeholder="Share an update, photo, or story..." oninput="_feedDraftText=this.value">${esc(_feedDraftText)}</textarea>
      ${_feedDraftPhotos.length ? `<div class="feed-draft-grid">${_feedDraftPhotos.map((src, i) => `<div class="feed-draft-ph"><img src="${src}" alt="Attachment ${i + 1}"><button type="button" class="feed-ph-x" onclick="feedRemoveDraftPhoto(${i})" aria-label="Remove photo">${ic('close')}</button></div>`).join('')}</div>` : ''}
      <div class="feed-comp-bar">
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <label class="b g sm feed-photo-lbl">${ic('image')} Photo<input type="file" accept="image/*" multiple style="display:none" onchange="feedAddPhotos(this)"></label>
          <select id="fd_cat" onchange="_feedDraftCat=this.value">${FEED_CATEGORIES.map(c => `<option ${_feedDraftCat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          ${_canPinFeedPost(co) && direct ? `<label class="login-rem xs-t"><input type="checkbox" id="fd_pin" ${_feedDraftPin ? 'checked' : ''} onchange="_feedDraftPin=this.checked"><span>Pin</span></label>` : ''}
        </div>
        <button type="button" class="b pri sm" onclick="submitFeedPost('${co.id}')">${ic('send')} ${direct ? 'Post' : 'Submit'}</button>
      </div>
    `}
  </div>`;

  let bodyHtml = '';
  if (feedSubTab === 'all') {
    bodyHtml = `${composerHtml}
    <div class="feed-cats">
      <button type="button" class="feed-cat-chip${feedCatFilter === 'ALL' ? ' on' : ''}" onclick="feedCatFilter='ALL';render()">All</button>
      ${FEED_CATEGORIES.map(c => `<button type="button" class="feed-cat-chip${feedCatFilter === c ? ' on' : ''}" onclick="feedCatFilter='${c}';render()">${esc(c)}</button>`).join('')}
    </div>
    <div class="ig-list">
      ${pubSorted.map(p => _feedPostCardHtml(co, p, 'all')).join('') || `<div class="ig-card"><div class="empty">${ic('image', 'i lg')}<div><b>No posts yet</b><p>Share the first photo, update, or milestone with your team.</p></div></div></div>`}
    </div>`;
  } else if (feedSubTab === 'pending') {
    bodyHtml = `<div class="ig-list">
      ${pendList.map(p => _feedPostCardHtml(co, p, 'pending')).join('') || `<div class="ig-card"><div class="empty">${ic('checkCircle', 'i lg')}<div><b>All caught up</b><p>No posts waiting for approval.</p></div></div></div>`}
    </div>`;
  } else {
    bodyHtml = `<div class="ig-list">
      ${mineList.map(p => _feedPostCardHtml(co, p, 'mine')).join('') || `<div class="ig-card"><div class="empty">${ic('newspaper', 'i lg')}<div><b>No posts yet</b><p>Share your first post from the <b>Feed</b> tab.</p></div></div></div>`}
    </div>`;
  }

  return `<div class="ig-shell">
    <div class="ig-topbar">
      <div class="ig-top-brand">
        ${co.logo ? `<img src="${co.logo}" alt="" class="ig-co-logo">` : ''}
        <div><h2>${esc(co.name)}</h2><div class="mu xs-t">News Feed</div></div>
      </div>
      <div class="row" style="gap:6px;flex-wrap:wrap">
        <button type="button" class="b g sm" onclick="go('dash')" title="Open Dashboard">${ic('dash')} Dashboard</button>
        ${isFeedCompanyAdmin(co) ? `<button type="button" class="b g sm" onclick="openFeedSettingsModal('${co.id}')" title="Feed Settings (Admin only)">${ic('settings')}</button>` : (_canManageFeedRules(co) ? `<button type="button" class="b g sm" onclick="openFeedRulesModal('${co.id}')" title="Posting Rules">${ic('sliders')}</button>` : '')}
      </div>
    </div>
    <div class="subtabs ig-tabs">
      <button class="${feedSubTab === 'all' ? 'on' : ''}" onclick="feedSubTab='all';render()">${ic('newspaper')} Feed</button>
      ${canShowPending ? `<button class="${feedSubTab === 'pending' ? 'on' : ''}" onclick="feedSubTab='pending';render()">${ic('clock')} Pending (${pendList.length})</button>` : ''}
      <button class="${feedSubTab === 'mine' ? 'on' : ''}" onclick="feedSubTab='mine';render()">${ic('usr')} My Posts (${mineList.length})</button>
    </div>
    ${bodyHtml}
  </div>`;
}

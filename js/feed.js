/* ===== Arctic HRMS — Lively Social News Feed (Stories, Reactions, Polls, Carousels, Shoutouts & Approvals) ===== */
'use strict';

let feedSubTab = 'all'; // 'all' | 'saved' | 'pending' | 'mine'
let feedCatFilter = 'ALL';
let feedSearchQ = '';
let _feedDraftPhotos = [];
let _feedDraftText = '';
let _feedDraftCat = 'Update';
let _feedDraftMood = '';
let _feedDraftBg = 'none';
let _feedDraftMentionId = '';
let _feedDraftPin = false;
let _feedDraftPollOn = false;
let _feedDraftPollQ = '';
let _feedDraftPollOpts = ['', ''];
let _feedOpenComments = new Set();
let _feedOpenReactions = new Set();
let _feedCarouselIdx = {};
let _feedComposerExpanded = false;
let _storySeenIds = new Set();
let _storyTimer = null;

const FEED_CATEGORIES = ['Update', 'Achievement', 'Event', 'Announcement', 'Photo', 'Appreciation', 'Poll'];
const FEED_REACTIONS = [
  ['heart', '❤️', 'Love'],
  ['like', '👍', 'Like'],
  ['party', '🎉', 'Celebrate'],
  ['clap', '👏', 'Bravo'],
  ['fire', '🔥', 'Awesome'],
  ['idea', '💡', 'Insightful']
];
const FEED_MOODS = ['Celebrating', 'Milestone', 'In Office', 'WFH', 'Team Lunch', 'Kudos', 'Launched', 'Grateful'];
const FEED_BG_THEMES = [
  ['none', 'Plain', ''],
  ['ocean', 'Ocean', 'linear-gradient(135deg,#0EA5E9 0%,#2563EB 55%,#1E3A8A 100%)'],
  ['sunset', 'Sunset', 'linear-gradient(135deg,#F97316 0%,#EC4899 55%,#9333EA 100%)'],
  ['emerald', 'Emerald', 'linear-gradient(135deg,#10B981 0%,#059669 55%,#0F766E 100%)'],
  ['royal', 'Royal', 'linear-gradient(135deg,#6366F1 0%,#7C3AED 55%,#4338CA 100%)'],
  ['berry', 'Berry', 'linear-gradient(135deg,#E11D48 0%,#BE185D 55%,#4C1D95 100%)']
];

function _feedEnsure(co) {
  co.feedPosts = Array.isArray(co.feedPosts) ? co.feedPosts : [];
  co.feedStories = Array.isArray(co.feedStories) ? co.feedStories : [];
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

/* === IMAGE COMPRESSION === */
function _feedCompressImage(file, maxSide = 1080, cb) {
  if (!file || !file.type.startsWith('image/')) { toast('Select an image file (JPG, PNG, WebP)', 'err'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => toast('Could not read image file', 'err');
    img.onload = () => {
      try {
        let w = img.width, h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w >= h) { h = Math.round(h * maxSide / w); w = maxSide; }
          else { w = Math.round(w * maxSide / h); h = maxSide; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        cb(canvas.toDataURL('image/jpeg', 0.78));
      } catch (err) { toast('Could not process image', 'err'); }
    };
    img.src = String(reader.result || '');
  };
  reader.readAsDataURL(file);
}

/* === STORIES (24H PHOTO & GRADIENT TEXT STORIES + LIVE MILESTONE HIGHLIGHTS) === */
function _activeStories(co) {
  _feedEnsure(co);
  const cutoff = Date.now() - 24 * 3600 * 1000;
  return co.feedStories.filter(s => (Number(s.createdTs) || 0) >= cutoff);
}

function _buildMilestoneHighlights(co) {
  const today = todayLocal();
  const curMM = today.slice(5, 7);
  const curYY = Number(today.slice(0, 4));
  const curYM = today.slice(0, 7);
  const emps = (co.emps || []).filter(e => e.status !== 'Exited');
  const out = [];
  const bdays = emps.filter(e => e.dob && e.dob.slice(5, 7) === curMM);
  if (bdays.length) {
    out.push({
      id: 'hl_bdays',
      kind: 'highlight',
      label: 'Birthdays',
      emoji: '🎂',
      bg: 'linear-gradient(135deg,#F97316,#EC4899)',
      title: 'Birthdays This Month',
      lines: bdays.map(e => `${e.name} — ${e.dob.slice(8, 10)}/${e.dob.slice(5, 7)}`)
    });
  }
  const annivs = emps.filter(e => e.doj && Number(e.doj.slice(0, 4)) < curYY && e.doj.slice(5, 7) === curMM);
  if (annivs.length) {
    out.push({
      id: 'hl_anniv',
      kind: 'highlight',
      label: 'Anniv.',
      emoji: '🎉',
      bg: 'linear-gradient(135deg,#6366F1,#8B5CF6)',
      title: 'Work Anniversaries',
      lines: annivs.map(e => `${e.name} — ${curYY - Number(e.doj.slice(0, 4))} yr${curYY - Number(e.doj.slice(0, 4)) === 1 ? '' : 's'}`)
    });
  }
  const joiners = emps.filter(e => e.doj && e.doj.slice(0, 7) === curYM);
  if (joiners.length) {
    out.push({
      id: 'hl_join',
      kind: 'highlight',
      label: 'New Joiners',
      emoji: '👋',
      bg: 'linear-gradient(135deg,#10B981,#0891B2)',
      title: 'Welcome New Team Members',
      lines: joiners.map(e => `${e.name} — Joined ${dateLabel(e.doj)}`)
    });
  }
  const hols = (co.holidays || []).filter(h => h.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  if (hols.length) {
    out.push({
      id: 'hl_hol',
      kind: 'highlight',
      label: 'Holidays',
      emoji: '📅',
      bg: 'linear-gradient(135deg,#0EA5E9,#2563EB)',
      title: 'Upcoming Holidays',
      lines: hols.map(h => `${h.name} — ${dateLabel(h.date)}`)
    });
  }
  return out;
}

function openCreateStoryModal(coId) {
  const co = getCo(coId || curCo()?.id); if (!co) return;
  let pickedPhoto = '';
  let pickedBg = 'sunset';
  const m = modal(`<div class="mhd">
    <div><h3>Add to Story</h3><div class="mu sm-t">Share a photo or quick update visible for 24 hours.</div></div>
    <button class="mclose" onclick="closeM()">${ic('close')}</button>
  </div>
  <div id="st_prev" class="st-compose-prev" style="background:${FEED_BG_THEMES[2][2]}">
    <span id="st_prev_txt">Tap below to write or pick a photo</span>
  </div>
  <div class="st-bg-row mt12">
    <label class="b g sm feed-photo-lbl">${ic('image')} Photo<input type="file" accept="image/*" style="display:none" id="st_file"></label>
    ${FEED_BG_THEMES.slice(1).map(([k, lbl, grad]) => `<button type="button" class="st-bg-dot${k === pickedBg ? ' on' : ''}" data-bg="${k}" title="${lbl}" style="background:${grad}"></button>`).join('')}
  </div>
  <label class="lb mt12">Caption / Story Text<input id="st_txt" maxlength="140" placeholder="Share what's happening today..."></label>
  <div class="mft">
    <button class="b g" onclick="closeM()">Cancel</button>
    <button class="b pri" id="st_post">${ic('send')} Share Story</button>
  </div>`);

  const updPrev = () => {
    const prev = m.querySelector('#st_prev');
    const txt = m.querySelector('#st_txt').value.trim();
    if (pickedPhoto) {
      prev.style.background = '#0B1220';
      prev.innerHTML = `<img src="${pickedPhoto}" alt="" class="st-prev-img">${txt ? `<div class="st-prev-cap">${esc(txt)}</div>` : ''}`;
    } else {
      const grad = (FEED_BG_THEMES.find(x => x[0] === pickedBg) || FEED_BG_THEMES[2])[2];
      prev.style.background = grad;
      prev.innerHTML = `<span>${esc(txt || 'Tap below to write or pick a photo')}</span>`;
    }
  };
  m.querySelector('#st_txt').oninput = updPrev;
  m.querySelectorAll('.st-bg-dot').forEach(btn => {
    btn.onclick = () => {
      pickedBg = btn.getAttribute('data-bg');
      pickedPhoto = '';
      m.querySelectorAll('.st-bg-dot').forEach(b => b.classList.toggle('on', b === btn));
      updPrev();
    };
  });
  m.querySelector('#st_file').onchange = ev => {
    const f = ev.target.files?.[0];
    if (!f) return;
    _feedCompressImage(f, 960, dataUrl => {
      pickedPhoto = dataUrl;
      updPrev();
    });
  };
  m.querySelector('#st_post').onclick = () => {
    const text = m.querySelector('#st_txt').value.trim();
    if (!pickedPhoto && !text) { toast('Add text or select a photo for your story', 'err'); return; }
    _feedEnsure(co);
    co.feedStories.push({
      id: uid('st'),
      actorId: _feedActorId(),
      authorName: currentActorName(),
      authorDept: curEmp() ? empDeptName(co, curEmp()) : 'Management',
      photo: pickedPhoto,
      text,
      bg: pickedBg,
      reactions: {},
      createdTs: Date.now()
    });
    addCoAudit(co, 'Story Shared', `${currentActorName()}${pickedPhoto ? ' (photo)' : ''}`);
    saveDB(); m.remove(); toast('Story shared', 'ok'); render();
  };
}

function openStoryViewer(coId, idx = 0) {
  const co = getCo(coId); if (!co) return;
  const stories = _activeStories(co).slice().reverse();
  if (!stories.length) return;
  const curIdx = Math.max(0, Math.min(idx, stories.length - 1));
  const s = stories[curIdx];
  _storySeenIds.add(s.id);
  const bgTheme = (FEED_BG_THEMES.find(x => x[0] === s.bg) || FEED_BG_THEMES[2])[2];
  const canDel = s.actorId === _feedActorId() || isSA() || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey());
  if (_storyTimer) clearTimeout(_storyTimer);
  document.getElementById('story_viewer_ov')?.remove();

  const ov = document.createElement('div');
  ov.id = 'story_viewer_ov';
  ov.className = 'st-viewer-ov';
  ov.innerHTML = `<div class="st-viewer-card" style="background:${s.photo ? '#0B1220' : bgTheme}">
    <div class="st-prog-bar">${stories.map((_, i) => `<div class="st-prog-seg"><span class="${i < curIdx ? 'done' : i === curIdx ? 'run' : ''}"></span></div>`).join('')}</div>
    <div class="st-viewer-hd">
      <div class="row" style="gap:8px;align-items:center">${av(s.authorName)}<div><b style="color:#fff">${esc(s.authorName)}</b><div class="xs-t" style="color:rgba(255,255,255,.78)">${esc(_feedRelativeTime(s))} &middot; ${esc(s.authorDept || '')}</div></div></div>
      <div class="row" style="gap:6px">
        ${canDel ? `<button type="button" class="st-v-btn" id="stv_del" title="Delete story">${ic('trash', 'i sm')}</button>` : ''}
        <button type="button" class="st-v-btn" id="stv_x" aria-label="Close">${ic('close')}</button>
      </div>
    </div>
    <div class="st-viewer-body">
      ${s.photo ? `<img src="${s.photo}" alt="" class="st-viewer-img">${s.text ? `<div class="st-viewer-cap">${esc(s.text)}</div>` : ''}` : `<div class="st-viewer-txt">${esc(s.text)}</div>`}
      <button type="button" class="st-tap prev" id="stv_prev" aria-label="Previous"></button>
      <button type="button" class="st-tap next" id="stv_next" aria-label="Next"></button>
    </div>
    <div class="st-viewer-ft">
      ${['❤️', '🔥', '👏', '🎉'].map(em => `<button type="button" class="st-react-btn" onclick="toast('Reacted ${em}','ok')">${em}</button>`).join('')}
    </div>
  </div>`;
  document.body.appendChild(ov);
  const closeV = () => { if (_storyTimer) clearTimeout(_storyTimer); ov.remove(); render(); };
  ov.querySelector('#stv_x').onclick = closeV;
  ov.onclick = ev => { if (ev.target === ov) closeV(); };
  ov.querySelector('#stv_prev').onclick = () => { if (curIdx > 0) openStoryViewer(co.id, curIdx - 1); else closeV(); };
  ov.querySelector('#stv_next').onclick = () => { if (curIdx + 1 < stories.length) openStoryViewer(co.id, curIdx + 1); else closeV(); };
  ov.querySelector('#stv_del')?.addEventListener('click', () => {
    const i = co.feedStories.findIndex(x => x.id === s.id);
    if (i >= 0) { co.feedStories.splice(i, 1); saveDB(); toast('Story removed', 'ok'); }
    closeV();
  });
  _storyTimer = setTimeout(() => {
    if (curIdx + 1 < stories.length) openStoryViewer(co.id, curIdx + 1);
    else closeV();
  }, 6000);
}

function openHighlightViewer(coId, hlId) {
  const co = getCo(coId); if (!co) return;
  const hl = _buildMilestoneHighlights(co).find(x => x.id === hlId);
  if (!hl) return;
  modal(`<div class="mhd" style="border:0;padding-bottom:6px">
    <div class="row" style="gap:10px;align-items:center"><span class="hl-v-badge" style="background:${hl.bg}">${hl.emoji}</span><h3 style="margin:0">${esc(hl.title)}</h3></div>
    <button class="mclose" onclick="closeM()">${ic('close')}</button>
  </div>
  <div class="hl-list">${hl.lines.map(l => `<div class="hl-row">${esc(l)}</div>`).join('')}</div>
  <div class="mft"><button class="b pri" onclick="closeM()">Close</button></div>`);
}

/* === COMPOSER HELPERS === */
function feedAddPhotos(input) {
  const files = [...(input?.files || [])];
  if (!files.length) return;
  const remain = 4 - _feedDraftPhotos.length;
  if (remain <= 0) { toast('Maximum 4 photos per post', 'warn'); input.value = ''; return; }
  const slice = files.slice(0, remain);
  let left = slice.length;
  _feedComposerExpanded = true;
  _feedDraftBg = 'none';
  slice.forEach(f => {
    _feedCompressImage(f, 1080, dataUrl => {
      _feedDraftPhotos.push(dataUrl);
      left--;
      if (left === 0) { input.value = ''; render(); }
    });
  });
}

function feedRemoveDraftPhoto(idx) {
  _feedDraftPhotos.splice(idx, 1);
  render();
}

function feedStartCompose(opts = {}) {
  if (opts.cat) _feedDraftCat = opts.cat;
  if (opts.poll) { _feedDraftPollOn = true; _feedDraftCat = 'Poll'; _feedDraftBg = 'none'; }
  if (opts.bg) { _feedDraftBg = opts.bg; _feedDraftPhotos = []; _feedDraftPollOn = false; }
  if (opts.mood) _feedDraftMood = opts.mood;
  if (opts.mention) _feedDraftCat = 'Appreciation';
  _feedComposerExpanded = true;
  render();
  setTimeout(() => document.getElementById(opts.poll ? 'fd_poll_q' : 'fd_txt')?.focus(), 40);
}

function feedAddPollOpt() {
  if (_feedDraftPollOpts.length >= 4) return;
  _feedDraftPollOpts.push('');
  render();
}

function feedRemovePollOpt(i) {
  if (_feedDraftPollOpts.length <= 2) return;
  _feedDraftPollOpts.splice(i, 1);
  render();
}

function feedResetComposer() {
  _feedDraftPhotos = [];
  _feedDraftText = '';
  _feedDraftCat = 'Update';
  _feedDraftMood = '';
  _feedDraftBg = 'none';
  _feedDraftMentionId = '';
  _feedDraftPin = false;
  _feedDraftPollOn = false;
  _feedDraftPollQ = '';
  _feedDraftPollOpts = ['', ''];
  _feedComposerExpanded = false;
}

function submitFeedPost(coId) {
  const co = getCo(coId); if (!co) return;
  _feedEnsure(co);
  const body = (document.getElementById('fd_txt')?.value || _feedDraftText || '').trim();
  const category = document.getElementById('fd_cat')?.value || _feedDraftCat || 'Update';
  const pinEl = document.getElementById('fd_pin');
  const photos = _feedDraftPhotos.slice();
  const bg = (!photos.length && !_feedDraftPollOn) ? _feedDraftBg : 'none';

  let poll = null;
  if (_feedDraftPollOn) {
    const q = (document.getElementById('fd_poll_q')?.value || _feedDraftPollQ || '').trim();
    const opts = _feedDraftPollOpts.map(o => o.trim()).filter(Boolean);
    if (!q || opts.length < 2) { toast('Enter a poll question and at least 2 options', 'err'); return; }
    poll = { question: q, options: opts.map(text => ({ id: uid('po'), text, votes: [] })) };
  }

  if (!body && !photos.length && !poll) { toast('Write a message, attach a photo, or add a poll', 'err'); return; }

  const me = curEmp();
  const direct = canPostDirectlyToFeed(co);
  const pinned = _canPinFeedPost(co) && direct && !!pinEl?.checked;
  const approverLbl = direct ? '' : _feedApproverLabelFor(co, me);
  const mentionEmp = _feedDraftMentionId ? getEmp(co, _feedDraftMentionId) : null;

  const post = {
    id: uid('fp'),
    authorActorId: _feedActorId(),
    authorEmpId: me?.id || null,
    authorName: currentActorName(),
    authorRole: currentRoleLabel(),
    authorDes: me?.des || currentRoleLabel(),
    authorDept: me ? empDeptName(co, me) : 'Management',
    category,
    mood: _feedDraftMood || '',
    bg,
    mentionEmpId: mentionEmp?.id || '',
    mentionName: mentionEmp?.name || '',
    body,
    photos,
    poll,
    pinned,
    status: direct ? 'Published' : 'Pending',
    approverLabel: approverLbl,
    approvedBy: direct ? currentActorName() : '',
    approvedAt: direct ? nowStamp() : '',
    rejectReason: '',
    likes: [],
    reactions: {},
    savedBy: [],
    comments: [],
    createdAt: nowStamp(),
    createdTs: Date.now(),
    createdIso: todayLocal()
  };

  co.feedPosts.push(post);
  addCoAudit(co, direct ? 'Feed Post Published' : 'Feed Post Submitted', `${post.authorName} · ${category}${photos.length ? ` (${photos.length} photo${photos.length === 1 ? '' : 's'})` : ''}${poll ? ' (poll)' : ''}`);
  feedResetComposer();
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

/* === REACTIONS, POLLS, BOOKMARKS & ACTIONS === */
function _postReactionsMap(p) {
  if (p.reactions && typeof p.reactions === 'object') return p.reactions;
  const map = {};
  (p.likes || []).forEach(aid => { map[aid] = 'heart'; });
  return map;
}

function toggleFeedReaction(coId, postId, rxKey = 'heart') {
  const co = getCo(coId); if (!co) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p || p.status !== 'Published') return;
  p.reactions = _postReactionsMap(p);
  const aid = _feedActorId();
  if (p.reactions[aid] === rxKey) delete p.reactions[aid];
  else p.reactions[aid] = rxKey;
  p.likes = Object.keys(p.reactions);
  _feedOpenReactions.delete(postId);
  saveDB(true);
  render();
}

function toggleReactionPicker(postId) {
  if (_feedOpenReactions.has(postId)) _feedOpenReactions.delete(postId);
  else { _feedOpenReactions.clear(); _feedOpenReactions.add(postId); }
  render();
}

function feedDoubleTapLike(coId, postId) {
  const burst = document.getElementById(`fh_burst_${postId}`);
  if (burst) { burst.classList.remove('pop'); void burst.offsetWidth; burst.classList.add('pop'); }
  setTimeout(() => {
    const co = getCo(coId);
    const p = (co?.feedPosts || []).find(x => x.id === postId);
    if (!p) return;
    p.reactions = _postReactionsMap(p);
    p.reactions[_feedActorId()] = 'heart';
    p.likes = Object.keys(p.reactions);
    saveDB(true);
    render();
  }, 260);
}

function toggleSaveFeedPost(coId, postId) {
  const co = getCo(coId); if (!co) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p) return;
  p.savedBy = Array.isArray(p.savedBy) ? p.savedBy : [];
  const aid = _feedActorId();
  const i = p.savedBy.indexOf(aid);
  if (i >= 0) { p.savedBy.splice(i, 1); toast('Removed from saved', 'ok'); }
  else { p.savedBy.push(aid); toast('Saved to your bookmarks', 'ok'); }
  saveDB(true);
  render();
}

function voteFeedPoll(coId, postId, optId) {
  const co = getCo(coId); if (!co) return;
  const p = (co.feedPosts || []).find(x => x.id === postId);
  if (!p || !p.poll) return;
  const aid = _feedActorId();
  p.poll.options.forEach(o => {
    o.votes = Array.isArray(o.votes) ? o.votes : [];
    const idx = o.votes.indexOf(aid);
    if (idx >= 0) o.votes.splice(idx, 1);
  });
  const target = p.poll.options.find(o => o.id === optId);
  if (target) target.votes.push(aid);
  saveDB(true);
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
  saveDB(); toast('Post approved and published', 'ok'); render();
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

function feedSlidePhoto(postId, delta, total) {
  const cur = _feedCarouselIdx[postId] || 0;
  const next = (cur + delta + total) % total;
  _feedCarouselIdx[postId] = next;
  const track = document.getElementById(`fp_track_${postId}`);
  if (track) track.style.transform = `translateX(-${next * 100}%)`;
  document.querySelectorAll(`#fp_dots_${postId} span`).forEach((d, i) => d.classList.toggle('on', i === next));
}

function shareFeedPost(coId, postId) {
  const co = getCo(coId);
  const p = (co?.feedPosts || []).find(x => x.id === postId);
  if (!p) return;
  const txt = `${p.authorName}: ${p.body || p.poll?.question || ''}`.trim();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => toast('Copied to clipboard', 'ok')).catch(() => toast('Ready to share', 'ok'));
  } else {
    toast('Ready to share', 'ok');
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
  p.comments.push({ id: uid('fc'), actorId: _feedActorId(), authorName: currentActorName(), text, at: nowStamp() });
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
    <div style="text-align:center"><img src="${src}" alt="Post photo" style="max-width:100%;max-height:76dvh;border-radius:10px;object-fit:contain"></div>`, 'lg');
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

/* === CARD RENDERER === */
function _feedPostCardHtml(co, p, mode = 'all') {
  const aid = _feedActorId();
  const rxMap = _postReactionsMap(p);
  const myRxKey = rxMap[aid] || '';
  const myRxMeta = FEED_REACTIONS.find(x => x[0] === myRxKey);
  const rxCounts = {};
  Object.values(rxMap).forEach(k => { rxCounts[k] = (rxCounts[k] || 0) + 1; });
  const totalRx = Object.values(rxCounts).reduce((a, b) => a + b, 0);
  const topEmojis = Object.entries(rxCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => (FEED_REACTIONS.find(x => x[0] === k) || FEED_REACTIONS[0])[1]).join('');
  const saved = Array.isArray(p.savedBy) && p.savedBy.includes(aid);
  const cmtCnt = (p.comments || []).length;
  const openCmt = _feedOpenComments.has(p.id);
  const openRx = _feedOpenReactions.has(p.id);
  const canApp = mode === 'pending' && canApproveFeedPost(co, p);
  const canPin = p.status === 'Published' && _canPinFeedPost(co);
  const canDel = _canDeleteFeedPost(co, p);
  const photos = Array.isArray(p.photos) ? p.photos : [];
  const slideIdx = Math.min(_feedCarouselIdx[p.id] || 0, Math.max(0, photos.length - 1));
  const relTime = _feedRelativeTime(p);
  const bgObj = p.bg && p.bg !== 'none' ? FEED_BG_THEMES.find(x => x[0] === p.bg) : null;

  const statusPill = p.status === 'Pending'
    ? `<span class="pill warn">Pending</span>`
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

  const pollHtml = p.poll ? (() => {
    const totalVotes = p.poll.options.reduce((s, o) => s + (o.votes || []).length, 0);
    return `<div class="fp-poll">
      <div class="fp-poll-q">${ic('barChart', 'i sm')} <span>${esc(p.poll.question)}</span></div>
      <div class="fp-poll-opts">${p.poll.options.map(o => {
        const vCnt = (o.votes || []).length;
        const pct = totalVotes ? Math.round(vCnt / totalVotes * 100) : 0;
        const voted = (o.votes || []).includes(aid);
        return `<button type="button" class="fp-poll-opt${voted ? ' voted' : ''}" onclick="voteFeedPoll('${co.id}','${p.id}','${o.id}')">
          <span class="fp-poll-fill" style="width:${totalVotes ? pct : 0}%"></span>
          <span class="fp-poll-lbl">${esc(o.text)}</span>
          <span class="fp-poll-pct">${totalVotes ? `${pct}%` : ''}</span>
        </button>`;
      }).join('')}</div>
      <div class="fp-poll-meta">${totalVotes} vote${totalVotes === 1 ? '' : 's'} &middot; Tap an option to vote</div>
    </div>`;
  })() : '';

  return `<article class="ig-card${p.pinned ? ' is-pinned' : ''}">
    <div class="ig-hd">
      <div class="ig-author">
        <div class="ig-av-ring">${av(p.authorName)}</div>
        <div class="ig-author-meta">
          <div class="ig-author-name">
            <b>${esc(p.authorName)}</b>
            ${p.mentionName ? `<span class="ig-mention-pill">@${esc(p.mentionName.split(' ')[0])}</span>` : ''}
            ${p.pinned ? `<span class="ig-pin">${ic('pin', 'i sm')} Pinned</span>` : ''}
            ${statusPill}
          </div>
          <div class="ig-author-sub">${esc(p.authorDept || p.authorRole)} &middot; ${esc(relTime)}${p.mood ? ` &middot; <span class="ig-mood-txt">${esc(p.mood)}</span>` : ` &middot; <span class="ig-cat-txt">${esc(p.category)}</span>`}</div>
        </div>
      </div>
      <div class="row" style="gap:2px;align-items:center">
        ${canPin ? `<button type="button" class="ig-more-btn" title="${p.pinned ? 'Unpin' : 'Pin to top'}" onclick="togglePinFeedPost('${co.id}','${p.id}')">${ic('pin', 'i sm')}</button>` : ''}
        ${canDel ? `<button type="button" class="ig-more-btn del" title="Delete post" onclick="deleteFeedPost('${co.id}','${p.id}')">${ic('trash', 'i sm')}</button>` : ''}
      </div>
    </div>

    ${mediaHtml
      ? `${mediaHtml}${pollHtml}`
      : (bgObj && p.body
        ? `<div class="ig-gradient-hero" style="background:${bgObj[2]}" ondblclick="feedDoubleTapLike('${co.id}','${p.id}')"><div>${esc(p.body).replace(/\n/g, '<br>')}</div><div class="ig-heart-burst" id="fh_burst_${p.id}">${ic('heart')}</div></div>${pollHtml}`
        : `${p.body ? `<div class="ig-text-hero">${esc(p.body).replace(/\n/g, '<br>')}</div>` : ''}${pollHtml}`)}

    ${p.status === 'Published' ? `<div class="ig-actions">
      <div class="ig-actions-l">
        <button type="button" class="ig-act-btn${myRxKey ? ' liked' : ''}" onclick="toggleFeedReaction('${co.id}','${p.id}','${myRxKey || 'heart'}')" aria-label="Like">${myRxMeta && myRxKey !== 'heart' ? `<span style="font-size:19px">${myRxMeta[1]}</span>` : ic('heart')}</button>
        <button type="button" class="ig-act-btn${openRx ? ' on' : ''}" onclick="toggleReactionPicker('${p.id}')" aria-label="React" title="More reactions">${ic('smile')}</button>
        <button type="button" class="ig-act-btn${openCmt ? ' on' : ''}" onclick="toggleFeedComments('${p.id}')" aria-label="Comment">${ic('messageSquare')}</button>
        <button type="button" class="ig-act-btn" onclick="shareFeedPost('${co.id}','${p.id}')" aria-label="Copy post">${ic('copy')}</button>
      </div>
      <button type="button" class="ig-act-btn${saved ? ' saved' : ''}" onclick="toggleSaveFeedPost('${co.id}','${p.id}')" aria-label="Save post" title="${saved ? 'Saved' : 'Save'}">${ic('bookmark')}</button>
    </div>
    ${openRx ? `<div class="ig-rx-tray">${FEED_REACTIONS.map(([k, em, lbl]) => `<button type="button" class="ig-rx-btn${myRxKey === k ? ' on' : ''}" title="${lbl}" onclick="toggleFeedReaction('${co.id}','${p.id}','${k}')">${em}</button>`).join('')}</div>` : ''}` : ''}

    <div class="ig-body">
      ${p.status === 'Published' && (totalRx || cmtCnt) ? `<div class="ig-stats-line">
        ${totalRx ? `<span class="ig-rx-sum"><span class="ig-rx-ems">${topEmojis}</span> <b>${totalRx}</b></span>` : '<span></span>'}
        ${cmtCnt ? `<button type="button" class="ig-cmt-cnt" onclick="toggleFeedComments('${p.id}')">${cmtCnt} comment${cmtCnt === 1 ? '' : 's'}</button>` : ''}
      </div>` : ''}
      ${mediaHtml && p.body ? `<div class="ig-caption"><b>${esc(p.authorName)}</b> ${esc(p.body).replace(/\n/g, '<br>')}</div>` : ''}
      ${p.status === 'Pending' && mode === 'mine' ? `<div class="feed-status-note mt8">Waiting for approval from <b>${esc(p.approverLabel || 'your reporting manager')}</b>.</div>` : ''}
      ${p.status === 'Rejected' && p.rejectReason ? `<div class="feed-status-note bad mt8">Reason: ${esc(p.rejectReason)}</div>` : ''}
      ${p.status === 'Published' && p.approvedBy && p.approvedBy !== p.authorName ? `<div class="mu xs-t">Approved by ${esc(p.approvedBy)}</div>` : ''}

      ${canApp ? `<div class="feed-approve-bar mt8">
        <button type="button" class="b ok sm" style="flex:1" onclick="approveFeedPost('${co.id}','${p.id}')">${ic('checkCircle')} Approve &amp; Publish</button>
        <button type="button" class="b bad-g sm" onclick="rejectFeedPost('${co.id}','${p.id}')">${ic('xCircle')} Reject</button>
      </div>` : ''}

      ${p.status === 'Published' && (openCmt || cmtCnt > 0) ? `<div class="ig-comments">
        ${(openCmt ? (p.comments || []) : (p.comments || []).slice(-2)).map(c => {
          const canDelC = c.actorId === aid || isSA() || ['coAdmin', 'hr', 'upper'].includes(currentRoleKey());
          return `<div class="ig-cmt"><span><b>${esc(c.authorName)}</b> ${esc(c.text)}</span>${canDelC ? `<button type="button" class="feed-cmt-del" onclick="deleteFeedComment('${co.id}','${p.id}','${c.id}')" title="Delete">&times;</button>` : ''}</div>`;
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
  const activeStories = _activeStories(co).slice().reverse();
  const highlights = _buildMilestoneHighlights(co);
  const pendList = co.feedPosts.filter(p => p.status === 'Pending' && canApproveFeedPost(co, p)).slice().reverse();
  const canShowPending = pendList.length > 0 || _isUpperMgmtForFeed(co) || (me && (co.emps || []).some(e => e.mgrId === me.id));
  if (feedSubTab === 'pending' && !canShowPending) feedSubTab = 'all';

  const savedList = co.feedPosts.filter(p => p.status === 'Published' && Array.isArray(p.savedBy) && p.savedBy.includes(aid)).slice().reverse();
  const mineList = co.feedPosts.filter(p => p.authorActorId === aid).slice().reverse();
  const q = feedSearchQ.trim().toLowerCase();
  const pubAll = co.feedPosts.filter(p => p.status === 'Published');
  const pubSorted = pubAll
    .filter(p => {
      if (feedCatFilter !== 'ALL' && p.category !== feedCatFilter) return false;
      if (q && !(p.body + ' ' + p.authorName + ' ' + p.category + ' ' + (p.mood || '') + ' ' + (p.mentionName || '') + ' ' + (p.poll?.question || '')).toLowerCase().includes(q)) return false;
      return true;
    })
    .slice()
    .reverse()
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

  const firstName = currentActorName().split(' ')[0];
  const activeEmps = (co.emps || []).filter(e => e.status !== 'Exited');

  // Stories Rail
  const storiesHtml = `<div class="st-rail">
    <button type="button" class="st-tile" onclick="openCreateStoryModal('${co.id}')">
      <div class="st-ring st-add">${av(currentActorName())}<span class="st-plus">+</span></div>
      <span class="st-lbl">Your Story</span>
    </button>
    ${activeStories.map((s, i) => `<button type="button" class="st-tile" onclick="openStoryViewer('${co.id}',${i})">
      <div class="st-ring${_storySeenIds.has(s.id) ? ' seen' : ''}">${s.photo ? `<img src="${s.photo}" alt="" class="st-thumb">` : av(s.authorName)}</div>
      <span class="st-lbl">${esc(s.authorName.split(' ')[0])}</span>
    </button>`).join('')}
    ${highlights.map(h => `<button type="button" class="st-tile" onclick="openHighlightViewer('${co.id}','${h.id}')">
      <div class="st-ring st-hl" style="background:${h.bg}"><span class="st-hl-em">${h.emoji}</span></div>
      <span class="st-lbl">${esc(h.label)}</span>
    </button>`).join('')}
  </div>`;

  // Rich Composer
  const composerHtml = `<div class="ig-composer">
    ${!_feedComposerExpanded && !_feedDraftPhotos.length && !_feedDraftText.trim() && !_feedDraftPollOn ? `
      <div class="fb-comp-row">
        ${av(currentActorName())}
        <button type="button" class="fb-comp-pill" onclick="feedStartCompose()">Share a moment, update, or poll, ${esc(firstName)}...</button>
      </div>
      <div class="fb-comp-actions">
        <label class="fb-comp-act">${ic('image', 'i sm')} <span>Photo</span><input type="file" accept="image/*" multiple style="display:none" onchange="feedAddPhotos(this)"></label>
        <button type="button" class="fb-comp-act" onclick="feedStartCompose({poll:true})">${ic('barChart', 'i sm')} <span>Poll</span></button>
        <button type="button" class="fb-comp-act" onclick="feedStartCompose({bg:'sunset'})">${ic('sparkles', 'i sm')} <span>Card</span></button>
        <button type="button" class="fb-comp-act" onclick="feedStartCompose({mention:true})">${ic('award', 'i sm')} <span>Shoutout</span></button>
      </div>
    ` : `
      <div class="ig-comp-hd">
        <span class="nm">${av(currentActorName())}<span><b>${esc(currentActorName())}</b><br><span class="mu xs-t">${direct ? 'Posts directly to feed' : `Approval: ${esc(approverLbl)}`}</span></span></span>
        <button type="button" class="ig-more-btn" onclick="feedResetComposer();render()" title="Close">${ic('close', 'i sm')}</button>
      </div>
      ${_feedDraftBg !== 'none' && !_feedDraftPhotos.length && !_feedDraftPollOn ? `
        <div class="ig-comp-grad" style="background:${(FEED_BG_THEMES.find(x => x[0] === _feedDraftBg) || FEED_BG_THEMES[1])[2]}">
          <textarea id="fd_txt" rows="3" placeholder="Type your headline or quote..." oninput="_feedDraftText=this.value">${esc(_feedDraftText)}</textarea>
        </div>
      ` : `<textarea id="fd_txt" rows="3" placeholder="${_feedDraftPollOn ? 'Add context to your poll (optional)...' : 'Share an update, photo, or story...'}" oninput="_feedDraftText=this.value">${esc(_feedDraftText)}</textarea>`}
      ${!_feedDraftPhotos.length && !_feedDraftPollOn ? `<div class="st-bg-row">
        <span class="mu xs-t">Card:</span>
        ${FEED_BG_THEMES.map(([k, lbl, grad]) => `<button type="button" class="st-bg-dot${k === _feedDraftBg ? ' on' : ''}${k === 'none' ? ' plain' : ''}" title="${lbl}" style="${grad ? `background:${grad}` : ''}" onclick="_feedDraftBg='${k}';render()"></button>`).join('')}
      </div>` : ''}
      ${_feedDraftPollOn ? `<div class="fp-poll-builder">
        <div class="row" style="justify-content:space-between"><b class="xs-t">${ic('barChart', 'i sm')} Interactive Poll</b><button type="button" class="ig-view-all" onclick="_feedDraftPollOn=false;render()">Remove poll</button></div>
        <input id="fd_poll_q" value="${esc(_feedDraftPollQ)}" placeholder="Ask a question..." oninput="_feedDraftPollQ=this.value">
        ${_feedDraftPollOpts.map((opt, oi) => `<div class="row" style="gap:6px"><input value="${esc(opt)}" placeholder="Option ${oi + 1}" oninput="_feedDraftPollOpts[${oi}]=this.value" style="flex:1">${_feedDraftPollOpts.length > 2 ? `<button type="button" class="ig-more-btn del" onclick="feedRemovePollOpt(${oi})">${ic('close', 'i sm')}</button>` : ''}</div>`).join('')}
        ${_feedDraftPollOpts.length < 4 ? `<button type="button" class="b g sm" onclick="feedAddPollOpt()">${ic('plus')} Add Option</button>` : ''}
      </div>` : ''}
      ${_feedDraftPhotos.length ? `<div class="feed-draft-grid">${_feedDraftPhotos.map((src, i) => `<div class="feed-draft-ph"><img src="${src}" alt="Attachment ${i + 1}"><button type="button" class="feed-ph-x" onclick="feedRemoveDraftPhoto(${i})" aria-label="Remove photo">${ic('close')}</button></div>`).join('')}</div>` : ''}
      <div class="ig-comp-extras">
        <select id="fd_cat" onchange="_feedDraftCat=this.value">${FEED_CATEGORIES.map(c => `<option ${_feedDraftCat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <select onchange="_feedDraftMood=this.value"><option value="">Mood / Tag</option>${FEED_MOODS.map(m => `<option ${_feedDraftMood === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
        ${activeEmps.length ? `<select onchange="_feedDraftMentionId=this.value"><option value="">@ Tag teammate</option>${activeEmps.map(e => `<option value="${e.id}" ${_feedDraftMentionId === e.id ? 'selected' : ''}>@${esc(e.name)}</option>`).join('')}</select>` : ''}
      </div>
      <div class="feed-comp-bar">
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <label class="b g sm feed-photo-lbl">${ic('image')} Photo<input type="file" accept="image/*" multiple style="display:none" onchange="feedAddPhotos(this)"></label>
          ${!_feedDraftPollOn ? `<button type="button" class="b g sm" onclick="_feedDraftPollOn=true;_feedDraftBg='none';render()">${ic('barChart')} Poll</button>` : ''}
          ${_canPinFeedPost(co) && direct ? `<label class="login-rem xs-t"><input type="checkbox" id="fd_pin" ${_feedDraftPin ? 'checked' : ''} onchange="_feedDraftPin=this.checked"><span>Pin</span></label>` : ''}
        </div>
        <button type="button" class="b pri sm" onclick="submitFeedPost('${co.id}')">${ic('send')} ${direct ? 'Post' : 'Submit'}</button>
      </div>
    `}
  </div>`;

  // Right Side Rail (Desktop)
  const totalLikes = pubAll.reduce((s, p) => s + Object.keys(_postReactionsMap(p)).length, 0);
  const activePolls = pubAll.filter(p => p.poll).length;
  const catCounts = {};
  pubAll.forEach(p => { catCounts[p.category] = (catCounts[p.category] || 0) + 1; });
  const trendingCats = Object.entries(catCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);

  const sideRailHtml = `<aside class="ig-side">
    <div class="ig-side-card">
      <div class="ig-side-hd">Feed Pulse</div>
      <div class="ig-pulse-grid">
        <div><b>${pubAll.length}</b><span>Posts</span></div>
        <div><b>${totalLikes}</b><span>Reactions</span></div>
        <div><b>${activePolls}</b><span>Polls</span></div>
        <div><b>${activeStories.length}</b><span>Stories</span></div>
      </div>
    </div>
    ${highlights.length ? `<div class="ig-side-card">
      <div class="ig-side-hd">Highlights &amp; Celebrations</div>
      <div class="ig-hl-side">${highlights.map(h => `<button type="button" class="ig-hl-item" onclick="openHighlightViewer('${co.id}','${h.id}')"><span class="hl-v-badge sm" style="background:${h.bg}">${h.emoji}</span><span><b>${esc(h.title)}</b><br><span class="mu xs-t">${h.lines.length} item${h.lines.length === 1 ? '' : 's'}</span></span></button>`).join('')}</div>
    </div>` : ''}
    ${trendingCats.length ? `<div class="ig-side-card">
      <div class="ig-side-hd">Trending Topics</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">${trendingCats.map(([c, n]) => `<button type="button" class="feed-cat-chip${feedCatFilter === c ? ' on' : ''}" onclick="feedSubTab='all';feedCatFilter='${esc(c)}';render()">#${esc(c)} <span style="opacity:.65">${n}</span></button>`).join('')}</div>
    </div>` : ''}
    <div class="ig-side-card">
      <div class="ig-side-hd">Quick Access</div>
      <div class="ig-quick-links">
        <button type="button" onclick="go('dash')">${ic('dash', 'i sm')} Dashboard</button>
        ${canModule('att', co) ? `<button type="button" onclick="go('att')">${ic('att', 'i sm')} Attendance</button>` : ''}
        ${canModule('lv', co) ? `<button type="button" onclick="go('lv')">${ic('lv', 'i sm')} Leave</button>` : ''}
        ${canModule('shifts', co) ? `<button type="button" onclick="shiftSubTab='duty';go('shifts')">${ic('calendar', 'i sm')} Duty Roster</button>` : ''}
      </div>
    </div>
  </aside>`;

  let mainBodyHtml = '';
  if (feedSubTab === 'all') {
    mainBodyHtml = `${composerHtml}
    <div class="ig-filter-row">
      <div class="ig-search-wrap">${ic('search', 'i sm')}<input id="fd_search" value="${esc(feedSearchQ)}" placeholder="Search posts, people, topics..." oninput="feedSearchQ=this.value;renderKeepFocus('fd_search')"></div>
    </div>
    <div class="feed-cats">
      <button type="button" class="feed-cat-chip${feedCatFilter === 'ALL' ? ' on' : ''}" onclick="feedCatFilter='ALL';render()">All</button>
      ${FEED_CATEGORIES.map(c => `<button type="button" class="feed-cat-chip${feedCatFilter === c ? ' on' : ''}" onclick="feedCatFilter='${c}';render()">${esc(c)}</button>`).join('')}
    </div>
    <div class="ig-list">
      ${pubSorted.map(p => _feedPostCardHtml(co, p, 'all')).join('') || `<div class="ig-welcome-empty">
        <div class="ig-we-icon">${ic('sparkles', 'i lg')}</div>
        <h3>Start the conversation</h3>
        <p>Share a team photo, celebrate a win, run a quick poll, or post a colorful update card.</p>
        <div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap">
          <button type="button" class="b pri sm" onclick="feedStartCompose({bg:'ocean'})">${ic('sparkles')} Create Card</button>
          <button type="button" class="b g sm" onclick="feedStartCompose({poll:true})">${ic('barChart')} Start a Poll</button>
          <button type="button" class="b g sm" onclick="openCreateStoryModal('${co.id}')">${ic('image')} Add Story</button>
        </div>
      </div>`}
    </div>`;
  } else if (feedSubTab === 'saved') {
    mainBodyHtml = `<div class="ig-list">
      ${savedList.map(p => _feedPostCardHtml(co, p, 'all')).join('') || `<div class="ig-card"><div class="empty">${ic('bookmark', 'i lg')}<div><b>No saved posts</b><p>Tap the bookmark icon on any post to keep it handy here.</p></div></div></div>`}
    </div>`;
  } else if (feedSubTab === 'pending') {
    mainBodyHtml = `<div class="ig-list">
      ${pendList.map(p => _feedPostCardHtml(co, p, 'pending')).join('') || `<div class="ig-card"><div class="empty">${ic('checkCircle', 'i lg')}<div><b>All caught up</b><p>No posts waiting for approval.</p></div></div></div>`}
    </div>`;
  } else {
    mainBodyHtml = `<div class="ig-list">
      ${mineList.map(p => _feedPostCardHtml(co, p, 'mine')).join('') || `<div class="ig-card"><div class="empty">${ic('newspaper', 'i lg')}<div><b>No posts yet</b><p>Share your first post from the <b>Feed</b> tab.</p></div></div></div>`}
    </div>`;
  }

  return `<div class="ig-page">
    <div class="ig-topbar">
      <div class="ig-top-brand">
        ${co.logo ? `<img src="${co.logo}" alt="" class="ig-co-logo">` : ''}
        <div><h2>${esc(co.name)}</h2><div class="mu xs-t">Community Feed</div></div>
      </div>
      <div class="row" style="gap:6px;flex-wrap:wrap">
        <button type="button" class="b g sm" onclick="go('dash')">${ic('dash')} Dashboard</button>
        ${isFeedCompanyAdmin(co) ? `<button type="button" class="b g sm" onclick="openFeedSettingsModal('${co.id}')" title="Feed Settings (Admin only)">${ic('settings')}</button>` : (_canManageFeedRules(co) ? `<button type="button" class="b g sm" onclick="openFeedRulesModal('${co.id}')" title="Posting Rules">${ic('sliders')}</button>` : '')}
      </div>
    </div>
    ${storiesHtml}
    <div class="ig-layout">
      <div class="ig-main-col">
        <div class="ig-pill-tabs">
          <button class="${feedSubTab === 'all' ? 'on' : ''}" onclick="feedSubTab='all';render()">${ic('newspaper', 'i sm')} Feed</button>
          <button class="${feedSubTab === 'saved' ? 'on' : ''}" onclick="feedSubTab='saved';render()">${ic('bookmark', 'i sm')} Saved${savedList.length ? ` (${savedList.length})` : ''}</button>
          ${canShowPending ? `<button class="${feedSubTab === 'pending' ? 'on' : ''}" onclick="feedSubTab='pending';render()">${ic('clock', 'i sm')} Pending${pendList.length ? ` (${pendList.length})` : ''}</button>` : ''}
          <button class="${feedSubTab === 'mine' ? 'on' : ''}" onclick="feedSubTab='mine';render()">${ic('usr', 'i sm')} Mine (${mineList.length})</button>
        </div>
        ${mainBodyHtml}
      </div>
      ${sideRailHtml}
    </div>
  </div>`;
}

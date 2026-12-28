const STORAGE_KEY = 'tapedeck_prefs_v1';
const TOKEN_KEY = 'tapedeck_auth_token_v1';
const POS_KEY_PREFIX = 'tapedeck_pos_';
const REMOTE_API_ORIGIN = 'https://mac-mini.tailbceabc.ts.net';
const API_BASE = location.hostname.endsWith('.github.io') ? REMOTE_API_ORIGIN : '';
const IS_CROSS_ORIGIN = API_BASE !== '';

let profile = null;
let authToken = null;
function setProfile(user) {
  resumeButton.hidden=true;
  profile=user;
  const guest=!!user?.guest;
  document.body.classList.toggle('guest',guest);
  document.getElementById('guest-login').hidden=!guest;
  document.getElementById('settings-logout').hidden=guest;
  if(guest)state.quality='192k';
  const manager=!!profile?.manager;
  for(const id of ['btn-scan','settings-rescan','np-btn-edit','np-download'])
    document.getElementById(id).hidden=!manager;
  for(const id of ['settings-quality','np-quality']){
    for(const opt of document.getElementById(id).options)
      opt.disabled=guest?opt.value!=='192k':!manager && !['192k','320k'].includes(opt.value);
  }
  if(!manager && !['192k','320k'].includes(state.quality))state.quality='192k';
  document.getElementById('account-name').textContent=guest?'Listening as a guest':'Signed in as '+(user?.username||'listener');
}
function positionKey(id){return POS_KEY_PREFIX+(profile?.id?profile.id+'_':'')+id}

try {
  authToken = localStorage.getItem(TOKEN_KEY);
} catch {
  authToken = null;
}

function setAuthToken(token) {
  authToken = token || null;
  try {
    if (authToken) localStorage.setItem(TOKEN_KEY, authToken);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

function mediaUrl(relPath) {
  const base = `${API_BASE}${relPath}`;
  if (!IS_CROSS_ORIGIN || !authToken) return base;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}token=${encodeURIComponent(profile?.mediaToken||authToken)}`;
}

const state = {
  authenticated: false,
  view: 'songs',
  viewParam: null,
  search: '',
  sort: 'recent:desc',
  tracks: [],
  albums: [],
  artists: [],
  playlists: [],
  stats: null,
  queue: [],
  queueIndex: -1,
  shuffle: false,
  repeat: 'off', // off | all | one
  quality: '192k',
  theme: 'system',
  speed: 1,
  currentTrack: null,
  bookmarks: [],
  editingTrack: null,
  addPlaylistTrackId: null,
  queueVisible: true,
  preparingTrackId: null,
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const prefs = JSON.parse(raw);
    if (prefs.quality) state.quality = prefs.quality;
    if (prefs.theme) state.theme = prefs.theme;
    if (typeof prefs.shuffle === 'boolean') state.shuffle = prefs.shuffle;
    if (['off', 'all', 'one'].includes(prefs.repeat)) state.repeat = prefs.repeat;
    if (typeof prefs.queueVisible === 'boolean') state.queueVisible = prefs.queueVisible;
  } catch {
    // ignore storage errors
  }
}

function savePrefs() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        quality: state.quality,
        theme: state.theme,
        shuffle: state.shuffle,
        repeat: state.repeat,
        queueVisible: state.queueVisible,
      }),
    );
  } catch {
    // ignore
  }
}

function applyTheme(theme) {
  state.theme = theme;
  if (theme === 'dark' || theme === 'light') {
    document.documentElement.setAttribute('data-theme', theme);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  const sel = document.getElementById('settings-theme');
  if (sel) sel.value = theme;
}

// Fallback for Safari which lacks <dialog closedby="any">
function setupDialogLightDismissFallbacks() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, dialog)) {
        dialog.close();
      }
      pressedOutside = false;
    });
  }
}

let toastTimer = null;
function showToast(message) {
  const el = document.getElementById('toast-region');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3000);
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b >= 1e9) return `${(b / 1e9).toFixed(2)} GB`;
  if (b >= 1e6) return `${(b / 1e6).toFixed(1)} MB`;
  if (b >= 1e3) return `${(b / 1e3).toFixed(0)} KB`;
  return `${b} B`;
}

function getInitials(text) {
  const clean = String(text || 'TD').trim();
  return clean.slice(0, 2).toUpperCase();
}

function setRangeProgress(slider) {
  if (CSS.supports('accent-color', 'auto')) return;
  const min = Number(slider.min || 0);
  const max = Number(slider.max || 100);
  const val = Number(slider.value || 0);
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  slider.style.setProperty('--progress', `${pct}%`);
}

async function api(url, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const res = await fetch(`${API_BASE}${url}`, {
    ...opts,
    credentials: IS_CROSS_ORIGIN ? 'omit' : 'same-origin',
    headers,
  });
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    setAuthToken(null);
    showAuthGate();
    throw new Error('Authentication required');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function createArtNode(trackId, hasArt, labelText, className = 'thumb-box') {
  const box = el('div', className);
  if (hasArt && trackId) {
    const img = document.createElement('img');
    img.src = mediaUrl(`/api/art/${encodeURIComponent(trackId)}`);
    img.alt = '';
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      img.remove();
      box.textContent = getInitials(labelText);
    });
    box.appendChild(img);
  } else {
    box.textContent = getInitials(labelText);
  }
  return box;
}

function createSvgIcon(pathD, size = 18) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', pathD);
  svg.appendChild(path);
  return svg;
}

const ICON_HEART = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
const ICON_QUEUE_ADD = 'M14 10H3v2h11v-2m0-4H3v2h11V6m4 8v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4M3 16h7v-2H3v2z';
const ICON_PL_ADD = 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z';
const ICON_INFO = 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z';
const ICON_TRASH = 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z';

const audioEl = document.getElementById('audio-el');
const seekSlider = document.getElementById('seek-slider');
const volumeSlider = document.getElementById('volume-slider');
let isSeeking = false;
let scrobbledTrackId = null;

const installed=navigator.standalone===true || matchMedia('(display-mode: standalone)').matches;
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
document.documentElement.classList.toggle('standalone',installed);
const installHelp=document.querySelector('.install-help');
installHelp.hidden=installed || !ios;
const resumeButton=document.getElementById('resume');
const launch=document.getElementById('launch');
const retry=document.getElementById('reconnect');
retry.onclick=()=>location.reload();
window.addEventListener('online',()=>{if(!launch.hidden&&!retry.hidden)location.reload()});
if('serviceWorker' in navigator && location.protocol==='https:' && location.pathname.startsWith('/supersonic/')){
  navigator.serviceWorker.register('./shell-worker.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
}

let lastCheckpoint=0;
function checkpoint(force=false){
  if(!installed || !profile || !state.currentTrack || loadingSource || audioEl.error || !audioEl.src)return;
  if(!force && (audioEl.paused || Date.now()-lastCheckpoint<5000))return;
  lastCheckpoint=Date.now();
  const key=positionKey('resume');
  const position=songTime();
  try {
    if(audioEl.ended || songLength()-position<1){localStorage.removeItem(key);return}
    if(position<1)return;
    localStorage.setItem(key,JSON.stringify({id:state.currentTrack.id,seconds:position,
      queue:state.queue.map(t=>t.id),index:state.queueIndex,shuffled:!!state.queueShuffled}));
  }catch{}
}
audioEl.addEventListener('pause',()=>checkpoint(true));
audioEl.addEventListener('seeked',()=>checkpoint(true));
window.addEventListener('pagehide',()=>checkpoint(true));
document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint(true)});
async function offerResume(){
  if(!installed || location.search || state.currentTrack)return;
  const key=positionKey('resume');
  try {
    const saved=JSON.parse(localStorage.getItem(key));
    if(!saved?.id || !Number.isFinite(saved.seconds))return;
    const {tracks}=await api('/api/tracks');
    const byId=new Map(tracks.map(t=>[t.id,t]));
    const track=byId.get(saved.id);
    if(!track || saved.seconds>=track.duration || state.currentTrack || key!==positionKey('resume'))return;
    const queue=saved.queue.map(id=>byId.get(id)).filter(Boolean);
    const index=queue[saved.index]?.id===saved.id?saved.index:queue.findIndex(t=>t.id===saved.id);
    resumeButton.replaceChildren();
    if(showCover(track)){
      const img=el('img');img.alt='';img.src=showCover(track);resumeButton.append(img);
    }
    resumeButton.append(el('span','',track.title+' · '+formatTime(saved.seconds)),el('strong','','Resume ▶'));
    resumeButton.onclick=()=>{
      state.queue=index<0?[track]:queue;
      state.queueShuffled=saved.shuffled;
      playQueueIndex(Math.max(index,0),saved.seconds);
    };
    resumeButton.hidden=false;
  }catch{}
}

function showAuthGate() {
  if(state.authenticated && !profile?.guest){audioEl.pause();location.reload();return}
  state.authenticated = false;
  document.getElementById('auth-gate').hidden = false;
  document.getElementById('app-shell').hidden = true;
}

function showAppShell() {
  state.authenticated = true;
  document.getElementById('auth-gate').hidden = true;
  document.getElementById('app-shell').hidden = false;
}

async function refreshSidebarData() {
  const [stats, plRes] = await Promise.all([
    api('/api/library/stats'),
    api('/api/playlists'),
  ]);
  state.stats = stats;
  state.playlists = plRes.playlists || [];

  const summary = document.getElementById('library-summary');
  summary.textContent = `${stats.tracks || 0} songs • ${stats.albums || 0} albums • ${formatBytes(stats.totalSize || 0)}`;

  const list = document.getElementById('sidebar-playlists');
  list.textContent = '';
  for (const pl of state.playlists) {
    const li = document.createElement('li');
    const btn = el('button', 'nav-item', pl.name);
    btn.type = 'button';
    btn.dataset.view = 'playlist';
    btn.dataset.param = pl.id;
    if (state.view === 'playlist' && state.viewParam === pl.id) {
      btn.setAttribute('aria-current', 'page');
    }
    const count = el('span', 'muted small', String(pl.trackCount || 0));
    btn.appendChild(count);
    btn.addEventListener('click', () => navigate('playlist', pl.id));
    li.appendChild(btn);
    list.appendChild(li);
  }
}

function updateNavActive() {
  for (const btn of document.querySelectorAll('[data-view]')) {
    const v = btn.dataset.view;
    const p = btn.dataset.param || null;
    const match =
      (v === state.view || (v === 'albums' && state.view === 'album') || (v === 'artists' && state.view === 'artist')) &&
      (v !== 'playlist' || p === state.viewParam);
    if (match) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  }
}

function displayDate(value){
  return String(value||'').replace(/\b(\d{4})[-/](\d{2})[-/](\d{2})\b/g,(_,y,m,d)=>Number(m)+'/'+Number(d)+'/'+y.slice(-2));
}
function venueLine(show) {
  return [show.venue,[show.city,show.region].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
}
function videoLinks(show){
  const links=el('div','show-videos');
  let videos=[];
  try{videos=JSON.parse(show.videos_json || '[]')}catch{}
  for(const [idx,url] of videos.entries()){
    if(!/^https:\/\/www\.youtube\.com\/watch\?v=[a-zA-Z0-9_-]{11}$/.test(url))continue;
    const a=el('a','btn secondary small','YouTube · Part '+(idx+1));
    a.prepend(createSvgIcon('M8 5v14l11-7z'));
    a.href=url;a.target='_blank';a.rel='noreferrer noopener';
    links.appendChild(a);
  }
  return links;
}
async function navigate(view, param = null) {
  const url=new URL(location.href);
  url.searchParams.delete('track');
  url.searchParams.delete('t');
  if(view==='album')url.searchParams.set('album',param);
  else url.searchParams.delete('album');
  history.replaceState(null,'',url);
  window.scrollTo(0,0);
  state.view = view;
  state.viewParam = param;
  updateNavActive();
  await renderCurrentView();
}

async function renderCurrentView() {
  const titleEl = document.getElementById('view-title');
  const subEl = document.getElementById('view-subtitle');
  const backBtn = document.getElementById('btn-view-back');
  const controlsEl = document.getElementById('view-controls');
  const sortEl = document.getElementById('sort-select');
  const bodyEl = document.getElementById('view-body');

  backBtn.hidden = true;
  controlsEl.hidden = false;
  sortEl.hidden = false;

  if (state.view === 'songs' || state.view === 'favorites' || state.view === 'recent') {
    const [sortField, sortOrder] = state.sort.split(':');
    const qs = new URLSearchParams();
    if (state.search) qs.set('q', state.search);
    if (state.view === 'favorites') qs.set('starred', '1');
    if (state.view === 'recent') {
      qs.set('sort', 'last_played');
      qs.set('order', 'desc');
      sortEl.hidden = true;
    } else {
      qs.set('sort', sortField);
      qs.set('order', sortOrder);
    }

    const { tracks } = await api(`/api/tracks?${qs.toString()}`);
    state.tracks = tracks;

    const titles = {
      songs: 'Songs',
      favorites: 'Favorites',
      recent: 'Recently Played',
    };
    titleEl.textContent = titles[state.view];
    subEl.textContent = `${tracks.length} track${tracks.length === 1 ? '' : 's'}`;
    renderTrackList(bodyEl, tracks);
    return;
  }

  if (state.view === 'albums') {
    controlsEl.hidden = true;
    const { albums } = await api('/api/albums');
    state.albums = albums;
    const filtered = state.search
      ? albums.filter(
          (a) =>
            a.name.toLowerCase().includes(state.search.toLowerCase()) ||
            [a.artist,venueLine(a),a.show_date,displayDate(a.name)].join(' ').toLowerCase().includes(state.search.toLowerCase()),
        )
      : albums;
    titleEl.textContent = profile?.guest?'Bobby’s Shorts':'Albums';
    subEl.textContent = `${filtered.length} album${filtered.length === 1 ? '' : 's'}`;
    renderAlbumGrid(bodyEl, filtered);
    if(!installHelp.hidden){
      const hint=installHelp.cloneNode(true);
      bodyEl.append(hint);
    }
    if(profile?.guest){
      subEl.textContent='Live in Santa Cruz, CA';
      const footer=el('div','guest-join');
      footer.appendChild(el('span','muted small',registrationFull?'Already a listener?':'Listen to the full library'));
      const join=el('button','btn secondary small',registrationFull?'Sign in':'Create account');
      join.onclick=()=>openLogin(registrationFull?'login':'register');
      footer.appendChild(join);bodyEl.appendChild(footer);
    }
    return;
  }

  if (state.view === 'album') {
    backBtn.hidden = false;
    backBtn.onclick = () => navigate('albums');
    sortEl.hidden = true;
    const qs = new URLSearchParams({ album: state.viewParam || '', sort: 'album', order: 'asc' });
    const { tracks } = await api(`/api/tracks?${qs.toString()}`);
    state.tracks = tracks;
    titleEl.textContent = displayDate(state.viewParam) || 'Album';
    subEl.textContent = tracks[0]
      ? `${tracks[0].artist} • ${tracks.length} track${tracks.length === 1 ? '' : 's'}`
      : '0 tracks';
    renderTrackList(bodyEl, tracks);
    if(tracks[0]?.venue){
      subEl.appendChild(el('span','venue-line',venueLine(tracks[0])));
      const links=videoLinks(tracks[0]);
      if(august(tracks[0])) {
        const row=el('div','gallery-intro');row.append(coverButton('album-shot'),links);bodyEl.prepend(row);
       }else if(november(tracks[0])){
        const row=el('div','gallery-intro');row.append(stageArt('album-shot'),el('strong','','Stage left · 11/28/26'));bodyEl.prepend(row);
      }else if(links.childElementCount)bodyEl.prepend(links);
    }
    return;
  }

  if (state.view === 'artists') {
    controlsEl.hidden = true;
    const { artists } = await api('/api/artists');
    state.artists = artists;
    const filtered = state.search
      ? artists.filter((a) => a.name.toLowerCase().includes(state.search.toLowerCase()))
      : artists;
    titleEl.textContent = 'Artists';
    subEl.textContent = `${filtered.length} artist${filtered.length === 1 ? '' : 's'}`;
    renderArtistGrid(bodyEl, filtered);
    return;
  }

  if (state.view === 'artist') {
    backBtn.hidden = false;
    backBtn.onclick = () => navigate('artists');
    sortEl.hidden = true;
    const qs = new URLSearchParams({ artist: state.viewParam || '', sort: 'album', order: 'asc' });
    const { tracks } = await api(`/api/tracks?${qs.toString()}`);
    state.tracks = tracks;
    titleEl.textContent = state.viewParam || 'Artist';
    subEl.textContent = `${tracks.length} track${tracks.length === 1 ? '' : 's'}`;
    renderTrackList(bodyEl, tracks);
    return;
  }

  if (state.view === 'playlists') {
    controlsEl.hidden = true;
    await refreshSidebarData();
    titleEl.textContent = 'Playlists';
    subEl.textContent = `${state.playlists.length} playlist${state.playlists.length === 1 ? '' : 's'}`;
    renderPlaylistsPage(bodyEl);
    return;
  }

  if (state.view === 'playlist') {
    backBtn.hidden = false;
    backBtn.onclick = () => navigate('playlists');
    sortEl.hidden = true;
    const data = await api(`/api/playlists/${encodeURIComponent(state.viewParam)}`);
    state.tracks = data.tracks || [];
    titleEl.textContent = data.playlist.name;
    subEl.textContent = `${state.tracks.length} track${state.tracks.length === 1 ? '' : 's'} • ${formatTime(
      state.tracks.reduce((sum, t) => sum + (t.duration || 0), 0),
    )}`;
    renderTrackList(bodyEl, state.tracks, { playlistId: data.playlist.id });
  }
}

function renderTrackList(container, tracks, opts = {}) {
  container.textContent = '';
  if (!tracks.length) {
    container.appendChild(el('p', 'muted', 'No tracks found.'));
    return;
  }

  const ul = el('ul', 'track-list');
  const show = state.view === 'album' && tracks.some(t => t.set_label);
  ul.classList.toggle('concert',show);
  const grouped = show || state.view === 'artist' || (state.view === 'songs' && /^(recent|artist|album):/.test(state.sort));
  tracks.forEach((track, idx) => {
    const prev=tracks[idx-1];
    if (grouped && track.set_label && (prev?.set_label !== track.set_label || prev?.album !== track.album)) {
      let end=idx+1;
      while(end<tracks.length && tracks[end].album===track.album && tracks[end].set_label===track.set_label) end++;
      const section=tracks.slice(idx,end);
      const head=el('li','show-heading');
      const name=el('h2','',track.set_label);
      if(!show && prev?.album!==track.album) head.appendChild(el('div','show-name',[track.artist,displayDate(track.album),track.venue].filter(Boolean).join(' · ')));
      head.append(name, el('span','section-time',formatTime(section.reduce((sum,t)=>sum+t.duration,0))));
      const play=el('button','set-play','▶  Play');
      play.type='button';
      play.setAttribute('aria-label','Play from '+track.set_label);
      play.onclick=()=>{
        state.queue=[...tracks];
        state.queueShuffled=false;
        playQueueIndex(idx,0);
        head.scrollIntoView({block:'start',behavior:'instant'});
      };
      head.appendChild(play);
      ul.appendChild(head);
    }
    const li = el('li', 'track-row');
    if (state.currentTrack?.id === track.id) {
      li.classList.add('active');
    }

    li.appendChild(show ? el('span','song-index',String(idx+1).padStart(2,'0')) : createArtNode(track.id,track.has_art,track.title));

    const playBtn = el('button', 'track-play-trigger');
    playBtn.type = 'button';
    const meta = el('span', 'track-row-meta');
    meta.appendChild(el('span', 'track-row-title', track.title));
    if(!show) meta.appendChild(
      el(
        'span',
        'track-row-sub',
        `${track.artist} • ${displayDate(track.album)}${track.codec ? ` • ${track.codec.toUpperCase()}` : ''}`,
      ),
    );
    playBtn.appendChild(meta);
    playBtn.addEventListener('click', () => playFromList(tracks, idx));
    li.appendChild(playBtn);

    li.appendChild(el('span', 'track-duration', formatTime(track.duration)));

    const actions = el('div', 'track-actions');

    const favBtn = el('button', 'icon-btn small');
    favBtn.type = 'button';
    favBtn.setAttribute('aria-label', `Favorite ${track.title}`);
    favBtn.setAttribute('aria-pressed', track.starred ? 'true' : 'false');
    favBtn.appendChild(createSvgIcon(ICON_HEART));
    favBtn.addEventListener('click', () => toggleFavorite(track, favBtn));
    actions.appendChild(favBtn);

    const queueBtn = el('button', 'icon-btn small');
    queueBtn.type = 'button';
    queueBtn.setAttribute('aria-label', `Add ${track.title} to queue`);
    queueBtn.appendChild(createSvgIcon(ICON_QUEUE_ADD));
    queueBtn.addEventListener('click', () => enqueueTrack(track));
    actions.appendChild(queueBtn);

    const plBtn = el('button', 'icon-btn small');
    plBtn.type = 'button';
    plBtn.setAttribute('aria-label', `Add ${track.title} to playlist`);
    plBtn.appendChild(createSvgIcon(ICON_PL_ADD));
    plBtn.addEventListener('click', () => openAddToPlaylistDialog(track));
    actions.appendChild(plBtn);

    const infoBtn = el('button', 'icon-btn small');
    infoBtn.type = 'button';
    infoBtn.setAttribute('aria-label', `Details for ${track.title}`);
    infoBtn.appendChild(createSvgIcon(ICON_INFO));
    infoBtn.addEventListener('click', () => openTrackDetails(track));
    actions.appendChild(infoBtn);

    if (opts.playlistId && track.entry_id) {
      const remBtn = el('button', 'icon-btn small');
      remBtn.type = 'button';
      remBtn.setAttribute('aria-label', `Remove ${track.title} from playlist`);
      remBtn.appendChild(createSvgIcon(ICON_TRASH));
      remBtn.addEventListener('click', async () => {
        await api(`/api/playlists/${opts.playlistId}/tracks/${track.entry_id}`, {
          method: 'DELETE',
        });
        showToast('Removed from playlist');
        await refreshSidebarData();
        await renderCurrentView();
      });
      actions.appendChild(remBtn);
    }

    const tools=el('div','row-tools');
    tools.style.display='flex';
    tools.append(actions);
    li.append(tools);
    const more=el('button','icon-btn more-options','•••');
    more.type='button';
    more.setAttribute('aria-label','More options for '+track.title);
    more.onclick=()=>{
      const dialog=document.getElementById('song-actions');
      document.getElementById('song-actions-title').textContent=track.title;
      const list=document.getElementById('song-options');
      list.replaceChildren();
      const share=el('button','btn secondary','Share track');
      share.type='button';
      share.onclick=()=>{dialog.close();shareTrack(track)};
      list.append(share);
      if(typeof navigator.share==='function'){
        const copy=el('button','btn secondary','Copy track link');
        copy.type='button';
        copy.onclick=()=>{dialog.close();copyTrackLink(track)};
        list.append(copy);
      }
      for(const [i,btn] of Array.from(actions.children).entries()){
        if(profile?.guest && [0,2,4].includes(i))continue;
        const choice=el('button','btn secondary',[track.starred?'Remove favorite':'Favorite','Add to queue','Add to playlist','Track details','Remove from playlist'][i]);
        choice.onclick=()=>{dialog.close();btn.click()};
        list.append(choice);
      }
      document.getElementById('dismiss-actions').onclick=()=>dialog.close();
      dialog.showModal();
    };
    tools.append(more);
    ul.appendChild(li);
  });

  container.appendChild(ul);
}

function august(t){return t?.artist==="Bobby's Shorts" && (t.album||t.name)==='2026-08-22'}
function november(t){return t?.artist==="Bobby's Shorts" && (t.album||t.name)==='2026-11-28'}
function showCover(t){return november(t)?'./stage-left.jpg':august(t)?shot():null}
function stageArt(cls){
 const img=el('img',cls);img.src='./stage-left.jpg';img.alt='Stage left at Shanty Shack';return img;
}
function shot(i=2){return './aug22/'+i+'.jpg'}
function coverButton(cls){
 const b=el('button','aug-cover '+cls);
 b.type='button';b.setAttribute('aria-label','View 6 photos from Justin’s House');
 const img=el('img');img.src=shot();img.alt='On the balcony';
 b.append(img,el('span','','6 photos'));
 b.onclick=e=>{e.stopPropagation();openGallery()};
 return b;
}
function openGallery(){
 const captions=['Blue hour','On the balcony','Matching shirts','Teal lights','Daylight set','Violet strings'];
 const d=el('dialog','modal modal-wide gallery');
 d.setAttribute('aria-label','Justin’s House · 8/22/26');
 const bar=el('div','gallery-bar'),close=el('button','btn secondary','Close');
 const caption=el('strong');caption.setAttribute('aria-live','polite');
 bar.append(caption,close);close.onclick=()=>d.close();
 const main=el('img','gallery-photo'),rail=el('div','gallery-rail');
 let active=1,start;
 function select(i){
   active=(i+6)%6;main.src=shot(active+1);main.alt=captions[active];
   caption.textContent=(active+1)+' / 6 · '+main.alt;
   [...rail.children].forEach((b,k)=>b.setAttribute('aria-pressed',String(k===active)));
 }
 captions.forEach((title,i)=>{
   const b=el('button'),img=el('img');img.src=shot(i+1);img.alt=title;
   b.append(img);b.onclick=()=>select(i);rail.append(b);
 });
 main.ontouchstart=e=>{start=e.touches[0].clientX};
 main.ontouchend=e=>{const dx=e.changedTouches[0].clientX-start;if(Math.abs(dx)>40)select(active-Math.sign(dx))};
 d.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();select(active+(e.key==='ArrowRight'?1:-1))}};
 d.onclose=()=>d.remove();
 d.append(bar,main,rail);document.body.append(d);select(1);d.showModal();
}

function renderAlbumGrid(container, albums) {
  container.textContent = '';
  if (!albums.length) {
    container.appendChild(el('p', 'muted', 'No albums found.'));
    return;
  }
  const grid = el('div', 'card-grid');
  for (const album of albums) {
    const card = el(august(album)?'div':'button', 'media-card');
    card.type = 'button';
    if(august(album)){
      card.append(coverButton('card-cover'));
      const listen=el('button','aug-listen','8/22/26 · Listen ›');
      listen.type='button';card.append(listen);
     }else if(november(album)){
      card.append(stageArt('card-cover'),el('span','aug-listen','11/28/26 · Listen ›'));
    }else if(album.show_date && !album.artTrackId){

      const tile=el('span','card-cover date-tile');
      tile.append(el('span','',album.artist),el('strong','',displayDate(album.show_date)));
      card.appendChild(tile);
    }else card.appendChild(createArtNode(album.artTrackId, Boolean(album.artTrackId), album.name, 'card-cover'));
    card.appendChild(el('span','card-title',profile?.guest?album.venue:displayDate(album.name)));
    card.appendChild(
      el('span', 'muted small', `${profile?.guest?formatTime(album.totalDuration):album.artist} • ${album.trackCount} track${album.trackCount === 1 ? '' : 's'}`),
    );
    if(album.venue&&!profile?.guest)card.appendChild(el('span','card-venue',venueLine(album)));
    card.addEventListener('click', () => navigate('album', album.name));
    grid.appendChild(card);
  }
  container.appendChild(grid);
}

function renderArtistGrid(container, artists) {
  container.textContent = '';
  if (!artists.length) {
    container.appendChild(el('p', 'muted', 'No artists found.'));
    return;
  }
  const grid = el('div', 'card-grid');
  for (const artist of artists) {
    const card = el('button', 'media-card');
    card.type = 'button';
    card.appendChild(createArtNode(artist.artTrackId, Boolean(artist.artTrackId), artist.name, 'card-cover'));
    card.appendChild(el('span', 'card-title', artist.name));
    card.appendChild(
      el(
        'span',
        'muted small',
        `${artist.albumCount} album${artist.albumCount === 1 ? '' : 's'} • ${artist.trackCount} track${
          artist.trackCount === 1 ? '' : 's'
        }`,
      ),
    );
    card.addEventListener('click', () => navigate('artist', artist.name));
    grid.appendChild(card);
  }
  container.appendChild(grid);
}

function renderPlaylistsPage(container) {
  container.textContent = '';
  const topRow = el('div', 'view-controls');
  topRow.style.marginBottom = '1rem';
  const createBtn = el('button', 'btn primary small', 'New Playlist');
  createBtn.type = 'button';
  createBtn.addEventListener('click', () => openCreatePlaylistDialog());
  topRow.appendChild(createBtn);
  container.appendChild(topRow);

  if (!state.playlists.length) {
    container.appendChild(el('p', 'muted', 'No playlists yet. Create one to get started.'));
    return;
  }

  const grid = el('div', 'card-grid');
  for (const pl of state.playlists) {
    const card = el('div', 'media-card');
    const openBtn = el('button', 'btn ghost full');
    openBtn.type = 'button';
    openBtn.style.justifyContent = 'flex-start';
    openBtn.textContent = pl.name;
    openBtn.addEventListener('click', () => navigate('playlist', pl.id));
    card.appendChild(openBtn);
    card.appendChild(
      el(
        'span',
        'muted small',
        `${pl.trackCount || 0} tracks • ${formatTime(pl.totalDuration || 0)}`,
      ),
    );
    const delBtn = el('button', 'btn ghost small', 'Delete');
    delBtn.type = 'button';
    delBtn.addEventListener('click', async () => {
      await api(`/api/playlists/${pl.id}`, { method: 'DELETE' });
      showToast(`Deleted "${pl.name}"`);
      await refreshSidebarData();
      await renderCurrentView();
    });
    card.appendChild(delBtn);
    grid.appendChild(card);
  }
  container.appendChild(grid);
}

// Playback & Queue
function renderQueue() {
  const targets = [
    document.getElementById('queue-list'),
    document.getElementById('queue-modal-list'),
  ];
  for (const ul of targets) {
    if (!ul) continue;
    ul.textContent = '';
    if (!state.queue.length) {
      ul.appendChild(el('li', 'muted small', 'Queue is empty.'));
      continue;
    }
    state.queue.forEach((track, i) => {
      if(track.set_label && !state.queueShuffled && (track.set_label!==state.queue[i-1]?.set_label || track.album!==state.queue[i-1]?.album))
        ul.appendChild(el('li','queue-section',track.set_label));
      const li = el('li', 'queue-item');
      if (i === state.queueIndex) li.classList.add('active');
      const playBtn = el('button', 'queue-item-btn');
      playBtn.type = 'button';
      playBtn.appendChild(el('span', 'track-row-title', track.title));
      playBtn.appendChild(el('span', 'muted small', `${track.artist} • ${formatTime(track.duration)}`));
      playBtn.addEventListener('click', () => playQueueIndex(i));
      li.appendChild(playBtn);

      const rmBtn = el('button', 'icon-btn small');
      rmBtn.type = 'button';
      rmBtn.setAttribute('aria-label', `Remove ${track.title} from queue`);
      rmBtn.appendChild(createSvgIcon(ICON_TRASH, 16));
      rmBtn.addEventListener('click', () => {
        const removingCurrent=i===state.queueIndex;
        state.queue.splice(i, 1);
        if (i < state.queueIndex) state.queueIndex -= 1;
        else if (i === state.queueIndex) state.queueIndex = Math.min(state.queueIndex, state.queue.length - 1);
        if(removingCurrent && continuous){
          const playing=!audioEl.paused;
          if(state.queue.length)loadAndPlayTrack(state.queue[state.queueIndex],0,playing);
          else {audioEl.pause();audioEl.removeAttribute('src');audioEl.load();continuous=null;state.currentTrack=null;updatePlayerUI(null)}
        }else checkPlaybackOrder();
        renderQueue();
      });
      li.appendChild(rmBtn);
      ul.appendChild(li);
    });
  }
}

function enqueueTrack(track) {
  state.queue.push(track);
  renderQueue();
  showToast(`Added "${track.title}" to queue`);
}

function playFromList(tracks, startIndex, shuffleOverride = false, startSec = null) {
  if (!tracks.length) return;
  state.queueShuffled=shuffleOverride||state.shuffle;
  if (state.queueShuffled) {
    const picked = tracks[startIndex];
    const rest = tracks.filter((_, idx) => idx !== startIndex);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    state.queue = [picked, ...rest];
    state.queueIndex = 0;
  } else {
    state.queue = [...tracks];
    state.queueIndex = startIndex;
  }
  playQueueIndex(state.queueIndex, startSec ?? (tracks[startIndex].set_label ? 0 : null));
}

async function playQueueIndex(index, startSec = 0) {
  const track = state.queue[index];
  if (!track) return;
  state.queueIndex = index;
  await loadAndPlayTrack(track, startSec, true);
}

// Keep one native audio element playing through a show, including while locked.
// All user-facing positions are relative to the current song.
let continuous=null;
let loadingSource=false;
const failedShows=new Set();
function canJoin(track) {
  const part=track?.showStream;
  if(!part || !['192k','320k'].includes(state.quality) || state.repeat==='one' ||
     failedShows.has(part.key+state.quality) || state.queue[state.queueIndex]?.id!==track.id)return false;
  // Only use a continuous file if the rest of it matches the requested queue.
  for(let i=part.index;i<part.count;i++){
    const next=state.queue[state.queueIndex+i-part.index]?.showStream;
    if(next?.key!==part.key || next.index!==i)return false;
  }
  return true;
}
function songLength(){
  return continuous?.duration || (Number.isFinite(audioEl.duration)?audioEl.duration:state.currentTrack?.duration||0);
}
function songTime(){
  return Math.max(0,(audioEl.currentTime||0)-(continuous?.start||0));
}
function seekSong(seconds){
  const length=songLength();
  audioEl.currentTime=(continuous?.start||0)+Math.max(0,Math.min(seconds,length||Infinity));
}
function mediaPosition(){
  if(!navigator.mediaSession?.setPositionState || loadingSource || !songLength())return;
  try {
    navigator.mediaSession.setPositionState({duration:songLength(),playbackRate:audioEl.playbackRate,
      position:Math.min(songLength(),songTime())});
  } catch {}
}
function advanceChapter(){
  if(!continuous || loadingSource || audioEl.seeking)return;
  const now=audioEl.currentTime;
  let i=state.queueIndex;
  // timeupdate can be throttled in the background, so catch up by clock.
  while(i+1<state.queue.length){
    const part=state.queue[i+1].showStream;
    if(part?.key!==continuous.key || part.index!==state.queue[i].showStream.index+1 || now<part.start)break;
    try{localStorage.removeItem(positionKey(state.queue[i].id))}catch{}
    i++;
  }
  if(i===state.queueIndex)return;
  endScrub();
  const track=state.queue[i];
  continuous=track.showStream;
  state.queueIndex=i;
  state.currentTrack=track;
  scrobbledTrackId=null;
  state.bookmarks=[];
  renderBookmarksList();
  updatePlayerUI(track);
  renderQueue();
  highlightActiveTrackRow();
  try{updateMediaSession(track)}catch{}
  loadBookmarksForTrack(track.id).catch(()=>{});
}
function checkPlaybackOrder(){
  if(state.currentTrack && Boolean(continuous)!==canJoin(state.currentTrack)){
    loadAndPlayTrack(state.currentTrack,songTime(),!audioEl.paused);
  }
}

async function loadAndPlayTrack(track, startSec = null, autoplay = true) {
  endScrub();
  const previous=continuous;
  continuous=canJoin(track)?track.showStream:null;
  state.currentTrack = track;
  state.preparingTrackId = track.id;
  scrobbledTrackId = null;

  updatePlayerUI(track, true);
  renderQueue();
  highlightActiveTrackRow();

  // Restore saved position for long recordings if no explicit timestamp given
  let resumeSec = startSec;
  if (resumeSec === null && track.duration > 600) {
    try {
      const saved = Number.parseFloat(localStorage.getItem(positionKey(track.id)) || '0');
      if (Number.isFinite(saved) && saved > 5 && saved < track.duration - 10) {
        resumeSec = saved;
      }
    } catch {
      // ignore
    }
  }

  // Start directly in the tap handler so mobile browsers retain user activation.
  const quality=state.quality;
  const src = mediaUrl('/api/stream/'+(continuous?continuous.key:encodeURIComponent(track.id))+'?quality='+encodeURIComponent(quality)+(continuous?'&continuous=1':''));
  const reuse=continuous && previous?.key===continuous.key && audioEl.readyState>=1 && !audioEl.error &&
    audioEl.src===new URL(src,location.href).href;
  loadingSource=true;
  audioEl.pause();
  state.bookmarks=[];
  renderBookmarksList();
  audioEl.onloadedmetadata=null;
  if(!reuse)audioEl.src=src;
  audioEl.playbackRate=state.speed;
  seekSlider.value='0';
  isSeeking=false;
  setRangeProgress(seekSlider);
  document.getElementById('player-current-time').textContent='0:00';
  audioEl.onloadedmetadata=()=>{
    audioEl.onloadedmetadata=null;
    if(continuous || resumeSec>0)seekSong(Math.min(resumeSec||0,Math.max(0,(track.duration||Infinity)-1)));
    loadingSource=false;
    mediaPosition();
    state.preparingTrackId=null;
    updatePlayerUI(track,false);
  };
  if(reuse)audioEl.onloadedmetadata();
  audioEl.onerror=()=>{
    if(!audioEl.error)return;
    const initial=loadingSource;
    loadingSource=false;
    if(continuous){
      failedShows.add(continuous.key+quality);
      return loadAndPlayTrack(state.currentTrack,initial?resumeSec:songTime(),initial?autoplay:!audioEl.paused);
    }
    state.preparingTrackId=null;
    updatePlayerUI(track,false);
    showToast('Unable to play this track. Check your connection and retry.');
  };
  if(autoplay) playAudio().catch(err=>{
    if(err.name==='NotAllowedError')showToast('Tap Play to start audio.');
  });
  try {updateMediaSession(track)} catch {}
  loadBookmarksForTrack(track.id).catch(()=>{});
}

function highlightActiveTrackRow() {
  for (const row of document.querySelectorAll('.track-row')) {
    row.classList.remove('active');
  }
  if (state.view === 'songs' || state.view === 'favorites' || state.view === 'recent' || state.view === 'album' || state.view === 'artist' || state.view === 'playlist') {
    const rows = document.querySelectorAll('.track-list .track-row');
    state.tracks.forEach((t, idx) => {
      if (t.id === state.currentTrack?.id && rows[idx]) {
        rows[idx].classList.add('active');
      }
    });
  }
}

function updatePlayerUI(track, preparing = false) {
  document.body.classList.toggle('has-track',!!track);
  if(track)resumeButton.hidden=true;
  const titleEl = document.getElementById('player-title');
  const artistEl = document.getElementById('player-artist');
  const thumbEl = document.getElementById('player-thumb');
  const favBtn = document.getElementById('btn-player-fav');

  titleEl.textContent = track ? track.title : 'Nothing playing';
  artistEl.textContent = preparing
    ? 'Preparing stream...'
    : track
      ? [track.set_label,track.artist,displayDate(track.album)].filter(Boolean).join(' • ')
      : 'Select a track to stream';

  thumbEl.textContent = '';
  if (track) {
    const art = createArtNode(track.id, track.has_art, track.title);
    if(showCover(track)){const img=el('img');img.src=showCover(track);img.alt='';thumbEl.append(img)}else while (art.firstChild) thumbEl.appendChild(art.firstChild);
    favBtn.setAttribute('aria-pressed', track.starred ? 'true' : 'false');
    document.getElementById('player-duration').textContent = formatTime(track.duration);
  }

  // Update Now Playing modal if open or tracked
  const npTitle = document.getElementById('np-track-title');
  const npSub = document.getElementById('np-track-sub');
  const npTech = document.getElementById('np-track-tech');
  const npArt = document.getElementById('np-art');
  const npFav = document.getElementById('np-btn-fav');
  const npDl = document.getElementById('np-btn-download');

  if (track) {
    npTitle.textContent = track.title;
    npSub.textContent = `${track.artist} • ${displayDate(track.album)}${track.year && !track.show_date ? ` (${track.year})` : ''}`;
    if(track.venue)npSub.appendChild(el('span','venue-line',venueLine(track)));
    document.querySelector('#np-info-videos')?.remove();
    const links=videoLinks(track);
    links.id='np-info-videos';
    if(links.childElementCount)npTech.after(links);
    npTech.textContent = continuous ? 'Gapless • AAC • '+(new URL(audioEl.src||location.href).searchParams.get('quality')||state.quality) : `${track.codec?.toUpperCase() || 'AUDIO'} • ${Math.round((track.sample_rate || 0) / 1000)} kHz • ${formatBytes(track.size)}`;
    npArt.textContent = '';
    const bigArt = createArtNode(track.id, track.has_art, track.title, 'np-art');
    if(november(track))npArt.append(stageArt('playing-shot'));else if(august(track))npArt.append(coverButton('playing-shot'));else while (bigArt.firstChild) npArt.appendChild(bigArt.firstChild);
    npFav.setAttribute('aria-pressed', track.starred ? 'true' : 'false');
    npFav.textContent = track.starred ? 'Favorited' : 'Favorite';
    const picker = document.getElementById('np-download-quality');
    picker.onchange = () => {
      npDl.href = mediaUrl(`/api/download/${encodeURIComponent(track.id)}?quality=${picker.value}`);
    };
    picker.onchange();
    document.getElementById('np-quality').value = state.quality;
    document.getElementById('np-speed').value = String(state.speed);
  }
}

function updatePlayButtonIcon() {
  const playing = !audioEl.paused && !audioEl.ended;
  document.getElementById('np-btn-play').textContent=playing?'Pause':'Play';
  document.getElementById('icon-play').toggleAttribute('hidden',playing);
  document.getElementById('icon-pause').toggleAttribute('hidden',!playing);
  const playBtn = document.getElementById('btn-play-pause');
  playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
}

function playAudio(){
  // Tell iOS this is long-form music when the listener actually presses Play.
  try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
  return audioEl.play();
}
function syncSession(){
  if(!navigator.mediaSession)return;
  try{navigator.mediaSession.playbackState=audioEl.ended?'none':audioEl.paused?'paused':'playing'}catch{}
  mediaPosition();
}
for(const event of ['playing','pause','ended'])audioEl.addEventListener(event,syncSession);
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden){advanceChapter();syncSession();updatePlayButtonIcon()}
});
function action(name,handler){
  try{navigator.mediaSession.setActionHandler(name,handler)}catch{}
}
function updateMediaSession(track) {
  if (!('mediaSession' in navigator)) return;
  const artwork = showCover(track)?[{src:new URL(showCover(track),location.href).href,type:'image/jpeg'}]:track.has_art
    ? [
        {
          src: new URL(mediaUrl(`/api/art/${encodeURIComponent(track.id)}`), location.origin).toString(),
          sizes: '512x512',
          type: 'image/jpeg',
        },
      ]
    : [{src:new URL('./rocket-512.png',location.href).href,type:'image/png',sizes:'512x512'}];
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.artist,
    album: displayDate(track.album),
    artwork,
  });
  action('play', () => playAudio().catch(() => {}));
  action('pause', () => audioEl.pause());
  action('previoustrack', () => playPrevious());
  action('nexttrack', () => playNext());
  action('seekbackward', (details) => {
    seekBy(-(details.seekOffset || 15));
  });
  action('seekforward', (details) => {
    seekBy(details.seekOffset || 15);
  });
  action('seekto', (details) => {
    if (Number.isFinite(details.seekTime)) {
      seekSong(details.seekTime);
    }
  });
}

function seekBy(deltaSec) {
  if (!audioEl.src) return;
  const duration = songLength();
  seekSong(Math.max(0, Math.min(duration, songTime() + deltaSec)));
}

function togglePlayPause() {
  if (!audioEl.src) {
    if (state.tracks.length) {
      playFromList(state.tracks, 0);
    }
    return;
  }
  if (audioEl.paused) {
    playAudio().catch(() => {});
  } else {
    audioEl.pause();
  }
}

function playNext() {
  if (!state.queue.length) return;
  if (state.repeat === 'one') {
    seekSong(0);
    playAudio().catch(() => {});
    return;
  }
  let nextIdx = state.queueIndex + 1;
  if (nextIdx >= state.queue.length) {
    if (state.repeat === 'all') nextIdx = 0;
    else return;
  }
  playQueueIndex(nextIdx);
}

function playPrevious() {
  if (!state.queue.length) return;
  if (songTime() > 4) {
    seekSong(0);
    return;
  }
  let prevIdx = state.queueIndex - 1;
  if (prevIdx < 0) {
    prevIdx = state.repeat === 'all' ? state.queue.length - 1 : 0;
  }
  playQueueIndex(prevIdx);
}

async function toggleFavorite(track, btnEl = null) {
  const res = await api(`/api/tracks/${encodeURIComponent(track.id)}/star`, {
    method: 'POST',
    body: JSON.stringify({ starred: !track.starred }),
  });
  track.starred = res.starred ? 1 : 0;
  if (state.currentTrack?.id === track.id) {
    state.currentTrack.starred = track.starred;
    updatePlayerUI(state.currentTrack, false);
  }
  if (btnEl) btnEl.setAttribute('aria-pressed', track.starred ? 'true' : 'false');
  showToast(track.starred ? 'Added to Favorites' : 'Removed from Favorites');
  if (state.view === 'favorites') await renderCurrentView();
}

function trackLink(track, seconds = 0) {
  const url = new URL('./', location.href);
  url.searchParams.set('track', track.id);
  if (seconds > 0) url.searchParams.set('t', String(seconds));
  return url.href;
}

async function shareTrack(track) {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: [track.title, track.artist, displayDate(track.album)].filter(Boolean).join(' • '),
        url: trackLink(track),
      });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  await copyTrackLink(track);
}

async function copyTrackLink(track, seconds = 0) {
  const url = trackLink(track, seconds);
  try {
    await navigator.clipboard.writeText(url);
    showToast(seconds ? 'Copied share link (' + formatTime(seconds) + ')' : 'Track link copied');
  } catch {
    window.prompt('Copy track link', url);
  }
}

function copyShareLink() {
  if (state.currentTrack) return copyTrackLink(state.currentTrack, Math.floor(songTime()));
}

// Bookmarks
async function loadBookmarksForTrack(trackId) {
  const { bookmarks } = await api(`/api/tracks/${encodeURIComponent(trackId)}/bookmarks`);
  if(state.currentTrack?.id!==trackId)return;
  state.bookmarks = bookmarks || [];
  renderBookmarksList();
}

function renderBookmarksList() {
  const ul = document.getElementById('bookmark-list');
  ul.textContent = '';
  if (!state.bookmarks.length) {
    ul.appendChild(el('li', 'muted small', 'No timestamps saved for this recording yet.'));
    return;
  }
  for (const bm of state.bookmarks) {
    const li = el('li', 'bookmark-item');
    const jumpBtn = el('button', 'bookmark-jump');
    jumpBtn.type = 'button';
    jumpBtn.appendChild(el('span', 'bookmark-time', formatTime(bm.position_sec)));
    jumpBtn.appendChild(el('span', '', bm.label));
    jumpBtn.addEventListener('click', () => {
      if (state.currentTrack) {
        seekSong(bm.position_sec);
        if (audioEl.paused) playAudio().catch(() => {});
      }
    });
    li.appendChild(jumpBtn);

    const delBtn = el('button', 'icon-btn small');
    delBtn.type = 'button';
    delBtn.setAttribute('aria-label', `Delete timestamp ${bm.label}`);
    delBtn.appendChild(createSvgIcon(ICON_TRASH, 16));
    delBtn.addEventListener('click', async () => {
      await api(`/api/bookmarks/${encodeURIComponent(bm.id)}`, { method: 'DELETE' });
      state.bookmarks = state.bookmarks.filter((x) => x.id !== bm.id);
      renderBookmarksList();
    });
    li.appendChild(delBtn);
    ul.appendChild(li);
  }
}

// Dialog helpers
async function openTrackDetails(track) {
  if (state.currentTrack?.id !== track.id) {
    const index=state.tracks.findIndex(t=>t.id===track.id);
    state.queue=index<0?[track]:[...state.tracks];
    state.queueIndex=Math.max(0,index);
    state.queueShuffled=false;
    await loadAndPlayTrack(track, null, false);
  }
  document.getElementById('now-playing-dialog').showModal();
}

function openCreatePlaylistDialog() {
  document.getElementById('pl-name-input').value = '';
  document.getElementById('pl-desc-input').value = '';
  document.getElementById('playlist-dialog').showModal();
}

async function openAddToPlaylistDialog(track) {
  state.addPlaylistTrackId = track.id;
  await refreshSidebarData();
  const container = document.getElementById('add-pl-list');
  container.textContent = '';
  if (!state.playlists.length) {
    const p = el('p', 'muted small', 'Create a playlist first.');
    container.appendChild(p);
  } else {
    for (const pl of state.playlists) {
      const btn = el('button', 'btn secondary full', `${pl.name} (${pl.trackCount || 0})`);
      btn.type = 'button';
      btn.addEventListener('click', async () => {
        await api(`/api/playlists/${pl.id}/tracks`, {
          method: 'POST',
          body: JSON.stringify({ trackId: state.addPlaylistTrackId }),
        });
        document.getElementById('add-to-pl-dialog').close();
        showToast(`Added to "${pl.name}"`);
        await refreshSidebarData();
      });
      container.appendChild(btn);
    }
  }
  document.getElementById('add-to-pl-dialog').showModal();
}

function openEditTrackDialog(track) {
  state.editingTrack = track;
  document.getElementById('edit-title').value = track.title || '';
  document.getElementById('edit-artist').value = track.artist || '';
  document.getElementById('edit-album').value = track.album || '';
  document.getElementById('edit-track-num').value = track.track_num || '';
  document.getElementById('edit-year').value = track.year || '';
  document.getElementById('edit-genre').value = track.genre || '';
  document.getElementById('edit-track-dialog').showModal();
}

function updateQueuePanelLayout() {
  const workspace = document.querySelector('.workspace');
  const panel = document.getElementById('queue-panel');
  const btn = document.getElementById('btn-toggle-queue');
  panel.hidden = !state.queueVisible;
  workspace.classList.toggle('with-queue', state.queueVisible);
  btn.setAttribute('aria-pressed', state.queueVisible ? 'true' : 'false');
}

async function handleDeepLink() {
  const params = new URLSearchParams(location.search);
  const trackId = params.get('track');
  const tSec = Number.parseFloat(params.get('t') || '0');
  if(!trackId && params.get('album')){
    await navigate('album',params.get('album'));
    return;
  }
  if (!trackId) return;
  try {
    const { track } = await api(`/api/tracks/${encodeURIComponent(trackId)}`);
    if (track) {
      state.queue = [track];
      state.queueIndex = 0;
      renderQueue();
      await loadAndPlayTrack(track, Number.isFinite(tSec) && tSec > 0 ? tSec : 0, false);
      document.getElementById('now-playing-dialog').showModal();
    }
  } catch {
    if (profile?.guest) {
      openLogin('login');
      showToast('Sign in to try opening this track.');
    } else {
      showToast('This track is unavailable.');
    }
  }
}

let registrationFull=false;
function openLogin(mode){
  showAuthGate();
  document.querySelector('[data-mode="'+mode+'"]').click();
}
async function bootApp() {
  updateNavActive();
  showAppShell();
  updateQueuePanelLayout();
  document.getElementById('btn-shuffle').setAttribute('aria-pressed', String(state.shuffle));
  document.getElementById('btn-repeat').setAttribute('aria-pressed', String(state.repeat !== 'off'));
  document.getElementById('settings-quality').value = state.quality;

  await Promise.all([refreshSidebarData(),renderCurrentView()]);
  await handleDeepLink();
  launch.hidden=true;
  offerResume();
}

// Keep the native range for keyboard and assistive technology. Pointer
// previews stay in seconds, so fine seeks aren't rounded to slider steps.
let scrub = null;
const lens = document.getElementById('seek-lens');
const clock = document.getElementById('player-current-time');
function previewSeek(seconds, duration) {
  seekSlider.value = String(1000 * seconds / duration);
  setRangeProgress(seekSlider);
  clock.textContent = formatTime(seconds);
  seekSlider.setAttribute('aria-valuetext', formatTime(seconds) + ' of ' + formatTime(duration));
}
function drawLens(s) {
  const x = s.left + s.width * s.seconds / s.duration;
  const center = Math.max(111, Math.min(innerWidth - 111, x));
  lens.style.left = center + 'px';
  lens.style.top = s.y + 'px';
  lens.style.setProperty('--offset', (x - center) + 'px');
  const tenths = Math.round(s.seconds * 10);
  lens.querySelector('strong').textContent = formatTime(tenths / 10) + '.' + tenths % 10;
  // Move the graduated scale under a fixed needle. One division maps
  // to a round time interval, even for unusually short or long songs.
  const px = s.width * 12 / s.duration;
  const unit = [0.05,0.1,0.25,0.5,1,2,5,10,30,60].find(v=>v*px >= 5) || 120;
  const step = px * unit;
  const ruler = lens.querySelector('i');
  ruler.style.setProperty('--step',step+'px');
  ruler.style.backgroundPositionX = (96 - (s.seconds % (5*unit)) * px) + 'px';
  ruler.style.clipPath = 'inset(0 '+Math.max(0,96-(s.duration-s.seconds)*px)+'px 0 '+Math.max(0,96-s.seconds*px)+'px)';
}
function armLens(s) {
  clearTimeout(s.timer);
  s.anchor = s.x;
  s.timer = setTimeout(()=>{
    if(scrub !== s) return;
    s.fine = true;
    s.x = s.lastX;
    drawLens(s);
    lens.classList.add('raised');
  }, 420);
}
function moveScrub(e) {
  const s = scrub;
  if(!s || e.pointerId !== s.id || e.clientX === s.x) return;
  s.lastX = e.clientX;
  // Ignore fingertip drift while a stationary press is settling.
  if(!s.fine && e.pointerType==='touch' && Math.abs(s.x-e.clientX)<4) return;
  const dx = e.clientX - s.x;
  s.x = e.clientX;
  if(!s.fine && Math.abs(s.x - s.anchor) > 5) armLens(s);
  const delta = dx * s.duration / s.width / (s.fine ? 12 : 1);
  s.seconds = Math.max(0, Math.min(s.duration, s.seconds + delta));
  previewSeek(s.seconds,s.duration);
  if(s.fine) drawLens(s);
}
function endScrub(commit=false) {
  const s = scrub;
  if(!s) return;
  scrub = null;
  clearTimeout(s.timer);
  isSeeking = false;
  lens.classList.remove('raised');
  if(seekSlider.hasPointerCapture(s.id)) seekSlider.releasePointerCapture(s.id);
  if(commit && s.track === state.currentTrack) seekSong(s.seconds);
  previewSeek(commit ? s.seconds : songTime(),s.duration);
}
function bindScrub() {
  seekSlider.addEventListener('pointerdown',e=>{
    if(e.button!==0 || !e.isPrimary || scrub) return;
    const duration = songLength();
    if(!state.currentTrack || !duration || loadingSource) return;
    e.preventDefault();
    seekSlider.setPointerCapture(e.pointerId);
    const box = seekSlider.getBoundingClientRect();
    const left = box.left + 8, width = Math.max(1,box.width-16);
    const current = Math.min(duration,songTime());
    const near = Math.abs(e.clientX - left - width*current/duration) <= 10;
    const seconds = near ? current : Math.max(0,Math.min(1,(e.clientX-left)/width))*duration;
    scrub = {id:e.pointerId,track:state.currentTrack,lastX:e.clientX,x:e.clientX,y:box.top+box.height/2,
      left,width,seconds,duration,fine:false};
    isSeeking = true;
    previewSeek(seconds,duration);
    armLens(scrub);
  });
  seekSlider.addEventListener('pointermove',moveScrub);
  seekSlider.addEventListener('pointerup',e=>{
    if(e.pointerId!==scrub?.id) return;
    moveScrub(e);
    endScrub(true);
  });
  for(const type of ['pointercancel','lostpointercapture']){
    seekSlider.addEventListener(type,e=>{if(e.pointerId===scrub?.id)endScrub()});
  }
  seekSlider.addEventListener('contextmenu',e=>e.preventDefault());
  for(const type of ['blur','resize','pagehide']) window.addEventListener(type,()=>endScrub());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)endScrub()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')endScrub()});
  seekSlider.addEventListener('input',()=>{
    if(scrub) return previewSeek(scrub.seconds,scrub.duration);
    if(songLength()) previewSeek(Number(seekSlider.value)*songLength()/1000,songLength());
  });
  seekSlider.addEventListener('change',()=>{
    if(!scrub) seekSong(Number(seekSlider.value)*songLength()/1000);
  });
}

function bindEvents() {
  document.getElementById('guest-login').onclick=()=>openLogin('login');
  document.getElementById('back-guest').onclick=()=>{if(profile?.guest)showAppShell();else location.reload()};
  let mode='login';
  const username=document.getElementById('username');
  const password=document.getElementById('passcode-input');
  for(const btn of document.querySelectorAll('[data-mode]')){
    btn.onclick=()=>{
      mode=btn.dataset.mode;
      const register=mode==='register';
      const manager=mode==='manager';
      username.disabled=manager;
      document.getElementById('username-field').hidden=manager;
      document.getElementById('username-help').hidden=!register;
      document.getElementById('passcode-hint').hidden=!register;
      document.getElementById('passcode-error').hidden=true;
      document.getElementById('password-label').textContent=manager?'Library passcode':'Password';
      password.value='';
      password.minLength=register?8:1;
      password.autocomplete=register?'new-password':'current-password';
      document.getElementById('login-submit').textContent=manager?'Open library':register?'Create account and listen':'Sign in';
      for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b===btn));
      (manager?password:username).focus();
    };
  }
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('passcode-error');
    const input = document.getElementById('passcode-input');
    const submitBtn = document.getElementById('login-submit');
    errEl.hidden = true;
    submitBtn.disabled = true;
    try {
      const loginRes = await api(mode==='register'?'/api/auth/register':'/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(mode==='manager'?{passcode:input.value.trim()}:{username:username.value.trim(),password:input.value}),
      });
      if(profile?.guest){
        audioEl.pause();audioEl.removeAttribute('src');audioEl.load();
        continuous=null;loadingSource=false;state.queue=[];state.currentTrack=null;state.queueIndex=-1;renderQueue();updatePlayerUI(null);
        state.view='albums';state.viewParam=null;state.search='';document.getElementById('search-input').value='';
      }
      setProfile(loginRes.user);
      if (loginRes.token) setAuthToken(loginRes.token);
      input.value = '';
      await bootApp();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      submitBtn.disabled = false;
    }
  });

  // Navigation buttons
  for (const btn of document.querySelectorAll('[data-view]')) {
    btn.addEventListener('click', () => {
      const drawer = document.getElementById('nav-drawer-dialog');
      if (drawer.open) drawer.close();
      navigate(btn.dataset.view);
    });
  }

  document.getElementById('brand-home').addEventListener('click', (e) => {
    e.preventDefault();
    navigate('songs');
  });

  document.getElementById('btn-nav-drawer').addEventListener('click', () => {
    document.getElementById('nav-drawer-dialog').showModal();
  });

  // Search & sort
  let searchTimer = null;
  document.getElementById('search-input').addEventListener('input', (e) => {
    state.search = e.target.value;
    if(['artist','album','playlist'].includes(state.view)){state.view='songs';state.viewParam=null;updateNavActive()}
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      renderCurrentView();
    }, 180);
  });

  document.getElementById('sort-select').addEventListener('change', (e) => {
    state.sort = e.target.value;
    renderCurrentView();
  });

  document.getElementById('btn-play-all').addEventListener('click', () => {
    if (state.tracks.length) playFromList(state.tracks, 0, false);
  });

  document.getElementById('btn-shuffle-all').addEventListener('click', () => {
    if (state.tracks.length) {
      const idx = Math.floor(Math.random() * state.tracks.length);
      playFromList(state.tracks, idx, true);
    }
  });

  // Topbar actions
  document.getElementById('btn-scan').addEventListener('click', async () => {
    showToast('Scanning library…');
    const res = await api('/api/library/scan', { method: 'POST' });
    await refreshSidebarData();
    await renderCurrentView();
    showToast(`Scan complete: ${res.totalTracks} tracks`);
  });

  document.getElementById('btn-toggle-queue').addEventListener('click', () => {
    if (window.matchMedia('(max-width: 820px), (pointer: coarse) and (max-height: 520px)').matches) {
      renderQueue();
      document.getElementById('queue-dialog').showModal();
    } else {
      state.queueVisible = !state.queueVisible;
      savePrefs();
      updateQueuePanelLayout();
    }
  });

  document.getElementById('btn-settings').addEventListener('click', () => {
    const statsEl = document.getElementById('settings-stats');
    if (state.stats) {
      statsEl.textContent = `${state.stats.tracks} tracks • ${state.stats.albums} albums • ${state.stats.artists} artists • ${formatBytes(
        state.stats.totalSize,
      )}`;
    }
    document.getElementById('settings-dialog').showModal();
  });

  // Player controls
  document.getElementById('btn-play-pause').addEventListener('click', togglePlayPause);
  document.getElementById('btn-prev').addEventListener('click', playPrevious);
  document.getElementById('btn-next').addEventListener('click', playNext);
  document.getElementById('btn-back-15').addEventListener('click', () => seekBy(-15));
  document.getElementById('btn-fwd-15').addEventListener('click', () => seekBy(15));

  document.getElementById('btn-shuffle').addEventListener('click', (e) => {
    state.shuffle = !state.shuffle;
    e.currentTarget.setAttribute('aria-pressed', String(state.shuffle));
    savePrefs();
    showToast(state.shuffle ? 'Shuffle on' : 'Shuffle off');
  });

  document.getElementById('btn-repeat').addEventListener('click', (e) => {
    const order = ['off', 'all', 'one'];
    state.repeat = order[(order.indexOf(state.repeat) + 1) % order.length];
    checkPlaybackOrder();
    e.currentTarget.setAttribute('aria-pressed', String(state.repeat !== 'off'));
    e.currentTarget.setAttribute('aria-label', `Repeat mode: ${state.repeat}`);
    savePrefs();
    showToast(`Repeat: ${state.repeat}`);
  });

  document.getElementById('btn-player-fav').addEventListener('click', () => {
    if (state.currentTrack) toggleFavorite(state.currentTrack);
  });
  document.getElementById('btn-player-share').addEventListener('click', copyShareLink);

  document.getElementById('btn-open-now-playing').addEventListener('click', () => {
    if (!state.currentTrack) return;
    document.getElementById('now-playing-dialog').showModal();
  });

  volumeSlider.addEventListener('input', (e) => {
    audioEl.volume = Number(e.target.value);
    setRangeProgress(e.target);
  });

  bindScrub();

  // Audio events
  audioEl.addEventListener('play', updatePlayButtonIcon);
  audioEl.addEventListener('pause', updatePlayButtonIcon);
  audioEl.addEventListener('seeked',()=>{advanceChapter();mediaPosition()});
  audioEl.addEventListener('ratechange',mediaPosition);
  audioEl.addEventListener('ended', () => {
    if(loadingSource)return;
    advanceChapter();
    if (state.currentTrack) {
      try {
        localStorage.removeItem(positionKey(state.currentTrack.id));
      } catch {}
    }
    playNext();
  });

  audioEl.addEventListener('timeupdate', () => {
    if(loadingSource)return;
    advanceChapter();
    mediaPosition();
    checkpoint();
    const cur = songTime();
    const dur = songLength();

    if (!isSeeking && dur > 0) {
      previewSeek(cur,dur);
    }

    if (state.currentTrack && state.currentTrack.duration > 600 && Math.floor(cur) % 5 === 0) {
      try {
        localStorage.setItem(positionKey(state.currentTrack.id), String(Math.floor(cur)));
      } catch {}
    }

    if (
      state.currentTrack &&
      !profile?.guest && scrobbledTrackId !== state.currentTrack.id &&
      (cur >= 30 || (dur > 0 && cur / dur >= 0.5))
    ) {
      scrobbledTrackId = state.currentTrack.id;
      api(`/api/tracks/${encodeURIComponent(state.currentTrack.id)}/scrobble`, {
        method: 'POST',
      }).catch(() => {});
    }
  });

  // Now Playing modal controls
  document.getElementById('np-btn-play').addEventListener('click', togglePlayPause);
  document.getElementById('np-btn-back15').addEventListener('click', () => seekBy(-15));
  document.getElementById('np-btn-fwd15').addEventListener('click', () => seekBy(15));
  document.getElementById('np-btn-fav').addEventListener('click', () => {
    if (state.currentTrack) toggleFavorite(state.currentTrack);
  });
  document.getElementById('np-btn-share').addEventListener('click', copyShareLink);
  document.getElementById('np-btn-add-pl').addEventListener('click', () => {
    if (state.currentTrack) openAddToPlaylistDialog(state.currentTrack);
  });
  document.getElementById('np-btn-edit').addEventListener('click', () => {
    if (state.currentTrack) openEditTrackDialog(state.currentTrack);
  });
  document.getElementById('np-btn-open-queue').addEventListener('click', () => {
    renderQueue();
    document.getElementById('queue-dialog').showModal();
  });

  document.getElementById('np-speed').addEventListener('change', (e) => {
    state.speed = Number(e.target.value) || 1;
    audioEl.playbackRate = state.speed;
  });

  document.getElementById('np-quality').addEventListener('change', async (e) => {
    state.quality = e.target.value;
    document.getElementById('settings-quality').value = state.quality;
    savePrefs();
    if (state.currentTrack) {
      const pos = songTime();
      const wasPlaying = !audioEl.paused;
      await loadAndPlayTrack(state.currentTrack, pos, wasPlaying);
    }
  });

  // Bookmark form
  document.getElementById('bookmark-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.currentTrack) return;
    const input = document.getElementById('bookmark-label');
    const label = input.value.trim();
    if (!label) return;
    const positionSec = Math.floor(songTime());
    const { bookmark } = await api(
      `/api/tracks/${encodeURIComponent(state.currentTrack.id)}/bookmarks`,
      {
        method: 'POST',
        body: JSON.stringify({ positionSec, label }),
      },
    );
    input.value = '';
    state.bookmarks.push(bookmark);
    state.bookmarks.sort((a, b) => a.position_sec - b.position_sec);
    renderBookmarksList();
    showToast(`Saved timestamp at ${formatTime(positionSec)}`);
  });

  // Playlists
  document.getElementById('btn-new-playlist').addEventListener('click', openCreatePlaylistDialog);
  document.getElementById('playlist-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('pl-name-input').value.trim();
    const description = document.getElementById('pl-desc-input').value.trim();
    if (!name) return;
    await api('/api/playlists', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    });
    document.getElementById('playlist-dialog').close();
    await refreshSidebarData();
    if (state.view === 'playlists') await renderCurrentView();
    showToast(`Created "${name}"`);
  });

  // Edit metadata
  document.getElementById('edit-track-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.editingTrack) return;
    const body = {
      title: document.getElementById('edit-title').value.trim(),
      artist: document.getElementById('edit-artist').value.trim(),
      album: document.getElementById('edit-album').value.trim(),
      track_num: document.getElementById('edit-track-num').value || null,
      year: document.getElementById('edit-year').value || null,
      genre: document.getElementById('edit-genre').value.trim(),
    };
    const { track } = await api(`/api/tracks/${encodeURIComponent(state.editingTrack.id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    if (state.currentTrack?.id === track.id) {
      state.currentTrack = track;
      updatePlayerUI(track, false);
    }
    document.getElementById('edit-track-dialog').close();
    await refreshSidebarData();
    await renderCurrentView();
    showToast('Track metadata updated');
  });

  // Queue clear
  const clearQueue = () => {
    state.queue = state.currentTrack ? [state.currentTrack] : [];
    state.queueIndex = state.currentTrack ? 0 : -1;
    checkPlaybackOrder();
    renderQueue();
  };
  document.getElementById('btn-clear-queue').addEventListener('click', clearQueue);
  document.getElementById('btn-clear-queue-modal').addEventListener('click', clearQueue);

  // Settings
  document.getElementById('settings-quality').addEventListener('change', (e) => {
    state.quality = e.target.value;
    savePrefs();
    showToast(`Quality set to ${state.quality}`);
  });
  document.getElementById('settings-theme').addEventListener('change', (e) => {
    applyTheme(e.target.value);
    savePrefs();
  });
  document.getElementById('settings-rescan').addEventListener('click', async () => {
    document.getElementById('settings-dialog').close();
    const res = await api('/api/library/scan', { method: 'POST' });
    await refreshSidebarData();
    await renderCurrentView();
    showToast(`Scan complete: ${res.totalTracks} tracks`);
  });
  document.getElementById('settings-logout').addEventListener('click', async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout error when clearing local session
    }
    audioEl.pause();
    try{localStorage.removeItem(positionKey('resume'))}catch{}
    state.currentTrack=null;
    setAuthToken(null);
    document.getElementById('settings-dialog').close();
    location.replace(location.pathname);
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (!state.authenticated) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (document.querySelector('dialog[open]')) return;

    if (e.key === ' ') {
      e.preventDefault();
      togglePlayPause();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      seekBy(-15);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      seekBy(15);
    } else if (e.key === '/') {
      e.preventDefault();
      document.getElementById('search-input').focus();
    }
  });
}

async function init() {
  loadPrefs();
  applyTheme(state.theme);
  setupDialogLightDismissFallbacks();
  bindEvents();
  setRangeProgress(seekSlider);
  setRangeProgress(volumeSlider);

  const timeout=setTimeout(()=>{if(!launch.hidden){
    document.getElementById('launch-note').textContent='Still connecting to the music server…';
    retry.hidden=false;
  }},8500);
  try {
    const auth = await api('/api/auth/status');
    registrationFull=!!auth.registrationFull;
    document.querySelector('[data-mode=register]').disabled=registrationFull;
    document.getElementById('registration-full').hidden=!registrationFull;
    if (auth.authenticated) {
      setProfile(auth.user);
      await bootApp();
    } else {
      setAuthToken(null);
      setProfile({guest:true,id:'guest'});
      state.view='albums';
      await bootApp();
    }
  } catch {
    document.getElementById('launch-note').textContent=navigator.onLine
      ? 'The music server is unavailable. Try connecting again.'
      : 'You’re offline. Reconnect to stream music.';
    retry.hidden=false;
  } finally {clearTimeout(timeout)}
}

init();

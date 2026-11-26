import { SlotMachine, ticketMeta, fmtRuntime, sizedImage } from './reels.js';
import { TicketDraw } from './draw.js';
import { icon } from './icons.js';
import { sound } from './effects.js';
import { parseRequest, EXAMPLES } from './parser.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false && kid !== '') n.append(kid);
  return n;
};
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};

/** Replace <span data-icon="name"> placeholders with SVG icons. */
function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((s) => s.replaceWith(icon(s.dataset.icon, { size: Number(s.dataset.size) || 18, className: s.className })));
}

/* ======================= API ======================= */

async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && state.me && !path.startsWith('/api/jellyfin/login') && !path.startsWith('/api/plex/manual')) {
    state.me = null;
    showLogin(data.error || 'Please sign in again.');
    throw new Error(data.error || 'Signed out');
  }
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

let toastTimer;
function toast(msg, ms = 3500) {
  const t = $('#toast');
  t.hidden = true;
  t.textContent = msg;
  requestAnimationFrame(() => (t.hidden = false));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

/* ======================= STATE ======================= */

const DEFAULT_FILTERS = () => ({
  libraries: [],
  type: 'any',
  themes: [],
  genres: [],
  genreMode: 'any',
  yearFrom: null,
  yearTo: null,
  unwatched: false,
  minRating: 0,
  maxRuntime: 0,
});

const state = {
  me: null,
  themes: [],
  libraries: [],
  filters: DEFAULT_FILTERS(),
  facets: { genres: [], minYear: null, maxYear: null },
  knownGenres: new Set(),
  pool: [],
  count: 0,
  total: 0,
  exclude: new Set(),
  showAllGenres: false,
  showAllThemes: false,
  busy: false,
  current: null, // item shown in the pick panel
  currentReel: -1,
};

/* ======================= SIGN IN ======================= */

let usePresetServer = null; // set up in setupLogin
let siteConfig = { jellyfin: { preset: false, locked: false } };

function showLogin(error) {
  $('#app-view').hidden = true;
  $('#login-view').hidden = false;
  const lastUrl = store.get('mp_jf_url', '');
  if (lastUrl && !$('#jf-url').value) $('#jf-url').value = lastUrl;
  selectTab(store.get('mp_tab', 'jellyfin'));
  setLoginError(error);
  if (siteConfig.jellyfin.preset && usePresetServer) usePresetServer(siteConfig.jellyfin);
}

function setLoginError(msg) {
  const e = $('#login-error');
  e.textContent = msg || '';
  e.hidden = !msg;
}

function selectTab(name) {
  $$('.tab').forEach((t) => {
    const on = t.dataset.tab === name;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', on);
  });
  $$('.tab-panel').forEach((p) => (p.hidden = p.dataset.panel !== name));
  store.set('mp_tab', name);
  setLoginError();
}

async function withButton(btn, fn) {
  const label = [...btn.childNodes];
  btn.disabled = true;
  btn.textContent = 'Working…';
  try {
    return await fn();
  } catch (e) {
    setLoginError(e.message);
  } finally {
    btn.disabled = false;
    btn.replaceChildren(...label);
  }
}

function setupLogin() {
  $$('.tab').forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.tab)));

  // ---- Jellyfin ----
  let jfUrl = null;
  let qcTimer = null;
  const stopQc = () => {
    clearInterval(qcTimer);
    qcTimer = null;
    $('#jf-qc').hidden = true;
  };

  const showServer = (info) => {
    jfUrl = info.url;
    if (info.url) store.set('mp_jf_url', info.url);
    $('#jf-server-name').textContent = info.serverName;
    $('#jf-server-meta').textContent = info.url ? `${info.url} · Jellyfin ${info.version}` : `Jellyfin ${info.version}`;
    $('#jf-qc-wrap').hidden = !info.quickConnect;
    $('#jf-server-form').hidden = true;
    $('#jf-auth').hidden = false;
  };

  $('#jf-server-form').addEventListener('submit', (e) => {
    e.preventDefault();
    setLoginError();
    withButton($('#jf-server-form button'), async () => {
      showServer(await api('/api/jellyfin/probe', { method: 'POST', body: { url: $('#jf-url').value } }));
      $('#jf-user').focus();
    });
  });

  // The host set a Jellyfin server in .env: skip the address step (the address itself stays on the server).
  usePresetServer = async ({ locked }) => {
    $('#jf-change').hidden = locked;
    try {
      showServer(await api('/api/jellyfin/probe', { method: 'POST', body: { url: '' } }));
    } catch (e) {
      setLoginError(`Couldn't reach this site's Jellyfin server. ${e.message}`);
    }
  };

  $('#jf-change').addEventListener('click', () => {
    stopQc();
    $('#jf-auth').hidden = true;
    $('#jf-server-form').hidden = false;
    $('#jf-url').focus();
  });

  $('#jf-login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    setLoginError();
    withButton($('#jf-login-form button'), async () => {
      const me = await api('/api/jellyfin/login', {
        method: 'POST',
        body: { url: jfUrl, username: $('#jf-user').value.trim(), password: $('#jf-pass').value },
      });
      $('#jf-pass').value = '';
      stopQc();
      enterApp(me);
    });
  });

  $('#jf-qc-btn').addEventListener('click', () => {
    setLoginError();
    withButton($('#jf-qc-btn'), async () => {
      const r = await api('/api/jellyfin/quickconnect', { method: 'POST', body: { url: jfUrl } });
      $('#jf-qc-code').textContent = r.code;
      $('#jf-qc').hidden = false;
      clearInterval(qcTimer);
      const started = Date.now();
      qcTimer = setInterval(async () => {
        if (Date.now() - started > 5 * 60000) {
          stopQc();
          setLoginError('That Quick Connect code expired. Ask for a new one.');
          return;
        }
        try {
          const p = await api('/api/jellyfin/quickconnect');
          if (p.status === 'ok') {
            stopQc();
            enterApp(p);
          }
        } catch (err) {
          stopQc();
          setLoginError(err.message);
        }
      }, 2500);
    });
  });

  // ---- Plex ----
  let plexTimer = null;
  const plexView = (v) => ['start', 'wait', 'servers'].forEach((k) => ($(`#plex-${k}`).hidden = k !== v));

  $('#plex-signin').addEventListener('click', async () => {
    setLoginError();
    // Open the window synchronously so popup blockers allow it, then point it at plex.tv.
    const popup = window.open('', 'plexauth', 'width=600,height=760');
    try {
      const { authUrl } = await api('/api/plex/pin', { method: 'POST', body: { forwardUrl: `${location.origin}/plex-done.html` } });
      $('#plex-reopen').href = authUrl;
      if (popup) popup.location.href = authUrl;
      plexView('wait');
      clearInterval(plexTimer);
      const started = Date.now();
      plexTimer = setInterval(async () => {
        if (Date.now() - started > 10 * 60000) {
          clearInterval(plexTimer);
          plexView('start');
          setLoginError('Plex sign-in timed out. Try again.');
          return;
        }
        try {
          const r = await api('/api/plex/pin');
          if (r.status !== 'ok') return;
          clearInterval(plexTimer);
          try {
            popup?.close();
          } catch {}
          showPlexServers(r);
        } catch (err) {
          clearInterval(plexTimer);
          plexView('start');
          setLoginError(err.message);
        }
      }, 2000);
    } catch (e) {
      popup?.close();
      setLoginError(e.message);
    }
  });

  function showPlexServers(r) {
    $('#plex-user').textContent = r.userName;
    const list = $('#plex-server-list');
    list.replaceChildren();
    if (!r.servers.length) list.append(el('p', { class: 'muted' }, 'No Plex Media Servers on this account.'));
    for (const s of r.servers) {
      const btn = el(
        'button',
        { class: 'server-item', type: 'button' },
        el('span', { class: `dot ${s.online ? 'ok' : ''}` }),
        el('span', { class: 'name' }, s.name),
        el('small', {}, s.owned ? 'Your server' : 'Shared with you'),
      );
      btn.addEventListener('click', () =>
        withButton(btn, async () => {
          enterApp(await api('/api/plex/select', { method: 'POST', body: { id: s.id } }));
        }),
      );
      list.append(btn);
    }
    plexView('servers');
    if (r.servers.length === 1) list.querySelector('button').click();
  }

  $('#plex-manual-form').addEventListener('submit', (e) => {
    e.preventDefault();
    setLoginError();
    withButton($('#plex-manual-form button'), async () => {
      const me = await api('/api/plex/manual', { method: 'POST', body: { url: $('#plex-url').value, token: $('#plex-token').value } });
      $('#plex-token').value = '';
      enterApp(me);
    });
  });

  $('#demo-btn').addEventListener('click', async () => {
    try {
      enterApp(await api('/api/demo', { method: 'POST' }));
    } catch (e) {
      setLoginError(e.message);
    }
  });
}

/* ======================= APP ======================= */

let machine;
let lastTick = 0;
const MODES = ['quick', 'jackpot', 'shortlist'];

function setupMachine() {
  const saved = store.get('mp_mode', 'jackpot');
  machine = new SlotMachine($('#reels'), {
    reels: 3,
    mode: MODES.includes(saved) ? saved : 'jackpot',
    onWin: (item) => {
      // Jackpot and Quick have a single winner: show it straight away.
      if (machine.mode === 'jackpot') sound.jackpot();
      setTimeout(() => showPick(item, { reel: machine.mode === 'quick' ? 0 : 1 }), machine.mode === 'jackpot' ? 520 : 180);
    },
    onTick: (speed) => {
      const now = performance.now();
      if (now - lastTick > 32) {
        lastTick = now;
        sound.tick(speed);
      }
    },
    onLand: (i) => sound.land(i),
    onSelect: (i, item) => {
      $('#reels').classList.toggle('has-selection', i >= 0);
      if (item) showPick(item, { reel: i });
      else hidePick();
    },
    onHoldChange: () => updateSpinHint(),
  });
  paintMode();
}

function paintMode() {
  $$('#mode-seg button').forEach((b) => {
    const on = b.dataset.mode === machine.mode;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  });
}

function setMode(mode) {
  if (state.busy || machine.spinning || mode === machine.mode) return;
  machine.setMode(mode);
  store.set('mp_mode', mode);
  paintMode();
  hidePick();
  updateSpinHint();
}

async function enterApp(me) {
  state.me = me;
  state.exclude.clear();
  $('#login-view').hidden = true;
  $('#app-view').hidden = false;
  $('#server-name').textContent = me.serverName;
  $('#user-name').textContent = me.userName;
  $('#pick-play-label').textContent = me.provider === 'plex' ? 'Open in Plex' : me.provider === 'jellyfin' ? 'Watch on Jellyfin' : 'Watch';
  hidePick();
  machine.releaseAll();
  renderHistory();
  await loadLibraries(false);
}

const libKey = () => `mp_libs:${state.me?.provider}:${state.me?.serverName}`;

async function loadLibraries(refresh) {
  $('#match-count').textContent = 'Loading your libraries…';
  try {
    state.libraries = await api(`/api/libraries${refresh ? '?refresh=1' : ''}`);
  } catch (e) {
    $('#match-count').textContent = "Couldn't load your libraries";
    toast(e.message);
    return;
  }
  const saved = store.get(libKey(), null);
  const ids = visibleLibraries().map((l) => l.id);
  state.filters.libraries = Array.isArray(saved) ? saved.filter((id) => ids.includes(id)) : [];
  renderLibraries();
  renderLibEditor();
  renderThemes();
  renderStatic();
  await refreshPool({ refresh, immediate: true });
}

const visibleLibraries = () => state.libraries.filter((l) => !l.hidden);
const libIcon = (lib, size = 14) => icon(lib.type === 'movie' ? 'film' : lib.type === 'show' ? 'tv' : 'folder', { size });

function renderLibraries() {
  const box = $('#libraries');
  box.replaceChildren();
  const libs = visibleLibraries();
  const hiddenCount = state.libraries.length - libs.length;
  const note = $('#libs-hidden-note');
  note.hidden = !hiddenCount || !$('#lib-editor').hidden;
  note.textContent = `${hiddenCount} ${hiddenCount === 1 ? 'library' : 'libraries'} hidden`;
  if (!libs.length) {
    box.append(el('p', { class: 'muted' }, 'No film or TV libraries on this account.'));
    return;
  }
  const sel = state.filters.libraries;
  const allOn = sel.length === 0;
  for (const lib of libs) {
    const on = allOn || sel.includes(lib.id);
    box.append(
      el(
        'button',
        {
          class: `chip ${on ? 'on' : ''}`,
          type: 'button',
          'aria-pressed': on,
          onclick: () => {
            let next = allOn ? libs.map((l) => l.id) : sel.slice();
            if (next.includes(lib.id)) {
              if (next.length === 1) return toast('Keep at least one library switched on.');
              next = next.filter((x) => x !== lib.id);
            } else next.push(lib.id);
            state.filters.libraries = next.length === libs.length ? [] : next;
            store.set(libKey(), state.filters.libraries);
            renderLibraries();
            refreshPool();
          },
        },
        libIcon(lib),
        lib.name,
      ),
    );
  }
}

/** The "Hide libraries" editor: every library with a Shown / Hidden switch. */
function renderLibEditor() {
  $('#lib-editor-list').replaceChildren(
    ...state.libraries.map((lib) =>
      el(
        'li',
        { class: lib.hidden ? 'is-hidden' : '' },
        libIcon(lib, 15),
        el('span', { class: 'lib-name' }, lib.name),
        el(
          'button',
          {
            class: 'lib-toggle',
            type: 'button',
            'aria-pressed': String(!lib.hidden),
            'aria-label': `${lib.name}: ${lib.hidden ? 'hidden, click to show' : 'shown, click to hide'}`,
            onclick: () => toggleHidden(lib),
          },
          icon(lib.hidden ? 'eye-off' : 'eye', { size: 15 }),
          lib.hidden ? 'Hidden' : 'Shown',
        ),
      ),
    ),
  );
}

async function toggleHidden(lib) {
  const ids = new Set(state.libraries.filter((l) => l.hidden).map((l) => l.id));
  if (ids.has(lib.id)) ids.delete(lib.id);
  else ids.add(lib.id);
  try {
    state.libraries = await api('/api/libraries/hidden', { method: 'PUT', body: { ids: [...ids] } });
  } catch (e) {
    return toast(e.message);
  }
  const visibleIds = new Set(visibleLibraries().map((l) => l.id));
  state.filters.libraries = state.filters.libraries.filter((id) => visibleIds.has(id));
  store.set(libKey(), state.filters.libraries);
  renderLibraries();
  renderLibEditor();
  refreshPool();
}

function setLibEditorOpen(open) {
  $('#lib-editor').hidden = !open;
  $('#libraries').hidden = open;
  const btn = $('#libs-edit');
  btn.textContent = open ? 'Done' : 'Hide libraries';
  btn.setAttribute('aria-expanded', String(open));
  renderLibraries();
}

function renderThemes() {
  const box = $('#themes');
  box.replaceChildren();
  const month = new Date().getMonth() + 1;
  const inSeason = (t) => t.season.includes(month);
  const sorted = [...state.themes].sort((a, b) => Number(inSeason(b)) - Number(inSeason(a)));
  const LIMIT = 9;
  const shown = state.showAllThemes ? sorted : sorted.filter((t, i) => i < LIMIT || state.filters.themes.includes(t.id));
  const more = $('#themes-more');
  more.hidden = sorted.length <= LIMIT;
  more.textContent = state.showAllThemes ? 'Show fewer themes' : `Show all ${sorted.length} themes`;
  for (const t of shown) {
    const on = state.filters.themes.includes(t.id);
    box.append(
      el(
        'button',
        {
          class: `theme ${on ? 'on' : ''}`,
          type: 'button',
          'aria-pressed': on,
          title: inSeason(t) ? `${t.label} (in season)` : t.label,
          onclick: () => {
            state.filters.themes = on ? [] : [t.id];
            renderThemes();
            refreshPool();
          },
        },
        inSeason(t) ? el('span', { class: 'season', 'aria-label': 'In season' }) : null,
        icon(t.icon, { size: 20 }),
        t.label,
      ),
    );
  }
}

function renderGenres() {
  const box = $('#genres');
  box.replaceChildren();
  const f = state.filters;
  const list = state.facets.genres || [];
  const LIMIT = 14;
  const shown = state.showAllGenres ? list.slice() : list.filter((g, i) => i < LIMIT || f.genres.includes(g.name));
  for (const name of f.genres) if (!list.some((g) => g.name === name)) shown.push({ name, count: 0 });
  for (const g of shown) {
    const on = f.genres.includes(g.name);
    box.append(
      el(
        'button',
        {
          class: `chip ${on ? 'on' : ''}`,
          type: 'button',
          'aria-pressed': on,
          onclick: () => {
            f.genres = on ? f.genres.filter((x) => x !== g.name) : [...f.genres, g.name];
            renderGenres();
            refreshPool();
          },
        },
        g.name,
        el('span', { class: 'n' }, g.count.toLocaleString()),
      ),
    );
  }
  if (!list.length) box.append(el('span', { class: 'muted' }, 'No genres in these libraries.'));
  const more = $('#genres-more');
  more.hidden = list.length <= LIMIT;
  more.textContent = state.showAllGenres ? 'Show fewer' : `Show all ${list.length} genres`;
}

function renderDecades() {
  const box = $('#decades');
  box.replaceChildren();
  const { minYear, maxYear } = state.facets;
  if (!minYear) return;
  const f = state.filters;
  for (let d = Math.floor(minYear / 10) * 10; d <= maxYear; d += 10) {
    const on = f.yearFrom === d && f.yearTo === d + 9;
    box.append(
      el(
        'button',
        {
          class: `chip ${on ? 'on' : ''}`,
          type: 'button',
          'aria-pressed': on,
          onclick: () => {
            if (on) f.yearFrom = f.yearTo = null;
            else {
              f.yearFrom = d;
              f.yearTo = d + 9;
            }
            renderStatic();
            refreshPool();
          },
        },
        d < 2000 ? `${String(d).slice(2)}s` : `${d}s`,
      ),
    );
  }
}

/** Sync the simple form controls with state.filters. */
function renderStatic() {
  const f = state.filters;
  $$('#type-seg button').forEach((b) => b.classList.toggle('active', b.dataset.type === f.type));
  $$('#genre-mode button').forEach((b) => b.classList.toggle('active', b.dataset.mode === f.genreMode));
  $('#year-from').value = f.yearFrom ?? '';
  $('#year-to').value = f.yearTo ?? '';
  $('#unwatched').checked = !!f.unwatched;
  const ensureOption = (select, value, label) => {
    if (![...select.options].some((o) => o.value === value)) select.append(el('option', { value }, label));
    select.value = value;
  };
  ensureOption($('#min-rating'), String(f.minRating || 0), `${f.minRating} and up`);
  ensureOption($('#max-runtime'), String(f.maxRuntime || 0), `Under ${f.maxRuntime} min`);
  renderDecades();
}

function describeFilters() {
  const f = state.filters;
  const bits = [];
  if (f.type !== 'any') bits.push(f.type === 'movie' ? 'Films' : 'TV');
  for (const id of f.themes) {
    const t = state.themes.find((x) => x.id === id);
    if (t) bits.push(t.label);
  }
  if (f.genres.length) bits.push(f.genres.join(f.genreMode === 'all' ? ' + ' : ' or '));
  if (f.yearFrom && f.yearTo) bits.push(f.yearFrom === f.yearTo ? `${f.yearFrom}` : `${f.yearFrom}–${f.yearTo}`);
  else if (f.yearFrom) bits.push(`${f.yearFrom} on`);
  else if (f.yearTo) bits.push(`up to ${f.yearTo}`);
  if (f.unwatched) bits.push('unwatched');
  if (f.minRating) bits.push(`rated ${f.minRating}+`);
  if (f.maxRuntime) bits.push(`under ${f.maxRuntime} min`);
  return bits.length ? bits.join(' · ') : 'Anything in your selected libraries';
}

let refreshTimer = null;
let refreshSeq = 0;
let pendingRefresh = false;

/** Fetch a fresh pool of matching titles for the reels. */
function refreshPool({ refresh = false, immediate = false, reset = true } = {}) {
  clearTimeout(refreshTimer);
  return new Promise((resolve) => {
    const run = async () => {
      if (machine.spinning) {
        pendingRefresh = true;
        return resolve();
      }
      const seq = ++refreshSeq;
      try {
        const r = await api('/api/candidates', {
          method: 'POST',
          body: { filters: state.filters, exclude: [...state.exclude], size: 40, refresh },
        });
        if (seq !== refreshSeq) return resolve();
        state.pool = r.items;
        state.count = r.count;
        state.total = r.total;
        state.facets = r.facets;
        r.facets.genres.forEach((g) => state.knownGenres.add(g.name));
        renderGenres();
        renderDecades();
        renderCount();
        machine.setPool(r.items, { reset });
        if (reset) hidePick();
        $('#machine-empty').hidden = r.items.length > 0;
        updateSpinHint();
        if (isRetro()) refreshCounter();
      } catch (e) {
        if (state.me) toast(e.message);
      } finally {
        resolve();
      }
    };
    if (immediate) run();
    else refreshTimer = setTimeout(run, 180);
  });
}

function renderCount() {
  const mc = $('#match-count');
  const n = state.count;
  if (!state.total) mc.textContent = 'These libraries are empty';
  else if (!n) mc.textContent = 'No matches';
  else mc.replaceChildren(`${n.toLocaleString()} ${n === 1 ? 'match' : 'matches'}`, ...(n < state.total ? [el('small', {}, `of ${state.total.toLocaleString()}`)] : []));
  $('#active-filters').textContent = describeFilters();
}

function updateSpinHint() {
  const btn = $('#spin-btn');
  const hint = $('#spin-hint');
  const mode = machine.mode;
  const landed = machine.landed.some(Boolean);
  const heldCount = machine.held.filter(Boolean).length;
  btn.disabled = state.busy || !state.pool.length || machine.allHeld;
  if (!state.pool.length) hint.textContent = '';
  else if (mode === 'quick') hint.textContent = landed ? 'Not feeling it? Spin again.' : 'One reel, one pick.';
  else if (mode === 'jackpot') hint.textContent = landed ? 'Spin again for a different winner.' : 'Line up all three reels on one winner.';
  else if (machine.allHeld) hint.textContent = 'All three are held. Release one to spin again.';
  else if (heldCount) hint.textContent = `Keeping ${heldCount} held, spinning the other ${3 - heldCount}.`;
  else if (landed) hint.textContent = 'Tap a ticket to see more. Hold the ones you like and spin the rest.';
  else if (state.count < 3) hint.textContent = `Only ${state.count} ${state.count === 1 ? 'title matches' : 'titles match'}, so you'll see repeats.`;
  else hint.textContent = 'Three different picks. You choose.';
}

/* ---------- spinning ---------- */

async function spin({ only = null } = {}) {
  if (state.busy || machine.spinning) return;
  sound.unlock();
  if (!state.pool.length) return toast('Nothing to spin. Try fewer filters.');
  state.busy = true;
  const m = $('#machine');
  m.classList.remove('did-land');
  m.classList.add('is-spinning');
  $('.panel').classList.add('is-locked');
  $('#spin-btn').disabled = true;
  $$('#mode-seg button').forEach((b) => (b.disabled = true));
  $('#spin-hint').textContent = '';
  hidePick();
  try {
    const landed = await machine.spin({ only });
    if (landed) {
      if (machine.mode === 'shortlist') sound.done();
      m.classList.add('did-land');
      setTimeout(() => m.classList.remove('did-land'), 1000);
    }
  } finally {
    state.busy = false;
    m.classList.remove('is-spinning');
    $('.panel').classList.remove('is-locked');
    $$('#mode-seg button').forEach((b) => (b.disabled = false));
    updateSpinHint();
    if (pendingRefresh) {
      pendingRefresh = false;
      refreshPool();
    }
  }
}

/* ---------- pick panel ---------- */

/** source: 'reels' | 'draw' | 'shelf' | 'history' */
function showPick(item, { reel = -1, fromHistory = false, source = fromHistory ? 'history' : 'reels', scroll = false } = {}) {
  state.current = item;
  state.currentReel = reel;
  state.pickSource = source;
  $('#pick-title').textContent = item.title;
  const poster = $('#pick-poster');
  poster.style.backgroundImage = item.poster ? `url("${sizedImage(item.poster, 400)}")` : 'none';
  poster.setAttribute('aria-label', item.poster ? `${item.title} poster` : '');
  poster.style.visibility = item.poster ? 'visible' : 'hidden';
  const bd = item.backdrop || item.poster;
  $('#pick-backdrop').style.backgroundImage = bd ? `url("${sizedImage(bd, 1280)}")` : 'none';

  $('#pick-meta').replaceChildren(
    ...[
      el('span', {}, icon(item.type === 'show' ? 'tv' : 'film', { size: 15 }), item.type === 'show' ? 'TV show' : 'Film'),
      item.year && el('span', {}, String(item.year)),
      item.type === 'show' && item.seasons ? el('span', {}, `${item.seasons} season${item.seasons === 1 ? '' : 's'}`) : null,
      item.type === 'movie' && item.runtime ? el('span', {}, icon('clock', { size: 15 }), fmtRuntime(item.runtime)) : null,
      item.rating ? el('span', {}, icon('star', { size: 15 }), String(item.rating)) : null,
      item.contentRating ? el('span', { class: 'badge' }, item.contentRating) : null,
      item.watched ? el('span', {}, icon('check', { size: 15 }), 'Watched') : null,
    ].filter(Boolean),
  );
  $('#pick-genres').replaceChildren(...(item.genres || []).slice(0, 5).map((g) => el('span', { class: 'chip' }, g)));
  $('#pick-tagline').textContent = item.tagline || '';
  $('#pick-overview').textContent = item.overview || 'No description on your server for this one.';
  $('#pick-episode').hidden = true;
  $('#pick-episode-btn').hidden = item.type !== 'show';
  $('#pick-episode-btn span:last-child').textContent = 'Random episode';
  const play = $('#pick-play');
  play.hidden = !item.playUrl;
  if (item.playUrl) play.href = item.playUrl;
  $('#pick-choose').hidden = !!item.playUrl;
  // "Not this one" makes sense for a draw or a reel, not for something you chose off the shelf.
  $('#pick-nope').hidden = !(source === 'draw' || (source === 'reels' && reel >= 0));
  const pick = $('#pick');
  const wasHidden = pick.hidden;
  pick.hidden = false;
  if (scroll || (wasHidden && innerWidth < 1040)) pick.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
}

/** The pick panel is one element; move it under whatever opened it. */
function placePick(after) {
  if (after && after.nextElementSibling !== $('#pick')) after.after($('#pick'));
}

/* ---------- retro: ticket counter and shelves ---------- */

let draw;
const isRetro = () => document.documentElement.dataset.look === 'retro';

function setupDraw() {
  draw = new TicketDraw($('#slips'), {
    onPull: () => {
      sound.unlock();
      sound.rustle();
      hidePick();
      $$('.case.is-open').forEach((c) => c.classList.remove('is-open'));
    },
    onReveal: (item) => {
      sound.reveal();
      placePick($('#counter'));
      showPick(item, { source: 'draw' });
      $('#counter-sub').textContent = 'Not tonight? Shuffle the tickets and pull again.';
    },
  });
}

function refreshCounter() {
  const any = state.pool.length > 0;
  $('#counter-empty').hidden = any;
  $('#slips').hidden = !any;
  $('#counter-sub').textContent = 'Every ticket hides a different title. No peeking.';
  draw.deal(state.pool);
  loadShelves();
}

let shelfSeq = 0;
async function loadShelves() {
  const seq = ++shelfSeq;
  let r;
  try {
    r = await api('/api/browse', { method: 'POST', body: { filters: state.filters, exclude: [...state.exclude] } });
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== shelfSeq) return;
  renderShelves(r);
}

function renderShelves({ count, items }) {
  $('#shelves-count').textContent = `${count.toLocaleString()} ${count === 1 ? 'title' : 'titles'} in stock`;
  const thisYear = new Date().getFullYear();
  const sections = [];
  const fresh = items.filter((i) => i.year && i.year >= thisYear - 1).sort((a, b) => b.year - a.year);
  if (fresh.length) sections.push(['New releases', fresh]);
  const picks = items.filter((i) => i.rating >= 8).sort((a, b) => b.rating - a.rating);
  if (picks.length) sections.push(['Staff picks', picks]);
  const byGenre = new Map();
  for (const it of items) {
    const g = it.genres?.[0] || 'Everything else';
    if (!byGenre.has(g)) byGenre.set(g, []);
    byGenre.get(g).push(it);
  }
  [...byGenre].sort((a, b) => b[1].length - a[1].length).forEach((entry) => sections.push(entry));
  if (!$('#pick').hidden && state.pickSource === 'shelf') hidePick();
  placePick($('#counter'));
  $('#shelf-list').replaceChildren(
    ...sections.map(([name, list]) =>
      el(
        'section',
        { class: 'shelf', 'aria-label': `${name}, ${list.length} titles` },
        el(
          'h3',
          { class: `shelf-sign${name === 'New releases' ? ' shelf-sign--new' : name === 'Staff picks' ? ' shelf-sign--pick' : ''}` },
          name,
          el('span', { class: 'shelf-n' }, list.length.toLocaleString()),
        ),
        el('div', { class: 'shelf-row' }, ...list.map(caseFor)),
      ),
    ),
  );
}

function caseFor(item) {
  const thisYear = new Date().getFullYear();
  const sticker = item.year && item.year >= thisYear - 1 ? ['New release', 'new'] : item.rating >= 8 ? ['Staff pick', 'pick'] : null;
  return el(
    'button',
    {
      class: `case case--${item.type}`,
      type: 'button',
      title: item.year ? `${item.title} (${item.year})` : item.title,
      onclick: (e) => {
        const btn = e.currentTarget;
        $$('.case.is-open').forEach((c) => c.classList.remove('is-open'));
        btn.classList.add('is-open');
        sound.land(0);
        placePick(btn.closest('.shelf'));
        showPick(item, { source: 'shelf', scroll: true });
      },
    },
    el(
      'span',
      { class: 'case-box' },
      item.poster ? el('img', { src: sizedImage(item.poster, 240), alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }) : el('span', { class: 'case-blank' }, item.title),
      sticker ? el('span', { class: `sticker sticker--${sticker[1]}` }, sticker[0]) : null,
    ),
    el('span', { class: 'case-label' }, item.title),
  );
}

function hidePick() {
  $('#pick').hidden = true;
  state.current = null;
  state.currentReel = -1;
}

async function randomEpisode() {
  const item = state.current;
  if (!item) return;
  const box = $('#pick-episode');
  const btn = $('#pick-episode-btn');
  btn.disabled = true;
  try {
    const ep = await api(`/api/episode?showId=${encodeURIComponent(item.id)}&unwatched=${state.filters.unwatched ? 1 : 0}`);
    if (state.current !== item) return;
    sound.land(1);
    const code = ep.season != null && ep.episode != null ? `S${String(ep.season).padStart(2, '0')} E${String(ep.episode).padStart(2, '0')}` : 'Episode';
    box.replaceChildren(
      ...[
        el('div', {}, el('b', {}, code), ` · ${ep.title}`, ep.runtime ? ` · ${fmtRuntime(ep.runtime)}` : '', ep.watched ? ' · watched' : ''),
        ep.overview ? el('p', {}, ep.overview) : null,
        ep.playUrl ? el('a', { class: 'link', href: ep.playUrl, target: '_blank', rel: 'noopener', onclick: () => addHistory(item) }, icon('play', { size: 15 }), 'Play this episode') : null,
      ].filter(Boolean),
    );
    box.hidden = false;
    $('#pick-episode-btn span:last-child').textContent = 'Another episode';
  } catch (e) {
    toast(e.message);
  } finally {
    btn.disabled = false;
  }
}

/* ---------- history ---------- */

const historyKey = () => `mp_history:${state.me?.provider}:${state.me?.serverName}`;

function addHistory(item) {
  const list = store.get(historyKey(), []).filter((h) => h.id !== item.id);
  list.unshift({ ...item, pickedAt: Date.now() });
  store.set(historyKey(), list.slice(0, 15));
  renderHistory();
}

function renderHistory() {
  const list = store.get(historyKey(), []);
  $('#history-wrap').hidden = !list.length;
  $('#history').replaceChildren(
    ...list.map((h) =>
      el(
        'button',
        {
          class: 'history-item',
          type: 'button',
          title: h.title,
          onclick: () => {
            machine.select(-1);
            placePick(isRetro() ? $('#counter') : $('#machine'));
            showPick(h, { fromHistory: true, scroll: true });
          },
        },
        el('div', { class: 'ph', style: h.poster ? `background-image:url("${sizedImage(h.poster, 240)}")` : '' }),
        el('span', {}, h.title),
      ),
    ),
  );
}

/* ---------- ask box ---------- */

function renderExamples() {
  $('#ask-hints').replaceChildren(
    ...EXAMPLES.slice()
      .sort(() => Math.random() - 0.5)
      .slice(0, 3)
      .map((ex) =>
        el(
          'button',
          {
            class: 'example',
            type: 'button',
            onclick: () => {
              $('#ask').value = ex;
              $('#ask-form').requestSubmit();
            },
          },
          ex,
        ),
      ),
  );
}

async function onAsk(e) {
  e.preventDefault();
  if (state.busy) return;
  const text = $('#ask').value.trim();
  const { filters, understood, missing } = parseRequest(text, { genres: [...state.knownGenres], themes: state.themes });
  state.filters = { ...filters, libraries: state.filters.libraries };
  $('#ask-hints').replaceChildren(
    ...(understood.length ? understood.map((u) => el('span', { class: 'hint' }, u)) : [el('span', { class: 'hint warn' }, text ? "Didn't catch any filters, so anything goes" : 'Anything goes')]),
    ...missing.map((m) => el('span', { class: 'hint warn', title: 'No genre with this name in your libraries' }, `no ${m} genre`)),
  );
  renderStatic();
  renderThemes();
  machine.releaseAll();
  await refreshPool({ immediate: true });
  if (!state.count) return toast('Nothing in your libraries matches that. Try something broader.');
  if (isRetro()) draw.pullRandom();
  else spin();
}

/* ======================= WIRING ======================= */

function setupApp() {
  setupMachine();
  setupDraw();
  $('#redeal-btn').addEventListener('click', () => {
    if (draw.busy) return;
    hidePick();
    $('#counter-sub').textContent = 'Every ticket hides a different title. No peeking.';
    sound.rustle();
    draw.deal(state.pool);
  });
  $('#spin-btn').addEventListener('click', () => spin());
  $('#ask-form').addEventListener('submit', onAsk);

  $$('#type-seg button').forEach((b) =>
    b.addEventListener('click', () => {
      state.filters.type = b.dataset.type;
      renderStatic();
      refreshPool();
    }),
  );
  $$('#genre-mode button').forEach((b) =>
    b.addEventListener('click', () => {
      state.filters.genreMode = b.dataset.mode;
      renderStatic();
      if (state.filters.genres.length > 1) refreshPool();
    }),
  );
  $('#genres-more').addEventListener('click', () => {
    state.showAllGenres = !state.showAllGenres;
    renderGenres();
  });
  const yearInput = () => {
    const from = parseInt($('#year-from').value, 10);
    const to = parseInt($('#year-to').value, 10);
    state.filters.yearFrom = from > 1800 ? from : null;
    state.filters.yearTo = to > 1800 ? to : null;
    renderDecades();
    refreshPool();
  };
  $('#year-from').addEventListener('change', yearInput);
  $('#year-to').addEventListener('change', yearInput);
  $('#unwatched').addEventListener('change', (e) => {
    state.filters.unwatched = e.target.checked;
    refreshPool();
  });
  $('#min-rating').addEventListener('change', (e) => {
    state.filters.minRating = Number(e.target.value);
    refreshPool();
  });
  $('#max-runtime').addEventListener('change', (e) => {
    state.filters.maxRuntime = Number(e.target.value);
    refreshPool();
  });
  const reset = () => {
    state.filters = { ...DEFAULT_FILTERS(), libraries: state.filters.libraries };
    state.exclude.clear();
    $('#ask').value = '';
    renderExamples();
    renderStatic();
    renderThemes();
    machine.releaseAll();
    refreshPool();
  };
  $('#reset-btn').addEventListener('click', reset);
  $('#empty-reset').addEventListener('click', reset);
  $('#counter-reset').addEventListener('click', reset);

  const soundBtn = $('#sound-btn');
  const paintSound = () => {
    soundBtn.replaceChildren(icon(sound.muted ? 'volume-x' : 'volume-2'));
    soundBtn.title = sound.muted ? 'Sound is off' : 'Sound is on';
    soundBtn.setAttribute('aria-pressed', String(!sound.muted));
  };
  soundBtn.addEventListener('click', () => {
    sound.setMuted(!sound.muted);
    paintSound();
  });
  paintSound();

  $('#refresh-btn').addEventListener('click', async () => {
    const b = $('#refresh-btn');
    b.classList.add('is-busy');
    await loadLibraries(true);
    b.classList.remove('is-busy');
    toast('Libraries reloaded from your server.');
  });
  $('#logout-btn').addEventListener('click', async () => {
    await api('/api/logout', { method: 'POST' }).catch(() => {});
    state.me = null;
    showLogin();
  });
  $('#history-clear').addEventListener('click', () => {
    store.set(historyKey(), []);
    renderHistory();
  });

  // Pick panel
  $('#pick-play').addEventListener('click', () => state.current && addHistory(state.current));
  $('#pick-choose').addEventListener('click', () => {
    if (!state.current) return;
    addHistory(state.current);
    toast(`${state.current.title} it is. Enjoy!`);
  });
  $('#pick-episode-btn').addEventListener('click', randomEpisode);
  $('#pick-nope').addEventListener('click', async () => {
    const item = state.current;
    const reel = state.currentReel;
    if (item && state.pickSource === 'draw') {
      // Drop it from the draw, deal fresh tickets, and pull another blind.
      state.exclude.add(item.id);
      await refreshPool({ immediate: true });
      if (!state.pool.length) return toast('That was the last title that matched.');
      return draw.pullRandom();
    }
    if (!item || reel < 0) return;
    state.exclude.add(item.id);
    if (machine.held[reel]) machine.toggleHold(reel);
    await refreshPool({ immediate: true, reset: false });
    if (!state.pool.length) return toast('That was the last title that matched.');
    // Shortlist re-spins just that reel; Jackpot and Quick go again for a new winner.
    spin(machine.mode === 'shortlist' ? { only: reel } : {});
  });

  $$('#mode-seg button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('#mode-seg').addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = MODES[(MODES.indexOf(machine.mode) + step + MODES.length) % MODES.length];
    setMode(next);
    $(`#mode-seg [data-mode="${next}"]`).focus();
  });
  $('#themes-more').addEventListener('click', () => {
    state.showAllThemes = !state.showAllThemes;
    renderThemes();
  });
  $('#libs-edit').addEventListener('click', () => setLibEditorOpen($('#lib-editor').hidden));

  $$('[data-look-choice]').forEach((b) => b.addEventListener('click', () => applyLook(b.dataset.lookChoice)));
  applyLook(store.get('mp_look', 'modern'));
}

/* ---------- looks: Modern and 90s video store ---------- */

function applyLook(look) {
  const retro = look === 'retro';
  if (retro) document.documentElement.dataset.look = 'retro';
  else delete document.documentElement.dataset.look;
  store.set('mp_look', retro ? 'retro' : 'modern');
  $$('[data-look-choice]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.lookChoice === (retro ? 'retro' : 'modern'))));
  machine.winFlag.textContent = retro ? "Tonight's rental" : 'Winner';
  sound.setLook(retro ? 'retro' : 'modern');
  // Retro swaps the reels for the ticket counter and the shelves.
  hidePick();
  placePick(retro ? $('#counter') : $('#machine'));
  if (retro && state.me && state.pool.length) refreshCounter();
  document.querySelector('meta[name="theme-color"]').content = retro ? '#0d0b1e' : '#2a1d8c';
  // Ticket sizes differ between looks, so the reels re-measure once the new styles apply.
  requestAnimationFrame(() => requestAnimationFrame(() => machine.measure()));
}

/* ======================= BOOT ======================= */

(async function boot() {
  hydrateIcons();
  setupLogin();
  setupApp();
  renderExamples();
  try {
    state.themes = await api('/api/themes');
  } catch {
    state.themes = [];
  }
  try {
    siteConfig = await api('/api/config');
  } catch {}
  let me = { signedIn: false };
  try {
    me = await api('/api/me');
  } catch {}
  if (me.signedIn) enterApp(me);
  else showLogin();
})();

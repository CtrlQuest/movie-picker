import { fetchJson, rawFetch, HttpError, normalizeServerUrl } from '../http.js';

const PRODUCT = 'Movie Picker';

function plexHeaders(clientId, token) {
  return {
    'X-Plex-Product': PRODUCT,
    'X-Plex-Version': '1.0.0',
    'X-Plex-Client-Identifier': clientId,
    'X-Plex-Platform': 'Web',
    'X-Plex-Device-Name': PRODUCT,
    ...(token ? { 'X-Plex-Token': token } : {}),
  };
}

const call = (s, path, opts = {}) =>
  fetchJson(`${s.url}${path}`, { ...opts, headers: { ...plexHeaders(s.clientId, s.token), ...(opts.headers || {}) } });

/* ---------- plex.tv account sign-in (PIN flow) ---------- */

export async function createPin(clientId, forwardUrl) {
  const pin = await fetchJson('https://plex.tv/api/v2/pins?strong=true', { method: 'POST', headers: plexHeaders(clientId) });
  const q = new URLSearchParams({ clientID: clientId, code: pin.code, 'context[device][product]': PRODUCT });
  if (forwardUrl) q.set('forwardUrl', forwardUrl);
  return { pinId: pin.id, authUrl: `https://app.plex.tv/auth#?${q}` };
}

export async function checkPin(clientId, pinId) {
  const pin = await fetchJson(`https://plex.tv/api/v2/pins/${encodeURIComponent(pinId)}`, { headers: plexHeaders(clientId) });
  return pin?.authToken || null;
}

export async function listServers(clientId, accountToken) {
  const [resources, user] = await Promise.all([
    fetchJson('https://plex.tv/api/v2/resources?includeHttps=1&includeRelay=1', { headers: plexHeaders(clientId, accountToken) }),
    fetchJson('https://plex.tv/api/v2/user', { headers: plexHeaders(clientId, accountToken) }).catch(() => null),
  ]);
  const servers = (resources || [])
    .filter((r) => String(r.provides || '').split(',').includes('server'))
    .map((r) => ({
      id: r.clientIdentifier,
      name: r.name,
      owned: !!r.owned,
      online: r.presence !== false,
      token: r.accessToken || accountToken,
      connections: r.connections || [],
    }));
  return { servers, userName: user?.title || user?.username || 'Plex user' };
}

/** Try every advertised connection in parallel and keep the best one that answers. */
export async function connectToServer(clientId, server, userName) {
  const candidates = [];
  const rank = (c) => (c.relay ? 3 : c.local ? 0 : 1);
  for (const c of server.connections) {
    candidates.push({ uri: c.uri, rank: rank(c) });
    // plex.direct names can be blocked by DNS-rebind protection on home routers: also try the raw local address.
    if (c.local && !c.relay && c.address && c.port) candidates.push({ uri: `http://${c.address}:${c.port}`, rank: 0.5 });
  }
  const tests = candidates.map(async (c) => {
    const r = await fetchJson(`${c.uri}/identity`, { headers: plexHeaders(clientId, server.token), timeout: 6000 });
    if (!r?.MediaContainer?.machineIdentifier) throw new Error('not plex');
    return c;
  });
  const results = await Promise.allSettled(tests);
  const ok = results.filter((r) => r.status === 'fulfilled').map((r) => r.value).sort((a, b) => a.rank - b.rank);
  if (!ok.length) throw new HttpError(502, `Couldn't reach "${server.name}" on any of its addresses. Is it online?`);
  return {
    provider: 'plex',
    url: ok[0].uri,
    token: server.token,
    clientId,
    machineId: server.id,
    serverName: server.name,
    userName,
  };
}

export async function manual(clientId, rawUrl, token) {
  const url = normalizeServerUrl(rawUrl);
  if (!token) throw new HttpError(400, 'Enter your Plex token.');
  const root = await fetchJson(`${url}/`, { headers: plexHeaders(clientId, token), timeout: 8000 }).catch((e) => {
    if (e.status === 401) throw new HttpError(401, 'Plex rejected that token.');
    throw e;
  });
  const mc = root?.MediaContainer;
  if (!mc?.machineIdentifier) throw new HttpError(502, `${url} doesn't look like a Plex server.`);
  return { provider: 'plex', url, token, clientId, machineId: mc.machineIdentifier, serverName: mc.friendlyName || 'Plex', userName: mc.myPlexUsername || 'Plex user' };
}

/* ---------- library access ---------- */

export async function logout() {}

export async function listLibraries(s) {
  const r = await call(s, '/library/sections');
  return (r?.MediaContainer?.Directory || [])
    .filter((d) => d.type === 'movie' || d.type === 'show')
    .map((d) => ({ id: String(d.key), name: d.title, type: d.type }));
}

const imgUrl = (path, kind) => (path ? `/api/image?p=${encodeURIComponent(path)}&k=${kind}` : null);
const detailsUrl = (s, ratingKey) =>
  `https://app.plex.tv/desktop/#!/server/${s.machineId}/details?key=${encodeURIComponent(`/library/metadata/${ratingKey}`)}`;
const tags = (arr) => (arr || []).map((t) => t.tag).filter(Boolean);

function normalize(s, libraryId, m) {
  const isShow = m.type === 'show';
  const rating = m.audienceRating ?? m.rating ?? null;
  return {
    id: String(m.ratingKey),
    libraryId,
    type: isShow ? 'show' : 'movie',
    title: m.title,
    year: m.year || (m.originallyAvailableAt ? Number(m.originallyAvailableAt.slice(0, 4)) : null),
    genres: tags(m.Genre),
    overview: m.summary || '',
    tagline: m.tagline || '',
    tags: [...tags(m.Collection), ...tags(m.Label)],
    rating: rating != null ? Math.round(rating * 10) / 10 : null,
    contentRating: m.contentRating || '',
    runtime: m.duration ? Math.round(m.duration / 60000) : null,
    watched: isShow ? m.leafCount > 0 && m.viewedLeafCount >= m.leafCount : (m.viewCount || 0) > 0,
    seasons: isShow ? m.childCount ?? null : null,
    poster: imgUrl(m.thumb, 'poster'),
    backdrop: imgUrl(m.art, 'backdrop'),
    playUrl: detailsUrl(s, m.ratingKey),
  };
}

export async function listItems(s, libraryId) {
  const r = await call(s, `/library/sections/${encodeURIComponent(libraryId)}/all?includeGuids=0`, { timeout: 60000 });
  return (r?.MediaContainer?.Metadata || []).filter((m) => m.type === 'movie' || m.type === 'show').map((m) => normalize(s, libraryId, m));
}

export async function randomEpisode(s, showId, unwatchedOnly) {
  const r = await call(s, `/library/metadata/${encodeURIComponent(showId)}/allLeaves`);
  let eps = r?.MediaContainer?.Metadata || [];
  const unwatched = eps.filter((e) => !e.viewCount);
  if (unwatchedOnly && unwatched.length) eps = unwatched;
  if (!eps.length) return null;
  const e = eps[Math.floor(Math.random() * eps.length)];
  return {
    id: String(e.ratingKey),
    title: e.title,
    season: e.parentIndex ?? null,
    episode: e.index ?? null,
    overview: e.summary || '',
    watched: !!e.viewCount,
    runtime: e.duration ? Math.round(e.duration / 60000) : null,
    still: imgUrl(e.thumb, 'still'),
    playUrl: detailsUrl(s, e.ratingKey),
    total: eps.length,
  };
}

const SIZES = { poster: [500, 750], backdrop: [1280, 720], still: [640, 360] };

export async function image(s, q) {
  const p = String(q.p || '');
  if (!p.startsWith('/library/') || p.includes('..')) throw new HttpError(400, 'Bad image request');
  let [w, h] = SIZES[q.k] || SIZES.poster;
  if (Number(q.w) > 0) {
    const nw = Math.max(120, Math.min(Number(q.w), 1600));
    h = Math.round((h * nw) / w);
    w = nw;
  }
  const qs = new URLSearchParams({ width: w, height: h, minSize: '1', upscale: '1', url: p });
  return rawFetch(`${s.url}/photo/:/transcode?${qs}`, { headers: { ...plexHeaders(s.clientId, s.token), Accept: 'image/*' } });
}

import crypto from 'node:crypto';
import { fetchJson, rawFetch, HttpError, normalizeServerUrl } from '../http.js';
import { settings } from '../env.js';

/** Where people's browsers should open Jellyfin: JELLYFIN_PUBLIC_URL when the session uses the configured server. */
const watchBase = (s) => (settings.jellyfinPublicUrl && s.url === settings.jellyfinUrl ? settings.jellyfinPublicUrl : s.url);

const CLIENT = 'Movie Picker';
const VERSION = '1.0.0';

function authHeader(deviceId, token) {
  let h = `MediaBrowser Client="${CLIENT}", Device="Movie Picker Web", DeviceId="${deviceId}", Version="${VERSION}"`;
  if (token) h += `, Token="${token}"`;
  return h;
}

const call = (s, path, opts = {}) =>
  fetchJson(`${s.url}${path}`, { ...opts, headers: { Authorization: authHeader(s.deviceId, s.token), ...(opts.headers || {}) } });

export async function probe(rawUrl) {
  const url = normalizeServerUrl(rawUrl);
  const info = await fetchJson(`${url}/System/Info/Public`, { timeout: 8000 }).catch((e) => {
    throw new HttpError(502, e.status === 404 ? `${url} doesn't look like a Jellyfin server.` : e.message);
  });
  if (!info?.Id) throw new HttpError(502, `${url} doesn't look like a Jellyfin server.`);
  const quickConnect = await fetchJson(`${url}/QuickConnect/Enabled`, { timeout: 5000 }).catch(() => false);
  return { url, serverName: info.ServerName, version: info.Version, serverId: info.Id, quickConnect: quickConnect === true };
}

function sessionFromAuth(url, deviceId, auth, serverName) {
  return {
    provider: 'jellyfin',
    url,
    deviceId,
    token: auth.AccessToken,
    userId: auth.User.Id,
    userName: auth.User.Name,
    serverId: auth.ServerId || auth.User.ServerId,
    serverName,
  };
}

export async function login(rawUrl, username, password) {
  const { url, serverName } = await probe(rawUrl);
  const deviceId = crypto.randomUUID();
  const auth = await fetchJson(`${url}/Users/AuthenticateByName`, {
    method: 'POST',
    headers: { Authorization: authHeader(deviceId) },
    body: { Username: username, Pw: password || '' },
  }).catch((e) => {
    if (e.status === 401 || e.status === 400) throw new HttpError(401, 'Wrong username or password.');
    throw e;
  });
  return sessionFromAuth(url, deviceId, auth, serverName);
}

export async function quickConnectStart(rawUrl) {
  const { url, serverName, quickConnect } = await probe(rawUrl);
  if (!quickConnect) throw new HttpError(400, 'Quick Connect is turned off on this server. Sign in with your password instead.');
  const deviceId = crypto.randomUUID();
  const r = await fetchJson(`${url}/QuickConnect/Initiate`, { method: 'POST', headers: { Authorization: authHeader(deviceId) } });
  return { url, serverName, deviceId, secret: r.Secret, code: r.Code };
}

/** Returns a session once the code has been approved, otherwise null. */
export async function quickConnectPoll(qc) {
  const state = await fetchJson(`${qc.url}/QuickConnect/Connect?secret=${encodeURIComponent(qc.secret)}`, {
    headers: { Authorization: authHeader(qc.deviceId) },
  });
  if (!state?.Authenticated) return null;
  const auth = await fetchJson(`${qc.url}/Users/AuthenticateWithQuickConnect`, {
    method: 'POST',
    headers: { Authorization: authHeader(qc.deviceId) },
    body: { Secret: qc.secret },
  });
  return sessionFromAuth(qc.url, qc.deviceId, auth, qc.serverName);
}

export async function logout(s) {
  await call(s, '/Sessions/Logout', { method: 'POST', timeout: 5000 }).catch(() => {});
}

const LIB_TYPES = { movies: 'movie', tvshows: 'show', mixed: 'mixed', undefined: 'mixed', null: 'mixed', '': 'mixed' };

export async function listLibraries(s) {
  let views;
  try {
    views = await call(s, `/UserViews?userId=${s.userId}`);
  } catch (e) {
    if (e.status !== 404) throw e;
    views = await call(s, `/Users/${s.userId}/Views`); // older servers
  }
  return (views.Items || [])
    .filter((v) => Object.hasOwn(LIB_TYPES, String(v.CollectionType ?? '')))
    .map((v) => ({ id: v.Id, name: v.Name, type: LIB_TYPES[String(v.CollectionType ?? '')] }));
}

const img = (id, type, tag) => `/api/image?id=${id}&type=${type}&tag=${tag}`;

function normalize(s, libraryId, i) {
  return {
    id: i.Id,
    libraryId,
    type: i.Type === 'Series' ? 'show' : 'movie',
    title: i.Name,
    year: i.ProductionYear || (i.PremiereDate ? Number(i.PremiereDate.slice(0, 4)) : null),
    genres: i.Genres || [],
    overview: i.Overview || '',
    tagline: i.Taglines?.[0] || '',
    tags: i.Tags || [],
    rating: i.CommunityRating ? Math.round(i.CommunityRating * 10) / 10 : null,
    contentRating: i.OfficialRating || '',
    runtime: i.RunTimeTicks ? Math.round(i.RunTimeTicks / 600000000) : null,
    watched: !!i.UserData?.Played,
    seasons: i.Type === 'Series' ? i.ChildCount ?? null : null,
    poster: i.ImageTags?.Primary ? img(i.Id, 'Primary', i.ImageTags.Primary) : null,
    backdrop: i.BackdropImageTags?.[0] ? img(i.Id, 'Backdrop', i.BackdropImageTags[0]) : null,
    playUrl: `${watchBase(s)}/web/#/details?id=${i.Id}&serverId=${s.serverId}`,
  };
}

export async function listItems(s, libraryId) {
  const out = [];
  const pageSize = 2000;
  for (let start = 0; ; start += pageSize) {
    const q = new URLSearchParams({
      userId: s.userId,
      ParentId: libraryId,
      Recursive: 'true',
      IncludeItemTypes: 'Movie,Series',
      Fields: 'Genres,Overview,Tags,Taglines,ChildCount',
      EnableUserData: 'true',
      EnableImageTypes: 'Primary,Backdrop',
      ImageTypeLimit: '1',
      SortBy: 'SortName',
      StartIndex: String(start),
      Limit: String(pageSize),
    });
    const r = await call(s, `/Items?${q}`, { timeout: 60000 });
    const items = r.Items || [];
    out.push(...items.map((i) => normalize(s, libraryId, i)));
    if (items.length < pageSize || out.length >= (r.TotalRecordCount ?? 0)) break;
  }
  return out;
}

export async function randomEpisode(s, showId, unwatchedOnly) {
  const q = new URLSearchParams({ userId: s.userId, Fields: 'Overview', EnableUserData: 'true', EnableImageTypes: 'Primary' });
  const r = await call(s, `/Shows/${encodeURIComponent(showId)}/Episodes?${q}`);
  let eps = (r.Items || []).filter((e) => e.LocationType !== 'Virtual');
  const unwatched = eps.filter((e) => !e.UserData?.Played);
  if (unwatchedOnly && unwatched.length) eps = unwatched;
  if (!eps.length) return null;
  const e = eps[Math.floor(Math.random() * eps.length)];
  return {
    id: e.Id,
    title: e.Name,
    season: e.ParentIndexNumber ?? null,
    episode: e.IndexNumber ?? null,
    overview: e.Overview || '',
    watched: !!e.UserData?.Played,
    runtime: e.RunTimeTicks ? Math.round(e.RunTimeTicks / 600000000) : null,
    still: e.ImageTags?.Primary ? img(e.Id, 'Primary', e.ImageTags.Primary) : null,
    playUrl: `${watchBase(s)}/web/#/details?id=${e.Id}&serverId=${s.serverId}`,
    total: eps.length,
  };
}

const IMG_TYPES = new Set(['Primary', 'Backdrop']);

export async function image(s, q) {
  const id = String(q.id || '');
  const type = String(q.type || 'Primary');
  if (!/^[a-f0-9-]{16,40}$/i.test(id) || !IMG_TYPES.has(type)) throw new HttpError(400, 'Bad image request');
  const width = Math.max(120, Math.min(Number(q.w) || (type === 'Backdrop' ? 1280 : 500), 1600));
  const path = type === 'Backdrop' ? 'Backdrop/0' : 'Primary';
  const tag = q.tag ? `&tag=${encodeURIComponent(q.tag)}` : '';
  return rawFetch(`${s.url}/Items/${id}/Images/${path}?maxWidth=${width}&quality=88${tag}`, {
    headers: { Authorization: authHeader(s.deviceId, s.token), Accept: 'image/*' },
  });
}

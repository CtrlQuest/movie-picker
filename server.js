import { settings } from './src/env.js'; // first: loads .env
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createSessionStore } from './src/sessions.js';
import { HttpError, normalizeServerUrl } from './src/http.js';
import { filterItems, computeFacets, sample, indexItem, matchesType } from './src/filters.js';
import { publicThemes } from './src/themes.js';
import * as jellyfin from './src/providers/jellyfin.js';
import * as plex from './src/providers/plex.js';
import * as demo from './src/providers/demo.js';

const __dirname = settings.root;
const PORT = settings.port;
const HOST = settings.host;
const DATA_DIR = settings.dataDir;
const CACHE_MINUTES = settings.cacheMinutes;
const SESSION_MS = settings.sessionDays * 24 * 60 * 60 * 1000;

fs.mkdirSync(DATA_DIR, { recursive: true });
const sessions = createSessionStore(path.join(DATA_DIR, 'sessions.json'), { maxIdleMs: SESSION_MS });

// A stable Plex client identifier for this install.
const configFile = path.join(DATA_DIR, 'config.json');
let config = {};
try {
  config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
} catch {}
if (!config.plexClientId) {
  config.plexClientId = `movie-picker-${crypto.randomUUID()}`;
  fs.writeFileSync(configFile, JSON.stringify(config, null, 2));
}

const PROVIDERS = { jellyfin, plex, demo };

const app = express();
app.disable('x-powered-by');
// Behind Cloudflare Tunnel / a reverse proxy, this lets us see the real visitor IP and that they used HTTPS.
// Default 'loopback' trusts only a proxy on this machine (cloudflared running locally).
app.set('trust proxy', settings.trustProxy);
app.use(express.json({ limit: '200kb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

/* ---------- sessions (cookie) ---------- */

// Every browser gets its own random session id in an HttpOnly cookie. Nobody shares a sign-in.
const COOKIE = 'mp_sid';
function readCookie(req) {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)mp_sid=([a-f0-9]+)/);
  return m ? m[1] : null;
}
function setCookie(req, res, sid) {
  const secure = req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.round(SESSION_MS / 1000)}${secure}`);
}
function clearCookie(req, res) {
  const secure = req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

app.use((req, _res, next) => {
  req.sid = readCookie(req);
  req.session = sessions.get(req.sid);
  if (req.session) sessions.touch(req.sid);
  next();
});

/* ---------- abuse limits (the site may be public) ---------- */

const attempts = new Map(); // `${bucket}|${ip}` -> timestamps
function limit(bucket, max, windowMinutes) {
  const windowMs = windowMinutes * 60 * 1000;
  return (req, _res, next) => {
    const key = `${bucket}|${req.ip}`;
    const now = Date.now();
    const recent = (attempts.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      return next(new HttpError(429, `Too many attempts. Wait ${windowMinutes} minutes and try again.`));
    }
    recent.push(now);
    attempts.set(key, recent);
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [k, list] of attempts) if (!list.some((t) => now - t < 60 * 60 * 1000)) attempts.delete(k);
}, 10 * 60 * 1000).unref();

/** Which media server address to use: the one typed in, or the configured default. Enforces ALLOWED_SERVERS. */
function serverAddress(raw, { useDefault = true } = {}) {
  const value = String(raw || '').trim() || (useDefault ? settings.jellyfinUrl : '');
  if (!value) throw new HttpError(400, 'Enter your server address.');
  const normalized = normalizeServerUrl(value);
  if (settings.allowedServers.length) {
    const u = new URL(normalized);
    const ok = settings.allowedServers.some((a) => a === u.host.toLowerCase() || a === u.hostname.toLowerCase());
    if (!ok) throw new HttpError(403, "This site isn't set up to connect to that server.");
  }
  return normalized;
}

/** Get (or start) a session for an in-progress sign-in. */
function scratch(req, res) {
  if (!req.session) {
    req.sid = sessions.create({});
    req.session = sessions.get(req.sid);
    setCookie(req, res, req.sid);
  }
  return req.session;
}

function signIn(req, res, auth) {
  // Always issue a fresh session id on sign-in.
  if (req.sid) sessions.delete(req.sid);
  const sid = sessions.create(auth);
  setCookie(req, res, sid);
  return sessions.get(sid);
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function requireAuth(req, _res, next) {
  if (!req.session?.provider) return next(new HttpError(401, 'Not signed in'));
  req.provider = PROVIDERS[req.session.provider];
  next();
}

const me = (s) => ({
  signedIn: true,
  provider: s.provider,
  serverName: s.serverName,
  userName: s.userName,
});

/* ---------- library cache ---------- */

const cache = new Map(); // key -> { at, promise }
const cacheKey = (s, extra) => `${s.provider}|${s.url || ''}|${s.userId || s.token || ''}|${extra}`;

function cached(key, refresh, load) {
  const hit = cache.get(key);
  if (hit && !refresh && Date.now() - hit.at < CACHE_MINUTES * 60000) return hit.promise;
  const promise = load();
  cache.set(key, { at: Date.now(), promise });
  promise.catch(() => cache.delete(key));
  return promise;
}

const getLibraries = (s, refresh) => cached(cacheKey(s, 'libs'), refresh, () => PROVIDERS[s.provider].listLibraries(s));
const getItems = (s, libId, refresh) =>
  cached(cacheKey(s, `lib:${libId}`), refresh, async () => (await PROVIDERS[s.provider].listItems(s, libId)).map(indexItem));

/* ---------- auth routes ---------- */

app.get('/api/me', (req, res) => {
  res.json(req.session?.provider ? me(req.session) : { signedIn: false });
});

app.post('/api/logout', wrap(async (req, res) => {
  const s = req.session;
  if (s?.provider) await PROVIDERS[s.provider].logout(s).catch(() => {});
  if (req.sid) sessions.delete(req.sid);
  clearCookie(req, res);
  res.json({ ok: true });
}));

/** What the sign-in page needs to know about this install. Never includes internal addresses. */
app.get('/api/config', (_req, res) => {
  res.json({
    jellyfin: { preset: !!settings.jellyfinUrl, locked: !!settings.jellyfinUrl && settings.allowedServers.length > 0 },
  });
});

app.post('/api/demo', limit('demo', 30, 10), (req, res) => {
  const s = signIn(req, res, { provider: 'demo', serverName: 'Demo library', userName: 'Guest' });
  res.json(me(s));
});

// Jellyfin
app.post('/api/jellyfin/probe', limit('probe', 30, 10), wrap(async (req, res) => {
  const info = await jellyfin.probe(serverAddress(req.body.url));
  // When the address came from the server's settings, don't reveal it to the browser.
  if (!req.body.url && settings.jellyfinUrl) info.url = '';
  res.json(info);
}));

app.post('/api/jellyfin/login', limit('login', 10, 10), wrap(async (req, res) => {
  const { url, username, password } = req.body;
  if (!username) throw new HttpError(400, 'Enter your username.');
  const auth = await jellyfin.login(serverAddress(url), username, password);
  res.json(me(signIn(req, res, auth)));
}));

app.post('/api/jellyfin/quickconnect', limit('login', 10, 10), wrap(async (req, res) => {
  const qc = await jellyfin.quickConnectStart(serverAddress(req.body.url));
  scratch(req, res);
  sessions.update(req.sid, { jfQuickConnect: qc });
  res.json({ code: qc.code, serverName: qc.serverName });
}));

app.get('/api/jellyfin/quickconnect', wrap(async (req, res) => {
  const qc = req.session?.jfQuickConnect;
  if (!qc) throw new HttpError(400, 'No Quick Connect request in progress.');
  const auth = await jellyfin.quickConnectPoll(qc);
  if (!auth) return res.json({ status: 'pending' });
  res.json({ status: 'ok', ...me(signIn(req, res, auth)) });
}));

// Plex
app.post('/api/plex/pin', limit('login', 10, 10), wrap(async (req, res) => {
  const pin = await plex.createPin(config.plexClientId, req.body.forwardUrl);
  scratch(req, res);
  sessions.update(req.sid, { plexPinId: pin.pinId, plexServers: null, plexAccountToken: null });
  res.json({ authUrl: pin.authUrl });
}));

const publicServers = (list) => list.map(({ id, name, owned, online }) => ({ id, name, owned, online }));

app.get('/api/plex/pin', wrap(async (req, res) => {
  const s = req.session;
  if (!s?.plexPinId) throw new HttpError(400, 'No Plex sign-in in progress.');
  if (!s.plexAccountToken) {
    const token = await plex.checkPin(config.plexClientId, s.plexPinId);
    if (!token) return res.json({ status: 'pending' });
    sessions.update(req.sid, { plexAccountToken: token });
  }
  const { servers, userName } = await plex.listServers(config.plexClientId, sessions.get(req.sid).plexAccountToken);
  sessions.update(req.sid, { plexServers: servers, plexUserName: userName });
  res.json({ status: 'ok', userName, servers: publicServers(servers) });
}));

app.post('/api/plex/select', wrap(async (req, res) => {
  const s = req.session;
  const server = s?.plexServers?.find((x) => x.id === req.body.id);
  if (!server) throw new HttpError(400, 'Pick one of your Plex servers.');
  const auth = await plex.connectToServer(config.plexClientId, server, s.plexUserName);
  res.json(me(signIn(req, res, auth)));
}));

app.post('/api/plex/manual', limit('login', 10, 10), wrap(async (req, res) => {
  const auth = await plex.manual(config.plexClientId, serverAddress(req.body.url, { useDefault: false }), String(req.body.token || '').trim());
  res.json(me(signIn(req, res, auth)));
}));

/* ---------- picking ---------- */

app.get('/api/themes', (_req, res) => res.json(publicThemes()));

/* ---------- per-account preferences (hidden libraries) ---------- */

const prefsFile = path.join(DATA_DIR, 'prefs.json');
let prefs = {};
try {
  prefs = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
} catch {}
// One entry per account on a server, shared by every device that account signs in from.
const prefsKey = (s) => `${s.provider}|${s.url || s.machineId || 'demo'}|${s.userId || s.userName || ''}`;
const hiddenLibraries = (s) => new Set(prefs[prefsKey(s)]?.hiddenLibraries || []);

app.get('/api/libraries', requireAuth, wrap(async (req, res) => {
  const libs = await getLibraries(req.session, req.query.refresh === '1');
  const hidden = hiddenLibraries(req.session);
  res.json(libs.map((l) => ({ ...l, hidden: hidden.has(l.id) })));
}));

app.put('/api/libraries/hidden', requireAuth, wrap(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String).slice(0, 500) : null;
  if (!ids) throw new HttpError(400, 'Send the list of library ids to hide.');
  const libs = await getLibraries(req.session, false);
  const known = new Set(libs.map((l) => l.id));
  const next = ids.filter((id) => known.has(id));
  if (next.length >= libs.length) throw new HttpError(400, 'Keep at least one library visible.');
  const key = prefsKey(req.session);
  prefs[key] = { ...prefs[key], hiddenLibraries: next };
  await fs.promises.writeFile(prefsFile, JSON.stringify(prefs, null, 2));
  res.json(libs.map((l) => ({ ...l, hidden: next.includes(l.id) })));
}));

/** Every title in the visible, selected libraries, and the ones that match the filters. */
async function findMatches(s, { filters = {}, exclude = [], refresh = false }) {
  const hidden = hiddenLibraries(s);
  const libs = (await getLibraries(s, refresh)).filter((l) => !hidden.has(l.id));
  const wanted = Array.isArray(filters.libraries) && filters.libraries.length
    ? libs.filter((l) => filters.libraries.includes(l.id))
    : libs;
  const lists = await Promise.all(wanted.map((l) => getItems(s, l.id, refresh)));
  const seen = new Set();
  const all = [];
  for (const list of lists) for (const it of list) if (!seen.has(it.id)) (seen.add(it.id), all.push(it));
  const excluded = new Set((exclude || []).map(String));
  const matched = filterItems(all, filters).filter((it) => !excluded.has(it.id));
  return { all, matched };
}

// Everything that matches, for browsing the shelves. Tags are dropped to keep it light.
app.post('/api/browse', requireAuth, wrap(async (req, res) => {
  const { matched } = await findMatches(req.session, req.body || {});
  const items = matched
    .slice()
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base', ignorePunctuation: true }))
    .slice(0, 5000)
    .map(({ tags, ...rest }) => rest);
  res.json({ count: matched.length, items });
}));

app.post('/api/candidates', requireAuth, wrap(async (req, res) => {
  const { filters = {}, size = 16 } = req.body || {};
  const { all, matched } = await findMatches(req.session, req.body || {});
  res.json({
    count: matched.length,
    total: all.length,
    facets: computeFacets(all.filter((it) => matchesType(it, filters.type))),
    items: sample(matched, Math.max(1, Math.min(Number(size) || 16, 60))),
  });
}));

app.get('/api/episode', requireAuth, wrap(async (req, res) => {
  const ep = await req.provider.randomEpisode(req.session, String(req.query.showId || ''), req.query.unwatched === '1');
  if (!ep) throw new HttpError(404, 'That show has no episodes available.');
  res.json(ep);
}));

app.get('/api/image', requireAuth, wrap(async (req, res) => {
  const r = await req.provider.image(req.session, req.query);
  res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
  res.setHeader('Cache-Control', 'private, max-age=604800, immutable');
  res.end(Buffer.from(await r.arrayBuffer()));
}));

app.get('/api/demo/art/:id/:kind.svg', (req, res) => {
  const svg = demo.art(req.params.id, req.params.kind);
  if (!svg) return res.status(404).end();
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.end(svg);
});

app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));

/* ---------- static app ---------- */

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

/* ---------- errors ---------- */

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  let status = err.status || 500;
  // An upstream 401 while using a saved session means the token was revoked: sign out.
  if (status === 401 && err.upstream && req.session?.provider) {
    sessions.delete(req.sid);
    clearCookie(req, res);
    return res.status(401).json({ error: 'Your media server signed you out. Please sign in again.', signedOut: true });
  }
  if (err.upstream && status !== 401) status = 502;
  if (status >= 500 && !err.upstream) console.error(err);
  res.status(status).json({ error: err.message || 'Something went wrong' });
});

app.listen(PORT, HOST, () => {
  console.log(`Movie Picker running on http://localhost:${PORT}`);
  if (settings.jellyfinUrl) console.log(`  Jellyfin server: ${settings.jellyfinUrl}${settings.jellyfinPublicUrl ? ` (watch links use ${settings.jellyfinPublicUrl})` : ''}`);
  if (settings.allowedServers.length) console.log(`  Sign-in limited to: ${settings.allowedServers.join(', ')}`);
  else if (HOST !== '127.0.0.1' && HOST !== 'localhost') console.log('  Tip: set ALLOWED_SERVERS in .env before sharing this site publicly.');
});

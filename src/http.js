export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Fetch JSON with a timeout and friendly errors. */
export async function fetchJson(url, { method = 'GET', headers = {}, body, timeout = 20000 } = {}) {
  const r = await rawFetch(url, { method, headers, body, timeout });
  if (r.status === 204) return null;
  const text = await r.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(502, `Unexpected response from ${hostOf(url)} (not JSON). Is that the right server address?`);
  }
}

export async function rawFetch(url, { method = 'GET', headers = {}, body, timeout = 20000 } = {}) {
  let r;
  try {
    r = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
      redirect: 'follow',
    });
  } catch (e) {
    const code = e?.cause?.code || e?.name || e?.message;
    const why = code === 'TimeoutError' ? 'timed out' : code;
    throw new HttpError(502, `Couldn't reach ${hostOf(url)} (${why}).`);
  }
  if (!r.ok) {
    const text = await r.text().catch(() => '');
    const err = new HttpError(r.status, `${hostOf(url)} answered ${r.status}${text && text.length < 200 ? `: ${text}` : ''}`);
    err.upstream = true;
    throw err;
  }
  return r;
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** Normalise a user-typed server address: add a scheme, strip /web/... and trailing slashes. */
export function normalizeServerUrl(input) {
  let s = String(input || '').trim();
  if (!s) throw new HttpError(400, 'Enter your server address.');
  if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
  let u;
  try {
    u = new URL(s);
  } catch {
    throw new HttpError(400, `"${input}" doesn't look like a server address.`);
  }
  u.hash = '';
  u.search = '';
  u.pathname = u.pathname.replace(/\/web(\/.*)?$/i, '').replace(/\/+$/, '');
  return u.toString().replace(/\/+$/, '');
}

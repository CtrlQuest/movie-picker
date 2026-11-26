// Loads .env (if present) and exposes the settings the server uses.
// Real environment variables always win over values in the file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeServerUrl } from './http.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = process.env.ENV_FILE || path.join(root, '.env');

try {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    if (/^\s*(#|$)/.test(line)) continue;
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    const quoted = value.match(/^(['"])(.*)\1$/);
    if (quoted) value = quoted[2];
    else value = value.replace(/\s+#.*$/, '');
    if (!(m[1] in process.env)) process.env[m[1]] = value;
  }
} catch {
  // No .env file: defaults and real environment variables only.
}

const url = (v) => {
  if (!v) return null;
  try {
    return normalizeServerUrl(v);
  } catch {
    console.warn(`Ignoring invalid server address: ${v}`);
    return null;
  }
};

function trustProxy(v) {
  if (v === undefined || v === '') return 'loopback';
  if (v === 'true') return true;
  if (v === 'false') return false;
  return /^\d+$/.test(v) ? Number(v) : v;
}

export const settings = {
  root,
  port: Number(process.env.PORT) || 3000,
  host: process.env.HOST || '0.0.0.0',
  dataDir: process.env.DATA_DIR || path.join(root, 'data'),
  cacheMinutes: Number(process.env.CACHE_MINUTES) || 15,
  sessionDays: Number(process.env.SESSION_DAYS) || 30,
  trustProxy: trustProxy(process.env.TRUST_PROXY),
  // The Jellyfin server people sign in to. Pre-fills the sign-in page.
  jellyfinUrl: url(process.env.JELLYFIN_URL),
  // The address people's browsers use for "Watch on Jellyfin" links, if different (e.g. your public domain).
  jellyfinPublicUrl: url(process.env.JELLYFIN_PUBLIC_URL),
  // Hosts this server may connect to for sign-in. Empty = any. Set it when the site is public.
  allowedServers: (process.env.ALLOWED_SERVERS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
};

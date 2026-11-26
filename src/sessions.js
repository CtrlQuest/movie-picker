import fs from 'node:fs';
import crypto from 'node:crypto';

const HOUR = 60 * 60 * 1000;

/**
 * Tiny persistent session store (JSON file), so a server restart doesn't sign everyone out.
 * Each browser gets its own random session id in an HttpOnly cookie; nothing is shared between browsers.
 * Signed-in sessions expire after `maxIdleMs` without use; half-finished sign-ins after an hour.
 */
export function createSessionStore(file, { maxIdleMs = 30 * 24 * HOUR } = {}) {
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    data = {};
  }
  let timer = null;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      fs.writeFile(file, JSON.stringify(data), { mode: 0o600 }, (err) => {
        if (err) console.error('Could not save sessions:', err.message);
      });
    }, 200);
  };
  const expired = (s, now = Date.now()) => {
    const last = s.lastSeen || s.created || 0;
    return now - last > (s.provider ? maxIdleMs : HOUR);
  };
  const prune = () => {
    let changed = false;
    for (const [sid, s] of Object.entries(data)) {
      if (expired(s)) {
        delete data[sid];
        changed = true;
      }
    }
    if (changed) save();
  };
  prune();
  setInterval(prune, 6 * HOUR).unref();

  return {
    get(sid) {
      if (!sid || !Object.hasOwn(data, sid)) return null;
      const s = data[sid];
      if (expired(s)) {
        delete data[sid];
        save();
        return null;
      }
      return s;
    },
    /** Mark a session as used (written at most every 10 minutes). */
    touch(sid) {
      const s = data[sid];
      if (s && Date.now() - (s.lastSeen || 0) > 10 * 60 * 1000) {
        s.lastSeen = Date.now();
        save();
      }
    },
    create(initial = {}) {
      const sid = crypto.randomBytes(24).toString('hex');
      data[sid] = { ...initial, created: Date.now(), lastSeen: Date.now() };
      save();
      return sid;
    },
    update(sid, patch) {
      if (!data[sid]) return;
      data[sid] = { ...data[sid], ...patch };
      save();
    },
    delete(sid) {
      delete data[sid];
      save();
    },
  };
}

// Three slot-machine reels of title "tickets". Each reel lands on a different pick.
import { icon } from './icons.js';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

const ABOVE = 2; // cards kept above the payline card
const BELOW = 2;

export function sizedImage(url, w) {
  if (!url) return null;
  return `${url}${url.includes('?') ? '&' : '?'}w=${w}`;
}

export function fmtRuntime(min) {
  if (!min) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
}

export function ticketMeta(item) {
  const bits = [];
  if (item.year) bits.push(String(item.year));
  if (item.type === 'show' && item.seasons) bits.push(`${item.seasons} season${item.seasons === 1 ? '' : 's'}`);
  else if (item.type === 'movie' && item.runtime) bits.push(fmtRuntime(item.runtime));
  return bits.join(' · ');
}

/** One title rendered as a cinema ticket. */
export function ticket(item) {
  const el = document.createElement('div');
  el.className = `ticket ticket--${item.type}`;
  const art = document.createElement('div');
  art.className = 'ticket-art';
  if (item.poster) {
    const img = new Image();
    img.decoding = 'async';
    img.alt = '';
    img.draggable = false;
    img.src = sizedImage(item.poster, 240);
    art.append(img);
  } else {
    art.textContent = item.title.slice(0, 1);
  }
  // Video-store shelf stickers. Only the retro look shows them.
  const thisYear = new Date().getFullYear();
  const sticker = item.year && item.year >= thisYear - 1 ? ['New release', 'new'] : item.rating >= 8 ? ['Staff pick', 'pick'] : null;
  if (sticker) {
    const s = document.createElement('span');
    s.className = `sticker sticker--${sticker[1]}`;
    s.textContent = sticker[0];
    art.append(s);
  }
  const body = document.createElement('div');
  body.className = 'ticket-body';
  const kind = document.createElement('span');
  kind.className = 'ticket-kind';
  kind.append(icon(item.type === 'show' ? 'tv' : 'film', { size: 13 }), item.type === 'show' ? 'TV' : 'Film');
  const title = document.createElement('h3');
  title.className = 'ticket-title';
  title.textContent = item.title;
  const meta = document.createElement('p');
  meta.className = 'ticket-meta';
  meta.textContent = ticketMeta(item);
  body.append(kind, title, meta);
  el.append(art, body);
  return el;
}

export class SlotMachine {
  /**
   * @param {HTMLElement} root
   * @param {{reels?: number, onTick?: Function, onLand?: Function, onSelect?: Function, onHoldChange?: Function}} opts
   */
  constructor(root, opts = {}) {
    this.root = root;
    this.n = opts.reels || 3;
    this.onTick = opts.onTick || (() => {});
    this.onLand = opts.onLand || (() => {});
    this.onSelect = opts.onSelect || (() => {});
    this.onHoldChange = opts.onHoldChange || (() => {});
    this.onWin = opts.onWin || (() => {});
    this.mode = opts.mode || 'jackpot'; // 'quick' (1 reel) | 'jackpot' (3 reels line up) | 'shortlist' (3 picks)
    this.pool = [];
    this.landed = Array(this.n).fill(null);
    this.held = Array(this.n).fill(false);
    this.selected = -1;
    this.spinning = false;
    this.reels = [];
    this.build();
    new ResizeObserver(() => this.measure()).observe(root);
  }

  build() {
    this.root.replaceChildren();
    for (let i = 0; i < this.n; i++) {
      const el = document.createElement('div');
      el.className = 'reel';
      const win = document.createElement('div');
      win.className = 'reel-window';
      const strip = document.createElement('div');
      strip.className = 'reel-strip';
      win.append(strip);
      const frame = document.createElement('div');
      frame.className = 'reel-frame';
      frame.setAttribute('aria-hidden', 'true');
      const pick = document.createElement('button');
      pick.className = 'reel-pick';
      pick.type = 'button';
      pick.disabled = true;
      pick.addEventListener('click', () => this.select(i));
      const hold = document.createElement('button');
      hold.className = 'reel-hold';
      hold.type = 'button';
      hold.disabled = true;
      hold.setAttribute('aria-pressed', 'false');
      hold.addEventListener('click', () => this.toggleHold(i));
      el.append(win, frame, pick, hold);
      this.root.append(el);
      this.reels.push({ el, win, strip, pick, hold, items: [], center: 0, y: 0 });
      this.paintHold(i);
    }
    this.winFlag = document.createElement('div');
    this.winFlag.className = 'win-flag';
    this.winFlag.setAttribute('aria-hidden', 'true');
    this.winFlag.textContent = 'Winner';
    this.root.append(this.winFlag);
    this.root.dataset.mode = this.mode;
  }

  /** Reels that take part in a spin for the current mode. */
  get activeReels() {
    return this.mode === 'quick' ? [0] : this.reels.map((_, i) => i);
  }

  setMode(mode) {
    if (this.spinning || mode === this.mode) return;
    this.mode = mode;
    this.root.dataset.mode = mode;
    this.root.classList.remove('is-jackpot');
    this.held.fill(false);
    this.reels.forEach((_, i) => this.paintHold(i));
    this.landed.fill(null);
    this.select(-1);
    this.setPool(this.pool);
    requestAnimationFrame(() => this.measure());
  }

  /* ---------- geometry ---------- */

  measure() {
    const r0 = this.reels[0];
    const card = r0.strip.firstElementChild;
    if (!card) return;
    this.cardH = card.offsetHeight;
    this.pitch = this.cardH + parseFloat(getComputedStyle(r0.strip).rowGap || '0');
    this.winH = r0.win.clientHeight;
    for (const r of this.reels) if (!r.anim) this.place(r, r.center);
    const frame = r0.el.querySelector('.reel-frame');
    this.root.style.setProperty('--payline-y', `${frame.offsetTop + frame.offsetHeight / 2}px`);
    this.root.style.setProperty('--frame-top', `${frame.offsetTop}px`);
  }

  offsetFor(k) {
    return this.winH / 2 - (k * this.pitch + this.cardH / 2);
  }

  place(r, k) {
    r.center = k;
    r.y = this.offsetFor(k);
    r.strip.style.transform = `translate3d(0, ${r.y}px, 0)`;
  }

  render(r, items, center) {
    r.items = items;
    r.strip.replaceChildren(...items.map(ticket));
    if (!this.cardH) this.measure();
    this.place(r, center);
  }

  /* ---------- data ---------- */

  randomSequence(count, avoid = new Set()) {
    const out = [];
    const pool = this.pool.length > 1 ? this.pool : this.pool.concat(this.pool);
    for (let i = 0; i < count; i++) {
      let it;
      let tries = 0;
      do it = pickRandom(pool);
      while (tries++ < 6 && (it.id === out[i - 1]?.id || avoid.has(it.id)));
      out.push(it);
    }
    return out;
  }

  /** Distinct picks where the pool allows it. */
  pickTargets(count, exclude) {
    const fresh = this.pool.filter((it) => !exclude.has(it.id));
    const source = fresh.length ? fresh : this.pool;
    const shuffled = source.slice().sort(() => Math.random() - 0.5);
    const out = [];
    for (let i = 0; i < count; i++) out.push(shuffled[i % shuffled.length]);
    return out;
  }

  /**
   * New candidate pool. Reels that aren't held go back to an idle shuffle,
   * unless `reset` is false (used when one reel is about to be re-spun).
   */
  setPool(items, { reset = true } = {}) {
    this.pool = items;
    if (this.spinning || !reset) return;
    const keep = new Set(this.landed.filter((x, i) => x && this.held[i]).map((x) => x.id));
    const centers = this.pickTargets(this.n, keep);
    this.reels.forEach((r, i) => {
      if (this.held[i] && this.landed[i]) return;
      this.landed[i] = null;
      r.el.classList.remove('is-landed', 'is-selected');
      this.root.classList.remove('is-jackpot');
      if (!items.length) {
        r.items = [];
        r.strip.replaceChildren();
        return;
      }
      const around = this.randomSequence(ABOVE + BELOW, new Set([centers[i].id]));
      this.render(r, [...around.slice(0, ABOVE), centers[i], ...around.slice(ABOVE)], ABOVE);
      if (!reducedMotion()) r.strip.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    });
    if (this.selected >= 0 && !this.landed[this.selected]) this.select(-1);
    this.syncButtons();
  }

  /* ---------- spinning ---------- */

  /**
   * Spin every reel that isn't held, or only reel `only`.
   * Resolves with the landed items once the last reel stops.
   */
  async spin({ only = null } = {}) {
    if (this.spinning || !this.pool.length) return null;
    const mode = this.mode;
    let active = this.activeReels;
    if (mode === 'shortlist') active = active.filter((i) => (only != null ? i === only : !this.held[i]));
    if (!active.length) return null;
    this.spinning = true;
    this.root.classList.add('is-spinning');
    this.root.classList.remove('is-jackpot');
    this.select(-1);
    const keep = new Set(this.landed.filter((x, i) => x && !active.includes(i)).map((x) => x.id));
    // Jackpot: every reel heads for the same title. Shortlist: a different title per reel.
    const targets = mode === 'jackpot' ? Array(active.length).fill(this.pickTargets(1, keep)[0]) : this.pickTargets(active.length, keep);
    active.forEach((i) => {
      this.landed[i] = null;
      this.reels[i].el.classList.remove('is-landed');
    });
    this.syncButtons();
    const reduced = reducedMotion();
    await Promise.all(active.map((ri, order) => this.spinReel(ri, targets[order], order, reduced)));
    this.spinning = false;
    this.root.classList.remove('is-spinning');
    this.syncButtons();
    if (mode === 'jackpot') {
      this.measure();
      this.root.classList.add('is-jackpot');
      this.onWin(targets[0]);
    } else if (mode === 'quick') {
      this.onWin(targets[0]);
    }
    return this.landed.slice();
  }

  spinReel(ri, target, order, reduced) {
    const r = this.reels[ri];
    const hasCards = r.items.length > r.center && r.center >= ABOVE;
    const visible = hasCards ? r.items.slice(r.center - ABOVE, r.center + BELOW + 1) : this.randomSequence(ABOVE + BELOW + 1);
    const pads = this.randomSequence(ABOVE, new Set([target.id]));

    if (reduced || !this.pitch) {
      // No travel: the new ticket simply fades in, reels still landing left to right.
      return new Promise((resolve) => {
        setTimeout(() => {
          const below = this.randomSequence(BELOW, new Set([target.id]));
          this.render(r, [...pads, target, ...below], ABOVE);
          r.strip.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
          this.land(ri, target);
          resolve();
        }, 120 * order);
      });
    }

    const quick = this.mode === 'quick';
    const fillers = this.randomSequence(quick ? 9 : 12 + order * 6, new Set([target.id]));
    const items = [...pads, target, ...fillers, ...visible];
    const targetIdx = ABOVE;
    const startIdx = ABOVE + 1 + fillers.length + ABOVE;
    this.render(r, items, startIdx);

    const from = this.offsetFor(startIdx);
    const to = this.offsetFor(targetIdx);
    const travel = to - from;
    const windup = 10;
    const overshoot = Math.min(16, this.pitch * 0.12);
    const tWind = 120;
    // The last jackpot reel hangs on a little longer: two have matched, will the third?
    const tMain = quick ? 1150 : 1700 + order * 650 + (this.mode === 'jackpot' && order === 2 ? 450 : 0);
    const tSettle = 260;
    const total = tWind + tMain + tSettle;

    return new Promise((resolve) => {
      const t0 = performance.now();
      let lastY = from;
      let lastT = t0;
      let lastIndex = Math.round((this.winH / 2 - this.cardH / 2 - from) / this.pitch);
      r.anim = true;
      const frame = (now) => {
        const t = now - t0;
        let y;
        if (t < tWind) y = from - windup * easeInOut(t / tWind);
        else if (t < tWind + tMain) y = from - windup + (travel + windup + overshoot) * easeOutCubic((t - tWind) / tMain);
        else y = to + overshoot * (1 - easeInOut(Math.min(1, (t - tWind - tMain) / tSettle)));

        r.y = y;
        r.strip.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
        const dt = Math.max(1, now - lastT);
        const v = Math.abs(y - lastY) / dt; // px per ms
        const blur = Math.min(3.2, v * 0.9);
        r.win.style.filter = blur > 0.25 ? `blur(${blur.toFixed(2)}px)` : '';
        lastY = y;
        lastT = now;

        const idx = Math.round((this.winH / 2 - this.cardH / 2 - y) / this.pitch);
        if (idx !== lastIndex) {
          lastIndex = idx;
          this.onTick(v);
        }

        if (t < total) requestAnimationFrame(frame);
        else {
          r.anim = false;
          r.win.style.filter = '';
          // Trim the strip back to the cards you can see.
          this.render(r, items.slice(0, targetIdx + BELOW + 1), targetIdx);
          this.land(ri, target);
          resolve();
        }
      };
      requestAnimationFrame(frame);
    });
  }

  land(ri, item) {
    const r = this.reels[ri];
    this.landed[ri] = item;
    r.el.classList.add('is-landed');
    const card = r.strip.children[r.center];
    if (card && !reducedMotion()) {
      card.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.035)', offset: 0.35 }, { transform: 'scale(1)' }],
        { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
      );
    }
    this.onLand(ri, item);
  }

  /* ---------- picking & holding ---------- */

  select(i) {
    if (i >= 0 && (!this.landed[i] || this.spinning)) return;
    this.selected = i;
    this.reels.forEach((r, k) => {
      r.el.classList.toggle('is-selected', k === i);
      r.pick.setAttribute('aria-pressed', String(k === i));
    });
    this.onSelect(i, i >= 0 ? this.landed[i] : null);
  }

  toggleHold(i) {
    if (!this.landed[i] || this.spinning) return;
    this.held[i] = !this.held[i];
    this.paintHold(i);
    this.onHoldChange(this.held.slice());
  }

  releaseAll() {
    this.held.fill(false);
    this.reels.forEach((_, i) => this.paintHold(i));
    this.onHoldChange(this.held.slice());
  }

  paintHold(i) {
    const r = this.reels[i];
    const on = this.held[i];
    r.el.classList.toggle('is-held', on);
    r.hold.setAttribute('aria-pressed', String(on));
    r.hold.replaceChildren(icon(on ? 'lock' : 'lock-open', { size: 15 }), on ? 'Held' : 'Hold');
  }

  syncButtons() {
    this.reels.forEach((r, i) => {
      const item = this.landed[i];
      r.pick.disabled = !item || this.spinning;
      r.pick.setAttribute('aria-label', item ? `Show details for ${item.title}` : 'Not landed yet');
      r.hold.disabled = !item || this.spinning || this.mode !== 'shortlist';
    });
  }

  get allHeld() {
    return this.mode === 'shortlist' && this.held.every(Boolean);
  }
}

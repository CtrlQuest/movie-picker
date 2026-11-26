// Retro look: a blind draw. Face-down golden tickets fanned on the counter; pull one to find tonight's film.
import { sizedImage, ticketMeta } from './reels.js';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class TicketDraw {
  /**
   * @param {HTMLElement} root  element that holds the fan of tickets
   * @param {{onPull?: Function, onReveal?: Function}} opts
   */
  constructor(root, opts = {}) {
    this.root = root;
    this.onPull = opts.onPull || (() => {});
    this.onReveal = opts.onReveal || (() => {});
    this.items = [];
    this.busy = false;
    this.revealed = null;
    new ResizeObserver(() => this.layout()).observe(root);
  }

  get count() {
    return this.root.clientWidth < 520 ? 5 : 7;
  }

  /** Lay a fresh fan of face-down tickets, each secretly holding a different title. */
  deal(pool) {
    if (this.busy) return;
    const shuffled = pool.slice().sort(() => Math.random() - 0.5);
    this.items = shuffled.slice(0, Math.min(this.count, shuffled.length));
    this.revealed = null;
    this.root.classList.remove('has-reveal');
    this.root.replaceChildren(
      ...this.items.map((_, i) => {
        const slip = document.createElement('button');
        slip.type = 'button';
        slip.className = 'slip';
        slip.setAttribute('aria-label', `Pull ticket ${i + 1} of ${this.items.length}`);
        slip.innerHTML =
          '<span class="slip-inner">' +
          '<span class="slip-back" aria-hidden="true"><span class="slip-admit">Admit one</span><span class="slip-q">?</span><span class="slip-admit">No peeking</span></span>' +
          '<span class="slip-front"></span>' +
          '</span>';
        slip.addEventListener('click', () => this.pull(i));
        return slip;
      }),
    );
    this.layout();
    if (!reducedMotion()) {
      [...this.root.children].forEach((slip, i) =>
        slip.animate([{ opacity: 0, translate: '0 24px' }, { opacity: 1, translate: '0 0' }], {
          duration: 320,
          delay: 30 + i * 35 - i * i * 1.5,
          easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
          fill: 'backwards',
        }),
      );
    }
  }

  /** Fan positions: a shallow arc, centre ticket highest. */
  layout() {
    const slips = [...this.root.querySelectorAll('.slip:not(.is-pulled)')];
    const n = slips.length;
    const w = this.root.clientWidth;
    const spread = Math.min(w / (n + 1.4), 118);
    slips.forEach((slip, i) => {
      const k = i - (n - 1) / 2;
      slip.style.setProperty('--x', `${(k * spread).toFixed(1)}px`);
      slip.style.setProperty('--y', `${(k * k * 4).toFixed(1)}px`);
      slip.style.setProperty('--rot', `${(k * 6).toFixed(1)}deg`);
      slip.style.zIndex = String(10 - Math.abs(Math.round(k)));
    });
  }

  pullRandom() {
    const open = [...this.root.querySelectorAll('.slip:not(.is-pulled)')];
    if (!open.length) return;
    const slip = open[Math.floor(Math.random() * open.length)];
    this.pull([...this.root.children].indexOf(slip));
  }

  async pull(i) {
    if (this.busy || this.revealed) return;
    const item = this.items[i];
    const slip = this.root.children[i];
    if (!item || !slip) return;
    this.busy = true;
    this.onPull(item);

    // Only now does the ticket learn what it says.
    this.fillFront(slip.querySelector('.slip-front'), item);
    slip.classList.add('is-pulled');
    slip.setAttribute('aria-label', `Tonight's feature: ${item.title}`);
    this.root.classList.add('has-reveal');
    [...this.root.children].forEach((s) => s !== slip && (s.tabIndex = -1));

    if (reducedMotion()) {
      slip.classList.add('is-flipped', 'is-centred');
      await wait(150);
    } else {
      // Fly from the fan to the middle of the counter, then turn it over.
      const box = this.root.getBoundingClientRect();
      const r = slip.getBoundingClientRect();
      const dx = box.left + box.width / 2 - (r.left + r.width / 2);
      const dy = box.top + box.height * 0.38 - (r.top + r.height / 2);
      const x = parseFloat(slip.style.getPropertyValue('--x')) || 0;
      const y = parseFloat(slip.style.getPropertyValue('--y')) || 0;
      const rot = parseFloat(slip.style.getPropertyValue('--rot')) || 0;
      const lift = slip.animate(
        [
          { transform: `translate(calc(-50% + ${x}px), ${y}px) rotate(${rot}deg)` },
          { transform: `translate(calc(-50% + ${x}px), ${y - 26}px) rotate(${rot}deg) scale(1.05)`, offset: 0.25 },
          { transform: `translate(calc(-50% + ${x + dx}px), ${y + dy}px) rotate(0deg) scale(1.75)` },
        ],
        { duration: 620, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'forwards' },
      );
      await lift.finished;
      slip.classList.add('is-flipped');
      await wait(560);
    }
    slip.classList.add('is-revealed');
    this.revealed = item;
    this.busy = false;
    this.onReveal(item);
  }

  fillFront(front, item) {
    front.replaceChildren();
    const art = document.createElement('span');
    art.className = 'slip-art';
    if (item.poster) art.style.backgroundImage = `url("${sizedImage(item.poster, 200)}")`;
    const body = document.createElement('span');
    body.className = 'slip-body';
    const title = document.createElement('span');
    title.className = 'slip-title';
    title.textContent = item.title;
    const meta = document.createElement('span');
    meta.className = 'slip-meta';
    meta.textContent = ticketMeta(item) || (item.type === 'show' ? 'TV' : 'Film');
    const admit = document.createElement('span');
    admit.className = 'slip-foot';
    admit.textContent = 'Admit one · Tonight only';
    body.append(title, meta, admit);
    front.append(art, body);
  }
}

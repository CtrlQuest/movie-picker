import { itemMatchesTheme, normGenre } from './themes.js';

/** Add private search helpers to a normalised item (called once when a library is loaded). */
export function indexItem(item) {
  const g = new Set();
  for (const genre of item.genres || []) {
    const n = normGenre(genre);
    g.add(n);
    for (const part of n.split(/\s*(?:&|\/|,| and )\s*/)) if (part) g.add(normGenre(part));
  }
  Object.defineProperty(item, '_g', { value: g, enumerable: false });
  Object.defineProperty(item, '_title', { value: String(item.title || '').toLowerCase(), enumerable: false });
  Object.defineProperty(item, '_prose', { value: [item.tagline, item.overview].filter(Boolean).join('\n').toLowerCase(), enumerable: false });
  Object.defineProperty(item, '_tags', { value: (item.tags || []).map((t) => String(t).toLowerCase().trim()), enumerable: false });
  Object.defineProperty(item, '_text', {
    value: [item.title, item.tagline, item.overview, ...(item.tags || [])].filter(Boolean).join('\n').toLowerCase(),
    enumerable: false,
  });
  return item;
}

const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

export function matchesType(item, type) {
  return !type || type === 'any' || item.type === type;
}

export function filterItems(items, f = {}) {
  const genres = (f.genres || []).map(normGenre);
  const themes = f.themes || [];
  const yearFrom = num(f.yearFrom);
  const yearTo = num(f.yearTo);
  const minRating = num(f.minRating);
  const maxRuntime = num(f.maxRuntime);
  const search = String(f.search || '').trim().toLowerCase();

  return items.filter((it) => {
    if (!matchesType(it, f.type)) return false;
    if (genres.length) {
      const hit = (g) => it._g.has(g);
      if (f.genreMode === 'all' ? !genres.every(hit) : !genres.some(hit)) return false;
    }
    if (yearFrom && (!it.year || it.year < yearFrom)) return false;
    if (yearTo && (!it.year || it.year > yearTo)) return false;
    if (f.unwatched && it.watched) return false;
    if (minRating && (it.rating ?? 0) < minRating) return false;
    if (maxRuntime && it.type === 'movie' && it.runtime && it.runtime > maxRuntime) return false;
    if (themes.length && !themes.some((t) => itemMatchesTheme(it, t))) return false;
    if (search && !it._text.includes(search)) return false;
    return true;
  });
}

export function computeFacets(items) {
  const genres = new Map();
  let minYear = Infinity;
  let maxYear = -Infinity;
  let movies = 0;
  let shows = 0;
  for (const it of items) {
    for (const g of it.genres || []) genres.set(g, (genres.get(g) || 0) + 1);
    if (it.year) {
      minYear = Math.min(minYear, it.year);
      maxYear = Math.max(maxYear, it.year);
    }
    if (it.type === 'movie') movies++;
    else shows++;
  }
  return {
    genres: [...genres].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    minYear: Number.isFinite(minYear) ? minYear : null,
    maxYear: Number.isFinite(maxYear) ? maxYear : null,
    movies,
    shows,
  };
}

/** Uniform random sample without replacement (partial Fisher–Yates). */
export function sample(items, n) {
  const a = items.slice();
  const k = Math.min(n, a.length);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(Math.random() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, k);
}

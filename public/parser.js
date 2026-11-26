// Turns "a 90s comedy I haven't seen" into filters. Deliberately simple and forgiving.

const GENRE_WORDS = [
  ['comedy', ['comedy', 'comedies', 'funny', 'hilarious', 'laugh', 'laughs', 'sitcom', 'sitcoms']],
  ['horror', ['horror', 'horrors', 'slasher', 'gore']],
  ['sci-fi', ['sci-fi', 'scifi', 'sci fi', 'science fiction', 'science-fiction']],
  ['romance', ['romance', 'romances', 'romantic']],
  ['animation', ['animation', 'animated', 'cartoon', 'cartoons', 'anime', 'pixar-style']],
  ['documentary', ['documentary', 'documentaries', 'doc', 'docs', 'docuseries']],
  ['thriller', ['thriller', 'thrillers', 'suspense', 'suspenseful']],
  ['action', ['action', 'explosions', 'action-packed']],
  ['adventure', ['adventure', 'adventures', 'adventurous']],
  ['crime', ['crime', 'gangster', 'gangsters', 'mob', 'mafia', 'detective', 'cop']],
  ['war', ['war', 'military']],
  ['western', ['western', 'westerns', 'cowboy', 'cowboys']],
  ['music', ['musical', 'musicals', 'music']],
  ['fantasy', ['fantasy', 'magic', 'magical', 'dragons']],
  ['mystery', ['mystery', 'mysteries', 'whodunit', 'whodunnit']],
  ['drama', ['drama', 'dramas', 'dramatic', 'tearjerker']],
  ['history', ['history', 'historical', 'period piece']],
  ['family', ['family-friendly']],
  ['kids', ['kids show', "kids' show", 'for kids']],
  ['reality', ['reality', 'reality tv']],
];

const COMBOS = [
  [/\brom-?coms?\b|\bromantic comed(y|ies)\b/, ['romance', 'comedy']],
  [/\bhorror[- ]comed(y|ies)\b|\bscary funny\b/, ['horror', 'comedy']],
  [/\baction[- ]comed(y|ies)\b/, ['action', 'comedy']],
  [/\bspace opera\b/, ['sci-fi', 'adventure']],
];

const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const word = (w) => new RegExp(`(^|[^a-z0-9])${esc(w)}(?![a-z0-9])`, 'i');

function decadeStart(prefix, digit) {
  const d = Number(digit);
  if (prefix) return Number(prefix) * 100 + d * 10;
  return d >= 3 ? 1900 + d * 10 : 2000 + d * 10;
}

function normalizeGenre(g) {
  return g.toLowerCase().replace(/science[\s-]*fiction/g, 'sci-fi').replace(/sci[\s-]?fi/g, 'sci-fi');
}

/**
 * @param {string} input
 * @param {{genres: string[], themes: {id,label,aliases}[]}} ctx  genres = genre names that exist in the library
 * @returns {{filters: object, understood: string[]}}
 */
export function parseRequest(input, ctx) {
  let text = ` ${String(input || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ')} `;
  const f = { type: 'any', themes: [], genres: [], genreMode: 'any', yearFrom: null, yearTo: null, unwatched: false, minRating: 0, maxRuntime: 0 };
  const understood = [];
  const eat = (re) => {
    const m = text.match(re);
    if (m) text = text.replace(re, ' ');
    return m;
  };

  // ---- watched state (before "new" so "new to me" isn't read as "recent") ----
  if (eat(/\b(unwatched|unseen|not (yet )?(seen|watched)|haven'?t (seen|watched)( yet)?|have not (seen|watched)|never (seen|watched)|new to me|i'?ve not seen)\b/)) {
    f.unwatched = true;
    understood.push('Unwatched');
  }

  // ---- type ----
  const isMovie = /\b(movies?|films?|flicks?|cinema)\b/.test(text);
  const isShow = /\b(shows?|series|tv|television|episodes?|sitcoms?|binge|season)\b/.test(text);
  if (isMovie && !isShow) f.type = 'movie';
  if (isShow && !isMovie) f.type = 'show';
  if (f.type !== 'any') understood.push(f.type === 'movie' ? 'Films' : 'TV');

  // ---- years ----
  const thisYear = new Date().getFullYear();
  let m;
  if ((m = eat(/\b(?:between|from)\s+((?:19|20)\d\d)\s*(?:and|to|-|–|until)\s*((?:19|20)\d\d)\b/)) || (m = eat(/\b((?:19|20)\d\d)\s*(?:-|–|to)\s*((?:19|20)\d\d)\b/))) {
    f.yearFrom = Math.min(+m[1], +m[2]);
    f.yearTo = Math.max(+m[1], +m[2]);
  } else if ((m = eat(/\b(?:before|pre|older than|earlier than)\s*-?\s*((?:19|20)\d\d)\b/))) {
    f.yearTo = +m[1] - 1;
  } else if ((m = eat(/\b(?:after|post|since|newer than|later than)\s*-?\s*((?:19|20)\d\d)\b/))) {
    f.yearFrom = /since/.test(m[0]) ? +m[1] : +m[1] + 1;
  } else if ((m = eat(/\b(?:the\s+)?(early|mid|late)?[\s-]*((?:19|20))?(\d)0'?s\b/))) {
    const start = decadeStart(m[2], m[3]);
    const part = m[1];
    f.yearFrom = part === 'late' ? start + 6 : part === 'mid' ? start + 3 : start;
    f.yearTo = part === 'early' ? start + 3 : part === 'mid' ? start + 6 : start + 9;
  } else if ((m = eat(/\b(?:from |in |released in |made in )?((?:19|20)\d\d)\b/))) {
    f.yearFrom = f.yearTo = +m[1];
  } else if ((m = eat(/\b(?:the\s+)?last\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+years?\b/))) {
    const n = NUM_WORDS[m[1]] || +m[1];
    f.yearFrom = thisYear - n;
  } else if (eat(/\b(new|newer|recent|latest|this year|modern)\b/)) {
    f.yearFrom = thisYear - 3;
  } else if (eat(/\b(classic|classics|old school|oldie|oldies|golden age|black and white|vintage)\b/)) {
    f.yearTo = 1979;
  } else if (eat(/\b(old|older)\b/)) {
    f.yearTo = 1999;
  }
  if (f.yearFrom || f.yearTo) {
    if (f.yearFrom && f.yearTo && f.yearFrom === f.yearTo) understood.push(`${f.yearFrom}`);
    else if (f.yearFrom && f.yearTo) understood.push(`${f.yearFrom}–${f.yearTo}`);
    else if (f.yearFrom) understood.push(`${f.yearFrom} or later`);
    else understood.push(`${f.yearTo} or earlier`);
  }

  // ---- length ----
  if ((m = eat(/\b(?:under|less than|shorter than|max|at most|no more than)\s+(\d+(?:\.\d+)?)\s*(h|hr|hrs|hours?|m|mins?|minutes?)\b/))) {
    const n = Number(m[1]);
    f.maxRuntime = m[2].startsWith('h') ? Math.round(n * 60) : Math.round(n);
  } else if ((m = eat(/\b(?:under|less than|shorter than)\s+(an?|one|two|three)\s+hours?\b/))) {
    f.maxRuntime = ({ a: 1, an: 1, one: 1, two: 2, three: 3 }[m[1]] || 2) * 60;
  } else if (eat(/\b(short|shortish|quick|not too long)\b/)) {
    f.maxRuntime = 100;
  }
  if (f.maxRuntime) understood.push(`Under ${f.maxRuntime} min`);

  // ---- rating ----
  if ((m = eat(/\b(?:rated|rating|score)?\s*(?:above|over|at least|>=?|\+)?\s*(\d(?:\.\d)?)\s*(?:\+|\/10|stars?|or (?:more|higher|better))(?![a-z0-9])/))) {
    f.minRating = Math.min(9.5, Number(m[1]));
  } else if (eat(/\b(good|great|highly rated|top rated|top-rated|well reviewed|acclaimed|best|excellent|masterpiece)\b/)) {
    f.minRating = 7;
  }
  if (f.minRating) understood.push(`${f.minRating}+ ★`);

  // ---- genre combos ----
  const wanted = new Set();
  for (const [re, keys] of COMBOS) {
    if (eat(re)) {
      keys.forEach((k) => wanted.add(k));
      f.genreMode = 'all';
    }
  }

  // ---- themes (longest alias first) ----
  const aliases = ctx.themes.flatMap((t) => (t.aliases || []).map((a) => [a, t])).sort((a, b) => b[0].length - a[0].length);
  for (const [alias, t] of aliases) {
    if (f.themes.includes(t.id)) continue;
    if (word(alias).test(text)) {
      text = text.replace(word(alias), ' ');
      f.themes.push(t.id);
      understood.push(t.label);
    }
  }

  // ---- genres ----
  for (const [key, words] of GENRE_WORDS) {
    if (words.some((w) => word(w).test(text))) {
      wanted.add(key);
      words.forEach((w) => (text = text.replace(word(w), ' ')));
    }
  }
  // Exact library genre names typed directly ("Western", "Film-Noir", ...)
  for (const g of ctx.genres) {
    if (g.length > 2 && word(g.toLowerCase()).test(text)) wanted.add(normalizeGenre(g));
  }
  const libGenres = ctx.genres.map((g) => [g, normalizeGenre(g)]);
  const missing = [];
  for (const key of wanted) {
    const hits = libGenres.filter(([, n]) => n === key || n.split(/\s*(?:&|\/|,)\s*/).includes(key)).map(([g]) => g);
    if (hits.length) f.genres.push(...hits.filter((h) => !f.genres.includes(h)));
    else missing.push(key);
  }
  if (f.genreMode === 'all') {
    // "romcom": one entry per concept so "all" means romance AND comedy, not every matching variant.
    f.genres = [...wanted].map((k) => libGenres.find(([, n]) => n === k)?.[0] || libGenres.find(([, n]) => n.includes(k))?.[0]).filter(Boolean);
  }
  if (f.genres.length) understood.push(...f.genres.slice(0, 4));

  return { filters: f, understood, missing };
}

export const EXAMPLES = [
  'a 90s comedy',
  'christmas movie',
  "a show I haven't seen",
  'short animated film',
  'spooky 80s horror',
  'highly rated sci-fi',
  'romcom from the 2000s',
  'something from 1999',
];

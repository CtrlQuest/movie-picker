/**
 * Themes are "vibes" that go beyond a single genre.
 *
 * Keyword evidence is scored so that one passing mention doesn't drag in the wrong films:
 *   strong word in the title ............ 3
 *   tag exactly equal to a strong word
 *     or to one of `tags` ............... 3
 *   strong word in tagline/overview ..... 2
 *   each different weak word (text/tag) . 1
 * An item has keyword evidence when its score is 2 or more (so weak words need two hits).
 * `not` phrases are blanked out first (e.g. the character "Lloyd Christmas").
 *
 * mode: 'keyword' (evidence), 'genre' (has a genre), 'either', 'both'. excludeGenres always removes.
 */
export const THEMES = [
  {
    id: 'christmas',
    label: 'Christmas',
    icon: 'tree-pine',
    mode: 'keyword',
    season: [11, 12],
    strong: [
      'christmas', 'christmastime', 'xmas', 'x-mas', 'santa claus', 'father christmas', 'st. nick', 'grinch', 'mistletoe',
      'yuletide', 'scrooge', 'christmas eve', 'holiday season', 'holiday spirit', 'christmas carol', 'kris kringle',
    ],
    weak: ['santa', 'reindeer', 'north pole', 'yule', 'nutcracker', 'snowman', 'sleigh', 'elves', 'elf', 'noel', 'gingerbread', 'carolers', 'stocking', 'holiday', 'holidays', 'chimney'],
    tags: ['christmas special', 'christmas party', 'christmas tree', 'christmas movie', 'christmas music', 'christmas lights', 'christmas spirit', 'holiday special'],
    not: ['lloyd christmas', 'christmas island', 'christmas present'],
    aliases: ['christmas', 'xmas', 'festive', 'holiday', 'holidays', 'santa', 'christmassy', 'christmasy'],
  },
  {
    id: 'spooky',
    label: 'Spooky',
    icon: 'ghost',
    mode: 'either',
    season: [10],
    genres: ['Horror'],
    strong: [
      'halloween', 'haunted', 'haunting', 'haunted house', 'poltergeist', 'exorcism', 'exorcist', 'possessed', 'possession',
      'seance', 'séance', 'vampire', 'vampires', 'zombie', 'zombies', 'werewolf', 'werewolves', 'trick or treat', 'trick-or-treat',
    ],
    weak: ['ghost', 'ghosts', 'witch', 'witches', 'demonic', 'curse', 'cursed', 'graveyard', 'cemetery', 'undead', 'creepy', 'pumpkin'],
    tags: ['supernatural horror', 'ghost story', 'slasher'],
    aliases: ['halloween', 'spooky', 'scary', 'creepy', 'frightening', 'horror night'],
  },
  {
    id: 'date',
    label: 'Date night',
    icon: 'heart',
    mode: 'either',
    season: [2],
    genres: ['Romance'],
    strong: ['romantic comedy', 'romcom', 'rom-com'],
    tags: ['love story', 'romantic comedy', 'first love'],
    excludeGenres: ['Horror'],
    aliases: ['date', 'date night', 'romantic', 'valentine', 'valentines', "valentine's", 'love story'],
  },
  {
    id: 'family',
    label: 'Family night',
    icon: 'popcorn',
    mode: 'genre',
    genres: ['Family', 'Animation', 'Kids'],
    excludeGenres: ['Horror'],
    aliases: ['family', 'family night', 'kids', 'children', 'kid friendly', 'kid-friendly', 'all ages'],
  },
  {
    id: 'feelgood',
    label: 'Feel-good',
    icon: 'sun',
    mode: 'genre',
    genres: ['Comedy', 'Family', 'Music', 'Musical', 'Animation'],
    excludeGenres: ['Horror', 'War', 'Thriller', 'Crime'],
    aliases: ['feel good', 'feel-good', 'feelgood', 'cheerful', 'uplifting', 'cozy', 'cosy', 'light', 'happy'],
  },
  {
    id: 'mindbender',
    label: 'Mind-bender',
    icon: 'orbit',
    mode: 'keyword',
    strong: [
      'time travel', 'time loop', 'time-travel', 'time traveler', 'time traveller', 'parallel universe', 'alternate reality',
      'alternate universe', 'multiverse', 'lucid dream', 'paradox', 'mind-bending', 'mind bending', 'simulated reality', 'shared dream',
    ],
    weak: ['simulation', 'amnesia', 'memory loss', 'dreamscape', 'clone', 'clones', 'subconscious'],
    tags: ['nonlinear timeline', 'psychological thriller', 'mindfuck', 'plot twist', 'time loop', 'time travel'],
    excludeGenres: ['Family', 'Kids'],
    aliases: ['mind bender', 'mind-bender', 'mindbender', 'mind bending', 'mind-bending', 'twisty', 'trippy', 'cerebral'],
  },
  {
    id: 'space',
    label: 'Space',
    icon: 'rocket',
    mode: 'keyword',
    strong: ['outer space', 'space station', 'spaceship', 'starship', 'astronaut', 'astronauts', 'interstellar', 'spacecraft', 'cosmonaut', 'space travel', 'space mission', 'galactic', 'space opera'],
    weak: ['galaxy', 'planet', 'planets', 'mars', 'moon', 'orbit', 'alien', 'aliens', 'rocket', 'nasa', 'cosmos', 'asteroid'],
    tags: ['space', 'space war', 'spaceship', 'alien planet', 'space adventure'],
    aliases: ['space', 'outer space', 'aliens', 'galaxy', 'astronaut', 'astronauts'],
  },
  {
    id: 'superhero',
    label: 'Superheroes',
    icon: 'shield',
    mode: 'keyword',
    strong: ['superhero', 'superheroes', 'super hero', 'super-hero', 'avengers', 'batman', 'superman', 'spider-man', 'spiderman', 'x-men', 'justice league', 'dc comics', 'marvel comics'],
    weak: ['mutant', 'mutants', 'vigilante', 'comic book', 'superpowers', 'super powers', 'supervillain', 'marvel', 'costumed', 'secret identity'],
    tags: ['marvel cinematic universe (mcu)', 'dc extended universe (dceu)', 'superhero team', 'dc universe (dcu)', 'superhero teamup'],
    aliases: ['superhero', 'superheroes', 'super hero', 'marvel', 'dc', 'comic book', 'comic'],
  },
  {
    id: 'heist',
    label: 'Heist',
    icon: 'vault',
    mode: 'keyword',
    strong: ['heist', 'heists', 'bank robbery', 'bank job', 'con artist', 'con artists', 'con man', 'master thief', 'safecracker'],
    weak: ['robbery', 'robbers', 'casino', 'thief', 'thieves', 'steal', 'stealing', 'vault', 'loot', 'diamonds', 'getaway'],
    tags: ['heist', 'bank robbery', 'robbery', 'con artist', 'swindle', 'theft'],
    aliases: ['heist', 'robbery', 'caper', 'con'],
  },
  {
    id: 'truestory',
    label: 'True story',
    icon: 'scroll-text',
    mode: 'either',
    genres: ['History', 'Biography'],
    strong: ['true story', 'based on a true', 'based on the true', 'true events', 'biopic', 'inspired by the life', 'real-life story', 'incredible true'],
    weak: ['real-life', 'real life', 'historical', 'memoir'],
    tags: ['based on true story', 'biography', 'based on a true story', 'historical figure', 'based on memoir or autobiography'],
    aliases: ['true story', 'true stories', 'based on a true story', 'real life', 'biopic', 'historical'],
  },
  {
    id: 'sports',
    label: 'Sports',
    icon: 'trophy',
    mode: 'either',
    genres: ['Sport', 'Sports'],
    strong: ['championship', 'olympics', 'olympic', 'super bowl', 'world cup', 'title fight', 'the big game'],
    weak: ['football', 'basketball', 'baseball', 'boxing', 'boxer', 'soccer', 'hockey', 'wrestling', 'racing', 'coach', 'athlete', 'tournament', 'stadium', 'quarterback'],
    tags: ['sports', 'boxing', 'basketball', 'baseball', 'american football', 'football (soccer)', 'ice hockey', 'sports team', 'golf', 'surfing', 'car racing'],
    aliases: ['sport', 'sports', 'sporty', 'underdog'],
  },
  {
    id: 'spies',
    label: 'Spies',
    icon: 'venetian-mask',
    mode: 'keyword',
    strong: ['spy', 'spies', 'secret agent', 'secret agents', 'espionage', 'double agent', 'cia agent', 'mi6', 'kgb', 'spymaster', 'covert operation'],
    weak: ['agent', 'undercover', 'mission', 'assassin', 'intelligence', 'cia', 'traitor', 'cold war'],
    tags: ['spy', 'espionage', 'secret agent', 'cia', 'mi6', 'secret mission'],
    aliases: ['spy', 'spies', 'espionage', 'secret agent', 'secret agents', 'undercover'],
  },
  {
    id: 'pirates',
    label: 'Pirates & treasure',
    icon: 'anchor',
    mode: 'keyword',
    strong: ['pirate', 'pirates', 'buccaneer', 'treasure hunt', 'treasure map', 'buried treasure', 'swashbuckling', 'swashbuckler'],
    weak: ['treasure', 'ship', 'captain', 'island', 'gold', 'sailors', 'high seas', 'shipwreck'],
    tags: ['pirate', 'treasure hunt', 'treasure', 'swashbuckler', 'pirate ship'],
    aliases: ['pirate', 'pirates', 'treasure', 'swashbuckling', 'treasure hunt'],
  },
  {
    id: 'dinosaurs',
    label: 'Dinosaurs',
    icon: 'bone',
    mode: 'keyword',
    strong: ['dinosaur', 'dinosaurs', 't-rex', 'tyrannosaurus', 'jurassic', 'velociraptor', 'velociraptors', 'prehistoric'],
    weak: ['fossil', 'fossils', 'extinct', 'raptor', 'raptors'],
    tags: ['dinosaur', 'prehistoric', 'prehistoric creature'],
    aliases: ['dinosaur', 'dinosaurs', 'dino', 'dinos', 'prehistoric'],
  },
  {
    id: 'disaster',
    label: 'Disaster',
    icon: 'tornado',
    mode: 'keyword',
    strong: ['earthquake', 'tsunami', 'tornado', 'volcano', 'volcanic', 'asteroid', 'meteor', 'apocalypse', 'apocalyptic', 'natural disaster', 'hurricane', 'end of the world', 'catastrophe'],
    weak: ['survive', 'survival', 'storm', 'destruction', 'evacuate', 'disaster', 'flood', 'collapse'],
    tags: ['disaster', 'natural disaster', 'disaster movie', 'post-apocalyptic future', 'end of the world', 'apocalypse'],
    aliases: ['disaster', 'apocalypse', 'end of the world', 'apocalyptic', 'catastrophe'],
  },
  {
    id: 'roadtrip',
    label: 'Road trip',
    icon: 'car',
    mode: 'keyword',
    strong: ['road trip', 'road-trip', 'cross-country', 'across the country', 'across america', 'on the road'],
    weak: ['drive', 'driving', 'car', 'highway', 'journey', 'van', 'motel', 'route'],
    tags: ['road trip', 'road movie'],
    aliases: ['road trip', 'road movie', 'journey'],
  },
  {
    id: 'comingofage',
    label: 'Coming of age',
    icon: 'graduation-cap',
    mode: 'keyword',
    strong: ['coming of age', 'coming-of-age', 'high school', 'teenager', 'teenagers', 'prom', 'summer camp', 'senior year'],
    weak: ['teen', 'teens', 'school', 'first love', 'growing up', 'college', 'graduation', 'adolescence'],
    tags: ['coming of age', 'high school', 'teenager', 'teen movie', 'teenage protagonist', 'teenage girl', 'teenage boy'],
    excludeGenres: ['Horror'],
    aliases: ['coming of age', 'teen', 'teens', 'high school', 'school'],
  },
  {
    id: 'animals',
    label: 'Animal friends',
    icon: 'paw-print',
    mode: 'keyword',
    strong: ['talking animals', 'talking animal', 'puppy', 'puppies', 'kitten', 'kittens', 'his dog', 'her dog', 'their dog'],
    weak: ['dog', 'dogs', 'cat', 'cats', 'pet', 'pets', 'zoo', 'penguin', 'penguins', 'horse'],
    tags: ['dog', 'cat', 'talking animal', 'talking dog', 'talking cat', 'pet', 'animal protagonist', 'dog-human relationship'],
    excludeGenres: ['Horror'],
    aliases: ['animal', 'animals', 'dog', 'dogs', 'cat', 'cats', 'pets', 'animal friends'],
  },
  {
    id: 'martialarts',
    label: 'Martial arts',
    icon: 'swords',
    mode: 'either',
    genres: ['Martial Arts'],
    strong: ['kung fu', 'martial arts', 'martial artist', 'karate', 'samurai', 'ninja', 'ninjas', 'shaolin', 'taekwondo', 'dojo', 'jiu-jitsu', 'muay thai', 'wuxia'],
    weak: ['fighter', 'fighters', 'tournament', 'sword', 'swords', 'sensei'],
    tags: ['martial arts', 'kung fu', 'samurai', 'ninja', 'karate', 'wuxia'],
    aliases: ['martial arts', 'kung fu', 'karate', 'ninja', 'ninjas', 'samurai', 'fight', 'fighting'],
  },
  {
    id: 'musicals',
    label: 'Musicals',
    icon: 'music',
    mode: 'either',
    genres: ['Musical'],
    strong: ['musical', 'broadway', 'sing-along', 'singalong', 'song and dance'],
    weak: ['singer', 'singing', 'songs', 'dance', 'dancer', 'stage', 'band'],
    tags: ['musical', 'broadway musical', 'singing', 'dancing', 'based on musical or opera'],
    aliases: ['musical', 'musicals', 'sing along', 'singalong', 'broadway', 'songs'],
  },
  {
    id: 'food',
    label: 'Foodie',
    icon: 'chef-hat',
    mode: 'keyword',
    strong: ['chef', 'chefs', 'cooking', 'restaurant', 'bakery', 'culinary', 'food truck', 'cook-off', 'cuisine'],
    weak: ['food', 'cook', 'meal', 'recipe', 'kitchen', 'pastry', 'cake', 'dinner', 'baker'],
    tags: ['cooking', 'chef', 'food', 'restaurant', 'culinary', 'baking'],
    aliases: ['food', 'foodie', 'cooking', 'chef', 'baking'],
  },
  {
    id: 'summer',
    label: 'Summer vibes',
    icon: 'tree-palm',
    mode: 'keyword',
    season: [6, 7, 8],
    strong: ['summer vacation', 'summer camp', 'summer break', 'beach', 'surfing', 'surfer', 'lifeguard'],
    weak: ['summer', 'vacation', 'island', 'pool', 'camp', 'sun', 'tropical'],
    tags: ['summer', 'beach', 'summer camp', 'summer vacation', 'surfing'],
    excludeGenres: ['Horror'],
    aliases: ['summer', 'beach', 'sunny', 'vacation', 'summery'],
  },
  {
    id: 'snowedin',
    label: 'Snowed in',
    icon: 'snowflake',
    mode: 'keyword',
    season: [12, 1, 2],
    strong: ['snowstorm', 'blizzard', 'snowed in', 'avalanche', 'skiing', 'ice skating', 'winter wonderland', 'snowbound'],
    weak: ['snow', 'winter', 'ice', 'frozen', 'cabin', 'mountain', 'cold', 'arctic'],
    tags: ['snow', 'winter', 'skiing', 'blizzard', 'arctic', 'snowstorm'],
    excludeGenres: ['Horror'],
    aliases: ['winter', 'snow', 'snowy', 'snowed in', 'wintry', 'cold'],
  },
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (words) => (words?.length ? new RegExp(`(^|[^a-z0-9])(${words.map(escapeRe).join('|')})(?![a-z0-9])`, 'gi') : null);

export function normGenre(g) {
  return String(g)
    .toLowerCase()
    .trim()
    .replace(/science[\s-]*fiction/g, 'sci-fi')
    .replace(/sci[\s-]?fi/g, 'sci-fi')
    .replace(/^sports?$/, 'sport')
    .replace(/^musicals?$/, 'music');
}

const compiled = new Map(
  THEMES.map((t) => [
    t.id,
    {
      ...t,
      strongRe: wordRe(t.strong),
      weakRe: wordRe(t.weak),
      notRe: wordRe(t.not),
      strongTags: new Set([...(t.strong || []), ...(t.tags || [])].map((s) => s.toLowerCase())),
      weakTags: new Set((t.weak || []).map((s) => s.toLowerCase())),
      genreSet: new Set((t.genres || []).map(normGenre)),
      excludeSet: new Set((t.excludeGenres || []).map(normGenre)),
    },
  ]),
);

const hits = (re, text) => {
  if (!re || !text) return [];
  re.lastIndex = 0;
  return [...text.matchAll(re)].map((m) => m[2].toLowerCase());
};

export function keywordScore(item, t) {
  const clean = (s) => (t.notRe ? s.replace(t.notRe, ' ') : s);
  const title = clean(item._title);
  const prose = clean(item._prose);
  let score = 0;
  if (hits(t.strongRe, title).length) score += 3;
  if (item._tags.some((tag) => t.strongTags.has(tag))) score += 3;
  if (hits(t.strongRe, prose).length) score += 2;
  const weak = new Set([...hits(t.weakRe, title), ...hits(t.weakRe, prose), ...item._tags.filter((tag) => t.weakTags.has(tag))]);
  score += weak.size;
  return score;
}

export function itemMatchesTheme(item, themeId) {
  const t = compiled.get(themeId);
  if (!t) return true;
  if (t.excludeSet.size && [...item._g].some((g) => t.excludeSet.has(g))) return false;
  const g = t.genreSet.size > 0 && [...item._g].some((x) => t.genreSet.has(x));
  const needK = t.mode !== 'genre';
  const k = needK && (t.strongRe || t.weakRe) ? keywordScore(item, t) >= 2 : false;
  switch (t.mode) {
    case 'genre': return g;
    case 'keyword': return k;
    case 'both': return g && k;
    default: return g || k;
  }
}

export function publicThemes() {
  return THEMES.map(({ id, label, icon, aliases, season }) => ({ id, label, icon, aliases, season: season || [] }));
}

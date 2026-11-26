// A made-up library so you can try the wheel without a media server.
import { HttpError } from '../http.js';

function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// [title, type, year, genres, overview]
const RAW = [
  ['Mistletoe Motel', 'movie', 2019, ['Comedy', 'Romance'], 'Snowed in on Christmas Eve, two rival travel bloggers share the last room at a roadside motel run by a suspiciously jolly man named Nick.'],
  ['The Snowglobe Society', 'movie', 2008, ['Family', 'Fantasy'], 'A shy girl discovers a secret club of elves who keep every snowglobe in the world turning in time for Christmas.'],
  ['Silent Night Shift', 'movie', 1994, ['Action', 'Thriller'], 'A night-shift security guard must defend a department store from thieves on the busiest Christmas Eve of the year.'],
  ['The Reindeer Run', 'movie', 2015, ['Animation', 'Family'], 'The slowest reindeer at the North Pole trains for the race that decides who will lead the sleigh.'],
  ['Twelve Days of Gerald', 'movie', 2022, ['Comedy'], 'A grumpy accountant receives every gift from the old carol, one per day, and his tiny apartment is not ready for it.'],
  ['Holly & The Ivy League', 'movie', 1989, ['Romance', 'Comedy'], 'A college student brings her fake boyfriend home for the holiday season and her family loves him more than her.'],
  ['The Hollow House', 'movie', 1981, ['Horror'], 'A family moves into a farmhouse where every mirror shows the room as it looked a hundred years ago.'],
  ['Whisper Lake', 'movie', 2017, ['Horror', 'Mystery'], 'Campers hear voices from under the ice of a frozen lake. The voices know their names.'],
  ['Night of the Pumpkin King', 'movie', 1987, ['Horror', 'Comedy'], 'On Halloween night a cursed scarecrow wakes up and wants his town back.'],
  ['Coven Street', 'show', 2020, ['Drama', 'Fantasy'], 'Three sisters run a bookshop by day and the last witches\' coven in Boston by night.'],
  ['Static', 'movie', 2011, ['Horror', 'Thriller'], 'A late-night radio host takes a call from a listener who claims to be haunting the station.'],
  ['The Long Orbit', 'movie', 2014, ['Science Fiction', 'Drama'], 'Stranded on a failing space station, an astronaut has 40 days to fix it or fall back to a planet that has forgotten her.'],
  ['Red Dust', 'movie', 2003, ['Science Fiction', 'Adventure'], 'The first crew on Mars finds footprints that are not theirs.'],
  ['Starship Kestrel', 'show', 1998, ['Sci-Fi & Fantasy', 'Action & Adventure'], 'The misfit crew of a battered starship takes any job across the galaxy that pays.'],
  ['Event Horizon Café', 'show', 2023, ['Comedy', 'Sci-Fi & Fantasy'], 'A diner at the edge of the galaxy serves aliens, smugglers and one very lost delivery driver.'],
  ['Yesterday\'s Tomorrow', 'movie', 2009, ['Science Fiction', 'Thriller'], 'A physicist stuck in a time loop has to stop the same accident from happening again and again.'],
  ['The Paradox Room', 'movie', 2016, ['Mystery', 'Thriller'], 'Five strangers wake up in a room where every clock runs backwards and one of them is from the future.'],
  ['Mirrorworld', 'show', 2019, ['Sci-Fi & Fantasy', 'Mystery'], 'A detective discovers a parallel universe where her unsolved cases were never committed.'],
  ['The Vault Job', 'movie', 1999, ['Crime', 'Thriller'], 'A retired safecracker gets one last offer: rob the casino vault he designed.'],
  ['Silver Fox', 'movie', 1974, ['Crime', 'Comedy'], 'A charming con artist and her nephew try the biggest heist in Monte Carlo history.'],
  ['Midnight Express Lane', 'movie', 2006, ['Action', 'Crime'], 'A getaway driver on her last job realises the bank robbery is a setup.'],
  ['Captain Comet', 'movie', 2012, ['Action', 'Science Fiction'], 'A teenager gains superpowers from a meteor and learns that being a superhero is mostly paperwork.'],
  ['The Neighbourhood Guard', 'show', 2021, ['Action & Adventure', 'Comedy'], 'Retired superheroes form a neighbourhood watch in a quiet suburb.'],
  ['Ironclad', 'movie', 2018, ['Action', 'Adventure'], 'A comic book artist discovers his hero is real and wants a rewrite.'],
  ['Fourth Quarter', 'movie', 1993, ['Drama'], 'Based on a true story, a small-town football coach leads a team nobody believed in to the state championship.'],
  ['The Long Round', 'movie', 1980, ['Drama'], 'An ageing boxer gets one last shot at the title.'],
  ['Ice Time', 'show', 2016, ['Drama', 'Comedy'], 'A struggling minor league hockey team, its exhausted coach, and its one surprisingly good goalie.'],
  ['The Clockmaker of Prague', 'movie', 1957, ['History', 'Drama'], 'Inspired by the life of a real clockmaker who hid refugees inside the city\'s astronomical clock.'],
  ['Letters to Lisbon', 'movie', 1962, ['Romance', 'Drama'], 'Two pen pals fall in love through letters without ever knowing they live on the same street.'],
  ['Saturday Kids', 'show', 1985, ['Kids', 'Comedy', 'Family'], 'Four best friends turn every Saturday into an adventure.'],
  ['Paper Lanterns', 'movie', 2021, ['Animation', 'Family', 'Fantasy'], 'A paper lantern comes to life and floats across the world to find the girl who made it.'],
  ['Pip and the Moon', 'movie', 2010, ['Animation', 'Family', 'Adventure'], 'A small mouse builds a rocket from teacups to visit the moon.'],
  ['Dino Diner', 'show', 2018, ['Animation', 'Kids'], 'A diner run by dinosaurs who have no idea they are supposed to be extinct.'],
  ['Last Train to Brighton', 'movie', 1968, ['Romance', 'Comedy'], 'Two strangers miss the same train and spend a whole day in London waiting for the next one.'],
  ['Second Chance Bakery', 'movie', 2020, ['Romance', 'Comedy'], 'A burnt-out chef inherits a failing bakery and the very handsome flour supplier who comes with it.'],
  ['The Wedding Planner\'s Wedding', 'movie', 2005, ['Romance', 'Comedy'], 'A wedding planner must plan her own wedding to her ex\'s best friend.'],
  ['Office Hours', 'show', 2012, ['Comedy'], 'A sitcom about the most chaotic community college in Ohio.'],
  ['The Neighbours Upstairs', 'show', 2004, ['Comedy', 'Drama'], 'Every episode a different apartment, every apartment a different disaster.'],
  ['Dead Air', 'show', 2015, ['Crime', 'Mystery', 'Drama'], 'A podcast host reopens a cold case and the killer starts listening.'],
  ['Harbour Lights', 'show', 2009, ['Crime', 'Drama'], 'A detective returns to the fishing town she left 20 years ago to solve a disappearance.'],
  ['The Lighthouse Keeper', 'movie', 1951, ['Drama', 'Mystery'], 'A lighthouse keeper starts receiving signals from a ship that sank decades ago.'],
  ['Desert Wind', 'movie', 1966, ['Western'], 'A drifter rides into a town where the sheriff has been missing for a week.'],
  ['High Noon at Silver Creek', 'movie', 1959, ['Western', 'Action'], 'Two rival ranchers have until noon to settle a feud before the railroad arrives.'],
  ['Frontlines', 'show', 2001, ['War & Politics', 'Drama'], 'One platoon, one year, told from both sides of the line.'],
  ['The Quiet Front', 'movie', 1979, ['War', 'Drama'], 'A radio operator behind enemy lines has to decide which messages to send.'],
  ['Neon Nights', 'movie', 1984, ['Action', 'Crime'], 'A synthwave-soaked chase through a city that never turns off its lights.'],
  ['Mixtape', 'movie', 1997, ['Comedy', 'Music', 'Romance'], 'A record-store clerk tries to win back his ex with the perfect mixtape.'],
  ['Encore', 'movie', 2013, ['Music', 'Drama'], 'A once-famous singer puts her band back together for one final tour.'],
  ['Backstage', 'show', 2022, ['Comedy', 'Drama'], 'The crew of a Broadway musical keeps the show going while everything behind the curtain falls apart.'],
  ['Wild Coast', 'show', 2017, ['Documentary'], 'A year in the life of the animals along one stretch of wild coastline.'],
  ['The Making of Everything', 'movie', 2021, ['Documentary'], 'How everyday objects are made, and the surprising history behind them.'],
  ['Deep Blue', 'movie', 2008, ['Documentary', 'Adventure'], 'Into the deepest parts of the ocean, where light never reaches.'],
  ['Kingdom of Ash', 'show', 2019, ['Sci-Fi & Fantasy', 'Drama', 'Action & Adventure'], 'Five kingdoms, one throne, and a dragon nobody can control.'],
  ['The Last Spellbook', 'movie', 2002, ['Fantasy', 'Adventure', 'Family'], 'A librarian\'s apprentice accidentally reads the last spellbook out loud.'],
  ['Thornwood', 'movie', 1990, ['Fantasy', 'Adventure'], 'A knight with no sense of direction has to find a castle that moves every night.'],
  ['Run Hot', 'movie', 2024, ['Action', 'Thriller'], 'A firefighter has 90 minutes to get across a city on lockdown.'],
  ['Cold Open', 'movie', 2023, ['Comedy'], 'A struggling sketch comedy writer gets one week to write a hit show.'],
  ['Northbound', 'movie', 2025, ['Adventure', 'Drama'], 'Two estranged brothers drive their father\'s ashes 3,000 miles north.'],
  ['The Long Weekend', 'movie', 2025, ['Comedy', 'Romance'], 'Six friends, one cabin, and three days to sort out their love lives.'],
  ['Midwinter', 'show', 2024, ['Drama', 'Mystery'], 'In a snowbound village, a body is found in the town\'s Christmas tree.'],
];

const HUES = [0, 18, 32, 48, 160, 190, 210, 230, 260, 280, 310, 335];

function makeItems() {
  return RAW.map(([title, type, year, genres, overview], idx) => {
    const r = rng(idx + 7);
    const id = `demo${idx}`;
    return {
      id,
      libraryId: type === 'show' ? 'demo-shows' : 'demo-movies',
      type,
      title,
      year,
      genres,
      overview,
      tagline: '',
      tags: [],
      rating: Math.round((5.5 + r() * 3.8) * 10) / 10,
      contentRating: ['G', 'PG', 'PG-13', 'R'][Math.floor(r() * 4)],
      runtime: type === 'movie' ? 80 + Math.floor(r() * 70) : 22 + Math.floor(r() * 3) * 20,
      watched: r() < 0.3,
      seasons: type === 'show' ? 1 + Math.floor(r() * 6) : null,
      poster: `/api/demo/art/${id}/poster.svg`,
      backdrop: `/api/demo/art/${id}/backdrop.svg`,
      playUrl: null,
    };
  });
}

let ITEMS = null;
const items = () => (ITEMS ||= makeItems());

export async function listLibraries() {
  return [
    { id: 'demo-movies', name: 'Movies', type: 'movie' },
    { id: 'demo-shows', name: 'TV Shows', type: 'show' },
  ];
}

export async function listItems(_s, libraryId) {
  return items().filter((i) => i.libraryId === libraryId).map((i) => ({ ...i }));
}

export async function randomEpisode(_s, showId) {
  const show = items().find((i) => i.id === showId);
  if (!show) return null;
  const season = 1 + Math.floor(Math.random() * show.seasons);
  const episode = 1 + Math.floor(Math.random() * 10);
  return {
    id: `${showId}-s${season}e${episode}`,
    title: `Episode ${episode}`,
    season,
    episode,
    overview: `A random episode of ${show.title}.`,
    watched: false,
    runtime: show.runtime,
    still: null,
    playUrl: null,
    total: show.seasons * 10,
  };
}

export async function logout() {}

export async function image() {
  throw new HttpError(404, 'No images in demo mode');
}

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function wrap(text, max) {
  const words = text.toUpperCase().split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > max && line) {
      lines.push(line);
      line = w;
    } else line = (line + ' ' + w).trim();
  }
  if (line) lines.push(line);
  return lines;
}

export function art(id, kind) {
  const it = items().find((i) => i.id === id);
  if (!it) return null;
  const idx = Number(id.slice(4));
  const r = rng(idx * 31 + 3);
  const h1 = HUES[Math.floor(r() * HUES.length)];
  const h2 = (h1 + 40 + Math.floor(r() * 80)) % 360;
  const cx = 20 + r() * 60;
  const cy = 20 + r() * 40;
  const rad = 18 + r() * 22;
  const shape = Math.floor(r() * 3);
  if (kind === 'backdrop') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h1} 70% 32%)"/><stop offset="1" stop-color="hsl(${h2} 70% 12%)"/></linearGradient></defs>
<rect width="1280" height="720" fill="url(#g)"/><circle cx="${cx * 12.8}" cy="${cy * 7.2}" r="${rad * 9}" fill="hsl(${h2} 90% 70% / .35)"/>
<circle cx="${1280 - cx * 6}" cy="${600 - cy * 3}" r="${rad * 5}" fill="hsl(${h1} 90% 75% / .18)"/></svg>`;
  }
  const lines = wrap(it.title, 11);
  const fs = lines.length > 2 ? 54 : 66;
  const startY = 600 - (lines.length - 1) * fs * 0.95;
  const shapes = [
    `<circle cx="${cx * 4}" cy="${cy * 6}" r="${rad * 4}" fill="hsl(${h2} 95% 68%)" opacity=".85"/>`,
    `<polygon points="200,${80 + cy * 2} ${330 + rad},${380 + cy} ${70 - rad},${380 + cy}" fill="hsl(${h2} 95% 68%)" opacity=".8"/>`,
    `<rect x="${60 + cx}" y="${70 + cy * 2}" width="${200 + rad * 2}" height="${200 + rad * 2}" rx="24" transform="rotate(${r() * 40 - 20} 200 260)" fill="hsl(${h2} 95% 68%)" opacity=".8"/>`,
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${h1} 75% 45%)"/><stop offset="1" stop-color="hsl(${h1} 70% 10%)"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></linearGradient></defs>
<rect width="400" height="600" fill="url(#g)"/>${shapes[shape]}
<circle cx="${400 - cx * 2}" cy="${cy * 3}" r="${rad * 1.3}" fill="hsl(${h1} 100% 85% / .5)"/>
<rect width="400" height="600" fill="url(#s)"/>
${lines.map((l, i) => `<text x="200" y="${startY + i * fs * 0.95}" text-anchor="middle" font-family="Impact, 'Arial Narrow', sans-serif" font-size="${fs}" fill="#fff" letter-spacing="1">${esc(l)}</text>`).join('\n')}
<text x="200" y="${startY - fs * 0.95 + 8}" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="hsl(${h2} 95% 80%)" letter-spacing="6">${it.year}</text>
</svg>`;
}

# Movie Picker

Can't decide what to watch? Sign in with your **Jellyfin** or **Plex** account, set the mood, and let Movie Picker choose something from your own library. Spin the slot reels, or switch to the 90s video shop and pull a golden ticket.

Self-hosted, no database, no build step. One small Node.js server.

## What it does

- **Sign in with Jellyfin** (username + password, or Quick Connect) or **Plex** (the normal "Sign in with Plex" pop-up, or a server address + token). Every browser keeps its own sign-in.
- **Uses every library your account can see.** Films, TV and mixed libraries. Choose which ones are in the draw, or **hide** the ones you never want to see (Libraries → Hide libraries). Hidden libraries are saved for your account, so they stay hidden on every device.
- **Tell it what you're in the mood for** in plain words: *"a 90s comedy I haven't seen"*, *"christmas movie"*, *"short animated film"*, *"romcom from the 2000s"*, *"a spy movie"*, *"a cosy winter film"*. Press Enter and it picks.
- **Or use the filters:** films / TV / anything, 23 themes (Christmas, Spooky, Date night, Family night, Feel-good, Mind-bender, Space, Superheroes, Heist, True story, Sports, Spies, Pirates & treasure, Dinosaurs, Disaster, Road trip, Coming of age, Animal friends, Martial arts, Musicals, Foodie, Summer vibes, Snowed in), genres (any or all), decades or exact years, unwatched only, minimum rating, maximum length.
- **Two looks**, switched in the top bar:
  - **Modern**: slot reels of title tickets with three modes.
    - **Jackpot**: three reels line up on one winner.
    - **Quick**: one reel, one pick.
    - **Shortlist**: three different picks, hold the ones you like and spin the rest.
  - **Retro**: a 90s video rental shop.
    - **Blind draw**: pull a face-down golden ticket and it flips over to reveal tonight's film.
    - **The shelves**: browse every match face-out in DVD cases, under New releases, Staff picks and a shelf per genre.
- **The pick** shows the backdrop, poster, rating, runtime and description, with a **Watch** link that opens it in Jellyfin or Plex, and a **Random episode** button for TV shows. **Not this one** drops it and picks again.
- **Demo library** built in, so you can try it without a server.

## Quick start

You need [Node.js](https://nodejs.org) 18 or newer.

**Windows:** double-click `start.bat`.

**macOS / Linux:**

```sh
sh start.sh
```

**Or by hand:**

```sh
npm install
npm start
```

Then open <http://localhost:3000>. The first run creates a `.env` file from `.env.example`. Edit it to set your Jellyfin server (see below).

**Docker:**

```sh
docker compose up -d --build
```

## Settings (`.env`)

All optional. Copy `.env.example` to `.env` and uncomment what you need.

| Setting | Default | What it does |
|---|---|---|
| `PORT` | `3000` | Port to listen on |
| `HOST` | `0.0.0.0` | `127.0.0.1` keeps it to this computer (and a tunnel running on it) |
| `JELLYFIN_URL` | | Your Jellyfin server, as this computer reaches it (e.g. `http://localhost:8096`). The sign-in page skips the address step, and visitors never see the address. |
| `JELLYFIN_PUBLIC_URL` | | Address visitors' browsers use for **Watch on Jellyfin** links, e.g. `https://jellyfin.example.com`. Without it, links use `JELLYFIN_URL`. |
| `ALLOWED_SERVERS` | any | Comma-separated `host` or `host:port` the site may connect to for sign-in. **Set this before sharing publicly.** |
| `SESSION_DAYS` | `30` | Days a sign-in lasts without being used |
| `TRUST_PROXY` | `loopback` | Proxies trusted for the visitor's IP and HTTPS. Use `true` in Docker next to a cloudflared container. |
| `CACHE_MINUTES` | `15` | How long library lists are cached |
| `DATA_DIR` | `./data` | Where sessions and settings are kept |

## Share it with friends via Cloudflare Tunnel

A [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) gives Movie Picker a public HTTPS address without opening any ports on your router.

### 1. Set it up for sharing

In `.env`:

```ini
HOST=127.0.0.1
JELLYFIN_URL=http://localhost:8096
ALLOWED_SERVERS=localhost:8096
# If your Jellyfin is reachable from outside (its own tunnel or domain), so "Watch" links work for friends:
# JELLYFIN_PUBLIC_URL=https://jellyfin.example.com
```

Your friends sign in with **their own Jellyfin accounts** on your server. Add accounts for them in Jellyfin's dashboard. Each person only sees the libraries their account has access to.

### 2a. Quick tunnel (try it out, no account needed)

Install cloudflared (Windows: `winget install --id Cloudflare.cloudflared`), then:

```sh
start.bat tunnel        # Windows
sh start.sh tunnel      # macOS / Linux
```

It prints a `https://something.trycloudflare.com` address to share. The address changes every time you start it.

### 2b. Your own domain (permanent)

1. In the Cloudflare dashboard, go to **Zero Trust → Networks → Tunnels → Create a tunnel** (type *Cloudflared*).
2. Add a **public hostname**, e.g. `movies.example.com`, pointing to `http://localhost:3000` (or `http://movie-picker:3000` when using the Docker setup below).
3. Run the tunnel with the token Cloudflare gives you:
   - **Without Docker:** `cloudflared service install <TOKEN>` (runs at startup), and keep Movie Picker running with `start.bat` / `npm start`.
   - **With Docker:** put `TUNNEL_TOKEN=<TOKEN>` in `.env` and run `docker compose --profile tunnel up -d`.

Optional extra lock: put the hostname behind **Cloudflare Access** (Zero Trust → Access → Applications) so only people you invite by email can even open the page.

## Privacy & security

- **Every browser has its own sign-in.** The session lives in an HttpOnly cookie, marked `Secure` over HTTPS. Nobody who opens the site sees anyone else signed in, and nobody can read the cookie from JavaScript.
- **Your media server token stays on the server**, in `data/sessions.json`, so the app can fetch your libraries. It never goes to the browser. **Sign out** deletes it and ends that session on Jellyfin too. Unused sign-ins expire after `SESSION_DAYS`.
- **Whoever runs the site can read the tokens stored on it.** Only sign in to a copy run by someone you trust, and tell your friends the same about yours.
- **Sign-in attempts are rate-limited** (10 per 10 minutes per visitor), and `ALLOWED_SERVERS` stops visitors from pointing your server at other machines on your network.
- Hidden libraries are kept per account in `data/prefs.json`. Recent picks, the look and sound settings stay in each browser.
- Hiding a library is a preference, not parental control. Use Jellyfin or Plex user permissions to really restrict what someone can see.

## How it works

```
browser ──HTTPS──► Cloudflare ──tunnel──► Movie Picker (Node, :3000) ──► Jellyfin / Plex
```

- Posters and backdrops are fetched through the server (`/api/image`), so they work over HTTPS and from outside your network.
- Library lists are cached for `CACHE_MINUTES`. The reload button in the top bar refreshes them straight away.
- Picks are uniform: the server filters your whole library, then samples at random, so every match has the same chance.

```
server.js                  Express app: sessions, sign-in, API, rate limits
src/env.js                 Reads .env and the settings
src/providers/jellyfin.js  Jellyfin: sign-in (password + Quick Connect), libraries, items, episodes, images
src/providers/plex.js      Plex: plex.tv PIN sign-in, server discovery, libraries, items, episodes, images
src/providers/demo.js      Made-up demo library with generated posters
src/filters.js             Filtering, facets, random sampling
src/themes.js              Theme definitions (keywords, tags, genres) - add your own here
public/                    The web app (no build step)
  app.js                   UI logic
  reels.js                 Slot reels and tickets (Modern)
  draw.js                  Golden ticket blind draw (Retro)
  parser.js                "What are you in the mood for?" text → filters
  effects.js               Synthesised sounds
  icons.js                 Lucide icons, inlined
  fonts/                   Self-hosted fonts
DESIGN.md                  Colours, type, shapes and motion for both looks
```

### Adding a theme

Add an entry to `THEMES` in `src/themes.js`:
- **`strong`** words count on their own.
- **`weak`** words need two hits.
- **`tags`** match your server's tags exactly.
- **`not`** phrases are ignored, e.g. a character called "Lloyd Christmas".
- **`aliases`** are the words the "What are you in the mood for?" box recognises.
- **`season`** lists the months when the theme is marked *In season*.

## Disclaimer

Movie Picker is an unofficial fan project. It is not made by, endorsed by or affiliated with Jellyfin, Plex Inc., Cloudflare, or any video rental chain past or present. All film and TV artwork and information come from your own media server. Provided "as is", without warranty of any kind. See [LICENSE](LICENSE).

## Credits

- Icons: [Lucide](https://lucide.dev) (ISC licence).
- Fonts (SIL Open Font Licence, self-hosted): [Big Shoulders](https://fonts.google.com/specimen/Big+Shoulders+Display) by Patric King, [Bungee](https://fonts.google.com/specimen/Bungee) by David Jonathan Ross, [VT323](https://fonts.google.com/specimen/VT323) by Peter Hull.
- UI design guided by [Emil Kowalski's skills](https://github.com/emilkowalski/skills) and [Impeccable](https://github.com/pbakaus/impeccable).
- Full licence texts for the bundled fonts and icons are in [`licenses/`](licenses/).

## License

[MIT](LICENSE)

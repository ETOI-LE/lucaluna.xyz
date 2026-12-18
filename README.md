# lucaluna.xyz

A static site: plain HTML, CSS and JavaScript. There is no build step and nothing to install.

```
index.html              the page in French (the main one, at lucaluna.xyz/)
en/index.html           the same page in English (lucaluna.xyz/en/)
assets/css/style.css    styles (day and night colours are at the top)
assets/js/main.js       day/night and the moon, the title screen menu, the map, the live
                        2b2t numbers, Spotify/Discord, the chat box and the hidden bugs
assets/js/skins.js      the 3D skin viewer in the Accounts section
assets/img/             renders of Longevity (WebP)
assets/skins/           the account skins and capes (PNG, straight from Mojang)
sw.js                   makes browsers check for a newer version on every visit (see below)
tools/update_skins.py   refreshes those skins (see below)
tools/lanyard-last-game/  the helper behind "Last game" (see "Playing")
CNAME                   tells GitHub Pages which domain to serve
.nojekyll               tells GitHub Pages to serve the files as they are
```

## What's on the page

- **Title screen**: Longevity by day (Luca) or by night (Luna). Click either name, or the sun/moon
  button (at night it shows tonight's real moon phase). A menu you can use with the arrow keys and
  Enter, and a card with your Discord status and the song or game you're on.
- **About**: who you are, with a link to Provincia.
- **Longevity**: numbers and six renders.
- **Map**: the whole base from above. Pick a place to zoom to it; hover the map to read in-game X/Z.
- **Provincia**: a line drawing of a temple and live 2b2t numbers (players online from
  mcsrvstat.us, queue length from api.2b2t.vc, refreshed every minute while the panel is on
  screen; if either service is down the number shows a dash).
- **Accounts**: the three skins in 3D. Drag to turn them, click to wave; they look at the cursor.

There is also a chat box: press <kbd>T</kbd> (or <kbd>/</kbd>) anywhere, or use "Press T to chat"
in the footer. Commands: `/help`, `/time set day|night` (or a tick count like `/time set 13000`),
`/tp <place>` (any place on the map, a section like `/tp provincia`, or `/tp 0 0`), `/wave [account]`,
`/queue`, `/bugs`, `/seed`.

**Bugs**: eight hidden things to find. "Bugs found" at the bottom of the page opens a list with a
hint for each. What someone has found is kept in their own browser only. The list is `BUGS` in
`main.js`: the walking bug, making all three skins wave, typing "luca" or "luna", `/seed`, finding 0, 0
on the map, spinning a skin two full turns quickly, switching day/night 6 times within 5 seconds,
and `hunt()` in the browser console.

## Updates show straight away

GitHub Pages tells browsers they may keep every file for 10 minutes. `sw.js` (a service worker)
makes the browser ask GitHub each time instead; if nothing changed the answer is a tiny "not
modified", so it costs almost nothing. Visitors see a new version on their next load, except the
very first time after this was added (their copy from before can be up to 10 minutes old). The
`?v=5` on the CSS and JS links in both pages can be bumped too, but the worker already covers it.

## French and English

`index.html` is French and `en/index.html` is English. They are the same page with the text
translated, so a change to the layout or the text has to be made in both. The CSS and JS are shared.

- The FR / EN switch is in the top bar. It opens the other page at the section you were on.
- The choice is remembered (`lang` in the browser's local storage): someone who picked English
  goes straight to `/en/` the next time they open lucaluna.xyz, until they press FR.
- The English page is one folder down, so its links to files start with `/` (`/assets/...`).
  Keep that when you add an image to it.
- Text the scripts write (the chat, the bug hints, "En écoute" / "Listening to", the times, the
  moon) is in `assets/js/main.js`, as `L('English', 'French')`. The script reads `<html lang>`
  to pick one.

## Edit the text

The copy lives in `index.html` and `en/index.html`. The parts you will most likely want to change:

- the About section (`<section class="section about">`)
- your links: there is a commented-out list in the footer, just uncomment it and fill it in

The places on the map are the `PLACES` list in `assets/js/main.js`, with both names
(positions are in schematic blocks; the X/Z shown are counted from the Core).

The Provincia text is in `<section class="section provincia">`. When there are pictures of it,
the temple drawing (`<figure class="temple">`) is the bit to swap for an image.

## Listening to (Spotify)

The song comes from two places:

- **Lanyard** (free) mirrors your Discord status, including the Spotify song Discord shows, and
  pushes every change to the page straight away. Set it up as in "Discord status" below.
- **ListenBrainz** (free, run by the non-profit MetaBrainz) keeps your Spotify history, which is
  where "Last played" comes from when nothing is playing. Make an account at listenbrainz.org,
  verify your email, then Settings, Connect services, Spotify, "Record listening history" (no
  Premium needed). The `id="np"` row in both pages has the username: `data-listenbrainz="ETOI_LE"`.

While a song plays the row says "Listening to" with little moving bars; otherwise "Last played" and
how long ago. Clicking the song opens it on Spotify. Without Lanyard, songs still show, but
ListenBrainz only checks Spotify every so often, so they can be a few minutes late.

Your listens on ListenBrainz are public (anyone can see them on your profile there).

Last.fm doesn't work for this any more: since 1 December 2026 a new Last.fm API key, and reading
recent tracks, need Last.fm Pro.

## Discord status (Lanyard)

1. Join Lanyard's Discord server: https://discord.gg/UrXF2cfJ7F (Lanyard only watches members).
2. In Discord, turn on Developer Mode (User Settings, then Advanced; some versions call the page
   Developer), then right-click your name and Copy User ID. It's 17 to 19 digits.
3. Put it in both pages on the title screen's card: `<aside class="now" data-discord="...">`.

For the song, Spotify has to be connected in Discord and shown on your profile. For the game,
Discord has to be sharing your detected activities.

Lanyard's data is public: anyone with your user ID can read your Discord status (online, idle and so
on) and everything Discord shows you doing, including any extra details a game or mod adds. The page
shows the song, the game's name and icon (asked from Discord when the game doesn't send a picture),
and your status at the top of the card with Discord's own icons (Online, Idle, Do Not Disturb or
Offline). To drop the status, delete `<p class="now-status" id="presence" ...>` in both pages.

## Playing (games)

While Discord shows you playing something, the row says "Playing", the game and for how long.
Lanyard only knows what you're doing right now, so "Last game" (shown after you stop) needs a small
helper that notices when you stop and saves it in your Lanyard KV, a little public key-value store
Lanyard gives every user. The helper is `tools/lanyard-last-game/`, a Cloudflare Worker that runs
once a minute (free plan; it has no web address, so it doesn't touch the domain).

1. Get a Lanyard API key: send `/apikey` to the Lanyard bot in its server. Keep it private.
2. Put your Discord user ID in `tools/lanyard-last-game/wrangler.jsonc` (`DISCORD_ID`).
3. From that folder: `npx wrangler login`, `npx wrangler deploy`, then
   `npx wrangler secret put LANYARD_KEY` and paste the key when asked.

It saves `last_game`, `last_game_icon` and `last_game_end`, and only writes when the game changes or
stops. Without it, the row is simply hidden when you're not playing.

## Skins

When you change a skin or cape in game, run this from the site folder:

```
python3 tools/update_skins.py
```

It downloads the current skin and cape for every account card and updates the card's UUID,
arm model and cape, on both pages. To add another account, copy one of the
`<article class="skin ...">` cards in both pages, change the name in it, and run the script.

## Look at it locally

Any static server works, for example:

```
python3 -m http.server 4173
```

then open http://localhost:4173 (French) or http://localhost:4173/en/ (English). Open it through
a server: the pages load their files from the site root, which doesn't work straight from the disk.

## Put it on lucaluna.xyz

The site is on GitHub Pages, from the `ETOI-LE/lucaluna.xyz` repository. The domain and its DNS stay
at Porkbun.

To publish a change, commit it and push to `main`. GitHub rebuilds the site within a minute or two.

### Keeping the domain safe

The domain is verified on GitHub (Settings → Pages in your account, not the repository). That means
only repositories in your account can publish to lucaluna.xyz or its subdomains, even if the site is
switched off or the repository is deleted. It stays that way as long as the
`_github-pages-challenge-ETOI-LE` TXT record stays at Porkbun, so don't delete it.

To take the site down for a while: Repository → Settings → Pages → Unpublish site, or change the
branch to none. Thanks to the verification, nobody else can claim the domain on GitHub meanwhile.

Also worth having: two-factor login on GitHub and Porkbun, and Porkbun's domain lock.

### DNS records at Porkbun

| Type  | Host | Answer |
|-------|------|--------|
| A     | (blank) | 185.199.108.153 |
| A     | (blank) | 185.199.109.153 |
| A     | (blank) | 185.199.110.153 |
| A     | (blank) | 185.199.111.153 |
| AAAA  | (blank) | 2606:50c0:8000::153 |
| AAAA  | (blank) | 2606:50c0:8001::153 |
| AAAA  | (blank) | 2606:50c0:8002::153 |
| AAAA  | (blank) | 2606:50c0:8003::153 |
| CNAME | www | etoi-le.github.io |
| TXT   | _github-pages-challenge-ETOI-LE | (the value GitHub gives you) |

Porkbun's own parking records for the blank host and `www` have to go, or they clash with these.

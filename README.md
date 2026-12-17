# lucaluna.xyz

A static site: plain HTML, CSS and JavaScript. There is no build step and nothing to install.

```
index.html              the page
assets/css/style.css    styles (day and night colours are at the top)
assets/js/main.js       day/night switch, the moving hero, scroll reveals, the map,
                        the live 2b2t numbers and the chat box
assets/js/skins.js      the 3D skin viewer in the Accounts section
assets/img/             renders of Longevity (WebP)
assets/skins/           the account skins and capes (PNG, straight from Mojang)
tools/update_skins.py   refreshes those skins (see below)
CNAME                   tells GitHub Pages which domain to serve
.nojekyll               tells GitHub Pages to serve the files as they are
```

## What's on the page

- **Top**: Longevity by day (Luca) or by night (Luna). Click either name, or the switch.
- **About**: what you're building and what you're listening to on Spotify (see below).
- **Longevity**: numbers and six renders.
- **Map**: the whole base from above. Pick a place to zoom to it; hover the map to read in-game X/Z.
- **Provincia**: a line drawing of a temple and live 2b2t numbers (players online from
  mcsrvstat.us, queue length from api.2b2t.vc, refreshed every minute while the panel is on
  screen; if either service is down the number shows a dash).
- **Accounts**: the three skins in 3D. Drag to turn them, click to wave; they look at the cursor.

There is also a chat box: press <kbd>T</kbd> (or <kbd>/</kbd>) anywhere, or use "Press T to chat"
in the footer. Commands: `/help`, `/time set day|night` (or a tick count like `/time set 13000`),
`/tp <place>` (any place on the map, or a section like `/tp provincia`), `/wave [account]`, `/queue`, `/seed`.

## Edit the text

The copy lives in `index.html`. The parts you will most likely want to change:

- the About section (`<section class="section about">`)
- your links: there is a commented-out list in the footer, just uncomment it and fill it in

The places on the map are the `PLACES` list in `assets/js/main.js`
(positions are in schematic blocks; the X/Z shown are counted from the Core).

The Provincia text is in `<section class="section provincia">`. When there are pictures of it,
the temple drawing (`<figure class="temple">`) is the bit to swap for an image.

## Listening to (Spotify)

Spotify only tells apps you've signed in to what you're playing, so a plain website can't ask it
directly. ListenBrainz (free, run by the non-profit MetaBrainz) can record your Spotify listening,
and anyone can read that through its API without a key, so the page asks ListenBrainz.

1. Make an account at listenbrainz.org and verify your email (it won't connect services until you do).
2. Go to Settings, then Connect services, and under Spotify pick "Record listening history".
   That part doesn't need Spotify Premium.
3. In `index.html`, the `id="np"` row has your ListenBrainz username in it:
   `data-listenbrainz="ETOI_LE"`. Change it there if the username ever changes.

While a song is playing the row says "Listening to" with little moving bars; otherwise "Last played"
and how long ago. ListenBrainz checks Spotify every so often rather than instantly, so a new song can
take a little while to show. Clicking the song opens it on Spotify. Until a username is filled in,
the row stays hidden.

Your listens on ListenBrainz are public (anyone can see them on your profile there), the same as
what this row shows.

Last.fm doesn't work for this any more: since 1 December 2026 a new Last.fm API key, and reading
recent tracks, need Last.fm Pro.

## Skins

When you change a skin or cape in game, run this from the site folder:

```
python3 tools/update_skins.py
```

It downloads the current skin and cape for every account card in `index.html` and updates
the card's UUID, arm model and cape. To add another account, copy one of the
`<article class="skin ...">` cards, change the name in it, and run the script.

## Look at it locally

Any static server works, for example:

```
python3 -m http.server 4173
```

then open http://localhost:4173. Opening `index.html` straight from the disk also works,
but the moving 3D effect on the hero needs a server (browsers block it for local files).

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

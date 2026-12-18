#!/usr/bin/env python3
"""Refresh the account skins shown in the Accounts section.

Run it from the site folder after changing a skin or cape in game:

    python3 tools/update_skins.py

For every card in index.html (French) and en/index.html (English) with a
data-account="..." attribute, it asks Mojang for that account's current skin and cape,
saves them to assets/skins/, and updates the card's UUID, arm model and cape flag.
To add an account, copy one of the <article class="skin ..."> cards in both pages,
change the name, and run this again.

Only the Python standard library is needed.
"""

import base64
import json
import re
import shutil
import ssl
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
PAGES = [SITE / "index.html", SITE / "en" / "index.html"]
SKINS = SITE / "assets" / "skins"
UA = {"User-Agent": "lucaluna-site-skin-updater"}


def get(url):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, r.read()
    except urllib.error.URLError as e:
        # Some Python installs on macOS have no certificate store; curl uses the system one.
        if not isinstance(e.reason, ssl.SSLError) or not shutil.which("curl"):
            raise
    out = subprocess.run(["curl", "-sSL", "--max-time", "20", "-A", UA["User-Agent"], "-w", "\n%{http_code}", url],
                         capture_output=True, check=True)
    body, _, code = out.stdout.rpartition(b"\n")
    return int(code), body


def get_json(url):
    status, body = get(url)
    if status != 200 or not body:
        return None
    return json.loads(body)


def dashed(u):
    return f"{u[0:8]}-{u[8:12]}-{u[12:16]}-{u[16:20]}-{u[20:32]}"


def fetch(name):
    profile = get_json(f"https://api.mojang.com/users/profiles/minecraft/{name}")
    if not profile:
        raise RuntimeError("no such account")
    uuid = profile["id"]
    session = get_json(f"https://sessionserver.mojang.com/session/minecraft/profile/{uuid}")
    textures = {}
    for prop in session.get("properties", []):
        if prop.get("name") == "textures":
            textures = json.loads(base64.b64decode(prop["value"]))["textures"]
    skin = textures.get("SKIN")
    if not skin:
        raise RuntimeError("account has the default skin")
    slim = skin.get("metadata", {}).get("model") == "slim"
    https = lambda u: u.replace("http://", "https://", 1)
    _, skin_png = get(https(skin["url"]))
    cape_png = None
    if textures.get("CAPE"):
        _, cape_png = get(https(textures["CAPE"]["url"]))
    return dashed(uuid), slim, skin_png, cape_png


def main():
    SKINS.mkdir(parents=True, exist_ok=True)
    card_re = re.compile(r'(<article class="skin[^"]*"[^>]*?data-account="([^"]+)"[^>]*>)(.*?)(</article>)', re.S)
    failed = False
    done = {}  # each account is downloaded once, then used on both pages

    def update(m):
        nonlocal failed
        tag, name, body, end = m.groups()
        if name not in done:
            try:
                done[name] = fetch(name)
            except (RuntimeError, urllib.error.URLError, subprocess.CalledProcessError, KeyError, ValueError) as e:
                print(f"  {name}: skipped ({e})")
                failed = True
                done[name] = None
                return m.group(0)
            uuid, slim, skin_png, cape_png = done[name]
            (SKINS / f"{name}.png").write_bytes(skin_png)
            cape_path = SKINS / f"{name}-cape.png"
            if cape_png:
                cape_path.write_bytes(cape_png)
            elif cape_path.exists():
                cape_path.unlink()
            print(f"  {name}: {'slim' if slim else 'classic'} arms, {'cape' if cape_png else 'no cape'}")
        if done[name] is None:
            return m.group(0)
        uuid, slim, skin_png, cape_png = done[name]
        tag = re.sub(r'data-uuid="[^"]*"', f'data-uuid="{uuid}"', tag)
        tag = re.sub(r'data-model="[^"]*"', f'data-model="{"slim" if slim else "classic"}"', tag)
        tag = re.sub(r'data-cape="[^"]*"', f'data-cape="{"true" if cape_png else "false"}"', tag)
        body = re.sub(r'(<p class="skin-uuid">)[^<]*(</p>)', rf"\g<1>{uuid}\g<2>", body)
        return tag + body + end

    print("Updating skins:")
    for page in PAGES:
        html = page.read_text(encoding="utf-8")
        page.write_text(card_re.sub(update, html), encoding="utf-8")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

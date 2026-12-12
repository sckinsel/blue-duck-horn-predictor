#!/usr/bin/env python3
"""Refresh herd/catalog.json from the public Blue Duck Farm Hired Hand site.

Downloads each public animal page, keeps a resized photo for every cow and
heifer (so the share card can draw them without a cross-origin canvas), and
writes pedigree, sex, DOB, and tip-to-tip rows through hiredhand-parse.js.

TT Jaguar Laura keeps the existing laura.jpg in the repo root.
"""

from __future__ import annotations

import json
import re
import subprocess
import time
import unicodedata
import urllib.request
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
HERD = ROOT / "herd"
PHOTO_DIR = HERD / "photos"
TMP = Path("/tmp/hh/pages")
SITE = "https://www.blueduckfarmtx.com"
LAURA_ID = "dca50378-76a1-48a2-89db-d13b3b76bd8c"
UA = "Mozilla/5.0 (compatible; BlueDuckHornPredictor/1.0; +https://www.blueduckfarmtx.com)"

LISTINGS = [
    ("Cows", "cow"),
    ("Heifers", "heifer"),
    ("bulls", "bull"),
    ("Herd-Sires", "herd-sire"),
    ("Prospects", "prospect"),
    ("calves", "calf"),
    ("forsale", "forsale"),
    ("Next-Generation", "next"),
]


def fetch(url: str) -> tuple[str, bytes]:
    request = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(request, timeout=40) as response:
        return response.geturl(), response.read()


def slug(name: str, animal_id: str) -> str:
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    text = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    if len(text) < 2:
        text = animal_id.split("-")[0]
    return text[:60]


def save_photo(data: bytes, dest: Path) -> None:
    image = Image.open(BytesIO(data))
    image = image.convert("RGB")
    if min(image.size) < 80:
        raise ValueError(f"image too small: {image.size}")
    image.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    image.save(dest, "JPEG", quality=86, optimize=True)


def main() -> None:
    TMP.mkdir(parents=True, exist_ok=True)
    PHOTO_DIR.mkdir(parents=True, exist_ok=True)
    grouped: dict[str, dict] = {}

    for path, group in LISTINGS:
        url = f"{SITE}/{path}"
        try:
            final, body = fetch(url)
        except Exception as exc:
            print(f"skip listing {path}: {exc}")
            continue
        html = body.decode("utf-8", "replace")
        (TMP / f"listing-{path}.html").write_text(html, encoding="utf-8")
        for block in re.split(r'class="animal-list-item', html, flags=re.I)[1:]:
            match = re.search(r"AnimalID=([^\"&]+)", block, re.I)
            if not match:
                continue
            animal_id = match.group(1)
            entry = grouped.setdefault(animal_id, {"id": animal_id, "groups": [], "listingUrl": final, "listingPhoto": ""})
            if group not in entry["groups"]:
                entry["groups"].append(group)
            src = re.search(r'<img\b[^>]*\bsrc="([^"]+)"', block, re.I)
            if src and not entry.get("listingPhoto"):
                entry["listingPhoto"] = src.group(1)
        print(f"{path}: {sum(1 for a in grouped.values() if group in a['groups'])} tagged {group}")

    try:
        _, site_map = fetch(f"{SITE}/sitemap.xml")
        (TMP / "sitemap.xml").write_bytes(site_map)
        for match in re.finditer(r"AnimalID=([0-9a-f-]{8,})", site_map.decode("utf-8", "replace"), re.I):
            animal_id = match.group(1)
            grouped.setdefault(animal_id, {"id": animal_id, "groups": [], "listingUrl": "", "listingPhoto": ""})
    except Exception as exc:
        print(f"sitemap: {exc}")

    manifest = []
    used_slugs: set[str] = set()
    for index, animal_id in enumerate(sorted(grouped)):
        page = f"{SITE}/Default.aspx?AnimalID={animal_id}"
        try:
            final, body = fetch(page)
        except Exception as exc:
            print(f"FAIL {animal_id}: {exc}")
            continue
        html = body.decode("utf-8", "replace")
        html_path = TMP / f"{animal_id}.html"
        html_path.write_text(html, encoding="utf-8")
        title = re.search(r'class="[^"]*PageHeadingTitle[^"]*"[^>]*>([\s\S]*?)</h2>', html, re.I)
        name = re.sub(r"<[^>]+>", " ", title.group(1) if title else animal_id)
        name = re.sub(r"\s+", " ", name).strip() or animal_id
        photo_match = re.search(r'src="([^"]+)"[^>]*id="[^"]*AnimalDetail_imgAnimal"', html, re.I | re.S)
        if not photo_match:
            photo_match = re.search(r'id="[^"]*AnimalDetail_imgAnimal"[^>]*src="([^"]+)"', html, re.I | re.S)
        photo_url = photo_match.group(1) if photo_match else grouped[animal_id].get("listingPhoto", "")
        groups = grouped[animal_id]["groups"]
        photo_file = ""
        spotlight = "cow" in groups or "heifer" in groups
        if animal_id.lower() == LAURA_ID:
            photo_file = "laura.jpg"
        elif spotlight and photo_url:
            file_slug = slug(name, animal_id)
            if file_slug in used_slugs:
                file_slug = f"{file_slug}-{animal_id.split('-')[0]}"
            used_slugs.add(file_slug)
            dest = PHOTO_DIR / f"{file_slug}.jpg"
            try:
                _, image_bytes = fetch(photo_url)
                save_photo(image_bytes, dest)
                photo_file = f"herd/photos/{file_slug}.jpg"
                print(f"photo {name} -> {photo_file}")
            except Exception as exc:
                print(f"photo FAIL {name}: {exc}")
                spotlight = False
        manifest.append(
            {
                "id": animal_id,
                "name": name,
                "groups": groups,
                "finalUrl": final,
                "html": str(html_path),
                "photo": photo_file,
                "spotlight": bool(spotlight and photo_file),
                "photoUrl": photo_url,
            }
        )
        if index % 8 == 7:
            time.sleep(0.4)
        else:
            time.sleep(0.15)

    manifest_path = TMP / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"pages {len(manifest)} spotlight {sum(1 for a in manifest if a['spotlight'])}")
    subprocess.check_call(["node", str(HERD / "build_catalog.cjs"), str(manifest_path)], cwd=ROOT)


if __name__ == "__main__":
    main()

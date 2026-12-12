#!/usr/bin/env python3
"""Refresh the share-card spotlight from blueduckfarmtx.com.

The strip rotates six named animals plus every current For Sale animal that
is not a steer. Sale prices are copied from the animal page. Laura keeps
laura.jpg in the repo root.
"""

from __future__ import annotations

import json
import re
import urllib.request
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
HERD = ROOT / "herd"
PHOTO_DIR = HERD / "photos"
SITE = "https://www.blueduckfarmtx.com"
UA = "Mozilla/5.0 (compatible; BlueDuckHornPredictor/1.0; +https://www.blueduckfarmtx.com)"

# Exact animals Scott asked to keep in the rotation, in display order.
SHOWCASE = [
    ("0f035bd8-28fd-4567-ae09-5f3bbed21be1", "herd/photos/nacc-bam-bam.jpg"),
    ("aa5fc703-24f7-4d77-80e3-22df00b3fb7e", "herd/photos/rnl-wilma.jpg"),
    ("7ed1f1d1-0c93-4095-9519-f621d1ff7504", "herd/photos/dh-whiskey-girl.jpg"),
    ("dca50378-76a1-48a2-89db-d13b3b76bd8c", "laura.jpg"),
    ("094dba65-5548-4acc-873a-ed5c143d4514", "herd/photos/jest-a-jungle-cat.jpg"),
    ("efbdc6bd-f8c8-4f25-a12e-d81159735b42", "herd/photos/sicario.jpg"),
]
SALE_PHOTOS = {
    "dfd3df65-a73e-4b00-9ce2-e94fa55b292f": "herd/photos/breezy-becca.jpg",
    "24100bfe-f07a-4f93-8818-caa496f68fdd": "herd/photos/line-of-fire.jpg",
    "92b3cf9e-a231-4f28-8bfc-d8a06d026b22": "herd/photos/jammin-rose.jpg",
}


def fetch(url: str) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(request, timeout=40) as response:
        return response.read().decode("utf-8", "replace")


def page_name(html: str) -> str:
    match = re.search(r'class="[^"]*PageHeadingTitle[^"]*"[^>]*>([\s\S]*?)</h2>', html)
    text = re.sub(r"<[^>]+>", " ", match.group(1) if match else "")
    return re.sub(r"\s+", " ", text).strip()


def page_price(html: str) -> str:
    match = re.search(r"Sales Price:[\s\S]{0,500}?animal-detail-comments\">\s*([^<]+)", html)
    price = re.sub(r"\s+", " ", match.group(1)).strip() if match else ""
    return price if re.fullmatch(r"\$[\d,]+", price) else ""


def page_photo(html: str) -> str:
    match = re.search(r'src="([^"]+)"[^>]*id="[^"]*AnimalDetail_imgAnimal"', html, re.S)
    if not match:
        match = re.search(r'id="[^"]*AnimalDetail_imgAnimal"[^>]*src="([^"]+)"', html, re.S)
    return match.group(1) if match else ""


def save_photo(url: str, rel: str) -> None:
    if rel == "laura.jpg":
        return
    request = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(request, timeout=40) as response:
        image = Image.open(BytesIO(response.read())).convert("RGB")
    image.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
    dest = ROOT / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    image.save(dest, "JPEG", quality=86, optimize=True)


def for_sale_ids() -> list[tuple[str, str]]:
    html = fetch(f"{SITE}/forsale")
    found = []
    for block in re.split(r'class="animal-list-item', html, flags=re.I)[1:]:
        href = re.search(r"AnimalID=([^\"&]+)", block)
        name = re.search(r'class="animalName"[^>]*>([\s\S]*?)</a>', block)
        if not href or not name:
            continue
        label = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", name.group(1))).strip()
        if re.search(r"\(steer\)", label, re.I):
            continue
        price = ""
        listed = re.search(r"For Sale\s*-\s*(\$[\d,]+)", block)
        if listed:
            price = listed.group(1)
        found.append((href.group(1), price))
    return found


def main() -> None:
    animals = []
    seen = set()
    sale_prices = {animal_id: price for animal_id, price in for_sale_ids()}
    ordered = list(SHOWCASE)
    for animal_id in sale_prices:
        if animal_id not in {item[0] for item in ordered}:
            ordered.append((animal_id, SALE_PHOTOS.get(animal_id, f"herd/photos/{animal_id.split('-')[0]}.jpg")))

    for animal_id, rel in ordered:
        if animal_id in seen:
            continue
        seen.add(animal_id)
        html = fetch(f"{SITE}/Default.aspx?AnimalID={animal_id}")
        name = page_name(html)
        if re.search(r"\(steer\)", name, re.I):
            continue
        photo = page_photo(html)
        if photo and rel != "laura.jpg":
            save_photo(photo, rel)
        price = page_price(html) or sale_prices.get(animal_id, "")
        row = {"name": name, "photo": rel}
        if animal_id in sale_prices:
            row["forSale"] = True
            if price:
                row["salePrice"] = price
        animals.append(row)
        print(name, row.get("salePrice", ""))

    catalog = {
        "source": f"{SITE}/",
        "retrieved": "2026-12-12",
        "animals": animals,
    }
    (HERD / "catalog.json").write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {len(animals)} spotlight animals")


if __name__ == "__main__":
    main()

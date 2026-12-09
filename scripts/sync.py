#!/usr/bin/env python3
"""MAK Motorcycles — daily stock sync.

Pulls gdrive:"Awais pics" (one folder per bike), converts photos to web-size
JPEGs, reads any description text, writes site/bikes.json, and pushes to
GitHub Pages if anything changed.

Folder conventions (all optional except the folder itself):
  * Folder name = bike title, e.g. "2020 Yamaha XMAX 125".
    Add "SOLD" anywhere in the name to show it as sold.
  * Any .txt / .md / .docx / Google Doc in the folder = description.
    Lines like "Price: £2,995", "Mileage: 8,000" become spec chips.
  * Photo named with "cover" (e.g. cover.jpg) is used as the main image,
    otherwise photos are shown in filename order.
  * Delete the folder from Drive to remove the bike from the site.

Usage: sync.py [--no-pull] [--no-push]
"""
import hashlib, json, re, shutil, subprocess, sys, zipfile
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image, ImageOps
try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:
    pass

REPO = Path(__file__).resolve().parent.parent
SITE = REPO / "docs"
STOCK = SITE / "stock"
DATA = SITE / "bikes.json"
CACHE = Path.home() / ".hermes/cache/mak-drive"
REMOTE = "gdrive:Awais pics"
IMG_EXT = {".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp"}
TXT_EXT = {".txt", ".md"}
FULL, THUMB = 1800, 720
# per-bike tweaks that live in the repo, not on Drive: {"slug": {"cover": "<drive filename>"}}
try:
    OVR = json.loads((REPO / "overrides.json").read_text())
except Exception:
    OVR = {}

KNOWN_FIELDS = {
    "price": "Price", "mileage": "Mileage", "miles": "Mileage", "engine": "Engine",
    "cc": "Engine", "colour": "Colour", "color": "Colour", "mot": "MOT",
    "licence": "Licence", "license": "Licence", "owners": "Owners", "year": "Year",
    "service history": "Service history", "fuel": "Fuel", "gearbox": "Gearbox",
}


def log(*a):
    print("[mak-sync]", *a, flush=True)


def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-") or "bike"


def read_docx(p):
    with zipfile.ZipFile(p) as z:
        root = ET.fromstring(z.read("word/document.xml"))
    ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    return "\n".join("".join(t.text or "" for t in para.iter(ns + "t")) for para in root.iter(ns + "p"))


def parse_description(text):
    specs, body = [], []
    for raw in text.replace("\r", "").split("\n"):
        line = raw.strip().lstrip("\ufeff")
        m = re.match(r"^([A-Za-z][A-Za-z ]{1,20})\s*[:\-–]\s*(.+)$", line)
        if m and m.group(1).strip().lower() in KNOWN_FIELDS:
            specs.append([KNOWN_FIELDS[m.group(1).strip().lower()], m.group(2).strip()])
        else:
            body.append(line)
    paras, cur = [], []
    for line in body:
        if line:
            cur.append(line)
        elif cur:
            paras.append(" ".join(cur)); cur = []
    if cur:
        paras.append(" ".join(cur))
    return specs, paras


def file_hash(p):
    h = hashlib.sha1()
    h.update(str(p.stat().st_size).encode()); h.update(str(int(p.stat().st_mtime)).encode()); h.update(p.name.encode())
    return h.hexdigest()[:10]


def convert(src, dst, size):
    if dst.exists():
        return
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((size, size), Image.LANCZOS)
        dst.parent.mkdir(parents=True, exist_ok=True)
        im.save(dst, "JPEG", quality=82, optimize=True, progressive=True)


def build():
    old = {}
    if DATA.exists():
        try:
            old = {b["slug"]: b for b in json.loads(DATA.read_text())["bikes"]}
        except Exception:
            pass
    bikes, keep_dirs = [], set()
    folders = sorted([d for d in CACHE.iterdir() if d.is_dir()], key=lambda d: d.name.lower())
    for d in folders:
        name = d.name.strip()
        sold = bool(re.search(r"\bsold\b", name, re.I))
        title = re.sub(r"[\s\-–(\[]*\bsold\b[\s)\]]*", " ", name, flags=re.I).strip() if sold else name
        slug = slugify(title)
        imgs = sorted([f for f in d.rglob("*") if f.suffix.lower() in IMG_EXT], key=lambda f: f.name.lower())
        if not imgs:
            log("skip (no photos):", name); continue
        cover = OVR.get(slug, {}).get("cover", "")
        imgs.sort(key=lambda f: 0 if (f.name == cover or "cover" in f.stem.lower()) else 1)
        text = ""
        for f in sorted(d.rglob("*")):
            try:
                if f.suffix.lower() in TXT_EXT:
                    text += f.read_text(errors="ignore") + "\n\n"
                elif f.suffix.lower() == ".docx":
                    text += read_docx(f) + "\n\n"
            except Exception as e:
                log("desc read failed", f, e)
        specs, paras = parse_description(text)
        year = re.match(r"^(19|20)\d{2}\b", title)
        photos = []
        for f in imgs:
            hid = file_hash(f)
            full = STOCK / slug / f"{hid}.jpg"
            thumb = STOCK / slug / f"{hid}-t.jpg"
            try:
                convert(f, full, FULL); convert(f, thumb, THUMB)
            except Exception as e:
                log("image failed", f, e); continue
            with Image.open(full) as im:
                w, h = im.size
            photos.append({"src": f"stock/{slug}/{hid}.jpg", "thumb": f"stock/{slug}/{hid}-t.jpg", "w": w, "h": h})
            keep_dirs.add(full); keep_dirs.add(thumb)
        if not photos:
            continue
        prev = old.get(slug, {})
        make_model = title[year.end():].strip() if year else title
        bikes.append({
            "slug": slug, "title": title, "year": year.group(0) if year else None,
            "make": make_model.split(" ")[0] if make_model else None,
            "model": " ".join(make_model.split(" ")[1:]) or None,
            "sold": sold, "specs": specs, "description": paras, "photos": photos,
            "added": prev.get("added") or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        })
    # newest first, sold last
    bikes.sort(key=lambda b: b["title"])
    bikes.sort(key=lambda b: b["added"], reverse=True)
    bikes.sort(key=lambda b: b["sold"])
    # prune images for photos/bikes that no longer exist
    if STOCK.exists():
        for f in STOCK.rglob("*.jpg"):
            if f not in keep_dirs:
                f.unlink()
        for dd in sorted(STOCK.iterdir()):
            if dd.is_dir() and not any(dd.iterdir()):
                dd.rmdir()
    prev_payload = {}
    if DATA.exists():
        try:
            prev_payload = json.loads(DATA.read_text())
        except Exception:
            pass
    changed = prev_payload.get("bikes") != bikes
    updated = datetime.now(timezone.utc).strftime("%Y-%m-%d") if changed else prev_payload.get("updated")
    payload = {"updated": updated, "bikes": bikes}
    new = json.dumps(payload, indent=1, ensure_ascii=False)
    DATA.write_text(new)
    log(f"{len(bikes)} bikes, {sum(len(b['photos']) for b in bikes)} photos, changed={changed}")
    new_slugs = {b["slug"]: b for b in bikes}
    for s, b in new_slugs.items():
        if s not in old:
            log("NEW:", b["title"], f"({len(b['photos'])} photos)")
        elif b["sold"] and not old[s].get("sold"):
            log("SOLD:", b["title"])
        elif b != old[s]:
            log("UPDATED:", b["title"])
    for s, b in old.items():
        if s not in new_slugs:
            log("REMOVED:", b["title"])
    return bikes


def git(*args):
    return subprocess.run(["git", "-C", str(REPO), *args], capture_output=True, text=True)


def main():
    if "--no-pull" not in sys.argv:
        CACHE.mkdir(parents=True, exist_ok=True)
        r = subprocess.run(["rclone", "sync", REMOTE, str(CACHE), "--drive-export-formats", "txt"],
                           capture_output=True, text=True)
        if r.returncode:
            log("rclone failed:", r.stderr[-800:]); sys.exit(2)
    bikes = build()
    if "--no-push" in sys.argv:
        return
    git("add", "-A", "docs", "scripts", "overrides.json")
    if git("diff", "--cached", "--quiet").returncode == 0:
        log("no changes — site already up to date"); return
    stat = git("diff", "--cached", "--stat").stdout.strip().splitlines()[-1:]
    git("commit", "-m", f"Stock sync {datetime.now():%Y-%m-%d}: {len(bikes)} bikes")
    p = git("push", "origin", "HEAD")
    if p.returncode:
        log("push failed:", p.stderr[-800:]); sys.exit(3)
    log("pushed:", *stat)
    for b in bikes:
        log(" -", b["title"], "(SOLD)" if b["sold"] else "", f"{len(b['photos'])} photos", "desc" if b["description"] else "no desc")


if __name__ == "__main__":
    main()

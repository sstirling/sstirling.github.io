#!/usr/bin/env python3
"""Build data/portfolio.csv from the six legacy per-section CSVs and the two
hardcoded arrays in scripts.js.

Why this exists as a script rather than a one-time hand edit: the seven sections
of the portfolio were stored in six different places using five different column
vocabularies, and two of them (music, photography) lived in JavaScript rather
than in data at all. Deriving the unified file in code means every row's
provenance is auditable and the migration can be re-run if a legacy file is
corrected before the cutover.

Run from the repo root:
    python3 scripts/migrate_to_unified.py

Inputs are never modified. The only output is data/portfolio.csv.
"""

import csv
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = DATA / "portfolio.csv"

# The unified schema. Every section uses this exact header; a section simply
# leaves the columns it does not need empty.
#
# Deliberately absent:
#   date       - no legacy source records one, so every row would be blank. An
#                all-empty column is the exact problem this migration removes
#                (portfolio-reporting.csv carried 18 of them). Add it only if
#                the values will actually be backfilled.
#   assets.id  - OpenSea export artifact, machine-generated, never read.
FIELDS = [
    "section",
    "title",
    "description",
    "image",
    "alt",
    "link",
    "link_label",
    "pdf",
    "badge_text",
    "badge_image",
    "tag",
    "slug",
]

# Link text currently produced by the two legacy renderers. Preserved verbatim so
# the migration changes structure without changing a single visible string.
LABEL_READ = "Read More"      # renderReportingCard
LABEL_LEARN = "Learn More"    # renderProjectCard


def blank():
    return {f: "" for f in FIELDS}


def clean(row, key):
    """Legacy CSVs carry stray whitespace and, in reporting, 18 unnamed trailing
    columns that csv.DictReader collects under None. Guard against both."""
    if not isinstance(row, dict):
        return ""
    return (row.get(key) or "").strip()


def strip_trophy(text):
    """Drop a leading trophy emoji and its colon from award text.

    Every legacy AwdDesc value began "<trophy>: ". That emoji stood in for a
    badge back when the Award column's badge image was never rendered. Now that
    the badge image is drawn beside the text, keeping the emoji would show two
    trophies on the same line.
    """
    return re.sub(r"^\s*\U0001F3C6\s*:?\s*", "", text)


def read_csv(name):
    path = DATA / name
    if not path.exists():
        sys.exit(f"missing input: {path}")
    with path.open(newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def do_reporting():
    out = []
    for r in read_csv("portfolio-reporting.csv"):
        e = blank()
        e.update(
            section="reporting",
            title=clean(r, "Title"),
            description=clean(r, "Description"),
            image=clean(r, "Pic_Link"),
            # No alt column existed; the renderer fell back to the title. Left
            # empty so the new renderer applies the same fallback rather than
            # inventing alt text nobody wrote.
            link=clean(r, "Link"),
            link_label=LABEL_READ if clean(r, "Link") else "",
            pdf=clean(r, "pdf"),
            badge_text=strip_trophy(clean(r, "AwdDesc")),
            # Award holds a badge image URL. Populated on a handful of rows and
            # never rendered by the old code; now surfaced.
            badge_image=clean(r, "Award"),
            tag=clean(r, "Category"),
        )
        out.append(e)
    return out


def do_editing():
    out = []
    for r in read_csv("portfolio-editing.csv"):
        e = blank()
        e.update(
            section="editing",
            title=clean(r, "Title"),
            description=clean(r, "Description"),
            image=clean(r, "Pic_Link"),
            link=clean(r, "Link"),
            link_label=LABEL_READ if clean(r, "Link") else "",
            badge_text=strip_trophy(clean(r, "AwdDesc")),
            badge_image=clean(r, "Award"),
            # Every row is "Editing", so this cannot filter anything. Carried
            # across anyway; the renderer only draws filter pills for sections
            # with two or more distinct tags.
            tag=clean(r, "Category"),
        )
        out.append(e)
    return out


def do_graphics():
    out = []
    for r in read_csv("portfolio-graphics.csv"):
        e = blank()
        e.update(
            section="graphics",
            title=clean(r, "Title"),
            image=clean(r, "Pic_Link"),
            # 68/68 rows have hand-written alt text that the old renderer never
            # read, substituting the title instead. This is the whole point.
            alt=clean(r, "Alt"),
            link=clean(r, "Link"),
            link_label=LABEL_LEARN if clean(r, "Link") else "",
        )
        out.append(e)
    return out


def do_projects():
    out = []
    for r in read_csv("portfolio-projects.csv"):
        e = blank()
        e.update(
            section="projects",
            title=clean(r, "Title"),
            description=clean(r, "Description"),
            image=clean(r, "Pic_Link"),
            link=clean(r, "Link"),
            link_label=LABEL_LEARN if clean(r, "Link") else "",
            tag=clean(r, "Category"),
            # Unused by any renderer, but hand-authored, so it is preserved
            # rather than discarded.
            slug=clean(r, "slug"),
        )
        out.append(e)
    return out


def do_art():
    out = []
    for r in read_csv("art-portfolio.csv"):
        name = clean(r, "assets.name")
        e = blank()
        e.update(
            section="art",
            title=name,
            description=clean(r, "assets.description"),
            # Kept on the full-size URL: switching the grid to
            # assets.image_thumbnail_url was offered and not taken.
            image=clean(r, "assets.image_url"),
            alt=name,
        )
        out.append(e)
    return out


def do_music():
    """portfolio-music.csv was orphaned - nothing in scripts.js referenced it -
    while the live section used a hardcoded array of the same eight track IDs.
    The CSV is the better source because it also carries the track titles, which
    the hardcoded version dropped.

    Its cells are mangled: each begins mid-URL at the numeric track ID because
    the export split on a comma inside the embed markup. The ID and the title are
    both still recoverable by pattern, which is all that is needed - storing the
    track reference instead of raw iframe HTML keeps markup out of the data.
    """
    out = []
    for r in read_csv("portfolio-music.csv"):
        cell = (r.get("embed") or "").strip()
        m = re.match(r"(\d+)", cell)
        if not m:
            continue
        track_id = m.group(1)
        # Every row links the artist ("Steef") and then the track; the track
        # title is the last title= attribute in the cell.
        titles = [t for t in re.findall(r"title='([^']*)'", cell) if t != "Steef"]
        e = blank()
        e.update(
            section="music",
            title=titles[-1] if titles else "",
            link=f"https://api.soundcloud.com/tracks/{track_id}",
        )
        out.append(e)
    return out


def do_photography():
    """Photography had no data file at all - 20 S3 URLs hardcoded in scripts.js,
    every one sharing alt="Photography".

    scripts/photo-alt.csv is now the source of record for this section: it holds
    the URLs in display order alongside alt text written by looking at each
    image. It deliberately does NOT read scripts.js, because the Phase 2 rewrite
    removed that hardcoded array - a migration that depends on a file the
    migration itself makes obsolete can only ever be run once.
    """
    alt_path = Path(__file__).resolve().parent / "photo-alt.csv"
    if not alt_path.exists():
        sys.exit(f"missing input: {alt_path}")

    out, missing = [], []
    seen = set()
    with alt_path.open(newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            url = (row.get("url") or "").strip()
            alt = (row.get("alt") or "").strip()
            if not url or url in seen:
                continue
            seen.add(url)
            if not alt:
                missing.append(url.rsplit("/", 1)[-1])
            e = blank()
            e.update(section="photography", image=url, alt=alt)
            out.append(e)

    if missing:
        # Refuse to ship images with no alt text rather than silently emitting
        # blanks; the point of the migration is to fix accessibility, not move it.
        sys.exit("no alt text for: " + ", ".join(missing))
    return out


SECTIONS = [
    ("reporting", do_reporting),
    ("editing", do_editing),
    ("graphics", do_graphics),
    ("projects", do_projects),
    ("art", do_art),
    ("music", do_music),
    ("photography", do_photography),
]

EXPECTED = {
    "reporting": 42,
    "editing": 15,
    "graphics": 68,
    "projects": 7,
    "art": 15,
    "music": 8,
    "photography": 20,
}


def main():
    rows, counts = [], {}
    for name, fn in SECTIONS:
        got = fn()
        counts[name] = len(got)
        rows.extend(got)

    problems = [
        f"  {s}: expected {EXPECTED[s]}, got {counts[s]}"
        for s in EXPECTED
        if counts[s] != EXPECTED[s]
    ]
    if problems:
        sys.exit("row count mismatch - legacy inputs changed?\n" + "\n".join(problems))

    # Every row must carry something renderable, or it would be an invisible row.
    for i, r in enumerate(rows, start=2):
        if not (r["title"] or r["image"] or r["link"]):
            sys.exit(f"row {i} ({r['section']}) has no title, image or link")

    with OUT.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows)

    print(f"wrote {OUT.relative_to(ROOT)}")
    for name, _ in SECTIONS:
        print(f"  {name:<13} {counts[name]:>3}")
    print(f"  {'total':<13} {len(rows):>3}")


if __name__ == "__main__":
    main()

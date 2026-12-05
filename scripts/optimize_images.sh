#!/usr/bin/env bash
#
# Generate WebP copies of the images in assets/ that the site actually uses.
#
# Why: several assets are multi-megabyte PNGs displayed at a few hundred pixels
# wide. nws-map.png is 3.2MB. WebP at a sane width cuts that by roughly 90%
# without a visible difference at display size.
#
# What it does NOT do:
#   - It never modifies or deletes an original. Raw files are immutable; this
#     writes new sibling .webp files only.
#   - It only covers /assets/. Of the 182 rows in portfolio.csv, 26 point at
#     /assets/; the other ~156 are in the separate `graphics` repo or on S3 and
#     googleusercontent, and are not ours to convert here.
#
# Requirements: cwebp (`brew install webp`). No Python packages are installed
# and nothing is added to the environment, so there is no virtualenv involved:
# the Python below is stdlib csv parsing only, run with -I so it cannot pick up
# anything from the working directory.
#
# Safe to re-run. A .webp newer than its source is left alone.
#
# Usage:
#   scripts/optimize_images.sh            # convert
#   scripts/optimize_images.sh --check    # report only, write nothing

set -euo pipefail
cd "$(dirname "$0")/.."

MAX_WIDTH=1400     # comfortably above the largest display size (lead card at 2x)
QUALITY=82         # visually lossless for charts and maps at display size

CHECK_ONLY=false
[ "${1:-}" = "--check" ] && CHECK_ONLY=true

if ! command -v cwebp >/dev/null 2>&1; then
    echo "error: cwebp not found. Install it with: brew install webp" >&2
    exit 1
fi

REFERENCED=$(mktemp)
trap 'rm -f "$REFERENCED"' EXIT

# Which /assets/ images does the data file actually point at?
python3 -I - > "$REFERENCED" <<'PY'
import csv

seen = []
with open("data/portfolio.csv", newline="", encoding="utf-8") as fh:
    for row in csv.DictReader(fh):
        for column in ("image", "badge_image"):
            value = (row.get(column) or "").strip()
            if value.startswith("/assets/") and value.lower().endswith((".png", ".jpg", ".jpeg")):
                if value not in seen:
                    seen.append(value)

for value in seen:
    print(value.lstrip("/"))
PY

total_src=0
total_webp=0
converted=0
skipped=0
missing=0

printf '%-40s %10s %10s %7s\n' "FILE" "ORIGINAL" "WEBP" "SAVED"
printf '%s\n' "----------------------------------------------------------------------"

while IFS= read -r src; do
    [ -z "$src" ] && continue

    if [ ! -f "$src" ]; then
        echo "MISSING: $src is referenced by portfolio.csv but not on disk" >&2
        missing=$((missing + 1))
        continue
    fi

    dest="${src%.*}.webp"
    src_bytes=$(wc -c < "$src" | tr -d ' ')
    total_src=$((total_src + src_bytes))

    if [ -f "$dest" ] && [ "$dest" -nt "$src" ]; then
        skipped=$((skipped + 1))
    elif [ "$CHECK_ONLY" = true ]; then
        printf '%-40s %10s %10s %7s\n' "$(basename "$src")" "$src_bytes" "-" "would convert"
        continue
    else
        # Only downscale. `cwebp -resize` happily UPSCALES a source narrower
        # than the target, which would make the file bigger for no gain, so
        # check the real width first. sips is macOS built-in.
        src_w=$(sips -g pixelWidth "$src" 2>/dev/null | awk '/pixelWidth/{print $2}')
        if [ -n "$src_w" ] && [ "$src_w" -gt "$MAX_WIDTH" ]; then
            cwebp -quiet -q "$QUALITY" -resize "$MAX_WIDTH" 0 "$src" -o "$dest"
        else
            cwebp -quiet -q "$QUALITY" "$src" -o "$dest"
        fi
        converted=$((converted + 1))
    fi

    webp_bytes=$(wc -c < "$dest" | tr -d ' ')
    total_webp=$((total_webp + webp_bytes))
    saved=$(( 100 - (webp_bytes * 100 / src_bytes) ))
    printf '%-40s %10s %10s %6s%%\n' "$(basename "$src")" "$src_bytes" "$webp_bytes" "$saved"
done < "$REFERENCED"

echo
if [ "$CHECK_ONLY" = false ]; then
    echo "converted: $converted   already current: $skipped   missing: $missing"
    if [ "$total_src" -gt 0 ]; then
        printf 'total: %s bytes -> %s bytes (%s%% smaller)\n' \
            "$total_src" "$total_webp" "$(( 100 - (total_webp * 100 / total_src) ))"
    fi

    # The renderer swaps .png/.jpg for .webp on any /assets/ path, so every
    # referenced asset must have one or the page would 404 a <source>.
    incomplete=0
    while IFS= read -r src; do
        [ -z "$src" ] && continue
        [ -f "$src" ] || continue
        [ -f "${src%.*}.webp" ] || { echo "NO WEBP: $src" >&2; incomplete=$((incomplete + 1)); }
    done < "$REFERENCED"
    if [ "$incomplete" -gt 0 ]; then
        echo "error: $incomplete referenced asset(s) have no .webp" >&2
        exit 1
    fi
    echo "every referenced /assets/ image has a .webp"
fi

# Assets on disk that nothing references: not converted, worth knowing about.
echo
echo "unreferenced files in assets/ (not converted):"
found_unreferenced=false
for f in assets/*.png assets/*.jpg assets/*.jpeg; do
    [ -f "$f" ] || continue
    if ! grep -qxF "$f" "$REFERENCED"; then
        printf '  %7sK  %s\n' "$(( $(wc -c < "$f") / 1024 ))" "$f"
        found_unreferenced=true
    fi
done
[ "$found_unreferenced" = false ] && echo "  none"

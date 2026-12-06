# sstirling.com

Personal portfolio site for Stephen Stirling — data reporter and editor. Reporting,
editing, graphics, personal projects, art, music and photography on one page.

- **Live:** <https://sstirling.com>
- **Repo:** `sstirling/sstirling.github.io` (a GitHub Pages *user site*)
- **Build:** none. Static HTML, CSS and vanilla JavaScript, served straight from
  the `master` branch. No Jekyll, no bundler, no Actions workflow.

---

## How the site is put together

Four files do the work:

| File | Role |
|---|---|
| `index.html` | Page shell: nav, empty section containers, footer |
| `styles.css` | All styling, including the design tokens in `:root` |
| `scripts.js` | Fetches the data, renders every section |
| `data/portfolio.csv` | **All content for every section** |

`index.html` ships with an intro and an empty wall. On load, `scripts.js` fetches
`data/portfolio.csv` once and builds everything else from it. Nothing on the page
below the intro is hardcoded content.

Parsing uses [PapaParse](https://www.papaparse.com/), loaded from a CDN.

### The wall

The page is one wall of work, not a stack of sections. Each row in the data file
becomes a tile showing its image at its natural shape, with no fixed crop, so a
chart keeps its title and legend.

- **Type chips** at the top narrow the wall to one `section` value: reporting,
  editing, graphics, projects, art, music or photography. The chips stay pinned
  to the top of the window while scrolling.
- **Topic chips** appear under them when the chosen type has two or more
  distinct `tag` values. Today that is reporting only.
- **Opening a tile** shows the piece large, with the description, award and
  links that the wall leaves off. Music tiles open a SoundCloud player;
  photographs show their alt text as a caption.
- **30 tiles show at first**, with a button that adds 30 more.
- **The address records the view**: `sstirling.com/#reporting` opens the
  reporting view, and `#reporting/Enterprise` a topic within it. Links to the
  old section anchors (`#art`, `#graphics` and so on) therefore still land on
  the right work.

### How the wall is sorted

**Inside one type** (a chip is selected): file order, newest first, with any
`pin` applied. See "Order, and pinning" below.

**In the Everything view** the types are mixed on purpose, so the page does not
show 44 reporting pieces before anything else:

1. Each type is put in its own order, as above.
2. Each piece is scored by how far down its own type it sits: 0 for the first,
   just under 1 for the last.
3. The wall is sorted on that score. Ties go to the type listed first in the
   chips.

So the wall opens with the top piece of each type, reporting first. After that
the types appear in proportion to their size, each in its own order, newest
near the top. Nothing is random; the wall is the same on every visit.

Tiles are dealt left to right across the columns, so the order reads across the
rows. The column count follows the width of the wall: one below 600px, two
below 1000px, three below 1700px, four above.

---

## Adding an entry

### The easy way: the form

Open `tools/add-entry.html` in a browser. It is a local tool — it does not write
anything to the server, it just hands you an updated CSV.

1. Serve the repo locally (see below) and open
   <http://127.0.0.1:8000/tools/add-entry.html>, then click **Load from
   data/portfolio.csv**.
   *Or* open the file straight off disk and use the file picker instead — a page
   opened via `file://` is not allowed to read neighbouring files, which is why
   the picker exists.
2. Pick a section. The form shows only the fields that section can display.
3. Fill it in. The preview on the right is a real tile rendered with the live
   stylesheet, not a mockup, followed by what the detail view will add.
4. Click **Add entry**. It refuses rows that are missing a required field or that
   have a malformed path, and warns about duplicates and other likely mistakes.
5. Click **Download portfolio.csv** and replace `data/portfolio.csv` with it.
6. Commit.

The download is byte-identical to the current file apart from the rows you added,
so the diff is one line per entry.

### One thing to understand about the form

**It rewrites the whole file**, not just your new rows. It loads a snapshot into
the browser, adds to it, and hands the entire thing back. So if `portfolio.csv`
changes on disk while that tab sits open — a git pull, a hand edit, a second
download — saving the older snapshot reverts everything that changed.

This happened on 2026-12-05: a tab holding a pre-`pin` snapshot was saved and
silently erased the `pin` column and a section reorder. Three guards now exist:

- The page is marked **no-store**, so the browser cannot serve a stale copy of
  the tool itself. A cached older copy was the root cause — its `FIELDS` list
  predated `pin`, so writing 12 columns looked correct to it.
- The CSV is fetched with `cache: "no-store"`, so **Load** always reads what is
  actually on disk.
- **Download re-reads the file first.** If it changed since you loaded it, the
  download is refused with an explanation; clicking again overrides.

The tool also carries through any column it does not recognise, rather than
dropping it, so a future schema addition cannot be erased by an older copy of
the form.

If you ever suspect you are on a stale copy, hard-reload (Cmd-Shift-R).

### By hand

Append a row to `data/portfolio.csv` and set `section`. Mind two things: paths must
be root-relative or absolute (see below), and the file uses CRLF line endings.

---

## The schema

One header for every section. Leave a column empty where it does not apply.

```
section,title,description,image,alt,link,link_label,pdf,badge_text,badge_image,tag,slug,pin
```

| Column | Meaning |
|---|---|
| `section` | Which section the row belongs to. Required on every row. |
| `title` | Shown under the tile and as the heading of the detail view. Also the alt-text fallback when `alt` is empty. |
| `description` | Body text in the detail view. |
| `image` | The tile image. Root-relative (`/assets/x.png`) or a full URL. |
| `alt` | Alt text for `image`. Falls back to `title` if empty. |
| `link` | Where the detail view's button points. For music, the track reference. |
| `link_label` | Link text. Defaults to *Read More* (reporting, editing) or *Learn More* (graphics, projects). |
| `pdf` | Optional PDF, linked beside the button in the detail view. Reporting only. |
| `badge_text` | Award text, shown in the detail view. The tile itself just says "Award winner". **No trophy emoji** — `badge_image` supplies the icon. |
| `badge_image` | Award badge image URL. |
| `tag` | Topic. Drives the topic chips. |
| `slug` | Not displayed. Kept because the values were hand-written. |
| `pin` | Optional. Locks the entry to a fixed slot in its section. See below. |

### Which sections use which columns

| Section | Required | Also used |
|---|---|---|
| reporting | `title`, `image` | `description`, `alt`, `link`, `link_label`, `pdf`, `badge_text`, `badge_image`, `tag` |
| editing | `title`, `image` | `description`, `alt`, `link`, `link_label`, `badge_text`, `badge_image`, `tag` |
| graphics | `title`, `image`, `alt` | `link`, `link_label` |
| projects | `title`, `image` | `description`, `alt`, `link`, `link_label`, `tag`, `slug` |
| art | `title`, `image` | `alt`, `description` |
| music | `title`, `link` | — |
| photography | `image`, `alt` | — |

`pin` is available to every section and is always optional.

### Order, and pinning

**New entries go to the top of their section.** The form inserts there, so the
newest thing you add is the first thing a visitor sees. Rows otherwise display in
file order.

**`pin` overrides that.** Give a row a number and it claims that slot in its
section permanently; unpinned rows fill in around it. This is what lets you park
something at a fixed position while newer work stacks above it.

**Reporting is the only curated section.** *The Force Report* is pinned to 3 and
*Whose Vote Counts* to 4, so the two awarded pieces stay just below the two most
recent entries no matter how much gets added.

Every other section is plain newest-first: no pins, newest at the top. If you
find yourself wanting to pin something elsewhere the column is there, but the
intent is that only reporting gets curated.

Notes:

- Pins apply inside a topic view too, so a pinned entry keeps its precedence
  within a topic as well as the full reporting list.
- In the Everything view a pin fixes an entry's place among its own type, not
  its tile position on the mixed wall. *The Force Report* is the third
  reporting piece a visitor meets there, not the third tile.
- Two rows pinned to the same number will not collide destructively — the second
  takes the next free slot. The form warns you when it would happen.
- A pin past the end of a section is clamped to the end.
- Nothing is ever dropped or duplicated by pinning.

### Topic chips

A type gets topic chips when its rows carry two or more distinct `tag` values.
No markup change is needed.

Today only reporting qualifies. Editing and projects carry a `tag` on most rows,
but every value is identical, so chips would filter nothing. To add topics to
another type, give its rows varied tags.

### Music

Store a **track reference**, not embed markup:

```
https://api.soundcloud.com/tracks/1603484769
```

`scripts.js` builds the player from it when the tile is opened. The form accepts a pasted embed snippet,
that URL, or just the numeric ID, and normalises all three.

`title` is shown under the music tile and becomes the player's accessible name,
so screen-reader users hear which track a player is.

---

## Two things that will bite you

**1. Image and link paths must start with `/` or `http`.**

A path like `assets/x.png` resolves relative to the *current page*, which is wrong.
Root-relative paths (`/assets/x.png`) work both at `sstirling.com` and at
`sstirling.github.io`, which is why the whole file uses them. The form rejects
anything else.

**2. `/graphics/` is a different repository.**

Many graphics images live at `/graphics/img/...`, which is served by the separate
[`sstirling/graphics`](https://github.com/sstirling/graphics) repo, not this one.
That path does not exist on a local server. So that local development is not a
wall of broken images, `scripts.js` loads `/graphics/` images and project links
from `https://sstirling.com` when the page is served from `localhost` or
`127.0.0.1`. On the live site the paths are used as written.

---

## Local development

```bash
cd sstirling.github.io
python3 -m http.server 8000
```

Then open <http://127.0.0.1:8000>. A server is required — opening `index.html` off
disk fails, because `fetch` cannot read a `file://` URL.

---

## How data/portfolio.csv was built

It was generated once from the per-section files the site used before, by
`scripts/migrate_to_unified.py`. That script is kept as the audit trail for how
every one of the 175 rows was derived.

**It no longer runs.** Its inputs, the six legacy CSVs, were deleted once the new
site was verified; the script now exits with `missing input`. That is intended.
`data/portfolio.csv` is the source of truth from here on, and there is nothing to
rebuild it from. To read the originals, check out commit `db606cb`, the last one
that contained them:

```bash
git show db606cb:data/portfolio-reporting.csv
```

`scripts/photo-alt.csv` is still live and still matters: it holds the photography
URLs and their alt text, and is the source of record for that section's original
20 entries.

### Where the data came from

| Section | Original source |
|---|---|
| reporting | `data/portfolio-reporting.csv` |
| editing | `data/portfolio-editing.csv` |
| graphics | `data/portfolio-graphics.csv` |
| projects | `data/portfolio-projects.csv` |
| art | `data/art-portfolio.csv` (an OpenSea export, hence the `assets.*` names) |
| music | `data/portfolio-music.csv`, which nothing referenced; the live players were a hardcoded array |
| photography | A hardcoded array of 20 S3 URLs; no data file existed |

Not carried across: `assets.id` (a machine-generated export artifact) and a `date`
column (no source recorded one, and an all-empty column is the problem this was
meant to fix — the old reporting CSV carried 18 of them).

---

## Social card

`assets/social-card.png` (1200×630) is the image link previews show when the
site is shared; `index.html` points at it with `og:image`. Its source is
`scripts/social-card.html`, which carries the one-line headless Chrome command
that rebuilds it. Platforms cache the image, so after changing it expect old
previews to linger for days.

---

## Accessibility

- Every image has alt text. The migration refuses to run if a photograph lacks it.
- Award badge images are decorative (`alt=""`) because the award text beside them
  carries the meaning.
- Each SoundCloud iframe has a `title`, so it has an accessible name.
- Values from the CSV are escaped before being inserted as HTML.

When adding an entry, write alt text that describes **what is in the image**, not
what it is called. "Gulls scatter across a tidal flat at dusk" beats "Howard Beach".

---

## Domain and hosting

`sstirling.com` is a custom domain on this user-site repo, set via **Settings →
Pages**, which commits the `CNAME` file at the repo root. DNS is on Cloudflare:
apex A records pointing at GitHub Pages, `www` as a CNAME to `sstirling.github.io`,
both **unproxied** — proxying would break GitHub's certificate provisioning.

Because this is the *user site*, that custom domain applies account-wide: every
project page without its own `CNAME` is served at `sstirling.com/<repo>`, and the
old `sstirling.github.io/<repo>` URLs 301 to it with the path preserved. With
Enforce HTTPS on, those redirects stay on HTTPS, so iframe embeds of the old URLs
continue to work.

The domain is verified against the GitHub account. The TXT record
`_github-pages-challenge-sstirling` **must stay in Cloudflare DNS** — removing it
un-verifies the domain and lets someone else claim it.

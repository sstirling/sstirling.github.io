// ========================================
// sstirling.com
// ========================================
// Every piece of work is a row in data/portfolio.csv; see README.md for the
// schema. This file puts all of them on one wall of images shown at their
// natural shape, which chips narrow by type (the row's `section`) and, where a
// type has varied tags, by topic. Opening a tile shows the piece large with its
// description, award and links. Adding an entry anywhere on the site is a
// single row in that file.

// Root-relative, like every other path in this project, so it resolves the
// same from any folder.
const DATA_SOURCE = "/data/portfolio.csv";

// Display order of the type chips, and the label shown for each `section` value.
const TYPES = [
    ["reporting", "Reporting"],
    ["editing", "Editing"],
    ["graphics", "Graphics"],
    ["projects", "Projects"],
    ["art", "Art"],
    ["music", "Music"],
    ["photography", "Photography"]
];
const TYPE_LABEL = Object.fromEntries(TYPES);

const PAGE_SIZE = 30;

// /graphics/ and the project pages (/rooklyn/ and so on) are served by other
// repositories, so they 404 on a local server. When developing locally, load
// them from the live domain so the wall is not a third broken images.
// On the live site this is an empty string and paths are untouched.
const IS_LOCAL = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
function resolve(path) {
    if (IS_LOCAL && /^\/(?!assets\/|data\/|preview\/)/.test(path)) {
        return "https://sstirling.com" + path;
    }
    return path;
}

const PDF_ICON =
    '<svg class="pdf-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ' +
    'focusable="false"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>' +
    '<polyline points="14 2 14 8 20 8"/></svg>';

function esc(value) {
    return String(value == null ? "" : value)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function val(item, key) { return (item[key] || "").trim(); }

// Images under /assets/ have a WebP sibling built by scripts/optimize_images.sh
// (25.9MB of PNG and JPG down to 2.1MB). Serve that where it exists, with the
// original as the fallback. Only /assets/ paths: images in the `graphics` repo
// and on S3 have no sibling .webp, and a <source> pointing at a missing file
// renders nothing at all rather than falling back. optimize_images.sh fails if
// any referenced /assets/ image lacks a .webp, so the rule cannot drift.
function imageMarkup(src, alt, lazy) {
    const img = `<img src="${esc(resolve(src))}" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ""}>`;
    if (!/^\/assets\/.+\.(png|jpe?g)$/i.test(src)) return img;
    const webp = src.replace(/\.(png|jpe?g)$/i, ".webp");
    return `<picture><source srcset="${esc(webp)}" type="image/webp">${img}</picture>`;
}

// A row with a numeric `pin` claims that 1-based slot in its list; unpinned
// rows fill in around it in file order. This keeps an entry parked at a fixed
// position as newer entries are added above it. Pins apply to filtered lists
// too. A pin past the end is clamped; two rows pinned to the same number take
// consecutive slots; no row is ever dropped.
function applyPins(data) {
    const pinned = [], loose = [];
    data.forEach(item => {
        const p = parseInt(val(item, "pin"), 10);
        if (Number.isInteger(p) && p > 0) pinned.push({ item, p });
        else loose.push(item);
    });
    if (!pinned.length) return data;
    const total = data.length;
    pinned.sort((a, b) => a.p - b.p);
    const slots = new Map();
    pinned.forEach(({ item, p }) => {
        let slot = Math.min(p, total);
        while (slots.has(slot)) slot++;
        if (slot > total) { slot = 1; while (slots.has(slot)) slot++; }
        slots.set(slot, item);
    });
    const out = [], queue = loose.slice();
    for (let i = 1; i <= total; i++) {
        if (slots.has(i)) out.push(slots.get(i));
        else if (queue.length) out.push(queue.shift());
    }
    while (queue.length) out.push(queue.shift());
    return out;
}

// The "All" view mixes the types rather than listing 44 reporting pieces before
// anything else. Each row is given its fractional position inside its own type
// (first = 0, last = just under 1) and the wall is sorted on that, ties going
// to the type listed first. The result: the wall opens with the top piece of
// each type in chip order, reporting first; each type keeps its own order
// (pins included); and a type with 70 rows appears about nine times as often
// as one with 8. Deterministic, so the wall is the same on every visit.
function interleave(bySection) {
    const out = [];
    TYPES.forEach(([type], typeIndex) => {
        const rows = applyPins(bySection[type] || []);
        rows.forEach((row, i) => out.push({ row, key: i / rows.length, typeIndex }));
    });
    out.sort((a, b) => a.key - b.key || a.typeIndex - b.typeIndex);
    return out.map(o => o.row);
}

// ---------- state ----------
let ALL = {};                 // rows grouped by section
let current = [];             // rows in the active view, in display order
let shown = 0;
let state = { type: "all", tag: "" };

const wall = () => document.getElementById("wall");

function columnCount() {
    const w = wall().clientWidth;
    if (w < 600) return 1;
    if (w < 1000) return 2;
    if (w < 1700) return 3;
    return 4;
}

function tileFor(row, index) {
    const type = val(row, "section");
    const title = val(row, "title");
    const image = val(row, "image");
    const alt = val(row, "alt") || title;
    const award = val(row, "badge_text") || val(row, "badge_image");

    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "tile";
    tile.dataset.type = type;
    tile.dataset.index = index;

    let html = "";
    if (type === "music") {
        // Music rows have no image. The tile is a play card; the player itself
        // loads only when opened, so the wall does not start eight iframes.
        html += `<span class="tile-media tile-music" aria-hidden="true"><span class="play"></span></span>`;
    } else if (image) {
        html += `<span class="tile-media">${imageMarkup(image, alt, true)}</span>`;
    }
    html += `<span class="tile-cap">`;
    html += `<span class="tile-type">${esc(TYPE_LABEL[type] || type)}</span>`;
    if (title) html += `<span class="tile-title">${esc(title)}</span>`;
    if (award) html += `<span class="tile-award">Award winner</span>`;
    html += `</span>`;
    tile.innerHTML = html;
    tile.addEventListener("click", () => openDetail(row, tile));
    return tile;
}

// Tiles are dealt left to right across the columns, so reading order runs
// across the wall. (CSS columns would run it down each column instead, which
// would bury the second-newest piece at the bottom of column one.)
function layout() {
    const el = wall();
    const n = columnCount();
    el.innerHTML = "";
    el.dataset.columns = n;
    const cols = [];
    for (let i = 0; i < n; i++) {
        const c = document.createElement("div");
        c.className = "wall-col";
        el.appendChild(c);
        cols.push(c);
    }
    current.slice(0, shown).forEach((row, i) => cols[i % n].appendChild(tileFor(row, i)));

    const more = document.getElementById("more");
    const left = current.length - shown;
    more.hidden = left <= 0;
    more.textContent = `Show ${Math.min(PAGE_SIZE, left)} more (${left} left)`;

    document.getElementById("count").textContent =
        `${current.length} ${current.length === 1 ? "piece" : "pieces"}`;
    document.getElementById("all-graphics").hidden = state.type !== "graphics";
}

function applyState() {
    if (state.type === "all") {
        current = interleave(ALL);
    } else {
        let rows = ALL[state.type] || [];
        if (state.tag) rows = rows.filter(r => val(r, "tag") === state.tag);
        current = applyPins(rows);
    }
    shown = Math.min(PAGE_SIZE, current.length);
    drawChips();
    layout();
    const hash = state.type === "all" ? "" : "#" + state.type + (state.tag ? "/" + encodeURIComponent(state.tag) : "");
    history.replaceState(null, "", location.pathname + hash);
}

function chip(label, count, pressed, type, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    if (type) b.dataset.type = type;
    b.setAttribute("aria-pressed", pressed ? "true" : "false");
    b.innerHTML = `${esc(label)} <span class="chip-count">${count}</span>`;
    b.addEventListener("click", onClick);
    return b;
}

function drawChips() {
    const types = document.getElementById("type-chips");
    types.innerHTML = "";
    const total = TYPES.reduce((n, [t]) => n + (ALL[t] || []).length, 0);
    types.appendChild(chip("Everything", total, state.type === "all", "all",
        () => { state = { type: "all", tag: "" }; applyState(); }));
    TYPES.forEach(([type, label]) => {
        const rows = ALL[type] || [];
        if (!rows.length) return;
        types.appendChild(chip(label, rows.length, state.type === type, type,
            () => { state = { type, tag: "" }; applyState(); }));
    });

    // Topic chips appear only for a type whose rows carry two or more distinct
    // tags. Today that is reporting alone, the same rule the live site uses.
    const topics = document.getElementById("topic-chips");
    topics.innerHTML = "";
    const rows = state.type === "all" ? [] : (ALL[state.type] || []);
    const tags = [...new Set(rows.map(r => val(r, "tag")).filter(Boolean))];
    topics.hidden = tags.length < 2;
    if (tags.length < 2) return;
    topics.appendChild(chip("All topics", rows.length, !state.tag, state.type,
        () => { state.tag = ""; applyState(); }));
    tags.forEach(tag => {
        const n = rows.filter(r => val(r, "tag") === tag).length;
        topics.appendChild(chip(tag, n, state.tag === tag, state.type,
            () => { state.tag = tag; applyState(); }));
    });
}

// ---------- detail view ----------
// Opening a tile shows the piece large, with the description, award and links
// that the wall leaves off. This is where a chart becomes readable.
let lastFocus = null;

function openDetail(row, opener) {
    const type = val(row, "section");
    const title = val(row, "title");
    const image = val(row, "image");
    const alt = val(row, "alt") || title;
    const description = val(row, "description");
    const link = val(row, "link");
    const pdf = val(row, "pdf");
    const badgeText = val(row, "badge_text");
    const badgeImage = val(row, "badge_image");
    const tag = val(row, "tag");

    let media = "";
    if (type === "music" && link) {
        const src = "https://w.soundcloud.com/player/?url=" + encodeURIComponent(link) +
            "&color=%236a0dad&auto_play=false&hide_related=true&show_comments=false" +
            "&show_user=true&show_reposts=false&show_teaser=false&visual=true";
        media = `<iframe class="detail-player" height="320" scrolling="no" frameborder="no" allow="autoplay" ` +
                `title="${esc(title ? title + " by Steef on SoundCloud" : "SoundCloud player")}" src="${esc(src)}"></iframe>`;
    } else if (image) {
        media = imageMarkup(image, alt, false);
    }

    let text = `<p class="detail-type" data-type="${esc(type)}">${esc(TYPE_LABEL[type] || type)}`;
    // Skip a tag that only repeats the type ("Editing" on an editing row).
    if (tag && tag.toLowerCase() !== (TYPE_LABEL[type] || "").toLowerCase()) text += `<span class="detail-tag">${esc(tag)}</span>`;
    text += `</p>`;
    if (title) text += `<h2 id="detail-title">${esc(title)}</h2>`;
    if (description) text += `<p class="detail-desc">${esc(description)}</p>`;
    // Photographs have no title or description; their alt text is a written
    // description of the picture, so show it as the caption.
    if (!title && !description && alt) text += `<p class="detail-desc" id="detail-title">${esc(alt)}</p>`;
    if (badgeText || badgeImage) {
        text += `<p class="detail-award">`;
        if (badgeImage) text += `<img src="${esc(badgeImage)}" alt="">`;
        text += esc(badgeText || "Award winner") + `</p>`;
    }
    if (type !== "music" && (link || pdf)) {
        text += `<p class="detail-links">`;
        if (link) text += `<a class="detail-go" href="${esc(resolve(link))}" target="_blank" rel="noopener">${esc(val(row, "link_label") || "Read More")}</a>`;
        if (pdf) text += `<a class="detail-pdf" href="${esc(pdf)}" target="_blank" rel="noopener" download>${PDF_ICON} PDF</a>`;
        text += `</p>`;
    }

    const dialog = document.getElementById("detail");
    dialog.dataset.type = type;
    dialog.querySelector(".detail-media").innerHTML = media;
    dialog.querySelector(".detail-text").innerHTML = text;
    lastFocus = opener;
    dialog.showModal();
}

function setupDetail() {
    const dialog = document.getElementById("detail");
    dialog.querySelector(".detail-close").addEventListener("click", () => dialog.close());
    // A click on the backdrop lands on the dialog element itself.
    dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener("close", () => {
        dialog.querySelector(".detail-media").innerHTML = "";   // stops any playing track
        if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
    });
}

// ---------- start ----------
function readHash() {
    const [type, tag] = location.hash.replace(/^#/, "").split("/");
    if (type && ALL[type]) state = { type, tag: tag ? decodeURIComponent(tag) : "" };
}

async function start() {
    setupDetail();
    document.getElementById("footer-year").textContent = new Date().getFullYear();

    let csvText;
    try {
        const response = await fetch(DATA_SOURCE);
        if (!response.ok) throw new Error(response.status);
        csvText = await response.text();
    } catch (err) {
        // Say so rather than leave a blank page under the intro.
        document.getElementById("count").textContent =
            "The portfolio could not be loaded. Reload the page to try again.";
        return;
    }
    const parsed = Papa.parse(csvText, { header: true, skipEmptyLines: true });
    parsed.data.forEach(row => {
        const name = val(row, "section");
        if (name) (ALL[name] = ALL[name] || []).push(row);
    });

    document.getElementById("more").addEventListener("click", () => {
        const first = shown;
        shown = Math.min(shown + PAGE_SIZE, current.length);
        layout();
        // Keep keyboard users where they were: focus the first new tile.
        const next = wall().querySelector(`.tile[data-index="${first}"]`);
        if (next) next.focus({ preventScroll: true });
    });

    let columns = 0, timer;
    window.addEventListener("resize", () => {
        clearTimeout(timer);
        timer = setTimeout(() => { if (columnCount() !== columns) { layout(); columns = columnCount(); } }, 120);
    });

    readHash();
    applyState();
    columns = columnCount();
}

document.addEventListener("DOMContentLoaded", start);

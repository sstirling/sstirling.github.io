// ========================================
// Data Source
// ========================================
// Every section reads from one file. A row's "section" column decides where it
// renders; see README.md for the schema. Adding an entry anywhere on the site is
// a single append to this file.
// Root-relative, like every other path in this project: a relative path would
// resolve against the current folder and break for any page outside the root,
// such as the layout previews in /preview/.
const DATA_SOURCE = "/data/portfolio.csv";

// How each section is laid out and where it mounts.
//
// filters: true means "draw category pills IF this section has two or more
// distinct tags AND the markup provides a .filter-controls element". Both
// conditions matter: editing and projects carry a tag column where every row has
// the same value, which cannot filter anything, and only #reporting has a
// filter-controls div today. A section gains working pills automatically if it
// ever satisfies both.
const SECTIONS = {
    reporting:   { container: "#reporting .card-grid",   layout: "card",    filters: true },
    editing:     { container: "#editing .card-grid",     layout: "card",    filters: true },
    graphics:    { container: "#graphics .card-grid",    layout: "card",    filters: true },
    projects:    { container: "#projects .card-grid",    layout: "card",    filters: true },
    art:         { container: "#art-grid",               layout: "masonry" },
    music:       { container: "#music-list",             layout: "music"   },
    photography: { container: "#photography-grid",       layout: "masonry" }
};

const INITIAL_VISIBLE = 4;
const INITIAL_VISIBLE_MUSIC = 4;

// Rendered beside a PDF link in the reporting cards.
const PDF_ICON =
    '<svg class="pdf-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ' +
    'focusable="false"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>' +
    '<polyline points="14 2 14 8 20 8"/></svg>';

// ========================================
// PapaParse Loader
// ========================================
function loadPapaParse(callback) {
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.3.0/papaparse.min.js";
    script.onload = callback;
    document.head.appendChild(script);
}

function ensurePapaParse(callback) {
    if (typeof Papa === "undefined") {
        loadPapaParse(callback);
    } else {
        callback();
    }
}

// ========================================
// Escaping
// ========================================
// Cards are built as HTML strings, so every value out of the CSV is escaped
// before it goes in. Without this a title containing an ampersand or an angle
// bracket would corrupt the card, and a quote in a description would break out
// of an attribute.
function esc(value) {
    return String(value == null ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function val(item, key) {
    return (item[key] || "").trim();
}

// ========================================
// Intersection Observer — Fade In
// ========================================
function observeElements(elements) {
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add("visible");
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.05 });

    elements.forEach(el => observer.observe(el));
}

const ITEM_SELECTOR = ".card, .masonry-item, .music-item";

// ========================================
// Pinning
// ========================================
// A row with a numeric `pin` claims that 1-based slot in whatever list is being
// rendered; unpinned rows fill in around it in file order. This is what keeps an
// entry parked at a fixed position as newer entries are added above it — without
// it, every addition would shove the curated items down by one.
//
// Pins apply to filtered lists too, so a pinned item keeps its precedence inside
// a category view as well as the default one.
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
        // Clamp a pin past the end of the list, and on a collision take the next
        // free slot, so two rows pinned to the same number cannot drop one.
        let slot = Math.min(p, total);
        while (slots.has(slot)) slot++;
        if (slot > total) {
            slot = 1;
            while (slots.has(slot)) slot++;
        }
        slots.set(slot, item);
    });

    const out = [];
    const queue = loose.slice();
    for (let i = 1; i <= total; i++) {
        if (slots.has(i)) out.push(slots.get(i));
        else if (queue.length) out.push(queue.shift());
    }
    while (queue.length) out.push(queue.shift());   // never drop a row
    return out;
}

// ========================================
// Shared Render Utility
// ========================================
function renderItems(data, container, renderFn, initialCount) {
    data = applyPins(data);
    container.innerHTML = "";
    const limit = initialCount || INITIAL_VISIBLE;

    const section = container.closest(".portfolio-section");
    const existingBtn = section ? section.querySelector(".view-more-btn") : null;
    if (existingBtn) existingBtn.remove();

    data.forEach((item, i) => {
        const el = renderFn(item);
        if (!el) return;
        el.style.transitionDelay = `${Math.min(i, limit - 1) * 40}ms`;
        if (i >= limit) el.classList.add("hidden-item");
        container.appendChild(el);
    });

    if (data.length > limit && section) {
        const btn = document.createElement("button");
        btn.classList.add("view-more-btn");
        btn.textContent = `View more (${data.length - limit})`;
        btn.addEventListener("click", () => {
            container.querySelectorAll(".hidden-item").forEach((el, i) => {
                el.style.transitionDelay = `${i * 40}ms`;
                el.classList.remove("hidden-item");
            });
            observeElements(container.querySelectorAll(
                ".card:not(.visible), .masonry-item:not(.visible), .music-item:not(.visible)"
            ));
            btn.remove();
        });
        container.after(btn);
    }

    observeElements(container.querySelectorAll(
        ".card:not(.hidden-item), .masonry-item:not(.hidden-item), .music-item:not(.hidden-item)"
    ));
}

// ========================================
// Renderers
// ========================================

// Card layout: reporting, editing, graphics, projects.
// Images under /assets/ have a WebP sibling built by scripts/optimize_images.sh
// — 25.9MB of PNG and JPG down to 2.1MB. Serve that where it exists, with the
// original as the fallback, so a browser without WebP still gets a picture.
//
// Only /assets/ paths. The ~67 images in the separate `graphics` repo and the
// ~74 on S3 and googleusercontent have no sibling .webp, and a <source>
// pointing at a missing file renders nothing at all rather than falling back.
// optimize_images.sh fails if any referenced /assets/ image lacks a .webp, so
// this rule cannot quietly drift out of step with what is on disk.
function imageMarkup(src, alt) {
    const img = `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">`;
    if (!/^\/assets\/.+\.(png|jpe?g)$/i.test(src)) return img;
    const webp = src.replace(/\.(png|jpe?g)$/i, ".webp");
    return `<picture><source srcset="${esc(webp)}" type="image/webp">${img}</picture>`;
}

function renderCard(item) {
    const title = val(item, "title");
    const image = val(item, "image");
    const link = val(item, "link");
    const pdf = val(item, "pdf");
    const badgeText = val(item, "badge_text");
    const badgeImage = val(item, "badge_image");
    const description = val(item, "description");
    // Fall back to the title only where no alt was written, which is how the
    // old renderer treated every card. Graphics rows all carry real alt text.
    const alt = val(item, "alt") || title;

    const card = document.createElement("div");
    card.classList.add("card");

    let html = "";

    if (image) {
        html += imageMarkup(image, alt);
    }

    html += `<div class="card-body">`;
    html += `<h3>${esc(title)}</h3>`;

    if (description) {
        html += `<p>${esc(description)}</p>`;
    }

    if (badgeText || badgeImage) {
        html += `<p class="award-text">`;
        if (badgeImage) {
            // Decorative: the award text beside it already says what it is, so
            // announcing the badge again would just be noise for screen readers.
            html += `<img class="award-badge" src="${esc(badgeImage)}" alt="" loading="lazy">`;
        }
        if (badgeText) {
            html += esc(badgeText);
        }
        html += `</p>`;
    }

    if (link || pdf) {
        html += `<div class="card-links">`;
        if (link) {
            const label = val(item, "link_label") || "Read More";
            html += `<a href="${esc(link)}" target="_blank">${esc(label)}</a>`;
        }
        if (pdf) {
            // Inline SVG rather than the old 1024x1171 PNG fetched from S3 and
            // drawn at 14x14. No request, no pixelation, and currentColor means
            // it picks up the link colour. The label lives on the link, so the
            // icon itself is hidden from assistive tech.
            html += `<a href="${esc(pdf)}" target="_blank" download aria-label="Download PDF">` +
                    PDF_ICON + `</a>`;
        }
        html += `</div>`;
    }

    html += `</div>`;

    card.innerHTML = html;
    return card;
}

// Masonry layout: art, photography.
function renderMasonryItem(item) {
    const image = val(item, "image");
    if (!image) return null;

    const el = document.createElement("div");
    el.classList.add("masonry-item");

    const img = document.createElement("img");
    img.src = image;
    img.alt = val(item, "alt") || val(item, "title");
    img.loading = "lazy";

    el.appendChild(img);
    return el;
}

// Music: the data stores a SoundCloud track reference, not iframe markup, so the
// player URL is assembled here. Keeps HTML out of the CSV and means the player's
// appearance can be changed in one place.
function renderMusicItem(item) {
    const track = val(item, "link");
    if (!track) return null;

    const title = val(item, "title");
    const src = "https://w.soundcloud.com/player/?url=" + encodeURIComponent(track) +
                "&color=%2332c0c2&auto_play=false&hide_related=true" +
                "&show_comments=false&show_user=true&show_reposts=false&show_teaser=false";

    const el = document.createElement("div");
    el.classList.add("music-item");

    const frame = document.createElement("iframe");
    frame.width = "100%";
    frame.height = "166";
    frame.scrolling = "no";
    frame.frameBorder = "no";
    frame.allow = "autoplay";
    frame.loading = "lazy";
    // Every iframe needs an accessible name. The recovered track titles supply
    // one without changing what is shown on the page.
    frame.title = title ? `${title} by Steef on SoundCloud` : "SoundCloud player";
    frame.src = src;

    el.appendChild(frame);
    return el;
}

const RENDERERS = {
    card: renderCard,
    masonry: renderMasonryItem,
    music: renderMusicItem
};

// ========================================
// Filter Pills
// ========================================
function setupFilters(sectionEl, rows, container, renderFn, initialCount) {
    const controls = sectionEl.querySelector(".filter-controls");
    if (!controls) return false;

    const tags = [...new Set(rows.map(r => val(r, "tag")).filter(Boolean))];
    // One tag filters nothing; drawing a single pill beside "All" would be noise.
    if (tags.length < 2) {
        controls.innerHTML = "";
        return false;
    }

    controls.innerHTML = "";
    ["All", ...tags].forEach(tag => {
        const pill = document.createElement("button");
        pill.textContent = tag;
        pill.dataset.category = tag;
        pill.classList.add("filter-pill");
        if (tag === "All") pill.classList.add("active");

        pill.addEventListener("click", () => {
            controls.querySelectorAll(".filter-pill").forEach(b => b.classList.remove("active"));
            pill.classList.add("active");
            const filtered = tag === "All" ? rows : rows.filter(r => val(r, "tag") === tag);
            renderItems(filtered, container, renderFn, initialCount);
        });

        controls.appendChild(pill);
    });

    return true;
}

// ========================================
// Load and render everything
// ========================================
async function loadPortfolio() {
    let csvText;
    try {
        const response = await fetch(DATA_SOURCE);
        if (!response.ok) return;
        csvText = await response.text();
    } catch (err) {
        return;
    }

    Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        complete: function (results) {
            // Group once; row order within a section is preserved from the file.
            const bySection = {};
            results.data.forEach(row => {
                const name = val(row, "section");
                if (!name) return;
                (bySection[name] = bySection[name] || []).push(row);
            });

            Object.entries(SECTIONS).forEach(([name, config]) => {
                const rows = bySection[name];
                if (!rows || !rows.length) return;

                const container = document.querySelector(config.container);
                if (!container) return;

                const renderFn = RENDERERS[config.layout];
                const initialCount = config.layout === "music"
                    ? INITIAL_VISIBLE_MUSIC
                    : INITIAL_VISIBLE;

                if (config.filters) {
                    const sectionEl = container.closest(".portfolio-section");
                    if (sectionEl) {
                        setupFilters(sectionEl, rows, container, renderFn, initialCount);
                    }
                }

                renderItems(rows, container, renderFn, initialCount);
            });
        }
    });
}

// ========================================
// Nav Active State — Intersection Observer
// ========================================
function setupNavHighlighting() {
    const sections = document.querySelectorAll("section[id]");
    const navLinks = document.querySelectorAll(".nav-links a");

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const id = entry.target.getAttribute("id");
                navLinks.forEach(link => {
                    link.classList.toggle("active", link.getAttribute("href") === `#${id}`);
                });
            }
        });
    }, { rootMargin: "-20% 0px -75% 0px" });

    sections.forEach(section => observer.observe(section));
}

// ========================================
// Nav Shadow on Scroll
// ========================================
function setupNavShadow() {
    const nav = document.getElementById("main-nav");
    window.addEventListener("scroll", () => {
        nav.classList.toggle("scrolled", window.scrollY > 10);
    }, { passive: true });
}

// ========================================
// Back to Top Button
// ========================================
function setupBackToTop() {
    const btn = document.getElementById("back-to-top");

    window.addEventListener("scroll", () => {
        btn.classList.toggle("show", window.scrollY > 400);
    }, { passive: true });

    btn.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
}

// ========================================
// Dynamic Footer Year
// ========================================
function setFooterYear() {
    const el = document.getElementById("footer-year");
    if (el) el.textContent = new Date().getFullYear();
}

// ========================================
// Initialize
// ========================================
function initialize() {
    setFooterYear();
    setupNavShadow();
    setupBackToTop();
    setupNavHighlighting();

    ensurePapaParse(loadPortfolio);
}

document.addEventListener("DOMContentLoaded", initialize);

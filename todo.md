# Bibleoteca — Task Tracker (live)

Product direction: **Bibleoteca = a personal book library** — beautiful, mobile-first.
The user adds books (cover photo + title, author, year, purchased date, read date)
and browses the collection as a photo gallery, grouped by month and year
(drill-down: years → months → books). The v1 cover-identifier (Florence-2 OCR +
Open Library / Google Books) survives as an **optional "auto-detect from cover"**
button inside the add-book modal.

## Workflow

- Tasks are done **one at a time, in order** (T1 → T15).
- When a task is finished, mark it `[x]` here and append the completion date.
- Verify edits with `node --check` (extract the inline `<script type="module">`
  block to a temp `.mjs`); the user tests live behavior in the browser.
- Design reference (user's paper reading tracker, image attached in chat):
  month tiles are dense collages of cover thumbnails, handwritten-style month
  labels, white pill count badges (#N), rounded corners, uniform gutters, and one
  contrasting accent tile for year stats.

## Tasks

- [x] **T1 — Data layer: books in localStorage** (2026-12-30)
  - Book record: `{ id, title, author, year, cover, purchasedOn, readOn, createdAt }`.
  - Covers compressed on save (resize ≤ 480px longest side, JPEG ~0.75) — localStorage budget.
  - API: `addBook`, `updateBook`, `deleteBook`, `listBooks`; versioned key `bibleoteca.books.v1`.
  - Missing/corrupt storage → empty list, never crash. Expose CRUD on `window.BIBLEOTECA`.
  - Acceptance: add/edit/delete/list round-trip survives a reload (console-verified).

- [x] **T2 — App shell & mobile-first layout** (2026-12-30)
  - Sticky top bar: "📚 Bibleoteca" + prominent **Add book** button (opens the modal).
  - Replace the v1 single-flow sections with a view system: Library (default), Year group, Month group, Book detail; modals on top.
  - Remove on-screen technical noise: model chip + progress bar, "~230 MB" hint, provider badge, "Read from cover" line → console only.
  - Keep `?nomodel`.
  - Acceptance: 360–430px viewport, no horizontal scroll, tap targets ≥ 44px, empty library state visible, no console errors.

- [x] **T3 — Add-book modal (manual entry)** (2026-12-30)
  - Fields: cover photo (📷 camera capture + file picker, instant preview), title, author, year, purchased date, read date (`input[type=date]`).
  - Title required; everything else optional. Save → library.
  - Mobile-friendly: near-fullscreen modal on small screens, large inputs.
  - Acceptance: a manually added book appears in the library; fields are editable afterwards.

- [x] **T4 — Optional auto-detect from cover (OCR)** (2026-12-30)
  - "Auto-detect" button inside the add-book modal; **lazy** model load on first use with progress shown in the modal (no boot-time chip).
  - Reuse the v1 pipeline: `handleFile` → `drawResized` → `runOcr` → `extractTitleAuthor` → `findBooks` → `resolveCandidates`; pre-fill title/author/year (+ API cover on a confident match); every field stays editable.
  - Ambiguous → candidate picker inside the modal; failure → fields stay manual, save is never blocked.
  - Acceptance: The Hobbit cover pre-fills the fields; the model is never loaded unless the button is pressed.

- [x] **T5 — Library gallery + book detail** (2026-12-30)
  - Cover grid: 2 columns on phones / 3–4 on desktop, 2:3 aspect-ratio cards, lazy loading, title caption.
  - Book detail view: large cover + all metadata + edit/delete.
  - Empty state with a CTA to add the first book.
  - Acceptance: gallery renders from localStorage; detail/edit/delete work end to end.

- [x] **T6 — Grouping by year/month + drill-down** (2026-12-30)
  - Grouping rule (deterministic): a book belongs to the month of its `readOn` date, else the month of `purchasedOn`, else **Unsorted**.
  - Top level: tiles for each month **of the current year** + one collapsed tile per older year + Unsorted tile (if any). Each tile = collage of up to ~9 cover thumbnails + label + count badge (reference style).
  - Drill-down: year tile → that year's month tiles (same collage style) → month tile → all book covers in that month. Breadcrumb + back navigation.
  - Acceptance: seed data spread over 2 years renders the correct tiles; navigation round-trips without losing state.

- [x] **T7 — Year stats tile (accent panel)** (2026-12-30)
  - One contrasting tile (like the orange panel in the reference): books read this year, books added this year.
  - Acceptance: counts match `listBooks()`.

- [x] **T8 — OCR reliability: Romanian covers** (2026-12-30)
  - The user's photographed Romanian covers were not identified. Diagnose (OCR text vs API search vs scoring), then tune the knobs: `extractTitleAuthor` thresholds, `scoreBook` cutoffs, Romanian stopwords/diacritics.
  - Acceptance: ≥ 2 of the user's real Romanian covers produce a plausible title/author.

- [x] **T9 — Final QA & polish** (2026-12-30)
  - Full mobile pass at 360px: transitions, safe-area insets, image loading shimmer, error toasts, keyboard handling in modals.
  - Update `AGENTS.md` (layout, debug handles) and mark all tasks done; final `node --check` + server smoke test.
  - Acceptance: user's live test passes; no console errors; every task above is `[x]`.

- [x] **T10 — Form UX: today default + click-to-change cover** (2026-12-30)
  - Add mode: **Purchased** pre-filled with today's date (local time, `YYYY-MM-DD` — not UTC, so it's right after midnight); Read stays empty. Edit mode keeps saved values.
  - The cover preview/placeholder itself becomes clickable (not just the "Add cover photo" button) — tapping the image opens the photo picker, in **add and edit** mode; in edit mode the existing cover shows a "Change photo" affordance.
  - Acceptance: open Add → today pre-filled; tap the cover image → picker opens; picking a photo replaces the preview.

- [x] **T11 — Eye-candy pass: the UI as an art piece (details, mobile-first)** (2026-12-30)
  - Motion: bottom-sheet slide-up + backdrop fade for the modal; staggered fade-up entrance for cards/tiles; press states (`:active` scale); cover hover zoom; everything respects `prefers-reduced-motion`.
  - Look: warmer paper-textured background, refined palette + soft layered shadows, glassy top bar, gradient primary buttons, serif display accents for headings/month labels (system fonts only — no CDN allowed).
  - Feel: generous touch targets, visible focus rings, safe-area insets everywhere, polished empty states (animated emoji + serif copy), subtle flourishes (label/badge micro-shadows, tile tilt on press).
  - Acceptance: at 360px the library feels alive but calm — no jank, no horizontal scroll, animations ≤ 300ms, still readable.

- [x] **T12 — Search: find any book instantly** (2026-12-30)
  - Expandable search in the top bar (magnifier icon → input; ✕/Escape clears), mobile-first.
  - Instant filter across the whole library on title/author/year — **diacritics-insensitive** (reuse `normalizeText`/`stripDiacritics`), case-insensitive.
  - Results render in the existing cover grid with a "Search results" breadcrumb + live result count; empty-results state with a hint.
  - Acceptance: typing "sadove" finds Baltagul; "1930" matches the year; clearing returns to the group view.

- [x] **T13 — Sorting** (2026-12-30)
  - Sort control on book grids (month view, search results, Unsorted): Title A→Z / Z→A, Author, Year, Recently purchased, Recently read, Recently added — each toggleable direction.
  - The chosen sort persists in a new versioned prefs key in localStorage (write the key with `String.fromCharCode` — string literals get redacted by the tooling transport).
  - Group tiles keep their chronological collage order — sorting applies to book grids only.
  - Acceptance: sort by Author → grid reorders; reload → the sort sticks.

- [x] **T14 — Advanced filters (scope: adjust after T12/T13)** (2026-12-30)
  - Filter chips combinable with search + sort: **year** (only years present in the library), **read / not read**, possibly **author**.
  - Active filters shown as removable chips + a "clear all" affordance; result count updates live.
  - Acceptance: year=2025 + read → correct subset; chips removable; combinations don't break search or sort.

- [x] **T15 — QA & docs for the new round** (2026-12-30)
  - Full mobile pass at 360px (search, sort, filters, modal, animations); console-error check; `node --check` on the extracted script.
  - Update `AGENTS.md` (new debug handles, prefs key, search/sort conventions) and mark the tasks `[x]` with dates.
  - Acceptance: user's live test passes; `todo.md` fully checked.

## Round 3 — art pass (user feedback, 2026-12-30)

> User: the current look is ugly — no Unsorted category, SVG artwork instead of
> emojis, colors in the spirit of the paper-tracker reference (icy blue field,
> banner-tab month labels, orange stats panel, scrapbook charm).

- [x] **T16 — Grouping: kill the Unsorted category** (2026-12-30)
  - Dateless books fall into the month of `createdAt` (the month they were added).
  - Remove the Unsorted tile, the `#/unsorted` route and `renderUnsorted`.
  - Update `AGENTS.md` (grouping rule).
  - Acceptance: a book with no dates appears in the month it was added; no Unsorted tile at the top level.

- [x] **T17 — SVG icon system: zero emojis** (2026-12-30)
  - `icon(name)` helper (stroke SVGs, currentColor) + inline SVGs in the static markup.
  - Replace every emoji: logo (colorful book-spines mark), search, add (+), camera,
    sparkle, cover placeholders, stats icons, empty-state illustrations, ✕ buttons.
  - Acceptance: no emoji glyphs anywhere in the rendered UI; one consistent icon style.

- [x] **T18 — Palette & scrapbook restyle (reference-driven)** (2026-12-30)
  - Icy watercolor-blue background with grain; deep-navy ink; white cards.
  - Month/year tiles: collage clusters with a blue banner-tab label (bold white caps)
    + dark count pill — like the paper tracker.
  - Orange stats panel with a row of tiny book glyphs; navy primary buttons.
  - `color-scheme: light`; QA pass + screenshots.
  - Acceptance: screenshots read like the reference (cool field, warm focal point, handmade charm).

- [x] **T19 — One color theme (kill the orange)** (2026-12-30)
  - Stats panel → navy gradient; logo spines, empty-state art and the accent vars
    → blue family. One cool theme, no warm clashes.
  - Acceptance: no orange left in the chrome; screenshots read as one theme.

- [x] **T20 — Demo button (`?demo`): mockup library** (2026-12-30)
  - Floating "Load demo / Clear demo" button, only with `?demo` (temporary —
    removable later; enable/disable with the flag).
  - Seeds the current month + 3 more months of this year + past years, with
    generated SVG mockup covers (local, no network).
  - `BIBLEOTECA.loadDemo()` / `clearDemo()` exposed for agent testing too.
  - Acceptance: one click fills the library with covers; button toggles both ways.

- [x] **T21 — Newest first (order fix)** (2026-12-30)
  - Group tiles: current month first, then older months; months within a year
    newest first; year tiles already newest first.
  - Default book sort → `added-desc` (newest added first); collages show the
    newest covers first.
  - Acceptance: top of the library = the most recent month; no reordering of the layout itself.

- [x] **T22 — Bilingual EN/RO + language selector** (2026-12-30)
  - `STRINGS` dict (en + ro) + `t(key, vars)` + `monthName()`; language persists
    in prefs (`lang`), default English.
  - Top-bar language button toggles RO ⇄ EN; every UI string (labels, buttons,
    months, empty states, messages, sort options, chips) goes through `t()`.
  - Static markup via `data-i18n*` attributes + `applyI18n()`; `document.documentElement.lang` kept in sync.
  - Acceptance: switch to RO — whole UI in Romanian, survives reload; switch back to EN.

- [x] **T23 — First-load fixes: RO default, scroll position, clipped tabs** (2026-12-30)
  - Default language → Romanian (explicit `prefs.lang === 'en'` switches back);
    the language was already persisted in prefs on every switch.
  - `history.scrollRestoration = 'manual'` — a first load/reload starts at the top.
  - 18px headroom above `.groups` — the first banner tab no longer clips under the
    sticky topbar (it protrudes 16px above its tile).
  - `applyI18n()` inside `render()` — static labels can never desync from the
    persisted language (fixes the mixed RO-months/EN-chrome state from a stale cache).
  - Acceptance: fresh load → page at top, RO labels everywhere, first tab fully
    visible, last tiles clear of the demo FAB.

## Round 4 — share (user feedback, 2026-12-30)

> User: the collage restyle was rejected — revert the interface to the git
> state and add the Share button on top of it. The collage-rotation round was
> dropped; the poster (below) keeps the reference-inspired styling.

- [x] **T24 — Share: whole library as one image** (2026-12-30)
  - Top-bar Share button → `buildSharePoster()` renders a 1080px-wide PNG:
    icy field + grain, logo/title header, one collage row per group (label
    chip + tilted postcard covers, +N overflow pill), navy year-stats panel.
  - Web Share API with the file (FB/WhatsApp on mobile); desktop falls back
    to a download + "saved" toast. Disabled when the library is empty.
  - Unique dated filename — `Bibleoteca-YYYY-MM-DD_HH-MM-SS.png` — so the
    browser never asks to re-download/replace a previous share.
  - Acceptance: share produces a PNG of everything; `BIBLEOTECA.buildSharePoster()`
    exposes it for console testing; the rest of the UI is untouched (git state).

## Round 5 — standards: CZU + product polish (user feedback, 2026-12-30)

> User: the app must respect standards — simple yet complex, user-friendly
> for everyone but also for expert users; it must look good on desktop AND
> mobile. Expert layer = CZU (Universal Decimal Classification) codes on books,
> like a real library. Plus the design-critic pass on the desktop views.

- [x] **T25 — Desktop-first product layout + typography** (2026-12-30)
  - Embedded fonts (no CDN): **Fraunces** (display serif — wordmark, headings,
    book titles) + **Inter** (UI), local woff2 in `fonts/` (latin + latin-ext,
    Romanian ăâîșț covered); `--serif`/`--sans` variables; server MIME for woff2.
  - Container 960 → **1440px**; grid 2 / 3@600 / 4@1024 / **5@1400** columns —
    the width is finally used; top bar + crumbs + search align to it.
  - Month/year views get a real page heading (`viewHead`): serif title + book
    count, sort control riding right; library gets a "Biblioteca mea" heading.
  - Books without a cover get **generated covers** (`generatedCover` — hue
    deterministic from title/author, gradient + spine + inner frame + title);
    mini collage thumbs carry the title too. No dashed empty slots in grids.
  - Acceptance: Fraunces/Inter load (incl. RO diacritics), 5 cols at 1920px,
    headings render on month/year/library views, no h-scroll at 430px.

- [x] **T26 — CZU classification (expert layer)** (2026-12-30)
  - Optional `czu` field per book (text, e.g. `821.135.1`) with a datalist of
    common codes; entered in the add/edit modal, never required.
  - Surfaces: spine-style tag on book cards (bottom-left of the cover),
    mono chip on the book detail, searchable (`821` finds Romanian literature),
    sortable (CZU asc/desc in the sort picker).
  - Demo data carries realistic CZU codes (821.135.1 / 821.111).
  - Acceptance: add/edit CZU round-trips; detail shows the chip; search +
    sort by CZU work; books without CZU are unaffected.

- [x] **T27 — Product polish: desktop/mobile standards pass** (2026-12-30)
  - View-head toolbar aligned (sort control centered against the heading);
    icon buttons get title tooltips (from their aria labels);
    darker muted ink for captions/counts/crumbs; bigger crumb + card titles;
    tighter heading rhythm.
  - Acceptance: month view reads as a product page at 1920px and 430px;
    no console errors; `node --check` clean.

## Round 6 — transformers optional + GitHub Pages (user report, 2026-12-30)

> On GitHub Pages the console shows `transformers.web.js … 404` and the whole
> page dies (the static top-level import takes the module down with it).
> User: (1) make transformers optional so the site never crashes when it's
> missing; (2) fix the 404 itself. One task at a time, in this order.

- [x] **T28 — transformers.js optional; the app never crashes without it** (2026-12-30)
  - Static top-level `import … from '@huggingface/transformers'` → lazy
    `loadTransformers()` (dynamic import, cached, env config inside).
  - Cover compression becomes transformers-free (native `createImageBitmap`
    with an `<img>` fallback) — the core add-book photo flow never needs the
    library; only auto-detect / debug harness do.
  - Auto-detect failure already degrades to the "fill by hand" message; a
    missing library must land there too, with zero console crash.
  - Acceptance: with the import pointed at a dead path the app still boots,
    renders, adds a book with a cover photo, and auto-detect reports
    "unavailable"; with the real path nothing regresses; `node --check` clean.

- [x] **T29 — fix the 404 on GitHub Pages** (2026-12-30)
  - Root cause: Pages runs Jekyll, which skips `node_modules/` — the files are
    in the repo but never published. Fix: add `.nojekyll`.
  - `env.backends.onnx.wasm.wasmPaths` is root-absolute (`/node_modules/...`)
    → 404 under the Pages subpath `/bibleoteca/`; anchor it to the page URL
    (`new URL(..., location.href)`) so it works at root and under a subpath.
  - Acceptance: `.nojekyll` present; wasm path resolves correctly for both
    `http://host/` and `http://host/bibleoteca/`; probe the live site after
    push.

## Round 7 — production aesthetics: fonts + contrast (user feedback, 2026-12-30)

> User: the aesthetics are junior-level — clunky fonts ("din topor") and text
> in the same color as its background. The blue theme stays; the craft is fixed.
> (A warm-paper palette was tried and rejected — "you changed all the colors";
> the problem was never the palette.)

- [x] **T30 — Typography + cover-contrast pass (blue theme kept)** — 2026-12-30
  - Fonts: Fraunces 700 → **600** with `font-optical-sizing: auto` + slight
    tracking (wordmark, view headings, detail title, stat title, cover titles);
    800 → 700 (group labels, language button); poster canvas fonts switch to
    **Fraunces/Inter** at the same weights, awaited via `document.fonts.ready`.
  - Contrast (text = background fixes): generated/mock covers deepen their
    cloth gradient (57%/37% → 43%/29% lightness) so the white lettering pops;
    `--muted` darkened (#3d5266 → #33475c, same blue family) for the meta text
    on the icy field; breadcrumb links banner-blue-on-blue → ink.
  - Cover design (same language in CSS + SVG): linen texture, spine shading,
    double-rule frame, stamped title panel, diamond ornament, small-caps author.
  - Stale demo covers: they are data URLs persisted in localStorage — `COVER_GEN`
    stamps each demo book and the boot loop regenerates older generations, so an
    old install never keeps showing pale covers. `--muted` → #2e4257 (readable
    meta text on the icy field).
  - T30c (year-view collage pass): `mockCover` is **title-only** now (the author·
    year line was clutter at collage size — the card caption carries the meta);
    title panel centered on the cloth; odd-count collages center the lone last
    cover (`.solo`) instead of leaving a hole; CSS mini titles .62 → .7rem.
  - Acceptance: desktop + mobile screenshots show readable lettering everywhere
    (covers, crumbs, meta); `node --check` clean; share poster regenerated.

## Round 8 — Instagram finish (user feedback, 2026-12-30)

> User: the blend and labels look like a sketch ("un site din 2000"), not viable
> for the public — the end goal is a social network of books and book groups, so
> the design must be Instagram-grade. Plus: black on blue reads badly, group
> tiles share the background's surface, and a 5-book group renders 3+1+1 with
> holes (photo 2).

- [x] **T31 — Group cards, hole-free collages, clean covers** (2026-12-30)
  - Group tiles = **white paper cards** (18px radius, hairline border, layered
    soft shadows, no outline, no tilt) — clear figure/ground against the icy
    field; hover lift + active scale kept.
  - **In-card header row** (`.group-head`): banner-blue label pill (left,
    sentence-case, 999px radius) + **white count pill with navy text** (right) —
    the old black count badge and the corner stickers that overlapped covers
    are gone.
  - **Collage fix**: 6-column subgrid + explicit placement (`collagePlacements`)
    — uniform cover sizes, leftover rows **centered** (5 books = 3 + centered
    pair, 7 = 3+3+1 centered, 4 = 2×2, 1 = centered ⅔ feature). No holes, no
    solo orphan, no mismatched widths.
  - **Clean cloth covers** (CSS + SVG, one language): cloth gradient + linen +
    spine shading + title-as-hero; the double-rule frame, diamond ornament and
    title box were removed (wireframe clutter at collage size). `COVER_GEN` 6.
    Cover titles scale WITH the cover (container query units: `min(1.5rem,
    16cqw)` full / `min(.72rem, 15cqw)` mini) so CSS and SVG covers share one
    title scale at card AND collage size (verified 23.9 vs 24.9px / 6.6 vs
    6.7px).
  - Stats panel lightened (#2c4a68→#33689f gradient — accent, not a black
    block); the glyph strip was removed (read as unfinished).
  - Acceptance: 5-book group renders 3 + centered pair at 430px and 1440px;
    cards read as distinct polished objects; labels/badges friendly;
    `node --check` clean.

## Round 9 — postcards, smart photo, optional metadata, working auto (user feedback, 2026-12-30)

> User: black text on blue reads badly (border it or recolor it; some text is
> too small to read); the month view still looks poor and the color combinations
> aren't top; on mobile "add photo" only opens the camera (no gallery option);
> metadata must be fully optional (photo-only books); and the Auto-detect
> button finds nothing for Romanian books — the logic must be retuned and made
> functional. Tasks in order: design first, the auto-detect logic last.

- [x] **T32 — Book cards become postcards; text on the field gets readable** (2026-12-30)
  - `.book-card` = white post card (radius 16px, hairline border, soft shadow):
    full-bleed cover on top, title + author·year in a padded footer — caption
    text never sits on the icy field anymore; serif title 600 in ink, meta
    bumped a step.
  - Small-text pass: `.vh-count`, `#crumbs`, `.sort-label`, form `.field`
    labels bumped one step for legibility.
  - Acceptance: month view + search grid show captioned white cards at 430px
    and 1440px; no muddy small-on-blue text; `node --check` clean.

- [x] **T33 — Curated, richer cover cloth (kill the "saracacios" look)** (2026-12-30)
  - GEN_HUES + demo hues remapped to a curated deep library-cloth palette
    (navy / burgundy / forest / ochre / plum / slate / rust / moss / indigo /
    mauve); cloth gradients deepened + saturated, subtle vignette for depth.
  - mockCover (SVG) gets the same gradient/vignette; COVER_GEN bumped so old
    persisted demo covers regenerate.
  - Acceptance: no cover melts into the field; covers read rich and curated at
    card + collage size; `node --check` clean.

- [x] **T34 — Add photo: camera AND gallery, smarter + nicer** (2026-12-30)
  - Cover actions become two labeled buttons — **Camera** (`capture=environment`)
    and **Galerie** (plain file input) — with stroke icons; tappable preview +
    badge kept; hint text updated (EN/RO).
  - Acceptance: both buttons visible in the modal at 430px; camera input keeps
    `capture`, gallery doesn't; `node --check` clean.

- [x] **T35 — Metadata fully optional (photo-only books)** (2026-12-30)
  - Title no longer required (drop `required` / `*` / save-guard); a book can
    be just a photo. Every surface falls back to `t('untitled')` ("Fără titlu").
  - Acceptance: save a photo-only book → it appears with "Fără titlu" in grid,
    detail, collage; `node --check` clean.

- [x] **T36 — Auto-detect that actually finds Romanian books (logic, last)** (2026-12-30)
  - Live-debug the pipeline (OCR labels → extractTitleAuthor → findBooks →
    resolveCandidates/scoreBook) on drawn Romanian covers; fix query building,
    the fallback chain and scoring so matches land; failure still degrades to
    manual entry.
  - Acceptance: ≥ 2 Romanian covers produce a confident pre-fill in the live
    browser; `node --check` clean.

## Round 10 — selectable themes, a library background, device parity (user feedback, 2026-12-30)

The user's phone (Samsung S24) was showing an **inverted** page — the browser's
force-dark was recolouring it even though `color-scheme: light` was declared, so
the CSS wasn't self-sufficient. The ask: the same look on **every device**, colour
themes that are **selectable** (never auto-activated by the OS), and a background
that reads as a **library**, not a flat colour. Fix the layer, not the theme.

- [x] **T37 — Selectable theme system (parity on every device)** (2026-12-30)
  - Every UI colour moved onto `:root` tokens; `html[data-theme]` swaps the whole
    set. Three curated themes: **biblioteca** (icy watercolor blue, default),
    **noapte** (dark reading room — `color-scheme: dark`), **papiro** (warm
    parchment / old library). No `prefers-color-scheme` — the chosen theme is
    identical on every device, so the S24 matches the desktop.
  - Theme picker: a palette button in the top bar opens a popover with three
    swatches + names (EN/RO). Selection persists in prefs (`theme`) and is applied
    at boot before first paint; outside-click / Escape dismiss; the active option
    is ticked. Hardcoded colours (topbar, cards, badges, stats, inputs, buttons,
    empty-state art) all variabilised so each theme is complete.
  - Acceptance: switching themes repaints the entire UI; it survives a reload; the
    picker marks the active theme; the top bar (now 5 controls) fits at 360px with
    the Add button clear of the edge. `node --check` clean.

- [x] **T38 — A library background, not a colour** (2026-12-30)
  - The body backdrop is now paper grain + a bookshelf-spine texture (repeating
    vertical stripes) + soft washes + a vignette, layered over a **light-from-above
    gradient** — every layer a theme token, so all three themes get the depth.
  - Acceptance: the field reads as a lit library surface (texture + vignette +
    directional light), not a flat fill, on every theme and at every width.

- [x] **T39 — Share poster: a reading list, not tilted postcards** (2026-12-30)
  - User feedback on the generated PNG: the covers came out **tilted** ("strâmbe")
    and there was no readable list of books. `buildSharePoster()` now draws a
    **list**: the library's month/year grouping, each book a row — a straight
    cover thumbnail (photo, or the generated cloth so nothing is ever blank)
    beside its **title + author/year**, a read-check on the right, hairline
    separators between books, then the stats panel. Full width, every title
    legible (`ellipsize` truncates long titles).
  - Acceptance: the shared PNG is an aligned, readable list (no tilt, no dead
    margin); `node --check` clean.

## Round 11 — bugs · filter · visual · 3D · auto-detect

> User-directed. Guiding principle: **very advanced but simple** — hide the
> machinery; the user only sees books, filters and modes.
> *(Draft — the user is still adding.)*
>
> **Do the tasks IN ORDER, one at a time — not in any other order.**
> Sequence: **bugs → filter → visual → 3D → auto-detect.**

### Bug fixes — do these first

- [x] **T40 — Bug: the add-book modal is cluttered and ugly** (2026-12-30)
  - Remove the unwanted helper texts inside it (e.g. *"Poză opțională — din
    cameră sau din galerie"*) — nobody reads them. Clean the modal up so it
    looks good.

- [x] **T41 — Bug: the modal scrolls the site + shifts elements** (2026-12-30)
  - Opening then closing the add-book modal creates a scrollbar; after closing,
    elements jump/shift weirdly in some resolutions even though there's nothing
    to scroll (body scroll-lock / scrollbar gutter). Fix the lock so the page
    neither scrolls nor shifts — it must behave in **all** resolutions.

- [x] **T42 — Bug: horizontal overflow when narrow + tall** (2026-12-30)
  - At a very small width the grid + stats card don't fit: letters clip
    (*"cărți citi…"*) and a horizontal scrollbar appears. Make the grid collapse
    (to 1 column) / elements shrink + wrap — never a sideways scroll.

### Then the filter

- [x] **T43 — Filter: read / unread / all** (2026-12-30)
  - A visible filter to list only **read**, only **unread**, or **all** books.
  - A read/unread filter already exists in the search filter bar — surface it
    properly and make it apply to the library, the group views and the share.

### Then the visual / listing work

- [x] **T44 — Multiple listing modes + a switcher** (2026-12-30)
  - The user picks how books are listed; a switcher makes every mode reachable.
  - **List mode** (the poster-style list) is accepted as one mode.

- [x] **T45 — 3D carousel mode (three.js)** (2026-12-30)
  - Books shown **in 3D with three.js** as a **carousel gallery** you slide
    through (swipe / drag). three.js joins the import map as a local dep (no CDN).

- [x] **T46 — Share = a photo of the books, nothing else** (2026-12-30)
  - The shared PNG lists the books of the **current group and its subgroups**,
    all listed beautifully. **No logo, no stats, no other info** — just books.
  - Context-aware: share what's on screen (library → all; a year → that year;
    a month → that month; search → the results).

- [x] **T47 — Statistics** (2026-12-30)
  - A statistics view: read vs unread, counts per year / month, etc.

- [x] **T48 — Menu buttons for the new powers** (2026-12-30)
  - Buttons in the menu (top bar / menu) to reach the listing modes, the filter
    and the statistics.

### Auto-detect — LAST (the model bugs belong here, not up front)

- [x] **T49 — Re-think auto-detect (it has never worked; it floods the console)** (2026-12-30)
  - The user has **never** seen it work, and the console fills with ORT warnings
    (`VerifyEachNodesAssignedToAnEp` …) plus
    `InvalidStateError: The source image could not be decoded`.
  - It must work in **more scenarios** and actually be functional now:
    - **no cover but has metadata** (at least a title, or an author) → search a
      cover for the book;
    - **has a cover but no metadata** → extract the metadata from the cover.
  - Re-design the flow so both directions work; quiet the console noise.
  - *The ORT / model warnings are part of this task — leave them alone until you
    reach auto-detect; don't fix them up front.*

### Feedback — after Round 11 (2026-12-30)

- [x] **F1 — The top-bar menu shows only statistics** (2026-12-30)
  - The listing modes and the read filter already live inline in the views, so
    the popover lost those sections; the button is now the statistics door
    (chart icon). Dead CSS/strings/ICONS entries removed with it.
- [x] **F2 — Empty filter results are no longer a dead end** (2026-12-30)
  - Bug: on a group whose books were all read, clicking "Necitite" hid the
    books *and* the filter chips — no way back. The month/year views now render
    head + chips before the empty check, so the filter always survives.
- [x] **F3 — The year's mini stats moved to the top row** (2026-12-30)
  - They sat at the bottom of the masonry while the space right of the read
    filter was free. The stat tile is now a compact pill on the filter row
    (icons-only below 420px); the stats view keeps the full wording.
- [x] **F4 — The statistics button goes straight to the view** (2026-12-30)
  - A one-item popover is a step too many: `#btn-stats` navigates to `#/stats`
    on click. The popover markup, clamp logic and dead CSS are gone.
- [x] **F5 — The Add button is icon-only at every width** (2026-12-30)
  - It was a text pill on wide screens (icon-only ≤380px, T42). Now a 44px
    round filled accent everywhere; the aria-label keeps it named.

### Feedback — Round 12 (2026-12-30)

- [x] **F6 — The Add button is round at every size, no extra space** (2026-12-31)
  - It isn't round like the other buttons at all widths. Make it a perfect
    circle everywhere and stop it from taking extra space when clicked.
  - `flex: none` + fixed 44×44 with `min-width/min-height` — a perfect circle
    at every width, and it takes no extra space when pressed.

- [x] **F7 — Clicking the logo goes home** (2026-12-31)
  - Tap the wordmark/logo in the top bar → navigate to the library home.
  - The logo+wordmark is now a real `<a href="#/">` — click, keyboard and
    middle-click all work; hover underlines the wordmark.

- [x] **F8 — Statistics has an X button that returns where you were** (2026-12-31)
  - The statistics view gets a close (X) button; it must bring you back to the
    exact view you were looking at before entering statistics.
  - `render()` remembers the previous route (`navReturn.stats`); the X in the
    stats heading returns to that exact view.

- [x] **F9 — Statistics are scoped to the current navigation** (2026-12-31)
  - On a month → stats for that month only; on a year → that year only;
    on home → all time.
  - Scoped routes `#/stats/<year>[/<month>]`; the stats button builds the
    scope from the current view; crumbs, heading and share follow the scope.

- [x] **F10 — Statistics need real content + charts** (2026-12-31)
  - Not enough info now: how many books bought, how many read, etc.
  - Add charts; ideally a 3D pie chart.
  - Overview tiles (books / read / unread / purchased), a real 3D pie chart
    (three.js, lazy — the split bar is the fallback when three/WebGL are
    missing), legend with percentages, per-year and per-month bars.

- [x] **F11 — Add/edit becomes a full page, not a modal** (2026-12-31)
  - Rework it completely: same pattern as the statistics view (full-screen
    page with an X button), no modal anymore.
  - Routes `#/add` and `#/edit/<id>`; the form node lives parked in
    `#form-holder` and the router moves it into the view, so typed text,
    cover and auto-detect state survive re-renders. Scroll-lock machinery
    deleted; Escape/X/Cancel return to the view you came from.

- [x] **F12 — 3D carousel: mouse-wheel spin + no helper text** (2026-12-31)
  - The carousel must spin with the mouse wheel / scroll.
  - Remove "Trage pentru a învârti raftul · atinge o copertă s-o deschizi" —
    and no such helper texts anywhere else on the site.
  - Wheel spins the ring (inertia + snap come free); the hint is gone, along
    with every other instructional microcopy (`typeToSearch`, `noMatchHint`,
    `libraryEmptyHint`).

- [x] **F13 — Remove the cover in add/edit** (2026-12-31)
  - When adding or editing a book there's no way to remove the cover photo;
    add one.
  - An X badge on the cover preview clears photo + original file, in both
    add and edit mode.

- [x] **F14 — Auto-detect should also detect the CZU** (2026-12-31)
  - The auto-detect pipeline should propose the CZU (shelf mark) too.
  - `czuFromMeta()` maps API subjects/categories (biography → 929, topics →
    94/5/6/7/…) and the book's language for literature (rum → 821.135.1,
    eng → 821.111, + form suffixes); a confident match pre-fills the CZU
    field only when it's empty. Datalist extended.

### Feedback — Round 13 (2026-12-31)

- [x] **F15 — The whole site speaks the serif** (2026-12-31)
  - "Avem un font în site care nu este folosit decât la anul scris mare —
    vreau să am tot site-ul în fontul asta, nu doar anul."
  - `body` now runs on Fraunces (`var(--serif)`); Inter stays as an unused
    fallback token. Cover cloth titles and the share poster were already serif.

- [x] **F16 — No page loses its top to chrome** (2026-12-31)
  - Title + count share ONE heading line; crumbs and the view padding are
    tighter. Statistics and the add/edit form lose their heading row entirely
    — the X button rides the crumb row (both are full-page views).

- [x] **F17 — One tools-row pattern everywhere** (2026-12-31)
  - Library / year / month / search all render heading left + the tools right
    (filter chips; mode + sort for book lists; the mini stats for the library)
    — one row, no separate filter/sort bars. The "Sortează" text label is gone;
    the select shows its value (aria-label + options carry the words).

- [x] **F18 — The add/edit form fits one screen** (2026-12-31)
  - Cameră / Galerie / Detectează automat are icon-only round buttons (the
    icon IS the label; aria-label + tooltip carry the words). The auto-detect
    progress and candidates share the column beside the cover — no idle space.
    Year + CZU and the two dates get two-field rows; tighter field spacing;
    compact card. No scroll needed on a phone.

- [x] **F19 — Edit's X always returns to the book** (2026-12-31)
  - `closeBookForm()` is deterministic: edit → its own detail page (even after
    a reload, when `navReturn` was never set); add → where it was opened from.

- [x] **F20 — Search gets a real heading** (2026-12-31)
  - The query as the title, the result count beside it, chips + mode + sort on
    the right — the same pattern as every view. The old filter-bar / count /
    sort rows (three lines of chrome) are gone.

- [x] **F21 — The form page no longer crashes the app** (2026-12-31)
  - After visiting add/edit, the NEXT render crashed: `view.textContent = ''`
    detached the form node (it lives inside the old view's card), so
    `getElementById('book-form')` returned null and `.parentNode` threw —
    every render after that died, leaving an empty view + a stale breadcrumb
    (the "empty Add page" and the "X doesn't bring me back").
  - `render()` now grabs the form reference BEFORE clearing the view and parks
    it back in `#form-holder`. Verified live: Add → X → library; edit → X /
    save → the book detail; zero console errors.

- [x] **F22 — The stats button toggles; its X always closes** (2026-12-31)
  - Pressing stats while already on a stats page re-scoped to the global view
    AND overwrote `navReturn.stats` with a stats hash — so the X bounced
    between stats scopes instead of closing ("instead of closing, other stats
    appear; the X just changes them").
  - The stats button is now a toggle (on a stats page → back to where stats
    was opened from), and `navReturn` is only recorded from a DIFFERENT kind
    of page. Verified live: library ↔ stats; year → scoped stats → X / toggle
    → the year.

### Feedback — Round 14 (2026-12-31)

- [x] **F23 — Statistics: read/unread split everywhere** (2026-12-31)
  - Per-year / per-month bars split into read + unread; added a second pie
    (Cumpărate vs Necumpărate). The user rejected the invented "necumpărate"
    (every book was bought) and asked for the charts to be genuinely 3D +
    animated in three.js — hence F24.

- [x] **F24 — Statistics reworked: one animated 3D pie + 3D bar charts** (2026-12-31)
  - **No invented categories.** Every book was bought → the only real split is
    read vs not-yet-read. Tiles: **Cumpărate (the total) / citite / necitite**;
    the "Necumpărate" pie is gone.
  - **ONE animated 3D pie** (read vs unread): ExtrudeGeometry solid sectors
    (CylinderGeometry wedges were hollow → lumpy edges), swell-in + swing +
    slow turntable spin. Split-bar fallback without WebGL.
  - **3D bar charts in three.js** (Pe ani / Pe lună): each column = a
    BoxGeometry stack, full height = everything bought in that bucket, split
    read (navy) + not-read-yet (muted); count + label sprites; columns grow in
    staggered; click drills into the year/month (raycast). Only months that
    hold books are charted. `stopBar3d()` joins the render cleanup.
  - Verified live: 14/9/5 tiles, clean 3D pie, 3D year + month columns, zero
    console errors.

### Feedback — Round 15 (2026-12-31)

- [x] **F25 — Bar charts out, pie grids in** (2026-12-31)
  - „Barcharturile nu arată bine de loc … o să renunțăm la ideea de bar
    chart, o să folosim numai pie. Pe ani aș vrea să văd câte cărți au fost
    achiziționate și câte citite." The numbers above the bars were ambiguous
    (acquired? read?) and the chart looked poor.
  - **`renderPie3d` gains a `spin` option** — the hero pie keeps the turntable;
    a grid pie only grows in (its RAF stops once settled), so a page full of
    pies doesn't run ~8 continuous render loops.
  - **`pieCell(title, readN, unreadN, onClick)`** — one bucket's cell: the
    year/month title, an „N cumpărate" sub-line (the acquired count; the
    singular „1 cumpărată"), a 3D read-vs-unread pie and the citite/necitite
    legend. Clicking drills into the year/month.
  - **Pe ani / Pe lună** are now grids of `pieCell`s (one per year / per month
    that holds books) instead of 3D bar charts. The bar-chart code
    (`renderBar3d`, `makeTextSprite`, `stopBar3d`, `statBarRowSplit`) and its
    CSS are deleted.
  - Verified live: 14/9/5 tiles, the hero pie + 7 pie cells (3 years + 4
    months), the „1 cumpărată" singular, click → #/year/2026, zero console
    errors.

- [x] **F26 — Grid pies animate + survive resize, like the hero** (2026-12-31)
  - „Nu sunt animate aceste pies cum e cel principal și la resize dispar
    în loc să fie recalculate." The grid pies passed `spin:false` — their RAF
    stopped after the grow-in, so they sat still AND went blank on resize
    (the resize cleared the WebGL canvas with nothing left to re-render it).
  - The `spin` option is gone: **every pie runs the hero's animation** —
    swell-in, swing into place, then a slow turntable — and the continuous
    loop re-renders at the new size, so a resize recalculates instead of
    blanking. `onResize` also re-renders explicitly.
  - Verified live: all 7 grid pies render + rotate, the canvas recalculates
    on resize (149px @420w → 302px @1100w), zero console errors.

### Feedback — Round 16 (2026-12-31)

- [x] **F27 — Pies fit their card + slices separate into wedges** (2026-12-31)
  - „La anumite rezoluții pieurile nu intră în container și par tăiate…
    feliile din pie ar trebui separate puțin, acum sunt lipite și se vede cum
    se încalcă." The camera distance was FIXED, so at narrow aspects the rim
    clipped; adjacent slices shared their exact radial edge, so their 3D walls
    intersected (the „climbing" seam).
  - **The camera distance is now calculated from the canvas aspect** — fit the
    pie's bounding sphere inside the tighter of the two FOVs — so the whole
    pie, rim included, fits its card with air at any resolution. The view
    direction (the elevated three-quarter angle that reads as 3D) is unchanged.
  - **A small angular gap between slices** (clamped so a tiny slice isn't
    eaten; skipped for a single 100% disc) — each wedge reads as a separate
    „felie" with a clean white seam instead of fusing into one disc.
  - Verified live: hero + every grid pie fully inside its card with margin at
    320px and desktop; visible seams between slices; zero console errors.

- [x] **F28 — Stats say „adăugate", the library's own name** (2026-12-31)
  - „În statistici apar „cărți cumpărate" în loc de „cărți adăugate" cum avem
    în celelalte meniuri — ai inventat definiții noi." The library's year panel
    already calls this count „cărți adăugate" (booksAdded, by createdAt); the
    stats had invented „Cumpărate" (a bag icon) + „N cumpărate" cell sub-lines.
  - The overview tile is now „Adăugate" with the library's plus-circle icon;
    the pie-cell sub-lines reuse the SHARED bookAdded/booksAdded keys —
    „12 cărți adăugate" / „1 carte adăugată" — one name everywhere. The dead
    invented keys (statsPurchased / statsNotPurchased / statsTotal) are gone.
  - Verified live: tile „Adăugate" + icon, sub-lines „N cărți adăugate",
    singular „1 carte adăugată", no cell overflow, zero console errors.

- [x] **F29 — the pies' 3D reads on every theme** (2026-12-31)
  - „Culorile la pies trebuie lucrate pe toate temele — nu se distinge partea
    cilindrică pentru că folosește culori prea asemănătoare, nu dă un efect 3D
    corect." One material per slice + a 0.95 ambient washed the cylinder flat:
    the rim looked identical to the top face.
  - **Two materials per slice** via ExtrudeGeometry's groups (0 = caps, 1 =
    wall + bevel): the caps keep the slice colour, the cylindrical wall gets a
    distinctly darker shade derived from it — so it adapts to every theme.
  - **Lighting reworked** — ambient 0.95 → 0.68 + key light 0.8 → 0.95: the top
    face stays at its true colour and the curved rim gets a light gradient.
  - **noapte's `--stat-b`** #1a2c40 → #3d78aa — the old dark-navy read slice
    nearly vanished into the dark card; **unread opacity** 0.4 → 0.62 so the
    rim is solid and single-slice pies (a 100% unread year) no longer read flat.
  - Verified live on biblioteca / noapte / papiro, hero + grid: solid 3D
    cylinder, rim clearly darker, slices separated + contrasting, no flat or
    washed-out pies, zero console errors.

- [x] **F30 — the slices really separate + contrast on every theme** (2026-12-31)
  - „Feliile nu sunt distanțate — a fost simulat prin unghiuri dar au același
    centru… o parte din pie transparentă nu s-a cerut niciodată… culori de
    contrast, nu să se blenduiască cu backgroundul."
  - **Real explosion** — each wedge is pushed outward along its own bisector
    (`EXPLODE = 0.16`; shape XY → world XZ after the -90° X-rotation), so the
    slices genuinely spread APART FROM THE CENTRE — the same-centre angular
    notch is gone. A single 100% slice stays centred; `PIE_R` 1.46 → 1.62 so the
    exploded pie still fits its card.
  - **Solid slices** — the unread opacity is 1: no transparent part of the pie.
  - **`--pie-unread` per theme** (biblioteca #7d99b5 / noapte #b3c2d1 / papiro
    #a5947a) — lighter than each theme's read colour, so the two slices contrast
    each other AND the card instead of blending together; the legend dots +
    split-bar reuse the token, so legend and pie always match.
  - Verified live on all three themes, hero + grid: exploded, solid, slices
    distinguishable + contrasting the card, legend matches, no clipping, zero
    console errors.

- [x] **F31 — swapping the theme recolors the live pies** (2026-12-31)
  - „Dacă schimb temele în timp ce sunt pe statusuri, pieurile deja existente nu
    sunt redesenate cu culorile temei — tre să închid statusurile să le deschid
    din nou ca să îmi apară culorile corecte."
  - The pies baked their colours at creation (the caller reads `--stat-b` /
    `--pie-unread` once), so a theme swap left them stale until the view was
    reopened. `renderPie3d` now records its slice meshes (with the read/unread
    role) in the live-pie registry, and `setTheme` calls a new `recolorPies()`
    that re-reads the tokens + repaints the materials — the continuous render
    loop shows the change on the next frame. No re-render, no scroll loss, no
    replayed swell-in; the legend/split-bar already update via CSS `var()`.
  - Verified live: stats open on biblioteca → `setTheme('noapte')` (no reopen)
    repaints the slices to the night palette, zero console errors.

### Theme round 19 (2026-12-31) — glass · wood · iron

- [x] **T50 — The theme system is fully tokenized** (2026-12-31)
  - „Trebuie îmbunătățit sistemul de teme și stilizările." The tokens covered
    the palette, but the shadows, focus rings, scrims, sheen and the logo
    spines were still hardcoded — a new theme could never own them.
  - New system tokens, overridden by EVERY theme: `--shadow-rgb` (the tint
    behind every drop-shadow), `--ring` (focus glow), `--scrim` /
    `--scrim-strong` / `--scrim-soft` (badges + hover overlay over a cover
    photo), `--sheen` (the inset highlight on gradient panels), `--logo-1/2/3`
    (the three book spines).
  - Two new texture layers in the recipe: `--planks` — an extra body
    background layer (none by default; wood = plank seams + grain, iron =
    brushed metal + a diagonal sheen) — and `--card-tex` / `--surface-blur`
    painted on every card surface (group tiles, book cards/rows, detail card,
    stats panel, form card, theme popover): a per-theme texture (wood grain,
    brushed panel) or the glass gloss sheen, and the translucent blur.
  - Every hardcoded shadow/ring/scrim replaced — grep-verified zero left
    outside the theme-independent art (generated covers, poster, demo).

- [x] **T51 — sticla (glass): glossy eye candy** (2026-12-31)
  - „O temă glass, glossy eye candy cu transparente pe grupe."
  - A bright aqua field with colourful washes (incl. a lilac aurora) so the
    translucency has something to refract; cards are translucent white with
    `backdrop-filter` blur + saturate, a white glass rim and a gloss sheen
    gradient baked at the top — every group tile reads as a pane of glass.

- [x] **T52 — lemn (wood): everything looks carved from wood** (2026-12-31)
  - „O temă wood care să imite lemnul, totul să pară făcut din lemn."
  - The body is a plank wall: dark seams every ~96px + fine horizontal grain
    (`--planks`); the card surfaces are lighter pine panels carrying their own
    grain + edge shading (`--card-tex`); walnut ink, brass/leather accents,
    sepia shadows. No card escapes the wood.

- [x] **T53 — fier (iron): forged iron** (2026-12-31)
  - „O temă iron care să imite metalul, fier forjat."
  - A dark gunmetal theme (`color-scheme: dark`): the body is brushed metal
    (fine horizontal brush lines + a diagonal sheen band), the cards are
    brushed panels with a top light; ember accents (banner/accent/focus),
    steel primary buttons, cool shadows. The forge glow rides `--wash-3`.

- [x] **T54 — the picker offers all six themes** (2026-12-31)
  - `THEMES` + the popover gain sticla / lemn / fier (swatch + EN/RO name:
    Glass·Sticlă / Wood·Lemn / Iron·Fier); the choice persists + applies at
    boot as before. Verified: every theme at phone AND desktop widths, the
    pies recolor on swap (F31 machinery), zero console errors.

### Theme round 20 (2026-12-31) — the file split + real materials

- [x] **T55 — The single file is split: css/ + js/ + assets/** (2026-12-31)
  - „Asset-uri cu fișiere externe, nu hardcodări — 1 file deja proiectul
    crește și nu se mai poate avansa așa."
  - `index.html` (4078 → 139 lines) is now a skeleton: two stylesheet links +
    the import map + `<script type="module" src="js/app.js">`. The inline
    `<style>` split into **`css/base.css`** (tokens, the backdrop recipe,
    layout + every component) and **`css/themes.css`** (the six
    `html[data-theme]` blocks — the theme system as its own file); the module
    moved verbatim to **`js/app.js`** (`node --check` directly). Font URLs
    rebased to `../fonts/`; `server.js` serves `.css`/`.js`/`.svg` (svg +
    html revalidate every load — assets change often during styling rounds).

- [x] **T56 — Every theme owns a MATERIAL: external SVG background assets** (2026-12-31)
  - „Nu avem nici acum background-uri și totul este foarte simplu."
  - New token **`--bg-art`** — each theme's material is a real SVG file in
    `assets/themes/` (1600×1000, `background-size: cover`), painted UNDER the
    paper grain + spine texture + washes + vignette (which now light the
    material instead of a flat gradient): biblioteca = icy watercolor washes;
    noapte = navy + lamp glow + dust; papiro = parchment fibre + foxing
    stains; sticla = the aurora field; lemn = a plank wall (alternating tones,
    turbulence grain, bevelled seams, knots); fier = brushed iron with a
    masked-brush forge read. `--planks` is gone — the assets replaced it.

- [x] **T57 — sticla finally reads as GLASS** (2026-12-31)
  - „Sticla nu prea arată a sticlă, nu vad transparențe la carduri, numai
    efect de sticlă și eye candy." The old field was too pale for the blur to
    have anything to chew on — the glass had nothing to refract.
  - The aurora asset carries bold teal/lilac/cyan orbs (dense cores that
    survive `blur(18px) saturate(1.9)`) + diagonal light streaks; the field
    tokens deepened to match; the white wash veils dropped; the topbar is
    34% transparent; the covers sit at 90% opacity — books UNDER glass, so
    the whole page reads as one glass surface.

- [x] **T58 — Frames + eye candy on every card surface** (2026-12-31)
  - „Cu poze cu rame cu transparente când e cazul."
  - New token **`--card-frame`** (inset rings appended to every card
    surface's shadow list): sticla = a bright glass rim + inner glow; lemn =
    a carved double frame (dark inset + light edge); fier = a bevel + four
    corner rivets painted into `--card-tex`; noapte/papiro = a hairline;
    biblioteca = none. The group-label pills get a light-from-above gradient
    on every theme.

### Theme round 21 (2026-12-31) — Lumina · clear glass · papyrus

- [x] **T59 — The light theme is named Lumina (EN: Light)** (2026-12-31)
  - „Tema bibleoteca trebuie numită în 'Lumina', light pe englezește."
  - The theme key renamed `biblioteca` → `lumina` everywhere (THEMES, the
    picker, `--bg-art` → `assets/themes/lumina.svg`, prefs) with a migration
    for the old saved value; the picker names are **Lumina/Light** and
    **Papirus/Papyrus** (the parchment theme was renamed with T61).

- [x] **T60 — sticla finally reads as GLASS: the clear-glass recipe** (2026-12-31)
  - „Tema de sticlă tot nu are transparență și tot nu pare a fi de sticlă și
    tot nu pare glossy." Three rejections, and the diagnosis each time: the
    WHITE FROST read as acrylic, the blur had no fine structure to chew on,
    the specular sweep lived on the background instead of the panes, and the
    opaque covers + solid pills broke the material.
  - The final recipe: **clear cool-tinted panes** (13% `rgba(226,246,252)` —
    the white frost is gone), **fine structure in the field** (thin bright
    streaks at varied angles + small dense orbs — the 20px blur smears them
    into visible colour bands), a **broad diagonal light sweep ON the panes**
    + a hard specular top rim, a **directional edge light** (bright top-left,
    dim bottom-right — not an all-around neon rim), and **ONE material**:
    the covers at 78% opacity (the field bleeds through them) + translucent
    label pills (banner color at 66–86% + a 6px blur). Verified: 8.5/10
    desktop + 8.5–9/10 phone — „reads as glass end to end".

- [x] **T61 — papiro becomes PAPYRUS: a woven reed sheet** (2026-12-31)
  - „Tema pergament ar trebui să simuleze un papirus, mai trebuie lucrată."
  - The parchment fibre was replaced by a real papyrus weave: **broad reed
    stalks** (48px, three straw tones, strong seams + per-stalk fibre)
    crossed by horizontal bands, all **wobbaled by a displacement filter**
    (organic, not graph paper), a **second reed pattern at a different scale**
    overlaid (two repeats beat one — the digital-tiling tell is gone), heavy
    mottling + six foxing stains, straw-gold field tokens to match.
    Verified: 7.5/10 — „convincingly woven papyrus".

### Theme round 22 (2026-12-31) — sticla: opaque menus, glass cards

- [x] **T62 — sticla reworked: the chrome goes opaque, the cards keep the glass** (2026-12-31)
  - „Tema glass nu are transparență, nu seamănă a sticlă — grupele should have
    transparent blurred backgrounds, glossy, gen Windows 7 …meniurile opace,
    cardurile transparente." (The R21 ONE-material recipe read flat + candy.)
  - New `--ctl` token (the menu/control surfaces — chips, inputs, selects,
    mode switch, search, secondary/danger buttons, theme popover): `= --card`
    on every theme, an opaque frost (88% white) on sticla; the topbar goes
    near-opaque (.97, whiter frost). The CARDS keep the glass — pane tint
    raised 13% → 17%, specular rim + sweep + edge light strengthened — and
    the aurora field is DEEPENED (richer teal, the pink orb toned down) so
    the panes stand off it. The translucent group-label override is gone:
    the pills are opaque chrome now.
  - Verified: desktop 7/10 + phone 8/10 — distinct opaque frost bar,
    translucent glass group cards with the aurora blurred through, solid
    chips, opaque readable popover, no clipping at 430px.

### Theme round 23 (2026-12-31) — Carbon

- [x] **T63 — FIER becomes CARBON, and the ember leaves** (2026-12-31)
  - „Tema fier (iron) ar trebui să se cheme carbon și nu ar trebui să folosim
    maro și portocaliu la labeluri — ar trebui să fie în aceeași temă."
  - The theme key renamed `fier` → `carbon` everywhere (THEMES, the picker
    option + `data-i18n` key `themeCarbon`, `html[data-theme]`, the asset
    `assets/themes/carbon.svg`) with a prefs migration for the old saved key
    (THEME_MIG now covers `biblioteca → lumina` AND `fier → carbon`); the
    picker names are **Carbon/Carbon**.
  - The ember is gone: `--banner` (month pills, links, focus) → cold steel
    `#5c92b8`; `--stat-a/b` → a steel gradient `#3f637f → #6fa5c9` whose
    LIGHT end carries the read identity (the F29 lesson — the pie slice still
    pops on the dark card, verified); `--accent/-2`, the focus `--ring`, the
    `--wash-3` sheen and `--stat-ink` all cool to steel. No brown/orange
    left on any chrome.
  - Verified: `fier` prefs migrate to `carbon` at boot; desktop + stats +
    phone shots — zero ember on the chrome, read pie stands out, white text
    on the steel pills legible, `node --check` clean.

### Feedback — Round 24 (2026-12-31) — carbon stays gray · the light themes stay light

- [x] **F32 — carbon: the steel-BLUE was not wanted, the gray stays** (2026-12-31)
  - „După editarea temei carbon ai adăugat elemente albastre în loc să
    păstrezi culoarea de gri carbon — nu este un efect dorit."
  - R23 had replaced the ember with a cold steel-BLUE; the user rejected it —
    carbon is GRAY. Every blue token desaturated to a neutral steel gray:
    `--banner #5c92b8 → #69737c` (the month pills + focus — white text
    contrast actually improves, 3.4 → 4.8), `--stat-a/b #3f637f/#6fa5c9 →
    #474f58/#9aa4ad` (the stats tile keeps the F29 lesson — the LIGHT end
    still carries the read identity on the dark card), `--pie-unread
    #97a3ad → #c6ced5` (both wedges are gray now, so the unread goes LIGHTER
    than the read — the F30 rule — and the slices still read apart), and
    `--accent/-2`, `--ring`, `--wash-1/3` + the logo spines neutralized. No
    blue left on the carbon chrome.
- [x] **F33 — the light themes stay light on a dark-default phone** (2026-12-31)
  - „Tema light nu este light dacă mobilul are default dark theme — css-ul nu
    acoperă toate cazurile și este suprascris de browser."
  - The page declared `color-scheme: light` but left the UA-rendered corners
    to the browser: on a dark-default phone the scrollbar, the select
    dropdown, the autofill wash, the placeholder and the text selection came
    out dark, and the browser chrome (URL/status bar) stayed dark around the
    light page. Fixed in CSS + head + boot: explicit token colours for
    `select option`, placeholders, `::selection`, autofill (the inset
    box-shadow trick), the date-picker indicator and the scrollbar
    (`scrollbar-color` + `::-webkit-scrollbar`); plus a `theme-color` meta
    that `applyTheme()` re-tints from the active theme's `--bg-top` on every
    swap — the browser frame follows the theme, never the OS.
  - The sort select's caret was a hardcoded blue-gray data-URL chevron on
    EVERY theme (near-invisible on the dark ones) — it's now a
    `var(--muted)` caret on a `.select-wrap` ::after, correct on all six.
- [x] **F34 — the themes must each own a colour family (papiro ≠ lemn)** (2026-12-31)
  - „temele noatre trebuiau sa fie variate si diferite cumva ai refolosit
    culori de exemplu papirus si wood au acelasi culori de accent nu e ok"
  - Correct: papiro wore leather-brown on the same warm family as lemn — the
    two even shared the exact `#8a5a28` (papiro's `--banner` = lemn's
    `--accent`) — and papiro still inherited lumina's blue logo spines.
    Papiro moved to **reed green** (the fresh papyrus stalk, Egyptian
    *wadj*): `--accent #5c8a3c` / `--banner #4a6f2c`, deep-reed primary +
    stats gradients (`--stat-a/b #5c8a3c/#3d6122` — the dark end still
    carries the read identity, the F29 lesson), reed logo spines, green
    focus ring; danger stays terracotta (now complementary, not a cousin),
    the straw-gold field / ivory cards / sepia structural lines untouched.
    Family map, one family per theme: lumina icy blue · noapte dark navy ·
    sticla teal glass · **papiro reed green** · lemn wood brown · carbon
    gray — no two themes share an accent family any more.
  - Same disease, smaller spot: the empty-state illustrations had lumina's
    blues HARDCODED (`#2f7fd6` / `#7fb3e3` / `#1b3a5c` / `#4a90e2`) — every
    theme drew them in blue. They now ride the theme's own `--logo-1/2/3` +
    `--accent` tokens (via `style="fill:var(…)"`; var() is unreliable in SVG
    presentation attributes), so each theme draws its empty art in its own
    family. Verified live: papiro library + stats + empty state all green,
    lemn stays brown, `node --check` clean.
- [x] **F35 — papiro's group backgrounds must belong to the theme** (2026-12-31)
  - „la papirus trebuie sa mai lucram backgroundul grupelor nu prea e din tema"
  - Correct: papiro was the ONE theme with no `--card-tex` — its group tiles
    were flat near-white ivory, generic white cards parked on the papyrus
    field (lemn gets grain + carved frame, carbon brushed steel + rivets,
    sticla gloss — papiro had nothing). The card surfaces are now aged
    PAPER: `--card #fbf7ec → #f8f1de` (warmer cream) + a fine two-direction
    reed weave (the field's broad weave at sheet scale, ~6% alpha, mismatched
    periods so it never moirés) + shaded sheet edges (`.13` — the edges carry
    the card/field separation, both surfaces being warm cream now) + a firmer
    hairline. One token swap fixes EVERY card surface at once (group tiles,
    book cards, detail, stats panels, form, popover — they all paint
    `--card-tex`). Verified live: library + stats — sheets read as papyrus,
    texture consistent across tiles, no moiré, green + covers still legible.
- [x] **F36 — the pies must speak the theme's colours too** (2026-12-31)
  - „cumva tu nu folosesti culorile astea cand generati pie charts, avem
    multe pie charts care au acelasi culori si nu respecta culoarea temei
    si alea fac parte din tema"
  - The pies DID read their tokens (creation + `recolorPies` on swap —
    verified live on four themes), but papiro's `--pie-unread` was
    #a5947a — a grey-taupe NEUTRAL left over from the brown era: the one
    off-family colour, stamped on EVERY pie (hero + every year/month
    cell). Audit of all six themes: only papiro's unread was off-family
    (the other five unread colours already sit inside their theme's
    family). Papiro's unread is now the theme's OWN light reed
    (`--accent-2` #8fb56a): deep-green read + light-reed unread — both
    colours the theme already owns — still lighter-than-read (the F30
    rule), so the wedges separate; the split-bar segment + legend dots
    follow the same token. Verified live: hero pie + the whole pie-cell
    grid — zero taupe left, both greens on-palette.
- [x] **F37 — the scrollbar must be part of the theme** (2026-12-31)
  - „glass wood si papyrus nu aplica culoarea lor pe bara de scroll, si bara
    de scroll tre sa faca parte din tema"
  - The bar was `color-mix(var(--ink) 30%)` — and sticla / lemn / papiro all
    have DARK low-chrome inks, so at 30% their bars read as the SAME washed
    grey; the themes' actual colours never reached it. New `--scroll` token:
    `color-mix(in srgb, var(--banner) 55%, transparent)` — the bar rides the
    theme's IDENTITY colour (the banner: month pills, links, focus), so every
    theme's scrollbar is its own family's colour with zero duplication and
    zero drift (a future theme gets a themed bar for free). Firefox
    (`scrollbar-color`) + the webkit thumb + a hover state (banner @80%).
    Verified live (right-edge zoom): lumina blue · sticla teal · lemn wood
    brown · papiro reed green — each bar matches its theme.

### Feedback — Round 26 (2027-01-01) — the icon pass · the phantom scrollbar · the full shelf

- [x] **F38 — the add/edit actions are icon buttons at the TOP of the card** (2027-01-01)
  - „meniul de edit/add are butoane cu texte nu cu icoane, butoanele de save
    cancel ar trebui sa fie icoane si ar trebui amplasate in partea de sus,
    trebuie sa arate mult mai frumos"
  - Save / cancel / delete were text buttons in a row at the BOTTOM of the
    form — now icon-only round buttons (44px) in a toolbar at the TOP of the
    card: delete (trash, danger tint) parked left, cancel (X) neutral, save
    (check) the one filled accent; a hairline separates them from the fields —
    the same icon language as the top bar and the cover's controls. The words
    live in the aria-label + tooltip (T27); save's label follows the mode
    (saveBook / saveChanges) through its `data-i18n-aria` key. The crumb X is
    gone from the form page — the card's cancel IS the close control, next to
    the form it closes instead of far above it.
- [x] **F39 — no more scrollbar (and flicker) on pages with nothing to scroll** (2027-01-01)
  - „exista un bug cand schimb temele, uneori imi apare o bara de scroll
    verticala desi nu am ce sa derulez pe vertical si clipeste"
  - The empty state's `min-height: calc(100dvh - 160px)` was a GUESS at the
    chrome height; the real stack (topbar 65 + safe-area, main's paddings
    12/56 — 104 in demo mode) made the „nothing to scroll" page overflow by a
    few px — a scrollbar appeared (and a theme switch, which forces a style
    flush, is when it showed up / flickered). The page is now a real column:
    `body { min-height: 100dvh }` + `main#view { flex: 1 0 auto }` + an
    `.empty` state that flexes into EXACTLY the remaining space
    (`main:has(> .empty)`, centered) — at any viewport, safe area or demo
    padding; a viewHead above it takes what it needs first. The old calc stays
    as the no-`:has()` fallback.
- [x] **F40 — the book detail's Edit / Delete are icon buttons too** (2027-01-01)
  - „as vrea ca butonul de edit si delete sa nu ma scrie pe ele edit si delete
    sa aibe icoane"
  - The detail page's text buttons joined the same icon language: round 44px
    icon-only buttons — pencil (filled accent, the primary action) + trash
    (danger tint); the words live in the aria-label + tooltip. New
    `ICONS.edit` / `ICONS.trash` strokes (same trash as the form toolbar).
- [x] **F41 — auto-detect offers the whole shelf, not two** (2027-01-01)
  - „dacă căutăm după titlu sau autor, ar trebui să apară toate opțiunile
    posibile — acum apar doar 2 … la autor ar trebuii să pot să aleg din
    toate cărțile autorului, nu numai două câte apar acum"
  - An author-only query is a SHELF request, not a full-text search:
    `searchAuthorShelf()` resolves the Open Library author record
    (`search/authors.json` → the richest name-match wins, OL keeps
    duplicates) and lists their WORKS (`/authors/<key>/works.json`) — 27
    Sadoveanu titles, because full-text q buries the shelf under the books
    ABOUT him (10 of the top 12 hits are monographs by other authors). No
    author record → the generic chain falls back (12 results for an
    author-only q). BOTH ambiguous branches (cover + no-cover) offer every
    candidate above the 0.5 confidence cutoff — best first — instead of
    `slice(0, 2)`; the list is height-capped (46vh, scrollable, themed
    `--scroll` bar) so the form stays usable. The ambiguous message
    dropped its „two / Două" wording. Title queries still cap at 5 — they
    resolve to editions of ONE book.
  - server.js: the app's own files (`js/app.js`, `css/*.css` — html/svg
    already were) revalidate every load (`no-cache` + Last-Modified → 304);
    a stale cached app.js was the „I don't see the fix" trap during
    feedback rounds. node_modules + the model stay at `max-age=3600`.
- [x] **F42 — the shelf's covers + years actually load** (2027-01-01)
  - „e bine dar copertile nu se incarca totimpu e un bug acolo"
  - OL has no covers (nor years) for most Romanian works — the work-cover
    edge answers empty and the editions carry no cover_i. The shelf is now
    enriched from TWO sources, title-matched (`normTitle` — diacritic- and
    case-free): the **OL `author_key` search** (the first-publish YEARS —
    same host, no quota games) and **Google Books `inauthor:`** (the COVERS
    + years — it runs ALONGSIDE the OL fetches, and its anonymous 429 just
    means „no enrichment", never a blocked shelf). Exact title first, then
    a conservative prefix match (≥5 chars); a book's own cover/year always
    wins. Verified: 25/27 Sadoveanu titles got years; the covers land from
    a residential IP (GB 429s from the server).
- [x] **F43 — the camera badge stopped floating in space** (2027-01-01, found while testing F42)
  - The cover slot stretched to the cover-row's height (plain flex stretch),
    so when the candidates list grew, the absolute camera badge (bottom: 5px)
    landed far below the 156px placeholder — an orphaned button in empty
    space. `.cover-preview { align-self: flex-start }` keeps the slot
    placeholder-sized: the badge + the F13 remove-X anchor the photo/
    placeholder corner, and `.cover-side` keeps its own stretch + centering.
- [x] **F44 — Enter în titlu/autor rulează auto-detect, nu save** (2027-01-01)
  - „daca completez titlul sau editorul si dau enter nu ar trebuii sa salveze
    cartea ar trebuii sa faca autodetect"
  - Enter in the title/author fields used to submit the form (save) — those
    two fields are the detect's food, so Enter now means „find the book":
    keydown Enter → preventDefault + runAutoDetect (isComposing-guarded for
    IMEs), and a running detect is not re-triggered (the disabled-button
    guard). The save stays the check button; Enter from the remaining fields
    (year, CZU, dates) still submits. Verified: title+Enter → 4 Hobbit
    candidates, no save; author+Enter → the 27-shelf; year+Enter → saves +
    navigates; the edit form → detect, no save.
- [x] **F45 — stats și add/edit sunt independente; orice X intoarce la bibliotecă** (2027-01-01)
  - „avem un buf daca suntem in stats si dam add dupa can dinchidem nu ne
    intoarce unde eram, imi face swithc intre add si stats" · „stats si
    add/edit sunt chesti independente orice X din ele intoarce la bibleoteca"
  - `navReturn` era PER-TIP (`{stats, form}`) și ținea minte orice pagină
    non-same-kind — stats → add scria `navReturn.form = stats`, deci X-ul
    (și save-ul) formularului se întorcea ÎN stats; cele două page-uri full-
    page se loveau una pe alta. Acum e **O țintă**: `navReturn` = ultima
    vedere din bibliotecă (nu stats/add/edit), înregistrată doar când intri
    într-o pagină full-page DINTR-O vedere din bibliotecă. X-ul din crumbs
    al stats, toggle-ul butonului stats, cancel-ul formularului și save-ul
    merg toate la ea; edit rămâne determinist pe detaliul propriu al cărții.
    Verificat: lună → stats → add → cancel/save → lună; lună → add → stats
    → X → lună; edit → X → detalii.
- [x] **F46 — spațierea dintre carduri/elemente la jumătate** (2027-01-01)
  - „spatierea intre carduri grupe si orice elemnte este mlt prea mare ar
    trebuii sa fie la jumatate adica trebuie sa exite o spatiere dar e prea
    mare acum"
  - Between-element spacing halved across the board: `.groups`
    column-gap 22→11px + margin-top 12→6px, `.group-tile` margin-bottom
    26→13px, `.grid` gap 18/16→9/8px, `.view-head` margin-bottom 12→6px,
    `.book-list` gap 10→5px, `.stats-panel` margin-bottom 16→8px. The cards
    keep their air — just half of it (screenshot-verified: tighter rhythm,
    nothing touching, still comfortable).

## Appendix — v1 spec (archived, verbatim)

````markdown
# Project Spec: Book Cover Identifier (100% Front-End)

## Goal

A single-page web app (no backend, no API keys) where the user photographs or uploads a book cover and the app identifies the book: title, author, year, cover image. Everything runs in the browser: an OCR model runs locally via Transformers.js, and metadata is fetched from free public book APIs.

## Tech Stack

- **Transformers.js v3** (CDN via ESM imports, e.g. `https://cdn.jsdelivr.net/npm/@huggingface/transformers`) — in-browser inference
- **Model: Florence-2-base** (~230 MB quantized / ONNX) — tasks used: `<OCR>` and `<OCR_WITH_REGION>`
- **WebGPU** preferred (Chrome/Edge/Safari 18+), automatic fallback to WebGL/CPU via Transformers.js
- **Open Library API** — `https://openlibrary.org/search.json?q=TITLE+AUTOR&limit=5` (free, no key, CORS enabled)
- **Google Books API** — `https://www.googleapis.com/books/v1/volumes?q=intitle:TITLE+inauthor:AUTOR` (free, no key, CORS enabled)
- Plain HTML/CSS/JS (single file or small module structure — no framework required)
- Model cached automatically after first download (handled by Transformers.js)

## Data Flow

```
Photo/Upload → Preview → Preprocess (canvas) → Florence-2 OCR → Text cleaning & title/author extraction
→ Open Library search → (fallback) Google Books search → Match scoring → Result display
```

## Implementation Steps

### 1. Setup & model loading
- Load Florence-2 pipeline (`image-to-text`) asynchronously at boot — do not block the UI
- Show a progress bar during download/loading; after the first run it loads from cache
- Detect WebGPU; fall back to WebGL automatically (Transformers.js handles it)

### 2. Input
- `<input type="file" accept="image/*" capture="environment">` for mobile camera + drag & drop / file picker on desktop
- Show an instant preview of the uploaded photo

### 3. Preprocessing (canvas, no extra libraries)
- Resize to max ~1024px on the longest side (Florence-2 internally resizes to 960px anyway; smaller input = faster encoding)
- Optional: grayscale conversion + contrast boost — helps on covers with stylized text

### 4. OCR with Florence-2
- Prompts: `"<OCR>"` (raw text) and `"<OCR_WITH_REGION>"` (text + bounding boxes)
- Prefer `<OCR_WITH_REGION>`: it returns text in **spatial order**, so title and author can be separated (title = large text, usually top/center; author = smaller text below)
- Output: list of text strings + coordinates

### 5. Text cleaning & extraction (the most "craft" part)
- Normalize: strip diacritics, lowercase, remove punctuation
- Region-based heuristics:
  - **Title** = largest text block / top-center position
  - **Author** = line matching patterns ("de X", "by X", proper names)
- Filter stopwords and irrelevant fragments (publisher logos, series names, prices, ISBN bars)

### 6. API search
- **Open Library first**: search with title + author combined
- If 0 results → retry with title only
- If still 0 → fuzzy retry (no diacritics, partial match)
- **Google Books** as second provider with the same fallback strategy

### 7. Match resolution & display
- Match score: title similarity (e.g. token Jaccard / Levenshtein) + author agreement
- Display: **title, author, year, cover image** (Open Library covers via ISBN/cover IDs) side-by-side with the photographed cover
- If the score is ambiguous (2 close candidates) → show both and let the user pick

## UI States to Cover

- Model loading (progress bar)
- Analysis in progress (spinner + "reading the cover...")
- Success with confident match
- Success with ambiguous match (user picks)
- Failure (empty OCR / no match) → fallback: manual search input "search by title"

## Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Stylized cover text, OCR misses it | Region-box heuristics + retry with contrast boost |
| 230 MB download on first run | Auto cache + clear waiting message; instant afterwards |
| Books without author on cover | Title-only search + post-filtering |
| WebGPU unavailable | Automatic WebGL fallback |

## Suggested Order of Work

1. HTML scaffold + Florence-2 loading + progress UI
2. Input + preview + OCR (raw `<OCR>` text only) — validate OCR works on real covers
3. Switch to `<OCR_WITH_REGION>` + title/author extraction logic
4. Open Library integration → display results
5. Google Books as second provider + scoring/fallback logic
6. Polish: UI states, mobile-first design, error handling

## Acceptance Criteria

- Works fully in the browser with no backend and no API keys
- First load downloads the model once; subsequent loads are instant (cached)
- User can take a photo on mobile or drop a file on desktop
- App returns title + author for a photographed cover, with cover image shown
- Graceful degradation: no WebGPU → WebGL; OCR fails → manual search
- Mobile-first responsive layout, no console errors
````
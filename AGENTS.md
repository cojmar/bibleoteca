# Bibleoteca

Personal book library: a front-end single-page app, 100% local, mobile-first. The user builds a collection of books (cover photo + title, author, year, purchased date, read date) and browses it as a photo gallery, grouped by month and year with drill-down (years → months → books). The v1 cover-identifier (Transformers.js + Florence-2 OCR, metadata from Open Library / Google Books) survives as an **optional "auto-detect from cover" button** inside the add-book modal. No backend logic, no API keys — `server.js` is a static file server only.

**Status: complete** — all 30 tasks (T1–T30) done on 2026-12-30; `todo.md` is fully checked. v1 (cover identifier) is e2e-verified (The Hobbit → "The Hobbit · J.R.R. Tolkien · 1937 via Open Library"); on real Romanian covers, *Baltagul* and *Ultima noapte de dragoste* now match confidently — *Ion* / *Pădurea spînzuraților* fail for cover-specific reasons (decorative gold title invisible to OCR / watermark), covered by manual entry. T30 (2026-12-30) was a typography + contrast pass on the **kept** icy-blue theme (Fraunces 600 + optical sizing; deeper cover cloth so white lettering reads; darker `--muted`; ink breadcrumbs) — see Round 7. T31 (2026-12-30) was the **Instagram-finish pass**: white group cards with in-card header pills, hole-free centered collages, clean cloth covers, lightened stats panel — see Round 8. Round 9 (2026-12-30, T32–T36): postcard book cards, curated cover cloth, camera+gallery picker, fully optional metadata, retuned auto-detect — see Round 9. The task tracker lives in `todo.md`; the v1 spec is archived at its bottom.

## Product direction (v2)

- **Add book** — top-bar button opens a modal: cover photo (camera or file), title, author, year, purchased date, read date. All fields editable afterwards.
- **Auto-detect is optional** — a button in the add-book modal runs the OCR pipeline and pre-fills title/author/year (+ API cover on a confident match). The model loads **lazily on first use**, never at boot. Failure never blocks the manual save.
- **Library gallery** — photo-style cover grid, very mobile-first (2 cols phones / 3–4 desktop, 2:3 cards, lazy loading). Groups by year/month; each group tile is a **collage of cover thumbnails** with a label + count badge. Design reference: the user's paper reading tracker (month collages, handwritten-style labels, white pill #badges, rounded corners, uniform gutters, one contrasting accent tile for year stats).
- **Grouping rule (deterministic)** — a book belongs to the month of its `readOn` date, else `purchasedOn`, else the month it was **added** (`createdAt`) — no Unsorted bucket. Top level shows the current year's months as collage tiles + one tile per older year + a year-stats panel. Drill-down: year → months → books.
- **Hide technical noise** — no model-size hints, no download chips, no provider badges, no "read from cover" lines on screen; those go to the console. The UI shows the user's books, not the pipeline.
- **Persistence** — localStorage (versioned key `bibleoteca.books.v1`, covers compressed to ≤480px JPEG data URLs). No backend.

## Workflow

- Tasks live in `todo.md`; do them **one at a time, in order**; mark `[x]` + date when a task is done.
- Verify inline JS edits: extract the `<script type="module">` block to a temp `.mjs` and `node --check` it. The user tests live behavior in the browser — don't run live scenarios unless asked.

## Run

```bash
npm install          # once — pulls @huggingface/transformers into node_modules
node server.js       # serves http://localhost:3001/  (port arg or PORT env); or: npm start
```

Everything is local at runtime — no CDN: the library comes from `node_modules` via an import map in `index.html`, the model from `models/florence-2-base-ft/` (q4f16 + uint8 ONNX sets), ORT binaries from `node_modules/onnxruntime-web/dist/`.

## Layout

- `index.html` — the whole app (inline CSS + ES module): views (library / year group / month group / book detail / search) + modals (add-book, auto-detect). `?nomodel` skips model load for UI debugging.
- `.nojekyll` — empty marker for GitHub Pages (T29): turns Jekyll off so `node_modules/` is actually published. Keep it.
- `server.js` — zero-dependency Node static server: MIME map, traversal guard, request log (status/size/ms), COOP + COEP `credentialless` headers (enable SharedArrayBuffer for ORT's threaded WASM without breaking external cover images).
- `models/florence-2-base-ft/` — config/tokenizer files + `onnx/{encoder_model,vision_encoder,decoder_model_merged,embed_tokens}_{q4f16,uint8}.onnx`. `decoder_with_past_*` is never loaded — don't re-add it.
- `fonts/` — embedded woff2 (T25): `fraunces-{latin,latin-ext}.woff2` + `inter-{latin,latin-ext}.woff2` (variable 400–700, latin-ext covers Romanian diacritics). No CDN at runtime.
- `package.json` — only dep: `@huggingface/transformers@^3.8.1`.
- `todo.md` — live task tracker (v2) + archived v1 spec (fenced appendix).

## Debug

- `window.BIBLEOTECA` — live handle; grows with each task. v1 parts: `model`, `processor`, `photo`, `runOcr`, `extractTitleAuthor`, `findBooks`, `resolveCandidates`, `drawResized`, `enhanceCanvas`, `handleFile`, `analyze`, `manualSearch`. v2 adds book CRUD + storage helpers (T1), `debugDetect(source)` — runs the OCR pipeline on a cover URL and returns labels/boxes/title/author/provider/kind/top candidates (the T8 tuning harness) — and the T12–T14 search/sort/filter API: `clearSearch`, `matchesQuery`, `matchesFilters`, `applySort`, `currentSort`, `savePrefs`/`loadPrefs`, `filters` getter. Round 4 adds `buildSharePoster()` (returns the share canvas), `shareLibrary()` and `shareFileName()`. Round 5 adds `generatedCover`/`genHue` (cover-less book art) and the CZU field on book records.
- `?demo` — floating "Load demo / Clear demo" button (T20, temporary): seeds mockup books (current month + 3 months of this year + past years) with generated SVG covers; `BIBLEOTECA.loadDemo()` / `clearDemo()` work without the flag too.
- The server request log shows every fetch — fastest way to spot a missing/mis-pathed file.
- `node --inspect server.js` for the server; DevTools Sources for the front-end (http-served, no build step).

## Device/dtype strategy (verified empirically)

- GPU detection = `navigator.gpu.requestAdapter()` — not just `navigator.gpu` (headless exposes the API but a null adapter).
- Chain: WebGPU/q4f16 → WebGPU/uint8 → WASM/uint8.
- Verified on WASM: **uint8 works fully** (all 4 sessions). **int8 fails** — vision encoder needs `ConvInteger`, missing from the wasm EP. **q4f16 fails on the decoder** (raw-number throw). q4f16 stays the WebGPU-first choice (smallest, ~213 MB).
- In v2 the model is loaded lazily (only when the user presses Auto-detect), so boot stays fast and the library view never waits on it.

## Conventions

- Project files in English (code, comments, UI strings — month/year labels included); user communicates in Romanian.
- Search fallback per spec: title+author → title only → fuzzy (no diacritics) → **author-only last resort** (T36); same chain for both providers.
- Preprocessing is canvas-only: resize to max 1024px; grayscale + contrast boost as OCR retry.
- Extraction/scoring knobs: `extractTitleAuthor` (merge threshold 0.3×maxArea; name-like = 2–4 capitalized words excluded from title merge; **T36**: a name-shaped block on top yields the title slot only to a real `rival` — a non-name-like block with real tokens, so stopword lines ("Illustrated") never steal it, and author-first demotion fires only when a rival sits below — this is what makes "Ion / Liviu Rebreanu" find the novel instead of books about the author) and `scoreBook` (0.7·title Jaccard + 0.3·fuzzy author vs first-author segment, sim ≥ 0.5 cutoff; confident ≥ 0.5, ambiguous when the gap < 0.08). OCR retries with the contrast boost when the first pass finds **no author** or < 40 chars (decorative/gold lettering). Tune there when covers misbehave (T8/T36).
- Storage: localStorage key `bibleoteca.books.v1`; covers compressed (≤480px, JPEG ~0.75) before storing — localStorage quota is ~5 MB.
- Grouping: `readOn` → `purchasedOn` → month of `createdAt` (no Unsorted — T16). Dates are `YYYY-MM-DD` strings from `input[type=date]`.
- Search/sort/filters: search is the route `#/search/<q>` — per-keystroke `history.replaceState` (no history spam); `matchesQuery` does AND-token, diacritics-insensitive matching over title/author/year/dates. Book grids sort via `applySort` (default `added-desc` = newest added first, T21); group tiles are newest-first too (current month first, months within a year newest first, older years after). Sort + filter chips persist under a second versioned key `bibleoteca.prefs.v1` (also spelled with `String.fromCharCode` — literals get redacted by the tooling transport).
- Bilingual EN/RO (T22): `STRINGS` dict + `t(key, vars)` + `monthName()`; the language persists in prefs (`lang`), **default Romanian** (T23; `prefs.lang === 'en'` switches back). Dynamic builders call `t()`; static markup carries `data-i18n` / `data-i18n-ph` / `data-i18n-aria` / `data-i18n-alt` attributes refreshed by `applyI18n()` (boot, every `render()`, and language switch). The top-bar language button toggles RO ⇄ EN; `BIBLEOTECA.setLang()` / `lang` getter for testing.
- Icons & palette (T17/T18/T19): every UI icon is a stroke SVG via `icon(name)` (ICONS dict, currentColor) or a hand-built SVG string (logo, empty-state art) — **no emoji in the UI**. Colors are one cool family (T19 — no warm clashes): icy watercolor-blue field `--bg #aecbe6` + SVG-grain, banner blue `--banner #1f6fd0` (group label pills, links, focus), navy `--navy #22384e` (primary buttons, count-pill text), accent blue `--accent #2f7fd6`. T30 kept this theme and only fixed contrast: `--muted` #2e4257 (darker, still blue-family) and ink breadcrumbs. T31 (Instagram finish): group tiles are **white paper cards** (18px radius, hairline border, layered soft shadows — no outline, no tilt) with an **in-card header row** (banner-blue label pill left + white count pill with navy text right); the stats panel is a lightened banner-blue gradient (#33689f → #22456e). Collages = a 6-column subgrid with explicit placement (`collagePlacements`): uniform covers, leftover rows centered (5 books = 3 + centered pair), single book = centered ⅔ feature. Missing covers are generated cloth covers, never dashed pockets.
- Share poster (T24, fonts T30): `buildSharePoster()` draws a 1080px-wide PNG on a canvas (icy field + generated grain, logo/title header in **Fraunces 600**, one row per group — banner-blue label chip + tilted white-bordered covers, `+N` overflow pill, navy stats panel; canvas fonts are **Fraunces/Inter**, awaited via `document.fonts.ready`). `shareLibrary()` sends it via `navigator.share({files})` when available (FB/WhatsApp), else downloads + toast. The filename is unique per share — `shareFileName()` → `Bibleoteca-YYYY-MM-DD_HH-MM-SS.png` — so the browser never prompts to re-download/replace. Covers are data URLs (untainted canvas); remote http(s) covers load with `crossOrigin='anonymous'` and fall back to a flat placeholder on error. (A collage-rotation redesign of the tiles was tried and reverted — the poster keeps that styling.)
- Typography & desktop layout (T25, refined T30/T31): **Fraunces** (display: wordmark, headings, card titles, cover titles) + **Inter** (UI) embedded as local woff2 from `fonts/` — never a CDN. T30: Fraunces runs at **600** with `font-optical-sizing: auto` + slight tracking (700 read as clunky/"din topor"); 800 → 700 for group labels/lang button. Container is 1440px; the book grid runs 2 / 3@600 / 4@1024 / **5@1400** columns. Month/year views render a real heading (`viewHead`) — serif title + book count with the sort control right-aligned; the library view has its own heading. Books without a cover get a **generated cover** (`generatedCover`: **clean book-cloth** — hue deterministic from title/author via `genHue`, deepened cloth gradient (T30) so the white lettering pops, linen texture, spine shading, title-as-hero; T31 removed the double-rule frame, `.gc-orn` diamond and title box — wireframe clutter at collage size); `mockCover` (demo SVG covers) uses the same clean language, **title-only** (font 40/300 ≈ 13% of the cover, survives a 50px thumbnail). Cover titles scale WITH the cover via container query units (`min(1.5rem, 16cqw)` full / `min(.72rem, 15cqw)` mini) so CSS and SVG covers share one title scale at card AND collage size. Demo covers are data URLs persisted in localStorage — `COVER_GEN` (6) stamps them and the boot loop regenerates older generations, so stale installs never keep old covers. Muted ink is WCAG-AA against the icy field (`--muted #2e4257`).
- CZU — expert layer (T26): optional Universal Decimal Classification code per book (`czu`, free text + a datalist of common codes like `821.135.1` / `821.111`). Entered in the add/edit modal; surfaced as a mono spine tag on cards (bottom-left of the cover) and a chip on the book detail; included in `matchesQuery` (searching `821` works) and sortable (`czu-asc` / `czu-desc`). Demo data carries realistic shelf marks.
- Transformers optional (T28): `transformers.js` is imported **lazily** via `loadTransformers()` (dynamic import, cached, retryable; env config inside) — never a static top-level import, so a 404 can't take the module (and the page) down. Cover compression is transformers-free (`readRaster` = `createImageBitmap` with an `<img>` fallback) — the add-book photo flow works with the library missing; only auto-detect degrades (to the "fill by hand" message). Debug: `BIBLEOTECA.tf`, `loadTransformers`, `readRaster`.
- GitHub Pages (T29): the site is served under the subpath `/bibleoteca/` — runtime asset paths must be anchored to the page URL (`new URL('node_modules/onnxruntime-web/dist/', location.href)` for wasmPaths, `new URL('.', location.href).pathname` for `env.localModelPath`), never root-absolute. Verified live: model loads (~7 s) and the full OCR pipeline + Open Library search run there (~21 s inference). Pages sends no COOP/COEP headers → no SharedArrayBuffer → ORT runs its wasm single-threaded (slower, still works).

## Pitfalls

- `env.backends.onnx.wasm.wasmPaths` must be **origin-absolute** (`/node_modules/...`): a relative path resolves against the ort module URL and doubles (`/node_modules/.../node_modules/.../ort-wasm-*.jsep.mjs` → 404).
- `load_image` (= `RawImage.read`) is **async** — always `await` it.
- `RawImage` is not `drawImage`-able — rasterize with `raw.toCanvas()` first.
- `post_process_generation(text, '<OCR_WITH_REGION>', [width, height])` → `{ labels, quad_boxes }`; `quad_boxes[i]` = 8 pixel coords (`(bin+0.5)/1000 × dimension`). `RawImage.size` is `[width, height]` despite the JSDoc.
- `batch_decode(..., { skip_special_tokens: false })`; post-processing strips `<s>`/`</s>` itself.
- Romanian ș/ț (U+0218–021B) have no NFD decomposition — `stripDiacritics()` maps them manually.
- Model load decodes 213–275 MB in-browser on first use; progress is aggregated in `onDownloadProgress`. ONNX files are HTTP-cached (`max-age=3600`).
- Google Books anonymous quota 429s from server IPs (daily limit) — the search chain handles it gracefully (console.warn → next provider/query); it usually works from a residential browser.
- Open Library search is diacritic-strict (q=`Morometi` → 0 hits, q=`Moromeții` → 7) — OCR that drops diacritics can empty the result set; the contrast-boost retry + author-only fallback mitigate it.
- The v1 fallback paths (title-only search, contrast-boost retry, manual entry) are acceptance criteria, not extras — in v2 "manual entry" is the default flow and auto-detect is the enhancement.
- localStorage writes can throw `QuotaExceededError` — compression + a try/catch fallback (keep the book, drop the full-res cover) are mandatory.
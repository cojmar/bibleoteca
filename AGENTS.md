# Bibleoteca

Book Cover Identifier: a front-end single-page app. User photographs/uploads a book cover; the app identifies title, author, year and cover image in the browser (Transformers.js + Florence-2 OCR), metadata from Open Library / Google Books. No backend logic, no API keys — `server.js` is a static file server only.

**Status: v1 working, e2e-verified.** Real-cover test (The Hobbit) → "The Hobbit · J.R.R. Tolkien · 1937 via Open Library". `todo.md` is the spec (it's wrapped in ```` fences — quoted content, not live markdown).

## Run

```bash
npm install          # once — pulls @huggingface/transformers into node_modules
node server.js       # serves http://localhost:3001/  (port arg or PORT env); or: npm start
```

Everything is local at runtime — no CDN: the library comes from `node_modules` via an import map in `index.html`, the model from `models/florence-2-base-ft/` (q4f16 + uint8 ONNX sets), ORT binaries from `node_modules/onnxruntime-web/dist/`.

## Layout

- `index.html` — the whole app (inline CSS + ES module). `?nomodel` skips model load for UI debugging.
- `server.js` — zero-dependency Node static server: MIME map, traversal guard, request log (status/size/ms), COOP + COEP `credentialless` headers (enable SharedArrayBuffer for ORT's threaded WASM without breaking external cover images).
- `models/florence-2-base-ft/` — config/tokenizer files + `onnx/{encoder_model,vision_encoder,decoder_model_merged,embed_tokens}_{q4f16,uint8}.onnx`. `decoder_with_past_*` is never loaded — don't re-add it.
- `package.json` — only dep: `@huggingface/transformers@^3.8.1`.

## Debug

- `window.BIBLEOTECA` — live handle: `model`, `processor`, `photo`, `runOcr`, `extractTitleAuthor`, `findBooks`, `resolveCandidates`, `drawResized`, `enhanceCanvas`, `handleFile`, `analyze`, `manualSearch`.
- The server request log shows every fetch — fastest way to spot a missing/mis-pathed file.
- `node --inspect server.js` for the server; DevTools Sources for the front-end (http-served, no build step).
- Verify inline JS edits: extract the `<script type="module">` block to a temp `.mjs` and `node --check` it. The user tests live behavior in the browser.

## Device/dtype strategy (verified empirically)

- GPU detection = `navigator.gpu.requestAdapter()` — not just `navigator.gpu` (headless exposes the API but a null adapter).
- Chain: WebGPU/q4f16 → WebGPU/uint8 → WASM/uint8.
- Verified on WASM: **uint8 works fully** (all 4 sessions). **int8 fails** — vision encoder needs `ConvInteger`, missing from the wasm EP. **q4f16 fails on the decoder** (raw-number throw). q4f16 stays the WebGPU-first choice (smallest, ~213 MB).

## Conventions

- Project files in English (code, comments, UI strings); user communicates in Romanian.
- Search fallback per spec: title+author → title only → fuzzy (no diacritics); same chain for both providers.
- Preprocessing is canvas-only: resize to max 1024px; grayscale + contrast boost as OCR retry.
- Extraction/scoring knobs: `extractTitleAuthor` (merge threshold 0.3×maxArea; name-like = 2–4 capitalized words excluded from title merge) and `scoreBook` (0.7·title Jaccard + 0.3·fuzzy author vs first-author segment, sim ≥ 0.5 cutoff). Tune there when covers misbehave.

## Pitfalls

- `env.backends.onnx.wasm.wasmPaths` must be **origin-absolute** (`/node_modules/...`): a relative path resolves against the ort module URL and doubles (`/node_modules/.../node_modules/.../ort-wasm-*.jsep.mjs` → 404).
- `load_image` (= `RawImage.read`) is **async** — always `await` it.
- `RawImage` is not `drawImage`-able — rasterize with `raw.toCanvas()` first.
- `post_process_generation(text, '<OCR_WITH_REGION>', [width, height])` → `{ labels, quad_boxes }`; `quad_boxes[i]` = 8 pixel coords (`(bin+0.5)/1000 × dimension`). `RawImage.size` is `[width, height]` despite the JSDoc.
- `batch_decode(..., { skip_special_tokens: false })`; post-processing strips `<s>`/`</s>` itself.
- Romanian ș/ț (U+0218–021B) have no NFD decomposition — `stripDiacritics()` maps them manually.
- Model load decodes 213–275 MB in-browser on first use; progress is aggregated in `onDownloadProgress`. ONNX files are HTTP-cached (`max-age=3600`).
- Fallback paths (title-only search, contrast-boost retry, manual search input) are acceptance criteria, not extras. UI must cover 5 states: model loading, analyzing, confident match, ambiguous match (user picks), failure → manual search.
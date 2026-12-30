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
- Detect WebGPU; fall back to WebGL automatically (Transformers.js handles this)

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
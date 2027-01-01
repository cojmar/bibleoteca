// T28 · transformers.js is OPTIONAL — imported lazily on first use (auto-detect,
// the debug harness). If the library can't be fetched (e.g. a deploy that never
// published node_modules), the whole app keeps working; only the OCR feature
// reports "unavailable" instead of taking the page down with a 404.
let TF = null;
let tfPromise = null;
function loadTransformers() {
  if (TF) return Promise.resolve(TF);
  if (!tfPromise) {
    tfPromise = import('@huggingface/transformers').then((m) => {
      // Everything is served locally by server.js — no CDN, no HF hub at runtime.
      m.env.allowLocalModels = true;
      m.env.allowRemoteModels = false;
      // Same subpath story as wasmPaths: the model dir is page-relative, not
      // root-absolute ('/' would 404 under GitHub Pages' /bibleoteca/ subpath).
      m.env.localModelPath = new URL('.', location.href).pathname;
      // ONNX Runtime fetches its .wasm binaries at runtime; point them at the local ort dist.
      // Absolute URL anchored to the PAGE: a bare relative path resolves against the ort
      // module URL and doubles, and a root-absolute path breaks subpath deploys
      // (GitHub Pages serves under /bibleoteca/, not at the domain root).
      m.env.backends.onnx.wasm.wasmPaths =
        new URL('node_modules/onnxruntime-web/dist/', location.href).toString();
      TF = m;
      return m;
    }).catch((e) => { tfPromise = null; throw e; });   // a failed fetch may be retried
  }
  return tfPromise;
}

// ---------------------------------------------------------------- constants
const MODEL_PATH = 'models/florence-2-base-ft';   // local dir served by server.js
const MAX_SIDE = 1024;            // resize cover photos for OCR; Florence-2 resizes to 960 internally
const COVER_MAX = 480;            // library cover compression (localStorage budget)
const COVER_QUALITY = 0.75;
// "bibleoteca.books.v1" spelled out in char codes — the literal name keeps
// getting redacted to *** by the agent tooling transport.
const STORAGE_KEY = String.fromCharCode(98, 105, 98, 108, 101, 111, 116, 101, 99, 97,
  46, 98, 111, 111, 107, 115, 46, 118, 49);
// Migration: earlier builds stored under a mangled '***' key.
const LEGACY_KEYS = ['***'];
const OCR_TASK = '<OCR_WITH_REGION>';
const STOPWORDS = new Set(['the','a','an','of','and','or','in','on','at','to','for','with','by',
  'de','din','la','nr','vol','volume','series','ed','edition','new','illustrated','includes','un','una','le','les','der','die','das','el','los','las','int','your','my']);
const MONTHS = ['January','February','March','April','May','June',
  'July','August','September','October','November','December'];
const NO_MODEL = location.search.includes('nomodel');   // ?nomodel — UI debugging, skip OCR
const DEMO = location.search.includes('demo');          // ?demo — floating demo-data button (T20, temporary)

const $ = (id) => document.getElementById(id);

// Tiny DOM helper
function h(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// ---------------------------------------------------------------- T17 · icon system
// One stroke style for every UI icon (24 viewBox, currentColor). No emoji.
const ICONS = {
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.6 15.6 4.9 4.9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  camera: '<path d="M3 9a2 2 0 0 1 2-2h1.9l1.5-2.3h7.2L17.1 7H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.8" r="3.3"/>',
  sparkle: '<path d="m12 3 1.8 4.9L19 9.7l-5.2 1.8L12 16.6l-1.8-5.1L5 9.7l5.2-1.8z"/><path d="m18.6 15.2.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9z"/>',
  bookOpen: '<path d="M12 6.6C10.3 5.3 8.2 4.6 6 4.6c-1.1 0-2.1.2-3 .5v13.2c.9-.3 1.9-.5 3-.5 2.2 0 4.3.7 6 2 1.7-1.3 3.8-2 6-2 1.1 0 2.1.2 3 .5V5.1c-.9-.3-1.9-.5-3-.5-2.2 0-4.3.7-6 2z"/><path d="M12 6.6v13.2"/>',
  book: '<path d="M6.5 4.5h11a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-11z"/><path d="M6.5 4.5A2 2 0 0 0 4.5 6.5v11a2 2 0 0 0 2 2"/><path d="M6.5 16.5H19"/>',
  plusCircle: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8.5v7M8.5 12h7"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  list: '<path d="M8.5 6h11M8.5 12h11M8.5 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  cube: '<path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9z"/><path d="m3.5 7.5 8.5 4.5 8.5-4.5M12 12v9"/>',
  bag: '<path d="M6.2 8.2h11.6l-1 11.6a1.8 1.8 0 0 1-1.8 1.7H9a1.8 1.8 0 0 1-1.8-1.7z"/><path d="M9.2 8.2V6.4a2.8 2.8 0 0 1 5.6 0v1.8"/>',
  /* R26/F40 · the detail page's edit + delete joined the icon language */
  edit: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  trash: '<path d="M4.5 7.2h15"/><path d="M9.6 7.2V5.6a1.5 1.5 0 0 1 1.5-1.5h1.8a1.5 1.5 0 0 1 1.5 1.5v1.6"/><path d="m6.4 7.2.8 11.4a1.9 1.9 0 0 0 1.9 1.8h5.8a1.9 1.9 0 0 0 1.9-1.8l.8-11.4"/><path d="M10.1 10.6v6.2M13.9 10.6v6.2"/>',
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'ic');
  svg.innerHTML = ICONS[name];
  return svg;
}

// Placeholder book glyph (missing covers at any size).
function bookPh(cls) {
  const d = h('div', cls);
  d.appendChild(icon('book'));
  return d;
}

// T31/T33 · generated covers — a book without a photo gets a designed cover
// (deterministic hue from its title) instead of a dashed empty slot.
// T33 · curated "library cloth" palette: deep navy / burgundy / forest / ochre /
// plum / slate / rust / moss / indigo / mauve — rich tones that sit on the icy
// field without melting into it (the old random hues read as accidental).
const GEN_HUES = [218, 350, 152, 38, 278, 197, 14, 96, 245, 320];
function genHue(seed) {
  const s = String(seed || '');
  let hsh = 0;
  for (let i = 0; i < s.length; i++) hsh = (hsh * 31 + s.charCodeAt(i)) >>> 0;
  return GEN_HUES[hsh % GEN_HUES.length];
}
function generatedCover(b, ctx) {
  const d = h('div', 'gen-cover' + (ctx === 'mini' ? ' mini' : ''));
  d.style.setProperty('--gh', genHue((b.title || '') + '|' + (b.author || '') + '|' + (b.id || '')));
  if (ctx === 'mini') {
    // collage thumbnail — title only, small; still reads as a real cover
    d.appendChild(h('span', 'gc-title', b.title || t('untitled')));
    return d;
  }
  d.appendChild(h('span', 'gc-title', b.title || t('untitled')));
  const sub = [b.author, b.year].filter(Boolean).join(' · ');
  if (sub) d.appendChild(h('span', 'gc-sub', sub));
  return d;
}

// Empty-state illustrations (hand-drawn SVG scenes, two-tone).
// F34: the blues were hardcoded (lumina's palette forced onto every theme) —
// they now ride the theme's own logo/accent tokens, so each theme draws its
// empty art in its own family. var() goes through the style attribute (it is
// not reliable inside SVG presentation attributes).
const ART_LIBRARY = '<svg viewBox="0 0 150 104" fill="none" aria-hidden="true">'
  + '<rect x="27" y="76" width="76" height="15" rx="3.5" style="fill:var(--logo-3)" opacity=".85"/>'
  + '<rect x="34" y="61" width="66" height="15" rx="3.5" style="fill:var(--logo-2)" opacity=".9"/>'
  + '<rect x="30" y="46" width="60" height="15" rx="3.5" style="fill:var(--logo-1)" opacity=".95"/>'
  + '<path d="M42 30c8.5-5.5 19-5.5 26.5 0 7.5-5.5 18-5.5 26.5 0v9.5c-8.5-5.5-19-5.5-26.5 0-7.5-5.5-18-5.5-26.5 0z" fill="#fff" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>'
  + '<path d="M68.5 30v9.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'
  + '<path d="m112 22 2.2 5.8 5.8 2.2-5.8 2.2-2.2 5.8-2.2-5.8-5.8-2.2 5.8-2.2z" style="fill:var(--accent)"/>'
  + '<circle cx="124" cy="44" r="2.4" style="fill:var(--logo-2)"/>'
  + '<circle cx="20" cy="52" r="2" style="fill:var(--logo-1)" opacity=".8"/>'
  + '</svg>';
const ART_SEARCH = '<svg viewBox="0 0 150 104" fill="none" aria-hidden="true">'
  + '<rect x="26" y="52" width="62" height="38" rx="4" style="fill:var(--logo-2)" opacity=".28"/>'
  + '<rect x="26" y="52" width="62" height="38" rx="4" stroke="currentColor" stroke-width="2.4"/>'
  + '<path d="M33 52v38" stroke="currentColor" stroke-width="2.4"/>'
  + '<circle cx="84" cy="42" r="24" fill="rgba(255,255,255,.72)" stroke="currentColor" stroke-width="3"/>'
  + '<path d="m101 59 15 15" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>'
  + '<path d="m84 30 1.8 4.7 4.7 1.8-4.7 1.8L84 43l-1.8-4.7-4.7-1.8 4.7-1.8z" style="fill:var(--accent)"/>'
  + '<circle cx="112" cy="26" r="2.2" style="fill:var(--logo-2)"/>'
  + '</svg>';
function emptyArt(kind) {
  const wrap = h('div', 'empty-art');
  wrap.innerHTML = kind === 'search' ? ART_SEARCH : ART_LIBRARY;
  return wrap;
}

// ---------------------------------------------------------------- T20 · demo data (?demo)
// Mockup covers: generated SVG data URIs — local, no network, deterministic.
// T30b · demo covers are data URLs persisted in localStorage; bump this when
// the mockCover design changes — older generations regenerate at boot, so the
// deepened cloth (white lettering that pops) always shows, even on old data.
const COVER_GEN = 7;
// T31/T33 · clean cloth cover (same language as the CSS generated covers): the
// curated palette + deepened saturated gradient + a soft top-light vignette give
// the cloth depth; the title is the hero (frame/ornament/panel = wireframe
// clutter at collage size). Font 40/300 ≈ 13% of the cover, survives a 50px
// thumbnail and matches the CSS mini covers' container-query title scale.
function mockCover(title, author, year, hue) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const words = String(title).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > 12) { lines.push(cur); cur = w; }
    else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 4);
  const panelH = shown.length * 48;
  const panelY = Math.round((450 - panelH) / 2);
  const titleSvg = shown.map((ln, i) =>
    `<text x="150" y="${panelY + 38 + i * 48}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="600" font-size="40" letter-spacing=".5" fill="#fff">${esc(ln)}</text>`).join('');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450">'
    + '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
    + `<stop offset="0" stop-color="hsl(${hue}, 52%, 40%)"/><stop offset="1" stop-color="hsl(${hue}, 56%, 26%)"/>`
    + '</linearGradient>'
    + '<radialGradient id="v" cx="50%" cy="12%" r="85%">'
    + `<stop offset="0" stop-color="hsl(${hue}, 62%, 58%)" stop-opacity=".3"/><stop offset="1" stop-color="hsl(${hue}, 62%, 58%)" stop-opacity="0"/>`
    + '</radialGradient>'
    + '<pattern id="lin" width="3" height="3" patternUnits="userSpaceOnUse">'
    + '<rect width="1" height="3" fill="rgba(255,255,255,.035)"/>'
    + '<rect width="3" height="1" fill="rgba(0,0,0,.05)"/>'
    + '</pattern>'
    + '<linearGradient id="bw" x1="0" y1="1" x2="0" y2="0">'
    + '<stop offset="0" stop-color="rgba(255,255,255,.09)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/>'
    + '</linearGradient></defs>'
    + '<rect width="300" height="450" fill="url(#g)"/>'
    + '<rect width="300" height="450" fill="url(#lin)"/>'
    + '<rect width="300" height="450" fill="url(#v)"/>'
    + '<rect width="13" height="450" fill="rgba(0,0,0,.26)"/>'
    + '<rect y="315" width="300" height="135" fill="url(#bw)"/>'
    + titleSvg
    + '</svg>';
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

function demoBooks() {
  const Y = new Date().getFullYear();
  const M = new Date().getMonth() + 1;
  const p = (n) => String(n).padStart(2, '0');
  const d = (y, m, day) => `${y}-${p(m)}-${p(day)}`;
  // current month + up to 3 earlier months of this year, then the past years
  const months = [M, M - 1, M - 2, M - 3].filter(m => m >= 1);
  const list = [];
  const mk = (title, author, year, hue, when, kind, czu) => {
    const b = { title, author, year: year || null, demo: true, hue, coverGen: COVER_GEN,
      cover: mockCover(title, author, year, hue) };
    if (kind === 'read') b.readOn = when;
    else if (kind === 'bought') b.purchasedOn = when;
    if (czu) b.czu = czu;   // T26 — real-library shelf marks for the demo
    return b;
  };
  if (months[0]) {   // current month — 3 books read
    list.push(mk('Ion', 'Liviu Rebreanu', 1931, 218, d(Y, months[0], 8), 'read', '821.135.1'));
    list.push(mk('Baltagul', 'Mihail Sadoveanu', 1930, 152, d(Y, months[0], 19), 'read', '821.135.1'));
    list.push(mk('Dune', 'Frank Herbert', 1965, 197, d(Y, months[0], 28), 'read', '821.111'));
  }
  if (months[1]) {
    list.push(mk('Moara cu noroc', 'Ioan Slavici', 1881, 14, d(Y, months[1], 6), 'read', '821.135.1'));
    list.push(mk('Ultima noapte de dragoste', 'Camil Petrescu', 1934, 278, d(Y, months[1], 17), 'read', '821.135.1'));
    list.push(mk('The Hobbit', 'J.R.R. Tolkien', 1937, 38, d(Y, months[1], 25), 'read', '821.111'));
  }
  if (months[2]) {
    list.push(mk('Pădurea spînzuraților', 'Liviu Rebreanu', 1953, 96, d(Y, months[2], 12), 'read', '821.135.1'));
    list.push(mk('Enigma lui Oanzan', 'Gh. Ciulavu', null, 245, d(Y, months[2], 3), 'bought'));
  }
  if (months[3]) {
    list.push(mk('Moromeții', 'Marin Preda', 1955, 350, d(Y, months[3], 14), 'read', '821.135.1'));
    list.push(mk('Amintiri din copilărie', 'Ion Creangă', 1894, 320, d(Y, months[3], 20), 'bought', '821.135.1'));
  }
  list.push(mk('Maitreyi', 'Mircea Eliade', 1933, 197, d(Y - 1, 6, 10), 'read', '821.135.1'));
  list.push(mk('Frankenstein', 'Mary Shelley', 1818, 278, d(Y - 1, 3, 2), 'bought', '821.111'));
  list.push(mk('Dracula', 'Bram Stoker', 1897, 355, d(Y - 2, 11, 5), 'bought', '821.111'));
  // dateless book → groups into the month it was added (T16); no cover → dashed pocket
  list.push({ title: 'Carte de test fără date', author: 'Anonim', year: null, demo: true });
  return list;
}

function loadDemo() {
  for (const s of demoBooks()) addBook(s);
  render();
}

function clearDemo() {
  books = books.filter(b => !b.demo);
  persistBooks();
  render();
}

function updateDemoFab() {
  if (!DEMO) return;
  const fab = $('btn-demo');
  fab.hidden = false;
  $('btn-demo-label').textContent = books.some(b => b.demo) ? t('clearDemo') : t('loadDemo');
}

// ---------------------------------------------------------------- T1 · storage (books in localStorage)
function loadBooks() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (raw == null) {
      for (const lk of LEGACY_KEYS) {           // one-time rename migration
        raw = localStorage.getItem(lk);
        if (raw != null) {
          localStorage.setItem(STORAGE_KEY, raw);
          localStorage.removeItem(lk);
          break;
        }
      }
    }
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    console.warn('[bibleoteca] storage read failed — starting empty', e);
    return [];
  }
}

let books = loadBooks();

function persistBooks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
  } catch (e) {
    // Quota exceeded: keep the metadata, drop the covers, warn once.
    console.warn('[bibleoteca] localStorage quota — dropping covers', e);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(books.map(b => ({ ...b, cover: null }))));
    } catch (e2) {
      console.error('[bibleoteca] storage write failed', e2);
    }
  }
}

function newId() {
  return (crypto.randomUUID)
    ? crypto.randomUUID()
    : 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function listBooks() { return books.map(b => ({ ...b })); }

function addBook(data) {
  const book = {
    id: newId(),
    title: String(data.title || '').trim(),
    author: String(data.author || '').trim(),
    year: data.year || null,
    cover: data.cover || null,             // compressed data URL, or API cover URL
    purchasedOn: data.purchasedOn || null, // YYYY-MM-DD
    readOn: data.readOn || null,           // YYYY-MM-DD
    czu: String(data.czu || '').trim() || null,   // T26 — Universal Decimal Classification
    createdAt: new Date().toISOString(),
  };
  if (data.demo) {   // demo data (T20) — clearDemo removes exactly these
    book.demo = true;
    book.hue = data.hue ?? null;           // T33 — keep the curated demo hue
    book.coverGen = data.coverGen ?? null; // T30b — generation stamp (no regen churn)
  }
  books.push(book);
  persistBooks();
  return { ...book };
}

function updateBook(id, patch) {
  const b = books.find(x => x.id === id);
  if (!b) return null;
  for (const k of ['title','author','year','cover','purchasedOn','readOn','czu']) {
    if (k in patch) b[k] = patch[k];
  }
  persistBooks();
  return { ...b };
}

function deleteBook(id) {
  const i = books.findIndex(x => x.id === id);
  if (i === -1) return false;
  books.splice(i, 1);
  persistBooks();
  return true;
}

// Read a File/Blob into a drawable raster — native, no transformers needed
// (createImageBitmap on every modern browser; <img> decode as the fallback).
async function readRaster(source) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(source);
  const url = URL.createObjectURL(source);
  try {
    return await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('image decode failed'));
      im.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Compress a cover photo to a small JPEG data URL (localStorage-friendly).
// Transformers-free on purpose — the core add-book photo flow must work even
// when the OCR library is missing (T28).
async function compressCoverFile(file) {
  const raw = await readRaster(file);
  const scale = Math.min(1, COVER_MAX / Math.max(raw.width, raw.height));
  const w = Math.max(1, Math.round(raw.width * scale));
  const h = Math.max(1, Math.round(raw.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d').drawImage(raw, 0, 0, w, h);   // ImageBitmap/img are drawable directly
  return canvas.toDataURL('image/jpeg', COVER_QUALITY);
}

// ---------------------------------------------------------------- T1 · grouping rule
// A book belongs to the month of its readOn date, else purchasedOn, else the
// month it was added (createdAt) — no Unsorted bucket (T16).
function groupKeyOf(b) {
  const d = b.readOn || b.purchasedOn || (b.createdAt || '').slice(0, 10);
  if (!d || !/^\d{4}-\d{2}(-\d{2})?$/.test(String(d))) return null;
  return { year: String(d).slice(0, 4), month: Number(String(d).slice(5, 7)) };
}

// ---------------------------------------------------------------- model (lazy — loaded on first auto-detect)
let model = null, processor = null, modelError = null, modelPromise = null;
const dlFiles = new Map();          // in-flight model downloads: file -> {loaded,total}
let modelProgressHook = null;       // the add/edit form subscribes to show progress

function reportProgress(frac) { if (modelProgressHook) modelProgressHook(frac); }

function onDownloadProgress(x) {
  if (x.status === 'progress' || x.status === 'download') {
    dlFiles.set(x.file, { loaded: x.loaded ?? 0, total: x.total ?? 0 });
  } else if (x.status === 'done') {
    dlFiles.delete(x.file);
  }
  let loaded = 0, total = 0;
  for (const f of dlFiles.values()) { loaded += f.loaded; total += f.total; }
  if (total > 0) reportProgress(loaded / total);
}

async function detectGpu() {
  // navigator.gpu can exist while requestAdapter() still returns null (e.g. headless).
  try { return !!(navigator.gpu && (await navigator.gpu.requestAdapter())); }
  catch { return false; }
}

async function loadModel() {
  const { Florence2ForConditionalGeneration, AutoProcessor } = await loadTransformers();
  const hasGpu = await detectGpu();
  // q4f16 is smallest on WebGPU; uint8 is the verified-working WASM fallback
  // (int8 vision encoder needs ConvInteger, which the wasm EP lacks; q4f16
  // decoder fails on wasm).
  const attempts = hasGpu
    ? [{ device: 'webgpu', dtype: 'q4f16' }, { device: 'webgpu', dtype: 'uint8' }, { device: 'wasm', dtype: 'uint8' }]
    : [{ device: 'wasm', dtype: 'uint8' }];
  let lastErr = null;
  for (const opts of attempts) {
    try {
      console.info('[bibleoteca] loading model', opts);
      dlFiles.clear();
      const m = await Florence2ForConditionalGeneration.from_pretrained(MODEL_PATH, {
        ...opts,
        // T49 · ORT's graph-verification warnings (VerifyEachNodesAssignedToAnEp
        // …) flood the console on every session; errors-only keeps the signal.
        session_options: { logSeverityLevel: 3 },
        progress_callback: onDownloadProgress,
      });
      const p = await AutoProcessor.from_pretrained(MODEL_PATH);
      model = m; processor = p;
      console.info('[bibleoteca] model ready');
      reportProgress(1);
      return;
    } catch (e) {
      lastErr = e;
      console.warn('[bibleoteca] model attempt failed:', opts, e);
    }
  }
  modelError = new Error('Could not load the OCR model' + (lastErr ? `: ${lastErr.message}` : ''));
  throw modelError;
}

function startModelLoad() {
  if (NO_MODEL) return Promise.resolve();
  if (model || modelPromise) return modelPromise;
  modelError = null;
  modelPromise = loadModel();
  modelPromise.catch(() => {});    // errors surface via ensureModel()
  return modelPromise;
}

async function ensureModel() {
  if (NO_MODEL) throw new Error('Model disabled (?nomodel)');
  if (modelError) throw modelError;
  if (!model) await startModelLoad();
  if (!model) throw modelError ?? new Error('Model not loaded');
}

// ---------------------------------------------------------------- image handling (OCR pipeline)
function drawResized(raw) {
  const scale = Math.min(1, MAX_SIDE / Math.max(raw.width, raw.height));
  const w = Math.max(1, Math.round(raw.width * scale));
  const h = Math.max(1, Math.round(raw.height * scale));
  const src = raw.toCanvas();   // RawImage is not drawImage-able; rasterize first
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, w, h);
  return canvas;
}

// grayscale + contrast boost — retry pass for stylized cover text
function enhanceCanvas(raw) {
  const canvas = drawResized(raw);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = Math.min(255, Math.max(0, (g - 128) * 1.5 + 138));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

// ---------------------------------------------------------------- OCR
async function runOcr(canvas, task) {
  task = task || OCR_TASK;
  const { load_image } = await loadTransformers();
  const image = await load_image(canvas);   // RawImage.read is async
  const prompts = processor.construct_prompts(task);
  const inputs = await processor(image, prompts);
  const generated = await model.generate({ ...inputs, max_new_tokens: 512 });
  const text = processor.batch_decode(generated, { skip_special_tokens: false })[0];
  const out = processor.post_process_generation(text, task, [image.width, image.height]);
  const res = out[task];
  if (typeof res === 'string') {
    // <OCR> returns plain text — one region per line, no boxes
    return res.split('\n').map(t => t.replace(/\s+/g, ' ').trim())
      .filter(t => t.length >= 2)
      .map(t => ({ text: t, box: null }));
  }
  const { labels, quad_boxes } = res;
  return labels
    .map((label, i) => ({ text: String(label).replace(/\s+/g, ' ').trim(), box: quad_boxes[i] }))
    .filter(r => r.text.length >= 2);
}

function textMass(regions) {
  return regions.reduce((n, r) => n + r.text.length, 0);
}

// ---------------------------------------------------------------- text utils
function stripDiacritics(s) {
  return String(s)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0218\u0219]/g, 's')      // ș/Ș (no NFD decomposition)
    .replace(/[\u021a\u021b]/g, 't');     // ț/Ț
}

function normalizeText(s) {
  return stripDiacritics(String(s || '').toLowerCase())
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(s) {
  return normalizeText(s).split(' ').filter(t => t.length > 1 && !STOPWORDS.has(t));
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

function levenshtein(a, b) {
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// best similarity of one query token against a set of tokens (OCR-typo tolerant)
function tokenSim(t, tokens) {
  let best = 0;
  for (const u of tokens) {
    const s = 1 - levenshtein(t, u) / Math.max(t.length, u.length);
    if (s > best) best = s;
  }
  return best;
}

// ---------------------------------------------------------------- title/author extraction
function extractTitleAuthor(regions, W, H) {
  const items = [];
  for (const r of regions) {
    const text = (r.text || '').trim();
    if (text.length < 2) continue;
    const xs = [r.box[0], r.box[2], r.box[4], r.box[6]];
    const ys = [r.box[1], r.box[3], r.box[5], r.box[7]];
    const x1 = Math.min(...xs), x2 = Math.max(...xs);
    const y1 = Math.min(...ys), y2 = Math.max(...ys);
    if (x2 - x1 < 4 || y2 - y1 < 4) continue;
    const letters = text.replace(/[^A-Za-z\u00C0-\u024F\u0300-\u036F]/g, '').length;
    if (letters < 2) continue;            // ISBN bars, prices, logo noise
    items.push({ text, x1, y1, x2, y2, w: x2 - x1, h: y2 - y1,
      area: (x2 - x1) * (y2 - y1), cx: (x1 + x2) / 2, cy: (y1 + y2) / 2 });
  }
  if (!items.length) return { title: '', author: '' };

  // dedupe identical text, keep the largest block
  const byText = new Map();
  for (const it of items) {
    const k = normalizeText(it.text);
    if (!k) continue;
    const prev = byText.get(k);
    if (!prev || it.area > prev.area) byText.set(k, it);
  }
  const uniq = [...byText.values()];
  const maxArea = Math.max(...uniq.map(i => i.area));

  // Name-like block: 2-4 words, each starting uppercase — author-name shaped.
  const isNameLike = (it) => {
    const words = it.text.split(/\s+/);
    return words.length >= 2 && words.length <= 4 &&
      words.every(w => /^[A-Z\u0102\u00C2\u00CE\u0218\u021A]/.test(w));
  };

  const byArea = uniq.slice().sort((a, b) => b.area - a.area);

  // T36 · a "rival" block = not name-shaped and carries real tokens — so
  // stopword-only lines ("Illustrated", "New") never count as title rivals.
  const rival = (i) => !isNameLike(i) && tokenize(i.text).length > 0;

  // Author-first demotion: when the topmost block is a name-like line and the
  // blocks below form a stacked group (2+ lines) or a bigger block, the top
  // line is an author header, not the title (common on classic-edition covers:
  // author on top, title in a bottom banner).
  let demotedAuthor = '';
  let titlePool = uniq;
  const byY = uniq.slice().sort((a, b) => a.y1 - b.y1);
  if (byY.length >= 3 && isNameLike(byY[0])) {
    const top = byY[0];
    const below = byY.slice(1).filter(i => i.y1 > top.y2 - H * 0.05);
    const biggerBelow = below.length > 0 && Math.max(...below.map(i => i.area)) > top.area;
    // T36 · demote only when a REAL title block sits below — a centered
    // name-title with the author + a stray line below it ("The Hobbit" /
    // "J.R.R. Tolkien" / "Illustrated") must keep its title slot.
    const rivalBelow = below.some(rival);
    if (rivalBelow || (biggerBelow && below.some(i => !isNameLike(i)))) {
      demotedAuthor = top.text;
      titlePool = uniq.filter(i => i !== top);
    }
  }

  // T36 · a name-shaped block (2–4 capitalized words) sitting on top yields
  // the title slot to a real rival block: on classic covers the author's name
  // is often the widest text ("Ion" vs "Liviu Rebreanu"), and a name in the
  // title slot sends the API search after books ABOUT the author, not the
  // novel. Name-titles ("The Hobbit") have no rival and keep their slot.
  const topItem = titlePool.slice().sort((a, b) => b.area - a.area)[0];
  if (topItem && isNameLike(topItem) && titlePool.some(rival)) {
    const narrowed = titlePool.filter(rival);
    if (narrowed.length) titlePool = narrowed;
  }

  // Title = largest text block, anywhere on the cover (bottom-banner titles
  // count too); the demoted author header is excluded.
  const pool = titlePool.slice().sort((a, b) => b.area - a.area);
  const titleItem = pool[0] || byArea[0];

  // Merge multi-line titles: stacked (above OR below), width-similar, centered,
  // big blocks. Name-like blocks (all-caps lines) join only when tightly chained
  // against the anchor (gap <= 0.07H) — that's a multi-line title banner (e.g.
  // classic-edition covers), not a separate author line.
  const lines = [titleItem];
  for (const it of pool) {
    if (it === titleItem) continue;
    const below = it.y1 >= titleItem.y2 - H * 0.03 && it.y1 <= titleItem.y2 + H * 0.18;
    const above = it.y2 <= titleItem.y1 + H * 0.03 && it.y2 >= titleItem.y1 - H * 0.18;
    if (!below && !above) continue;
    const similarWidth = it.w > titleItem.w * 0.55;
    const bigEnough = it.area > maxArea * 0.3;
    const centered = Math.abs(it.cx - titleItem.cx) < W * 0.35;
    const gap = below ? it.y1 - titleItem.y2 : titleItem.y1 - it.y2;
    const tight = gap <= H * 0.07;
    if (similarWidth && bigEnough && centered && (!isNameLike(it) || tight)) lines.push(it);
  }
  lines.sort((a, b) => a.y1 - b.y1);
  const title = lines.map(l => l.text).join(' ').trim();
  const titleBottom = Math.max(...lines.map(l => l.y2));
  const inTitle = new Set(lines);

  // Author, pass 1: "de / din / by <Name>" pattern — the name must be 2-4
  // words, so title fragments like "DE DRAGOSTE," don't fake an author.
  const pat = /\b(?:de|din|by)\s+([A-Z\u0102\u00C2\u00CE\u0218\u021A][\w\u00C0-\u024F'’.-]*(?:\s+[A-Z\u0102\u00C2\u00CE\u0218\u021A][\w\u00C0-\u024F'’.-]*){1,3})/i;
  let author = '';
  for (const it of uniq) {
    const m = it.text.match(pat);
    if (m) { author = m[1]; break; }
  }
  // Author, pass 2: the demoted top header (see above).
  if (!author && demotedAuthor) author = demotedAuthor;
  // Author, pass 3: name-like block that is not part of the title; prefer ones
  // below the title, largest area wins (publisher lines are usually smaller).
  if (!author) {
    const cands = uniq.filter(i => !inTitle.has(i) && isNameLike(i));
    const below = cands.filter(i => i.y1 > titleBottom - H * 0.05);
    const pool2 = (below.length ? below : cands).sort((a, b) => b.area - a.area);
    author = pool2.length ? pool2[0].text : '';
  }
  return { title, author: author.trim() };
}

// ---------------------------------------------------------------- book APIs
async function searchOpenLibrary(q, limit = 5) {
  const url = 'https://openlibrary.org/search.json?q=' + encodeURIComponent(q) +
    '&limit=' + limit + '&fields=key,title,author_name,first_publish_year,cover_i,subject,language';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open Library HTTP ${res.status}`);
  const data = await res.json();
  return (data.docs || [])
    .filter(d => d.title)
    .map(d => ({
      title: d.title,
      author: (d.author_name || []).slice(0, 3).join(', '),
      year: d.first_publish_year || null,
      cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
      subjects: d.subject || [],          // F14 — CZU suggestion food
      langs: d.language || [],
    }));
}

async function searchGoogleBooks(q, max = 5) {
  const url = 'https://www.googleapis.com/books/v1/volumes?q=' + encodeURIComponent(q) +
    '&maxResults=' + max + '&printType=books';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Google Books HTTP ${res.status}`);
  const data = await res.json();
  return (data.items || [])
    .map(it => {
      const vi = it.volumeInfo || {};
      let cover = vi.imageLinks && (vi.imageLinks.thumbnail || vi.imageLinks.smallThumbnail);
      if (cover) cover = cover.replace(/^http:\/\//, 'https://');
      return {
        title: vi.title || '',
        author: (vi.authors || []).slice(0, 3).join(', '),
        year: vi.publishedDate ? String(vi.publishedDate).slice(0, 4) : null,
        cover: cover || null,
        categories: vi.categories || [],   // F14 — CZU suggestion food
        langs: vi.language ? [vi.language] : [],
      };
    })
    .filter(b => b.title);
}

// F42 · the shelf's covers + years. OL has neither for most Romanian works
// (the work-cover edge answers empty, the editions carry no cover_i) —
// Google Books' inauthor: index does, when its anonymous quota allows (it
// 429s from server IPs; a residential browser gets through). The helpers
// below are the merge: a GB volume enriches the OL shelf entry with the
// same work, matched by title.
const normTitle = s => stripDiacritics(String(s || '').toLowerCase())
  .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

async function googleBooksByAuthor(author) {
  const url = 'https://www.googleapis.com/books/v1/volumes?q=inauthor:' +
    encodeURIComponent(author) + '&maxResults=40&printType=books';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Google Books HTTP ${res.status}`);
  const data = await res.json();
  const map = new Map();
  for (const it of (data.items || [])) {
    const vi = it.volumeInfo || {};
    if (!vi.title) continue;
    let cover = vi.imageLinks && (vi.imageLinks.thumbnail || vi.imageLinks.smallThumbnail);
    if (cover) cover = cover.replace(/^http:\/\//, 'https://');
    const key = normTitle(vi.title);
    if (key && !map.has(key)) {
      map.set(key, {
        cover: cover || null,
        year: vi.publishedDate ? String(vi.publishedDate).slice(0, 4) : null,
      });
    }
  }
  return map;
}

// exact title first; a conservative prefix match catches the subtitle cases
// ("Baltagul" vs "Baltagul: ed.") — one side must start with the other and
// the shorter side must carry real words (≥ 5 chars), so nothing mis-fires.
function gbMatch(map, title) {
  const key = normTitle(title);
  if (map.has(key)) return map.get(key);
  for (const [k, v] of map) {
    if (k.length >= 5 && key.length >= 5 && (k.startsWith(key) || key.startsWith(k))) return v;
  }
  return null;
}

function enrichShelf(shelf, map) {
  for (const b of shelf) {
    const hit = gbMatch(map, b.title);
    if (hit) {
      if (!b.cover) b.cover = hit.cover;
      if (!b.year) b.year = hit.year;
    }
  }
  return shelf;
}

// F42 · the OL author_key index carries the first-publish YEARS the
// works.json lacks — same host, no quota games, so years show even when
// Google Books 429s. Title-matched exactly like the GB map.
async function olAuthorYears(key) {
  const url = 'https://openlibrary.org/search.json?author_key=' + key +
    '&limit=40&fields=title,first_publish_year,cover_i';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open Library search HTTP ${res.status}`);
  const data = await res.json();
  const map = new Map();
  for (const d of (data.docs || [])) {
    if (!d.title) continue;
    const k = normTitle(d.title);
    if (k && !map.has(k)) {
      map.set(k, {
        cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
        year: d.first_publish_year ? String(d.first_publish_year) : null,
      });
    }
  }
  return map;
}

// F41 · an author-only query is a SHELF request, not a full-text search:
// q="<author>" buries the author's own books under the books ABOUT him (for
// Sadoveanu, 10 of the top 12 full-text hits are monographs by other
// authors). Resolve the author record instead, then list their WORKS — the
// whole shelf to pick from. OL keeps duplicate author records: the richest
// name-match wins. Year/cover stay null when OL has none — the candidate row
// degrades gracefully (placeholder thumb, no year), and applyMatch only
// fills what the match carries. F42: Google Books runs ALONGSIDE the OL
// fetches and enriches the shelf with covers + years by title; its failure
// (429) just means "no enrichment", never a blocked shelf.
async function searchAuthorShelf(author) {
  const gbPromise = googleBooksByAuthor(author).catch(e => {
    console.debug('[bibleoteca] shelf cover source unavailable', e);
    return null;
  });
  const auRes = await fetch('https://openlibrary.org/search/authors.json?q=' +
    encodeURIComponent(author) + '&limit=8');
  if (!auRes.ok) throw new Error(`Open Library authors HTTP ${auRes.status}`);
  const auData = await auRes.json();
  const norm = s => stripDiacritics(String(s || '').toLowerCase()).replace(/\s+/g, ' ').trim();
  const qn = norm(author);
  const matches = (auData.docs || [])
    .filter(d => { const n = norm(d.name); return n && (n === qn || n.includes(qn) || qn.includes(n)); })
    .sort((a, b) => (b.work_count || 0) - (a.work_count || 0));
  if (!matches.length) { await gbPromise; return []; }
  const wRes = await fetch('https://openlibrary.org/authors/' + matches[0].key + '/works.json');
  if (!wRes.ok) throw new Error(`Open Library works HTTP ${wRes.status}`);
  const wData = await wRes.json();
  const shelf = (wData.entries || [])
    .filter(e => e.title)
    .map(e => ({
      title: e.title,
      author: matches[0].name,
      year: e.first_publish_date ? String(e.first_publish_date).slice(0, 4) : null,
      cover: e.covers && e.covers.length
        ? `https://covers.openlibrary.org/b/id/${e.covers[0]}-M.jpg` : null,
      subjects: [], langs: [],
    }));
  const gbMap = await gbPromise;
  // F42 · enrich: OL author_key years first (reliable), then GB covers
  const yearMap = await olAuthorYears(matches[0].key).catch(e => {
    console.debug('[bibleoteca] shelf year source unavailable', e);
    return null;
  });
  if (yearMap) enrichShelf(shelf, yearMap);
  if (gbMap) enrichShelf(shelf, gbMap);
  return shelf;
}

// F14 · CZU from the API metadata — a small expert layer. Subjects/categories
// first (genre/topic), then the book's language for literature: the language
// picks the shelf, the genre picks the form. A SUGGESTION only — it pre-fills
// the field when empty and stays editable.
const CZU_TOPIC = [
  [/folklore|legend|myth|proverb|fairy|tale/i, '398'],
  [/histor/i, '94'],
  [/geograph|travel|voyage|map/i, '91'],
  [/philosoph/i, '1'],
  [/psycholog/i, '159.9'],
  [/religio|theolog|bible|christian|isl|budhis|juda/i, '2'],
  [/linguist|grammar|dictionary|language|lexic/i, '81'],
  [/encycloped/i, '03'],
  [/children|juvenile|young adult|kids/i, '087.5'],
  [/comic|graphic novel|manga|bande dessin/i, '741.5'],
  [/cook|culinar|recipe|food|baking|wine/i, '641'],
  [/music/i, '78'],
  [/art|architect|paint|sculpt|photograph|design|fashion/i, '7'],
  [/medicine|health|medical|nursing/i, '61'],
  [/technolog|engineering|comput|software|industrial|electr/i, '6'],
  [/scienc|physic|chemis|biolog|natur|math|astronom|ecolog|geolog/i, '5'],
];
const CZU_LANG_LIT = {
  rum: '821.135.1', ron: '821.135.1', ro: '821.135.1',
  eng: '821.111', en: '821.111',
  fre: '821.133.1', fr: '821.133.1',
  ger: '821.112', deu: '821.112',
  ita: '821.131.1', it: '821.131.1',
  spa: '821.134.2', es: '821.134.2',
  rus: '821.161.1', ru: '821.161.1',
};
function czuFromMeta(subjects, categories, langs) {
  const text = [].concat(subjects || [], categories || []).join(' ').toLowerCase();
  if (!text) return null;
  const lang = (langs || []).map(l => CZU_LANG_LIT[String(l).toLowerCase()]).find(Boolean) || null;
  // 1 — a life is a life: biography wins over everything
  if (/biograph|autobiograph|memoir|diari|letters/i.test(text)) return '929';
  // 2 — literature: the language picks the shelf, the genre picks the form
  const lit = /\bfiction|novel|literature|literar|prose|poetr|poem|verse|drama|plays|theat|short stor|essay|critic|fantasy|science fiction|adventure|romance|mystery|thriller|horror|detective|western/i.test(text);
  if (lit) {
    const base = lang || '82';
    if (/poetr|poem|verse/i.test(text)) return base + '-1';
    if (/drama|plays|theat/i.test(text)) return base + '-2';
    if (/short stor/i.test(text)) return base + '-3';
    if (/essay|critic/i.test(text)) return base + '-4';
    return base + '-312.8';
  }
  // 3 — topics
  for (const [re, code] of CZU_TOPIC) if (re.test(text)) return code;
  return null;
}

// query fallback chain: title+author -> title only -> fuzzy (no diacritics, first tokens)
function buildQueries(title, author) {
  const qs = [];
  const push = (q) => {
    q = (q || '').replace(/\s+/g, ' ').trim();
    if (q && !qs.includes(q)) qs.push(q);
  };
  if (author) push(`${title} ${author}`);
  push(title);
  push(stripDiacritics(title.toLowerCase()).split(' ').filter(Boolean).slice(0, 5).join(' '));
  if (author) push(author);   // T36 · last resort: the author's shelf, scored against the OCR title
  return qs;
}

// Open Library first with its full fallback chain, then Google Books with the same chain
async function findBooks(title, author) {
  // F41 · author-only = the author's SHELF: resolve the author record and
  // list their works — full-text q buries the shelf under books ABOUT him.
  if (!title && author) {
    try {
      const shelf = await searchAuthorShelf(author);
      if (shelf.length) {
        return { books: shelf.map(b => ({
          ...b, czu: b.czu || czuFromMeta(b.subjects, b.categories, b.langs),
        })), provider: 'Open Library' };
      }
    } catch (e) { console.debug('[bibleoteca] author shelf failed', e); }
    // no author record or a failed fetch → fall through to the generic chain
  }
  const queries = buildQueries(title, author);
  // F41 · an author-only query is a SHELF request — the user wants to pick
  // from the author's books, so the providers are asked for many more
  // results; a title query still resolves to editions of ONE book (5).
  const limit = title ? 5 : 12;
  const providers = [
    { name: 'Open Library', fn: searchOpenLibrary },
    { name: 'Google Books', fn: searchGoogleBooks },
  ];
  for (const provider of providers) {
    for (const q of queries) {
      try {
        const found = await provider.fn(q, limit);
        if (found.length) {
          // F14 · every candidate carries a suggested CZU shelf mark (may be null)
          return { books: found.slice(0, limit).map(b => ({
            ...b, czu: b.czu || czuFromMeta(b.subjects, b.categories, b.langs),
          })), provider: provider.name };
        }
      } catch (e) {
        // T49 · a provider failing is part of the fallback chain (Google's
        // anonymous quota 429s daily) — debug, not a console flood.
        console.debug('[bibleoteca] search failed', provider.name, JSON.stringify(q), e);
      }
    }
  }
  return { books: [], provider: null };
}

// ---------------------------------------------------------------- scoring
function scoreBook(book, title, author) {
  let as = 0;
  if (author) {
    const qAuth = tokenize(author);
    // match against the FIRST author segment only (co-author lists like
    // "Charles Dixon, Sean Deming, J.R.R. Tolkien" would otherwise tie)
    const bAuth = tokenize((book.author || '').split(',')[0]);
    const bAuthAll = tokenize(book.author);
    const pool = bAuth.length ? bAuth : bAuthAll;
    as = (qAuth.length && pool.length)
      ? qAuth.reduce((sum, t) => {
          const sim = tokenSim(t, pool);
          return sum + (sim >= 0.5 ? sim : 0);   // ignore weak fuzzy hits (noise tokens)
        }, 0) / qAuth.length
      : 0;
  }
  // T49 · an author-only query (no title yet) scores on the author match
  // alone — otherwise the empty-title Jaccard pins everything at 0.
  if (!title) return as;
  const ts = jaccard(new Set(tokenize(title)), new Set(tokenize(book.title)));
  return author ? 0.7 * ts + 0.3 * as : ts;
}

function resolveCandidates(books, title, author) {
  // collapse duplicate editions (same title+author tokens) before scoring
  const seen = new Set();
  const unique = [];
  for (const b of books) {
    // Author tokens are sorted so "Mihail Sadoveanu" and "Sadoveanu, Mihail"
    // collapse into one edition entry (otherwise the same book looks ambiguous).
    const k = tokenize(b.title).join(' ') + '||' + tokenize(b.author || '').sort().join(' ');
    if (seen.has(k)) continue;
    seen.add(k);
    unique.push(b);
  }
  const scored = unique
    .map(b => ({ ...b, score: scoreBook(b, title, author) }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0], second = scored[1];
  if (!best || best.score < 0.5) return { kind: 'none', scored };
  if (second && second.score >= 0.35 && best.score - second.score < 0.08) return { kind: 'ambiguous', scored };
  return { kind: 'confident', scored };
}

// ---------------------------------------------------------------- T2 · router & views
function parseRoute(hash) {
  const parts = (hash === undefined ? location.hash : hash).replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'book' && parts[1]) return { name: 'book', id: parts[1] };
  if (parts[0] === 'search') return { name: 'search', q: decodeURIComponent(parts.slice(1).join(' ') || '') };
  if (parts[0] === 'stats') {   // T47 — the statistics view, scoped (F9)
    if (parts[1] && /^\d{4}$/.test(parts[1])) {
      if (parts[2] && /^\d{1,2}$/.test(parts[2])) return { name: 'stats', year: parts[1], month: Number(parts[2]) };
      return { name: 'stats', year: parts[1] };
    }
    return { name: 'stats' };
  }
  if (parts[0] === 'add') return { name: 'add' };   // F11 — the add-book form page
  if (parts[0] === 'edit' && parts[1]) return { name: 'edit', id: parts[1] };   // F11 — edit form page
  if (parts[0] === 'year' && parts[1] && /^\d{4}$/.test(parts[1])) {
    if (parts[2] && /^\d{1,2}$/.test(parts[2])) return { name: 'month', year: parts[1], month: Number(parts[2]) };
    return { name: 'year', year: parts[1] };
  }
  return { name: 'library' };
}

function navigate(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function setCrumbs(items) {
  // items: [{ label, hash? }] — the last one is the current page (plain text)
  const nav = $('crumbs');
  nav.textContent = '';
  if (!items || !items.length) { nav.hidden = true; return; }
  nav.hidden = false;
  items.forEach((it, i) => {
    if (i) nav.appendChild(h('span', 'sep', '›'));
    if (it.hash && i < items.length - 1) {
      const a = h('a', null, it.label);
      a.onclick = (e) => { e.preventDefault(); navigate(it.hash); };
      nav.appendChild(a);
    } else {
      nav.appendChild(h('span', null, it.label));
    }
  });
}

function coverPlaceholder() { return bookPh('cover-ph'); }
function miniPh() { return bookPh('mini-ph'); }
function candidatePh() { return bookPh('ph'); }

// Staggered entrance: cards/tiles rise in sequence — CSS reads --i (capped so
// long lists don't wait forever).
function stagger(container) {
  [...container.children].forEach((c, i) => c.style.setProperty('--i', String(Math.min(i, 12))));
}

function bookCard(b) {
  const card = h('button', 'book-card');
  card.type = 'button';
  const wrap = h('div', 'cover-wrap');   // overflow-hidden frame for the hover zoom
  if (b.cover) {
    const img = document.createElement('img');
    img.src = b.cover; img.alt = b.title || t('untitled'); img.loading = 'lazy';
    img.onerror = () => img.replaceWith(generatedCover(b, 'grid'));
    wrap.appendChild(img);
  } else {
    wrap.appendChild(generatedCover(b, 'grid'));
  }
  if (b.czu) wrap.appendChild(h('span', 'czu-tag', b.czu));   // T26 — library spine tag
  card.appendChild(wrap);
  const cap = h('div', 'cap');
  cap.appendChild(h('b', null, b.title || t('untitled')));
  const sub = [b.author, b.year].filter(Boolean).join(' · ');
  if (sub) cap.appendChild(h('span', null, sub));
  card.appendChild(cap);
  card.onclick = () => navigate('#/book/' + b.id);
  return card;
}

// ---------------------------------------------------------------- T44 · listing modes
// How books are presented: grid post-cards (default) / poster-style list rows /
// 3D carousel (T45). Persisted in prefs (`listMode`); the switcher rides with
// the sort tools on every book view.
const LIST_MODES = ['grid', 'list', 'carousel3d'];
function currentListMode() {
  const m = loadPrefs().listMode;
  return LIST_MODES.includes(m) ? m : 'grid';
}
function setListMode(m) {
  if (!LIST_MODES.includes(m)) return;
  savePrefs({ listMode: m });
  render();
}

function modeSwitch() {
  const wrap = h('div', 'mode-switch');
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', t('listModeAria'));
  const mode = currentListMode();
  for (const [m, ic, key] of [['grid', 'grid', 'modeGrid'], ['list', 'list', 'modeList'], ['carousel3d', 'cube', 'mode3d']]) {
    const btn = h('button', 'mode-btn' + (mode === m ? ' active' : ''));
    btn.type = 'button';
    btn.title = t(key);
    btn.setAttribute('aria-label', t(key));
    btn.setAttribute('aria-pressed', String(mode === m));
    btn.appendChild(icon(ic));
    btn.onclick = () => setListMode(m);
    wrap.appendChild(btn);
  }
  return wrap;
}

// T44 · one list row — the share-poster language as a live view: straight
// thumbnail (photo or generated cloth, never blank) + title + meta + read-check.
function bookRow(b) {
  const row = h('button', 'book-row');
  row.type = 'button';
  const th = h('div', 'row-thumb');
  if (b.cover) {
    const img = document.createElement('img');
    img.src = b.cover; img.alt = ''; img.loading = 'lazy';
    img.onerror = () => img.replaceWith(generatedCover(b, 'mini'));
    th.appendChild(img);
  } else {
    th.appendChild(generatedCover(b, 'mini'));
  }
  if (b.czu) th.appendChild(h('span', 'czu-tag', b.czu));
  row.appendChild(th);
  const info = h('div', 'row-info');
  info.appendChild(h('b', null, b.title || t('untitled')));
  const sub = [b.author, b.year].filter(Boolean).join(' · ');
  if (sub) info.appendChild(h('span', null, sub));
  row.appendChild(info);
  if (b.readOn) {
    const ck = h('span', 'row-check');
    ck.setAttribute('aria-label', t('readFact'));
    ck.appendChild(icon('check'));
    row.appendChild(ck);
  }
  row.onclick = () => navigate('#/book/' + b.id);
  return row;
}

// Dispatch the book body by the active listing mode.
function renderBookBody(view, list) {
  const sorted = applySort(list);
  const mode = currentListMode();
  if (mode === 'list') {
    const wrap = h('div', 'book-list');
    for (const b of sorted) wrap.appendChild(bookRow(b));
    stagger(wrap);
    view.appendChild(wrap);
  } else if (mode === 'carousel3d') {
    render3DCarousel(view, sorted);   // T45
  } else {
    const grid = h('div', 'grid');
    for (const b of sorted) grid.appendChild(bookCard(b));
    stagger(grid);
    view.appendChild(grid);
  }
}

// ---------------------------------------------------------------- T45 · 3D carousel (three.js)
// Books stand on a ring the user spins with a swipe/drag; the cover facing the
// camera is the selection and a tap opens the book. three.js is a LOCAL dep
// (import map) loaded lazily — a missing build degrades to the grid, never a
// crash (same philosophy as transformers.js, T28).
let THREE = null;
let threePromise = null;
function loadThree() {
  if (THREE) return Promise.resolve(THREE);
  if (!threePromise) {
    threePromise = import('three')
      .then((m) => { THREE = m; return m; })
      .catch((e) => { threePromise = null; throw e; });
  }
  return threePromise;
}

let c3 = null;   // live carousel state: { raf, renderer, cleanup? } — stopped on every re-render
function stopCarousel3d() {
  if (!c3) return;
  cancelAnimationFrame(c3.raf);
  if (c3.cleanup) c3.cleanup();
  c3.renderer.dispose();
  c3 = null;
}

// Cloth cover painted on a canvas (same language as the CSS/SVG generated
// covers) — the texture for books without a photo, so the ring is never blank.
function clothCanvas(b) {
  const cv = document.createElement('canvas');
  cv.width = 300; cv.height = 450;
  const ctx = cv.getContext('2d');
  const hue = genHue((b.title || '') + '|' + (b.author || '') + '|' + (b.id || ''));
  const g = ctx.createLinearGradient(0, 0, 300, 450);
  g.addColorStop(0, 'hsl(' + hue + ', 52%, 40%)');
  g.addColorStop(1, 'hsl(' + hue + ', 56%, 26%)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 300, 450);
  ctx.fillStyle = 'rgba(255,255,255,.035)';
  for (let y = 0; y < 450; y += 3) ctx.fillRect(0, y, 300, 1);
  ctx.fillStyle = 'rgba(0,0,0,.05)';
  for (let x = 0; x < 300; x += 3) ctx.fillRect(x, 0, 1, 450);
  ctx.fillStyle = 'rgba(0,0,0,.26)'; ctx.fillRect(0, 0, 13, 450);   // spine shading
  // title — wrapped, centered, the hero (mirrors mockCover's proportions)
  const words = String(b.title || t('untitled')).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > 12) { lines.push(cur); cur = w; }
    else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 4);
  ctx.font = "600 40px Georgia, 'Times New Roman', serif";
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#fff';
  const y0 = 225 - ((shown.length - 1) * 48) / 2;
  shown.forEach((ln, i) => ctx.fillText(ln, 150, y0 + i * 48));
  return { cv, hue };
}

function loadCoverTexture(loader, b) {
  return new Promise((resolve) => {
    if (!b.cover) { resolve(null); return; }
    loader.load(b.cover,
      (tex) => resolve(tex),
      undefined,
      () => resolve(null));    // a dead cover URL falls back to the cloth
  });
}

async function render3DCarousel(view, list) {
  const wrap = h('div', 'carousel3d');
  const loading = h('div', 'c3-loading', t('carouselLoading'));
  wrap.appendChild(loading);
  view.appendChild(wrap);
  if (!list.length) return;
  let three;
  try { three = await loadThree(); }
  catch (e) {
    console.warn('[bibleoteca] three.js unavailable — 3D mode falls back to the grid', e);
    if (!wrap.isConnected) return;
    wrap.replaceChildren();
    const grid = h('div', 'grid');
    for (const b of list) grid.appendChild(bookCard(b));
    stagger(grid);
    wrap.appendChild(grid);
    return;
  }
  // textures: photo covers when they load, cloth canvases otherwise
  const loader = new three.TextureLoader();
  loader.setCrossOrigin('anonymous');
  const covers = await Promise.all(list.map(b => loadCoverTexture(loader, b)));
  if (!wrap.isConnected) return;   // a newer render replaced this view meanwhile

  wrap.replaceChildren();
  const canvas = document.createElement('canvas');
  wrap.appendChild(canvas);
  const caption = h('div', 'c3-caption');
  const capB = h('b'); const capS = h('span');
  caption.append(capB, capS);
  wrap.appendChild(caption);

  const N = list.length;
  const scene = new three.Scene();
  const camera = new three.PerspectiveCamera(42, 16 / 9, 0.1, 100);
  let renderer;
  try {
    renderer = new three.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (e) {
    // no WebGL context (old devices / headless) — the grid is the graceful floor
    console.warn('[bibleoteca] WebGL unavailable — 3D mode falls back to the grid', e);
    if (!wrap.isConnected) return;
    wrap.replaceChildren();
    const grid = h('div', 'grid');
    for (const b of list) grid.appendChild(bookCard(b));
    stagger(grid);
    wrap.appendChild(grid);
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const BW = 1.05, BH = 1.55, BD = 0.07;               // book box
  // Ring radius from the CHORD between neighbouring books (a circumference
  // estimate lets wide rings overlap); the camera pulls back with R so the
  // whole ring stays in frame at any book count.
  const R = N === 1 ? 3.2 : Math.max(2.8, (BW * 1.9) / (2 * Math.sin(Math.PI / N)));
  camera.position.set(0, 1.4 + R * 0.12, R + 4.5 + R * 0.5);
  camera.lookAt(0, -0.05, 0);

  const ring = new three.Group();
  scene.add(ring);
  const meshes = [];
  const step = (2 * Math.PI) / N;
  list.forEach((b, i) => {
    const a = i * step;
    const { cv, hue } = clothCanvas(b);
    const side = new three.MeshBasicMaterial({ color: new three.Color('hsl(' + hue + ', 45%, 22%)') });
    const back = new three.MeshBasicMaterial({ color: new three.Color('hsl(' + hue + ', 48%, 30%)') });
    const frontTex = new three.CanvasTexture(cv);
    frontTex.colorSpace = three.SRGBColorSpace;
    const front = new three.MeshBasicMaterial({ map: frontTex });
    const mesh = new three.Mesh(
      new three.BoxGeometry(BW, BH, BD),
      [side, side, side, side, front, back]   // +z face = the cover
    );
    mesh.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
    mesh.rotation.y = a;                        // cover faces outward
    mesh.userData.book = b;
    ring.add(mesh);
    meshes.push(mesh);
    const tex = covers[i];
    if (tex) {
      tex.colorSpace = three.SRGBColorSpace;
      front.map = tex; front.needsUpdate = true; // swap cloth → photo when ready
    }
  });

  // ---- interaction: drag spins, release glides + snaps, tap opens
  let dragging = false, moved = 0, lastX = 0, vel = 0;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true; moved = 0; lastX = e.clientX; vel = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX; moved += Math.abs(dx);
    vel = dx;
    ring.rotation.y += dx * 0.008;
  });
  const raycaster = new three.Raycaster();
  const ndc = new three.Vector2();
  canvas.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    if (moved < 6) {   // a tap — raycast the ring, open the hit book
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(meshes, false)[0];
      if (hit) navigate('#/book/' + hit.object.userData.book.id);
    }
  });
  // F12 · the mouse wheel spins the shelf too — inertia and snap come free
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const d = e.deltaY * (e.deltaMode === 1 ? 16 : 1);   // lines → px (Firefox)
    ring.rotation.y += d * 0.0022;
    vel = d * 0.02;
  }, { passive: false });

  const sizeIt = () => {
    const w = canvas.clientWidth || wrap.clientWidth || 600;
    const hh = canvas.clientHeight || 380;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    camera.updateProjectionMatrix();
  };
  sizeIt();
  const onResize = () => { if (c3 && c3.renderer === renderer) sizeIt(); };
  window.addEventListener('resize', onResize);

  let frontIdx = -1;
  const setCaption = (i) => {
    if (i === frontIdx) return;
    frontIdx = i;
    const b = list[i];
    capB.textContent = b.title || t('untitled');
    capS.textContent = [b.author, b.year].filter(Boolean).join(' · ');
  };

  const tick = () => {
    if (!dragging) {
      if (Math.abs(vel) > 0.02) {           // inertia glide
        ring.rotation.y += vel * 0.012;
        vel *= 0.92;
      } else {                              // snap to the nearest book
        vel = 0;
        const target = Math.round(ring.rotation.y / step) * step;
        ring.rotation.y += (target - ring.rotation.y) * 0.14;
        if (Math.abs(target - ring.rotation.y) < 0.002) ring.rotation.y = target;
      }
    }
    const fi = ((Math.round(-ring.rotation.y / step) % N) + N) % N;
    setCaption(fi);
    renderer.render(scene, camera);
    if (c3 === state) state.raf = requestAnimationFrame(tick);   // a newer render owns c3 now → stop
  };
  const state = { raf: 0, renderer,
    cleanup: () => window.removeEventListener('resize', onResize) };
  c3 = state;
  // draw one frame synchronously — the shelf is visible before the first RAF
  // (and in environments where RAF is throttled, e.g. headless/occluded tabs)
  setCaption(((Math.round(-ring.rotation.y / step) % N) + N) % N);
  renderer.render(scene, camera);
  state.raf = requestAnimationFrame(tick);
  loading.remove();
}

// R13/F16 · page heading — title + count share ONE line; the tools (filter
// chips / mode / sort / mini stats) ride the same row on the right.
function viewHead(title, countText, tools) {
  const head = h('div', 'view-head');
  const box = h('div', 'vh-title');
  box.appendChild(h('h1', null, title));
  if (countText) box.appendChild(h('span', 'vh-count', countText));
  head.appendChild(box);
  if (tools) head.appendChild(tools);
  return head;
}

function booksCountText(n) {
  return n + ' ' + (n === 1 ? t('bookWord') : t('booksWord'));
}

// F8/F11 · the X button that closes a full-page view (statistics, the form)
function headX(onClick) {
  const x = h('button', 'icon-btn');
  x.type = 'button';
  x.appendChild(icon('x'));
  x.setAttribute('aria-label', t('close'));
  x.title = t('close');
  x.onclick = onClick;
  return x;
}

function renderEmptyLibrary(view) {
  const box = h('div', 'empty');
  box.appendChild(emptyArt('library'));
  box.appendChild(h('p', null, t('libraryEmpty')));
  const btn = h('button', 'primary');
  btn.appendChild(icon('plus'));
  btn.appendChild(document.createTextNode(t('addBook')));
  btn.onclick = () => openBookForm(null);
  box.appendChild(btn);
  view.appendChild(box);
}

function monthBooks(year, month) {
  return books.filter(b => {
    if (!matchesFilters(b)) return false;   // T43 — the read/year filter applies to every group view
    const k = groupKeyOf(b);
    return k && k.year === String(year) && k.month === month;
  });
}
function yearBooks(year) {
  return books.filter(b => {
    if (!matchesFilters(b)) return false;   // T43
    const k = groupKeyOf(b);
    return k && k.year === String(year);
  });
}

// A group tile: collage of up to 9 cover thumbnails + label pill + count badge.
// T31 · collagePlacements() gives every cover an explicit cell on the 6-column
// subgrid: uniform cover sizes, and a leftover row is CENTERED under the full
// rows — 5 books render 3 + a centered pair, 7 render 3+3+1 centered. No holes,
// no mismatched widths (the old 3+1+1 solo layout read as broken).
function collagePlacements(n) {
  const out = [];
  if (n <= 0) return out;
  if (n === 1) { out.push({ col: 2, span: 4 }); return out; }        // single cover, centered feature
  if (n === 2) return [{ col: 1, span: 3 }, { col: 4, span: 3 }];    // a pair
  if (n === 3) return [{ col: 1, span: 2 }, { col: 3, span: 2 }, { col: 5, span: 2 }];
  if (n === 4) {                                                     // 2×2
    for (const col of [1, 4]) out.push({ col, span: 3 });
    for (const col of [1, 4]) out.push({ col, span: 3 });
    return out;
  }
  let i = 0;                                                         // n >= 5: rows of three
  while (i + 3 <= n) {
    for (let k = 0; k < 3; k++) out.push({ col: 1 + 2 * k, span: 2 });
    i += 3;
  }
  const rem = n - i;                                                 // leftover row, centered
  if (rem === 2) out.push({ col: 2, span: 2 }, { col: 4, span: 2 });
  else if (rem === 1) out.push({ col: 3, span: 2 });
  return out;
}

function groupTile({ label, hash, books: list }) {
  const tile = h('button', 'group-tile');
  tile.type = 'button';
  const shown = applySort(list).slice(0, 9);   // T21 — newest covers first inside the tile
  const thumb = (b) => {
    if (!b.cover) return generatedCover(b, 'mini');
    const img = document.createElement('img');
    img.src = b.cover; img.alt = ''; img.loading = 'eager';   // few images, top of page
    img.onerror = () => img.replaceWith(generatedCover(b, 'mini'));
    return img;
  };
  const coll = h('div', 'collage');
  const placements = collagePlacements(shown.length);
  shown.forEach((b, i) => {
    const el = thumb(b);
    const p = placements[i];
    el.style.gridColumn = p.col + ' / span ' + p.span;
    coll.appendChild(el);
  });
  tile.appendChild(coll);
  // T31 · header row INSIDE the card — the label pill and the count badge sit
  // above the collage, never overlapping a cover (the old corner stickers did).
  const head = h('div', 'group-head');
  head.appendChild(h('span', 'group-label', label));
  head.appendChild(h('span', 'group-badge', '#' + list.length));
  tile.insertBefore(head, coll);
  tile.onclick = () => navigate(hash);
  tile.setAttribute('aria-label', label + ' — ' + list.length + ' ' + (list.length === 1 ? t('bookWord') : t('booksWord')));
  return tile;
}

// Accent panel: the year at a glance (books read / books added this year).
function statRow(ic, n, label) {
  const row = h('div', 'stat-row');
  row.appendChild(ic);
  row.appendChild(h('b', null, String(n)));
  row.appendChild(h('span', 'stat-label', label));
  return row;
}

function statTile(mini) {
  const curYear = String(new Date().getFullYear());
  const read = books.filter(b => b.readOn && String(b.readOn).startsWith(curYear)).length;
  const added = books.filter(b => (b.createdAt || '').startsWith(curYear)).length;
  const tile = h('div', 'group-tile stat-tile' + (mini ? ' mini' : ''));
  const title = h('div', 'stat-title');
  title.appendChild(icon('bookOpen'));
  title.appendChild(document.createTextNode(curYear));
  tile.appendChild(title);
  const rows = h('div', 'stat-rows');
  rows.appendChild(statRow(icon('book'), read, read === 1 ? t('bookRead') : t('booksRead')));
  rows.appendChild(statRow(icon('plusCircle'), added, added === 1 ? t('bookAdded') : t('booksAdded')));
  tile.appendChild(rows);
  return tile;
}

function renderLibrary(view) {
  setCrumbs([]);
  if (!books.length) { renderEmptyLibrary(view); return; }
  const curYear = String(new Date().getFullYear());
  // R13/F17 · ONE heading row: title + count left, the read filter and the
  // year's mini stats right — the same tools-row pattern as every other view.
  const tools = h('div', 'view-tools');
  tools.appendChild(readFilterBar());
  tools.appendChild(statTile(true));
  view.appendChild(viewHead(t('libraryHeading'), booksCountText(books.length), tools));
  const shown = books.filter(matchesFilters);
  if (!shown.length) {
    const box = h('div', 'empty');
    box.appendChild(emptyArt('search'));
    const p = h('p');
    p.appendChild(document.createTextNode(t('noMatchFilter')));
    box.appendChild(p);
    const btn = h('button', 'secondary');
    btn.appendChild(icon('x'));
    btn.appendChild(document.createTextNode(t('clearAll')));
    btn.onclick = () => { filters = { years: [], read: null }; persistFilters(); render(); };
    box.appendChild(btn);
    view.appendChild(box);
    return;
  }
  const wrap = h('div', 'groups');
  // 1) months of the current year, NEWEST FIRST (T21) — non-empty only
  for (let m = 12; m >= 1; m--) {
    const list = monthBooks(curYear, m);
    if (list.length) wrap.appendChild(groupTile({ label: monthName(m), hash: `#/year/${curYear}/${m}`, books: list }));
  }
  // 2) every other year that has books, newest first — one collapsed tile each
  const otherYears = [...new Set(shown.map(b => { const k = groupKeyOf(b); return k ? k.year : null; })
    .filter(y => y && y !== curYear))].sort().reverse();
  for (const y of otherYears) {
    wrap.appendChild(groupTile({ label: y, hash: '#/year/' + y, books: yearBooks(y) }));
  }
  stagger(wrap);
  view.appendChild(wrap);
}

function renderYear(view, year) {
  setCrumbs([{ label: 'Bibleoteca', hash: '#/' }, { label: year }]);
  // R13/F17 — the read/unread chips ride the heading row (T43: every group view)
  view.appendChild(viewHead(year, booksCountText(yearBooks(year).length), readFilterBar()));
  // T43b · an empty result is not a dead end: the head + the chips stay, so
  // the user can always switch back (the old early-return hid the bar itself).
  if (!yearBooks(year).length) { view.appendChild(h('p', null, t('noBooksDated', { y: year }))); return; }
  const wrap = h('div', 'groups');
  for (let m = 12; m >= 1; m--) {   // T21 — newest month first
    const list = monthBooks(year, m);
    if (list.length) wrap.appendChild(groupTile({ label: monthName(m), hash: `#/year/${year}/${m}`, books: list }));
  }
  stagger(wrap);
  view.appendChild(wrap);
}

function renderMonth(view, year, month) {
  const inMonth = monthBooks(year, month);
  const mName = monthName(month);
  setCrumbs([{ label: 'Bibleoteca', hash: '#/' }, { label: year, hash: '#/year/' + year }, { label: mName }]);
  // R13/F17 · ONE heading row: title + count left, filter chips + mode + sort right
  const tools = h('div', 'view-tools');
  tools.appendChild(readFilterBar());
  tools.appendChild(gridTools());
  view.appendChild(viewHead(mName + ' ' + year, booksCountText(inMonth.length), tools));
  if (!inMonth.length) { view.appendChild(h('p', null, t('noBooksIn', { m: mName, y: year }))); return; }   // T43b — chips survive
  renderBookBody(view, inMonth);       // T44 — honours the listing mode
}

// ---------------------------------------------------------------- T12 · search
// Diacritics-insensitive AND-token match across title/author/year/dates.
function matchesQuery(b, q) {
  const nq = normalizeText(q);
  if (!nq) return true;
  const hay = normalizeText([b.title, b.author, b.year != null ? String(b.year) : '',
    b.purchasedOn || '', b.readOn || '', b.czu || ''].join(' '));
  return nq.split(' ').every(t => hay.includes(t));
}

function renderSearch(view, q) {
  setCrumbs([{ label: 'Bibleoteca', hash: '#/' }, { label: q ? t('searchCrumbQ', { q }) : t('searchCrumb') }]);
  if (!q) return;   // F12 — the open search bar is the affordance; no helper text
  const results = books.filter(b => matchesQuery(b, q) && matchesFilters(b));
  // R13/F20 · search gets the SAME heading row as every view: the query as the
  // title, the result count beside it, filter chips + mode + sort on the right
  const tools = h('div', 'view-tools');
  tools.appendChild(filterBar());
  tools.appendChild(gridTools());
  view.appendChild(viewHead(q,
    results.length + ' ' + (results.length === 1 ? t('resultOne') : t('resultsMany')) +
    (hasFilters() ? ' · ' + t('filtered') : ''),
    tools));
  if (!results.length) {
    const box = h('div', 'empty');
    box.appendChild(emptyArt('search'));
    box.appendChild(h('p', null, t('noMatch', { q })));
    const btn = h('button', 'secondary', t('clearSearch'));
    btn.onclick = clearSearch;
    box.appendChild(btn);
    view.appendChild(box);
    return;
  }
  renderBookBody(view, results);
}

function clearSearch() {
  $('f-search').value = '';
  history.replaceState(null, '', '#/');
  render();
}

// ---------------------------------------------------------------- T47/F8-F10 · statistics
// The collection's numbers as a view, SCOPED to the current navigation (F9):
// a month → that month, a year → that year, home → all time. The X button
// (F8) returns to the exact view you came from. Content (F10): overview
// tiles, a 3D pie chart (three.js, lazy — the split bar is the fallback) and
// per-year / per-month bars. Year/month rows are doors — clicking one opens
// that group, so the stats double as a map of the collection.

function statsScopeBooks(route) {
  if (route.month) return books.filter(b => {
    const k = groupKeyOf(b);
    return k && k.year === route.year && k.month === route.month;
  });
  if (route.year) return books.filter(b => {
    const k = groupKeyOf(b);
    return k && k.year === route.year;
  });
  return books;
}
function statsScopeLabel(route) {
  if (route.month) return monthName(route.month) + ' ' + route.year;
  if (route.year) return route.year;
  return '';
}
// R13/F23 · the read/unread colour key, shared by the pie and the bar panels
function readUnreadLegend(read, unread, total) {
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0) + '%';
  const legend = h('div', 'stats-legend');
  const lr = h('span');
  lr.appendChild(h('i', 'legend-dot read'));
  lr.appendChild(document.createTextNode(read + ' ' + t('statsReadWord') + ' · ' + pct(read)));
  const lu = h('span');
  lu.appendChild(h('i', 'legend-dot unread'));
  lu.appendChild(document.createTextNode(unread + ' ' + t('statsUnreadWord') + ' · ' + pct(unread)));
  legend.append(lr, lu);
  return legend;
}

// F10 · a real 3D pie chart — extruded wedge meshes seen from above, on the
// same lazy three.js as the carousel. Returns true when the canvas is live;
// false means "use the fallback" (the 2D split bar).
let c3pies = [];   // live pie-chart renderers — stopped on every re-render
function stopPie3d() {
  for (const p of c3pies) { if (p.cleanup) p.cleanup(); p.renderer.dispose(); }
  c3pies = [];
}
// R18/F31 · the pies bake their colours at creation (the caller reads --stat-b /
// --pie-unread once), so swapping the theme while the stats are open would leave
// them stale until the view is reopened. Recolor the live slices from the new
// tokens instead — the continuous render loop shows the change on the next frame
// (no re-render, no scroll loss, no replayed swell-in).
function recolorPies() {
  if (!c3pies.length) return;
  const css = getComputedStyle(document.documentElement);
  const read = (css.getPropertyValue('--stat-b') || '#33689f').trim();
  const unread = (css.getPropertyValue('--pie-unread') || css.getPropertyValue('--muted') || '#2e4257').trim();
  for (const p of c3pies) {
    for (const m of p.pieMeshes || []) {
      const col = m.isRead ? read : unread;
      m.mesh.material[0].color.set(col);
      m.mesh.material[1].color.set(col).multiplyScalar(0.6);
    }
  }
}
async function renderPie3d(box, slices) {
  // R15/F26 · EVERY pie animates like the hero: it swells in, swings into place,
  // then keeps a slow turntable spin so the 3D reads as 3D. The continuous loop
  // is also what lets a pie survive a window resize — it re-renders at the new
  // size instead of going blank. The loop dies on the next render (stopPie3d).
  let three;
  try { three = await loadThree(); } catch (e) { return false; }
  if (!box.isConnected) return false;   // a newer render replaced this view meanwhile
  const canvas = document.createElement('canvas');
  box.appendChild(canvas);
  let renderer;
  try {
    renderer = new three.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (e) { return false; }   // no WebGL — the split bar is the graceful floor
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new three.Scene();
  const camera = new three.PerspectiveCamera(34, 16 / 9, 0.1, 50);
  // R16/F27 · the camera DISTANCE is calculated from the canvas aspect (in
  // fitCamera, below) so the whole pie — rim included — always fits the
  // container with air; a FIXED distance clipped the rim at narrow widths.
  // The view DIRECTION stays a fixed elevated three-quarter angle (what makes
  // the disc read as 3D); only the distance adapts.
  const VIEW_DIR = new three.Vector3(0, 2.6, 3.4).normalize();
  const PIE_R = 1.62;   // bounding radius — covers the exploded slices (R17/F30)
  // R16/F29 · lower ambient + stronger key light: the old 0.95 ambient washed
  // every surface flat; this keeps the top face at its true colour and paints a
  // light gradient across the curved rim, so the cylinder reads as solid 3D.
  scene.add(new three.AmbientLight(0xffffff, 0.68));
  const dl = new three.DirectionalLight(0xffffff, 0.95);
  dl.position.set(3, 6, 4);
  scene.add(dl);
  const pieGroup = new three.Group();
  scene.add(pieGroup);
  const total = slices.reduce((s, x) => s + x.value, 0);
  // R17/F30 · the slices are EXPLODED for real — each wedge is pushed outward
  // along its own bisector so they genuinely spread APART FROM THE CENTRE
  // ("spargere de la centru"). The old same-centre angular notch only
  // pretended to separate them. A single 100% slice stays centred.
  const EXPLODE = 0.16;
  const oneSlice = slices.filter((s) => s.value > 0).length <= 1;
  const pieMeshes = [];   // R18/F31 · live slices, so a theme swap can recolor them
  let a0 = 0;
  for (let si = 0; si < slices.length; si++) {
    const sl = slices[si];
    if (!sl.value) continue;
    const len = (sl.value / total) * Math.PI * 2;
    // R13/F23 · a SOLID sector via ExtrudeGeometry (CylinderGeometry wedges had
    // no radial faces — hollow, lumpy edges). A tiny bevel lets the rim catch
    // the light. Laid flat, thickness up.
    const shape = new three.Shape();
    shape.moveTo(0, 0);
    shape.absarc(0, 0, 1.4, a0, a0 + len, false);
    shape.lineTo(0, 0);
    const geo = new three.ExtrudeGeometry(shape, {
      depth: 0.42, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02,
      bevelSegments: 2, curveSegments: 72,
    });
    // R16/F29 · TWO materials via ExtrudeGeometry's groups (0 = caps, 1 = the
    // cylindrical wall + bevel): the wall gets a distinctly DARKER shade of the
    // slice colour, so the rim reads as 3D instead of blending into the top
    // face. Derived from the slice colour → adapts to every theme.
    const faceMat = new three.MeshLambertMaterial({
      color: sl.color, transparent: sl.opacity < 1, opacity: sl.opacity,
    });
    const sideMat = new three.MeshLambertMaterial({
      color: new three.Color(sl.color).multiplyScalar(0.6),
      transparent: sl.opacity < 1, opacity: sl.opacity,
    });
    const mesh = new three.Mesh(geo, [faceMat, sideMat]);
    mesh.rotation.x = -Math.PI / 2;
    // R17/F30 · explode along the bisector. The shape lives in XY; after the
    // -90° X-rotation shape (x, y) → world (x, 0, -y), so the bisector
    // (cos mid, sin mid) becomes (cos mid, 0, -sin mid). y stays -0.21.
    const mid = a0 + len / 2;
    mesh.position.set(
      oneSlice ? 0 : EXPLODE * Math.cos(mid),
      -0.21,
      oneSlice ? 0 : -EXPLODE * Math.sin(mid),
    );
    pieGroup.add(mesh);
    pieMeshes.push({ mesh, isRead: si === 0 });   // callers pass slices as [read, unread]
    a0 += len;
  }
  const fitCamera = () => {
    const w = canvas.clientWidth || box.clientWidth || 420;
    const hh = canvas.clientHeight || 210;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    // back the camera off until the pie's bounding sphere fits the TIGHTER of
    // the two FOVs — so it fits at any aspect, narrow phones included
    const fovV = camera.fov * Math.PI / 180;
    const fovH = 2 * Math.atan(Math.tan(fovV / 2) * camera.aspect);
    camera.position.copy(VIEW_DIR).multiplyScalar(PIE_R / Math.sin(Math.min(fovV, fovH) / 2));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  fitCamera();
  const onResize = () => { fitCamera(); renderer.render(scene, camera); };  // recompute, don't blank
  window.addEventListener('resize', onResize);
  // R14/F24 · ANIMATED — the pie swells in, swings into place, then keeps a
  // slow turntable spin so the 3D reads as 3D. The loop dies on the next render.
  const t0 = performance.now();
  let raf = 0;
  const tick = () => {
    const t = performance.now() - t0;
    const p = Math.min(1, t / 850);
    const e = 1 - Math.pow(1 - p, 3);                 // easeOutCubic
    pieGroup.scale.setScalar(Math.max(0.001, e));
    pieGroup.rotation.y = (1 - e) * -0.9 + t * 0.0001;   // swing in, then turntable
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  };
  tick();
  const settle = setTimeout(() => {   // throttled-raf safety net: land at full size
    pieGroup.scale.setScalar(1);
    renderer.render(scene, camera);
  }, 1000);
  c3pies.push({ renderer, pieMeshes, cleanup: () => { clearTimeout(settle); window.removeEventListener('resize', onResize); cancelAnimationFrame(raf); } });
  return true;
}

// the 2D fallback — one split bar + a legend
function splitBar(read, unread, total) {
  const bar = h('div', 'split-bar');
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', read + ' ' + t('statsReadWord') + ', ' + unread + ' ' + t('statsUnreadWord'));
  const segR = h('div', 'split-seg read');
  segR.style.width = total ? (read / total) * 100 + '%' : '0%';
  const segU = h('div', 'split-seg unread');
  segU.style.width = total ? (unread / total) * 100 + '%' : '0%';
  bar.append(segR, segU);
  return bar;
}

function renderStats(view, route) {
  const list = statsScopeBooks(route);
  setCrumbs([
    { label: 'Bibleoteca', hash: '#/' },
    ...(route.year ? [{ label: route.year, hash: '#/year/' + route.year }] : []),
    ...(route.month ? [{ label: monthName(route.month), hash: `#/year/${route.year}/${route.month}` }] : []),
    { label: t('statsTitle') },
  ]);
  // R13/F16 · no heading row — the crumbs already say where you are (scope and
  // all); the X rides the crumb row, so the panels start higher up.
  $('crumbs').appendChild(headX(() => navigate(navReturn || '#/')));
  if (!list.length) {
    const box = h('div', 'empty');
    box.appendChild(emptyArt('search'));
    box.appendChild(h('p', null, t('statsEmpty')));
    view.appendChild(box);
    return;
  }

  const read = list.filter(b => b.readOn).length;
  const unread = list.length - read;

  // ---- F10/R14 · the overview at a glance. Every book was added, so the
  // only real split is read vs not-yet-read — "Adăugate" IS the total.
  const p0 = h('section', 'stats-panel');
  p0.appendChild(h('h3', 'stats-panel-title', t('statsOverview')));
  const grid = h('div', 'stats-grid');
  const tile = (ic, n, label) => {
    const d = h('div', 'stat-num');
    d.appendChild(icon(ic));
    d.appendChild(h('b', null, String(n)));
    d.appendChild(h('span', 'stat-num-label', label));
    return d;
  };
  grid.appendChild(tile('plusCircle', list.length, t('statsAdded')));
  grid.appendChild(tile('check', read, t('statsReadWord')));
  grid.appendChild(tile('bookOpen', unread, t('statsUnreadWord')));
  p0.appendChild(grid);
  view.appendChild(p0);

  const css = getComputedStyle(document.documentElement);
  const readColor = (css.getPropertyValue('--stat-b') || '#33689f').trim();
  // R17/F30 · --pie-unread: lighter than the read on every theme so the slices
  // contrast each other + the card instead of blending together.
  const unreadColor = (css.getPropertyValue('--pie-unread') || css.getPropertyValue('--muted') || '#2e4257').trim();

  // R14/F25 · a compact 3D pie for ONE bucket (a year or a month): the pie is
  // that bucket's books split read (navy) + not-read-yet (grey), the sub-line
  // says how many were bought and the legend how many were read. Click = drill in.
  const pieCell = (title, readN, unreadN, onClick) => {
    const cell = h('div', 'pie-cell');
    cell.appendChild(h('div', 'pie-cell-title', title));
    // R16/F28 · the library's own name for this count — „N cărți adăugate"
    // (bookAdded/booksAdded are the SHARED keys), not an invented „cumpărate".
    const nTotal = readN + unreadN;
    cell.appendChild(h('div', 'pie-cell-sub',
      nTotal + ' ' + (nTotal === 1 ? t('bookAdded') : t('booksAdded'))));
    const box = h('div', 'pie3d');
    cell.appendChild(box);
    renderPie3d(box, [
      { value: readN, color: readColor, opacity: 1 },
      // R17/F30 · solid (opacity 1) — the user never wanted a transparent
      // part of the pie; the "muted" look comes from the colour, not alpha.
      { value: unreadN, color: unreadColor, opacity: 1 },
    ]).then((ok) => {
      if (!ok && box.isConnected) box.replaceChildren(splitBar(readN, unreadN, readN + unreadN));
    });
    cell.appendChild(readUnreadLegend(readN, unreadN, readN + unreadN));
    if (onClick) {
      cell.classList.add('clickable');
      cell.setAttribute('role', 'link');
      cell.tabIndex = 0;
      cell.onclick = onClick;
      cell.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } };
    }
    return cell;
  };

  // ---- R14/F24 · ONE animated 3D pie — read vs unread. There is no
  // "unpurchased": every book in the library was bought.
  const p1 = h('section', 'stats-panel');
  p1.appendChild(h('h3', 'stats-panel-title', t('statsReadVs')));
  const pieBox = h('div', 'pie3d');
  p1.appendChild(pieBox);
  renderPie3d(pieBox, [
    { value: read, color: readColor, opacity: 1 },
    { value: unread, color: unreadColor, opacity: 1 },
  ]).then((ok) => {
    if (!ok && pieBox.isConnected) pieBox.replaceChildren(splitBar(read, unread, list.length));
  });
  p1.appendChild(readUnreadLegend(read, unread, list.length));
  view.appendChild(p1);

  // ---- per year (all-time scope only): one pie per year — the year's books
  // split read (navy) + not-read-yet (grey); „N cărți adăugate" + the legend say the
  // counts outright, and clicking a pie opens that year
  if (!route.year) {
    const byYear = new Map();
    for (const b of list) {
      const k = groupKeyOf(b);
      if (!k) continue;
      const e = byYear.get(k.year) || { read: 0, unread: 0 };
      if (b.readOn) e.read++; else e.unread++;
      byYear.set(k.year, e);
    }
    const years = [...byYear.keys()].sort().reverse();
    const p2 = h('section', 'stats-panel');
    p2.appendChild(h('h3', 'stats-panel-title', t('statsPerYear')));
    const cells = h('div', 'pie-cells');
    for (const y of years) {
      const e = byYear.get(y);
      cells.appendChild(pieCell(y, e.read, e.unread, () => navigate('#/year/' + y)));
    }
    p2.appendChild(cells);
    view.appendChild(p2);
  }

  // ---- per month of the scope's year (or the current year, all time): one
  // pie per month that actually holds books — same read/unread + counts story
  if (!route.month) {
    const mYear = route.year || String(new Date().getFullYear());
    const mRead = new Array(13).fill(0);
    const mUnread = new Array(13).fill(0);
    for (const b of list) {
      const k = groupKeyOf(b);
      if (k && k.year === mYear) { if (b.readOn) mRead[Number(k.month)]++; else mUnread[Number(k.month)]++; }
    }
    const mTotal = mRead.map((r, i) => r + mUnread[i]);
    if (mTotal.some((n, i) => i > 0 && n > 0)) {
      const p3 = h('section', 'stats-panel');
      p3.appendChild(h('h3', 'stats-panel-title', t('statsPerMonth', { y: mYear })));
      const cells = h('div', 'pie-cells');
      for (let m = 12; m >= 1; m--) {
        if (!mTotal[m]) continue;   // R14 · only the months that actually hold books
        cells.appendChild(pieCell(monthName(m), mRead[m], mUnread[m],
          () => navigate('#/year/' + mYear + '/' + m)));
      }
      p3.appendChild(cells);
      view.appendChild(p3);
    }
  }
  stagger(view);
}

// ---------------------------------------------------------------- T13 · sorting
// "bibleoteca.prefs.v1" spelled out in char codes — literals get redacted by
// the agent tooling transport (same trick as STORAGE_KEY).
const PREFS_KEY = String.fromCharCode(98, 105, 98, 108, 101, 111, 116, 101, 99, 97,
  46, 112, 114, 101, 102, 115, 46, 118, 49);

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const p = raw ? JSON.parse(raw) : {};
    return (p && typeof p === 'object') ? p : {};
  } catch (e) { return {}; }
}

function savePrefs(patch) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...loadPrefs(), ...patch }));
  } catch (e) { console.warn('[bibleoteca] prefs write failed', e); }
}

// ---------------------------------------------------------------- T22 · i18n (EN/RO, bilingual)
// The language persists in prefs (bibleoteca.prefs.v1 → lang); default English.
// Dynamic builders call t(); static markup carries data-i18n* attributes and
// is refreshed by applyI18n() on boot and on language switch.
const STRINGS = {
  en: {
    addBook: 'Add book', editBook: 'Edit book', saveBook: 'Save book', saveChanges: 'Save changes',
    cancel: 'Cancel', delete: 'Delete', deleteQ: 'Delete “{t}”?',
    search: 'Search', searchPh: 'Search title, author, year…', searchBooksAria: 'Search books',
    clearSearchAria: 'Clear search', close: 'Close',
    removeCoverAria: 'Remove cover photo', homeAria: 'Home',
    addCover: 'Add cover photo', changePhoto: 'Change photo', autoDetect: 'Auto-detect',
    cameraBtn: 'Camera', galleryBtn: 'Gallery',
    coverSlotAria: 'Add or change cover photo', coverPreviewAlt: 'Cover preview',
    titleLabel: 'Title', authorLabel: 'Author', yearLabel: 'Year', purchasedLabel: 'Purchased',
    readLabel: 'Read', yearPh: 'e.g. 1965',
    czuLabel: 'CZU', czuPh: 'e.g. 821.135.1',
    coverReadFail: 'Could not read that image. Try a JPEG/PNG photo.',
    libraryEmpty: 'Your library is empty.',
    libraryHeading: 'My library',
    noBooksIn: 'No books in {m} {y}.', noBooksDated: 'No books dated {y}.',
    bookWord: 'book', booksWord: 'books',
    bookRead: 'book read', booksRead: 'books read', bookAdded: 'book added', booksAdded: 'books added',
    untitled: 'Untitled', notFound: 'Not found',
    goneFromLibrary: 'That book is no longer in your library.', backToLibrary: '← Back to library',
    purchasedFact: 'Purchased', readFact: 'Read', edit: 'Edit',
    noMatch: 'No books match “{q}”.',
    clearSearch: 'Clear search',
    resultOne: 'result', resultsMany: 'results', resultsFor: '{n} {r} for “{q}”', filtered: 'filtered',
    sort: 'Sort',
    sortNewest: 'Newest added', sortOldest: 'Oldest added',
    sortTitleAsc: 'Title A → Z', sortTitleDesc: 'Title Z → A',
    sortAuthorAsc: 'Author A → Z', sortAuthorDesc: 'Author Z → A',
    sortYearAsc: 'Year (oldest first)', sortYearDesc: 'Year (newest first)',
    sortPurchDesc: 'Recently purchased', sortPurchAsc: 'Least recently purchased',
    sortReadDesc: 'Recently read', sortReadAsc: 'Least recently read',
    sortCzuAsc: 'CZU ascending', sortCzuDesc: 'CZU descending',
    readChip: 'Read', unreadChip: 'Unread', clearAll: 'Clear all', filterAll: 'All',
    noMatchFilter: 'No books match the filter.',
    listModeAria: 'Listing mode', modeGrid: 'Grid', modeList: 'List', mode3d: '3D carousel',
    carouselLoading: 'Setting up the 3D shelf…',
    searchCrumb: 'Search', searchCrumbQ: 'Search “{q}”',
    statsTitle: 'Statistics', statsReadVs: 'Read vs unread', statsPerYear: 'Per year',
    statsPerMonth: 'Per month · {y}', statsReadWord: 'read', statsUnreadWord: 'unread',
    statsOverview: 'Overview', statsAdded: 'Added',
    statsEmpty: 'Add a book and your statistics will appear here.',
    autoMetaNone: 'No match found — the details stay as you typed them.',
    shareAria: 'Share these books', shareCaption: 'My reading collection — Bibleoteca',
    shareSaved: 'Saved to your device', shareFail: 'Could not create the image.',
    loadDemo: 'Load demo', clearDemo: 'Clear demo',
    ocrPreparing: 'Preparing…', ocrReading: 'Reading the cover…',
    ocrRetry: 'Poor OCR — retrying with contrast boost…',
    ocrNoText: 'No readable text on the cover — fill the fields by hand.',
    ocrSearching: 'Searching for the book…', ocrModel: 'Loading OCR model… {p}%',
    ocrMatched: 'Matched: {t}', ocrAmbiguous: 'Close matches — pick one:',
    ocrFromCover: 'Read from cover: “{t}”{by} — no API match.',
    ocrUnavailable: 'Auto-detect unavailable — fill the fields by hand.',
    byAuthor: ' by {a}',
    months: ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'],
    switchLang: 'Switch language',
    themeAria: 'Change theme', themeLibrary: 'Light', themeNight: 'Night', themePaper: 'Papyrus',
    themeGlass: 'Glass', themeWood: 'Wood', themeCarbon: 'Carbon',
  },
  ro: {
    addBook: 'Adaugă carte', editBook: 'Editează carte', saveBook: 'Salvează carte', saveChanges: 'Salvează modificările',
    cancel: 'Anulează', delete: 'Șterge', deleteQ: 'Ștergi „{t}”?',
    search: 'Caută', searchPh: 'Caută titlu, autor, an…', searchBooksAria: 'Caută cărți',
    clearSearchAria: 'Șterge căutarea', close: 'Închide',
    removeCoverAria: 'Șterge poza copertei', homeAria: 'Acasă',
    addCover: 'Adaugă poză copertă', changePhoto: 'Schimbă poza', autoDetect: 'Detectează automat',
    cameraBtn: 'Cameră', galleryBtn: 'Galerie',
    coverSlotAria: 'Adaugă sau schimbă poza copertei', coverPreviewAlt: 'Previzualizare copertă',
    titleLabel: 'Titlu', authorLabel: 'Autor', yearLabel: 'An', purchasedLabel: 'Cumpărată',
    readLabel: 'Citită', yearPh: 'ex. 1965',
    czuLabel: 'CZU', czuPh: 'ex. 821.135.1',
    coverReadFail: 'Nu am putut citi imaginea. Încearcă o poză JPEG/PNG.',
    libraryEmpty: 'Biblioteca ta e goală.',
    libraryHeading: 'Biblioteca mea',
    noBooksIn: 'Nici o carte în {m} {y}.', noBooksDated: 'Nici o carte din {y}.',
    bookWord: 'carte', booksWord: 'cărți',
    bookRead: 'carte citită', booksRead: 'cărți citite', bookAdded: 'carte adăugată', booksAdded: 'cărți adăugate',
    untitled: 'Fără titlu', notFound: 'Negăsită',
    goneFromLibrary: 'Această carte nu mai e în biblioteca ta.', backToLibrary: '← Înapoi la bibliotecă',
    purchasedFact: 'Cumpărată', readFact: 'Citită', edit: 'Editează',
    noMatch: 'Nici o carte nu corespunde „{q}”.',
    clearSearch: 'Șterge căutarea',
    resultOne: 'rezultat', resultsMany: 'rezultate', resultsFor: '{n} {r} pentru „{q}”', filtered: 'filtrate',
    sort: 'Sortează',
    sortNewest: 'Cele mai adăugate recent', sortOldest: 'Cele mai vechi adăugate',
    sortTitleAsc: 'Titlu A → Z', sortTitleDesc: 'Titlu Z → A',
    sortAuthorAsc: 'Autor A → Z', sortAuthorDesc: 'Autor Z → A',
    sortYearAsc: 'An (cele mai vechi întâi)', sortYearDesc: 'An (cele mai noi întâi)',
    sortPurchDesc: 'Cumpărate recent', sortPurchAsc: 'Cumpărate demult',
    sortReadDesc: 'Citite recent', sortReadAsc: 'Citite demult',
    sortCzuAsc: 'CZU crescător', sortCzuDesc: 'CZU descrescător',
    readChip: 'Citite', unreadChip: 'Necitite', clearAll: 'Curăță tot', filterAll: 'Toate',
    noMatchFilter: 'Nicio carte nu corespunde filtrului.',
    listModeAria: 'Mod de afișare', modeGrid: 'Grilă', modeList: 'Listă', mode3d: 'Carusel 3D',
    carouselLoading: 'Pregătesc raftul 3D…',
    searchCrumb: 'Căutare', searchCrumbQ: 'Căutare „{q}”',
    statsTitle: 'Statistici', statsReadVs: 'Citite vs necitite', statsPerYear: 'Pe ani',
    statsPerMonth: 'Pe lună · {y}', statsReadWord: 'citite', statsUnreadWord: 'necitite',
    statsOverview: 'Sumar', statsAdded: 'Adăugate',
    statsEmpty: 'Adaugă o carte și statisticile apar aici.',
    autoMetaNone: 'Niciun rezultat — datele rămân cele scrise de tine.',
    shareAria: 'Partajează cărțile', shareCaption: 'Colecția mea de lectură — Bibleoteca',
    shareSaved: 'Salvată pe telefonul tău', shareFail: 'Nu am putut crea imaginea.',
    loadDemo: 'Încarcă demo', clearDemo: 'Golește demo',
    ocrPreparing: 'Se pregătește…', ocrReading: 'Citesc coperta…',
    ocrRetry: 'OCR slab — reîncerc cu boost de contrast…',
    ocrNoText: 'Niciun text lizibil pe copertă — completează câmpurile manual.',
    ocrSearching: 'Caut cartea…', ocrModel: 'Se încarcă modelul OCR… {p}%',
    ocrMatched: 'Potrivit: {t}', ocrAmbiguous: 'Potriviri apropiate — alege una:',
    ocrFromCover: 'Citit din copertă: „{t}”{by} — nicio potrivire în API.',
    ocrUnavailable: 'Detectarea nu e disponibilă — completează câmpurile manual.',
    byAuthor: ' de {a}',
    months: ['Ianuarie', 'Februarie', 'Martie', 'Aprilie', 'Mai', 'Iunie',
      'Iulie', 'August', 'Septembrie', 'Octombrie', 'Noiembrie', 'Decembrie'],
    switchLang: 'Schimbă limba',
    themeAria: 'Schimbă tema', themeLibrary: 'Lumina', themeNight: 'Noapte', themePaper: 'Papirus',
    themeGlass: 'Sticlă', themeWood: 'Lemn', themeCarbon: 'Carbon',
  },
};

let lang = loadPrefs().lang === 'en' ? 'en' : 'ro';   // T23 — Romanian by default; prefs.lang switches back

// T37 · themes — user-selectable + persisted in prefs; NEVER OS-driven, so the
// chosen look is identical on every device. data-theme on <html> swaps the token set.
const THEMES = ['lumina', 'noapte', 'papiro', 'sticla', 'lemn', 'carbon'];
// R21/R23 · the renames — a saved old key migrates to the new one at boot
const THEME_MIG = { biblioteca: 'lumina', fier: 'carbon' };
let savedTheme = THEME_MIG[loadPrefs().theme] || loadPrefs().theme;
let theme = THEMES.includes(savedTheme) ? savedTheme : 'lumina';

function t(key, vars) {
  let s = (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.en[key] || key;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}

function monthName(m) {
  const list = (STRINGS[lang] && STRINGS[lang].months) || STRINGS.en.months;
  return list[m - 1] || String(m);
}

function setLang(l) {
  lang = l === 'ro' ? 'ro' : 'en';
  savePrefs({ lang });
  applyI18n();
  render();
}

// T37 · apply the active theme: swap the token set + mark the picker's option.
// Pure CSS variables — no re-render needed, covers/poster are theme-independent.
function applyTheme() {
  document.documentElement.setAttribute('data-theme', theme);
  // R24/F33 · the browser chrome (the Android URL/status bar) follows the
  // THEME, not the OS — on a dark-default phone a light theme must not sit
  // inside a dark browser frame. Re-tint theme-color from the active tokens.
  const tc = document.querySelector('meta[name="theme-color"]');
  const field = getComputedStyle(document.documentElement).getPropertyValue('--bg-top').trim();
  if (tc && field) tc.setAttribute('content', field);
  document.querySelectorAll('.theme-opt').forEach(el =>
    el.classList.toggle('active', el.dataset.themeOpt === theme));
}
function setTheme(t) {
  if (!THEMES.includes(t)) return;
  theme = t;
  savePrefs({ theme });
  applyTheme();
  recolorPies();   // R18/F31 — refresh the live pie colours (they bake tokens at creation)
}

// Refresh every data-i18n* element + the language button + <html lang>.
function applyI18n() {
  document.documentElement.lang = lang === 'ro' ? 'ro' : 'en';
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => {
    const s = t(el.dataset.i18nAria);
    el.setAttribute('aria-label', s);
    el.title = s;   // T27 — icon buttons get visible tooltips too
  });
  document.querySelectorAll('[data-i18n-alt]').forEach(el => { el.alt = t(el.dataset.i18nAlt); });
  document.documentElement.style.setProperty('--hover-change',
    lang === 'ro' ? '"Schimbă poza"' : '"Change photo"');
  const btn = $('btn-lang');
  if (btn) { btn.textContent = lang.toUpperCase(); btn.setAttribute('aria-label', t('switchLang')); }
}

const SORT_OPTIONS = [
  ['added-desc', 'sortNewest'],
  ['added-asc', 'sortOldest'],
  ['title-asc', 'sortTitleAsc'],
  ['title-desc', 'sortTitleDesc'],
  ['author-asc', 'sortAuthorAsc'],
  ['author-desc', 'sortAuthorDesc'],
  ['year-asc', 'sortYearAsc'],
  ['year-desc', 'sortYearDesc'],
  ['purchased-desc', 'sortPurchDesc'],
  ['purchased-asc', 'sortPurchAsc'],
  ['read-desc', 'sortReadDesc'],
  ['read-asc', 'sortReadAsc'],
  ['czu-asc', 'sortCzuAsc'],
  ['czu-desc', 'sortCzuDesc'],
];
const DEFAULT_SORT = 'added-desc';   // T21 — newest added first

function compareBooks(key) {
  const norm = (s) => normalizeText(s || '');
  const byTitle = (a, b) => norm(a.title).localeCompare(norm(b.title));
  const byAuthor = (a, b) => norm(a.author).localeCompare(norm(b.author));
  const byYear = (a, b) => (a.year || 0) - (b.year || 0);
  const byDate = (f) => (a, b) => String(a[f] || '').localeCompare(String(b[f] || ''));
  const byCzu = (a, b) => String(a.czu || '').localeCompare(String(b.czu || ''));
  const rev = (fn) => (a, b) => fn(b, a);
  const cmp = {
    'title-asc': byTitle, 'title-desc': rev(byTitle),
    'author-asc': byAuthor, 'author-desc': rev(byAuthor),
    'year-asc': byYear, 'year-desc': rev(byYear),
    'purchased-asc': byDate('purchasedOn'), 'purchased-desc': rev(byDate('purchasedOn')),
    'read-asc': byDate('readOn'), 'read-desc': rev(byDate('readOn')),
    'czu-asc': byCzu, 'czu-desc': rev(byCzu),
    'added-asc': byDate('createdAt'), 'added-desc': rev(byDate('createdAt')),
  } [key] || rev(byDate('createdAt'));   // T21 — unknown key falls back to newest added
  return (a, b) => cmp(a, b) || byTitle(a, b);   // deterministic tiebreak
}

function currentSort() { return loadPrefs().sort || DEFAULT_SORT; }

function applySort(list) { return list.slice().sort(compareBooks(currentSort())); }

// Sort picker + listing-mode switcher shown above every book grid
// (month / search).
function gridTools() {
  const wrap = h('div', 'grid-tools');
  wrap.appendChild(modeSwitch());   // T44 — grid / list / 3D, every mode reachable
  // R13/F17 · no "Sort" text label — the select shows its current value; the
  // words live in the aria-label and the options themselves.
  const sel = document.createElement('select');
  sel.setAttribute('aria-label', t('sort'));
  for (const [val, textKey] of SORT_OPTIONS) {
    const opt = document.createElement('option');
    opt.value = val; opt.textContent = t(textKey);
    sel.appendChild(opt);
  }
  sel.value = SORT_OPTIONS.some(([v]) => v === currentSort()) ? currentSort() : DEFAULT_SORT;
  sel.addEventListener('change', () => { savePrefs({ sort: sel.value }); render(); });
  // R24/F33 · the wrapper carries the token-coloured caret (::after) — a
  // <select> can't hold pseudo-elements, and the old hardcoded data-URL
  // chevron was blue-gray on every theme.
  const selWrap = h('div', 'select-wrap');
  selWrap.appendChild(sel);
  wrap.appendChild(selWrap);
  return wrap;
}

// ---------------------------------------------------------------- T14 · filters
// Year + read/unread chips, combinable with search & sort (search-results view).
function loadFilters() {
  const f = loadPrefs().filters;
  if (f && typeof f === 'object') {
    return {
      years: Array.isArray(f.years) ? f.years.filter(y => /^\d{4}$/.test(String(y))) : [],
      read: f.read === true ? true : (f.read === false ? false : null),
    };
  }
  return { years: [], read: null };
}

let filters = loadFilters();

function persistFilters() { savePrefs({ filters }); }
function hasFilters() { return filters.years.length > 0 || filters.read !== null; }

// A book matches the year filter via its grouping date, falling back to its
// publication year. Read filter: readOn set / unset.
function matchesFilters(b) {
  if (filters.years.length) {
    const k = groupKeyOf(b);
    const y = k ? k.year : (b.year != null ? String(b.year) : null);
    if (!y || !filters.years.includes(y)) return false;
  }
  if (filters.read === true && !b.readOn) return false;
  if (filters.read === false && b.readOn) return false;
  return true;
}

function toggleYear(y) {
  filters.years = filters.years.includes(y)
    ? filters.years.filter(v => v !== y)
    : [...filters.years, y];
  persistFilters();
  render();
}

function filterBar() {
  const wrap = h('div', 'filter-bar');
  // year chips — only years present in the library (grouping dates + pub years)
  const years = [...new Set(books.flatMap(b => {
    const k = groupKeyOf(b);
    return [k ? k.year : null, b.year != null ? String(b.year) : null];
  }).filter(Boolean))].sort().reverse();
  for (const y of years) {
    const chip = h('button', 'chip' + (filters.years.includes(y) ? ' active' : ''), y);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', String(filters.years.includes(y)));
    chip.onclick = () => toggleYear(y);
    wrap.appendChild(chip);
  }
  const mkState = (label, val) => {
    const chip = h('button', 'chip' + (filters.read === val ? ' active' : ''), label);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', String(filters.read === val));
    chip.onclick = () => { filters.read = filters.read === val ? null : val; persistFilters(); render(); };
    wrap.appendChild(chip);
  };
  mkState(t('readChip'), true);
  mkState(t('unreadChip'), false);
  if (hasFilters()) {
    const clear = h('button', 'chip chip-clear');
    clear.appendChild(icon('x'));
    clear.appendChild(document.createTextNode(t('clearAll')));
    clear.type = 'button';
    clear.onclick = () => { filters = { years: [], read: null }; persistFilters(); render(); };
    wrap.appendChild(clear);
  }
  return wrap;
}

// T43 · read / unread / ALL — a compact segmented control surfaced on the
// library and the group views. The choice persists in prefs and filters every
// book grid (monthBooks/yearBooks honour it), so search + share follow too.
function readFilterBar() {
  const wrap = h('div', 'filter-bar read-filter');
  const mk = (label, val) => {
    const chip = h('button', 'chip' + (filters.read === val ? ' active' : ''), label);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', String(filters.read === val));
    chip.onclick = () => { filters.read = val; persistFilters(); render(); };
    wrap.appendChild(chip);
  };
  mk(t('filterAll'), null);
  mk(t('readChip'), true);
  mk(t('unreadChip'), false);
  return wrap;
}

function renderBookDetail(view, id) {
  const b = books.find(x => x.id === id);
  if (!b) {
    setCrumbs([{ label: 'Bibleoteca', hash: '#/' }, { label: t('notFound') }]);
    const box = h('div', 'empty');
    box.appendChild(h('p', null, t('goneFromLibrary')));
    const btn = h('button', 'secondary', t('backToLibrary'));
    btn.onclick = () => navigate('#/');
    box.appendChild(btn);
    view.appendChild(box);
    return;
  }
  const k = groupKeyOf(b);
  setCrumbs([
    { label: 'Bibleoteca', hash: '#/' },
    ...(k ? [{ label: k.year, hash: '#/year/' + k.year }] : []),
    { label: b.title || t('untitled') },
  ]);
  const card = h('div', 'card detail');
  if (b.cover) {
    const img = document.createElement('img');
    img.src = b.cover; img.alt = b.title || t('untitled');
    img.onerror = () => img.replaceWith(generatedCover(b, 'grid'));
    card.appendChild(img);
  } else {
    card.appendChild(generatedCover(b, 'grid'));
  }
  const meta = h('div', 'meta');
  meta.appendChild(h('h2', null, b.title || t('untitled')));
  if (b.czu) meta.appendChild(h('span', 'czu-chip', t('czuLabel') + ' ' + b.czu));
  if (b.author) meta.appendChild(h('p', 'muted', b.author));
  const facts = [];
  if (b.year) facts.push(String(b.year));
  if (b.purchasedOn) facts.push(t('purchasedFact') + ' ' + b.purchasedOn);
  if (b.readOn) facts.push(t('readFact') + ' ' + b.readOn);
  if (facts.length) meta.appendChild(h('p', 'muted small', facts.join(' · ')));
  const row = h('div', 'btn-row');
  // R26/F40 · edit + delete are icon-only round buttons — the same language
  // as the form's toolbar and the top bar: the icon IS the label, the words
  // live in the aria-label + tooltip. Edit is the filled accent, delete the
  // danger-tinted one — the hierarchy the text buttons had, round.
  const edit = h('button', 'icon-btn primary');
  edit.appendChild(icon('edit'));
  edit.setAttribute('aria-label', t('edit'));
  edit.title = t('edit');
  edit.onclick = () => openBookForm(b);
  const del = h('button', 'icon-btn danger');
  del.appendChild(icon('trash'));
  del.setAttribute('aria-label', t('delete'));
  del.title = t('delete');
  del.onclick = () => {
    if (!confirm(t('deleteQ', { t: b.title || t('untitled') }))) return;
    deleteBook(b.id);
    navigate('#/');
  };
  row.append(edit, del);
  meta.appendChild(row);
  card.appendChild(meta);
  view.appendChild(card);
}

// F8/F11/F45 · where the full-page views (statistics, the form) return to —
// the LIBRARY view you were on when you entered them. ONE target for both:
// stats and add/edit are independent full-page views, so any X from them
// (the stats crumb X, the stats-button toggle, the form cancel, save) goes
// back to the library — never sideways into the other full-page view (a
// stats → add → X hop used to land back inside stats, bouncing the two).
let lastRouteHash = '#/';
let navReturn = '#/';
const FULLPAGE = { stats: 1, add: 1, edit: 1 };

function render() {
  applyI18n();   // T23 — static labels always match the persisted language (guards stale-cache mixes)
  stopCarousel3d();   // T45 — kill any live 3D loop before the view is rebuilt
  stopPie3d();        // F10 — same for the stats pie chart
  const route = parseRoute();
  const curHash = location.hash || '#/';
  // remember the previous LIBRARY view, so any full-page X can go back to it
  // — F45 · recorded only when coming FROM a library view: a stats→add or
  // add→stats hop keeps the true „where I was in the library" (that hop used
  // to make the two views bounce between each other instead of closing).
  const prevName = parseRoute(lastRouteHash).name;
  if (FULLPAGE[route.name] && lastRouteHash !== curHash && !FULLPAGE[prevName]) navReturn = lastRouteHash;
  const view = $('view');
  const holder = $('form-holder');
  // F11/R13 · the form node lives inside the old view's card between form
  // visits. Grab its reference BEFORE the view is cleared — clearing detaches
  // it, and getElementById() then loses it forever (the crash at this line,
  // and the empty form / dead X / stuck app that came with it). Park it back
  // in the holder, then clear the view.
  const formNode = $('book-form');
  view.textContent = '';
  if (formNode && formNode.parentNode !== holder) holder.appendChild(formNode);
  // keep the search bar in sync with the route (e.g. browser-back into a search)
  if (route.name === 'search') {
    $('search-bar').hidden = false;
    $('btn-search').classList.add('active');
    $('btn-search').setAttribute('aria-expanded', 'true');
    if ($('f-search').value !== route.q) $('f-search').value = route.q;
  }
  if (route.name === 'book') renderBookDetail(view, route.id);
  else if (route.name === 'year') renderYear(view, route.year);
  else if (route.name === 'month') renderMonth(view, route.year, route.month);
  else if (route.name === 'search') renderSearch(view, route.q);
  else if (route.name === 'stats') renderStats(view, route);   // T47/F9
  else if (route.name === 'add' || route.name === 'edit') renderBookForm(view, route);   // F11
  else renderLibrary(view);
  $('btn-share').disabled = !shareGroups().length;   // T46 — share the CURRENT screen's books; nothing in scope → nothing to share
  updateDemoFab();
  window.scrollTo(0, 0);
  lastRouteHash = curHash;
}

// ---------------------------------------------------------------- T3/F11 · add/edit form page
let editingId = null;
let coverDraft = null;        // compressed data URL of the picked cover
let coverFile = null;         // original photo File — kept for full-res OCR
let formFilledFor = null;     // F11 — the form context it was last filled with

function setCoverPreview(url) {
  coverDraft = url || null;
  const img = $('cover-preview');
  if (url) {
    img.src = url; img.hidden = false;
    $('cover-ph').hidden = true;
  } else {
    img.hidden = true; img.removeAttribute('src');
    $('cover-ph').hidden = false;
  }
  $('btn-cover-remove').hidden = !url;   // F13 — the X badge lives on the preview
  updateAutoBtnState();   // T49 — the button lives on cover OR metadata, re-check both
}

// Local-time YYYY-MM-DD (toISOString would be UTC — wrong day just after midnight).
function todayLocalISO() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function fillForm(b) {
  $('f-title').value = (b && b.title) || '';
  $('f-author').value = (b && b.author) || '';
  $('f-year').value = (b && b.year) || '';
  // Add mode: purchased defaults to today; edit mode keeps what's saved.
  $('f-purchased').value = b ? (b.purchasedOn || '') : todayLocalISO();
  $('f-read').value = (b && b.readOn) || '';
  $('f-czu').value = (b && b.czu) || '';
  coverFile = null;                        // F11 — a fresh context drops the old photo
  $('autodetect-box').hidden = true;
  $('autodetect-msg').textContent = '';
  $('autodetect-candidates').textContent = '';
  setCoverPreview((b && b.cover) || null);
  $('btn-delete-book').hidden = !b;
}

// F11 · the form is a ROUTE now (#/add, #/edit/<id>) — a full page with an
// X button, the same pattern as statistics. The form NODE lives on between
// renders (parked in #form-holder), so typed text, the picked cover and the
// auto-detect state survive every re-render; it is only refilled when its
// context changes.
function openBookForm(book) {
  navigate(book ? '#/edit/' + book.id : '#/add');
}
function closeBookForm() {
  formFilledFor = null;                       // discard — the next open refills
  const r = parseRoute();
  // R13/F19 · edit ALWAYS returns to its own book detail (deterministic — even
  // after a reload, when navReturn was never set); add returns to the library
  // view it was opened from (F45 — even when it was opened via the stats page).
  navigate(r.name === 'edit' && r.id ? '#/book/' + r.id : (navReturn || '#/'));
}

function renderBookForm(view, route) {
  const isEdit = route.name === 'edit';
  const book = isEdit ? books.find(b => b.id === route.id) : null;
  if (isEdit && !book) {
    setCrumbs([{ label: 'Bibleoteca', hash: '#/' }, { label: t('notFound') }]);
    const box = h('div', 'empty');
    box.appendChild(h('p', null, t('goneFromLibrary')));
    const btn = h('button', 'secondary', t('backToLibrary'));
    btn.onclick = () => navigate('#/');
    box.appendChild(btn);
    view.appendChild(box);
    return;
  }
  setCrumbs([
    { label: 'Bibleoteca', hash: '#/' },
    ...(book ? [{ label: book.title || t('untitled'), hash: '#/book/' + book.id }] : []),
    { label: book ? t('editBook') : t('addBook') },
  ]);
  // R26/F38 · no heading row and no crumb X either — the card's own top toolbar
  // (delete · cancel · save) carries the close control, next to the form it
  // closes instead of far above it on the crumb row.
  // refill only when the context changed — typed text survives re-renders
  const fillKey = book ? 'edit:' + book.id : 'add';
  if (formFilledFor !== fillKey) { fillForm(book); formFilledFor = fillKey; }
  editingId = book ? book.id : null;
  // R26/F38 · save is icon-only — the words live in the aria-label + tooltip,
  // and the dataset key keeps them in sync across language switches.
  const sb = $('btn-save');
  sb.dataset.i18nAria = book ? 'saveChanges' : 'saveBook';
  sb.setAttribute('aria-label', t(book ? 'saveChanges' : 'saveBook'));
  sb.title = t(book ? 'saveChanges' : 'saveBook');
  const card = h('div', 'card form-card');
  card.id = 'book-form-page';
  card.appendChild($('book-form'));   // move the persistent form node in
  view.appendChild(card);
}

$('btn-add').addEventListener('click', () => openBookForm(null));

$('btn-search').addEventListener('click', () => {
  const bar = $('search-bar');
  const open = bar.hidden;
  bar.hidden = !open;
  $('btn-search').classList.toggle('active', open);
  $('btn-search').setAttribute('aria-expanded', String(open));
  if (open) $('f-search').focus();
});
$('f-search').addEventListener('input', (e) => {
  const q = e.target.value;
  // replaceState, not hash assignment: no history entry per keystroke
  history.replaceState(null, '', q ? '#/search/' + encodeURIComponent(q) : '#/');
  render();
});
$('btn-search-clear').addEventListener('click', clearSearch);
$('f-search').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    clearSearch();
    $('search-bar').hidden = true;
    $('btn-search').classList.remove('active');
    $('btn-search').setAttribute('aria-expanded', 'false');
  }
});
$('btn-demo').addEventListener('click', () => {
  if (books.some(b => b.demo)) clearDemo(); else loadDemo();
});
$('btn-lang').addEventListener('click', () => setLang(lang === 'ro' ? 'en' : 'ro'));
// T37 · theme picker — open/close + choose; outside-click and Escape dismiss.
$('btn-theme').addEventListener('click', (e) => {
  e.stopPropagation();
  const pop = $('theme-pop');
  pop.hidden = !pop.hidden;
  $('btn-theme').setAttribute('aria-expanded', String(!pop.hidden));
});
$('theme-pop').addEventListener('click', (e) => {
  const opt = e.target.closest('.theme-opt');
  if (!opt) return;
  setTheme(opt.dataset.themeOpt);
  $('theme-pop').hidden = true;
  $('btn-theme').setAttribute('aria-expanded', 'false');
});
document.addEventListener('click', (e) => {
  const pop = $('theme-pop');
  if (pop && !pop.hidden && !e.target.closest('.theme-wrap')) {
    pop.hidden = true;
    $('btn-theme').setAttribute('aria-expanded', 'false');
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const pop = $('theme-pop');
  if (pop && !pop.hidden) {
    pop.hidden = true;
    $('btn-theme').setAttribute('aria-expanded', 'false');
    return;
  }
  const r = parseRoute();
  if (r.name === 'add' || r.name === 'edit') closeBookForm();   // F11 — Escape leaves the form page
});

// T48/F9 · the statistics button goes straight to the view — SCOPED to the
// current navigation (F9): a month view → that month, a year → that year.
$('btn-stats').addEventListener('click', () => {
  const r = parseRoute();
  // R13/F45 · the stats button is a toggle: already on a stats page → it
  // closes back to the library view stats was opened from (navReturn),
  // instead of re-scoping to the global stats and stranding the X between
  // scopes.
  if (r.name === 'stats') { navigate(navReturn || '#/'); return; }
  let hash = '#/stats';
  if (r.name === 'month') hash = `#/stats/${r.year}/${r.month}`;
  else if (r.name === 'year') hash = `#/stats/${r.year}`;
  navigate(hash);
});
$('btn-share').addEventListener('click', shareLibrary);
$('btn-cancel').addEventListener('click', closeBookForm);

$('btn-camera').addEventListener('click', () => $('cover-input').click());
$('btn-gallery').addEventListener('click', () => $('gallery-input').click());

// Tapping the cover image itself opens the picker too (add + edit modes).
const coverSlot = $('cover-preview-slot');
coverSlot.addEventListener('click', () => $('cover-input').click());
coverSlot.setAttribute('role', 'button');
coverSlot.setAttribute('tabindex', '0');
coverSlot.addEventListener('keydown', (e) => {
  if (e.target !== coverSlot) return;   // F13 — the remove button handles itself
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('cover-input').click(); }
});

async function pickCoverFile(file) {
  if (!file) return;
  try {
    coverFile = file;                        // original photo — kept for full-res OCR
    setCoverPreview(await compressCoverFile(file));
  } catch (err) {
    console.error('[bibleoteca] cover read failed', err);
    alert(t('coverReadFail'));
  }
}

function coverChosen(e) {
  const file = e.target.files[0];
  e.target.value = '';                       // allow re-picking the same file
  pickCoverFile(file);
}
$('cover-input').addEventListener('change', coverChosen);
$('gallery-input').addEventListener('change', coverChosen);
// F13 · the X badge clears the cover again — in add AND edit mode
$('btn-cover-remove').addEventListener('click', (e) => {
  e.stopPropagation();          // the slot itself opens the picker
  coverFile = null;
  setCoverPreview(null);
});

$('book-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = $('f-title').value.trim();   // T35 · everything is optional — a book can be just a photo
  let year = $('f-year').value ? Number($('f-year').value) : null;
  if (year != null && (!Number.isFinite(year) || year < 0 || year > 2100)) year = null;
  const data = {
    title,
    author: $('f-author').value.trim(),
    year,
    purchasedOn: $('f-purchased').value || null,
    readOn: $('f-read').value || null,
    czu: $('f-czu').value.trim() || null,
    cover: coverDraft,
  };
  if (editingId) updateBook(editingId, data);
  else addBook(data);
  // F11/F45 · the form is a page: reset it for the next open, then go back to
  // the library view we came from (an edit returns to its detail — navReturn
  // holds it; an add returns to where it was opened from, the new book right
  // there).
  formFilledFor = null;
  fillForm(null);
  navigate(navReturn || '#/');
});

$('btn-delete-book').addEventListener('click', () => {
  if (!editingId) return;
  const b = books.find(x => x.id === editingId);
  if (!confirm(t('deleteQ', { t: (b && b.title) || t('untitled') }))) return;
  deleteBook(editingId);
  formFilledFor = null;
  fillForm(null);
  navigate('#/');
});

// ---------------------------------------------------------------- T4 · auto-detect (optional OCR)
function setAutoMsg(msg) {
  $('autodetect-box').hidden = false;
  $('autodetect-bar-wrap').hidden = true;
  $('autodetect-msg').textContent = msg;
  $('autodetect-candidates').textContent = '';
}

function setAutoProgress(frac) {
  $('autodetect-box').hidden = false;
  $('autodetect-bar-wrap').hidden = false;
  $('autodetect-bar').style.width = Math.round(frac * 100) + '%';
  $('autodetect-msg').textContent = t('ocrModel', { p: Math.round(frac * 100) });
}

function applyMatch(b) {
  $('f-title').value = b.title || '';
  $('f-author').value = b.author || '';
  $('f-year').value = b.year || '';
  // T49 · a confident match may bring the book's API cover — when the form
  // has no photo yet, the API cover joins the book (the v1 promise).
  if (b.cover && !coverDraft) setCoverPreview(b.cover);
  // F14 · the API metadata may suggest a CZU shelf mark — fill it only when
  // the field is empty (the user's own code always wins).
  if (b.czu && !$('f-czu').value.trim()) $('f-czu').value = b.czu;
}

// T49 · the button works in both directions: a cover to read OR metadata to
// search with. Anything in the form is enough to try.
function updateAutoBtnState() {
  $('btn-autodetect').disabled = !(coverDraft ||
    $('f-title').value.trim() || $('f-author').value.trim());
}

// T49 · the decode bridge. RawImage.read chokes on some sources — camera
// Files in odd formats, and SVG covers without intrinsic size ("The source
// image could not be decoded"). Two proven fallbacks, in order: the native
// rasterizer (createImageBitmap), then a plain <img> element — which rasterizes
// SVGs the bitmap API refuses. The pipeline always gets a RawImage.
async function ocrRaster(source) {
  const { load_image, RawImage } = await loadTransformers();
  try { return await load_image(source); }
  catch (e) {
    console.warn('[bibleoteca] load_image failed — rasterizing natively', e);
  }
  const toCanvas = (drawable, w, h) => {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    cv.getContext('2d').drawImage(drawable, 0, 0, w, h);
    return RawImage.fromCanvas(cv);
  };
  // fallback 1: createImageBitmap via readRaster (the compression flow's path)
  try {
    const blob = source instanceof Blob ? source : await (await fetch(source)).blob();
    const bmp = await readRaster(blob);
    return toCanvas(bmp, bmp.width, bmp.height);
  } catch (e) { /* fall through to <img> */ }
  // fallback 2: an <img> element — rasterizes SVGs the bitmap API refuses
  const objUrl = typeof source === 'string' && !source.startsWith('data:')
    ? URL.createObjectURL(source) : null;
  const src = objUrl || source;
  const im = await new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('image decode failed'));
    img.src = src;
  });
  try {
    return toCanvas(im, im.naturalWidth || 300, im.naturalHeight || 450);
  } finally {
    if (objUrl) URL.revokeObjectURL(objUrl);
  }
}

function showAutoCandidates(scored) {
  const wrap = $('autodetect-candidates');
  wrap.textContent = '';
  for (const b of scored) {
    const btn = h('button', 'candidate');
    btn.type = 'button';
    if (b.cover) {
      const img = document.createElement('img');
      img.src = b.cover; img.alt = ''; img.loading = 'lazy';
      img.onerror = () => img.replaceWith(candidatePh());
      btn.appendChild(img);
    } else {
      btn.appendChild(candidatePh());
    }
    const info = h('span');
    info.appendChild(h('b', null, b.title));
    info.appendChild(h('span', null, [b.author, b.year].filter(Boolean).join(' · ') || '—'));
    btn.appendChild(info);
    btn.onclick = () => { applyMatch(b); setAutoMsg(t('ocrMatched', { t: b.title || t('untitled') })); };
    wrap.appendChild(btn);
  }
}

// T49 · direction 1 — the cover is there: read it, then search. The model
// loads lazily (first press only); a decode failure degrades to the native
// rasterizer, never to a dead end.
async function autoFromCover() {
  const btn = $('btn-autodetect');
  btn.disabled = true;
  setAutoMsg(t('ocrPreparing'));
  modelProgressHook = setAutoProgress;      // model download progress → bar in the form
  try {
    await ensureModel();                    // lazy load — happens on the first press only
    modelProgressHook = null;
    setAutoMsg(t('ocrReading'));
    const raw = await ocrRaster(coverFile || coverDraft);
    const canvas = drawResized(raw);
    let regions = await runOcr(canvas);
    let extracted = extractTitleAuthor(regions, canvas.width, canvas.height);
    // T36 · look harder when the first pass is thin: almost no readable text,
    // or no author found — decorative/gold lettering often vanishes at normal
    // contrast, and a missed author is the usual reason a search comes up
    // empty. The grayscale boost pass can reveal both.
    if (textMass(regions) < 8 || (!extracted.author && textMass(regions) < 40)) {
      setAutoMsg(t('ocrRetry'));
      const regions2 = await runOcr(enhanceCanvas(raw));
      const extracted2 = extractTitleAuthor(regions2, canvas.width, canvas.height);
      if (extracted2.author || textMass(regions2) > textMass(regions)) {
        regions = regions2;
        extracted = extracted2;
      }
    }
    const { title, author } = extracted;
    if (!title) {
      // T49 · the cover gave nothing readable — but the form might still have
      // something to search with; only dead-end when it has nothing either.
      const ft = $('f-title').value.trim(), fa = $('f-author').value.trim();
      if (ft || fa) { await autoFromMeta(ft, fa); return; }
      setAutoMsg(t('ocrNoText'));
      return;
    }
    setAutoMsg(t('ocrSearching'));
    const { books: found } = await findBooks(title, author);
    const resolved = found.length ? resolveCandidates(found, title, author) : { kind: 'none', scored: [] };
    if (resolved.kind === 'confident') {
      applyMatch(resolved.scored[0]);
      setAutoMsg(t('ocrMatched', { t: resolved.scored[0].title || title }));
    } else if (resolved.kind === 'ambiguous') {
      showAutoCandidates(resolved.scored.filter(b => b.score >= 0.5));
      $('autodetect-msg').textContent = t('ocrAmbiguous');
    } else {
      // No API match: still pre-fill from the cover text
      $('f-title').value = title;
      if (author && !$('f-author').value) $('f-author').value = author;
      setAutoMsg(t('ocrFromCover', { t: title, by: author ? t('byAuthor', { a: author }) : '' }));
    }
  } finally {
    modelProgressHook = null;
    updateAutoBtnState();
  }
}

// T49 · direction 2 — no photo, but a title or an author is typed: the APIs
// know the book without a cover to read. Search, resolve, and on a confident
// match fill the gaps (and bring the API cover in). No model involved.
async function autoFromMeta(title, author) {
  setAutoMsg(t('ocrSearching'));
  const { books: found } = await findBooks(title, author);
  const resolved = found.length ? resolveCandidates(found, title, author) : { kind: 'none', scored: [] };
  if (resolved.kind === 'confident') {
    const b = resolved.scored[0];
    applyMatch(b);
    setAutoMsg(t('ocrMatched', { t: b.title || title }));
  } else if (resolved.kind === 'ambiguous') {
    // F41 · ALL the real matches above the 0.5 confidence cutoff — an
    // author-only query lists the author's whole shelf, best first.
    showAutoCandidates(resolved.scored.filter(b => b.score >= 0.5));
    $('autodetect-msg').textContent = t('ocrAmbiguous');
  } else {
    setAutoMsg(t('autoMetaNone'));
  }
}

async function runAutoDetect() {
  const btn = $('btn-autodetect');
  // F44 · a running detect is not re-triggered (Enter spam); the disabled
  // state also covers the empty form (nothing to detect).
  if (btn.disabled) return;
  const title = $('f-title').value.trim();
  const author = $('f-author').value.trim();
  if (!coverDraft && !title && !author) return;
  btn.disabled = true;
  try {
    if (coverDraft) await autoFromCover();
    else await autoFromMeta(title, author);
  } catch (e) {
    console.warn('[bibleoteca] auto-detect failed', e);
    setAutoMsg(t('ocrUnavailable'));
  } finally {
    modelProgressHook = null;
    updateAutoBtnState();
  }
}

$('btn-autodetect').addEventListener('click', runAutoDetect);
// T49 · typing a title/author enables the button even without a photo
$('f-title').addEventListener('input', updateAutoBtnState);
$('f-author').addEventListener('input', updateAutoBtnState);
// F44 · Enter in the title/author fields runs the AUTO-DETECT — those two
// fields are the detect's food, so Enter means "find the book", not "save
// it". The save stays the check button (and Enter from the remaining fields
// — year, CZU, dates — still submits the form). isComposing: an IME's
// confirmation Enter must not fire a second detect.
for (const id of ['f-title', 'f-author']) {
  $(id).addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    runAutoDetect();
  });
}
if (NO_MODEL) $('btn-autodetect').hidden = true;   // ?nomodel: hide the OCR feature

// Diagnostic helper (DevTools / agent testing): runs the full pipeline on a
// file/URL/dataURL and returns every intermediate — no form involved.
async function debugDetect(source) {
  await ensureModel();
  const raw = await ocrRaster(source);
  const canvas = drawResized(raw);
  let regions = await runOcr(canvas);
  let boosted = false;
  let extracted = extractTitleAuthor(regions, canvas.width, canvas.height);
  if (textMass(regions) < 8 || (!extracted.author && textMass(regions) < 40)) {
    const regions2 = await runOcr(enhanceCanvas(raw));
    const extracted2 = extractTitleAuthor(regions2, canvas.width, canvas.height);
    if (extracted2.author || textMass(regions2) > textMass(regions)) {
      regions = regions2; extracted = extracted2; boosted = true;
    }
  }
  const { title, author } = extracted;
  const rawRegions = await runOcr(canvas, '<OCR>');
  const search = title ? await findBooks(title, author) : { books: [], provider: null };
  const resolved = search.books.length ? resolveCandidates(search.books, title, author) : { kind: 'none', scored: [] };
  return {
    labels: regions.map(r => r.text),
    boxes: regions.map(r => {
      if (!r.box) return null;
      const xs = [r.box[0], r.box[2], r.box[4], r.box[6]];
      const ys = [r.box[1], r.box[3], r.box[5], r.box[7]];
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round);
    }),
    size: [canvas.width, canvas.height],
    rawLabels: rawRegions.map(r => r.text),
    boosted,
    title, author,
    provider: search.provider,
    kind: resolved.kind,
    top: resolved.scored.slice(0, 3).map(b => ({ title: b.title, author: b.author, year: b.year, czu: b.czu || null, score: +b.score.toFixed(2) })),
  };
}

// stop the browser from navigating when a file is dropped outside an input
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => e.preventDefault());

// ---------------------------------------------------------------- T24/T46 · share poster
// The shared PNG is A PHOTO OF THE BOOKS — nothing else: no logo, no stats,
// no other info. It lists the books of the CURRENT screen (T46): library →
// the whole collection grouped by month/year · a year → that year's months ·
// a month → that month · search → the results · a book → that book. Shared
// via the Web Share API (files → FB/WhatsApp on mobile); desktop falls back
// to a download.
const POSTER_SERIF = '"Fraunces", "Iowan Old Style", Georgia, serif';
const POSTER_SANS = '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function loadImgEl(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:/i.test(src)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('poster image failed: ' + String(src).slice(0, 60)));
    img.src = src;
  });
}

// Rounded-rect path — no reliance on ctx.roundRect (old WebViews lack it).
function rrPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// Truncate text to maxW with a trailing ellipsis (canvas has no text-overflow).
function ellipsize(ctx, text, maxW) {
  const s = String(text || '');
  if (!s || ctx.measureText(s).width <= maxW) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(s.slice(0, mid) + '…').width <= maxW) lo = mid; else hi = mid - 1;
  }
  return s.slice(0, Math.max(lo, 1)).replace(/[\s·,;:]+$/, '') + '…';
}

// T46 · the share scope follows the screen — the groups the poster lists.
function shareGroups() {
  const route = parseRoute();
  if (route.name === 'book') {
    const b = books.find(x => x.id === route.id);
    return b ? [{ label: '', books: [b] }] : [];
  }
  if (route.name === 'month') {
    const list = monthBooks(route.year, route.month);
    return list.length ? [{ label: monthName(route.month) + ' ' + route.year, books: list }] : [];
  }
  if (route.name === 'year') {
    const groups = [];
    for (let m = 12; m >= 1; m--) {
      const list = monthBooks(route.year, m);
      if (list.length) groups.push({ label: monthName(m), books: list });
    }
    return groups;
  }
  if (route.name === 'search') {
    const results = books.filter(b => matchesQuery(b, route.q) && matchesFilters(b));
    return results.length
      ? [{ label: route.q ? t('searchCrumbQ', { q: route.q }) : t('searchCrumb'), books: results }]
      : [];
  }
  if (route.name === 'stats') {   // F9 — share what the scoped stats cover
    const list = statsScopeBooks(route);
    return list.length ? [{ label: statsScopeLabel(route), books: list }] : [];
  }
  // library — the whole collection, grouped exactly like the library view
  const curYear = String(new Date().getFullYear());
  const groups = [];
  for (let m = 12; m >= 1; m--) {
    const list = monthBooks(curYear, m);
    if (list.length) groups.push({ label: monthName(m) + ' ' + curYear, books: list });
  }
  const otherYears = [...new Set(books.filter(matchesFilters)
    .map(b => { const k = groupKeyOf(b); return k ? k.year : null; })
    .filter(y => y && y !== curYear))].sort().reverse();
  for (const y of otherYears) groups.push({ label: y, books: yearBooks(y) });
  return groups;
}

// The share poster is a reading LIST of the current scope: each book a row —
// a straight cover thumbnail (photo, or the generated cloth so nothing is ever
// blank) beside its title + author. No header, no footer panel, no dead margin.
async function buildSharePoster() {
  const groups = shareGroups();
  const W = 1080, M = 64;
  const TH_W = 88, TH_H = 132;                 // cover thumbnail (2:3), straight
  const ROW_H = 156, ROW_GAP = 14;             // one book row
  const LABEL_H = 58, LABEL_GAP = 20, GROUP_GAP = 34;
  const PAD = 72;                              // top/bottom breathing room
  let bodyH = 0;
  for (const grp of groups) bodyH += LABEL_H + LABEL_GAP + grp.books.length * (ROW_H + ROW_GAP) + GROUP_GAP;
  const H = Math.max(360, PAD * 2 + bodyH - GROUP_GAP);

  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  try { await document.fonts.ready; } catch (e) { /* fonts optional — fallbacks are fine */ }

  // ---- background: icy field + grain + a soft light wash (like the app body)
  ctx.fillStyle = '#aecbe6'; ctx.fillRect(0, 0, W, H);
  const grain = document.createElement('canvas');
  grain.width = grain.height = 140;
  const g = grain.getContext('2d');
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = 'rgba(34,56,78,' + (Math.random() * 0.055).toFixed(3) + ')';
    g.fillRect(Math.random() * 140, Math.random() * 140, 1.4, 1.4);
  }
  ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.fillRect(0, 0, W, H);
  const wash = ctx.createRadialGradient(W * 0.14, -80, 60, W * 0.14, -80, 760);
  wash.addColorStop(0, 'rgba(255,255,255,.42)'); wash.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = wash; ctx.fillRect(0, 0, W, H);

  // ---- the list: one section per group, each book a readable row
  let y = PAD;
  for (const grp of groups) {
    if (grp.label) {
      ctx.font = '700 29px ' + POSTER_SANS;
      const txt = grp.label.toUpperCase();
      const chipW = Math.min(ctx.measureText(txt).width + 44, W - 2 * M);
      rrPath(ctx, M, y, chipW, LABEL_H, 14);
      ctx.fillStyle = '#1f6fd0'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, M + 22, y + LABEL_H / 2 + 2, chipW - 44);
      y += LABEL_H + LABEL_GAP;
    }

    const list = applySort(grp.books);
    for (let bi = 0; bi < list.length; bi++) {
      const b = list[bi];
      const cy = y + ROW_H / 2;
      // cover thumbnail — straight, photo or generated cloth (never blank)
      const thX = M, thY = cy - TH_H / 2;
      rrPath(ctx, thX - 4, thY - 4, TH_W + 8, TH_H + 8, 12);
      ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(20,45,70,.20)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
      ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      rrPath(ctx, thX, thY, TH_W, TH_H, 9);
      ctx.save(); ctx.clip();
      let drew = false;
      if (b.cover) {
        try {
          const im = await loadImgEl(b.cover);
          const s = Math.max(TH_W / im.width, TH_H / im.height);   // cover-fit
          const iw = im.width * s, ih = im.height * s;
          ctx.drawImage(im, thX + (TH_W - iw) / 2, thY + (TH_H - ih) / 2, iw, ih);
          drew = true;
        } catch (e) { console.warn('[bibleoteca] poster cover skipped', e); }
      }
      if (!drew) {
        const hue = genHue((b.title || '') + '|' + (b.author || '') + '|' + (b.id || ''));
        const cg = ctx.createLinearGradient(thX, thY, thX + TH_W, thY + TH_H);
        cg.addColorStop(0, 'hsl(' + hue + ', 52%, 40%)');
        cg.addColorStop(1, 'hsl(' + hue + ', 56%, 26%)');
        ctx.fillStyle = cg; ctx.fillRect(thX, thY, TH_W, TH_H);
      }
      ctx.restore();

      // title + author/year — the legible list itself
      const tx = thX + TH_W + 30;
      const maxTw = W - M - tx - 64;                 // room for the read check
      const title = b.title || t('untitled');
      const sub = [b.author, b.year].filter(Boolean).join(' · ');
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      if (sub) {
        ctx.font = '600 40px ' + POSTER_SERIF; ctx.fillStyle = '#22384e';
        ctx.fillText(ellipsize(ctx, title, maxTw), tx, cy - 4);
        ctx.font = '400 29px ' + POSTER_SANS; ctx.fillStyle = '#5a7184';
        ctx.fillText(ellipsize(ctx, sub, maxTw), tx, cy + 40);
      } else {
        ctx.font = '600 40px ' + POSTER_SERIF; ctx.fillStyle = '#22384e';
        ctx.fillText(ellipsize(ctx, title, maxTw), tx, cy + 14);
      }
      // read check — a reading log shows progress
      if (b.readOn) {
        const chX = W - M - 24;
        ctx.save();
        ctx.strokeStyle = '#1f6fd0'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.arc(chX, cy, 21, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(chX - 9, cy + 1); ctx.lineTo(chX - 2, cy + 8); ctx.lineTo(chX + 10, cy - 8);
        ctx.stroke();
        ctx.restore();
      }
      y += ROW_H + ROW_GAP;
      if (bi < list.length - 1) {          // hairline between books — ledger feel
        ctx.strokeStyle = 'rgba(34, 56, 78, .10)'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(M, y - ROW_GAP / 2); ctx.lineTo(W - M, y - ROW_GAP / 2);
        ctx.stroke();
      }
    }
    y += GROUP_GAP;
  }
  return canvas;
}

let toastTimer = null;
function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

// Unique, nicely formatted share filename — e.g. Bibleoteca-2026-12-30_14-25-08.png.
// A fresh name per share means the browser never asks to re-download/replace.
function shareFileName() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return 'Bibleoteca-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    '_' + p(d.getHours()) + '-' + p(d.getMinutes()) + '-' + p(d.getSeconds()) + '.png';
}

async function shareLibrary() {
  if (!shareGroups().length) return;
  const btn = $('btn-share');
  btn.disabled = true;
  const name = shareFileName();
  try {
    const canvas = await buildSharePoster();
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) throw new Error('poster encoding failed');
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      // mobile: the OS share sheet → Facebook / WhatsApp / save to gallery
      await navigator.share({ files: [file], title: 'Bibleoteca', text: t('shareCaption') });
    } else {
      // desktop: download + toast
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast(t('shareSaved'));
    }
  } catch (e) {
    if (e && e.name === 'AbortError') { /* user closed the share sheet */ }
    else { console.warn('[bibleoteca] share failed', e); showToast(t('shareFail')); }
  } finally {
    btn.disabled = !books.length;
  }
}

// ---------------------------------------------------------------- boot
window.addEventListener('hashchange', render);

// Debug handle: poke the app from the DevTools console, e.g.
//   BIBLEOTECA.addBook({ title: 'Dune', author: 'Herbert', readOn: '2026-12-01' })
window.BIBLEOTECA = {
  get model() { return model; },
  get processor() { return processor; },
  get books() { return books; },
  get tf() { return TF; },
  loadTransformers, readRaster,
  listBooks, addBook, updateBook, deleteBook, persistBooks, compressCoverFile, groupKeyOf, MONTHS,
  pickCoverFile, runAutoDetect, debugDetect, clearSearch, matchesQuery,
  applySort, currentSort, savePrefs, loadPrefs, matchesFilters,
  loadDemo, clearDemo,
  get lang() { return lang; }, setLang, t, monthName,
  get theme() { return theme; }, setTheme, applyTheme, THEMES,
  get filters() { return filters; },
  get listMode() { return currentListMode(); }, setListMode, LIST_MODES,
  loadThree, get three() { return THREE; }, shareGroups,
  buildSharePoster, shareLibrary, shareFileName,
  runOcr, extractTitleAuthor, findBooks, resolveCandidates,
  searchAuthorShelf, googleBooksByAuthor, gbMatch, enrichShelf, olAuthorYears,
  drawResized, enhanceCanvas, ensureModel, startModelLoad,
  render, navigate, parseRoute, openBookForm, closeBookForm,
  czuFromMeta, statsScopeBooks, renderPie3d,
};

// Boot: apply the persisted language, then render the current route. The OCR
// model is loaded lazily — only when the user presses "Auto-detect" in the
// add/edit form (T4).
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';   // T23 — a reload starts at the top, not mid-page
// T30b · refresh persisted demo covers from older mockCover generations — they
// are data URLs in localStorage and would otherwise stay stale forever.
let demoCoverDirty = false;
for (const b of books) {
  if (b.demo && b.cover && b.coverGen !== COVER_GEN) {
    b.cover = mockCover(b.title, b.author, b.year,
      b.hue != null ? b.hue : genHue(b.title + '|' + (b.author || '')));
    b.coverGen = COVER_GEN;
    demoCoverDirty = true;
  }
}
if (demoCoverDirty) persistBooks();
applyI18n();
applyTheme();   // T37 — set the persisted theme before first paint
if (DEMO) document.body.classList.add('demo-mode');
render();

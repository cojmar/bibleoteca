#!/usr/bin/env node
/**
 * Bibleoteca static server — zero dependencies.
 *
 * Serves the app (index.html), the vendored Transformers.js bundle (vendor/)
 * and the local Florence-2 model files (models/). Nothing is fetched from a
 * CDN at runtime.
 *
 * Usage:   node server.js [port]        default: 3001 (or PORT env var)
 * Debug:   node --inspect server.js     (chrome://inspect / DevTools)
 *          every request is logged with status, size and duration.
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.argv[2] || process.env.PORT || 3001);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.onnx': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

// The app's OWN files revalidate every time — they change during feedback
// rounds, and a stale app.js/css is the „I don't see the fix" bug (the
// browser would otherwise serve them from cache for an hour). Vendored deps
// (node_modules) and the model files stay cached: they never change.
const APP_REVALIDATE = new Set(['/js/app.js', '/css/base.css', '/css/themes.css']);

function serveFile(filePath, req, res, finish) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      finish(404, 0);
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const rel = '/' + path.relative(ROOT, filePath).split(path.sep).join('/');
    const revalidate = ext === '.html' || ext === '.svg' || APP_REVALIDATE.has(rel);
    const lm = stat.mtime.toUTCString();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': revalidate ? 'no-cache' : 'public, max-age=3600',
      // the validator that makes `no-cache` cheap: an unchanged file answers
      // 304 instead of re-downloading (matters for the ~1 MB bundles)
      'Last-Modified': lm,
      // Cross-origin isolation: enables SharedArrayBuffer so ONNX Runtime's
      // threaded WASM backend can run. 'credentialless' keeps no-cors external
      // images (Open Library / Google Books covers) loadable without CORP headers.
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    };
    if (revalidate && req.headers['if-modified-since'] === lm) {
      res.writeHead(304, headers);
      res.end();
      finish(304, 0);
      return;
    }
    res.writeHead(200, headers);
    const stream = fs.createReadStream(filePath);
    stream.on('error', (e) => {
      console.error('[bibleoteca] stream error:', e.message);
      res.destroy();
    });
    stream.pipe(res);
    res.on('close', () => finish(200, stat.size));
  });
}

const server = http.createServer((req, res) => {
  const t0 = Date.now();
  const finish = (status, bytes) => {
    const ms = Date.now() - t0;
    const size = bytes ? ` (${(bytes / 1e6).toFixed(1)} MB)` : '';
    console.log(`[bibleoteca] ${status} ${req.method} ${req.url}${size} ${ms}ms`);
  };

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 Bad Request');
    return finish(400, 0);
  }

  // confine everything to ROOT (no ../ escapes)
  const filePath = path.normalize(path.join(ROOT, pathname));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return finish(403, 0);
  }

  fs.stat(filePath, (err, stat) => {
    serveFile(err || !stat.isDirectory() ? filePath : path.join(filePath, 'index.html'), req, res, finish);
  });
});

server.listen(PORT, () => {
  console.log(`[bibleoteca] serving ${ROOT}`);
  console.log(`[bibleoteca] open http://localhost:${PORT}/`);
});
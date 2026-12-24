import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

// ---------- Hardening ----------
app.disable('x-powered-by');
app.disable('etag');
app.set('trust proxy', 1);

const CSP = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com https://apis.google.com https://www.gstatic.com https://ssl.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.googleusercontent.com https://*.gstatic.com https://accounts.google.com",
  "connect-src 'self' https://fifth-mote-0m2sj.firebaseapp.com https://accounts.google.com https://apis.google.com https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://sheets.googleapis.com https://www.googleapis.com https://content.googleapis.com https://oauth2.googleapis.com https://fonts.googleapis.com https://fonts.gstatic.com https://www.gstatic.com",
  "frame-src https://accounts.google.com https://fifth-mote-0m2sj.firebaseapp.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  'upgrade-insecure-requests',
].join('; ');

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), interest-cohort=()'
  );
  // Needed so Google/Firebase popup sign-in keeps working while isolating the app
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  next();
});

// Only safe, read-only HTTP methods are accepted
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).type('text/plain').send('Method Not Allowed');
  }
  next();
});

// Reject dotfiles / traversal-looking / null-byte paths early
app.use((req, res, next) => {
  let decoded = '';
  try {
    decoded = decodeURIComponent(req.path);
  } catch {
    return res.status(400).type('text/plain').send('Bad Request');
  }
  if (
    decoded.includes('\0') ||
    decoded.includes('..') ||
    decoded.includes('\\') ||
    /(^|\/)\.[^/]/.test(decoded)
  ) {
    return res.status(404).type('text/plain').send('Not Found');
  }
  next();
});

// Minimal in-memory rate limiter (per IP) as a cheap DoS/brute-force brake
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 600;
const hits = new Map();
app.use((req, res, next) => {
  const now = Date.now();
  const ip = req.ip || 'unknown';
  const entry = hits.get(ip);
  if (!entry || now - entry.start > WINDOW_MS) {
    hits.set(ip, { start: now, count: 1 });
  } else {
    entry.count += 1;
    if (entry.count > MAX_REQUESTS) {
      res.setHeader('Retry-After', '60');
      return res.status(429).type('text/plain').send('Too Many Requests');
    }
  }
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (now - v.start > WINDOW_MS) hits.delete(k);
  }
  next();
});

app.get('/api/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ status: 'ok', service: 'gharemeen-portal' });
});

// Unknown API routes must never fall through to the SPA
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'not_found' });
});

const distDir = path.join(__dirname, 'dist');

app.use(
  express.static(distDir, {
    index: false,
    dotfiles: 'deny',
    etag: false,
    setHeaders: (res, filePath) => {
      const base = path.basename(filePath);
      if (base === 'sw.js' || base === 'index.html' || base === 'manifest.json') {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
      if (base === 'sw.js') {
        res.setHeader('Service-Worker-Allowed', '/');
      }
    },
  })
);

// SPA fallback only for extension-less navigation routes; missing files are real 404s
app.get('*', (req, res) => {
  if (path.extname(req.path)) {
    return res.status(404).type('text/plain').send('Not Found');
  }
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.sendFile(path.join(distDir, 'index.html'));
});

// Never leak stack traces
app.use((err, _req, res, _next) => {
  console.error(err && err.message ? err.message : err);
  res.status(500).type('text/plain').send('Internal Server Error');
});

app.listen(port, host, () => {
  console.log(`Server listening at http://localhost:${port}`);
});

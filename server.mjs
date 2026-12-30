// Serves the VibeCheck web app: the Expo web build in ./dist, with security headers.
// All data goes straight from the browser to Supabase, the same database the phone app uses.
// This server holds no keys and no user data.
import compression from 'compression';
import express from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DIST = join(here, 'dist');
const PORT = Number(process.env.PORT) || 10000;

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('No web build in ./dist. Run: npx expo export --platform web --output-dir web/dist');
  process.exit(1);
}

// The build step writes the Supabase address here, so the security policy allows exactly that host.
// SUPABASE_URL in the environment wins, for a manual setup.
function supabaseHost() {
  const raw = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || readConfig().supabaseUrl || '';
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' ? u.host : '';
  } catch {
    return '';
  }
}
function readConfig() {
  try {
    return JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'));
  } catch {
    return {};
  }
}

const sb = supabaseHost();
const connect = [
  "'self'",
  // Supabase: data, sign-in, storage and live chat.
  sb ? `https://${sb} wss://${sb}` : 'https://*.supabase.co wss://*.supabase.co',
  // The map tiles and style.
  'https://tiles.openfreemap.org',
  // Finding your city for "near me" (also used by the demo).
  'https://photon.komoot.io https://nominatim.openstreetmap.org',
  // The demo looks titles and places up straight from these free sources. Signed-in users go through Supabase.
  'https://api.tvmaze.com https://en.wikipedia.org https://openlibrary.org https://covers.openlibrary.org',
  'https://overpass-api.de https://overpass.private.coffee https://maps.mail.ru',
  'https://api.themoviedb.org https://www.googleapis.com https://places.googleapis.com',
  // Files you pick (backup import) are read as blob or data links.
  'blob: data:',
].join(' ');

const CSP = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' lets the page start WebAssembly (Skia draws the effects with it). It does not allow eval of text.
  "script-src 'self' 'wasm-unsafe-eval'",
  // react-native-web writes its styles into the page at run time.
  "style-src 'self' 'unsafe-inline'",
  // Posters, avatars and place photos come from many hosts, all over https.
  "img-src 'self' data: blob: https:",
  "media-src 'self' https: blob:",
  "font-src 'self' data:",
  `connect-src ${connect}`,
  // The map draws in a worker it creates from a blob.
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  // Trailers.
  'frame-src https://www.youtube.com https://www.youtube-nocookie.com',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');
const PROD = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
// Render puts a proxy in front, so the real scheme is in X-Forwarded-Proto.
app.set('trust proxy', 1);
app.use(compression());

app.use((req, res, next) => {
  // Plain http goes to https. Render already serves https, this covers any direct hit.
  if (PROD && req.headers['x-forwarded-proto'] === 'http') {
    return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
  }
  res.set({
    // Over https (on Render) every request must stay https. Not locally, where the site runs on plain http.
    'Content-Security-Policy': PROD ? `${CSP}; upgrade-insecure-requests` : CSP,
    ...(PROD ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // Location only for this site (the friends map). Microphone for voice messages. No camera.
    'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(self), payment=(), usb=()',
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
  next();
});

app.get('/healthz', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ ok: true });
});

// Built files have a content hash in their name, so they never change: cache them for a year.
app.use(
  '/_expo',
  express.static(join(DIST, '_expo'), { immutable: true, maxAge: '365d', index: false, fallthrough: false }),
);
app.use(
  '/assets',
  express.static(join(DIST, 'assets'), { immutable: true, maxAge: '365d', index: false, fallthrough: false }),
);
// Always the latest worker, so a fix to notifications reaches everyone.
app.get('/sw.js', (_req, res) => res.set('Cache-Control', 'no-cache').sendFile(join(DIST, 'sw.js')));
// Everything else at the top level (icons, manifest): cache for a day.
app.use(express.static(DIST, { index: false, maxAge: '1d' }));

// Every other page is a screen of the app. Send the app shell and let the app pick the screen.
const shell = readFileSync(join(DIST, 'index.html'));
app.get('/{*path}', (req, res) => {
  // A missing file (a path with a file extension) is a real 404, not the app.
  if (/\.[a-z0-9]{2,5}$/i.test(req.path)) return res.status(404).type('text').send('Not found');
  res.set('Cache-Control', 'no-cache').type('html').send(shell);
});

// Anything that is not GET or HEAD has nothing to do here.
app.use((_req, res) => res.status(405).type('text').send('Method not allowed'));

app.listen(PORT, () => console.log(`VibeCheck web on port ${PORT}${sb ? `, Supabase at ${sb}` : ', demo mode (no Supabase address)'}`));

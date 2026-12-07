// Live check of restaurants and activities from OpenStreetMap. Run: node --experimental-strip-types scripts/check-osm.ts
import { freeDetails, freeSearch, freeTrending, geocodeCity } from '../supabase/functions/_shared/freeMedia.ts';

let fails = 0;
const near = await geocodeCity('Dubai');
console.log('geocode Dubai', near);
if (!near) fails++;
const shimla = await geocodeCity('Shimla');
console.log('geocode Shimla', shimla);
for (const [cat, q, where] of [
  ['experience', 'escape room', near],
  ['experience', 'water park', near],
  ['food', 'biryani', near],
  ['food', 'cafe', shimla],
  ['food', 'Wake and Bake', shimla],
] as const) {
  const t0 = Date.now();
  const rows = await freeSearch(q, [cat], { near: where ?? undefined }).catch((e) => (console.log('ERR', e), []));
  console.log(`\n${cat} "${q}": ${rows.length} in ${Date.now() - t0}ms`);
  for (const r of rows.slice(0, 5)) console.log('  ', r.external_id, r.title, '|', r.subtitle, '|', r.genres?.join(','));
  if (!rows.length) fails++;
  if (rows[0]) {
    const d = await freeDetails('osm', rows[0].external_id, cat).catch((e) => (console.log('ERR details', e), null));
    console.log('   details:', d?.facts.map((f) => `${f.label}=${f.value}`).join('; '), d?.coords, d?.links.map((l) => l.label).join(','));
  }
}
for (const cat of ['food', 'experience'] as const) {
  const t0 = Date.now();
  const rows = await freeTrending(cat, { near: shimla ?? undefined });
  console.log(`\nnearby ${cat} Shimla: ${rows.length} in ${Date.now() - t0}ms`, rows.slice(0, 6).map((r) => r.title).join(' | '));
}
for (const u of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']) {
  const t0 = Date.now();
  const r = await fetch(u, { method: 'POST', headers: { 'User-Agent': 'Nextflix/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent('[out:json];node(around:500,31.104,77.17)[amenity=cafe];out 3;') }).then((r) => `${r.status}`).catch((e) => String(e));
  console.log('mirror', u, r, Date.now() - t0, 'ms');
}
process.exit(fails ? 1 : 0);

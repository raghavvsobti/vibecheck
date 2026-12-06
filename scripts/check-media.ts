// Live check of the free media sources. Run: node --experimental-strip-types scripts/check-media.ts
import { freeDetails, freeSearch, imageHeaders, type MediaCategory } from '../supabase/functions/_shared/freeMedia.ts';

const cases: [MediaCategory, string, string][] = [
  ['movie', 'dune part two', 'IN'],
  ['movie', '3 idiots', 'IN'],
  ['tv', 'panchayat', 'IN'],
  ['tv', 'ramayan', 'IN'],
  ['tv', 'breaking bad', 'IN'],
  ['movie', 'interstellar', 'IN'],
  ['book', 'sapiens', 'IN'],
  ['book', 'wings of fire kalam', 'IN'],
  ['place', 'taj mahal', 'IN'],
  ['place', 'kyoto', 'IN'],
  ['game', 'elden ring', 'IN'],
  ['game', 'gta v', 'IN'],
];

async function status(url?: string) {
  if (!url) return 'none';
  try {
    const r = await fetch(url, { headers: imageHeaders(url) ?? {} });
    return `${r.status} ${r.headers.get('content-type')}`;
  } catch (e) {
    return `ERR ${e}`;
  }
}

let fails = 0;
for (const [cat, q, cc] of cases) {
  await new Promise((r) => setTimeout(r, 1500));
  const t = Date.now();
  const rows = await freeSearch(q, [cat], { country: cc });
  console.log(`\n=== ${cat} "${q}" -> ${rows.length} results in ${Date.now() - t}ms`);
  for (const r of rows.slice(0, 3)) console.log(`  - [${r.source}:${r.external_id}] ${r.title} | ${r.subtitle} | img ${r.image_url ? 'yes' : 'no'}`);
  if (!rows.length) {
    fails++;
    continue;
  }
  const top = rows[0];
  console.log(`  image: ${await status(top.image_url ?? undefined)}  ${top.image_url}`);
  try {
    const info = await freeDetails(top.source, top.external_id, cat, { country: cc });
    console.log(`  desc: ${(info.description ?? '').slice(0, 140).replace(/\n/g, ' ')}`);
    console.log(`  tagline: ${info.tagline ?? ''} | tags: ${info.tags.join(', ')} | rating: ${info.rating ? `${info.rating.value}/${info.rating.max}` : '-'}`);
    console.log(`  facts: ${info.facts.map((f) => `${f.label}=${f.value}`).join('; ')}`);
    console.log(`  people: ${info.people.slice(0, 3).map((p) => `${p.name}${p.image ? '*' : ''}`).join(', ')} | images: ${info.images.length} | streaming: ${info.streaming.join(', ')}`);
    console.log(`  trailer: ${info.trailer?.url ?? info.trailer?.youtube ?? '-'} | coords: ${info.coords ? `${info.coords.lat},${info.coords.lon}` : '-'} | links: ${info.links.map((l) => l.label).join(', ')}`);
    console.log(`  hero: ${await status(info.backdrop_url ?? info.image_url)}  ${info.backdrop_url ?? info.image_url}`);
    if (info.images[0]) console.log(`  gallery[0]: ${await status(info.images[0])}`);
    if (info.trailer?.url) console.log(`  trailer url: ${await status(info.trailer.url)}`);
  } catch (e) {
    fails++;
    console.log(`  DETAILS FAILED: ${e}`);
  }
}
console.log(`\nDONE fails=${fails}`);

// Trending
const { freeTrending } = await import('../supabase/functions/_shared/freeMedia.ts');
for (const cat of ['movie', 'tv', 'book', 'game', 'place'] as const) {
  await new Promise((r) => setTimeout(r, 1500));
  const rows = await freeTrending(cat, { country: 'IN' });
  const withImg = rows.filter((r) => r.image_url).length;
  console.log(`TREND ${cat}: ${rows.length} items, ${withImg} with images: ${rows.slice(0, 6).map((r) => r.title).join(' | ')}`);
  if (rows[0]?.image_url) console.log(`TREND ${cat} image: ${await status(rows[0].image_url)}`);
}


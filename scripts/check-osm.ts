// Live check of smart search, restaurants, countries and adventures. Run: node --experimental-strip-types scripts/check-osm.ts
import { freeSearch, geocodeCity } from '../supabase/functions/_shared/freeMedia.ts';

const dubai = await geocodeCity('Dubai');
const delhi = await geocodeCity('New Delhi');
const show = async (cat: any, q: string, near?: any) => {
  const t0 = Date.now();
  const rows = await freeSearch(q, [cat], { near: near ?? undefined, country: 'IN' }).catch((e) => (console.log('ERR', e), []));
  console.log(`${cat} "${q}" ${rows.length} ${Date.now() - t0}ms →`, rows.slice(0, 4).map((r) => `${r.title} [${r.subtitle ?? ''}]${r.image_url ? ' img' : ''}`).join(' | '));
};
await show('food', 'habib beirut', dubai);
await show('food', 'habib beirt', dubai);
await show('food', 'xero', delhi);
await show('food', 'xero degrees', delhi);
await show('movie', 'intersteller');
await show('movie', 'dark night');
await show('tv', 'panchyat');
await show('book', 'sapeins');
await show('book', 'atomik habits');
await show('place', 'taj mehal');
await show('game', 'eldn ring');
await show('country', 'uae');
await show('country', 'thialand');
await show('adventure', 'sky dive');
await show('adventure', 'bungy');
await show('adventure', 'river rafting');

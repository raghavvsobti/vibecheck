// Checks the UAE places guide. Run: node --experimental-strip-types scripts/check-guide.ts
import { guideRows, guideSearch } from '../supabase/functions/_shared/guide.ts';
import { UAE_PLACES } from '../supabase/functions/_shared/uae.ts';

let fails = 0;
const ok = (name: string, pass: boolean) => {
  if (!pass) fails++;
  console.log(pass ? 'ok  ' : 'FAIL', name);
};
const count = (f: (p: (typeof UAE_PLACES)[number]) => string) => new Set(UAE_PLACES.map(f)).size === UAE_PLACES.length;
ok('ids are unique', count((p) => `${p.source}:${p.id}`));
ok('titles are unique', count((p) => p.title));
ok('pins sit in the UAE', UAE_PLACES.every((p) => p.lat === undefined || (p.lat > 22.5 && p.lat < 26.2 && p.lon! > 51.4 && p.lon! < 56.5)));
ok('prices go from low to high', UAE_PLACES.every((p) => p.price[0] <= p.price[1]));
ok('Commons photos name their author', UAE_PLACES.every((p) => !p.image?.includes('/commons/') || p.source === 'wikipedia' || !!p.credit));
for (const cat of ['place', 'experience', 'food'] as const) {
  ok(`${cat}: picks for Dubai`, guideRows(cat, { lat: 25.24, lon: 55.3 }).length >= 15);
  ok(`${cat}: nothing for Delhi`, guideRows(cat, { lat: 28.6, lon: 77.2 }, 'AE').length === 0);
}
ok('finds "fort fujairah"', guideSearch('fort fujairah', ['place']).some((r) => r.title === 'Fujairah Fort'));
ok('leaves "taj mahal" alone', guideSearch('taj mahal', ['place', 'experience', 'food']).length === 0);
process.exit(fails ? 1 : 0);

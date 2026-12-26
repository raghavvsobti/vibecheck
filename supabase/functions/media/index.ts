// Media search, details, trending and genres for VibeCheck.
/// <reference lib="deno.ns" />
// Edge Function: search and details for movies, TV, books, games and places.
// Deploy: supabase functions deploy media
// Secrets (all optional): TMDB_READ_TOKEN, GOOGLE_BOOKS_KEY, GOOGLE_PLACES_KEY, TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET
// With no keys, free sources cover everything: Wikipedia (movies, places, games), TVmaze (TV), Open Library (books).
// A key upgrades that category: TMDB adds trailers and where to watch, Google Places adds live place photos.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { goodEnough, matchScore, spellSuggest } from '../_shared/smartSearch.ts';
import { cuisineTags, LANGS } from '../_shared/taste.ts';
import { emptyInfo, freeDetails, freeSearch, freeTrending, isFreeSource, nearbyCuisines, normGenres, stripHtml, type MediaInfo } from '../_shared/freeMedia.ts';

// deno-lint-ignore no-explicit-any
type Admin = ReturnType<typeof createClient<any>>;
type Category = 'movie' | 'tv' | 'book' | 'game' | 'place' | 'experience' | 'food' | 'country' | 'adventure';
type Near = { lat: number; lon: number };
const CATS: Category[] = ['movie', 'tv', 'book', 'game', 'place', 'experience', 'food', 'country', 'adventure'];

/** A lat/lon from the request, or undefined when it is missing or out of range. */
function nearOf(v: any): Near | undefined {
  const lat = Number(v?.lat), lon = Number(v?.lon);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : undefined;
}
type Row = {
  category: Category;
  source: string;
  external_id: string;
  title: string;
  subtitle?: string | null;
  image_url?: string | null;
  backdrop_url?: string | null;
  trailer_key?: string | null;
  genres?: string[];
  lat?: number;
  lon?: number;
};

// TMDB genre ids (movie and TV) to names; normGenres then maps them to the app's list.
const TMDB_GENRES: Record<number, string> = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary', 18: 'Drama', 10751: 'Family',
  14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Science Fiction',
  53: 'Thriller', 10752: 'War', 37: 'Western', 10759: 'Action & Adventure', 10762: 'Kids', 10765: 'Sci-Fi & Fantasy', 10768: 'War & Politics',
};
const tmdbGenres = (ids: number[] | undefined, kind: Category) => normGenres((ids ?? []).map((i) => TMDB_GENRES[i]), kind);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const env = (k: string) => Deno.env.get(k) ?? '';
const TMDB = 'https://api.themoviedb.org/3';
const tmdbHeaders = () => ({ Authorization: `Bearer ${env('TMDB_READ_TOKEN')}`, Accept: 'application/json' });

async function getJson(url: string, init?: RequestInit) {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r.json();
}

// Providers -----------------------------------------------------------------

async function searchTmdb(q: string, want: Category[]): Promise<Row[]> {
  if (!env('TMDB_READ_TOKEN')) return [];
  const data = await getJson(`${TMDB}/search/multi?query=${encodeURIComponent(q)}&include_adult=false`, { headers: tmdbHeaders() });
  return (data.results ?? [])
    .filter((r: any) => (r.media_type === 'movie' || r.media_type === 'tv') && want.includes(r.media_type))
    .slice(0, 10)
    .map((r: any): Row => {
      const date: string = r.release_date ?? r.first_air_date ?? '';
      return {
        category: r.media_type,
        source: 'tmdb',
        external_id: `${r.media_type}:${r.id}`,
        title: r.title ?? r.name,
        subtitle: date ? date.slice(0, 4) : null,
        image_url: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : null,
        backdrop_url: r.backdrop_path ? `https://image.tmdb.org/t/p/w780${r.backdrop_path}` : null,
        genres: tmdbGenres(r.genre_ids, r.media_type),
      };
    });
}

async function searchPlaces(q: string): Promise<Row[]> {
  const key = env('GOOGLE_PLACES_KEY');
  if (!key) return [];
  const data = await getJson('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress' },
    body: JSON.stringify({ textQuery: q, pageSize: 10 }),
  });
  return (data.places ?? []).map((p: any): Row => ({
    category: 'place',
    source: 'google_places',
    external_id: p.id,
    title: p.displayName?.text ?? 'Place',
    subtitle: p.formattedAddress ?? null,
  }));
}

let twitch: { token: string; exp: number } | null = null;
async function twitchToken(): Promise<string> {
  if (twitch && twitch.exp > Date.now() + 60_000) return twitch.token;
  const r = await getJson(`https://id.twitch.tv/oauth2/token?client_id=${env('TWITCH_CLIENT_ID')}&client_secret=${env('TWITCH_CLIENT_SECRET')}&grant_type=client_credentials`, { method: 'POST' });
  twitch = { token: r.access_token, exp: Date.now() + r.expires_in * 1000 };
  return twitch.token;
}

async function searchGames(q: string): Promise<Row[]> {
  if (!env('TWITCH_CLIENT_ID') || !env('TWITCH_CLIENT_SECRET')) return [];
  const safe = q.replace(/["\;]/g, ' ');
  const data = await getJson('https://api.igdb.com/v4/games', {
    method: 'POST',
    headers: { 'Client-ID': env('TWITCH_CLIENT_ID'), Authorization: `Bearer ${await twitchToken()}` },
    body: `search "${safe}"; fields name,first_release_date,cover.image_id,artworks.image_id,genres.name,themes.name; limit 10;`,
  });
  return data.map((g: any): Row => ({
    category: 'game',
    source: 'igdb',
    external_id: String(g.id),
    title: g.name,
    subtitle: g.first_release_date ? String(new Date(g.first_release_date * 1000).getUTCFullYear()) : null,
    image_url: g.cover?.image_id ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${g.cover.image_id}.jpg` : null,
    backdrop_url: g.artworks?.[0]?.image_id ? `https://images.igdb.com/igdb/image/upload/t_1080p/${g.artworks[0].image_id}.jpg` : null,
    genres: normGenres([...(g.genres ?? []), ...(g.themes ?? [])].map((x: any) => x.name), 'game'),
  }));
}

// Handlers ------------------------------------------------------------------

/**
 * Search that forgives typos: rank by closeness to what was typed, retry with Wikipedia's spelling suggestion when
 * nothing is close, and add titles other people already saved whose names are similar (trigram match in the database).
 */
async function search(admin: Admin, q: string, categories: Category[] | undefined, country: string, near?: Near) {
  // The spelling check runs alongside the first search, so it adds little wait.
  const [first, fix] = await Promise.all([collect(q, categories, country, near), spellSuggest(q)]);
  let rows = first;
  // Search again with the fixed spelling unless the first results already hold a close match for it.
  if (fix && !goodEnough(first, fix, (r) => r.title)) {
    const more = await collect(fix, categories, country, near);
    const seen = new Set(more.map((r) => `${r.source}:${r.external_id}`));
    rows = [...more, ...first.filter((r) => !seen.has(`${r.source}:${r.external_id}`))];
  }
  const items = await persist(admin, rows);
  const { data: cached } = await admin.rpc('search_items', { q: fix ?? q, cats: categories?.length ? categories : null, lim: 12 });
  const have = new Set(items.map((i: any) => i.id));
  const all = [...items, ...((cached ?? []) as any[]).filter((i) => !have.has(i.id))];
  const exact = all.some((it: any) => matchScore(it.title, q) >= 0.95);
  return all
    .map((it: any, i) => ({ it, i, s: Math.max(matchScore(it.title, q), fix ? matchScore(it.title, fix) + (exact ? -0.1 : 0.05) : 0) }))
    .filter((x) => x.s >= 0.3 || x.i < 8)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, 30)
    .map((x) => x.it);
}

async function collect(q: string, categories: Category[] | undefined, country: string, near?: Near): Promise<Row[]> {
  const paidPlaces = !!env('GOOGLE_PLACES_KEY');
  // "All" skips Google Places, which bills each call. Free Wikipedia places are fine in "All".
  const want: Category[] = categories?.length ? categories : ['movie', 'tv', 'book', 'game', 'country', 'adventure', ...(paidPlaces ? [] : (['place'] as Category[]))];
  const wantsPlace = want.includes('place');
  // Restaurants and activities come from OpenStreetMap, which is free.
  const free: Category[] = want.filter((c) => c === 'food' || c === 'experience' || c === 'country' || c === 'adventure');
  const jobs: Promise<Row[]>[] = [];
  if (env('TMDB_READ_TOKEN') && (want.includes('movie') || want.includes('tv'))) jobs.push(searchTmdb(q, want));
  else free.push(...want.filter((c) => c === 'movie' || c === 'tv'));
  if (want.includes('book')) free.push('book');
  if (want.includes('game')) {
    if (env('TWITCH_CLIENT_ID') && env('TWITCH_CLIENT_SECRET')) jobs.push(searchGames(q));
    else free.push('game');
  }
  if (wantsPlace) {
    if (paidPlaces && q.length >= 3) jobs.push(searchPlaces(q));
    else if (!paidPlaces) free.push('place');
  }
  if (free.length) jobs.push(freeSearch(q, free, { country, near, booksKey: env('GOOGLE_BOOKS_KEY') || undefined }) as Promise<Row[]>);

  // One failing provider must not break the rest.
  const settled = await Promise.allSettled(jobs);
  const seen = new Set<string>();
  const rows: Row[] = [];
  for (const s of settled) {
    if (s.status === 'rejected') {
      console.error(String(s.reason));
      continue;
    }
    for (const r of s.value) {
      const k = `${r.source}:${r.external_id}`;
      if (!seen.has(k)) {
        seen.add(k);
        // Drop null fields so a later search never wipes data a details call filled in.
        rows.push(Object.fromEntries(Object.entries(r).filter(([, v]) => v != null)) as Row);
      }
    }
  }
  return rows;
}

/** Saves new items (never overwrites existing ones) and returns their rows in the given order. */
async function persist(admin: Admin, rows: Row[]) {
  if (rows.length === 0) return [];
  // Insert new items only. Existing rows keep the trailer and other fields a details call filled in.
  let { error } = await admin.from('items').upsert(rows, { onConflict: 'source,external_id', ignoreDuplicates: true });
  if (error && /\b(lat|lon)\b/.test(error.message)) {
    // The database has no map columns yet. Save without them so search keeps working.
    rows = rows.map(({ lat: _a, lon: _o, ...r }) => r);
    ({ error } = await admin.from('items').upsert(rows, { onConflict: 'source,external_id', ignoreDuplicates: true }));
  }
  if (error) throw new Error(error.message);
  const out: any[] = [];
  for (const source of [...new Set(rows.map((r) => r.source))]) {
    const ids = rows.filter((r) => r.source === source).map((r) => r.external_id);
    const { data, error: e2 } = await admin.from('items').select('*').eq('source', source).in('external_id', ids);
    if (e2) throw new Error(e2.message);
    out.push(...(data ?? []));
  }
  // Fill genres on items saved before genres existed. Never overwrites genres already there.
  const byKey = new Map(rows.map((r) => [`${r.source}:${r.external_id}`, r]));
  for (const it of out) {
    const fresh = byKey.get(`${it.source}:${it.external_id}`)?.genres;
    if ((!it.genres || it.genres.length === 0) && fresh?.length) {
      await admin.from('items').update({ genres: fresh }).eq('id', it.id);
      it.genres = fresh;
    }
    // Same for a missing photo.
    const photo = byKey.get(`${it.source}:${it.external_id}`)?.image_url;
    if (!it.image_url && photo) {
      await admin.from('items').update({ image_url: photo }).eq('id', it.id);
      it.image_url = photo;
    }
    // Same for the spot on the map.
    const row = byKey.get(`${it.source}:${it.external_id}`);
    if (it.lat == null && 'lat' in it && row?.lat != null && row.lon != null) {
      await admin.from('items').update({ lat: row.lat, lon: row.lon }).eq('id', it.id);
      it.lat = row.lat;
      it.lon = row.lon;
    }
  }
  // Keep provider order: TMDB, books, games, places.
  const order = new Map(rows.map((r, i) => [`${r.source}:${r.external_id}`, i]));
  return out.sort((a, b) => (order.get(`${a.source}:${a.external_id}`) ?? 0) - (order.get(`${b.source}:${b.external_id}`) ?? 0));
}


async function trendingTmdb(kind: 'movie' | 'tv'): Promise<Row[]> {
  const d = await getJson(`${TMDB}/trending/${kind}/week`, { headers: tmdbHeaders() });
  return ((d.results ?? []) as any[]).slice(0, 18).map((r): Row => {
    const date: string = r.release_date ?? r.first_air_date ?? '';
    return {
      category: kind,
      source: 'tmdb',
      external_id: `${kind}:${r.id}`,
      title: r.title ?? r.name,
      subtitle: date ? date.slice(0, 4) : null,
      image_url: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : null,
      backdrop_url: r.backdrop_path ? `https://image.tmdb.org/t/p/w780${r.backdrop_path}` : null,
      genres: tmdbGenres(r.genre_ids, kind),
    };
  });
}

/** Trending items for the given categories: TMDB for movies and TV when its key is set, free sources otherwise. */
async function trending(admin: Admin, categories: Category[], country: string, near?: Near) {
  const jobs = categories.map((c) =>
    (c === 'movie' || c === 'tv') && env('TMDB_READ_TOKEN') ? trendingTmdb(c) : (freeTrending(c, { country, near }) as Promise<Row[]>),
  );
  const settled = await Promise.allSettled(jobs);
  const lists = settled.map((x) => (x.status === 'fulfilled' ? x.value : []));
  // Interleave the categories so a mixed list (movies and TV) alternates.
  const rows: Row[] = [];
  for (let i = 0; i < 18; i++) for (const l of lists) if (l[i]) rows.push(Object.fromEntries(Object.entries(l[i]).filter(([, v]) => v != null)) as Row);
  return persist(admin, rows.slice(0, 24));
}

// Suggestions ----------------------------------------------------------------

// App genre names back to TMDB ids. TV merges some of them.
const GENRE_IDS: Record<'movie' | 'tv', Record<string, number>> = {
  movie: { Action: 28, Adventure: 12, Animation: 16, Comedy: 35, Crime: 80, Documentary: 99, Drama: 18, Family: 10751, Fantasy: 14, History: 36, Horror: 27, Music: 10402, Mystery: 9648, Romance: 10749, 'Science Fiction': 878, Thriller: 53 },
  tv: { Action: 10759, Adventure: 10759, Animation: 16, Comedy: 35, Crime: 80, Documentary: 99, Drama: 18, Family: 10751, Fantasy: 10765, Mystery: 9648, 'Science Fiction': 10765 },
};

const tmdbRow = (r: any, kind: 'movie' | 'tv'): Row => {
  const date: string = r.release_date ?? r.first_air_date ?? '';
  return {
    category: kind,
    source: 'tmdb',
    external_id: `${kind}:${r.id}`,
    title: r.title ?? r.name,
    subtitle: date ? date.slice(0, 4) : null,
    image_url: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : null,
    backdrop_url: r.backdrop_path ? `https://image.tmdb.org/t/p/w780${r.backdrop_path}` : null,
    genres: tmdbGenres(r.genre_ids, kind),
  };
};

async function tmdbList(path: string, kind: 'movie' | 'tv', max: number): Promise<Row[]> {
  const d = await getJson(`${TMDB}/${path}`, { headers: tmdbHeaders() });
  return ((d.results ?? []) as any[]).filter((r) => r.poster_path && !r.adult).slice(0, max).map((r) => tmdbRow(r, kind));
}

const settledRows = async (jobs: Promise<Row[]>[]) =>
  (await Promise.allSettled(jobs)).map((s) => {
    if (s.status === 'rejected') console.error(String(s.reason));
    return s.status === 'fulfilled' ? s.value : [];
  });
/** One from each list in turn, without repeats, so no single source fills the top. */
function weave(lists: Row[][], max: number): Row[] {
  const seen = new Set<string>();
  const out: Row[] = [];
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++)
    for (const l of lists) {
      const r = l[i];
      const k = r && `${r.source}:${r.external_id}`;
      if (!r || seen.has(k)) continue;
      seen.add(k);
      out.push(Object.fromEntries(Object.entries(r).filter(([, v]) => v != null)) as Row);
    }
  return out.slice(0, max);
}

/** Famous movies and shows in your languages, for "have you seen these". Most voted on TMDB means most people know them. */
async function starter(admin: Admin, langs: string[], genres: string[], country: string) {
  if (!env('TMDB_READ_TOKEN')) return trending(admin, ['movie', 'tv'], country);
  const jobs = (langs.length ? langs : ['en', 'hi']).slice(0, 4).flatMap((lang) =>
    (['movie', 'tv'] as const).map((kind) => {
      const ids = [...new Set(genres.map((g) => GENRE_IDS[kind][g]).filter(Boolean))];
      const g = ids.length ? `&with_genres=${ids.join('%7C')}` : '';
      return tmdbList(`discover/${kind}?include_adult=false&sort_by=vote_count.desc&with_original_language=${lang}${g}`, kind, 14);
    }),
  );
  return persist(admin, weave(await settledRows(jobs), 30));
}

type SuggestInput = { categories: Category[]; genres: string[]; cuisines: string[]; langs: string[]; seeds: string[]; country: string; near?: Near };

/**
 * Things you may like that no friend has mentioned: titles TMDB pairs with ones you loved, well-rated titles in your
 * genres and languages, and restaurants nearby that serve your cuisines. `because` names the title behind a suggestion.
 */
async function suggest(admin: Admin, a: SuggestInput) {
  const lists: Row[][] = [];
  const because = new Map<string, string>();
  const kinds = a.categories.filter((c): c is 'movie' | 'tv' => c === 'movie' || c === 'tv');
  if (kinds.length && env('TMDB_READ_TOKEN')) {
    const { data: seeds } = a.seeds.length ? await admin.from('items').select('id,title,source,external_id').in('id', a.seeds).eq('source', 'tmdb') : { data: [] };
    const fromSeeds = ((seeds ?? []) as any[]).map(async (s) => {
      const [kind, id] = String(s.external_id).split(':') as ['movie' | 'tv', string];
      if (!/^\d+$/.test(id ?? '') || (kind !== 'movie' && kind !== 'tv')) return [];
      const rows = await tmdbList(`${kind}/${id}/recommendations`, kind, 10);
      for (const r of rows) if (!because.has(`${r.source}:${r.external_id}`)) because.set(`${r.source}:${r.external_id}`, s.title);
      return rows;
    });
    const discover = kinds.flatMap((kind) => {
      const ids = [...new Set(a.genres.map((g) => GENRE_IDS[kind][g]).filter(Boolean))];
      if (!ids.length && !a.langs.length) return [];
      return (a.langs.length ? a.langs.slice(0, 3) : ['']).map((lang) =>
        tmdbList(
          `discover/${kind}?include_adult=false&sort_by=popularity.desc&vote_average.gte=6.8&vote_count.gte=${lang === 'en' || !lang ? 300 : 40}${ids.length ? `&with_genres=${ids.join('%7C')}` : ''}${lang ? `&with_original_language=${lang}` : ''}`,
          kind,
          14,
        ),
      );
    });
    lists.push(...(await settledRows([...fromSeeds, ...discover])));
  }
  if (a.categories.includes('food') && a.near && a.cuisines.length) lists.push(...(await settledRows([nearbyCuisines(cuisineTags(a.cuisines), a.near) as Promise<Row[]>])));
  const items = await persist(admin, weave(lists, 45));
  return items.map((it: any) => ({ item: it, because: because.get(`${it.source}:${it.external_id}`) }));
}

async function details(admin: Admin, itemId: string, country: string) {
  const { data: item, error } = await admin.from('items').select('*').eq('id', itemId).single();
  if (error || !item) throw new Error('Item not found');
  const patch: Record<string, unknown> = {};
  let providers: { name: string; type: 'flatrate' | 'rent' | 'buy'; logoUrl?: string; link?: string }[] = [];
  let info: MediaInfo = emptyInfo();

  if (isFreeSource(item.source)) {
    try {
      info = await freeDetails(item.source, item.external_id, item.category, { country, booksKey: env('GOOGLE_BOOKS_KEY') || undefined });
      if (!item.image_url && info.image_url) patch.image_url = info.image_url;
      if (!item.backdrop_url && info.backdrop_url) patch.backdrop_url = info.backdrop_url;
    } catch (e) {
      console.error(String(e));
    }
  }

  if (item.source === 'tmdb' && env('TMDB_READ_TOKEN')) {
    const [kind, id] = String(item.external_id).split(':');
    const [videos, prov, full] = await Promise.allSettled([
      getJson(`${TMDB}/${kind}/${id}/videos`, { headers: tmdbHeaders() }),
      getJson(`${TMDB}/${kind}/${id}/watch/providers`, { headers: tmdbHeaders() }),
      getJson(`${TMDB}/${kind}/${id}?append_to_response=credits,images&include_image_language=null`, { headers: tmdbHeaders() }),
    ]);
    if (full.status === 'fulfilled') {
      const d = full.value;
      const director = (d.credits?.crew ?? []).find((c: any) => c.job === 'Director')?.name ?? (d.created_by ?? []).map((c: any) => c.name).join(', ');
      const mins = d.runtime ?? d.episode_run_time?.[0];
      const date: string | undefined = d.release_date ?? d.first_air_date;
      info = {
        ...emptyInfo(),
        description: d.overview || undefined,
        tagline: d.tagline || undefined,
        tags: (d.genres ?? []).map((g: any) => g.name),
        rating: d.vote_average ? { value: Math.round(d.vote_average * 10) / 10, max: 10, source: 'TMDB' } : undefined,
        facts: [
          ...(director ? [{ label: kind === 'tv' ? 'Created by' : 'Director', value: director }] : []),
          ...(date ? [{ label: 'Released', value: date }] : []),
          ...(mins ? [{ label: kind === 'tv' ? 'Episode length' : 'Runtime', value: mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} min` }] : []),
          ...(d.number_of_seasons ? [{ label: 'Seasons', value: String(d.number_of_seasons) }] : []),
          ...(d.original_language ? [{ label: 'Language', value: String(d.original_language).toUpperCase() }] : []),
        ],
        people: (d.credits?.cast ?? []).slice(0, 12).map((c: any) => ({ name: c.name, role: c.character, image: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : undefined })),
        images: (d.images?.backdrops ?? []).slice(0, 10).map((b: any) => `https://image.tmdb.org/t/p/w780${b.file_path}`),
        links: [{ label: 'TMDB', url: `https://www.themoviedb.org/${kind}/${id}` }],
        credit: 'This product uses the TMDB API but is not endorsed or certified by TMDB.',
      };
    }
    if (videos.status === 'fulfilled') {
      const yt = (videos.value.results ?? []).filter((v: any) => v.site === 'YouTube');
      const best = yt.find((v: any) => v.type === 'Trailer' && v.official) ?? yt.find((v: any) => v.type === 'Trailer') ?? yt[0];
      if (best?.key) {
        patch.trailer_key = best.key;
        info.trailer = { youtube: best.key };
      }
    }
    if (prov.status === 'fulfilled') {
      const region = prov.value.results?.[country] ?? {};
      const link: string | undefined = region.link;
      for (const type of ['flatrate', 'rent', 'buy'] as const) {
        for (const p of region[type] ?? []) {
          if (!providers.some((x) => x.name === p.provider_name)) {
            providers.push({ name: p.provider_name, type, logoUrl: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : undefined, link });
          }
        }
      }
    }
  }

  // Google allows caching place IDs only, and photo links expire. Fetch a fresh photo each time; never store it.
  let photo: string | null = null;
  if (item.source === 'google_places' && env('GOOGLE_PLACES_KEY')) {
    try {
      const key = env('GOOGLE_PLACES_KEY');
      const place = await getJson(`https://places.googleapis.com/v1/places/${item.external_id}`, {
        headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'photos,formattedAddress,location,googleMapsUri' },
      });
      info = {
        ...emptyInfo(),
        facts: place.formattedAddress ? [{ label: 'Address', value: place.formattedAddress }] : [],
        coords: place.location ? { lat: place.location.latitude, lon: place.location.longitude } : undefined,
        links: place.googleMapsUri ? [{ label: 'Google Maps', url: place.googleMapsUri }] : [],
        credit: 'Place data from Google',
      };
      const name: string | undefined = place.photos?.[0]?.name;
      if (name) {
        // skipHttpRedirect returns a plain image URL, so the API key never reaches the app.
        const media = await getJson(`https://places.googleapis.com/v1/${name}/media?maxHeightPx=900&skipHttpRedirect=true`, { headers: { 'X-Goog-Api-Key': key } });
        if (media.photoUri) photo = media.photoUri;
      }
    } catch (e) {
      console.error(String(e));
    }
  }

  // Remember where a place is, so it shows on the map.
  if ('lat' in item && item.lat == null && info.coords && Math.abs(info.coords.lat) <= 90 && Math.abs(info.coords.lon) <= 180) {
    patch.lat = info.coords.lat;
    patch.lon = info.coords.lon;
  }
  if ((!item.genres || item.genres.length === 0) && info.tags.length) patch.genres = normGenres(info.tags, item.category, 4);
  let out = item;
  if (Object.keys(patch).length) {
    const { data } = await admin.from('items').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', itemId).select('*').single();
    if (data) out = data;
  }
  if (photo) out = { ...out, image_url: photo, backdrop_url: photo };
  if (item.source === 'igdb' && env('TWITCH_CLIENT_ID')) {
    try {
      const [g] = await getJson('https://api.igdb.com/v4/games', {
        method: 'POST',
        headers: { 'Client-ID': env('TWITCH_CLIENT_ID'), Authorization: `Bearer ${await twitchToken()}` },
        body: `where id = ${Number(item.external_id)}; fields summary,genres.name,platforms.abbreviation,first_release_date,total_rating,screenshots.image_id,involved_companies.company.name,involved_companies.developer;`,
      });
      if (g) {
        info = {
          ...emptyInfo(),
          description: stripHtml(g.summary),
          tags: (g.genres ?? []).map((x: any) => x.name),
          rating: g.total_rating ? { value: Math.round(g.total_rating) / 10, max: 10, source: 'IGDB' } : undefined,
          facts: [
            ...((g.involved_companies ?? []).find((c: any) => c.developer) ? [{ label: 'Studio', value: (g.involved_companies ?? []).find((c: any) => c.developer).company.name }] : []),
            ...(g.first_release_date ? [{ label: 'Released', value: String(new Date(g.first_release_date * 1000).getUTCFullYear()) }] : []),
            ...((g.platforms ?? []).length ? [{ label: 'Platforms', value: g.platforms.map((p: any) => p.abbreviation).filter(Boolean).join(', ') }] : []),
          ],
          images: (g.screenshots ?? []).slice(0, 10).map((x: any) => `https://images.igdb.com/igdb/image/upload/t_screenshot_big/${x.image_id}.jpg`),
          credit: 'Game data from IGDB',
        };
      }
    } catch (e) {
      console.error(String(e));
    }
  }
  return { item: out, providers, info };
}

// Per-user cap so one person typing cannot burn the API quota. Counted per function instance.
const hits = new Map<string, number[]>();
function limited(userId: string, max: number, windowMs = 60_000) {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(userId, recent);
  return recent.length > max;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const url = env('SUPABASE_URL');
    const asUser = createClient(url, env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } } });
    const { data: u } = await asUser.auth.getUser();
    if (!u.user) return json({ error: 'Sign in required' }, 401);

    const admin = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'));
    const body = await req.json();
    if (limited(u.user.id, body.action === 'search' ? 40 : 60)) return json({ error: 'Too many requests. Wait a minute.' }, 429);
    if (body.action === 'genres') {
      // Fill genres for a few items that were saved before genres existed. The details call does the work.
      const country = /^[A-Z]{2}$/.test(String(body.country)) ? String(body.country) : 'US';
      const ids = (Array.isArray(body.itemIds) ? body.itemIds : []).filter((x: unknown) => typeof x === 'string').slice(0, 8);
      const done: Record<string, string[]> = {};
      for (const id of ids) {
        try {
          const r = await details(admin, id, country);
          done[id] = (r.item as any).genres ?? [];
        } catch (e) {
          console.error(String(e));
        }
      }
      return json({ genres: done });
    }
    if (body.action === 'trending') {
      const country = /^[A-Z]{2}$/.test(String(body.country)) ? String(body.country) : 'US';
      const cats = (Array.isArray(body.categories) ? body.categories : ['movie']).filter((c: Category) => CATS.includes(c)).slice(0, 3);
      return json({ items: await trending(admin, cats, country, nearOf(body.near)) });
    }
    if (body.action === 'starter' || body.action === 'suggest') {
      const country = /^[A-Z]{2}$/.test(String(body.country)) ? String(body.country) : 'US';
      const words = (v: unknown, max: number) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string' && x.length <= 40).slice(0, max);
      const known = LANGS.map((l) => l.code);
      const langs = words(body.langs, 10).filter((l) => known.includes(l));
      const genres = words(body.genres, 15);
      if (body.action === 'starter') return json({ items: await starter(admin, langs, genres, country) });
      const seeds = words(body.seeds, 4).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
      const categories = words(body.categories, 3).filter((c) => CATS.includes(c as Category)) as Category[];
      return json({ suggestions: await suggest(admin, { categories, genres, cuisines: words(body.cuisines, 17), langs, seeds, country, near: nearOf(body.near) }) });
    }
    if (body.action === 'search') {
      const q = String(body.q ?? '').trim().slice(0, 100);
      if (q.length < 2) return json({ items: [] });
      const country = /^[A-Z]{2}$/.test(String(body.country)) ? String(body.country) : 'US';
      const cats = Array.isArray(body.categories) ? body.categories.filter((c: Category) => CATS.includes(c)) : undefined;
      return json({ items: await search(admin, q, cats, country, nearOf(body.near)) });
    }
    if (body.action === 'custom') {
      // Something no source has, like "Desert safari with Arabian Adventures". Saved as your own entry.
      const cat = CATS.includes(body.category) ? (body.category as Category) : 'experience';
      const title = String(body.title ?? '').trim().slice(0, 120);
      if (title.length < 2) return json({ error: 'Give it a name' }, 400);
      const where = String(body.where ?? '').trim().slice(0, 80);
      const kind = String(body.kind ?? '').trim().slice(0, 24);
      const [item] = await persist(admin, [
        { category: cat, source: 'custom', external_id: `${u.user.id}:${crypto.randomUUID()}`, title, subtitle: [kind, where].filter(Boolean).join(' · ') || null, genres: kind ? [kind] : [] } as Row,
      ]);
      return json({ item });
    }
    if (body.action === 'details') {
      const country = /^[A-Z]{2}$/.test(String(body.country)) ? String(body.country) : 'US';
      return json(await details(admin, String(body.itemId), country));
    }
    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    console.error(String(e));
    return json({ error: 'Something went wrong' }, 500);
  }
});

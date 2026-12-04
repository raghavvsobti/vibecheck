// Free media sources that need no API key.
// Used by the app in demo mode and by the media Edge Function when a keyed source is not set up.
//   Movies: iTunes Search API     TV: TVmaze (CC BY-SA)     Books: Google Books, then Open Library
//   Places and games: Wikipedia (CC BY-SA)
/* eslint-disable @typescript-eslint/no-explicit-any */

export type MediaCategory = 'movie' | 'tv' | 'book' | 'game' | 'place' | 'experience';

export type MediaRow = {
  category: MediaCategory;
  source: string;
  external_id: string;
  title: string;
  subtitle?: string | null;
  image_url?: string | null;
  backdrop_url?: string | null;
};

export type MediaInfo = {
  description?: string;
  tagline?: string;
  facts: { label: string; value: string }[];
  tags: string[];
  rating?: { value: number; max: number; source: string };
  images: string[];
  people: { name: string; role?: string; image?: string }[];
  trailer?: { youtube?: string; url?: string };
  links: { label: string; url: string }[];
  streaming: string[];
  coords?: { lat: number; lon: number };
  credit?: string;
  image_url?: string;
  backdrop_url?: string;
};

export type FreeOptions = { country?: string; booksKey?: string };

export const FREE_SOURCES = ['itunes', 'tvmaze', 'google_books', 'openlibrary', 'wikipedia'];
export const isFreeSource = (s: string) => FREE_SOURCES.includes(s);

export const emptyInfo = (): MediaInfo => ({ facts: [], tags: [], images: [], people: [], links: [], streaming: [] });

const WIKI_HEADERS = { 'Api-User-Agent': 'Nextflix/1.0 (https://github.com/raghavvsobti/nextflixapp)' };
const enc = encodeURIComponent;

async function get(url: string, headers?: Record<string, string>, timeoutMs = 9000): Promise<any> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers, signal: ctl.signal });
    if (!r.ok) throw new Error(`${r.status} ${url.split('?')[0]}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

const https = (u?: string | null) => (u ? u.replace(/^http:\/\//, 'https://') : undefined);
const year = (d?: string | null) => (d && /^\d{4}/.test(d) ? d.slice(0, 4) : undefined);
const join = (parts: (string | undefined | null | false)[], sep = ' · ') => parts.filter(Boolean).join(sep) || null;

export function stripHtml(s?: string | null): string | undefined {
  if (!s) return undefined;
  const out = s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return out || undefined;
}

function niceDate(d?: string | null): string | undefined {
  if (!d) return undefined;
  if (/^\d{4}$/.test(d)) return d;
  const t = new Date(d);
  if (Number.isNaN(t.getTime())) return d;
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.getUTCMonth()];
  return /^\d{4}-\d{2}$/.test(d) ? `${m} ${t.getUTCFullYear()}` : `${t.getUTCDate()} ${m} ${t.getUTCFullYear()}`;
}

function runtime(min?: number | null): string | undefined {
  if (!min || min <= 0) return undefined;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h ${m}m` : `${m} min`;
}

const fact = (label: string, value?: string | number | null) => (value === undefined || value === null || value === '' ? [] : [{ label, value: String(value) }]);

// Movies: iTunes -------------------------------------------------------------

const itunesArt = (u?: string) => (u ? u.replace(/\/\d+x\d+bb\.(jpg|png)$/, '/600x900bb.jpg') : undefined);

async function itunesSearch(q: string, country: string): Promise<MediaRow[]> {
  const run = (cc: string) =>
    get(`https://itunes.apple.com/search?term=${enc(q)}&media=movie&entity=movie&limit=12&country=${cc}`).then((d) => (d.results ?? []) as any[]);
  let results = await run(country).catch(() => [] as any[]);
  if (country !== 'US' && results.length < 5) {
    const us = await run('US').catch(() => [] as any[]);
    const seen = new Set(results.map((r) => r.trackId));
    results = [...results, ...us.filter((r) => !seen.has(r.trackId))];
  }
  return results.slice(0, 12).map((r) => ({
    category: 'movie',
    source: 'itunes',
    external_id: String(r.trackId),
    title: r.trackName,
    subtitle: join([year(r.releaseDate), r.primaryGenreName]),
    image_url: itunesArt(r.artworkUrl100) ?? null,
    backdrop_url: null,
  }));
}

async function itunesDetails(id: string, country: string): Promise<MediaInfo> {
  const look = (cc: string) => get(`https://itunes.apple.com/lookup?id=${enc(id)}&country=${cc}`).then((d) => d.results?.[0]);
  const r = (await look(country).catch(() => undefined)) ?? (await look('US'));
  if (!r) throw new Error('Movie not found');
  return {
    ...emptyInfo(),
    description: r.longDescription ?? r.shortDescription,
    tags: r.primaryGenreName ? [r.primaryGenreName] : [],
    facts: [
      ...fact('Director', r.artistName),
      ...fact('Released', niceDate(r.releaseDate)),
      ...fact('Runtime', runtime(r.trackTimeMillis ? r.trackTimeMillis / 60000 : undefined)),
      ...fact('Rated', r.contentAdvisoryRating),
    ],
    trailer: r.previewUrl ? { url: https(r.previewUrl) } : undefined,
    links: r.trackViewUrl ? [{ label: 'Apple TV', url: r.trackViewUrl }] : [],
    credit: 'Movie data from Apple iTunes',
    image_url: itunesArt(r.artworkUrl100),
  };
}

// TV: TVmaze ----------------------------------------------------------------

async function tvmazeSearch(q: string): Promise<MediaRow[]> {
  const d: any[] = await get(`https://api.tvmaze.com/search/shows?q=${enc(q)}`);
  return d.slice(0, 10).map(({ show: s }) => ({
    category: 'tv',
    source: 'tvmaze',
    external_id: String(s.id),
    title: s.name,
    subtitle: join([year(s.premiered), s.webChannel?.name ?? s.network?.name, s.language]),
    image_url: https(s.image?.original ?? s.image?.medium) ?? null,
    backdrop_url: null,
  }));
}

async function tvmazeDetails(id: string): Promise<MediaInfo> {
  const s = await get(`https://api.tvmaze.com/shows/${enc(id)}?embed%5B%5D=cast&embed%5B%5D=images&embed%5B%5D=seasons`);
  const imgs: any[] = s._embedded?.images ?? [];
  const backgrounds = imgs.filter((i) => i.type === 'background').map((i) => https(i.resolutions?.original?.url ?? i.resolutions?.medium?.url)).filter(Boolean) as string[];
  const stills = imgs.filter((i) => i.type !== 'poster' && i.type !== 'typography').map((i) => https(i.resolutions?.medium?.url ?? i.resolutions?.original?.url)).filter(Boolean) as string[];
  const seasons = (s._embedded?.seasons ?? []).length;
  const ran = s.ended ? `${year(s.premiered)}–${year(s.ended)}` : s.premiered ? `${year(s.premiered)}–present` : undefined;
  return {
    ...emptyInfo(),
    description: stripHtml(s.summary),
    tags: s.genres ?? [],
    rating: s.rating?.average ? { value: s.rating.average, max: 10, source: 'TVmaze' } : undefined,
    facts: [
      ...fact('Aired', s.status === 'Running' ? `${year(s.premiered)}–present` : ran),
      ...fact('Seasons', seasons || undefined),
      ...fact(s.webChannel ? 'Streaming on' : 'Network', s.webChannel?.name ?? s.network?.name),
      ...fact('Episode length', runtime(s.runtime ?? s.averageRuntime)),
      ...fact('Language', s.language),
      ...fact('Status', s.status),
    ],
    streaming: [s.webChannel?.name, s.network?.name].filter(Boolean),
    people: (s._embedded?.cast ?? []).slice(0, 12).map((c: any) => ({ name: c.person?.name, role: c.character?.name, image: https(c.person?.image?.medium) })),
    images: [...new Set([...backgrounds, ...stills])].slice(0, 10),
    links: [s.officialSite ? { label: 'Official site', url: s.officialSite } : null, { label: 'TVmaze', url: s.url }].filter(Boolean) as MediaInfo['links'],
    credit: 'Show data from TVmaze (CC BY-SA)',
    image_url: https(s.image?.original ?? s.image?.medium),
    backdrop_url: backgrounds[0],
  };
}

// Books: Google Books, then Open Library -----------------------------------

const googleCover = (links?: any): string | undefined => {
  const u = links?.extraLarge ?? links?.large ?? links?.medium ?? links?.thumbnail ?? links?.smallThumbnail;
  return https(u)?.replace('&edge=curl', '');
};

async function googleBooksSearch(q: string, key?: string): Promise<MediaRow[]> {
  const d = await get(`https://www.googleapis.com/books/v1/volumes?q=${enc(q)}&maxResults=12&printType=books${key ? `&key=${key}` : ''}`);
  return ((d.items ?? []) as any[]).map((v) => {
    const i = v.volumeInfo ?? {};
    return {
      category: 'book',
      source: 'google_books',
      external_id: v.id,
      title: i.title ?? 'Untitled',
      subtitle: join([(i.authors ?? []).join(', '), year(i.publishedDate)]),
      image_url: googleCover(i.imageLinks) ?? null,
      backdrop_url: null,
    };
  });
}

async function googleBooksDetails(id: string, key?: string): Promise<MediaInfo> {
  const v = await get(`https://www.googleapis.com/books/v1/volumes/${enc(id)}${key ? `?key=${key}` : ''}`);
  const i = v.volumeInfo ?? {};
  const cats: string[] = [...new Set(((i.categories ?? []) as string[]).flatMap((c) => c.split('/').map((x) => x.trim())).filter(Boolean))];
  return {
    ...emptyInfo(),
    description: stripHtml(i.description),
    tagline: i.subtitle,
    tags: cats.slice(0, 5),
    rating: i.averageRating ? { value: i.averageRating, max: 5, source: 'Google Books' } : undefined,
    facts: [
      ...fact((i.authors ?? []).length > 1 ? 'Authors' : 'Author', (i.authors ?? []).join(', ')),
      ...fact('Published', niceDate(i.publishedDate)),
      ...fact('Publisher', i.publisher),
      ...fact('Pages', i.pageCount),
      ...fact('Language', i.language?.toUpperCase()),
    ],
    links: [i.previewLink ? { label: 'Preview on Google Books', url: https(i.previewLink)! } : null].filter(Boolean) as MediaInfo['links'],
    credit: 'Book data from Google Books',
    image_url: googleCover(i.imageLinks),
  };
}

async function openLibrarySearch(q: string): Promise<MediaRow[]> {
  const d = await get(`https://openlibrary.org/search.json?q=${enc(q)}&limit=12&fields=key,title,author_name,first_publish_year,cover_i`);
  return ((d.docs ?? []) as any[]).map((b) => ({
    category: 'book',
    source: 'openlibrary',
    external_id: String(b.key).replace('/works/', ''),
    title: b.title,
    subtitle: join([(b.author_name ?? []).slice(0, 2).join(', '), b.first_publish_year ? String(b.first_publish_year) : undefined]),
    image_url: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg` : null,
    backdrop_url: null,
  }));
}

async function openLibraryDetails(id: string): Promise<MediaInfo> {
  const w = await get(`https://openlibrary.org/works/${enc(id)}.json`);
  const desc = typeof w.description === 'string' ? w.description : w.description?.value;
  return {
    ...emptyInfo(),
    description: desc?.replace(/\(\[source\]\[\d+\]\)|\[\d+\]: \S+/g, '').trim(),
    tags: ((w.subjects ?? []) as string[]).slice(0, 5),
    facts: [...fact('First published', niceDate(w.first_publish_date))],
    links: [{ label: 'Open Library', url: `https://openlibrary.org/works/${id}` }],
    credit: 'Book data from Open Library',
    image_url: w.covers?.[0] ? `https://covers.openlibrary.org/b/id/${w.covers[0]}-L.jpg` : undefined,
  };
}

async function booksSearch(q: string, key?: string): Promise<MediaRow[]> {
  try {
    const g = await googleBooksSearch(q, key);
    if (g.length) return g;
  } catch {
    // Keyless Google Books has a shared quota. Open Library has none.
  }
  return openLibrarySearch(q);
}

// Places and games: Wikipedia -----------------------------------------------

async function wikiSearch(q: string, kind: 'place' | 'game'): Promise<MediaRow[]> {
  const term = kind === 'game' ? `${q} video game` : q;
  const d = await get(
    `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&generator=search&gsrsearch=${enc(term)}&gsrlimit=20&prop=${enc('pageimages|description|coordinates')}&piprop=thumbnail&pithumbsize=800&pilicense=any`,
    WIKI_HEADERS,
  );
  const pages: any[] = (d.query?.pages ?? []).sort((a: any, b: any) => a.index - b.index);
  return pages
    .filter((p) => (kind === 'place' ? (p.coordinates ?? []).length > 0 : /video game/i.test(p.description ?? '')))
    .slice(0, 10)
    .map((p) => ({
      category: kind,
      source: 'wikipedia',
      external_id: p.title,
      title: p.title,
      subtitle: p.description ?? null,
      image_url: https(p.thumbnail?.source) ?? null,
      backdrop_url: null,
    }));
}

async function wikiDetails(title: string, category?: MediaCategory): Promise<MediaInfo> {
  const t = enc(title.replace(/ /g, '_'));
  const [sum, media] = await Promise.allSettled([
    get(`https://en.wikipedia.org/api/rest_v1/page/summary/${t}`, WIKI_HEADERS),
    get(`https://en.wikipedia.org/api/rest_v1/page/media-list/${t}`, WIKI_HEADERS),
  ]);
  if (sum.status === 'rejected') throw sum.reason;
  const s = sum.value;
  const lead =
    s.originalimage && s.originalimage.width <= 1600 ? s.originalimage.source : (s.thumbnail?.source?.replace(/\/\d+px-/, '/1200px-') ?? s.originalimage?.source);
  const gallery: string[] =
    media.status === 'fulfilled'
      ? ((media.value.items ?? []) as any[])
          .filter((i) => i.type === 'image' && !/\.(svg|gif)$/i.test(i.title ?? '') && !/(logo|icon|flag|map|locator|seal|coat_of_arms)/i.test(i.title ?? '') && i.srcset?.length)
          .map((i) => `https:${(i.srcset.find((x: any) => x.scale === '2x') ?? i.srcset[0]).src}`)
      : [];
  const c = s.coordinates;
  const isPlace = category === 'place' || category === 'experience' || !!c;
  return {
    ...emptyInfo(),
    description: s.extract,
    tagline: s.description,
    facts: isPlace
      ? [...fact('About', s.description), ...(c ? fact('Coordinates', `${Math.abs(c.lat).toFixed(3)}° ${c.lat >= 0 ? 'N' : 'S'}, ${Math.abs(c.lon).toFixed(3)}° ${c.lon >= 0 ? 'E' : 'W'}`) : [])]
      : [...fact('Released', (s.description ?? '').match(/\b(19|20)\d{2}\b/)?.[0])],
    coords: c ? { lat: c.lat, lon: c.lon } : undefined,
    images: gallery.slice(0, 10),
    links: s.content_urls?.mobile?.page ? [{ label: 'Wikipedia', url: s.content_urls.mobile.page }] : [],
    credit: 'From Wikipedia (CC BY-SA)',
    image_url: https(lead),
    backdrop_url: isPlace ? https(lead) : undefined,
  };
}

// Public API -----------------------------------------------------------------

/** Searches the free sources for the given categories. One failing source never breaks the rest. */
export async function freeSearch(q: string, categories: MediaCategory[] | undefined, opts: FreeOptions = {}): Promise<MediaRow[]> {
  const want = categories?.length ? categories : (['movie', 'tv', 'book', 'game', 'place'] as MediaCategory[]);
  const country = (opts.country ?? 'US').toUpperCase();
  const jobs: Promise<MediaRow[]>[] = [];
  if (want.includes('movie')) jobs.push(itunesSearch(q, country));
  if (want.includes('tv')) jobs.push(tvmazeSearch(q));
  if (want.includes('book')) jobs.push(booksSearch(q, opts.booksKey));
  if (want.includes('game')) jobs.push(wikiSearch(q, 'game'));
  if (want.includes('place') || want.includes('experience')) jobs.push(wikiSearch(q, 'place'));
  const settled = await Promise.allSettled(jobs);
  const seen = new Set<string>();
  const out: MediaRow[] = [];
  for (const s of settled) {
    if (s.status !== 'fulfilled') continue;
    for (const r of s.value) {
      const k = `${r.source}:${r.external_id}`;
      if (!seen.has(k) && r.title) {
        seen.add(k);
        out.push(r);
      }
    }
  }
  return out;
}

/** Rich details for one item from a free source. */
export async function freeDetails(source: string, externalId: string, category?: MediaCategory, opts: FreeOptions = {}): Promise<MediaInfo> {
  const country = (opts.country ?? 'US').toUpperCase();
  switch (source) {
    case 'itunes':
      return itunesDetails(externalId, country);
    case 'tvmaze':
      return tvmazeDetails(externalId);
    case 'google_books':
      return googleBooksDetails(externalId, opts.booksKey);
    case 'openlibrary':
      return openLibraryDetails(externalId);
    case 'wikipedia':
      return wikiDetails(externalId, category);
    default:
      return emptyInfo();
  }
}

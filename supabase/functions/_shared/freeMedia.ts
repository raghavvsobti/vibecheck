// Free media sources that need no API key.
// Used by the app in demo mode and by the media Edge Function when a keyed source is not set up.
//   Movies, places and games: Wikipedia (CC BY-SA)     TV: TVmaze (CC BY-SA)
//   Books: Open Library, or Google Books when a key is set (keyless Google Books runs out of quota)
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

export const FREE_SOURCES = ['tvmaze', 'google_books', 'openlibrary', 'wikipedia'];
export const isFreeSource = (s: string) => FREE_SOURCES.includes(s);

export const emptyInfo = (): MediaInfo => ({ facts: [], tags: [], images: [], people: [], links: [], streaming: [] });

/** Wikimedia asks every client to name itself with a contact link, and refuses generic ones. */
export const APP_USER_AGENT = 'Nextflix/1.0 (https://github.com/raghavvsobti/nextflixapp)';
// Browsers drop User-Agent and send Api-User-Agent. Native apps and servers send both.
const WIKI_HEADERS = { 'Api-User-Agent': APP_USER_AGENT, 'User-Agent': APP_USER_AGENT };

/** Request headers for an image URL. Wikimedia images need the app's name. */
export const imageHeaders = (url: string): Record<string, string> | undefined =>
  /(^|\.)wikimedia\.org\//.test(url.replace(/^https?:\/\//, '')) ? { 'User-Agent': APP_USER_AGENT } : undefined;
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
  if (key) {
    try {
      const g = await googleBooksSearch(q, key);
      if (g.length) return g;
    } catch {
      // Fall through to Open Library.
    }
  }
  return openLibrarySearch(q);
}

// Places and games: Wikipedia -----------------------------------------------

const NOT_A_FILM = /(series|franchise|soundtrack|character|novel|festival|studio|award|company|actor|actress|director|album|song)/i;

async function wikiSearch(q: string, kind: 'place' | 'game' | 'movie'): Promise<MediaRow[]> {
  const term = kind === 'game' ? `${q} video game` : kind === 'movie' ? `${q} film` : q;
  const d = await get(
    `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&generator=search&gsrsearch=${enc(term)}&gsrlimit=20&prop=${enc('pageimages|description|coordinates')}&piprop=thumbnail&pithumbsize=800&pilicense=any`,
    WIKI_HEADERS,
  );
  const pages: any[] = (d.query?.pages ?? []).sort((a: any, b: any) => a.index - b.index);
  return pages
    .filter((p) => {
      const d: string = p.description ?? '';
      if (kind === 'place') return (p.coordinates ?? []).length > 0;
      if (kind === 'game') return /video game/i.test(d);
      return /\bfilm\b/i.test(d) && !NOT_A_FILM.test(d);
    })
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
    // 960px is a standard Wikimedia thumbnail size. Other sizes are refused.
    s.originalimage && s.originalimage.width <= 960 ? s.originalimage.source : (s.thumbnail?.source?.replace(/\/\d+px-/, '/960px-') ?? s.originalimage?.source);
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
      ? [...(c ? fact('Coordinates', `${Math.abs(c.lat).toFixed(3)}° ${c.lat >= 0 ? 'N' : 'S'}, ${Math.abs(c.lon).toFixed(3)}° ${c.lon >= 0 ? 'E' : 'W'}`) : [])]
      : [
          ...fact('Released', (s.description ?? '').match(/\b(19|20)\d{2}\b/)?.[0]),
          ...fact(category === 'game' ? 'Studio' : 'Director', (s.description ?? '').match(/\bby (.+)$/i)?.[1]),
        ],
    coords: c ? { lat: c.lat, lon: c.lon } : undefined,
    images: gallery.slice(0, 10),
    links: s.content_urls?.mobile?.page ? [{ label: 'Wikipedia', url: s.content_urls.mobile.page }] : [],
    credit: 'From Wikipedia (CC BY-SA)',
    image_url: https(lead),
    backdrop_url: isPlace ? https(lead) : undefined,
  };
}

// Trending ---------------------------------------------------------------------

// Hand-picked fallbacks. Used for places (no free source ranks them) and to fill thin days for the others.
const POPULAR: Record<'movie' | 'game' | 'place', string[]> = {
  movie: ['Dune: Part Two', 'Oppenheimer (film)', '12th Fail', 'Laapataa Ladies', 'RRR (film)', '3 Idiots', 'Interstellar (film)', 'Parasite (2019 film)', 'Everything Everywhere All at Once', 'Jawan (film)', 'Spider-Man: Across the Spider-Verse', 'Dangal (film)'],
  game: ['Elden Ring', 'Minecraft', "Baldur's Gate 3", 'The Legend of Zelda: Tears of the Kingdom', 'Black Myth: Wukong', 'Clair Obscur: Expedition 33', 'Hades II', 'Valorant', 'Fortnite', 'Red Dead Redemption 2', 'Ghost of Tsushima', 'Stardew Valley'],
  place: ['Taj Mahal', 'Hawa Mahal', 'Golden Temple', 'Varanasi', 'Kerala backwaters', 'Ladakh', 'Hampi', 'Kyoto', 'Santorini', 'Machu Picchu', 'Petra', 'Bali', 'Burj Khalifa', 'Eiffel Tower', 'Swiss Alps', 'Angkor Wat'],
};

const TREND_MATCH: Record<'movie' | 'tv' | 'game', RegExp> = {
  movie: /\bfilm\b/i,
  tv: /\b(television|tv|web) series\b|\bsitcom\b|\breality (show|series)\b/i,
  game: /video game/i,
};

/** Wikipedia's most-read articles for the last two days, filtered to one kind. A real "what people care about now". */
async function wikiMostRead(kind: 'movie' | 'tv' | 'game'): Promise<MediaRow[]> {
  const days = [1, 2].map((n) => new Date(Date.now() - n * 86400000));
  const feeds = await Promise.allSettled(
    days.map((d) =>
      get(`https://en.wikipedia.org/api/rest_v1/feed/featured/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}`, WIKI_HEADERS),
    ),
  );
  const seen = new Set<string>();
  const out: MediaRow[] = [];
  for (const f of feeds) {
    if (f.status !== 'fulfilled') continue;
    for (const a of (f.value.mostread?.articles ?? []) as any[]) {
      const title: string = a.titles?.normalized ?? a.title;
      if (!title || seen.has(title) || !TREND_MATCH[kind].test(a.description ?? '')) continue;
      if (kind === 'movie' && NOT_A_FILM.test(a.description ?? '')) continue;
      seen.add(title);
      out.push({ category: kind, source: 'wikipedia', external_id: title, title: title.replace(/ \((\d{4} )?(film|TV series|video game)\)$/i, ''), subtitle: a.description ?? null, image_url: https(a.thumbnail?.source)?.replace(/\/\d+px-/, '/500px-') ?? null, backdrop_url: null });
    }
  }
  return out;
}

/** Looks up a fixed list of Wikipedia titles in one call, keeping the list's order. */
async function wikiTitles(titles: string[], category: MediaCategory): Promise<MediaRow[]> {
  const d = await get(
    `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&titles=${enc(titles.join('|'))}&prop=${enc('pageimages|description')}&piprop=thumbnail&pithumbsize=600&pilicense=any`,
    WIKI_HEADERS,
  );
  const pages: any[] = d.query?.pages ?? [];
  const redirects: Record<string, string> = Object.fromEntries(((d.query?.redirects ?? []) as any[]).map((r) => [r.from, r.to]));
  const normalized: Record<string, string> = Object.fromEntries(((d.query?.normalized ?? []) as any[]).map((r) => [r.from, r.to]));
  const byTitle = new Map(pages.filter((p) => !p.missing).map((p) => [p.title, p]));
  return titles
    .map((t) => byTitle.get(redirects[normalized[t] ?? t] ?? normalized[t] ?? t))
    .filter(Boolean)
    .map((p: any) => ({ category, source: 'wikipedia', external_id: p.title, title: p.title.replace(/ \((\d{4} )?(film|video game)\)$/i, ''), subtitle: p.description ?? null, image_url: https(p.thumbnail?.source) ?? null, backdrop_url: null }));
}

/** TV shows streaming today, from TVmaze's web-channel schedule, most-followed first. */
async function tvmazeToday(country: string): Promise<MediaRow[]> {
  const day = new Date().toISOString().slice(0, 10);
  const lists = await Promise.allSettled([get(`https://api.tvmaze.com/schedule/web?date=${day}&country=${country}`), get(`https://api.tvmaze.com/schedule/web?date=${day}`)]);
  const shows = new Map<number, any>();
  for (const l of lists) if (l.status === 'fulfilled') for (const ep of l.value as any[]) if (ep._embedded?.show) shows.set(ep._embedded.show.id, ep._embedded.show);
  return [...shows.values()]
    .filter((s) => s.image)
    .sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))
    .slice(0, 18)
    .map((s) => ({ category: 'tv', source: 'tvmaze', external_id: String(s.id), title: s.name, subtitle: join([year(s.premiered), s.webChannel?.name ?? s.network?.name]), image_url: https(s.image?.original ?? s.image?.medium) ?? null, backdrop_url: null }));
}

async function openLibraryTrending(): Promise<MediaRow[]> {
  const toRow = (b: any): MediaRow => ({ category: 'book', source: 'openlibrary', external_id: String(b.key).replace('/works/', ''), title: b.title, subtitle: join([(b.author_name ?? []).slice(0, 2).join(', '), b.first_publish_year ? String(b.first_publish_year) : undefined]), image_url: `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg`, backdrop_url: null });
  const headers = { 'User-Agent': APP_USER_AGENT };
  // The weekly trending list is the real signal, but it is slow. Search sorted by trending is the fast fallback.
  try {
    const d = await get('https://openlibrary.org/trending/weekly.json?limit=12', headers, 15000);
    const rows = ((d.works ?? []) as any[]).filter((b) => b.cover_i).map(toRow);
    if (rows.length) return rows;
  } catch (e) {
    console.log(`openlibrary trending: ${e}`);
  }
  const d = await get('https://openlibrary.org/search.json?q=language:eng&sort=trending&limit=24&fields=key,title,author_name,first_publish_year,cover_i', headers, 15000);
  return ((d.docs ?? []) as any[]).filter((b) => b.cover_i).slice(0, 18).map(toRow);
}

/** Trending picks for one category, from free sources only. Always returns something for places. */
export async function freeTrending(category: MediaCategory, opts: FreeOptions = {}): Promise<MediaRow[]> {
  const fill = async (rows: MediaRow[], kind: 'movie' | 'game' | 'place') => {
    if (rows.length >= 9) return rows;
    const extra = await wikiTitles(POPULAR[kind], kind).catch(() => [] as MediaRow[]);
    const have = new Set(rows.map((r) => r.external_id));
    return [...rows, ...extra.filter((r) => !have.has(r.external_id))];
  };
  switch (category) {
    case 'movie':
      return fill(await wikiMostRead('movie').catch(() => []), 'movie');
    case 'tv': {
      const [hot, today] = await Promise.all([wikiMostRead('tv').catch(() => []), tvmazeToday((opts.country ?? 'US').toUpperCase()).catch(() => [])]);
      return [...hot, ...today].slice(0, 18);
    }
    case 'book':
      return openLibraryTrending().catch((e) => {
        console.log(`openlibrary: ${e}`);
        return [];
      });
    case 'game':
      return fill(await wikiMostRead('game').catch(() => []), 'game');
    case 'place':
    case 'experience':
      return fill([], 'place');
    default:
      return [];
  }
}

// Public API -----------------------------------------------------------------

/** Searches the free sources for the given categories. One failing source never breaks the rest. */
export async function freeSearch(q: string, categories: MediaCategory[] | undefined, opts: FreeOptions = {}): Promise<MediaRow[]> {
  const want = categories?.length ? categories : (['movie', 'tv', 'book', 'game', 'place'] as MediaCategory[]);
  const jobs: Promise<MediaRow[]>[] = [];
  if (want.includes('movie')) jobs.push(wikiSearch(q, 'movie'));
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
  switch (source) {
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

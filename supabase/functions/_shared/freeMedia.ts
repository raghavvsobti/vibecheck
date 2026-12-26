// Free media sources that need no API key.
// Used by the app in demo mode and by the media Edge Function when a keyed source is not set up.
//   Movies, places and games: Wikipedia (CC BY-SA)     TV: TVmaze (CC BY-SA)
//   Books: Open Library, or Google Books when a key is set (keyless Google Books runs out of quota)
/* eslint-disable @typescript-eslint/no-explicit-any */
import { ADVENTURES } from './adventures.ts';
import { COUNTRIES, flagUrl } from './countries.ts';
import { guideRows, guideSearch, withGuide } from './guide.ts';
import { matchScore, rankByMatch, spellSuggest } from './smartSearch.ts';

export type MediaCategory = 'movie' | 'tv' | 'book' | 'game' | 'place' | 'experience' | 'food' | 'country' | 'adventure';

export type MediaRow = {
  category: MediaCategory;
  source: string;
  external_id: string;
  title: string;
  subtitle?: string | null;
  image_url?: string | null;
  backdrop_url?: string | null;
  /** Normalised genres, e.g. ["Horror", "Comedy"]. Places get a kind such as "Heritage" or "Beach". */
  genres?: string[];
  /** Where it is, for places that have a spot on the map. */
  lat?: number;
  lon?: number;
};

/** A valid latitude and longitude pair, or nothing. */
const spot = (lat: unknown, lon: unknown): { lat?: number; lon?: number } => {
  const a = Number(lat), o = Number(lon);
  return lat != null && lon != null && Number.isFinite(a) && Number.isFinite(o) && Math.abs(a) <= 90 && Math.abs(o) <= 180 ? { lat: a, lon: o } : {};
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

/** Where to look for restaurants and activities. */
export type Near = { lat: number; lon: number };
export type FreeOptions = { country?: string; booksKey?: string; near?: Near };

export const FREE_SOURCES = ['tvmaze', 'google_books', 'openlibrary', 'wikipedia', 'osm', 'custom', 'country', 'adventure', 'guide'];
export const isFreeSource = (s: string) => FREE_SOURCES.includes(s);

export const emptyInfo = (): MediaInfo => ({ facts: [], tags: [], images: [], people: [], links: [], streaming: [] });

/** Wikimedia asks every client to name itself with a contact link, and refuses generic ones. */
export const APP_USER_AGENT = 'VibeCheck/1.0 (https://github.com/raghavvsobti/nextflixapp)';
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

// Genres -----------------------------------------------------------------------

const GENRE_ALIASES: Record<string, string[]> = {
  'Science Fiction': ['science fiction', 'sci-fi', 'science-fiction', 'scifi'],
  Action: ['action'],
  Adventure: ['adventure'],
  Animation: ['animation', 'animated', 'anime'],
  Comedy: ['comedy', 'comedic', 'sitcom', 'humor', 'humour'],
  Crime: ['crime', 'heist', 'gangster', 'legal'],
  Documentary: ['documentary', 'docuseries'],
  Drama: ['drama'],
  Family: ['family', 'kids', 'children'],
  Fantasy: ['fantasy', 'mythology', 'mythological', 'supernatural'],
  History: ['history', 'historical', 'period', 'war'],
  Horror: ['horror', 'zombie', 'slasher'],
  Music: ['music', 'musical'],
  Mystery: ['mystery', 'detective', 'whodunit'],
  Romance: ['romance', 'romantic', 'love stories'],
  Thriller: ['thriller', 'suspense', 'espionage', 'spy'],
  Sports: ['sports', 'sport', 'football', 'cricket'],
  Biography: ['biographical', 'biography', 'memoir', 'autobiography', 'biopic'],
  'Self-help': ['self-help', 'self help', 'personal development', 'success', 'habits'],
  Business: ['business', 'economics', 'finance', 'management', 'entrepreneurship'],
  Philosophy: ['philosophy'],
  Psychology: ['psychology'],
  Science: ['science', 'physics', 'biology', 'astronomy', 'mathematics'],
  Poetry: ['poetry', 'poems'],
  Religion: ['religion', 'spirituality', 'hindu', 'islam', 'christian', 'buddhis'],
  Politics: ['politics', 'political'],
  // Games
  'Role-playing': ['role-playing', 'rpg'],
  Shooter: ['shooter', 'first-person'],
  'Open world': ['open world', 'open-world', 'sandbox'],
  Strategy: ['strategy', 'tactics'],
  Puzzle: ['puzzle'],
  Racing: ['racing'],
  Simulation: ['simulation', 'simulator'],
  Platformer: ['platform game', 'platformer'],
  Fighting: ['fighting'],
  Survival: ['survival'],
};

const PLACE_KINDS: [string, RegExp][] = [
  ['Spiritual', /\b(temple|mosque|church|gurdwara|shrine|monastery|cathedral|ghat|dargah|pilgrimage|holy)\b/i],
  ['Beach', /\b(beach|island|coast|bay|archipelago|seaside)\b/i],
  ['Mountains', /\b(mountain|hill|valley|range|peak|himalaya|pass|glacier|alps)\b/i],
  ['Nature', /\b(national park|waterfall|lake|forest|desert|river|wildlife|backwaters|reserve|cave|canyon)\b/i],
  ['Heritage', /\b(fort|palace|mausoleum|monument|ruins|archaeological|castle|tomb|heritage|ancient|historic|stepwell)\b/i],
  ['Museum', /\b(museum|gallery)\b/i],
  ['Landmark', /\b(tower|skyscraper|bridge|statue|landmark|building)\b/i],
  ['City', /\b(city|town|capital|metropolis|district|municipality|village|state of|region|territory)\b/i],
];

/** Turns any genre-ish strings (TMDB names, TVmaze, book subjects, a Wikipedia description) into our short list. */
export function normGenres(input: (string | null | undefined)[], category?: MediaCategory, max = 4): string[] {
  // Restaurants and activities already come with short labels (kind, cuisine). Keep them as they are.
  if (category === 'food' || category === 'experience' || category === 'country' || category === 'adventure') return [...new Set(input.filter((x): x is string => !!x && x.length <= 24))].slice(0, max);
  const text = input.filter(Boolean).join(' | ').toLowerCase().replace(/&/g, ' | ');
  if (!text) return [];
  if (category === 'place') {
    return PLACE_KINDS.filter(([, re]) => re.test(text)).map(([k]) => k).slice(0, 2);
  }
  const screen = ['Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Music', 'Mystery', 'Romance', 'Science Fiction', 'Thriller', 'Sports', 'Biography'];
  const allowed: Record<string, string[]> = {
    movie: screen,
    tv: screen,
    book: [...screen.filter((g) => !['Animation', 'Documentary', 'Music', 'Action', 'Family'].includes(g)), 'Self-help', 'Business', 'Philosophy', 'Psychology', 'Science', 'Poetry', 'Religion', 'Politics'],
    game: ['Action', 'Adventure', 'Role-playing', 'Shooter', 'Open world', 'Strategy', 'Puzzle', 'Racing', 'Simulation', 'Platformer', 'Fighting', 'Survival', 'Horror', 'Sports', 'Fantasy', 'Science Fiction'],
  };
  const ok = allowed[category ?? 'movie'] ?? screen;
  const found: string[] = [];
  for (const [name, words] of Object.entries(GENRE_ALIASES)) {
    if (!ok.includes(name)) continue;
    if (words.some((w) => new RegExp(`(^|[^a-z])${w.replace(/[-]/g, '[- ]?')}`, 'i').test(text))) found.push(name);
  }
  // "Science fiction" also contains "science": keep only the specific one.
  if (found.includes('Science Fiction')) found.splice(found.indexOf('Science'), found.includes('Science') ? 1 : 0);
  // A book's subject list mentions "fiction" a lot: count it only when nothing more specific matched.
  if (category === 'book' && !found.length && /\bfiction\b/.test(text)) found.push('Fiction');
  if (category === 'book' && !found.length && /nonfiction|non-fiction/.test(text)) found.push('Non-fiction');
  return found.slice(0, max);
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
    genres: normGenres(s.genres ?? [], 'tv'),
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
    tags: normGenres(s.genres ?? [], 'tv', 6),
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
      genres: normGenres(i.categories ?? [], 'book'),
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
    tags: normGenres(cats, 'book', 5),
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
  const d = await get(`https://openlibrary.org/search.json?q=${enc(q)}&limit=12&fields=key,title,author_name,first_publish_year,cover_i,subject`);
  return ((d.docs ?? []) as any[]).map((b) => ({
    category: 'book',
    source: 'openlibrary',
    external_id: String(b.key).replace('/works/', ''),
    title: b.title,
    subtitle: join([(b.author_name ?? []).slice(0, 2).join(', '), b.first_publish_year ? String(b.first_publish_year) : undefined]),
    image_url: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg` : null,
    backdrop_url: null,
    genres: normGenres((b.subject ?? []).slice(0, 30), 'book'),
  }));
}

async function openLibraryDetails(id: string): Promise<MediaInfo> {
  const w = await get(`https://openlibrary.org/works/${enc(id)}.json`);
  const desc = typeof w.description === 'string' ? w.description : w.description?.value;
  return {
    ...emptyInfo(),
    description: desc?.replace(/\(\[source\]\[\d+\]\)|\[\d+\]: \S+/g, '').trim(),
    tags: normGenres(((w.subjects ?? []) as string[]).slice(0, 30), 'book', 5),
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
      genres: normGenres([p.description], kind),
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
    tags: normGenres([s.description, (s.extract ?? '').slice(0, 300)], category),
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
      out.push({ category: kind, source: 'wikipedia', external_id: title, title: title.replace(/ \((\d{4} )?(film|TV series|video game)\)$/i, ''), subtitle: a.description ?? null, image_url: https(a.thumbnail?.source)?.replace(/\/\d+px-/, '/500px-') ?? null, backdrop_url: null, genres: normGenres([a.description], kind) });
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
    .map((p: any) => ({ category, source: 'wikipedia', external_id: p.title, title: p.title.replace(/ \((\d{4} )?(film|video game)\)$/i, ''), subtitle: p.description ?? null, image_url: https(p.thumbnail?.source) ?? null, backdrop_url: null, genres: normGenres([p.description], category) }));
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
    .map((s) => ({ category: 'tv', source: 'tvmaze', external_id: String(s.id), title: s.name, subtitle: join([year(s.premiered), s.webChannel?.name ?? s.network?.name]), image_url: https(s.image?.original ?? s.image?.medium) ?? null, backdrop_url: null, genres: normGenres(s.genres ?? [], 'tv') }));
}

async function openLibraryTrending(): Promise<MediaRow[]> {
  const toRow = (b: any): MediaRow => ({ category: 'book', source: 'openlibrary', external_id: String(b.key).replace('/works/', ''), title: b.title, subtitle: join([(b.author_name ?? []).slice(0, 2).join(', '), b.first_publish_year ? String(b.first_publish_year) : undefined]), image_url: `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg`, backdrop_url: null, genres: normGenres((b.subject ?? []).slice(0, 30), 'book') });
  const headers = { 'User-Agent': APP_USER_AGENT };
  // The weekly trending list is the real signal, but it is slow. Search sorted by trending is the fast fallback.
  try {
    const d = await get('https://openlibrary.org/trending/weekly.json?limit=12', headers, 15000);
    const rows = ((d.works ?? []) as any[]).filter((b) => b.cover_i).map(toRow);
    if (rows.length) return rows;
  } catch (e) {
    console.log(`openlibrary trending: ${e}`);
  }
  const d = await get('https://openlibrary.org/search.json?q=language:eng&sort=trending&limit=24&fields=key,title,author_name,first_publish_year,cover_i,subject', headers, 15000);
  return ((d.docs ?? []) as any[]).filter((b) => b.cover_i).slice(0, 18).map(toRow);
}

/** Mixes two lists: `n` from the first, then one from the second, without repeats. */
function blend(a: MediaRow[], b: MediaRow[], n: number): MediaRow[] {
  const out: MediaRow[] = [];
  const seen = new Set<string>();
  const add = (r?: MediaRow) => {
    const k = r && `${r.source}:${r.external_id}`;
    const t = r?.title.toLowerCase();
    if (!r || seen.has(k!) || seen.has(t!)) return;
    seen.add(k!).add(t!);
    out.push(r);
  };
  for (let i = 0, j = 0; i < a.length || j < b.length; j++) {
    for (let m = 0; m < n; m++) add(a[i++]);
    add(b[j]);
  }
  return out;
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
    case 'place': {
      const guide = guideRows('place', opts.near, opts.country, 12);
      return blend(guide, await fill([], 'place'), 2);
    }
    case 'country':
      return POPULAR_COUNTRIES.map(countryRow).filter((r): r is MediaRow => !!r);
    case 'adventure':
      return adventureRows(ADVENTURES.slice(0, 18));
    case 'experience':
    case 'food': {
      const around = await osmNearby(category, opts.near).catch((e) => {
        console.log(`osm: ${e}`);
        return [] as MediaRow[];
      });
      return blend(guideRows(category, opts.near, opts.country, category === 'food' ? 9 : 12), around, category === 'food' ? 1 : 2);
    }
    default:
      return [];
  }
}


// OpenStreetMap: restaurants and activities (ODbL, © OpenStreetMap contributors) --------------
// Photon finds places by name. Overpass lists places of a kind around a point. Neither needs a key.

const OSM_HEADERS = { 'User-Agent': APP_USER_AGENT };
const PHOTON = 'https://photon.komoot.io/api/';
// The main Overpass server is often busy, so try a few public mirrors in turn.
const OVERPASS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const NOMINATIM = 'https://nominatim.openstreetmap.org/lookup';

/** OSM tag → what people call it. Food is the "food" category, the rest are activities. */
const FOOD_KINDS: Record<string, string> = {
  'amenity=restaurant': 'Restaurant',
  'amenity=cafe': 'Cafe',
  'amenity=fast_food': 'Fast food',
  'amenity=food_court': 'Food court',
  'amenity=ice_cream': 'Ice cream',
  'amenity=bar': 'Bar',
  'amenity=pub': 'Pub',
  'amenity=biergarten': 'Beer garden',
  'shop=bakery': 'Bakery',
  'shop=confectionery': 'Sweets',
  'shop=pastry': 'Bakery',
  'shop=coffee': 'Cafe',
  'shop=deli': 'Deli',
  'amenity=juice_bar': 'Juice bar',
  'amenity=nightclub': 'Nightclub',
};
const FUN_KINDS: Record<string, string> = {
  'leisure=escape_game': 'Escape room',
  'leisure=water_park': 'Water park',
  'tourism=theme_park': 'Theme park',
  'leisure=amusement_arcade': 'Arcade',
  'leisure=bowling_alley': 'Bowling',
  'leisure=trampoline_park': 'Trampoline park',
  'leisure=miniature_golf': 'Mini golf',
  'leisure=ice_rink': 'Ice rink',
  'leisure=adult_gaming_centre': 'Gaming centre',
  'tourism=zoo': 'Zoo',
  'tourism=aquarium': 'Aquarium',
  'amenity=cinema': 'Cinema',
  'amenity=theatre': 'Theatre',
  'amenity=karaoke_box': 'Karaoke',
  'leisure=sports_centre': 'Sports centre',
  'tourism=attraction': 'Attraction',
  'leisure=resort': 'Resort',
  'leisure=golf_course': 'Golf',
  'leisure=horse_riding': 'Horse riding',
  'leisure=dance': 'Dance',
  'amenity=planetarium': 'Planetarium',
  'leisure=amusement_ride': 'Ride',
};
const kindsFor = (c: MediaCategory) => (c === 'food' ? FOOD_KINDS : FUN_KINDS);

/** Words people type, mapped to OSM tags. "escape room dubai" → escape rooms near you. */
const KIND_WORDS: [RegExp, string][] = [
  [/escape/i, 'leisure=escape_game'],
  [/water ?park|aqua/i, 'leisure=water_park'],
  [/theme ?park|amusement|bhoot|haunted|horror house/i, 'tourism=theme_park'],
  [/arcade|gaming/i, 'leisure=amusement_arcade'],
  [/bowling/i, 'leisure=bowling_alley'],
  [/trampoline/i, 'leisure=trampoline_park'],
  [/mini ?golf/i, 'leisure=miniature_golf'],
  [/ice ?rink|skating/i, 'leisure=ice_rink'],
  [/\bzoo\b/i, 'tourism=zoo'],
  [/aquarium/i, 'tourism=aquarium'],
  [/karaoke/i, 'amenity=karaoke_box'],
  [/cafe|coffee/i, 'amenity=cafe'],
  [/bakery|cake/i, 'shop=bakery'],
  [/ice ?cream|gelato/i, 'amenity=ice_cream'],
  [/\bbar\b|cocktail/i, 'amenity=bar'],
  [/\bpub\b|brewery/i, 'amenity=pub'],
  [/restaurant|dinner|lunch|food|eat/i, 'amenity=restaurant'],
];

/** Cuisine words for "biryani near me", "sushi", "pizza in Shimla". */
const CUISINE = /(biryani|pizza|sushi|burger|chinese|italian|indian|thai|japanese|korean|mexican|lebanese|arabic|kebab|momo|south indian|north indian|punjabi|seafood|steak|vegan|vegetarian|dosa|shawarma|noodle|ramen|bbq|barbecue|tibetan|continental|mughlai)/i;

const title = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
const cuisineOf = (tags: Record<string, string>) => (tags.cuisine ? tags.cuisine.split(';').map((c) => title(c.trim())).filter(Boolean).slice(0, 3) : []);
const areaOf = (p: Record<string, any>) => p.district || p.locality || p.suburb || p.city || p['addr:suburb'] || p['addr:city'] || p.state;

function kindOf(tags: Record<string, string>, c: MediaCategory): string | undefined {
  const kinds = kindsFor(c);
  for (const [k, label] of Object.entries(kinds)) {
    const [key, val] = k.split('=');
    if (tags[key] === val) return label;
  }
  return undefined;
}

/** Photon by name, limited to the kinds of this category, nearest first when we know where you are. */
async function photonQuery(url: string, c: MediaCategory): Promise<MediaRow[]> {
  const j = await get(url, OSM_HEADERS);
  return (j?.features ?? [])
    .map((f: any) => {
      const p = f.properties ?? {};
      if (!p.name || !p.osm_id) return null;
      const kind = kindOf({ [p.osm_key]: p.osm_value }, c);
      if (!kind) return null;
      const area = areaOf(p);
      return { category: c, source: 'osm', external_id: `${String(p.osm_type ?? 'N').charAt(0)}${p.osm_id}`, title: p.name, subtitle: [kind, area].filter(Boolean).join(' · '), image_url: null, genres: [kind], ...spot(f.geometry?.coordinates?.[1], f.geometry?.coordinates?.[0]) } as MediaRow;
    })
    .filter(Boolean) as MediaRow[];
}

/**
 * Photon by name, near you and worldwide at once. Photon forgives small typos and matches word starts ("xero" → "Xero Degrees").
 * Places near you get a small boost, then the closest spelling wins.
 */
async function photonSearch(q: string, c: MediaCategory, near?: Near, box = 0.6, worldwide = true): Promise<MediaRow[]> {
  const tags = Object.keys(kindsFor(c)).map((k) => `&osm_tag=${enc(k.replace('=', ':'))}`).join('');
  const base = `${PHOTON}?q=${enc(q)}&limit=20&lang=en${tags}`;
  const [local, wide] = await Promise.all([
    near ? photonQuery(`${base}&lat=${near.lat}&lon=${near.lon}&bbox=${near.lon - box},${near.lat - box},${near.lon + box},${near.lat + box}`, c).catch(() => []) : Promise.resolve([] as MediaRow[]),
    worldwide ? photonQuery(`${base}${near ? `&lat=${near.lat}&lon=${near.lon}` : ''}`, c).catch(() => []) : Promise.resolve([] as MediaRow[]),
  ]);
  const localIds = new Set(local.map((r) => r.external_id));
  const seen = new Set<string>();
  // Photon also returns loose look-alikes from far away ("Xeno" for "xero"). Keep far ones only when the name is close.
  const all = [...local.filter((r) => matchScore(r.title, q) >= 0.35), ...wide.filter((r) => matchScore(r.title, q) >= 0.6)].filter((r) => !seen.has(r.external_id) && !!seen.add(r.external_id));
  return rankByMatch(all, q, (r) => r.title, (r) => (localIds.has(r.external_id) ? 0.12 : 0));
}

async function overpass(query: string, budgetMs = 12000): Promise<any[]> {
  let last: unknown;
  const end = Date.now() + budgetMs;
  for (const url of OVERPASS) {
    const left = end - Date.now();
    if (left < 1500) break;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), Math.min(left, 7000));
    try {
      const r = await fetch(url, { method: 'POST', headers: { ...OSM_HEADERS, 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${enc(query)}`, signal: ctl.signal });
      if (!r.ok) throw new Error(`overpass ${r.status}`);
      return (await r.json())?.elements ?? [];
    } catch (e) {
      last = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw last instanceof Error ? last : new Error('overpass unavailable');
}

const osmRow = (e: any, c: MediaCategory): MediaRow | null => {
  const t = e.tags ?? {};
  const kind = kindOf(t, c);
  if (!t.name || !kind) return null;
  const extra = c === 'food' ? cuisineOf(t) : [];
  return {
    category: c,
    source: 'osm',
    external_id: `${e.type.charAt(0).toUpperCase()}${e.id}`,
    title: t['name:en'] || t.name,
    subtitle: [extra[0] ?? kind, t['addr:suburb'] || t['addr:city']].filter(Boolean).join(' · ') || kind,
    image_url: null,
    genres: [kind, ...extra].slice(0, 4),
    ...spot(e.lat ?? e.center?.lat, e.lon ?? e.center?.lon),
  };
};

/** Places of the given kinds around a point. Better-documented places (website, cuisine, hours) come first. */
async function osmAround(c: MediaCategory, near: Near, kinds: string[], radius = 8000, nameLike?: string, budgetMs = 9000): Promise<MediaRow[]> {
  // One regex filter per tag key keeps the query light, which matters on busy public servers.
  const byKey = new Map<string, string[]>();
  for (const k of kinds) {
    const [key, val] = k.split('=');
    byKey.set(key, [...(byKey.get(key) ?? []), val]);
  }
  const safe = nameLike?.replace(/[^\p{L}\p{N} ]/gu, '');
  const around = `(around:${radius},${near.lat.toFixed(5)},${near.lon.toFixed(5)})`;
  const parts = [...byKey.entries()].flatMap(([key, vals]) => {
    const base = `nwr${around}["${key}"~"^(${vals.join('|')})$"]`;
    return safe ? [`${base}["name"~"${safe}",i];`, `${base}["cuisine"~"${safe}",i];`] : [`${base}["name"];`];
  });
  const els = await overpass(`[out:json][timeout:12];(${parts.join('')});out tags center 60;`, budgetMs);
  const score = (e: any) => ['website', 'contact:website', 'opening_hours', 'cuisine', 'phone', 'wikidata', 'brand'].filter((k) => e.tags?.[k]).length;
  const seen = new Set<string>();
  return els
    .sort((a, b) => score(b) - score(a))
    .map((e) => osmRow(e, c))
    .filter((r): r is MediaRow => !!r && !seen.has(r.external_id) && !!seen.add(r.external_id))
    .slice(0, 30);
}

async function osmSearch(q: string, c: MediaCategory, near?: Near): Promise<MediaRow[]> {
  const jobs: Promise<MediaRow[]>[] = [photonSearch(q, c, near)];
  if (near) {
    const words = KIND_WORDS.filter(([re, k]) => re.test(q) && k in kindsFor(c)).map(([, k]) => k);
    const cuisine = c === 'food' ? q.match(CUISINE)?.[1] : undefined;
    if (cuisine) jobs.push(osmAround(c, near, ['amenity=restaurant', 'amenity=fast_food'], 10000, cuisine, 6000));
    else if (words.length) jobs.push(osmAround(c, near, words, 15000, undefined, 6000));
  }
  const settled = await Promise.allSettled(jobs);
  const out: MediaRow[] = [];
  const seen = new Set<string>();
  for (const s of settled.reverse()) if (s.status === 'fulfilled') for (const r of s.value) if (!seen.has(r.external_id)) (seen.add(r.external_id), out.push(r));
  return out.slice(0, 30);
}

/** Restaurants near a point that serve the cuisines someone likes, best documented first. */
export async function nearbyCuisines(tags: string[], near: Near): Promise<MediaRow[]> {
  const words = tags.map((t) => t.replace(/[^a-z_-]/g, '')).filter(Boolean).slice(0, 24);
  if (!words.length) return [];
  const around = `(around:6000,${near.lat.toFixed(5)},${near.lon.toFixed(5)})`;
  // OpenStreetMap lists several cuisines as "indian;chinese", so match whole words between semicolons.
  const els = await overpass(`[out:json][timeout:12];nwr${around}["amenity"~"^(restaurant|cafe|fast_food|ice_cream)$"]["name"]["cuisine"~"(^|;) *(${words.join('|')}) *(;|$)",i];out tags center 80;`, 10000);
  const known = (e: any) => ['website', 'contact:website', 'opening_hours', 'phone', 'wikidata'].filter((k) => e.tags?.[k]).length;
  const seen = new Set<string>();
  return els
    .sort((a, b) => known(b) - known(a))
    .map((e) => osmRow(e, 'food'))
    .filter((r): r is MediaRow => !!r && !seen.has(r.title.toLowerCase()) && !!seen.add(r.title.toLowerCase()))
    .slice(0, 30);
}

/** Popular-ish places near you, for the picker before you type. */
async function osmNearby(c: MediaCategory, near?: Near): Promise<MediaRow[]> {
  if (!near) return [];
  const kinds = c === 'food' ? ['amenity=restaurant', 'amenity=cafe'] : Object.keys(FUN_KINDS).filter((k) => !/sports_centre|cinema|theatre/.test(k));
  // Overpass lists everything nearby but is often busy. Photon, asked for kind words, is the quick backup.
  const words = c === 'food' ? ['restaurant', 'cafe', 'dhaba', 'bakery'] : ['water park', 'escape room', 'amusement park', 'bowling', 'zoo', 'arcade', 'ice rink'];
  const [op, ...ph] = await Promise.allSettled([osmAround(c, near, kinds, c === 'food' ? 2500 : 15000, undefined, 10000), ...words.map((w) => photonSearch(w, c, near, c === 'food' ? 0.08 : 0.4, false))]);
  const seen = new Set<string>();
  const out: MediaRow[] = [];
  for (const s of [op, ...ph]) if (s.status === 'fulfilled') for (const r of s.value) if (!seen.has(r.external_id)) (seen.add(r.external_id), out.push(r));
  return out.slice(0, 30);
}

async function osmDetails(id: string, c?: MediaCategory): Promise<MediaInfo> {
  // Nominatim looks up one place by id with all its tags. Overpass is the backup.
  let e: any = null;
  const n = await get(`${NOMINATIM}?osm_ids=${enc(id)}&format=json&extratags=1&addressdetails=1&namedetails=1`, OSM_HEADERS, 8000).catch(() => null);
  if (Array.isArray(n) && n[0]) {
    const r = n[0];
    const a = r.address ?? {};
    e = {
      lat: Number(r.lat),
      lon: Number(r.lon),
      tags: {
        ...(r.extratags ?? {}),
        name: r.namedetails?.['name:en'] || r.name,
        [r.class]: r.type,
        'addr:housenumber': a.house_number,
        'addr:street': a.road,
        'addr:suburb': a.suburb || a.neighbourhood,
        'addr:city': a.city || a.town || a.village || a.state_district,
        'addr:postcode': a.postcode,
      },
    };
  } else {
    const type = { N: 'node', W: 'way', R: 'relation' }[id.charAt(0)] ?? 'node';
    [e] = await overpass(`[out:json][timeout:15];${type}(${id.slice(1)});out tags center;`).catch(() => [null]);
  }
  const info = emptyInfo();
  if (!e) return info;
  const t: Record<string, string> = e.tags ?? {};
  const cat = c ?? 'experience';
  const kind = kindOf(t, cat) ?? kindOf(t, 'food') ?? kindOf(t, 'experience');
  const lat = e.lat ?? e.center?.lat;
  const lon = e.lon ?? e.center?.lon;
  const addr = [t['addr:housenumber'], t['addr:street'], t['addr:suburb'], t['addr:city'], t['addr:postcode']].filter(Boolean).join(', ');
  const cuisine = cuisineOf(t);
  info.description = t.description || [kind, cuisine.length ? `serving ${cuisine.join(', ')}` : '', t['addr:city'] ? `in ${t['addr:city']}` : ''].filter(Boolean).join(' ');
  if (kind) info.facts.push({ label: 'Kind', value: kind });
  if (cuisine.length) info.facts.push({ label: 'Cuisine', value: cuisine.join(', ') });
  if (t.opening_hours) info.facts.push({ label: 'Hours', value: t.opening_hours });
  if (addr) info.facts.push({ label: 'Address', value: addr });
  const phone = t.phone || t['contact:phone'];
  if (phone) info.facts.push({ label: 'Phone', value: phone });
  if (t['diet:vegetarian'] === 'only' || t['diet:vegetarian'] === 'yes') info.facts.push({ label: 'Vegetarian', value: t['diet:vegetarian'] === 'only' ? 'Only vegetarian' : 'Has vegetarian' });
  if (t.outdoor_seating === 'yes') info.facts.push({ label: 'Outdoor seating', value: 'Yes' });
  if (t.delivery === 'yes') info.facts.push({ label: 'Delivery', value: 'Yes' });
  info.tags = [kind, ...cuisine].filter(Boolean) as string[];
  const site = t.website || t['contact:website'] || t.url;
  if (site) info.links.push({ label: 'Website', url: /^https?:/.test(site) ? site : `https://${site}` });
  if (t['contact:instagram']) info.links.push({ label: 'Instagram', url: t['contact:instagram'].startsWith('http') ? t['contact:instagram'] : `https://instagram.com/${t['contact:instagram'].replace(/^@/, '')}` });
  if (lat && lon) {
    info.coords = { lat, lon };
    info.links.push({ label: 'Directions', url: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}` });
  }
  info.credit = '© OpenStreetMap contributors';
  return info;
}

/** Finds a city or town to search around. */
export async function geocodeCity(name: string): Promise<(Near & { label: string }) | null> {
  const j = await get(`${PHOTON}?q=${enc(name)}&limit=1&lang=en&osm_tag=place`, OSM_HEADERS).catch(() => null);
  const f = j?.features?.[0];
  if (!f) return null;
  const [lon, lat] = f.geometry.coordinates;
  return { lat, lon, label: [f.properties.name, f.properties.country].filter(Boolean).join(', ') };
}


// Countries and adventures: our own lists, so typos and short forms ("uae", "sky dive") always work. ---------

function countryRow(code: string): MediaRow | null {
  const c = COUNTRIES.find((x) => x.code === code);
  return c ? { category: 'country', source: 'country', external_id: c.code, title: c.name, subtitle: c.continent, image_url: flagUrl(c.code), backdrop_url: flagUrl(c.code, 1280), genres: [c.continent] } : null;
}

function countrySearch(q: string): MediaRow[] {
  return COUNTRIES.map((c) => ({ c, s: Math.max(matchScore(c.name, q), ...(c.aka ?? []).map((a) => matchScore(a, q) - 0.02)) }))
    .filter((x) => x.s >= 0.55)
    .sort((a, b) => b.s - a.s)
    .slice(0, 10)
    .map((x) => countryRow(x.c.code)!)
    .filter(Boolean);
}

const POPULAR_COUNTRIES = ['IN', 'AE', 'TH', 'SG', 'GB', 'US', 'FR', 'IT', 'CH', 'JP', 'MV', 'ID', 'LK', 'NP', 'TR', 'ES', 'AU', 'MY'];

async function adventureRows(list: typeof ADVENTURES): Promise<MediaRow[]> {
  // Photos from each activity's Wikipedia article, fetched together.
  const pics = await wikiTitles(list.map((a) => a.wiki), 'place').catch(() => [] as MediaRow[]);
  const img = new Map(pics.map((p) => [p.external_id, p.image_url]));
  return list.map((a) => ({ category: 'adventure', source: 'adventure', external_id: a.slug, title: a.name, subtitle: `${a.kind} adventure`, image_url: img.get(a.wiki) ?? [...img.entries()].find(([k]) => k.toLowerCase() === a.wiki.toLowerCase())?.[1] ?? null, backdrop_url: null, genres: [a.kind] }));
}

async function adventureSearch(q: string): Promise<MediaRow[]> {
  const hits = ADVENTURES.map((a) => ({ a, s: Math.max(matchScore(a.name, q), ...(a.aka ?? []).map((x) => matchScore(x, q) - 0.02)) }))
    .filter((x) => x.s >= 0.55)
    .sort((x, y) => y.s - x.s)
    .slice(0, 8)
    .map((x) => x.a);
  return hits.length ? adventureRows(hits) : [];
}

// Public API -----------------------------------------------------------------

/**
 * Searches the free sources, forgiving typos: results are ranked by how close they are to what was typed,
 * and when nothing is close, the search runs again with Wikipedia's spelling suggestion.
 */
export async function freeSearch(q: string, categories: MediaCategory[] | undefined, opts: FreeOptions = {}): Promise<MediaRow[]> {
  // Ask for a spelling fix at the same time, so a typo costs no extra wait.
  const [first, fix] = await Promise.all([freeSearchOnce(q, categories, opts), spellSuggest(q)]);
  if (!fix) return rankByMatch(first, q, (r) => r.title);
  const second = await freeSearchOnce(fix, categories, opts);
  const seen = new Set<string>();
  const all = [...second, ...first].filter((r) => !seen.has(`${r.source}:${r.external_id}`) && !!seen.add(`${r.source}:${r.external_id}`));
  // A title matching the corrected spelling beats one that shares the typo ("Sapiens" over "Homo Sapeins"),
  // unless what was typed already matches a real name exactly ("xero" is Xero Degrees, not "xeno").
  const exact = all.some((r) => matchScore(r.title, q) >= 0.95);
  return all
    .map((r, i) => ({ r, i, s: Math.max(matchScore(r.title, q), matchScore(r.title, fix) + (exact ? -0.1 : 0.05)) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.r);
}

async function freeSearchOnce(q: string, categories: MediaCategory[] | undefined, opts: FreeOptions = {}): Promise<MediaRow[]> {
  const want = categories?.length ? categories : (['movie', 'tv', 'book', 'game', 'place', 'country', 'adventure'] as MediaCategory[]);
  const jobs: Promise<MediaRow[]>[] = [];
  if (want.includes('movie')) jobs.push(wikiSearch(q, 'movie'));
  if (want.includes('tv')) jobs.push(tvmazeSearch(q));
  if (want.includes('book')) jobs.push(booksSearch(q, opts.booksKey));
  if (want.includes('game')) jobs.push(wikiSearch(q, 'game'));
  if (want.includes('place')) jobs.push(wikiSearch(q, 'place'));
  if (want.includes('food')) jobs.push(osmSearch(q, 'food', opts.near));
  if (want.includes('country')) jobs.push(Promise.resolve(countrySearch(q)));
  if (want.includes('adventure')) jobs.push(adventureSearch(q));
  if (want.includes('experience')) jobs.push(osmSearch(q, 'experience', opts.near));
  jobs.push(Promise.resolve(guideSearch(q, want)));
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
  return withGuide(source, externalId, await sourceDetails(source, externalId, category, opts));
}

async function sourceDetails(source: string, externalId: string, category?: MediaCategory, opts: FreeOptions = {}): Promise<MediaInfo> {
  switch (source) {
    case 'tvmaze':
      return tvmazeDetails(externalId);
    case 'google_books':
      return googleBooksDetails(externalId, opts.booksKey);
    case 'openlibrary':
      return openLibraryDetails(externalId);
    case 'wikipedia':
      return wikiDetails(externalId, category);
    case 'osm':
      return osmDetails(externalId, category);
    case 'country': {
      const c = COUNTRIES.find((x) => x.code === externalId);
      if (!c) return emptyInfo();
      const info = await wikiDetails(c.name, 'place').catch(() => emptyInfo());
      info.facts.unshift({ label: 'Continent', value: c.continent });
      info.image_url = flagUrl(c.code);
      info.tags = [c.continent];
      return info;
    }
    case 'adventure': {
      const a = ADVENTURES.find((x) => x.slug === externalId);
      if (!a) return emptyInfo();
      const info = await wikiDetails(a.wiki, 'place').catch(() => emptyInfo());
      info.facts.unshift({ label: 'Type', value: `${a.kind} adventure` });
      info.coords = undefined;
      info.tags = [`${a.kind} adventure`];
      return info;
    }
    default:
      return emptyInfo();
  }
}

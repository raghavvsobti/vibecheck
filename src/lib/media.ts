// Media lookups for each category. Call these from a Supabase Edge Function in production
// so API keys stay off the device, then cache results in the `items` table.

const TMDB = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

export type MediaResult = {
  source: 'tmdb' | 'google_books' | 'igdb' | 'google_places';
  externalId: string;
  category: 'movie' | 'tv' | 'book' | 'game' | 'place';
  title: string;
  subtitle?: string;
  imageUrl?: string;
  backdropUrl?: string;
};

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json() as Promise<T>;
}

/** Movies and TV: search, posters and backdrops. TMDB requires attribution in the app. */
export async function searchTmdb(query: string, token: string): Promise<MediaResult[]> {
  type R = { results: { id: number; media_type: string; title?: string; name?: string; release_date?: string; first_air_date?: string; poster_path?: string; backdrop_path?: string }[] };
  const data = await getJson<R>(`${TMDB}/search/multi?query=${encodeURIComponent(query)}`, { headers: { Authorization: `Bearer ${token}` } });
  return data.results
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .map((r) => ({
      source: 'tmdb',
      externalId: `${r.media_type}:${r.id}`,
      category: r.media_type as 'movie' | 'tv',
      title: r.title ?? r.name ?? '',
      subtitle: (r.release_date ?? r.first_air_date ?? '').slice(0, 4),
      imageUrl: r.poster_path ? `${TMDB_IMG}/w342${r.poster_path}` : undefined,
      backdropUrl: r.backdrop_path ? `${TMDB_IMG}/w780${r.backdrop_path}` : undefined,
    }));
}

/** First YouTube trailer key for a TMDB title. */
export async function tmdbTrailer(kind: 'movie' | 'tv', id: number, token: string) {
  type R = { results: { site: string; type: string; key: string }[] };
  const data = await getJson<R>(`${TMDB}/${kind}/${id}/videos`, { headers: { Authorization: `Bearer ${token}` } });
  return data.results.find((v) => v.site === 'YouTube' && v.type === 'Trailer')?.key;
}

/** Where to watch, per country (TMDB watch providers, data from JustWatch). */
export async function tmdbProviders(kind: 'movie' | 'tv', id: number, country: string, token: string) {
  type P = { provider_name: string; logo_path: string };
  type R = { link?: string; results: Record<string, { link: string; flatrate?: P[]; rent?: P[]; buy?: P[] }> };
  const data = await getJson<R>(`${TMDB}/${kind}/${id}/watch/providers`, { headers: { Authorization: `Bearer ${token}` } });
  return data.results[country] ?? null;
}

/** Books: covers and authors from Google Books. */
export async function searchBooks(query: string, key?: string): Promise<MediaResult[]> {
  type R = { items?: { id: string; volumeInfo: { title: string; authors?: string[]; imageLinks?: { thumbnail?: string } } }[] };
  const data = await getJson<R>(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}${key ? `&key=${key}` : ''}`);
  return (data.items ?? []).map((b) => ({
    source: 'google_books',
    externalId: b.id,
    category: 'book',
    title: b.volumeInfo.title,
    subtitle: b.volumeInfo.authors?.join(', '),
    imageUrl: b.volumeInfo.imageLinks?.thumbnail?.replace('http://', 'https://'),
  }));
}

/** Places: Google Places API (New) text search. Photos need a second call per place. */
export async function searchPlaces(query: string, key: string): Promise<MediaResult[]> {
  type R = { places?: { id: string; displayName: { text: string }; formattedAddress?: string }[] };
  const data = await getJson<R>('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress' },
    body: JSON.stringify({ textQuery: query }),
  });
  return (data.places ?? []).map((p) => ({ source: 'google_places', externalId: p.id, category: 'place', title: p.displayName.text, subtitle: p.formattedAddress }));
}

// Games: IGDB needs a Twitch client ID and app token, so call it only from the server.

import { slug } from '@/lib/format';
import type { Category, Item, Profile, Verdict } from '@/lib/types';

// Sample data for demo mode. Nothing here touches a server.

const mk = (category: Category, title: string, subtitle: string): Item => ({
  id: `${category}-${slug(title)}`,
  category,
  title,
  subtitle,
  source: 'demo',
  externalId: slug(title),
});

const movies: [string, string][] = [['3 Idiots', '2009'], ['Interstellar', '2014'], ['Dangal', '2016'], ['Spirited Away', '2001'], ['The Dark Knight', '2008'], ['Lagaan', '2001'], ['Parasite', '2019'], ['Zindagi Na Milegi Dobara', '2011'], ['Inception', '2010'], ['Coco', '2017']];
const shows: [string, string][] = [['Ramayan', '1987 · Hindi'], ['Panchayat', '2020 · Hindi'], ['Breaking Bad', '2008'], ['Friends', '1994'], ['Kota Factory', '2019'], ['Sherlock', '2010'], ['The Office', '2005'], ['Dark', '2017'], ['Mahabharat', '1988'], ['Succession', '2018']];
const books: [string, string][] = [['Sapiens', 'Yuval Noah Harari'], ['The Alchemist', 'Paulo Coelho'], ['Atomic Habits', 'James Clear'], ['1984', 'George Orwell'], ['Ikigai', 'Héctor García'], ['Dune', 'Frank Herbert'], ['Educated', 'Tara Westover'], ['Wings of Fire', 'A. P. J. Abdul Kalam'], ['Deep Work', 'Cal Newport'], ['Shantaram', 'Gregory David Roberts']];
const places: [string, string][] = [['Kyoto', 'Japan'], ['Taj Mahal', 'Agra, India'], ['Santorini', 'Greece'], ['Petra', 'Jordan'], ['Jebel Jais', 'Ras Al Khaimah, UAE'], ['Cappadocia', 'Türkiye'], ['Hunza Valley', 'Pakistan'], ['Bali', 'Indonesia'], ['Lisbon', 'Portugal'], ['Leh', 'Ladakh, India']];
const games: [string, string][] = [['Elden Ring', 'FromSoftware'], ['GTA V', 'Rockstar'], ['Zelda: Tears of the Kingdom', 'Nintendo'], ['FIFA 23', 'EA Sports'], ['Hades', 'Supergiant'], ['Minecraft', 'Mojang'], ['Red Dead Redemption 2', 'Rockstar'], ['It Takes Two', 'Hazelight'], ['Celeste', 'Maddy Makes Games'], ['Portal 2', 'Valve']];

const extra: Item[] = [
  mk('movie', 'Dune: Part Two', '2024'),
  mk('movie', 'Ramayana: The Legend of Prince Rama', '1993'),
  mk('place', 'Rameswaram', 'Tamil Nadu, India'),
  mk('place', 'Desert safari', 'Dubai, UAE'),
];

const lists: Record<'movie' | 'tv' | 'book' | 'place' | 'game', Item[]> = {
  movie: movies.map(([t, s]) => mk('movie', t, s)),
  tv: shows.map(([t, s]) => mk('tv', t, s)),
  book: books.map(([t, s]) => mk('book', t, s)),
  place: places.map(([t, s]) => mk('place', t, s)),
  game: games.map(([t, s]) => mk('game', t, s)),
};

export const seedItems: Item[] = [...Object.values(lists).flat(), ...extra];

export const itemId = (category: Category, title: string) => `${category}-${slug(title)}`;

export const seedProfiles: Profile[] = [
  { id: 'aisha', handle: 'aisha', displayName: 'Aisha Khan', city: 'Dubai', isPublic: true },
  { id: 'omar', handle: 'omar', displayName: 'Omar Rahman', city: 'Abu Dhabi', isPublic: true },
  { id: 'sara', handle: 'sara', displayName: 'Sara Malik', city: 'Sharjah', isPublic: false },
  { id: 'ramesh', handle: 'rameshk', displayName: 'Ramesh Kumar', city: 'Dubai', isPublic: true },
  { id: 'rania', handle: 'rania', displayName: 'Rania Haddad', city: 'Beirut', isPublic: false },
];

export type SeedCheckIn = { id: string; userId: string; itemId: string; verdict: Verdict; note?: string; hoursAgo: number };

export const seedCheckIns: SeedCheckIn[] = [
  { id: 'c1', userId: 'aisha', itemId: itemId('tv', 'Ramayan'), verdict: 'loved', note: 'Watched it again with my parents. Still holds up. Start from episode 1.', hoursAgo: 2 },
  { id: 'c2', userId: 'omar', itemId: itemId('place', 'Taj Mahal'), verdict: 'liked', note: 'Go at sunrise. By 10am the queue doubles.', hoursAgo: 5 },
  { id: 'c3', userId: 'sara', itemId: itemId('book', 'Atomic Habits'), verdict: 'timepass', note: 'Good first half. The rest repeats itself.', hoursAgo: 26 },
  { id: 'c4', userId: 'omar', itemId: itemId('game', 'Elden Ring'), verdict: 'loved', note: '120 hours in. Worth every death.', hoursAgo: 50 },
  { id: 'c5', userId: 'omar', itemId: itemId('tv', 'Ramayan'), verdict: 'loved', hoursAgo: 80 },
  { id: 'c6', userId: 'sara', itemId: itemId('tv', 'Ramayan'), verdict: 'liked', note: 'Slow in places, great music.', hoursAgo: 90 },
  { id: 'c7', userId: 'omar', itemId: itemId('movie', 'Dune: Part Two'), verdict: 'loved', note: 'See it on the biggest screen you can find.', hoursAgo: 120 },
];

/** Top 10 shelves for each friend. Private friends still have shelves, but you only see them as friends. */
export const seedTopTen: Record<string, Partial<Record<Category, string[]>>> = {
  aisha: {
    movie: lists.movie.map((i) => i.id),
    tv: lists.tv.map((i) => i.id),
    book: lists.book.map((i) => i.id),
    place: lists.place.map((i) => i.id),
    game: lists.game.map((i) => i.id),
  },
  omar: {
    movie: [itemId('movie', 'Dune: Part Two'), itemId('movie', 'Interstellar'), itemId('movie', 'Inception'), itemId('movie', 'The Dark Knight')],
    game: lists.game.slice(0, 6).map((i) => i.id),
    place: [itemId('place', 'Taj Mahal'), itemId('place', 'Petra'), itemId('place', 'Jebel Jais')],
  },
  sara: { book: lists.book.slice(0, 5).map((i) => i.id) },
  ramesh: { book: lists.book.slice(3, 9).map((i) => i.id), movie: lists.movie.slice(0, 5).map((i) => i.id) },
};

export const seedFriendIds = ['aisha', 'omar', 'sara'];
export const seedIncomingIds = ['rania'];

export const seedMatch: Record<string, Partial<Record<Category, number>>> = {
  aisha: { movie: 82, tv: 74, book: 30, place: 67, game: 55 },
  omar: { movie: 71, tv: 64, game: 90, place: 58 },
  sara: { book: 44, tv: 61 },
};

import type { Verdict } from '@/theme';

// Sample data so every screen renders before the backend is wired up.
// Replace with Supabase queries (see src/lib/api.ts) as each feature goes live.

export type Category = 'movie' | 'tv' | 'book' | 'game' | 'place' | 'experience';

export const categoryLabel: Record<Category, string> = {
  movie: 'Movie',
  tv: 'TV show',
  book: 'Book',
  game: 'Game',
  place: 'Place',
  experience: 'Experience',
};

export const listForCategory: Record<Category, ListKind> = {
  movie: 'watch',
  tv: 'watch',
  book: 'read',
  game: 'play',
  place: 'visit',
  experience: 'visit',
};

export type ListKind = 'watch' | 'read' | 'play' | 'visit';

export type Friend = { id: string; name: string; handle: string; initials: string; color: string; city: string; isPublic: boolean };

export type Item = { id: string; category: Category; title: string; meta: string; color: string; source: string };

export type CheckIn = { id: string; friendId: string; itemId: string; verdict: Verdict; note: string; ago: string };

export const friends: Friend[] = [
  { id: 'aisha', name: 'Aisha Khan', handle: '@aisha', initials: 'AK', color: '#5E9CFF', city: 'Dubai', isPublic: true },
  { id: 'omar', name: 'Omar Rahman', handle: '@omar', initials: 'OR', color: '#FF9F0A', city: 'Abu Dhabi', isPublic: true },
  { id: 'sara', name: 'Sara Malik', handle: '@sara', initials: 'SM', color: '#BF5AF2', city: 'Sharjah', isPublic: false },
  { id: 'ramesh', name: 'Ramesh Kumar', handle: '@rameshk', initials: 'RK', color: '#30B0C7', city: 'Dubai', isPublic: true },
  { id: 'rania', name: 'Rania Haddad', handle: '@rania', initials: 'RH', color: '#FF6482', city: 'Beirut', isPublic: false },
];

export const items: Item[] = [
  { id: 'ramayan', category: 'tv', title: 'Ramayan', meta: '1987 · 78 episodes · Hindi', color: '#B5653A', source: 'Backdrop via TMDB' },
  { id: 'taj', category: 'place', title: 'Taj Mahal', meta: 'Agra, India', color: '#6A8CAF', source: 'Photo via Google Places' },
  { id: 'atomic', category: 'book', title: 'Atomic Habits', meta: 'James Clear', color: '#7A7A55', source: 'Cover via Google Books' },
  { id: 'panchayat', category: 'tv', title: 'Panchayat', meta: '2020 · Hindi', color: '#3A6B5A', source: 'Backdrop via TMDB' },
  { id: 'dune2', category: 'movie', title: 'Dune: Part Two', meta: '2024', color: '#8E5A34', source: 'Backdrop via TMDB' },
  { id: 'eldenring', category: 'game', title: 'Elden Ring', meta: 'FromSoftware · PS5, PC', color: '#4A4E69', source: 'Cover via IGDB' },
  { id: 'kyoto', category: 'place', title: 'Kyoto', meta: 'Japan', color: '#9A4A6A', source: 'Photo via Google Places' },
  { id: 'sapiens', category: 'book', title: 'Sapiens', meta: 'Yuval Noah Harari', color: '#5A5A3A', source: 'Cover via Google Books' },
  { id: 'rameswaram', category: 'place', title: 'Rameswaram', meta: 'Tamil Nadu, India', color: '#2E5E4E', source: 'Photo via Google Places' },
  { id: 'prince-rama', category: 'movie', title: 'Ramayana: The Legend of Prince Rama', meta: '1993', color: '#8A2E3B', source: 'Poster via TMDB' },
];

export const feed: CheckIn[] = [
  { id: 'c1', friendId: 'aisha', itemId: 'ramayan', verdict: 'loved', note: 'Watched it again with my parents. Still holds up. Start from episode 1.', ago: '2h ago' },
  { id: 'c2', friendId: 'omar', itemId: 'taj', verdict: 'liked', note: 'Go at sunrise. By 10am the queue doubles.', ago: '5h ago' },
  { id: 'c3', friendId: 'sara', itemId: 'atomic', verdict: 'timepass', note: 'Good first half. The rest repeats itself.', ago: 'Yesterday' },
  { id: 'c4', friendId: 'omar', itemId: 'eldenring', verdict: 'loved', note: '120 hours in. Worth every death.', ago: '2d ago' },
];

export const topTen: Record<string, Record<'Movies' | 'TV' | 'Books' | 'Places' | 'Games', [string, string][]>> = {
  aisha: {
    Movies: [['3 Idiots', '2009'], ['Interstellar', '2014'], ['Dangal', '2016'], ['Spirited Away', '2001'], ['The Dark Knight', '2008'], ['Lagaan', '2001'], ['Parasite', '2019'], ['Zindagi Na Milegi Dobara', '2011'], ['Inception', '2010'], ['Coco', '2017']],
    TV: [['Ramayan', '1987'], ['Panchayat', '2020'], ['Breaking Bad', '2008'], ['Friends', '1994'], ['Kota Factory', '2019'], ['Sherlock', '2010'], ['The Office', '2005'], ['Dark', '2017'], ['Mahabharat', '1988'], ['Succession', '2018']],
    Books: [['Sapiens', 'Harari'], ['The Alchemist', 'Coelho'], ['Atomic Habits', 'Clear'], ['1984', 'Orwell'], ['Ikigai', 'García'], ['Dune', 'Herbert'], ['Educated', 'Westover'], ['Wings of Fire', 'Kalam'], ['Deep Work', 'Newport'], ['Shantaram', 'Roberts']],
    Places: [['Kyoto', 'Japan'], ['Taj Mahal', 'India'], ['Santorini', 'Greece'], ['Petra', 'Jordan'], ['Jebel Jais', 'UAE'], ['Cappadocia', 'Türkiye'], ['Hunza', 'Pakistan'], ['Bali', 'Indonesia'], ['Lisbon', 'Portugal'], ['Leh', 'India']],
    Games: [['Elden Ring', '2022'], ['GTA V', '2013'], ['Zelda: TotK', '2023'], ['FIFA 23', '2022'], ['Hades', '2020'], ['Minecraft', '2011'], ['Red Dead 2', '2018'], ['It Takes Two', '2021'], ['Celeste', '2018'], ['Portal 2', '2011']],
  },
};

export const tasteMatch: Record<string, number> = { Movies: 82, TV: 74, Books: 30, Places: 67, Games: 55 };

export const lists: Record<ListKind, { itemId: string; from: string }[]> = {
  watch: [
    { itemId: 'ramayan', from: 'From Aisha · Loved it' },
    { itemId: 'panchayat', from: 'From Omar and 3 others' },
    { itemId: 'dune2', from: 'From Sara · Liked it' },
  ],
  read: [
    { itemId: 'atomic', from: 'From Sara · Timepass' },
    { itemId: 'sapiens', from: 'From Omar · Loved it' },
  ],
  play: [{ itemId: 'eldenring', from: 'From Omar · Loved it' }],
  visit: [
    { itemId: 'taj', from: 'From Omar · Go at sunrise' },
    { itemId: 'kyoto', from: '6 friends have picks here' },
  ],
};

export const friendById = (id: string) => friends.find((f) => f.id === id) ?? friends[0];
export const itemById = (id: string) => items.find((i) => i.id === id) ?? items[0];

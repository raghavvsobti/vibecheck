import type { MediaInfo } from '../../supabase/functions/_shared/freeMedia';
import type { Verdict } from '@/theme/colors';

/** Rich details for an item page: description, facts, cast, gallery, links. */
export type ItemInfo = MediaInfo;

export type { Verdict };

export type Category = 'movie' | 'tv' | 'book' | 'game' | 'place' | 'experience';
export type ListKind = 'watch' | 'read' | 'play' | 'visit';

export const categoryLabel: Record<Category, string> = {
  movie: 'Movie',
  tv: 'TV show',
  book: 'Book',
  game: 'Game',
  place: 'Place',
  experience: 'Experience',
};

export const listKindFor: Record<Category, ListKind> = {
  movie: 'watch',
  tv: 'watch',
  book: 'read',
  game: 'play',
  place: 'visit',
  experience: 'visit',
};

export const listKinds: { kind: ListKind; label: string }[] = [
  { kind: 'watch', label: 'Watch' },
  { kind: 'read', label: 'Read' },
  { kind: 'play', label: 'Play' },
  { kind: 'visit', label: 'Visit' },
];

export const saveLabel: Record<Category, string> = {
  movie: 'Add to Watchlist',
  tv: 'Add to Watchlist',
  book: 'Add to Read List',
  game: 'Add to Play List',
  place: 'Add to Visit List',
  experience: 'Add to Visit List',
};

export const verbFor: Record<Category, string> = {
  movie: 'just finished watching',
  tv: 'just finished watching',
  book: 'just finished reading',
  game: 'just finished playing',
  place: 'just visited',
  experience: 'just did',
};

/** Categories that get a Top 10 shelf, in display order. */
export const topCategories: { category: Category; label: string }[] = [
  { category: 'movie', label: 'Movies' },
  { category: 'tv', label: 'TV' },
  { category: 'book', label: 'Books' },
  { category: 'place', label: 'Places' },
  { category: 'game', label: 'Games' },
];

export type Profile = {
  id: string;
  handle: string;
  displayName: string;
  city?: string;
  isPublic: boolean;
  avatarUrl?: string;
};

export type Item = {
  id: string;
  category: Category;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  backdropUrl?: string;
  trailerKey?: string;
  source: string;
  externalId: string;
};

export type Visibility = 'friends' | 'public';

export type CheckIn = {
  id: string;
  user: Profile;
  item: Item;
  verdict: Verdict;
  note?: string;
  visibility: Visibility;
  createdAt: string;
};

/** 'blocked' means you blocked them. People who blocked you are not visible at all. */
export type Relation = 'self' | 'friend' | 'requested' | 'incoming' | 'blocked' | 'none';
export type Person = Profile & { relation: Relation };

export type ListEntry = { item: Item; kind: ListKind; recommendedBy?: Profile; doneAt?: string };

export type ActivityEvent =
  | { type: 'rec'; id: string; from: Profile; item: Item; message?: string; createdAt: string }
  | { type: 'rec-seen'; id: string; by: Profile; item: Item; verdict: Verdict; createdAt: string }
  | { type: 'request'; id: string; from: Profile; createdAt: string };

export type WatchPrompt = { id: string; item: Item; provider: string; finishedAt: string };

export type Provider = { name: string; type: 'flatrate' | 'rent' | 'buy'; logoUrl?: string; link?: string };

export type ItemDetails = {
  item: Item;
  providers: Provider[];
  info: ItemInfo;
  counts: Record<Verdict, number>;
  notes: CheckIn[];
  myVerdict?: Verdict;
};

export type ProfileView = {
  profile: Profile;
  relation: Relation;
  checkinCount: number;
  friendCount: number;
  canSee: boolean;
};

export type CheckInInput = {
  item: Item;
  verdict: Verdict;
  note?: string;
  visibility: Visibility;
  recommendTo: string[];
  promptId?: string;
};

export type WatchEventInput = { title: string; finishedAt: Date; provider: string };

export type ProfileInput = { handle: string; displayName: string; city?: string; isPublic: boolean };

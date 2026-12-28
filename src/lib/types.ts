import type { MediaInfo } from '../../supabase/functions/_shared/freeMedia';
import type { Verdict } from '@/theme/colors';

/** Rich details for an item page: description, facts, cast, gallery, links. */
export type ItemInfo = MediaInfo;

export type { Verdict };

/** experience = activities (escape rooms, water parks). food = restaurants. adventure = skydiving, rafting. country = one per country. */
export type Category = 'movie' | 'tv' | 'book' | 'game' | 'place' | 'experience' | 'food' | 'country' | 'adventure';
export type ListKind = 'watch' | 'read' | 'play' | 'visit';

export const categoryLabel: Record<Category, string> = {
  movie: 'Movie',
  tv: 'TV show',
  book: 'Book',
  game: 'Game',
  place: 'Place',
  experience: 'Activity',
  food: 'Food',
  country: 'Country',
  adventure: 'Adventure',
};

export const listKindFor: Record<Category, ListKind> = {
  movie: 'watch',
  tv: 'watch',
  book: 'read',
  game: 'play',
  place: 'visit',
  experience: 'visit',
  food: 'visit',
  country: 'visit',
  adventure: 'visit',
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
  food: 'Add to Visit List',
  country: 'Add to Visit List',
  adventure: 'Add to Bucket List',
};

export const verbFor: Record<Category, string> = {
  movie: 'just finished watching',
  tv: 'just finished watching',
  book: 'just finished reading',
  game: 'just finished playing',
  place: 'just visited',
  experience: 'just did',
  food: 'just ate at',
  country: 'just visited',
  adventure: 'just did',
};

/** Categories that get a Top 10 shelf, in display order. */
export const topCategories: { category: Category; label: string }[] = [
  { category: 'movie', label: 'Movies' },
  { category: 'tv', label: 'TV' },
  { category: 'book', label: 'Books' },
  { category: 'place', label: 'Places' },
  { category: 'country', label: 'Countries' },
  { category: 'food', label: 'Food' },
  { category: 'experience', label: 'Activities' },
  { category: 'adventure', label: 'Adventure' },
  { category: 'game', label: 'Games' },
];

export type Profile = {
  id: string;
  handle: string;
  displayName: string;
  city?: string;
  isPublic: boolean;
  avatarUrl?: string;
  /** Short line about yourself, up to 160 characters. */
  bio?: string;
};

/** Month is 1 to 12. Friends see the year only when showYear is on. */
export type Birthday = { month: number; day: number; year?: number; showYear: boolean };
export type FriendBirthday = { profile: Profile; month: number; day: number; year?: number };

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
  /** e.g. ["Horror", "Thriller"]; places get a kind such as "Heritage" or "Beach". */
  genres?: string[];
  /** Places, restaurants and activities: where it is. */
  lat?: number;
  lon?: number;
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
  /** Movies: watched in a cinema. */
  inTheatre?: boolean;
  /** Movies and TV: where it was watched, e.g. Netflix. */
  platform?: string;
  /** Books: how it was read. */
  bookFormat?: BookFormat;
  /** Books: private uploaded file (storage path or local file). Only the owner can open it. */
  filePath?: string;
  /** False: kept in history and on the profile, left out of the Feed. */
  inFeed?: boolean;
  /** Friends got an alert for this check-in. */
  notify?: boolean;
  /** The day it happened (YYYY-MM-DD), when different from the post date. */
  doneOn?: string;
  /** Friends you were with. */
  withPeople?: Profile[];
  withIds?: string[];
  /** Anyone else, as typed ("Mom, Dad"). */
  withText?: string;
  /** How friends reacted. Filled on the feed. */
  reactions?: ReactionCount;
};

/** "Same" means I feel the same way. "No way" means I disagree. */
export type Reaction = 'same' | 'noway';
export type ReactionCount = { same: number; noway: number; mine?: Reaction };

/** A direct chat with one friend, or a named group. `members` leaves you out. */
/** How far one person got in a chat. Everything up to these times reached them, or was read. */
export type Receipt = { userId: string; deliveredAt: string; readAt: string };
export type Chat = {
  id: string;
  isGroup: boolean;
  name?: string;
  members: Profile[];
  lastId?: string;
  lastText?: string;
  lastSenderId?: string;
  lastAt: string;
  unread: number;
  receipts?: Receipt[];
  muted?: boolean;
  pinned?: boolean;
  /** A group's own photo. */
  photo?: { path: string; url?: string };
  /** Someone tagged you in a message you did not read yet. */
  mentioned?: boolean;
};
export type Media = {
  kind: 'image' | 'audio';
  /** Where the file sits on the server. Empty while it is still on its way. */
  path?: string;
  /** Something the app can show or play right now. */
  url?: string;
  ms?: number;
  w?: number;
  h?: number;
};
export type Quote = { id: string; senderId: string; name: string; text: string; kind?: Media['kind']; url?: string };
export type Message = {
  id: string;
  chatId: string;
  sender: Profile;
  mine: boolean;
  body: string;
  item?: Item;
  createdAt: string;
  media?: Media;
  replyTo?: string;
  quote?: Quote;
  forwarded?: boolean;
  editedAt?: string;
  deleted?: boolean;
  reactions?: { userId: string; emoji: string }[];
  /** People tagged with @. */
  mentions?: string[];
  /** Only on your own phone: going out, waiting for a signal, or refused. */
  status?: 'sending' | 'waiting' | 'failed';
};
/** A message on its way out. Its id is made here, so sending twice never makes two. */
export type Outgoing = { id: string; body: string; item?: Item; media?: Media & { mimeType?: string }; replyTo?: string; quote?: Quote; forwarded?: boolean; mentions?: string[] };
/** When one person got a message, and when they read it. */
export type MessageInfo = { userId: string; deliveredAt?: string; readAt?: string };
export type ChatVerdict = { /** The check-in it came from. */ id: string; userId: string; verdict: Verdict; note?: string };
export type Seen = { online: boolean; at: string };
export type ChatPrivacy = { lastSeen: boolean; read: boolean };
/** A message as the live connection delivers it, before we know more about its sender. */
export type LiveMessage = { id: string; chatId: string; senderId: string; body: string; hasItem: boolean; createdAt: string; media?: Media; replyTo?: string; forwarded?: boolean; editedAt?: string; deleted?: boolean; mentions?: string[] };
/** What the live connection reports. */
export type ChatEvents = {
  message: (m: LiveMessage, isNew: boolean) => void;
  member: (m: { chatId: string; userId: string; deliveredAt: string; readAt: string; typingAt: string | null }) => void;
  reaction: (r: { chatId: string; messageId: string; userId: string; emoji: string }) => void;
  seen: (userId: string, s: Seen) => void;
  /** You or a friend started or stopped something. */
  doing: () => void;
  /** Someone logged or changed a verdict. */
  verdict: (itemId: string) => void;
  state: (up: boolean) => void;
};

/** A friend who shares where they are right now. */
export type LivePerson = { profile: Profile; lat: number; lon: number; updatedAt: string };

/** Categories that have a spot on the map. */
export const mapCategories: Category[] = ['place', 'food', 'experience', 'adventure', 'country'];

/** The day a check-in happened: the chosen date, or when it was posted. */
export const doneAt = (c: Pick<CheckIn, 'doneOn' | 'createdAt'>) => (c.doneOn ? `${c.doneOn}T12:00:00` : c.createdAt);

/** "with Aisha, Omar and Mom". */
export function withLabel(c: Pick<CheckIn, 'withPeople' | 'withText'>): string | undefined {
  const names = [...(c.withPeople ?? []).map((p) => p.displayName.split(' ')[0]), ...(c.withText ? [c.withText.trim()] : [])].filter(Boolean);
  if (!names.length) return undefined;
  return `with ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`}`;
}

export type BookFormat = 'physical' | 'kindle' | 'pdf';

/** "In theatre", "Netflix", "Kindle"… the one-line how of a check-in, or undefined. */
export function howLabel(c: Pick<CheckIn, 'inTheatre' | 'platform' | 'bookFormat'>): string | undefined {
  if (c.inTheatre) return 'In theatre';
  if (c.platform) return c.platform;
  if (c.bookFormat) return bookFormatLabel[c.bookFormat];
  return undefined;
}
export const bookFormatLabel: Record<BookFormat, string> = { physical: 'Physical copy', kindle: 'Kindle', pdf: 'PDF / ebook' };

/** Common streaming services, India first. People can add their own. */
export const PLATFORMS = ['Netflix', 'Prime Video', 'JioHotstar', 'SonyLIV', 'ZEE5', 'Apple TV+', 'YouTube', 'Disney+', 'Max', 'MX Player', 'Aha', 'TV channel'];

/** 'blocked' means you blocked them. People who blocked you are not visible at all. */
export type Relation = 'self' | 'friend' | 'requested' | 'incoming' | 'blocked' | 'none';
export type Person = Profile & { relation: Relation };

/** You and a friend both saved the same thing. */
export type Match = { friend: Profile; item: Item };

export type ListEntry = { item: Item; kind: ListKind; recommendedBy?: Profile; doneAt?: string };

export type ActivityEvent =
  | { type: 'rec'; id: string; from: Profile; item: Item; message?: string; createdAt: string }
  | { type: 'rec-seen'; id: string; by: Profile; item: Item; verdict: Verdict; createdAt: string }
  | { type: 'request'; id: string; from: Profile; createdAt: string }
  | { type: 'joined'; id: string; from: Profile; createdAt: string }
  | { type: 'checkin'; id: string; from: Profile; item: Item; verdict: Verdict; note?: string; createdAt: string };

/** What someone is on right now: watching, eating at, visiting. */
export type Doing = { id: string; user: Profile; item: Item; startedAt: string; askAt: string };
/** `due`: yours that ended and wait for a verdict. */
export type DoingNow = { mine?: Doing; due: Doing[]; friends: Doing[] };
export type WatchPrompt = { id: string; item: Item; provider: string; finishedAt: string };

export type Provider = { name: string; type: 'flatrate' | 'rent' | 'buy'; logoUrl?: string; link?: string };

export type ItemExtras = { item?: Item; providers: Provider[]; info: ItemInfo };

export type ItemDetails = {
  item: Item;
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
  inTheatre?: boolean;
  platform?: string;
  bookFormat?: BookFormat;
  /** A picked file to keep privately with this check-in. */
  file?: { uri: string; name: string; mimeType?: string };
  /** Default true. */
  inFeed?: boolean;
  /** Default false. */
  notify?: boolean;
  /** YYYY-MM-DD. */
  doneOn?: string;
  withIds?: string[];
  withText?: string;
};

export type WatchEventInput = { title: string; finishedAt: Date; provider: string };

/** Leave bio undefined to keep the saved one. */
export type ProfileInput = { handle: string; displayName: string; city?: string; isPublic: boolean; bio?: string };

export type PartyStatus = 'invited' | 'going' | 'declined';
export type PartyKind = 'watch' | 'dinner' | 'outing' | 'activity' | 'game' | 'party';
export const partyKinds: { kind: PartyKind; label: string; icon: string; plural: string }[] = [
  { kind: 'watch', label: 'Watch party', icon: 'film-outline', plural: 'watch parties' },
  { kind: 'dinner', label: 'Dinner', icon: 'restaurant-outline', plural: 'dinners' },
  { kind: 'outing', label: 'Outing', icon: 'car-outline', plural: 'outings' },
  { kind: 'activity', label: 'Activity', icon: 'sparkles-outline', plural: 'activities' },
  { kind: 'game', label: 'Game', icon: 'game-controller-outline', plural: 'games' },
  { kind: 'party', label: 'Party', icon: 'balloon-outline', plural: 'parties' },
];
export const partyKindLabel = (k: PartyKind) => partyKinds.find((p) => p.kind === k)?.label ?? 'Plan';

/** Profile extras: the friend you do the most with, and plans attended by kind. */
export type Highlights = { dearest?: { profile: Profile; times: number }; plans: Partial<Record<PartyKind, number>> };
export type Party = {
  id: string;
  kind: PartyKind;
  host: Profile;
  item?: Item;
  title: string;
  place?: string;
  startsAt: string;
  note?: string;
  guests: { profile: Profile; status: PartyStatus }[];
  /** Your part: host, or your answer as a guest. */
  me: 'host' | PartyStatus;
};
export type PartyInput = { kind: PartyKind; item?: Item; title: string; place?: string; startsAt: string; note?: string; guestIds: string[] };

/** A title many people liked lately, across the whole app. Counts only, never who. */
export type HotItem = { item: Item; people: number; loved: number; liked: number };
/** Something you have not tried yet that friends liked, with the reason in words. */
/** Your own check-ins in short, newest first, one per thing. */
export type MyItem = { itemId: string; verdict: Verdict; genres: string[]; category?: Category };
/** What you picked in the quick start. */
export type Taste = { genres: string[]; cuisines: string[]; langs: string[] };
/** Something no friend mentioned. `because` is the title you loved that led to it. */
export type Suggestion = { item: Item; because?: string };
export type SuggestInput = Taste & { categories: Category[]; /** Things you loved lately. */ seeds: string[] };
export type Invite = { code: string; expiresAt: string };
export type InviteFrom = { id: string; handle: string; displayName: string; avatarUrl?: string; already: boolean };

/** Something that happened to you, ready to show as a notification. */
export type Notice = { id: number; title: string; body: string; url: string; tag: string; pushed: boolean };
/** instant: push works here. checks: the app looks by itself now and then. blocked: only the phone or browser settings help. */
export type NoticeStatus = 'instant' | 'checks' | 'off' | 'blocked' | 'addToHome' | 'unsupported';
export type NoticeKind = 'picks' | 'messages' | 'friends' | 'plans' | 'checkins';
export type PushDevice = { token: string; platform: 'android' | 'web'; p256dh?: string; auth?: string };

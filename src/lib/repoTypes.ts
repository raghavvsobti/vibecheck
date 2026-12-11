import type {
  ActivityEvent,
  Category,
  CheckIn,
  CheckInInput,
  Item,
  ItemDetails,
  ListEntry,
  ListKind,
  Match,
  Person,
  Profile,
  ProfileInput,
  Party,
  HotItem,
  Verdict,
  Highlights,
  PartyInput,
  Birthday,
  FriendBirthday,
  ProfileView,
  WatchEventInput,
  WatchPrompt,
} from './types';

/** Everything the screens need. One implementation talks to Supabase, one runs offline for the demo. */
export interface Repo {
  mode: 'demo' | 'supabase';

  getMyProfile(): Promise<Profile | null>;
  saveMyProfile(input: ProfileInput): Promise<Profile>;
  /** Upload a new profile photo from a local file, or pass null to remove it. */
  setAvatar(file: { uri: string; mimeType?: string } | null): Promise<Profile>;
  myBirthday(): Promise<Birthday | null>;
  saveBirthday(b: Birthday | null): Promise<void>;
  /** Accepted friends who shared a birthday. */
  friendBirthdays(): Promise<FriendBirthday[]>;
  isHandleFree(handle: string): Promise<boolean>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;

  searchPeople(q: string): Promise<Person[]>;
  friends(): Promise<Profile[]>;
  sendRequest(userId: string): Promise<void>;
  acceptRequest(userId: string): Promise<void>;
  removeFriend(userId: string): Promise<void>;
  block(userId: string): Promise<void>;
  unblock(userId: string): Promise<void>;
  blockedPeople(): Promise<Profile[]>;

  /** What's popular right now for these categories (check-in picks). */
  trending(categories: Category[]): Promise<Item[]>;
  searchMedia(q: string, categories?: Category[]): Promise<Item[]>;
  itemDetails(itemId: string): Promise<ItemDetails>;

  feed(): Promise<CheckIn[]>;
  /** Your friends' check-ins (not yours), newest first, for the Friends' picks search. */
  friendsPicks(): Promise<CheckIn[]>;
  /** One of your own check-ins, for editing. */
  getCheckIn(id: string): Promise<CheckIn | null>;
  updateCheckIn(id: string, input: CheckInInput): Promise<void>;
  deleteCheckIn(id: string): Promise<void>;
  /** Parties you host or were invited to, from a few hours ago onward, soonest first. */
  parties(): Promise<Party[]>;
  createParty(input: PartyInput): Promise<void>;
  answerParty(id: string, status: 'going' | 'declined'): Promise<void>;
  cancelParty(id: string): Promise<void>;
  /** Your own entry for something no source has, like a desert safari. */
  addCustom(category: Category, title: string, kind?: string, where?: string): Promise<Item>;
  highlights(userId: string): Promise<Highlights>;
  /** Friends of a friend (or yours). Empty unless you are friends with them. */
  friendsOf(userId: string): Promise<Profile[]>;
  /** Most liked on the app lately. */
  hot(categories?: Category[]): Promise<HotItem[]>;
  /** Your own check-ins in short: which items and how you rated them. */
  myItems(): Promise<{ itemId: string; verdict: Verdict; genres: string[] }[]>;
  postCheckIn(input: CheckInInput): Promise<void>;
  /** Opens your own uploaded book file in the share sheet (open it in a reader, save it, send it). */
  shareMyFile(filePath: string, name: string): Promise<void>;
  /** Send an item to friends without checking in. */
  recommend(item: Item, toIds: string[], message?: string): Promise<void>;

  lists(kind: ListKind): Promise<ListEntry[]>;
  /** Things both you and a friend saved and have not done yet. */
  matches(): Promise<Match[]>;
  savedIds(): Promise<Record<string, ListKind>>;
  saveItem(item: Item, recommendedBy?: string): Promise<void>;
  unsaveItem(itemId: string): Promise<void>;
  setDone(itemId: string, done: boolean): Promise<void>;

  profileView(userId: string): Promise<ProfileView>;
  /** Every check-in someone made in one category, newest first. Same privacy as their profile. */
  history(userId: string, category: Category): Promise<CheckIn[]>;
  topTen(userId: string, category: Category): Promise<Item[]>;
  setTopTen(category: Category, items: Item[]): Promise<void>;
  tasteMatch(userId: string, category: Category): Promise<number | null>;

  activity(): Promise<ActivityEvent[]>;
  watchPrompts(): Promise<WatchPrompt[]>;
  dismissPrompt(id: string): Promise<void>;
  importWatchHistory(events: WatchEventInput[]): Promise<number>;
}

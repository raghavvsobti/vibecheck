import type {
  Verdict,
  ChatEvents,
  ChatVerdict,
  DoingNow,
  MessageInfo,
  ChatPrivacy,
  Outgoing,
  Seen,
  ActivityEvent,
  Category,
  CheckIn,
  CheckInInput,
  Chat,
  LivePerson,
  Message,
  Reaction,
  Item,
  ItemDetails,
  ItemExtras,
  MyItem,
  Taste,
  Suggestion,
  SuggestInput,
  Invite,
  InviteFrom,
  ListEntry,
  ListKind,
  Notice,
  NoticeKind,
  PushDevice,
  Match,
  Person,
  Profile,
  ProfileInput,
  Party,
  HotItem,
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
  /** Pull to refresh wants the truth: drops answers shared between screens for a few seconds. */
  forgetShortCache(): void;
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
  /** The title and what your circle said about it. From our own database, so it is quick. */
  itemDetails(itemId: string): Promise<ItemDetails>;
  /** Trailer, cast, photos and where to watch. From outside sources, so it takes longer. */
  itemExtras(itemId: string): Promise<ItemExtras>;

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
  myItems(): Promise<MyItem[]>;
  /** Your quick start answers, or null when you have not done it. */
  myTaste(): Promise<Taste | null>;
  saveTaste(t: Taste): Promise<void>;
  /** Famous movies and shows to rate in the quick start. */
  starter(t: Taste): Promise<Item[]>;
  /** Titles and restaurants picked for your taste, beyond what friends rated. */
  suggest(i: SuggestInput): Promise<Suggestion[]>;
  /** Your invite link's code. */
  myInvite(): Promise<Invite>;
  /** Turns off the links you shared and makes a new one. */
  resetInvite(): Promise<Invite>;
  /** Who a code is from. Null when it no longer works. */
  inviteFrom(code: string): Promise<InviteFrom | null>;
  acceptInvite(code: string): Promise<void>;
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
  /** Every check-in someone made, all categories, newest first. */
  allHistory(userId: string): Promise<CheckIn[]>;
  topTen(userId: string, category: Category): Promise<Item[]>;
  setTopTen(category: Category, items: Item[]): Promise<void>;
  tasteMatch(userId: string, category: Category): Promise<number | null>;

  /** Set or clear (null) your reaction to a friend's check-in. */
  react(checkInId: string, kind: Reaction | null): Promise<void>;

  chats(): Promise<Chat[]>;
  /** Opens the direct chat with a friend, starting it if needed. Returns the chat id. */
  openDm(userId: string): Promise<string>;
  createGroup(name: string, memberIds: string[]): Promise<string>;
  /** The latest messages, oldest first. */
  /** The newest 100, oldest first. `before` gives the page before that time. */
  messages(chatId: string, before?: string): Promise<Message[]>;
  /** Uploads the photo or voice first. Resolves to the time the server gave it. Safe to repeat with the same id. */
  sendMessage(chatId: string, out: Outgoing): Promise<string>;
  editMessage(id: string, body: string): Promise<void>;
  /** Your own message: when each person got it and read it. */
  messageInfo(id: string): Promise<MessageInfo[]>;
  /** Null takes the photo off. */
  setGroupPhoto(chatId: string, file: { uri: string; mimeType: string } | null): Promise<void>;
  /** For everyone. A line that says so stays. */
  deleteMessage(m: Message): Promise<void>;
  /** An empty emoji takes yours back. */
  reactMessage(m: Message, emoji: string): Promise<void>;
  /** What the people in this chat said about these titles: item id to verdicts, newest per person. Only what you may see. */
  chatVerdicts(userIds: string[], itemIds: string[]): Promise<Record<string, ChatVerdict[]>>;
  /** Only the ids of the last 25. A small question that finds a message the live connection missed. */
  newestIds(chatId: string): Promise<string[]>;
  searchMessages(chatId: string, text: string): Promise<Message[]>;
  /** Tells the sender that messages reached this phone. */
  markDelivered(): Promise<void>;
  setTyping(chatId: string, on: boolean): Promise<void>;
  iAm(online: boolean): Promise<void>;
  /** Friends who share it: whether they are online, and when they last were. */
  friendsSeen(): Promise<Record<string, Seen>>;
  chatPrivacy(): Promise<ChatPrivacy>;
  saveChatPrivacy(p: ChatPrivacy): Promise<void>;
  setChatPrefs(chatId: string, p: { muted?: boolean; pinned?: boolean }): Promise<void>;
  markRead(chatId: string): Promise<void>;
  leaveChat(chatId: string): Promise<void>;
  addToGroup(chatId: string, userId: string): Promise<void>;
  renameGroup(chatId: string, name: string): Promise<void>;
  /** Live: messages, ticks, typing, reactions and who is online. Returns a function that stops listening. */
  onChat(on: ChatEvents): () => void;

  /** Check-ins by you and friends at places that have a spot on the map. */
  mapPins(): Promise<CheckIn[]>;
  /** Friends sharing their location right now. */
  liveFriends(): Promise<LivePerson[]>;
  /** Share your spot with friends, or pass null to hide (ghost mode). */
  shareLocation(at: { lat: number; lon: number } | null): Promise<void>;

  activity(): Promise<ActivityEvent[]>;
  doingNow(): Promise<DoingNow>;
  /** One at a time. Four hours later the app asks how it was. */
  startDoing(item: Item): Promise<void>;
  /** Ends it. `ask` brings the question now, otherwise it never comes. */
  stopDoing(id: string, ask: boolean): Promise<void>;
  /** Logs the verdict. Twice is the same as once. */
  answerDoing(id: string, verdict: Verdict): Promise<void>;
  watchPrompts(): Promise<WatchPrompt[]>;
  dismissPrompt(id: string): Promise<void>;
  importWatchHistory(events: WatchEventInput[]): Promise<number>;

  /** The id of your newest notice, 0 when there is none. */
  latestNotice(): Promise<number>;
  /** Notices after this id, oldest first, without messages you read already. */
  newNotices(after: number): Promise<Notice[]>;
  /** Calls back the moment something happens to you. Returns a function that stops listening. */
  onNotice(cb: (n: Notice) => void): () => void;
  mutedNotices(): Promise<NoticeKind[]>;
  muteNotices(kinds: NoticeKind[]): Promise<void>;
  registerDevice(d: PushDevice): Promise<void>;
  forgetDevice(token: string): Promise<void>;
  /** The public key browsers need for push. Null until the server is set up. */
  pushKey(): Promise<string | null>;
}

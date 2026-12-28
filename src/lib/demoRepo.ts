import AsyncStorage from '@react-native-async-storage/async-storage';
import { itemId, seedCheckIns, seedFriendIds, seedIncomingIds, seedItems, seedMatch, seedProfiles, seedTopTen } from '@/data/seed';
import { getNear } from './near';
import { emptyInfo, freeDetails, freeSearch, freeTrending, isFreeSource, type MediaRow } from '../../supabase/functions/_shared/freeMedia';
import { cuisineGroup } from '../../supabase/functions/_shared/taste';
import { deviceRegion, slug } from './format';
import { keepLocalFile, shareLocalFile } from './files';
import { GONE, mediaName } from './chatText';
import type { Repo } from './repoTypes';
import {
  listKindFor,
  type ActivityEvent,
  type Category,
  type CheckIn,
  type Chat,
  type LivePerson,
  type ChatPrivacy,
  type ChatVerdict,
  type Media,
  type Message,
  type Reaction,
  mapCategories,
  type BookFormat,
  type Birthday,
  type PartyStatus,
  type PartyKind,
  type Item,
  type ItemInfo,
  type ListKind,
  type Person,
  type Profile,
  type Taste,
  type Relation,
  type Verdict,
} from './types';

// Demo mode: everything lives on the device so the app works before Supabase is connected.

const KEY = 'nextflix-demo-v3';
const ME = 'me';
const HOUR = 3_600_000;

type StoredCheckIn = { id: string; userId: string; itemId: string; verdict: Verdict; note?: string; visibility: 'friends' | 'public'; createdAt: string; inTheatre?: boolean; platform?: string; bookFormat?: BookFormat; filePath?: string; inFeed?: boolean; notify?: boolean; doneOn?: string; withIds?: string[]; withText?: string };

type State = {
  me: Profile | null;
  items: Item[];
  /** Search results seen recently, so their pages open after a restart. */
  cache: Item[];
  blocked: string[];
  friendIds: string[];
  outgoing: string[];
  incoming: string[];
  checkIns: StoredCheckIn[];
  list: { itemId: string; kind: ListKind; recommendedBy?: string; doneAt?: string }[];
  topTen: Record<string, Partial<Record<Category, string[]>>>;
  prompts: { id: string; itemId: string; provider: string; finishedAt: string; dismissed?: boolean }[];
  taste?: Taste;
  birthday?: Birthday | null;
  parties?: { id: string; kind?: PartyKind; hostId: string; itemId?: string; title: string; place?: string; startsAt: string; note?: string; guests: { id: string; status: PartyStatus }[] }[];
  recs: { id: string; fromId: string; toId: string; itemId: string; message?: string; createdAt: string }[];
  reactions?: Record<string, Reaction>;
  chats?: { id: string; isGroup: boolean; name?: string; memberIds: string[]; readAt: string; photo?: string }[];
  messages?: DemoMessage[];
  chatPrefs?: Record<string, { muted?: boolean; pinned?: boolean }>;
  privacy?: ChatPrivacy;
  doing?: { id: string; itemId: string; at: string };
};

// Demo places get a spot on the map from this table.
const DEMO_SPOTS: Record<string, [number, number]> = {
  'place-kyoto': [35.0116, 135.7681],
  'place-taj-mahal': [27.1751, 78.0421],
  'place-santorini': [36.3932, 25.4615],
  'place-petra': [30.3285, 35.4444],
  'place-jebel-jais': [25.945, 56.128],
  'place-cappadocia': [38.6431, 34.8289],
  'place-hunza-valley': [36.3167, 74.65],
  'place-bali': [-8.4095, 115.1889],
  'place-lisbon': [38.7223, -9.1393],
  'place-leh': [34.1526, 77.5771],
  'place-rameswaram': [9.2876, 79.3129],
  'place-desert-safari': [24.83, 55.37],
};
const withSpot = (i: Item): Item => (i.lat === undefined && DEMO_SPOTS[i.id] ? { ...i, lat: DEMO_SPOTS[i.id][0], lon: DEMO_SPOTS[i.id][1] } : i);
// Friends "sharing" in the demo, around Dubai.
const DEMO_LIVE: [string, number, number, number][] = [['aisha', 25.1972, 55.2744, 6], ['omar', 24.4539, 54.3773, 50], ['sara', 25.3463, 55.4209, 140]];

/** The first chats in the demo: one friend and one group. */
type DemoMessage = { id: string; chatId: string; senderId: string; body: string; itemId?: string; createdAt: string; media?: Media; replyTo?: string; forwarded?: boolean; editedAt?: string; deleted?: boolean; mentions?: string[]; reactions?: { userId: string; emoji: string }[] };
const demoText = (s: State, m: DemoMessage) => (m.deleted ? GONE : m.body || (m.media ? mediaName[m.media.kind] : `Sent ${itemOf(s, m.itemId ?? '').title}`));
function demoMessage(s: State, m: DemoMessage): Message {
  const q = m.replyTo ? s.messages?.find((x) => x.id === m.replyTo) : undefined;
  return {
    id: m.id, chatId: m.chatId, sender: profileOf(s, m.senderId), mine: m.senderId === ME, body: m.body, item: m.itemId ? itemOf(s, m.itemId) : undefined, createdAt: m.createdAt,
    media: m.media, replyTo: m.replyTo, forwarded: m.forwarded, editedAt: m.editedAt, deleted: m.deleted, mentions: m.mentions, reactions: m.reactions?.filter((r) => r.emoji),
    quote: q ? { id: q.id, senderId: q.senderId, name: q.senderId === ME ? 'You' : profileOf(s, q.senderId).displayName, text: demoText(s, q), kind: q.media?.kind, url: q.media?.kind === 'image' ? q.media.url : undefined } : undefined,
  };
}

function demoChats(s: State) {
  if (s.chats) return;
  const t = (h: number) => new Date(Date.now() - h * HOUR).toISOString();
  s.chats = [
    { id: 'chat-aisha', isGroup: false, memberIds: ['aisha'], readAt: t(3) },
    { id: 'chat-weekend', isGroup: true, name: 'Weekend plans', memberIds: ['aisha', 'omar', 'sara'], readAt: t(30) },
  ];
  s.messages = [
    { id: 'm1', chatId: 'chat-aisha', senderId: 'aisha', body: 'Did you start Panchayat yet?', createdAt: t(4) },
    { id: 'm2', chatId: 'chat-aisha', senderId: ME, body: 'Tonight. Promise.', createdAt: t(3.5) },
    { id: 'm3', chatId: 'chat-aisha', senderId: 'aisha', body: 'Season 2 is even better.', createdAt: t(1) },
    { id: 'm4', chatId: 'chat-weekend', senderId: 'omar', body: 'Jebel Jais on Saturday?', createdAt: t(26) },
    { id: 'm5', chatId: 'chat-weekend', senderId: 'sara', body: 'In. I drive.', createdAt: t(25) },
    { id: 'm6', chatId: 'chat-weekend', senderId: 'omar', body: '', itemId: 'place-jebel-jais', createdAt: t(24) },
  ];
}

function seed(): State {
  const now = Date.now();
  return {
    me: null,
    items: seedItems.map((i) => ({ ...i })),
    cache: [],
    blocked: [],
    friendIds: [...seedFriendIds],
    outgoing: [],
    incoming: [...seedIncomingIds],
    checkIns: seedCheckIns.map((c) => ({ id: c.id, userId: c.userId, itemId: c.itemId, verdict: c.verdict, note: c.note, visibility: 'friends', createdAt: new Date(now - c.hoursAgo * HOUR).toISOString() })),
    list: [
      { itemId: itemId('tv', 'Ramayan'), kind: 'watch', recommendedBy: 'aisha' },
      { itemId: itemId('tv', 'Panchayat'), kind: 'watch', recommendedBy: 'omar' },
      { itemId: itemId('movie', 'Dune: Part Two'), kind: 'watch', recommendedBy: 'omar' },
      { itemId: itemId('book', 'Atomic Habits'), kind: 'read', recommendedBy: 'sara' },
      { itemId: itemId('book', 'Sapiens'), kind: 'read', recommendedBy: 'omar' },
      { itemId: itemId('game', 'Elden Ring'), kind: 'play', recommendedBy: 'omar' },
      { itemId: itemId('place', 'Taj Mahal'), kind: 'visit', recommendedBy: 'omar' },
      { itemId: itemId('place', 'Kyoto'), kind: 'visit' },
    ],
    topTen: JSON.parse(JSON.stringify(seedTopTen)),
    prompts: [{ id: 'p1', itemId: itemId('tv', 'Ramayan'), provider: 'netflix', finishedAt: new Date(now - 1.5 * HOUR).toISOString() }],
    recs: [
      { id: 'r1', fromId: 'aisha', toId: ME, itemId: itemId('tv', 'Panchayat'), message: "You'll love the village chaos.", createdAt: new Date(now - 1 * HOUR).toISOString() },
      { id: 'r2', fromId: ME, toId: 'omar', itemId: itemId('movie', 'Dune: Part Two'), createdAt: new Date(now - 200 * HOUR).toISOString() },
    ],
  };
}

let state: State | null = null;

async function S(): Promise<State> {
  if (state) return state;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    state = raw ? ({ cache: [], blocked: [], ...JSON.parse(raw) } as State) : seed();
  } catch {
    state = seed();
  }
  return state;
}

async function save() {
  if (state) await AsyncStorage.setItem(KEY, JSON.stringify(state));
}

const profileOf = (s: State, id: string): Profile =>
  id === ME && s.me ? s.me : (seedProfiles.find((p) => p.id === id) ?? { id, handle: id, displayName: id, isPublic: false });

const itemOf = (s: State, id: string): Item => s.items.find((i) => i.id === id) ?? s.cache.find((i) => i.id === id) ?? s.items[0];

/** Keeps an item for good once it is saved, checked in, sent or ranked. */
function keep(s: State, item: Item) {
  if (!s.items.some((i) => i.id === item.id)) s.items.push(item);
}

function rowToItem(s: State, r: MediaRow): Item {
  const known = [...s.items, ...s.cache].find((i) => i.source === r.source && i.externalId === r.external_id);
  if (known) return known;
  const item: Item = {
    id: `${r.source}-${slug(r.external_id) || Date.now()}`,
    category: r.category,
    title: r.title,
    subtitle: r.subtitle ?? undefined,
    imageUrl: r.image_url ?? undefined,
    backdropUrl: r.backdrop_url ?? undefined,
    source: r.source,
    externalId: r.external_id,
    genres: r.genres?.length ? r.genres : undefined,
    lat: r.lat,
    lon: r.lon,
  };
  s.cache = [item, ...s.cache.filter((c) => c.id !== item.id)].slice(0, 300);
  return item;
}

// Sample titles start without artwork. The first time one shows up, look it up in the free sources
// and attach the real source, so posters, photos and detail pages are real.
const tried = new Set<string>();
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function hydrateOne(item: Item) {
  if (item.source !== 'demo' || tried.has(item.id)) return;
  tried.add(item.id);
  const cat = item.category;
  const rows = await freeSearch(item.title, [cat], { country: deviceRegion() });
  const best = rows.find((r) => norm(r.title) === norm(item.title)) ?? rows.find((r) => norm(r.title).startsWith(norm(item.title))) ?? rows[0];
  if (!best) return;
  item.source = best.source;
  item.externalId = best.external_id;
  item.imageUrl = best.image_url ?? item.imageUrl;
  if (!item.genres?.length && best.genres?.length) item.genres = best.genres;
  item.backdropUrl = best.backdrop_url ?? item.backdropUrl;
}

async function hydrate(s: State, ids: string[]) {
  const todo = [...new Set(ids)].map((id) => s.items.find((i) => i.id === id)).filter((i): i is Item => !!i && i.source === 'demo' && !tried.has(i.id));
  if (!todo.length) return;
  const work = (async () => {
    // Small batches keep well inside the free sources' rate limits.
    for (let k = 0; k < todo.length; k += 3) await Promise.allSettled(todo.slice(k, k + 3).map(hydrateOne));
    await save();
  })();
  // Never hold a screen hostage to the network. Whatever finishes in time shows now, the rest next time.
  await Promise.race([work, new Promise((r) => setTimeout(r, 6000))]);
}

const relationOf = (s: State, id: string): Relation =>
  id === ME ? 'self' : s.blocked.includes(id) ? 'blocked' : s.friendIds.includes(id) ? 'friend' : s.outgoing.includes(id) ? 'requested' : s.incoming.includes(id) ? 'incoming' : 'none';

const visibleIds = (s: State) => [ME, ...s.friendIds.filter((f) => !s.blocked.includes(f))];

function toCheckIn(s: State, c: StoredCheckIn): CheckIn {
  const mine = s.reactions?.[c.id];
  // Demo friends "react" to your check-ins in a fixed pattern.
  const seeded = c.userId === ME ? { same: (c.id.length % 3) + 1, noway: c.id.length % 2 } : { same: c.id.charCodeAt(c.id.length - 1) % 3, noway: 0 };
  return { reactions: { same: seeded.same + (mine === 'same' ? 1 : 0), noway: seeded.noway + (mine === 'noway' ? 1 : 0), mine }, id: c.id, user: profileOf(s, c.userId), item: itemOf(s, c.itemId), verdict: c.verdict, note: c.note, visibility: c.visibility, createdAt: c.createdAt, inTheatre: c.inTheatre, platform: c.platform, bookFormat: c.bookFormat, filePath: c.filePath, inFeed: c.inFeed !== false, notify: !!c.notify,
    doneOn: c.doneOn, withText: c.withText, withIds: c.withIds ?? [], withPeople: (c.withIds ?? []).length ? (c.withIds ?? []).map((id) => profileOf(s, id)) : undefined };
}

const delay = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 120));

export const demoRepo: Repo = {
  mode: 'demo',

  async getMyProfile() {
    return (await S()).me;
  },
  async saveMyProfile(input) {
    const s = await S();
    s.me = {
      id: ME,
      handle: input.handle,
      displayName: input.displayName,
      city: input.city,
      isPublic: input.isPublic,
      avatarUrl: s.me?.avatarUrl,
      bio: input.bio !== undefined ? input.bio.trim() || undefined : s.me?.bio,
    };
    await save();
    return s.me;
  },
  async setAvatar(file) {
    const s = await S();
    if (!s.me) throw new Error('Not signed in');
    s.me = { ...s.me, avatarUrl: file ? await keepLocalFile(file.uri, `avatar-${Date.now()}.jpg`) : undefined };
    await save();
    return s.me;
  },
  async myBirthday() {
    return delay((await S()).birthday ?? null);
  },
  async saveBirthday(b) {
    const s = await S();
    s.birthday = b;
    await save();
  },
  async friendBirthdays() {
    // Demo: one friend today, one in three days, so the reminders have something to show.
    const s = await S();
    const at = (days: number) => new Date(Date.now() + days * 86400000);
    return delay(
      s.friendIds.slice(0, 3).map((id, i) => {
        const d = at([0, 3, 40][i]);
        return { profile: profileOf(s, id), month: d.getMonth() + 1, day: d.getDate(), year: i === 0 ? 1996 : undefined };
      }),
    );
  },
  async isHandleFree(handle) {
    return delay(!seedProfiles.some((p) => p.handle === handle));
  },
  async signOut() {},
  forgetShortCache() {},
  async deleteAccount() {
    state = seed();
    await AsyncStorage.removeItem(KEY);
  },

  async searchPeople(q) {
    const s = await S();
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    const out: Person[] = seedProfiles
      .filter((p) => p.displayName.toLowerCase().includes(needle) || p.handle.includes(needle))
      .map((p) => ({ ...p, relation: relationOf(s, p.id) }));
    return delay(out);
  },
  async friends() {
    const s = await S();
    return s.friendIds.map((id) => profileOf(s, id));
  },
  async sendRequest(userId) {
    const s = await S();
    if (!s.outgoing.includes(userId)) s.outgoing.push(userId);
    await save();
  },
  async acceptRequest(userId) {
    const s = await S();
    s.incoming = s.incoming.filter((i) => i !== userId);
    if (!s.friendIds.includes(userId)) s.friendIds.push(userId);
    await save();
  },
  async removeFriend(userId) {
    const s = await S();
    s.friendIds = s.friendIds.filter((i) => i !== userId);
    s.outgoing = s.outgoing.filter((i) => i !== userId);
    s.incoming = s.incoming.filter((i) => i !== userId);
    await save();
  },
  async block(userId) {
    const s = await S();
    if (!s.blocked.includes(userId)) s.blocked.push(userId);
    s.friendIds = s.friendIds.filter((i) => i !== userId);
    s.outgoing = s.outgoing.filter((i) => i !== userId);
    s.incoming = s.incoming.filter((i) => i !== userId);
    await save();
  },
  async unblock(userId) {
    const s = await S();
    s.blocked = s.blocked.filter((i) => i !== userId);
    await save();
  },
  async blockedPeople() {
    const s = await S();
    return s.blocked.map((id) => profileOf(s, id));
  },

  async addCustom(category, title, kind, where) {
    const s = await S();
    const item = rowToItem(s, { category, source: 'custom', external_id: `me:${Date.now()}`, title: title.trim(), subtitle: [kind, where].filter(Boolean).join(' · ') || null, genres: kind ? [kind] : [] });
    await save();
    return item;
  },
  async trending(categories) {
    const s = await S();
    const n = await getNear();
    const lists = await Promise.all(categories.map((c) => freeTrending(c, { country: deviceRegion(), near: n ?? undefined }).catch(() => [] as MediaRow[])));
    const rows: MediaRow[] = [];
    for (let i = 0; i < 18; i++) for (const l of lists) if (l[i]) rows.push(l[i]);
    const seen = new Set<string>();
    const items = rows.filter((r) => !seen.has(`${r.source}:${r.external_id}`) && seen.add(`${r.source}:${r.external_id}`)).slice(0, 24).map((r) => rowToItem(s, r));
    await save();
    return items;
  },
  async searchMedia(q, categories) {
    const s = await S();
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    const n = await getNear();
    const rows = await freeSearch(q.trim(), categories, { country: deviceRegion(), near: n ?? undefined }).catch(() => [] as MediaRow[]);
    if (rows.length) {
      const items = rows.map((r) => rowToItem(s, r));
      await save();
      return items;
    }
    // Offline: fall back to titles already on the device.
    return [...s.items, ...s.cache].filter((i) => i.title.toLowerCase().includes(needle) && (!categories || categories.includes(i.category))).slice(0, 20);
  },
  async itemDetails(id) {
    const s = await S();
    const item = itemOf(s, id);
    await hydrate(s, [item.id]);
    const visible = visibleIds(s);
    const rows = s.checkIns.filter((c) => c.itemId === id && visible.includes(c.userId));
    const counts: Record<Verdict, number> = { loved: 0, liked: 0, timepass: 0, skip: 0 };
    rows.forEach((c) => (counts[c.verdict] += 1));
    return {
      item,
      counts,
      notes: rows.filter((c) => c.note && c.userId !== ME).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3).map((c) => toCheckIn(s, c)),
      myVerdict: rows.find((c) => c.userId === ME)?.verdict,
    };
  },
  async itemExtras(id) {
    const s = await S();
    const item = itemOf(s, id);
    let info: ItemInfo = emptyInfo();
    if (isFreeSource(item.source)) {
      try {
        info = await freeDetails(item.source, item.externalId, item.category, { country: deviceRegion() });
        if (!item.imageUrl && info.image_url) item.imageUrl = info.image_url;
        if (!item.backdropUrl && info.backdrop_url) item.backdropUrl = info.backdrop_url;
        if (!item.genres?.length && info.tags.length) item.genres = info.tags.slice(0, 4);
      } catch {
        // Offline or source down: the page still shows what is stored.
      }
    }
    return { item, providers: info.streaming.map((name) => ({ name, type: 'flatrate' as const })), info };
  },

  async feed() {
    const s = await S();
    const visible = visibleIds(s);
    const rows = s.checkIns.filter((c) => visible.includes(c.userId) && c.inFeed !== false);
    await hydrate(s, rows.map((c) => c.itemId));
    return rows
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((c) => toCheckIn(s, c));
  },
  async postCheckIn(input) {
    const s = await S();
    keep(s, input.item);
    const createdAt = new Date().toISOString();
    // Demo mode keeps an uploaded book on the device, in the app's own folder.
    let filePath: string | undefined;
    if (input.file) filePath = await keepLocalFile(input.file.uri, input.file.name);
    s.checkIns.push({
      id: `c-${Date.now()}`,
      userId: ME,
      itemId: input.item.id,
      verdict: input.verdict,
      note: input.note,
      visibility: input.visibility,
      createdAt,
      inTheatre: input.inTheatre || undefined,
      platform: input.platform,
      bookFormat: input.bookFormat,
      filePath,
      inFeed: input.inFeed !== false,
      notify: !!input.notify,
      doneOn: input.doneOn,
      withIds: input.withIds ?? [],
      withText: input.withText?.trim() || undefined,
    });
    for (const to of input.recommendTo) s.recs.push({ id: `r-${Date.now()}-${to}`, fromId: ME, toId: to, itemId: input.item.id, message: input.note, createdAt });
    if (input.promptId) s.prompts = s.prompts.filter((p) => p.id !== input.promptId);
    await save();
  },
  async parties() {
    const s = await S();
    // Demo: one invite from a friend so the flow is visible.
    if (!s.parties) {
      const host = s.friendIds[0];
      const at = new Date(Date.now() + 2 * 86400000);
      at.setHours(20, 0, 0, 0);
      s.parties = host ? [{ id: 'p-demo', hostId: host, itemId: s.checkIns[0]?.itemId, title: 'Movie night', place: 'PVR Phoenix, Lower Parel', startsAt: at.toISOString(), note: 'Popcorn on me', guests: [{ id: ME, status: 'invited' }] }] : [];
      await save();
    }
    const since = Date.now() - 6 * 3600000;
    const list = s.parties.filter((p) => new Date(p.startsAt).getTime() >= since).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    await hydrate(s, list.flatMap((p) => (p.itemId ? [p.itemId] : [])));
    return list.map((p) => ({
      id: p.id,
      kind: p.kind ?? 'watch',
      host: p.hostId === ME ? s.me! : profileOf(s, p.hostId),
      item: p.itemId ? itemOf(s, p.itemId) : undefined,
      title: p.title,
      place: p.place,
      startsAt: p.startsAt,
      note: p.note,
      guests: p.guests.map((g) => ({ profile: g.id === ME ? s.me! : profileOf(s, g.id), status: g.status })),
      me: p.hostId === ME ? ('host' as const) : (p.guests.find((g) => g.id === ME)?.status ?? 'invited'),
    }));
  },
  async createParty(input) {
    const s = await S();
    if (input.item) keep(s, input.item);
    s.parties = [...(s.parties ?? []), { id: `p-${Date.now()}`, kind: input.kind, hostId: ME, itemId: input.item?.id, title: input.title, place: input.place, startsAt: input.startsAt, note: input.note, guests: input.guestIds.map((id) => ({ id, status: 'invited' as const })) }];
    await save();
  },
  async answerParty(id, status) {
    const s = await S();
    const g = s.parties?.find((p) => p.id === id)?.guests.find((x) => x.id === ME);
    if (g) g.status = status;
    await save();
  },
  async cancelParty(id) {
    const s = await S();
    s.parties = (s.parties ?? []).filter((p) => !(p.id === id && p.hostId === ME));
    await save();
  },
  async highlights(userId) {
    const s = await S();
    const id = userId === 'me' ? ME : userId;
    const counts = new Map<string, number>();
    for (const c of s.checkIns) if (c.userId === id) for (const w of c.withIds ?? []) counts.set(w, (counts.get(w) ?? 0) + 1);
    const plans: Partial<Record<PartyKind, number>> = {};
    for (const p of s.parties ?? []) {
      if (new Date(p.startsAt).getTime() > Date.now()) continue;
      const went = p.hostId === id || p.guests.some((g) => g.id === id && g.status === 'going');
      if (!went) continue;
      plans[p.kind ?? 'watch'] = (plans[p.kind ?? 'watch'] ?? 0) + 1;
      for (const o of [p.hostId, ...p.guests.filter((g) => g.status === 'going').map((g) => g.id)]) if (o !== id) counts.set(o, (counts.get(o) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return { dearest: top ? { profile: top[0] === ME ? s.me! : profileOf(s, top[0]), times: top[1] } : undefined, plans };
  },
  async friendsOf(userId) {
    const s = await S();
    if (userId === 'me' || userId === ME) return s.friendIds.map((id) => profileOf(s, id));
    if (!s.friendIds.includes(userId)) return [];
    // Demo: friends know each other.
    return [s.me!, ...s.friendIds.filter((id) => id !== userId).map((id) => profileOf(s, id))];
  },
  async getCheckIn(id) {
    const s = await S();
    const c = s.checkIns.find((x) => x.id === id && x.userId === ME);
    if (!c) return null;
    await hydrate(s, [c.itemId]);
    return toCheckIn(s, c);
  },
  async updateCheckIn(id, input) {
    const s = await S();
    const c = s.checkIns.find((x) => x.id === id && x.userId === ME);
    if (!c) throw new Error('Check-in not found');
    Object.assign(c, {
      verdict: input.verdict,
      note: input.note,
      visibility: input.visibility,
      inTheatre: input.inTheatre || undefined,
      platform: input.platform,
      bookFormat: input.bookFormat,
      inFeed: input.inFeed !== false,
      doneOn: input.doneOn,
      withIds: input.withIds ?? [],
      withText: input.withText?.trim() || undefined,
    });
    if (input.file) c.filePath = await keepLocalFile(input.file.uri, input.file.name);
    await save();
  },
  async deleteCheckIn(id) {
    const s = await S();
    s.checkIns = s.checkIns.filter((x) => !(x.id === id && x.userId === ME));
    await save();
  },
  async shareMyFile(filePath, name) {
    await shareLocalFile(filePath, name);
  },
  async friendsPicks() {
    const s = await S();
    const friends = new Set(visibleIds(s).filter((id) => id !== ME));
    const rows = s.checkIns.filter((c) => friends.has(c.userId));
    await hydrate(s, rows.map((c) => c.itemId));
    return rows.map((c) => toCheckIn(s, c)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async hot(categories) {
    const s = await S();
    const since = Date.now() - 14 * 86400000;
    const by = new Map<string, { people: Set<string>; loved: number; liked: number; score: number }>();
    for (const c of s.checkIns) {
      if (new Date(c.createdAt).getTime() < since) continue;
      const it = itemOf(s, c.itemId);
      if (categories?.length && it && !categories.includes(it.category)) continue;
      const e = by.get(c.itemId) ?? { people: new Set<string>(), loved: 0, liked: 0, score: 0 };
      e.people.add(c.userId);
      if (c.verdict === 'loved') e.loved++;
      if (c.verdict === 'liked') e.liked++;
      e.score += { loved: 3, liked: 2, timepass: 1, skip: -1 }[c.verdict];
      by.set(c.itemId, e);
    }
    const top = [...by.entries()].filter(([, e]) => e.score > 0).sort((a, b) => b[1].score - a[1].score).slice(0, 20);
    await hydrate(s, top.map(([id]) => id));
    return top.map(([id, e]) => ({ item: itemOf(s, id), people: e.people.size, loved: e.loved, liked: e.liked }));
  },
  async myItems() {
    const s = await S();
    return s.checkIns.filter((c) => c.userId === ME).map((c) => ({ itemId: c.itemId, verdict: c.verdict, genres: itemOf(s, c.itemId).genres ?? [], category: itemOf(s, c.itemId).category }));
  },
  async myTaste() {
    return (await S()).taste ?? null;
  },
  async saveTaste(t) {
    const s = await S();
    s.taste = t;
    await save();
  },
  async starter() {
    const s = await S();
    const items = s.items.filter((i) => i.category === 'movie' || i.category === 'tv').slice(0, 24);
    await hydrate(s, items.map((i) => i.id));
    return items;
  },
  async suggest(i) {
    const items = await demoRepo.trending(i.categories);
    const want = new Set([...i.genres, ...i.cuisines]);
    return items.filter((x) => (x.genres ?? []).some((g) => want.has(cuisineGroup(g)))).map((item) => ({ item }));
  },
  async myInvite() {
    return { code: 'demo12345678', expiresAt: new Date(Date.now() + 14 * 86400000).toISOString() };
  },
  async resetInvite() {
    return { code: 'demo87654321', expiresAt: new Date(Date.now() + 14 * 86400000).toISOString() };
  },
  async inviteFrom(code) {
    const s = await S();
    return code.startsWith('demo') ? { id: 'aisha', handle: 'aisha', displayName: 'Aisha Khan', already: s.friendIds.includes('aisha') } : null;
  },
  async acceptInvite() {
    await demoRepo.acceptRequest('aisha');
  },
  async recommend(item, toIds, message) {
    const s = await S();
    keep(s, item);
    const createdAt = new Date().toISOString();
    demoChats(s);
    for (const to of toIds) {
      if (!s.friendIds.includes(to)) continue;
      s.recs.push({ id: `r-${Date.now()}-${to}`, fromId: ME, toId: to, itemId: item.id, message, createdAt });
      let c = s.chats!.find((x) => !x.isGroup && x.memberIds[0] === to);
      if (!c) s.chats!.push((c = { id: `chat-${to}`, isGroup: false, memberIds: [to], readAt: createdAt }));
      s.messages!.push({ id: `p-${Date.now()}-${to}`, chatId: c.id, senderId: ME, body: message ?? '', itemId: item.id, createdAt });
    }
    await save();
  },

  async lists(kind) {
    const s = await S();
    await hydrate(s, s.list.filter((l) => l.kind === kind).map((l) => l.itemId));
    return s.list
      .filter((l) => l.kind === kind)
      .map((l) => ({ item: itemOf(s, l.itemId), kind: l.kind, recommendedBy: l.recommendedBy ? profileOf(s, l.recommendedBy) : undefined, doneAt: l.doneAt }));
  },
  // Demo friends have no lists, so a match is anything you saved that a friend loved.
  async matches() {
    const s = await S();
    const out: { friend: Profile; item: Item }[] = [];
    for (const l of s.list.filter((x) => !x.doneAt)) {
      const c = s.checkIns.find((k) => k.itemId === l.itemId && k.userId !== ME && k.verdict === 'loved');
      const item = s.items.find((i) => i.id === l.itemId) ?? s.cache.find((i) => i.id === l.itemId);
      if (c && item) out.push({ friend: profileOf(s, c.userId), item });
    }
    return out;
  },
  async savedIds() {
    const s = await S();
    return Object.fromEntries(s.list.map((l) => [l.itemId, l.kind]));
  },
  async saveItem(item, recommendedBy) {
    const s = await S();
    keep(s, item);
    if (!s.list.some((l) => l.itemId === item.id)) s.list.unshift({ itemId: item.id, kind: listKindFor[item.category], recommendedBy: recommendedBy && recommendedBy !== ME ? recommendedBy : undefined });
    await save();
  },
  async unsaveItem(id) {
    const s = await S();
    s.list = s.list.filter((l) => l.itemId !== id);
    await save();
  },
  async setDone(id, done) {
    const s = await S();
    const row = s.list.find((l) => l.itemId === id);
    if (row) row.doneAt = done ? new Date().toISOString() : undefined;
    await save();
  },

  async profileView(userId) {
    const s = await S();
    const profile = profileOf(s, userId === 'me' ? ME : userId);
    const relation = relationOf(s, profile.id);
    return {
      profile,
      relation,
      checkinCount: s.checkIns.filter((c) => c.userId === profile.id).length + (profile.id === 'aisha' ? 210 : 40),
      friendCount: profile.id === ME ? s.friendIds.length : 38,
      canSee: relation === 'self' || relation === 'friend' || (profile.isPublic && relation !== 'blocked'),
    };
  },
  async history(userId, category) {
    const s = await S();
    const id = userId === 'me' ? ME : userId;
    if (s.blocked.includes(id)) return [];
    const cats = [category];
    const rows = s.checkIns.filter((c) => c.userId === id);
    await hydrate(s, rows.map((c) => c.itemId));
    return rows
      .map((c) => toCheckIn(s, c))
      .filter((c) => cats.includes(c.item.category))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async allHistory(userId) {
    const s = await S();
    const id = userId === 'me' ? ME : userId;
    if (s.blocked.includes(id)) return [];
    const rows = s.checkIns.filter((c) => c.userId === id);
    await hydrate(s, rows.map((c) => c.itemId));
    return rows.map((c) => toCheckIn(s, c)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async topTen(userId, category) {
    const s = await S();
    if (s.blocked.includes(userId)) return [];
    const ids = s.topTen[userId === 'me' ? ME : userId]?.[category] ?? [];
    await hydrate(s, ids);
    return ids.map((id) => itemOf(s, id));
  },
  async setTopTen(category, items) {
    const s = await S();
    for (const it of items) keep(s, it);
    s.topTen[ME] = { ...s.topTen[ME], [category]: items.slice(0, 10).map((i) => i.id) };
    await save();
  },
  async tasteMatch(userId, category) {
    return seedMatch[userId]?.[category] ?? null;
  },

  async activity() {
    const s = await S();
    const out: ActivityEvent[] = [];
    await hydrate(s, s.recs.map((r) => r.itemId));
    for (const r of s.recs) {
      if (s.blocked.includes(r.fromId) || s.blocked.includes(r.toId)) continue;
      if (r.toId === ME) out.push({ type: 'rec', id: r.id, from: profileOf(s, r.fromId), item: itemOf(s, r.itemId), message: r.message, createdAt: r.createdAt });
      if (r.fromId === ME) {
        const seen = s.checkIns.find((c) => c.userId === r.toId && c.itemId === r.itemId && c.createdAt > r.createdAt);
        if (seen) out.push({ type: 'rec-seen', id: `seen-${r.id}`, by: profileOf(s, r.toId), item: itemOf(s, r.itemId), verdict: seen.verdict, createdAt: seen.createdAt });
      }
    }
    s.incoming.forEach((id, i) => out.push({ type: 'request', id: `req-${id}`, from: profileOf(s, id), createdAt: new Date(Date.now() - (6 + i) * HOUR).toISOString() }));
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async doingNow() {
    const s = await S();
    const mk = (d: { id: string; userId: string; itemId: string; at: string }) => ({ id: d.id, user: profileOf(s, d.userId), item: itemOf(s, d.itemId), startedAt: d.at, askAt: new Date(Date.parse(d.at) + 4 * HOUR).toISOString() });
    const mine = s.doing ? mk({ ...s.doing, userId: ME }) : undefined;
    const over = !!mine && Date.parse(mine.askAt) <= Date.now();
    return { mine: over ? undefined : mine, due: over ? [mine!] : [], friends: s.friendIds.includes('aisha') ? [mk({ id: 'demo-now', userId: 'aisha', itemId: itemId('tv', 'Panchayat'), at: new Date(Date.now() - 40 * 60_000).toISOString() })] : [] };
  },
  async startDoing(item) {
    const s = await S();
    keep(s, item);
    s.doing = { id: `d-${Date.now()}`, itemId: item.id, at: new Date().toISOString() };
    await save();
  },
  async stopDoing(_id, ask) {
    const s = await S();
    if (s.doing) s.doing = ask ? { ...s.doing, at: new Date(Date.now() - 4 * HOUR).toISOString() } : undefined;
    await save();
  },
  async answerDoing(_id, verdict) {
    const s = await S();
    if (s.doing) s.checkIns.push({ id: `c-${Date.now()}`, userId: ME, itemId: s.doing.itemId, verdict, visibility: 'friends', createdAt: new Date().toISOString() });
    s.doing = undefined;
    await save();
  },
  async watchPrompts() {
    const s = await S();
    await hydrate(s, s.prompts.map((p) => p.itemId));
    return s.prompts.filter((p) => !p.dismissed).map((p) => ({ id: p.id, item: itemOf(s, p.itemId), provider: p.provider, finishedAt: p.finishedAt }));
  },
  async dismissPrompt(id) {
    const s = await S();
    s.prompts = s.prompts.filter((p) => p.id !== id);
    await save();
  },
  async importWatchHistory(events) {
    const s = await S();
    let n = 0;
    for (const e of events.slice(0, 15)) {
      let item = s.items.find((i) => (i.category === 'tv' || i.category === 'movie') && i.title.toLowerCase() === e.title.toLowerCase());
      if (!item) {
        item = { id: `tv-${slug(e.title)}`, category: 'tv', title: e.title, source: 'demo', externalId: slug(e.title) };
        s.items.push(item);
        await hydrateOne(item).catch(() => {});
      }
      const finishedAt = e.finishedAt.toISOString();
      if (s.prompts.some((p) => p.itemId === item!.id && p.finishedAt === finishedAt)) continue;
      s.prompts.push({ id: `p-${Date.now()}-${n}`, itemId: item.id, provider: e.provider, finishedAt });
      n += 1;
    }
    await save();
    return n;
  },

  async react(checkInId, kind) {
    const s = await S();
    s.reactions = { ...(s.reactions ?? {}) };
    if (kind) s.reactions[checkInId] = kind;
    else delete s.reactions[checkInId];
    await save();
  },

  async chats() {
    const s = await S();
    demoChats(s);
    return s.chats!
      .map((c): Chat => {
        const msgs = (s.messages ?? []).filter((m) => m.chatId === c.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        const last = msgs[msgs.length - 1];
        return {
          id: c.id,
          isGroup: c.isGroup,
          name: c.name,
          members: c.memberIds.map((id) => profileOf(s, id)),
          lastText: last ? demoText(s, last) : undefined,
          lastId: last?.id,
          photo: c.photo ? { path: c.photo, url: c.photo } : undefined,
          ...s.chatPrefs?.[c.id],
          // Demo friends read everything a minute later.
          receipts: c.memberIds.map((userId) => ({ userId, deliveredAt: new Date().toISOString(), readAt: new Date(Date.now() - 60_000).toISOString() })),
          lastSenderId: last?.senderId,
          lastAt: last?.createdAt ?? c.readAt,
          unread: msgs.filter((m) => m.senderId !== ME && m.createdAt > c.readAt).length,
        };
      })
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.lastAt.localeCompare(a.lastAt));
  },
  async openDm(userId) {
    const s = await S();
    demoChats(s);
    let c = s.chats!.find((x) => !x.isGroup && x.memberIds[0] === userId);
    if (!c) {
      c = { id: `chat-${userId}`, isGroup: false, memberIds: [userId], readAt: new Date().toISOString() };
      s.chats!.push(c);
      await save();
    }
    return c.id;
  },
  async createGroup(name, memberIds) {
    const s = await S();
    demoChats(s);
    const id = `chat-${Date.now()}`;
    s.chats!.push({ id, isGroup: true, name: name.trim(), memberIds: [...new Set(memberIds)], readAt: new Date().toISOString() });
    await save();
    return id;
  },
  async messages(chatId, before) {
    const s = await S();
    demoChats(s);
    if (before) return [];
    return (s.messages ?? []).filter((m) => m.chatId === chatId).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((m) => demoMessage(s, m));
  },
  async chatVerdicts(userIds, itemIds) {
    const s = await S();
    const out: Record<string, ChatVerdict[]> = {};
    for (const c of [...s.checkIns].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
      if (!itemIds.includes(c.itemId) || !(c.userId === ME || userIds.includes(c.userId))) continue;
      const l = (out[c.itemId] ??= []);
      if (!l.some((x) => x.userId === c.userId)) l.push({ id: c.id, userId: c.userId, verdict: c.verdict, note: c.note });
    }
    return out;
  },
  async newestIds() {
    return [];
  },
  async searchMessages(chatId, text) {
    const s = await S();
    const q = text.trim().toLowerCase();
    return q ? (s.messages ?? []).filter((m) => m.chatId === chatId && m.body.toLowerCase().includes(q)).map((m) => demoMessage(s, m)).reverse() : [];
  },
  async sendMessage(chatId, out) {
    const s = await S();
    demoChats(s);
    if (out.item) keep(s, out.item);
    const now = new Date().toISOString();
    if (!s.messages!.some((m) => m.id === out.id))
      s.messages!.push({ id: out.id, chatId, senderId: ME, body: out.body.trim().slice(0, 2000), itemId: out.item?.id, createdAt: now, media: out.media, replyTo: out.replyTo, forwarded: out.forwarded, mentions: out.mentions });
    const c = s.chats!.find((x) => x.id === chatId);
    if (c) c.readAt = now;
    await save();
    return now;
  },
  async editMessage(id, body) {
    const s = await S();
    const m = s.messages?.find((x) => x.id === id);
    if (m) Object.assign(m, { body: body.trim(), editedAt: new Date().toISOString() });
    await save();
  },
  async messageInfo() {
    return [];
  },
  async setGroupPhoto(chatId, file) {
    const s = await S();
    const c = s.chats?.find((x) => x.id === chatId);
    if (c) c.photo = file?.uri;
    await save();
  },
  async deleteMessage({ id }) {
    const s = await S();
    const m = s.messages?.find((x) => x.id === id);
    if (m) Object.assign(m, { body: '', deleted: true, itemId: undefined, media: undefined, replyTo: undefined, reactions: [] });
    await save();
  },
  async reactMessage({ id }, emoji) {
    const s = await S();
    const m = s.messages?.find((x) => x.id === id);
    if (m) m.reactions = [...(m.reactions ?? []).filter((r) => r.userId !== ME), ...(emoji ? [{ userId: ME, emoji }] : [])];
    await save();
  },
  async markDelivered() {},
  async setTyping() {},
  async iAm() {},
  async friendsSeen() {
    return { aisha: { online: true, at: new Date().toISOString() }, omar: { online: false, at: new Date(Date.now() - 2 * HOUR).toISOString() } };
  },
  async chatPrivacy() {
    return (await S()).privacy ?? { lastSeen: true, read: true };
  },
  async saveChatPrivacy(p) {
    (await S()).privacy = p;
    await save();
  },
  async setChatPrefs(chatId, p) {
    const s = await S();
    s.chatPrefs = { ...s.chatPrefs, [chatId]: { ...s.chatPrefs?.[chatId], ...p } };
    await save();
  },
  async markRead(chatId) {
    const s = await S();
    demoChats(s);
    const c = s.chats!.find((x) => x.id === chatId);
    if (c) c.readAt = new Date().toISOString();
    await save();
  },
  async leaveChat(chatId) {
    const s = await S();
    demoChats(s);
    s.chats = s.chats!.filter((c) => c.id !== chatId);
    s.messages = (s.messages ?? []).filter((m) => m.chatId !== chatId);
    await save();
  },
  async addToGroup(chatId, userId) {
    const s = await S();
    demoChats(s);
    const c = s.chats!.find((x) => x.id === chatId && x.isGroup);
    if (c && !c.memberIds.includes(userId)) c.memberIds.push(userId);
    await save();
  },
  async renameGroup(chatId, name) {
    const s = await S();
    demoChats(s);
    const c = s.chats!.find((x) => x.id === chatId && x.isGroup);
    if (c) c.name = name.trim().slice(0, 60);
    await save();
  },
  onChat() {
    return () => {};
  },

  async mapPins() {
    const s = await S();
    const visible = visibleIds(s);
    const real = s.checkIns.filter((c) => visible.includes(c.userId)).map((c) => toCheckIn(s, c));
    // Demo friends have been around, so the map is not empty.
    const t = (h: number) => new Date(Date.now() - h * HOUR).toISOString();
    const extra: [string, string, string, Verdict, number][] = [
      ['x1', 'aisha', 'place-jebel-jais', 'loved', 30], ['x2', 'sara', 'place-desert-safari', 'liked', 70], ['x3', 'omar', 'place-petra', 'loved', 400],
      ['x4', 'aisha', 'place-santorini', 'loved', 900], ['x5', 'sara', 'place-kyoto', 'liked', 1500], ['x6', 'omar', 'place-leh', 'timepass', 2000], ['x7', 'aisha', 'place-jebel-jais', 'liked', 2500],
    ];
    const demo = extra.filter(([, u]) => visible.includes(u)).map(([id, userId, itemId, verdict, h]): CheckIn => ({ id, user: profileOf(s, userId), item: itemOf(s, itemId), verdict, visibility: 'friends', createdAt: t(h) }));
    return [...real, ...demo]
      .map((c) => ({ ...c, item: withSpot(c.item) }))
      .filter((c) => mapCategories.includes(c.item.category) && c.item.lat !== undefined)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async liveFriends() {
    const s = await S();
    const visible = visibleIds(s);
    return DEMO_LIVE.filter(([id]) => visible.includes(id)).map(([id, lat, lon, min]): LivePerson => ({ profile: profileOf(s, id), lat, lon, updatedAt: new Date(Date.now() - min * 60000).toISOString() }));
  },
  async shareLocation() {
    // Nothing leaves the phone in the demo.
  },

  // The demo has no server, so nothing arrives.
  async latestNotice() {
    return 0;
  },
  async newNotices() {
    return [];
  },
  onNotice: () => () => {},
  async mutedNotices() {
    return [];
  },
  async muteNotices() {},
  async registerDevice() {},
  async forgetDevice() {},
  async pushKey() {
    return null;
  },
};

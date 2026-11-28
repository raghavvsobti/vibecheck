import AsyncStorage from '@react-native-async-storage/async-storage';
import { itemId, seedCheckIns, seedFriendIds, seedIncomingIds, seedItems, seedMatch, seedProfiles, seedTopTen } from '@/data/seed';
import { slug } from './format';
import type { Repo } from './repoTypes';
import {
  listKindFor,
  type ActivityEvent,
  type Category,
  type CheckIn,
  type Item,
  type ListKind,
  type Person,
  type Profile,
  type Relation,
  type Verdict,
} from './types';

// Demo mode: everything lives on the device so the app works before Supabase is connected.

const KEY = 'nextflix-demo-v2';
const ME = 'me';
const HOUR = 3_600_000;

type StoredCheckIn = { id: string; userId: string; itemId: string; verdict: Verdict; note?: string; visibility: 'friends' | 'public'; createdAt: string };

type State = {
  me: Profile | null;
  items: Item[];
  friendIds: string[];
  outgoing: string[];
  incoming: string[];
  checkIns: StoredCheckIn[];
  list: { itemId: string; kind: ListKind; recommendedBy?: string; doneAt?: string }[];
  topTen: Record<string, Partial<Record<Category, string[]>>>;
  prompts: { id: string; itemId: string; provider: string; finishedAt: string; dismissed?: boolean }[];
  recs: { id: string; fromId: string; toId: string; itemId: string; message?: string; createdAt: string }[];
};

function seed(): State {
  const now = Date.now();
  return {
    me: null,
    items: seedItems,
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
    state = raw ? (JSON.parse(raw) as State) : seed();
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

const itemOf = (s: State, id: string): Item => s.items.find((i) => i.id === id) ?? s.items[0];

const relationOf = (s: State, id: string): Relation =>
  id === ME ? 'self' : s.friendIds.includes(id) ? 'friend' : s.outgoing.includes(id) ? 'requested' : s.incoming.includes(id) ? 'incoming' : 'none';

const visibleIds = (s: State) => [ME, ...s.friendIds];

function toCheckIn(s: State, c: StoredCheckIn): CheckIn {
  return { id: c.id, user: profileOf(s, c.userId), item: itemOf(s, c.itemId), verdict: c.verdict, note: c.note, visibility: c.visibility, createdAt: c.createdAt };
}

const delay = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 120));

export const demoRepo: Repo = {
  mode: 'demo',

  async getMyProfile() {
    return (await S()).me;
  },
  async saveMyProfile(input) {
    const s = await S();
    s.me = { id: ME, handle: input.handle, displayName: input.displayName, city: input.city, isPublic: input.isPublic };
    await save();
    return s.me;
  },
  async isHandleFree(handle) {
    return delay(!seedProfiles.some((p) => p.handle === handle));
  },
  async signOut() {},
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
    await save();
  },

  async searchMedia(q, categories) {
    const s = await S();
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    return delay(s.items.filter((i) => i.title.toLowerCase().includes(needle) && (!categories || categories.includes(i.category))).slice(0, 20));
  },
  async itemDetails(id) {
    const s = await S();
    const item = itemOf(s, id);
    const visible = visibleIds(s);
    const rows = s.checkIns.filter((c) => c.itemId === id && visible.includes(c.userId));
    const counts: Record<Verdict, number> = { loved: 0, liked: 0, timepass: 0, skip: 0 };
    rows.forEach((c) => (counts[c.verdict] += 1));
    const providers = item.category === 'movie' || item.category === 'tv' ? [{ name: 'Netflix', type: 'flatrate' as const }, { name: 'Apple TV', type: 'rent' as const }, { name: 'Prime Video', type: 'buy' as const }] : [];
    return {
      item,
      providers,
      counts,
      notes: rows.filter((c) => c.note && c.userId !== ME).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3).map((c) => toCheckIn(s, c)),
      myVerdict: rows.find((c) => c.userId === ME)?.verdict,
    };
  },

  async feed() {
    const s = await S();
    const visible = visibleIds(s);
    return s.checkIns
      .filter((c) => visible.includes(c.userId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((c) => toCheckIn(s, c));
  },
  async postCheckIn(input) {
    const s = await S();
    if (!s.items.some((i) => i.id === input.item.id)) s.items.push(input.item);
    const createdAt = new Date().toISOString();
    s.checkIns.push({ id: `c-${Date.now()}`, userId: ME, itemId: input.item.id, verdict: input.verdict, note: input.note, visibility: input.visibility, createdAt });
    for (const to of input.recommendTo) s.recs.push({ id: `r-${Date.now()}-${to}`, fromId: ME, toId: to, itemId: input.item.id, message: input.note, createdAt });
    if (input.promptId) s.prompts = s.prompts.filter((p) => p.id !== input.promptId);
    await save();
  },

  async lists(kind) {
    const s = await S();
    return s.list
      .filter((l) => l.kind === kind)
      .map((l) => ({ item: itemOf(s, l.itemId), kind: l.kind, recommendedBy: l.recommendedBy ? profileOf(s, l.recommendedBy) : undefined, doneAt: l.doneAt }));
  },
  async savedIds() {
    const s = await S();
    return Object.fromEntries(s.list.map((l) => [l.itemId, l.kind]));
  },
  async saveItem(item, recommendedBy) {
    const s = await S();
    if (!s.items.some((i) => i.id === item.id)) s.items.push(item);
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
      canSee: relation === 'self' || relation === 'friend' || profile.isPublic,
    };
  },
  async topTen(userId, category) {
    const s = await S();
    const ids = s.topTen[userId === 'me' ? ME : userId]?.[category] ?? [];
    return ids.map((id) => itemOf(s, id));
  },
  async setTopTen(category, items) {
    const s = await S();
    for (const it of items) if (!s.items.some((i) => i.id === it.id)) s.items.push(it);
    s.topTen[ME] = { ...s.topTen[ME], [category]: items.slice(0, 10).map((i) => i.id) };
    await save();
  },
  async tasteMatch(userId, category) {
    return seedMatch[userId]?.[category] ?? null;
  },

  async activity() {
    const s = await S();
    const out: ActivityEvent[] = [];
    for (const r of s.recs) {
      if (r.toId === ME) out.push({ type: 'rec', id: r.id, from: profileOf(s, r.fromId), item: itemOf(s, r.itemId), message: r.message, createdAt: r.createdAt });
      if (r.fromId === ME) {
        const seen = s.checkIns.find((c) => c.userId === r.toId && c.itemId === r.itemId && c.createdAt > r.createdAt);
        if (seen) out.push({ type: 'rec-seen', id: `seen-${r.id}`, by: profileOf(s, r.toId), item: itemOf(s, r.itemId), verdict: seen.verdict, createdAt: seen.createdAt });
      }
    }
    s.incoming.forEach((id, i) => out.push({ type: 'request', id: `req-${id}`, from: profileOf(s, id), createdAt: new Date(Date.now() - (6 + i) * HOUR).toISOString() }));
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async watchPrompts() {
    const s = await S();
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
      }
      const finishedAt = e.finishedAt.toISOString();
      if (s.prompts.some((p) => p.itemId === item!.id && p.finishedAt === finishedAt)) continue;
      s.prompts.push({ id: `p-${Date.now()}-${n}`, itemId: item.id, provider: e.provider, finishedAt });
      n += 1;
    }
    await save();
    return n;
  },
};

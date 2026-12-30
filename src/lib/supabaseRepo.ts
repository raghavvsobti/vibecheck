import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { emptyInfo } from '../../supabase/functions/_shared/freeMedia';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { shareRemoteFile } from './files';
import { deviceRegion } from './format';
import type { Repo } from './repoTypes';
import { getNear } from './near';
import { GONE, mediaName } from './chatText';
import { listen } from './live';
import { NoSignal } from './noSignal';
import { supabase } from './supabase';
import {
  listKindFor,
  type ActivityEvent,
  type Category,
  type CheckIn,
  type CheckInInput,
  type Chat,
  type ChatVerdict,
  type Doing,
  type LivePerson,
  type Media,
  type Message,
  type Quote,
  type ReactionCount,
  mapCategories,
  type Party,
  type Highlights,
  type Item,
  type ListKind,
  type Person,
  type Profile,
  type Relation,
  type Verdict, NoticeKind } from './types';

const sb = () => {
  if (!supabase) throw new Error('Supabase is not configured. Add the keys to .env.');
  return supabase;
};

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

async function uid(): Promise<string> {
  const { data, error } = await sb().auth.getSession();
  const id = data.session?.user.id;
  // With no signal an expired session cannot refresh. You are offline then, not signed out.
  if (!id) throw new Error(error && isAuthRetryableFetchError(error) ? 'Network request failed' : 'Not signed in');
  return id;
}

const MESSAGE = '*, profile:profiles(*), item:items(*), reactions:message_reactions(user_id,emoji)';
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/mp4': 'm4a', 'audio/m4a': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3' };
const toMedia = (r: any): Media | undefined => (r.media_path ? { kind: r.media_kind, path: r.media_path, url: links.get(r.media_path)?.url, ms: r.media_ms ?? undefined, w: r.media_w ?? undefined, h: r.media_h ?? undefined } : undefined);

/** Chat files are private. The server hands out links that work for a day, and we keep them for that long. */
const links = new Map<string, { url: string; until: number }>();
async function signFiles(paths: string[]) {
  const now = Date.now();
  const need = [...new Set(paths)].filter((p) => (links.get(p)?.until ?? 0) < now);
  if (!need.length) return;
  const { data } = await sb().storage.from('chat').createSignedUrls(need, 86400);
  data?.forEach((d) => d.path && d.signedUrl && links.set(d.path, { url: d.signedUrl, until: now + 20 * 3600_000 }));
}

/** Rows, newest first, to messages, oldest first. Looks up what the replies quote. */
async function toMessages(rows: any[]): Promise<Message[]> {
  const me = await uid();
  const known = new Map(rows.map((r) => [r.id, r]));
  const missing = [...new Set(rows.map((r) => r.reply_to).filter((id) => id && !known.has(id)))];
  if (missing.length) ((await sb().from('messages').select('*, profile:profiles(*), item:items(*)').in('id', missing)).data ?? []).forEach((r: any) => known.set(r.id, r));
  await signFiles([...known.values()].map((r) => r.media_path).filter(Boolean)).catch(() => {});
  const quote = (id: string | null): Quote | undefined => {
    const r = id ? known.get(id) : null;
    if (!r) return undefined;
    const media = toMedia(r);
    return { id: r.id, senderId: r.sender, name: r.sender === me ? 'You' : (r.profile?.display_name ?? 'Someone'), text: r.deleted_at ? GONE : r.body || (media ? mediaName[media.kind] : (r.item?.title ?? 'A pick')), kind: media?.kind, url: media?.kind === 'image' ? media.url : undefined };
  };
  return rows
    .filter((r) => r.profile)
    .map((r): Message => ({
      id: r.id, chatId: r.chat_id, sender: toProfile(r.profile), mine: r.sender === me, body: r.body ?? '', item: r.item ? toItem(r.item) : undefined, createdAt: r.created_at,
      mentions: r.mentions ?? [], media: toMedia(r), replyTo: r.reply_to ?? undefined, quote: quote(r.reply_to), forwarded: !!r.forwarded, editedAt: r.edited_at ?? undefined, deleted: !!r.deleted_at,
      reactions: ((r.reactions ?? []) as any[]).filter((x) => x.emoji).map((x) => ({ userId: x.user_id, emoji: x.emoji })),
    }))
    .reverse();
}

const pair = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);

const toProfile = (r: any): Profile => ({
  id: r.id,
  handle: r.handle,
  displayName: r.display_name,
  city: r.city ?? undefined,
  isPublic: !!r.is_public,
  avatarUrl: r.avatar_url ?? undefined,
  bio: r.bio ?? undefined,
});

const toItem = (r: any): Item => ({
  id: r.id,
  category: r.category,
  title: r.title,
  subtitle: r.subtitle ?? undefined,
  imageUrl: r.image_url ?? undefined,
  backdropUrl: r.backdrop_url ?? undefined,
  trailerKey: r.trailer_key ?? undefined,
  source: r.source,
  externalId: r.external_id,
  genres: r.genres?.length ? r.genres : undefined,
  lat: typeof r.lat === 'number' ? r.lat : undefined,
  lon: typeof r.lon === 'number' ? r.lon : undefined,
});

// Items saved before genres existed get them filled in by the media function, a few at a time.
const genreAsked = new Set<string>();
const coordsAsked = new Set<string>();
/** Runs in the background. A screen never waits for it: the genres are in the database for the next load. */
function fillGenres(items: Item[]) {
  const ids = [...new Set(items.filter((i) => !i.genres?.length && !genreAsked.has(i.id)).map((i) => i.id))].slice(0, 8);
  if (!ids.length) return;
  ids.forEach((id) => genreAsked.add(id));
  sb()
    .functions.invoke('media', { body: { action: 'genres', itemIds: ids, country: deviceRegion() } })
    .catch(() => {});
}

const toCheckIn = (r: any): CheckIn => ({
  id: r.id,
  user: toProfile(r.profile),
  item: toItem(r.item),
  verdict: r.verdict,
  note: r.note ?? undefined,
  visibility: r.visibility,
  inFeed: r.in_feed !== false,
  notify: !!r.notify,
  createdAt: r.created_at,
  inTheatre: !!r.in_theatre,
  platform: r.platform ?? undefined,
  bookFormat: r.book_format ?? undefined,
  filePath: r.file_path ?? undefined,
  doneOn: r.done_on ?? undefined,
  withText: r.with_text ?? undefined,
  withIds: r.with_ids ?? [],
});

/** Adds Same and No way counts, plus your own reaction, to each check-in. */
async function attachReactions(out: CheckIn[], me: string): Promise<CheckIn[]> {
  if (!out.length) return out;
  const res = await sb().from('checkin_reactions').select('checkin_id,user_id,kind').in('checkin_id', out.map((c) => c.id));
  // An older database has no reactions table yet. The feed still loads.
  if (res.error) return out;
  const by = new Map<string, ReactionCount>();
  for (const r of (res.data ?? []) as any[]) {
    const c = by.get(r.checkin_id) ?? { same: 0, noway: 0 };
    if (r.kind === 'same') c.same += 1;
    else c.noway += 1;
    if (r.user_id === me) c.mine = r.kind;
    by.set(r.checkin_id, c);
  }
  out.forEach((c) => (c.reactions = by.get(c.id) ?? { same: 0, noway: 0 }));
  return out;
}

/** Fills in the friends each check-in was with. */
async function attachWith(out: CheckIn[], rows: any[]): Promise<CheckIn[]> {
  const ids = [...new Set(rows.flatMap((r) => (r.with_ids ?? []) as string[]))];
  if (!ids.length) return out;
  const map = await profilesByIds(ids);
  out.forEach((c, i) => {
    const w = ((rows[i].with_ids ?? []) as string[]).map((id) => map.get(id)).filter((p): p is Profile => !!p);
    if (w.length) c.withPeople = w;
  });
  return out;
}

/** Uploads a book file into the owner's private folder and returns its path. */
async function uploadBook(me: string, file: { uri: string; name: string; mimeType?: string }): Promise<string> {
  const bytes = await new File(file.uri).arrayBuffer();
  const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80);
  const path = `${me}/${Date.now()}-${safe}`;
  const up = await sb().storage.from('ebooks').upload(path, bytes, { contentType: file.mimeType || 'application/pdf' });
  if (up.error) throw new Error(`Upload failed: ${up.error.message}`);
  return path;
}

const detailCols = (input: CheckInInput) => ({
  verdict: input.verdict,
  note: input.note || null,
  visibility: input.visibility,
  in_theatre: !!input.inTheatre,
  platform: input.platform || null,
  book_format: input.bookFormat || null,
  in_feed: input.inFeed !== false,
  done_on: input.doneOn || null,
  with_ids: input.withIds ?? [],
  with_text: input.withText?.trim() || null,
});

type FriendRow = { other: string; status: 'pending' | 'accepted'; requestedBy: string; createdAt: string };

// Most screens start by asking who your friends are. Screens that load together share one answer.
const FRIENDS_FOR = 15_000;
let friendMemo: { me: string; at: number; rows: Promise<FriendRow[]> } | null = null;
const forgetFriends = () => {
  friendMemo = null;
};
function friendRows(me: string): Promise<FriendRow[]> {
  if (friendMemo && friendMemo.me === me && Date.now() - friendMemo.at < FRIENDS_FOR) return friendMemo.rows;
  const memo = { me, at: Date.now(), rows: loadFriendRows(me) };
  friendMemo = memo;
  memo.rows.catch(() => {
    if (friendMemo === memo) friendMemo = null;
  });
  return memo.rows;
}

async function loadFriendRows(me: string): Promise<FriendRow[]> {
  const rows = check(await sb().from('friendships').select('user_a,user_b,status,requested_by,created_at').or(`user_a.eq.${me},user_b.eq.${me}`)) as any[];
  return rows.map((r) => ({ other: r.user_a === me ? r.user_b : r.user_a, status: r.status, requestedBy: r.requested_by, createdAt: r.created_at }));
}

async function profilesByIds(ids: string[]): Promise<Map<string, Profile>> {
  const uniq = [...new Set(ids)];
  if (uniq.length === 0) return new Map();
  const rows = check(await sb().from('profiles').select('*').in('id', uniq)) as any[];
  return new Map(rows.map((r) => [r.id, toProfile(r)]));
}

async function itemsByIds(ids: string[]): Promise<Map<string, Item>> {
  const uniq = [...new Set(ids)];
  if (uniq.length === 0) return new Map();
  const rows = check(await sb().from('items').select('*').in('id', uniq)) as any[];
  return new Map(rows.map((r) => [r.id, toItem(r)]));
}

const cleanQuery = (q: string) => q.replace(/[%,()*\\]/g, ' ').trim();

async function myBlocks(me: string): Promise<Set<string>> {
  const rows = check(await sb().from('blocks').select('blocked').eq('blocker', me)) as any[];
  return new Set(rows.map((r) => r.blocked));
}

async function acceptedFriendIds(me: string) {
  return (await friendRows(me)).filter((f) => f.status === 'accepted').map((f) => f.other);
}

/** Restaurants, activities and places look around your area. Other categories do not need it. */
async function nearFor(categories?: Category[]) {
  if (categories && !categories.some((c) => c === 'food' || c === 'experience' || c === 'place')) return undefined;
  const n = await getNear();
  return n ? { lat: n.lat, lon: n.lon } : undefined;
}

async function searchMedia(q: string, categories?: Category[]): Promise<Item[]> {
  const term = q.trim();
  if (term.length < 2) return [];
  const near = await nearFor(categories);
  const { data, error } = await sb().functions.invoke('media', { body: { action: 'search', q: term, categories, country: deviceRegion(), near } });
  if (!error && data?.items) return (data.items as any[]).map(toItem);
  // Function not deployed or a provider is down: fall back to titles already cached in the database.
  let query = sb().from('items').select('*').ilike('title', `%${cleanQuery(term)}%`).limit(20);
  if (categories?.length) query = query.in('category', categories);
  return (check(await query) as any[]).map(toItem);
}

export const supabaseRepo: Repo = {
  mode: 'supabase',

  async getMyProfile() {
    const me = await uid();
    const row = check(await sb().from('profiles').select('*').eq('id', me).maybeSingle());
    return row ? toProfile(row) : null;
  },
  async saveMyProfile(input) {
    const me = await uid();
    const row = check(
      await sb()
        .from('profiles')
        .upsert({
          id: me,
          handle: input.handle,
          display_name: input.displayName,
          city: input.city || null,
          is_public: input.isPublic,
          ...(input.bio !== undefined ? { bio: input.bio.trim() || null } : {}),
        })
        .select('*')
        .single(),
    );
    return toProfile(row);
  },
  async setAvatar(file) {
    const me = await uid();
    const old = (check(await sb().from('profiles').select('avatar_url').eq('id', me).single()) as any)?.avatar_url as string | null;
    let url: string | null = null;
    if (file) {
      const bytes = await new File(file.uri).arrayBuffer();
      const type = file.mimeType && file.mimeType.startsWith('image/') ? file.mimeType : 'image/jpeg';
      // A new name each time, so phones never show a cached old photo.
      const path = `${me}/avatar-${Date.now()}.${type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg'}`;
      const up = await sb().storage.from('avatars').upload(path, bytes, { contentType: type });
      if (up.error) throw new Error(`Upload failed: ${up.error.message}`);
      url = sb().storage.from('avatars').getPublicUrl(path).data.publicUrl;
    }
    const row = check(await sb().from('profiles').update({ avatar_url: url }).eq('id', me).select('*').single());
    const oldPath = old?.split('/storage/v1/object/public/avatars/')[1];
    if (oldPath) await sb().storage.from('avatars').remove([decodeURIComponent(oldPath)]);
    return toProfile(row);
  },
  async myBirthday() {
    const me = await uid();
    const r = check(await sb().from('birthdays').select('*').eq('user_id', me).maybeSingle()) as any;
    return r ? { month: r.month, day: r.day, year: r.year ?? undefined, showYear: !!r.show_year } : null;
  },
  async saveBirthday(b) {
    const me = await uid();
    if (!b) {
      check(await sb().from('birthdays').delete().eq('user_id', me));
      return;
    }
    check(await sb().from('birthdays').upsert({ user_id: me, month: b.month, day: b.day, year: b.year ?? null, show_year: b.showYear, updated_at: new Date().toISOString() }));
  },
  async friendBirthdays() {
    const me = await uid();
    const ids = await acceptedFriendIds(me);
    if (ids.length === 0) return [];
    const rows = check(await sb().from('friend_birthdays').select('*').in('user_id', ids)) as any[];
    const map = await profilesByIds(rows.map((r) => r.user_id));
    return rows
      .map((r) => ({ profile: map.get(r.user_id)!, month: r.month, day: r.day, year: r.year ?? undefined }))
      .filter((b) => !!b.profile);
  },
  async isHandleFree(handle) {
    const me = await uid();
    const rows = check(await sb().from('profiles').select('id').eq('handle', handle).neq('id', me)) as any[];
    return rows.length === 0;
  },
  forgetShortCache() {
    forgetFriends();
  },
  async signOut() {
    await sb().auth.signOut();
  },
  async deleteAccount() {
    // Remove actual Storage objects, not just metadata, before deleting the identity.
    for (;;) {
      const rows = check(await sb().rpc('my_storage_paths')) as { bucket: string; path: string }[];
      if (!rows.length) break;
      for (const bucket of [...new Set(rows.map(r => r.bucket))]) {
        const paths = rows.filter(r => r.bucket === bucket).map(r => r.path);
        const removed = check(await sb().storage.from(bucket).remove(paths));
        if (!removed || removed.length !== paths.length) throw new Error('Some files could not be removed. Please retry account deletion.');
      }
    }
    check(await sb().rpc('delete_my_account'));
    await sb().auth.signOut();
  },

  async searchPeople(q) {
    const me = await uid();
    const term = cleanQuery(q);
    if (term.length < 2) return [];
    const [found, friends, blocked] = await Promise.all([
      sb().from('profiles').select('*').or(`handle.ilike.%${term}%,display_name.ilike.%${term}%`).neq('id', me).limit(20),
      friendRows(me),
      myBlocks(me),
    ]);
    const rows = check(found) as any[];
    const rels = new Map(friends.map((f) => [f.other, f]));
    return rows.map((r): Person => {
      const f = rels.get(r.id);
      const relation: Relation = blocked.has(r.id) ? 'blocked' : !f ? 'none' : f.status === 'accepted' ? 'friend' : f.requestedBy === me ? 'requested' : 'incoming';
      return { ...toProfile(r), relation };
    });
  },
  async friends() {
    const me = await uid();
    const ids = await acceptedFriendIds(me);
    const map = await profilesByIds(ids);
    return ids.map((id) => map.get(id)).filter((p): p is Profile => !!p);
  },
  async sendRequest(userId) {
    const me = await uid();
    const [a, b] = pair(me, userId);
    check(await sb().from('friendships').insert({ user_a: a, user_b: b, requested_by: me, status: 'pending' }));
    forgetFriends();
  },
  async acceptRequest(userId) {
    const me = await uid();
    const [a, b] = pair(me, userId);
    check(await sb().from('friendships').update({ status: 'accepted' }).eq('user_a', a).eq('user_b', b));
    forgetFriends();
  },
  async removeFriend(userId) {
    const me = await uid();
    const [a, b] = pair(me, userId);
    check(await sb().from('friendships').delete().eq('user_a', a).eq('user_b', b));
    forgetFriends();
  },
  async block(userId) {
    check(await sb().rpc('block_user', { target: userId }));
    forgetFriends();
  },
  async unblock(userId) {
    const me = await uid();
    check(await sb().from('blocks').delete().eq('blocker', me).eq('blocked', userId));
  },
  async blockedPeople() {
    const me = await uid();
    const ids = [...(await myBlocks(me))];
    const map = await profilesByIds(ids);
    return ids.map((id) => map.get(id)).filter((p): p is Profile => !!p);
  },

  searchMedia,
  async addCustom(category, title, kind, where) {
    const { data, error } = await sb().functions.invoke('media', { body: { action: 'custom', category, title, kind, where } });
    if (error || !data?.item) throw new Error('Could not add it. Try again.');
    return toItem(data.item);
  },
  async trending(categories) {
    const { data, error } = await sb().functions.invoke('media', { body: { action: 'trending', categories, country: deviceRegion(), near: await nearFor(categories) } });
    if (error || !data?.items) return [];
    return (data.items as any[]).map(toItem);
  },
  async itemDetails(itemId) {
    const me = await uid();
    const [found, friends] = await Promise.all([sb().from('items').select('*').eq('id', itemId).single(), acceptedFriendIds(me)]);
    const item = toItem(check(found));
    const ids = [me, ...friends];
    const rows = check(await sb().from('checkins').select('*, profile:profiles(*), item:items(*)').eq('item_id', itemId).in('user_id', ids).order('created_at', { ascending: false })) as any[];
    const counts: Record<Verdict, number> = { loved: 0, liked: 0, timepass: 0, skip: 0 };
    const latest = new Map<string, any>();
    for (const r of rows) if (!latest.has(r.user_id)) latest.set(r.user_id, r);
    latest.forEach((r) => (counts[r.verdict as Verdict] += 1));
    return {
      item,
      counts,
      notes: [...latest.values()].filter((r) => r.note && r.user_id !== me).slice(0, 3).map(toCheckIn),
      myVerdict: latest.get(me)?.verdict,
    };
  },
  async itemExtras(itemId) {
    const { data, error } = await sb().functions.invoke('media', { body: { action: 'details', itemId, country: deviceRegion() } });
    if (error || !data) throw new Error('Details are not available right now.');
    const info = { ...emptyInfo(), ...(data.info ?? {}) };
    const providers = data.providers?.length ? data.providers : info.streaming.map((name: string) => ({ name, type: 'flatrate' as const }));
    return { item: data.item ? toItem(data.item) : undefined, providers, info };
  },

  async feed() {
    const me = await uid();
    const ids = [me, ...(await acceptedFriendIds(me))];
    const rows = check(await sb().from('checkins').select('*, profile:profiles(*), item:items(*)').in('user_id', ids).eq('in_feed', true).order('created_at', { ascending: false }).limit(60)) as any[];
    const out = rows.map(toCheckIn);
    await Promise.all([attachWith(out, rows), attachReactions(out, me)]);
    fillGenres(out.map((c) => c.item));
    return out;
  },
  async friendsPicks() {
    const me = await uid();
    const ids = await acceptedFriendIds(me);
    if (!ids.length) return [];
    const rows = check(await sb().from('checkins').select('*, profile:profiles(*), item:items(*)').in('user_id', ids).order('created_at', { ascending: false }).limit(500)) as any[];
    const out = await attachWith(rows.map(toCheckIn), rows);
    fillGenres(out.map((c) => c.item));
    return out;
  },
  async hot(categories) {
    const rows = check(await sb().rpc('hot_items', { cats: categories?.length ? categories : null, days: 14, lim: 20 })) as any[];
    const items = await itemsByIds((rows ?? []).map((r) => r.item_id));
    return (rows ?? [])
      .filter((r) => items.get(r.item_id))
      .map((r) => ({ item: items.get(r.item_id)!, people: Number(r.people), loved: Number(r.loved), liked: Number(r.liked) }));
  },
  async myItems() {
    const me = await uid();
    const rows = check(await sb().from('checkins').select('item_id, verdict, item:items(genres,category)').eq('user_id', me).order('created_at', { ascending: false }).limit(1000)) as any[];
    // Rated twice: only the latest verdict counts.
    const seen = new Set<string>();
    return rows.filter((r) => !seen.has(r.item_id) && seen.add(r.item_id)).map((r) => ({ itemId: r.item_id, verdict: r.verdict, genres: r.item?.genres ?? [], category: r.item?.category }));
  },
  async myTaste() {
    const me = await uid();
    const r = check(await sb().from('taste_profiles').select('genres,cuisines,langs').eq('user_id', me).maybeSingle()) as any;
    return r ? { genres: r.genres ?? [], cuisines: r.cuisines ?? [], langs: r.langs ?? [] } : null;
  },
  async saveTaste(t) {
    const me = await uid();
    check(await sb().from('taste_profiles').upsert({ user_id: me, genres: t.genres, cuisines: t.cuisines, langs: t.langs, updated_at: new Date().toISOString() }));
  },
  async starter(t) {
    const { data, error } = await sb().functions.invoke('media', { body: { action: 'starter', langs: t.langs, genres: t.genres, country: deviceRegion() } });
    if (error || !data?.items) throw new Error('Could not load titles.');
    return (data.items as any[]).map(toItem);
  },
  async suggest(i) {
    const { data, error } = await sb().functions.invoke('media', { body: { action: 'suggest', ...i, country: deviceRegion(), near: await nearFor(i.categories) } });
    if (error || !data?.suggestions) throw new Error('Could not load suggestions.');
    return (data.suggestions as any[]).map((s) => ({ item: toItem(s.item), because: s.because ?? undefined }));
  },
  async myInvite() {
    const [r] = check(await sb().rpc('my_invite')) as any[];
    return { code: r.code, expiresAt: r.expires_at };
  },
  async resetInvite() {
    const [r] = check(await sb().rpc('reset_invite')) as any[];
    return { code: r.code, expiresAt: r.expires_at };
  },
  async inviteFrom(code) {
    await uid();
    const [r] = (check(await sb().rpc('invite_info', { invite_code: code })) ?? []) as any[];
    return r ? { id: r.id, handle: r.handle, displayName: r.display_name, avatarUrl: r.avatar_url ?? undefined, already: !!r.already } : null;
  },
  async acceptInvite(code) {
    check(await sb().rpc('accept_invite', { invite_code: code }));
    forgetFriends();
  },
  async parties() {
    const me = await uid();
    const since = new Date(Date.now() - 6 * 3600000).toISOString();
    // Row security returns only parties you host or were invited to.
    const rows = check(await sb().from('parties').select('*, item:items(*), guests:party_guests(user_id,status)').gte('starts_at', since).order('starts_at').limit(50)) as any[];
    const people = await profilesByIds([...new Set(rows.flatMap((r) => [r.host, ...(r.guests ?? []).map((g: any) => g.user_id)]))]);
    return rows
      .filter((r) => people.get(r.host))
      .map((r) => {
        const mine = (r.guests ?? []).find((g: any) => g.user_id === me);
        return {
          id: r.id,
          kind: r.kind ?? 'watch',
          host: people.get(r.host)!,
          item: r.item ? toItem(r.item) : undefined,
          title: r.title,
          place: r.place ?? undefined,
          startsAt: r.starts_at,
          note: r.note ?? undefined,
          guests: (r.guests ?? []).filter((g: any) => people.get(g.user_id)).map((g: any) => ({ profile: people.get(g.user_id)!, status: g.status })),
          me: r.host === me ? 'host' : (mine?.status ?? 'invited'),
        } as Party;
      });
  },
  async createParty(input) {
    const me = await uid();
    const row = check(
      await sb()
        .from('parties')
        .insert({ host: me, kind: input.kind, item_id: input.item?.id ?? null, title: input.title, place: input.place?.trim() || null, starts_at: input.startsAt, note: input.note?.trim() || null })
        .select('id')
        .single(),
    ) as any;
    if (input.guestIds.length) check(await sb().from('party_guests').insert(input.guestIds.map((id) => ({ party_id: row.id, user_id: id }))));
  },
  async answerParty(id, status) {
    const me = await uid();
    check(await sb().from('party_guests').update({ status, responded_at: new Date().toISOString() }).eq('party_id', id).eq('user_id', me));
  },
  async cancelParty(id) {
    const me = await uid();
    check(await sb().from('parties').delete().eq('id', id).eq('host', me));
  },
  async highlights(userId) {
    const me = await uid();
    const id = userId === 'me' ? me : userId;
    const h = (check(await sb().rpc('profile_highlights', { target: id })) ?? {}) as any;
    let dearest: Highlights['dearest'];
    if (h.dearest?.id) {
      const p = (await profilesByIds([h.dearest.id])).get(h.dearest.id);
      if (p) dearest = { profile: p, times: h.dearest.times };
    }
    return { dearest, plans: h.plans ?? {} };
  },
  async friendsOf(userId) {
    const me = await uid();
    const rows = check(await sb().rpc('friends_of', { target: userId === 'me' ? me : userId })) as any[];
    return (rows ?? []).map(toProfile);
  },
  async getCheckIn(id) {
    const me = await uid();
    const rows = check(await sb().from('checkins').select('*, profile:profiles(*), item:items(*)').eq('id', id).eq('user_id', me)) as any[];
    if (!rows.length) return null;
    const [c] = await attachWith(rows.map(toCheckIn), rows);
    c.withIds = rows[0].with_ids ?? [];
    return c;
  },
  async updateCheckIn(id, input) {
    const me = await uid();
    const filePath = input.file && input.bookFormat === 'pdf' ? await uploadBook(me, input.file) : undefined;
    check(await sb().from('checkins').update({ ...detailCols(input), ...(filePath ? { file_path: filePath } : {}) }).eq('id', id).eq('user_id', me));
  },
  async deleteCheckIn(id) {
    const me = await uid();
    const rows = check(await sb().from('checkins').delete().eq('id', id).eq('user_id', me).select('file_path')) as any[];
    const path = rows[0]?.file_path;
    if (path) await sb().storage.from('ebooks').remove([path]);
  },
  async postCheckIn(input) {
    const me = await uid();
    // Upload the book file first, into the owner's private folder, so the check-in can point at it.
    const filePath = input.file && input.bookFormat === 'pdf' ? await uploadBook(me, input.file) : null;
    const row = check(
      await sb()
        .from('checkins')
        .insert({
          user_id: me,
          item_id: input.item.id,
          source: input.promptId ? 'watch_sync' : 'manual',
          file_path: filePath,
          notify: !!input.notify,
          ...detailCols(input),
        })
        .select('id')
        .single(),
    ) as any;
    if (input.recommendTo.length) {
      check(await sb().from('recommendations').insert(input.recommendTo.map((to) => ({ from_user: me, to_user: to, item_id: input.item.id, message: input.note || null }))));
    }
    if (input.promptId) check(await sb().from('watch_events').update({ answered_checkin: row.id }).eq('id', input.promptId));
  },
  async shareMyFile(filePath, name) {
    // Storage only lets the owner read their files; a short-lived link downloads it to this phone.
    const { data, error } = await sb().storage.from('ebooks').createSignedUrl(filePath, 300);
    if (error || !data?.signedUrl) throw new Error(error?.message ?? 'Could not open the file');
    await shareRemoteFile(data.signedUrl, name);
  },
  async recommend(item, toIds, message) {
    const me = await uid();
    if (!toIds.length) return;
    check(await sb().from('recommendations').insert(toIds.map((to) => ({ from_user: me, to_user: to, item_id: item.id, message: message || null }))));
  },

  async lists(kind: ListKind) {
    const me = await uid();
    const rows = check(await sb().from('list_items').select('item_id,kind,recommended_by,done_at').eq('user_id', me).eq('kind', kind).order('created_at', { ascending: false })) as any[];
    const [items, people] = await Promise.all([itemsByIds(rows.map((r) => r.item_id)), profilesByIds(rows.map((r) => r.recommended_by).filter(Boolean))]);
    return rows
      .filter((r) => items.has(r.item_id))
      .map((r) => ({ item: items.get(r.item_id)!, kind: r.kind as ListKind, recommendedBy: r.recommended_by ? people.get(r.recommended_by) : undefined, doneAt: r.done_at ?? undefined }));
  },
  async matches() {
    const rows = check(await sb().rpc('list_matches')) as any[];
    const [items, people] = await Promise.all([itemsByIds(rows.map((r) => r.item_id)), profilesByIds(rows.map((r) => r.friend_id))]);
    return rows.filter((r) => items.has(r.item_id) && people.has(r.friend_id)).map((r) => ({ friend: people.get(r.friend_id)!, item: items.get(r.item_id)! }));
  },
  async savedIds() {
    const me = await uid();
    const rows = check(await sb().from('list_items').select('item_id,kind').eq('user_id', me)) as any[];
    return Object.fromEntries(rows.map((r) => [r.item_id, r.kind as ListKind]));
  },
  async saveItem(item, recommendedBy) {
    const me = await uid();
    check(
      await sb()
        .from('list_items')
        .upsert({ user_id: me, item_id: item.id, kind: listKindFor[item.category], recommended_by: recommendedBy && recommendedBy !== me ? recommendedBy : null }, { onConflict: 'user_id,item_id', ignoreDuplicates: true }),
    );
  },
  async unsaveItem(itemId) {
    const me = await uid();
    check(await sb().from('list_items').delete().eq('user_id', me).eq('item_id', itemId));
  },
  async setDone(itemId, done) {
    const me = await uid();
    check(await sb().from('list_items').update({ done_at: done ? new Date().toISOString() : null }).eq('user_id', me).eq('item_id', itemId));
  },

  async profileView(userId) {
    const me = await uid();
    const id = userId === 'me' ? me : userId;
    // Someone who blocked you is hidden by the database, so this comes back empty.
    const [found, rows, blocks, { count }, friendTotal] = await Promise.all([
      sb().from('profiles').select('*').eq('id', id).maybeSingle(),
      friendRows(me),
      myBlocks(me),
      sb().from('checkins').select('id', { count: 'exact', head: true }).eq('user_id', id),
      sb().rpc('friend_count', { uid: id }),
    ]);
    const row = check(found);
    if (!row) throw new Error('This account is not available.');
    const profile = toProfile(row);
    const f = rows.find((r) => r.other === id);
    const blocked = id !== me && blocks.has(id);
    const relation: Relation = id === me ? 'self' : blocked ? 'blocked' : !f ? 'none' : f.status === 'accepted' ? 'friend' : f.requestedBy === me ? 'requested' : 'incoming';
    const friendCount = (check(friendTotal) as number | null) ?? 0;
    return { profile, relation, checkinCount: count ?? 0, friendCount, canSee: relation === 'self' || relation === 'friend' || (profile.isPublic && relation !== 'blocked') };
  },
  async history(userId, category) {
    const me = await uid();
    const id = userId === 'me' ? me : userId;
    const cats = [category];
    // Row level security already hides check-ins this viewer may not see.
    const rows = check(
      await sb().from('checkins').select('*, profile:profiles(*), item:items!inner(*)').eq('user_id', id).in('item.category', cats).order('created_at', { ascending: false }).limit(300),
    ) as any[];
    return attachWith(rows.map(toCheckIn), rows);
  },
  async allHistory(userId) {
    const me = await uid();
    const id = userId === 'me' ? me : userId;
    const rows = check(await sb().from('checkins').select('*, profile:profiles(*), item:items!inner(*)').eq('user_id', id).order('created_at', { ascending: false }).limit(1000)) as any[];
    return attachWith(rows.map(toCheckIn), rows);
  },
  async topTen(userId, category) {
    const me = await uid();
    const id = userId === 'me' ? me : userId;
    const rows = check(await sb().from('top_ten').select('rank,item_id').eq('user_id', id).eq('category', category).order('rank')) as any[];
    const items = await itemsByIds(rows.map((r) => r.item_id));
    return rows.map((r) => items.get(r.item_id)).filter((i): i is Item => !!i);
  },
  async setTopTen(category, items) {
    check(await sb().rpc('set_top_ten', { cat: category, item_ids: items.slice(0, 10).map((i) => i.id) }));
  },
  async tasteMatch(userId, category) {
    const n = check(await sb().rpc('taste_match', { other: userId, cat: category })) as number | null;
    return n && n > 0 ? n : null;
  },

  async activity() {
    const me = await uid();
    const [rows, joinedRes, inRes, outRes] = await Promise.all([
      friendRows(me),
      sb().from('friendships').select('user_a,user_b,created_at').eq('requested_by', me).eq('via_invite', true).eq('status', 'accepted').gte('created_at', new Date(Date.now() - 30 * 86400000).toISOString()).limit(30),
      sb().from('recommendations').select('*').eq('to_user', me).order('created_at', { ascending: false }).limit(20),
      sb().from('recommendations').select('*').eq('from_user', me).order('created_at', { ascending: false }).limit(30),
    ]);
    const fr = rows.filter((f) => f.status === 'pending' && f.requestedBy !== me);
    const friendIds = rows.filter((f) => f.status === 'accepted').map((f) => f.other);
    // Extra, not essential: a database without the column yet must not empty the whole tab.
    const joined = ((joinedRes.data ?? []) as any[]).map((r) => ({ who: (r.user_a === me ? r.user_b : r.user_a) as string, at: r.created_at as string }));
    const recsIn = check(inRes) as any[];
    const recsOut = check(outRes) as any[];
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    const [seen, alerts] = await Promise.all([
      recsOut.length
        ? sb().from('checkins').select('user_id,item_id,verdict,created_at').in('user_id', [...new Set(recsOut.map((r) => r.to_user))]).in('item_id', [...new Set(recsOut.map((r) => r.item_id))]).order('created_at', { ascending: false }).then((r) => check(r) as any[])
        : ([] as any[]),
      friendIds.length
        ? sb().from('checkins').select('id,user_id,item_id,verdict,note,created_at').in('user_id', friendIds).eq('notify', true).gte('created_at', weekAgo).order('created_at', { ascending: false }).limit(20).then((r) => check(r) as any[])
        : ([] as any[]),
    ]);
    const [people, items] = await Promise.all([
      profilesByIds([...fr.map((f) => f.other), ...joined.map((j) => j.who), ...recsIn.map((r) => r.from_user), ...recsOut.map((r) => r.to_user), ...alerts.map((a) => a.user_id)]),
      itemsByIds([...recsIn.map((r) => r.item_id), ...recsOut.map((r) => r.item_id), ...alerts.map((a) => a.item_id)]),
    ]);
    const out: ActivityEvent[] = [];
    for (const f of fr) {
      const from = people.get(f.other);
      if (from) out.push({ type: 'request', id: `req-${f.other}`, from, createdAt: f.createdAt });
    }
    for (const j of joined) {
      const from = people.get(j.who);
      if (from) out.push({ type: 'joined', id: `joined-${j.who}`, from, createdAt: j.at });
    }
    for (const a of alerts) {
      const from = people.get(a.user_id);
      const item = items.get(a.item_id);
      if (from && item) out.push({ type: 'checkin', id: `ci-${a.id}`, from, item, verdict: a.verdict, note: a.note ?? undefined, createdAt: a.created_at });
    }
    for (const r of recsIn) {
      const from = people.get(r.from_user);
      const item = items.get(r.item_id);
      if (from && item) out.push({ type: 'rec', id: r.id, from, item, message: r.message ?? undefined, createdAt: r.created_at });
    }
    for (const r of recsOut) {
      const c = seen.find((s) => s.user_id === r.to_user && s.item_id === r.item_id && s.created_at > r.created_at);
      const by = people.get(r.to_user);
      const item = items.get(r.item_id);
      if (c && by && item) out.push({ type: 'rec-seen', id: `seen-${r.id}`, by, item, verdict: c.verdict, createdAt: c.created_at });
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async doingNow() {
    const me = await uid();
    const rows = (check(await sb().rpc('doing_now')) ?? []) as any[];
    const [items, people] = await Promise.all([itemsByIds(rows.map((r) => r.item_id)), profilesByIds(rows.map((r) => r.user_id))]);
    const all = rows.filter((r) => items.has(r.item_id) && people.has(r.user_id)).map((r) => ({ due: r.due as boolean, d: { id: r.id, user: people.get(r.user_id)!, item: items.get(r.item_id)!, startedAt: r.started_at, askAt: r.ask_at } satisfies Doing }));
    return { mine: all.find((x) => x.d.user.id === me && !x.due)?.d, due: all.filter((x) => x.d.user.id === me && x.due).map((x) => x.d), friends: all.filter((x) => x.d.user.id !== me).map((x) => x.d) };
  },
  async startDoing(item) {
    check(await sb().rpc('start_doing', { item: item.id }));
  },
  async stopDoing(id, ask) {
    check(await sb().rpc('stop_doing', { did: id, ask }));
  },
  async answerDoing(id, verdict) {
    check(await sb().rpc('answer_doing', { did: id, v: verdict }));
  },
  async watchPrompts() {
    const me = await uid();
    const rows = check(await sb().from('watch_events').select('id,item_id,provider,finished_at').eq('user_id', me).is('answered_checkin', null).eq('dismissed', false).order('finished_at', { ascending: false }).limit(10)) as any[];
    const items = await itemsByIds(rows.map((r) => r.item_id));
    return rows.filter((r) => items.has(r.item_id)).map((r) => ({ id: r.id, item: items.get(r.item_id)!, provider: r.provider, finishedAt: r.finished_at }));
  },
  async dismissPrompt(id) {
    check(await sb().from('watch_events').update({ dismissed: true }).eq('id', id));
  },
  async importWatchHistory(events) {
    const me = await uid();
    let n = 0;
    for (const e of events.slice(0, 15)) {
      const [item] = await searchMedia(e.title, ['movie', 'tv']);
      if (!item) continue;
      check(
        await sb()
          .from('watch_events')
          .upsert({ user_id: me, item_id: item.id, provider: e.provider, finished_at: e.finishedAt.toISOString() }, { onConflict: 'user_id,item_id,provider,finished_at', ignoreDuplicates: true }),
      );
      n += 1;
    }
    return n;
  },

  async react(checkInId, kind) {
    const me = await uid();
    if (!kind) check(await sb().from('checkin_reactions').delete().eq('checkin_id', checkInId).eq('user_id', me));
    else check(await sb().from('checkin_reactions').upsert({ checkin_id: checkInId, user_id: me, kind }, { onConflict: 'checkin_id,user_id' }));
  },

  async chats() {
    const me = await uid();
    const rows = (check(await sb().rpc('chat_list')) ?? []) as any[];
    if (!rows.length) return [];
    const [mem, items] = await Promise.all([
      sb().from('chat_members').select('chat_id,user_id,last_delivered_at,last_read_at,profile:profiles(*)').in('chat_id', rows.map((r) => r.chat_id)).then((r) => check(r) as any[]),
      itemsByIds(rows.filter((r) => !r.last_body && r.last_item).map((r) => r.last_item)),
      signFiles(rows.map((r) => r.photo).filter(Boolean)).catch(() => {}),
    ]);
    return rows.map((r): Chat => ({
      id: r.chat_id,
      isGroup: !!r.is_group,
      name: r.name ?? undefined,
      members: mem.filter((m) => m.chat_id === r.chat_id && m.user_id !== me && m.profile).map((m) => toProfile(m.profile)),
      receipts: mem.filter((m) => m.chat_id === r.chat_id && m.user_id !== me).map((m) => ({ userId: m.user_id, deliveredAt: m.last_delivered_at, readAt: m.last_read_at })),
      lastId: r.last_id ?? undefined,
      photo: r.photo ? { path: r.photo, url: links.get(r.photo)?.url } : undefined,
      mentioned: !!r.mentioned,
      muted: !!r.muted,
      pinned: !!r.pinned,
      lastText: r.last_deleted ? GONE : r.last_body || (r.last_kind ? mediaName[r.last_kind as Media['kind']] : r.last_item ? `Sent ${items.get(r.last_item)?.title ?? 'a pick'}` : undefined),
      lastSenderId: r.last_sender ?? undefined,
      lastAt: r.last_message_at,
      unread: Number(r.unread ?? 0),
    }));
  },
  async openDm(userId) {
    return check(await sb().rpc('open_dm', { other: userId })) as string;
  },
  async createGroup(name, memberIds) {
    return check(await sb().rpc('create_group', { group_name: name, member_ids: memberIds })) as string;
  },
  async messages(chatId, before) {
    let q = sb().from('messages').select(MESSAGE).eq('chat_id', chatId).order('created_at', { ascending: false }).limit(100);
    if (before) q = q.lt('created_at', before);
    return toMessages(check(await q) as any[]);
  },
  async chatVerdicts(userIds, itemIds) {
    const rows = check(await sb().from('checkins').select('id,user_id,item_id,verdict,note').in('user_id', [await uid(), ...userIds]).in('item_id', itemIds).order('created_at', { ascending: false })) as any[];
    const out: Record<string, ChatVerdict[]> = {};
    for (const r of rows) {
      const l = (out[r.item_id] ??= []);
      if (!l.some((x) => x.userId === r.user_id)) l.push({ id: r.id, userId: r.user_id, verdict: r.verdict, note: r.note ?? undefined });
    }
    return out;
  },
  async newestIds(chatId) {
    return (check(await sb().from('messages').select('id').eq('chat_id', chatId).order('created_at', { ascending: false }).limit(25)) as any[]).map((r) => r.id);
  },
  async searchMessages(chatId, text) {
    const like = text.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
    if (!like) return [];
    return (await toMessages(check(await sb().from('messages').select(MESSAGE).eq('chat_id', chatId).ilike('body', `%${like}%`).order('created_at', { ascending: false }).limit(50)) as any[])).reverse();
  },
  async sendMessage(chatId, out) {
    const me = await uid().catch((e) => {
      throw e.message === 'Not signed in' ? e : new NoSignal(e.message);
    });
    const { id, media } = out;
    let path: string | null = null;
    if (media) {
      const type = media.mimeType?.split(';')[0] || (media.kind === 'image' ? 'image/jpeg' : 'audio/mp4');
      path = `${chatId}/${me}/${id}.${EXT[type] ?? (media.kind === 'image' ? 'jpg' : 'm4a')}`;
      // Forwarding: the server copies the file into the other chat's folder.
      const up = media.path
        ? await sb().storage.from('chat').copy(media.path, path)
        : await sb().storage.from('chat').upload(path, Platform.OS === 'web' ? await (await fetch(media.url!)).arrayBuffer() : await new File(media.url!).arrayBuffer(), { contentType: type });
      // A second try finds the file already there.
      if (up.error && /network|fetch|timed? ?out|abort/i.test(`${up.error.name} ${up.error.message}`)) throw new NoSignal(up.error.message);
      if (up.error && !/exists|duplicate/i.test(up.error.message)) throw new Error(media.kind === 'image' ? 'The photo did not upload. Try again.' : 'The voice message did not upload. Try again.');
    }
    const row = {
      id, chat_id: chatId, sender: me, body: out.body.trim().slice(0, 2000), item_id: out.item?.id ?? null, reply_to: out.replyTo ?? null, forwarded: !!out.forwarded, ...(out.mentions?.length ? { mentions: out.mentions } : {}),
      ...(media ? { media_path: path, media_kind: media.kind, media_ms: media.ms ? Math.round(media.ms) : null, media_w: media.w ? Math.round(media.w) : null, media_h: media.h ? Math.round(media.h) : null } : {}),
    };
    const send = () => sb().from('messages').insert(row).select('created_at').single();
    const r = await send();
    if (r.error && !r.error.code) throw new NoSignal(r.error.message);
    // The first try did arrive after all.
    if (r.error?.code === '23505') return (check(await sb().from('messages').select('created_at').eq('id', id).single()) as any).created_at;
    return (check(r) as any).created_at;
  },
  async editMessage(id, body) {
    check(await sb().rpc('edit_message', { mid: id, new_body: body }));
  },
  async messageInfo(id) {
    return ((check(await sb().rpc('message_info', { mid: id })) ?? []) as any[]).map((r) => ({ userId: r.user_id, deliveredAt: r.delivered_at ?? undefined, readAt: r.read_at ?? undefined }));
  },
  async setGroupPhoto(chatId, file) {
    const me = await uid();
    let path: string | null = null;
    if (file) {
      path = `${chatId}/${me}/group-${Date.now()}.jpg`;
      const up = await sb().storage.from('chat').upload(path, Platform.OS === 'web' ? await (await fetch(file.uri)).arrayBuffer() : await new File(file.uri).arrayBuffer(), { contentType: file.mimeType });
      if (up.error) throw new Error('The photo did not upload. Try again.');
    }
    check(await sb().rpc('set_group_photo', { cid: chatId, path }));
  },
  async deleteMessage(m) {
    check(await sb().rpc('delete_message', { mid: m.id }));
    if (m.media?.path) await sb().storage.from('chat').remove([m.media.path]);
  },
  async reactMessage(m, emoji) {
    check(await sb().rpc('react_message', { mid: m.id, e: emoji }));
  },
  async markDelivered() {
    check(await sb().rpc('mark_delivered'));
  },
  async setTyping(chatId, on) {
    check(await sb().rpc('set_typing', { cid: chatId, on_now: on }));
  },
  async iAm(online) {
    check(await sb().rpc('i_am', { online_now: online }));
  },
  async friendsSeen() {
    const rows = (check(await sb().rpc('friends_seen')) ?? []) as any[];
    return Object.fromEntries(rows.map((r) => [r.user_id, { online: r.online, at: r.at }]));
  },
  async chatPrivacy() {
    const r = check(await sb().from('chat_settings').select('show_last_seen,show_read').eq('user_id', await uid()).maybeSingle()) as any;
    return { lastSeen: r?.show_last_seen ?? true, read: r?.show_read ?? true };
  },
  async saveChatPrivacy(p) {
    check(await sb().from('chat_settings').upsert({ user_id: await uid(), show_last_seen: p.lastSeen, show_read: p.read }));
    // Hidden from now on, or visible at once.
    await sb().rpc('i_am', { online_now: true });
  },
  async setChatPrefs(chatId, p) {
    check(await sb().from('chat_prefs').upsert({ chat_id: chatId, user_id: await uid(), ...p }));
  },
  async markRead(chatId) {
    check(await sb().rpc('mark_read', { cid: chatId }));
  },
  async leaveChat(chatId) {
    const me = await uid();
    check(await sb().from('chat_members').delete().eq('chat_id', chatId).eq('user_id', me));
  },
  async addToGroup(chatId, userId) {
    check(await sb().rpc('add_group_member', { cid: chatId, who: userId }));
  },
  async renameGroup(chatId, name) {
    check(await sb().rpc('rename_group', { cid: chatId, group_name: name }));
  },
  onChat(on) {
    // Every chat at once. The server only sends rows from chats you are in, and friends who share when they were here.
    return listen(
      [
        { table: 'messages', onRow: (m, isNew) => on.message({ id: m.id, chatId: m.chat_id, senderId: m.sender, body: m.body ?? '', hasItem: !!m.item_id, createdAt: m.created_at, media: toMedia(m), replyTo: m.reply_to ?? undefined, forwarded: !!m.forwarded, editedAt: m.edited_at ?? undefined, deleted: !!m.deleted_at, mentions: m.mentions ?? [] }, isNew) },
        { table: 'chat_members', onRow: (m) => on.member({ chatId: m.chat_id, userId: m.user_id, deliveredAt: m.last_delivered_at, readAt: m.last_read_at, typingAt: m.typing_at }) },
        { table: 'message_reactions', onRow: (r) => on.reaction({ chatId: r.chat_id, messageId: r.message_id, userId: r.user_id, emoji: r.emoji }) },
        { table: 'doing', onRow: () => on.doing() },
        { table: 'checkins', onRow: (r) => on.verdict(r.item_id) },
        { table: 'last_seen', onRow: (r) => on.seen(r.user_id, { online: r.online, at: r.at }) },
      ],
      on.state,
    );
  },

  async mapPins() {
    const me = await uid();
    const ids = [me, ...(await acceptedFriendIds(me))];
    const rows = check(
      await sb().from('checkins').select('*, profile:profiles(*), item:items!inner(*)').in('user_id', ids).in('item.category', mapCategories).order('created_at', { ascending: false }).limit(400),
    ) as any[];
    const out = rows.map(toCheckIn);
    // Places saved before the map existed have no spot yet. The details call finds it, a few at a time.
    const missing = [...new Set(out.filter((c) => c.item.lat === undefined && !coordsAsked.has(c.item.id)).map((c) => c.item.id))].slice(0, 8);
    if (missing.length) {
      missing.forEach((id) => coordsAsked.add(id));
      await Promise.race([sb().functions.invoke('media', { body: { action: 'genres', itemIds: missing, country: deviceRegion() } }).catch(() => {}), new Promise((r) => setTimeout(r, 6000))]);
      const fresh = await itemsByIds(missing).catch(() => new Map<string, Item>());
      out.forEach((c) => {
        const f = fresh.get(c.item.id);
        if (f?.lat !== undefined) c.item = f;
      });
    }
    return out.filter((c) => c.item.lat !== undefined && c.item.lon !== undefined);
  },
  async liveFriends() {
    const me = await uid();
    const rows = check(await sb().from('live_locations').select('user_id,lat,lon,updated_at').neq('user_id', me)) as any[];
    const people = await profilesByIds(rows.map((r) => r.user_id));
    return rows.filter((r) => people.get(r.user_id)).map((r): LivePerson => ({ profile: people.get(r.user_id)!, lat: r.lat, lon: r.lon, updatedAt: r.updated_at }));
  },
  async shareLocation(at) {
    const me = await uid();
    if (!at) check(await sb().from('live_locations').delete().eq('user_id', me));
    else check(await sb().from('live_locations').upsert({ user_id: me, lat: at.lat, lon: at.lon }, { onConflict: 'user_id' }));
  },

  async latestNotice() {
    return Number(check(await sb().rpc('latest_notice')));
  },
  async newNotices(after) {
    return (check(await sb().rpc('new_notices', { seen: after })) as any[]).map((n) => ({ ...n, id: Number(n.id) }));
  },
  onNotice(cb) {
    let stopped = false;
    let stop = () => {};
    uid()
      .then((me) => {
        if (stopped) return;
        stop = listen([{ table: 'notices', filter: `user_id=eq.${me}`, onRow: (n, isNew) => isNew && cb({ id: Number(n.id), title: n.title, body: n.body, url: n.url, tag: n.tag, pushed: !!n.pushed_at }) }]);
      })
      .catch(() => {});
    return () => {
      stopped = true;
      stop();
    };
  },
  async mutedNotices() {
    const me = await uid();
    return ((check(await sb().from('notice_prefs').select('muted').eq('user_id', me).maybeSingle()) as any)?.muted ?? []) as NoticeKind[];
  },
  async muteNotices(kinds) {
    const me = await uid();
    check(await sb().from('notice_prefs').upsert({ user_id: me, muted: kinds }));
  },
  async registerDevice(d) {
    check(await sb().rpc('register_device', { device_token: d.token, device_platform: d.platform, key_p256dh: d.p256dh ?? null, key_auth: d.auth ?? null }));
  },
  async forgetDevice(token) {
    check(await sb().rpc('forget_device', { device_token: token }));
  },
  async pushKey() {
    return check(await sb().rpc('push_key')) as string | null;
  },
};

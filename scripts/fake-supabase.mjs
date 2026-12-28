// A stand-in for Supabase, for the notification and chat checks. It knows Raghav and his friend Asha, and answers everything else with an empty list.
// POST /test/stall leaves every request for messages unanswered while on.
// POST /test/freeze makes every open connection go dead without closing, like a phone network does while the phone sleeps. New ones work.
// POST /test/doing puts Raghav on a title that ends after some seconds. POST /test/cut closes every connection.
// POST /test/message sends one from Asha. POST /test/live sets how the live connection behaves: on, silent or off. POST /test/hang leaves the next request for a path unanswered.
// POST /test/notice queues a notice. Over an open live connection it also arrives there. GET /test/calls lists what the app asked for.
import http from 'node:http';
import ws from 'ws';

const PORT = Number(process.env.PORT) || 54399;
const ME = '00000000-0000-0000-0000-000000000001';
const user = { id: ME, aud: 'authenticated', role: 'authenticated', email: 'raghav@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
export const token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: ME, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 })}.c2ln`;
const profile = { id: ME, handle: 'raghav', display_name: 'Raghav', avatar_url: null, city: null, is_public: true, created_at: '2026-01-01T00:00:00Z' };

const ASHA = '00000000-0000-0000-0000-000000000002';
const CHAT = '00000000-0000-0000-0000-0000000000c1';
const asha = { ...profile, id: ASHA, handle: 'asha', display_name: 'Asha' };
const people = [profile, asha];
const messages = [];
const checkins = [];
const title = { id: '00000000-0000-0000-0000-0000000000a1', category: 'movie', title: 'Adhure Hum Adhure Tum', subtitle: '2016', image_url: null, source: 'x', external_id: '1', genres: [] };
let readAt = '1970-01-01T00:00:00Z';
let mode = 'on';
let hang = '';
let stall = false;
const sockets = new Set();
const wires = new Set();
const joins = [];
function addMessage(m) {
  const row = { id: `00000000-0000-0000-0000-${String(messages.length + 1).padStart(12, '0')}`, item_id: null, created_at: new Date().toISOString(), chat_id: CHAT, ...m };
  messages.push(row);
  for (const s of liveMessages) s(row);
  return row;
}
const liveMessages = new Set();

const notices = [];
const calls = [];
const live = new Set();
let muted = null;
let doing = null;
const rpc = {
  doing_now: () => (doing ? [{ ...doing, due: Date.parse(doing.ask_at) <= Date.now() }] : []),
  answer_doing: () => void (doing = null) ?? null,
  latest_notice: () => notices.at(-1)?.id ?? 0,
  new_notices: ({ seen }) => notices.filter((n) => n.id > seen).map(({ id, title, body, url, tag }) => ({ id, title, body, url, tag, pushed: false })),
  push_key: () => process.env.VAPID ?? null,
  register_device: () => null,
  forget_device: () => null,
  invite_info: () => [],
  open_dm: () => CHAT,
  chat_list: () => {
    const last = messages.at(-1);
    return last ? [{ chat_id: CHAT, is_group: false, name: null, last_message_at: last.created_at, last_body: last.body, last_item: null, last_sender: last.sender, last_id: last.id, unread: messages.filter((m) => m.sender !== ME && m.created_at > readAt).length }] : [];
  },
};

const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (d) => (raw += d));
  req.on('end', () => {
    const url = new URL(req.url, 'http://x');
    const send = (body, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Content-Range': '0-0/0' });
      res.end(req.method === 'HEAD' ? '' : JSON.stringify(body));
    };
    if (req.method === 'OPTIONS') return send({});
    if (url.pathname.startsWith('/storage/v1/object/chat/')) {
      calls.push({ path: url.pathname, bytes: raw.length, at: Date.now() });
      return send({ Key: url.pathname });
    }
    const body = raw ? JSON.parse(raw) : {};
    if (!url.pathname.startsWith('/test')) calls.push({ path: url.pathname, body, at: Date.now() });
    if (url.pathname === '/test/calls') return send(calls);
    if (url.pathname === '/test/token') return send({ token });
    if (url.pathname === '/test/joins') return send(joins);
    if (url.pathname === '/test/message') return send(addMessage({ sender: ASHA, body: 'hello', ...body }));
    if (url.pathname === '/test/hang') return send({ hang: (hang = body.path) });
    if (url.pathname === '/test/live') {
      mode = body.mode;
      if (mode === 'off' || body.drop) sockets.forEach((s) => s.terminate());
      return send({ mode });
    }
    if (url.pathname === '/test/doing') {
      doing = { id: '00000000-0000-0000-0000-0000000000d1', user_id: ME, item_id: title.id, started_at: new Date().toISOString(), ask_at: new Date(Date.now() + body.seconds * 1000).toISOString() };
      return send(doing);
    }
    if (url.pathname === '/test/cut') {
      wires.forEach((w) => w !== req.socket && w.destroy());
      return send({});
    }
    if (url.pathname === '/test/freeze') {
      wires.forEach((w) => w !== req.socket && w.pause());
      return send({ frozen: wires.size - 1 });
    }
    if (url.pathname === '/test/stall') return send({ stall: (stall = !!body.on) });
    if (stall && url.pathname === '/rest/v1/messages' && req.method === 'GET') return;
    if (hang && url.pathname === hang && req.method === 'GET') return void (hang = '');
    if (url.pathname === '/rest/v1/messages') {
      if (req.method === 'POST') {
        const added = [].concat(body).map(addMessage);
        return send((req.headers.accept ?? '').includes('vnd.pgrst.object') ? added[0] : added, 201);
      }
      if (url.searchParams.get('select') === 'id') return send([...messages].reverse().map(({ id }) => ({ id })));
      return send([...messages].reverse().map((m) => ({ ...m, profile: people.find((p) => p.id === m.sender), item: m.item_id ? title : null })));
    }
    if (url.pathname === '/rest/v1/checkins') {
      if (req.method === 'POST') {
        const c = { id: `00000000-0000-0000-0000-${String(checkins.length + 900).padStart(12, '0')}`, created_at: new Date().toISOString(), note: null, ...[].concat(body)[0] };
        checkins.push(c);
        return send((req.headers.accept ?? '').includes('vnd.pgrst.object') ? c : [c], 201);
      }
      if (url.searchParams.get('select') === 'id,user_id,item_id,verdict,note') return send(checkins);
    }
    if (url.pathname === '/rest/v1/items' && (url.searchParams.get('id') ?? '').includes(title.id)) return send((req.headers.accept ?? '').includes('vnd.pgrst.object') ? title : [title]);
    if (url.pathname === '/rest/v1/chat_members') {
      if (req.method === 'PATCH') readAt = body.last_read_at;
      return send(people.map((p) => ({ chat_id: CHAT, user_id: p.id, last_read_at: '2026-01-01T00:00:00Z', last_delivered_at: '2026-01-01T00:00:00Z', profile: p })));
    }
    if (url.pathname === '/test/notice') {
      const n = { id: notices.length + 1, user_id: ME, kind: 'picks', pushed_at: null, created_at: new Date().toISOString(), ...body };
      notices.push(n);
      for (const s of live) s(n);
      return send(n);
    }
    if (url.pathname.startsWith('/auth/v1/user')) return send(user);
    if (url.pathname.startsWith('/auth/v1/token')) return send({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user });
    if (url.pathname.startsWith('/rest/v1/rpc/')) return send((rpc[url.pathname.slice(13)] ?? (() => []))(body));
    const one = (req.headers.accept ?? '').includes('vnd.pgrst.object');
    if (url.pathname === '/rest/v1/profiles') {
      const ids = url.searchParams.get('id') ?? '';
      const found = people.filter((p) => !ids || ids.includes(p.id));
      return send(one ? found[0] : found);
    }
    if (url.pathname === '/rest/v1/notice_prefs') {
      if (req.method === 'POST') muted = (Array.isArray(body) ? body[0] : body).muted;
      return send(muted ? [{ muted }] : []);
    }
    if (one) return send({ code: 'PGRST116', message: 'no rows', details: 'The result contains 0 rows' }, 406);
    send([]);
  });
});

server.on('connection', (w) => {
  wires.add(w);
  w.on('close', () => wires.delete(w));
  w.on('error', () => {});
});

// Just enough of the live connection: join a channel, answer the heartbeat, pass on new notices.
new (ws.WebSocketServer ?? ws.Server)({ server }).on('connection', (ws) => {
  // A connection we froze on purpose ends in the middle of a word.
  ws.on('error', () => {});
  if (mode === 'off') return ws.terminate();
  sockets.add(ws);
  const mine = new Set();
  let signedIn = false;
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    const [joinRef, ref, topic, event, payload] = Array.isArray(m) ? m : [m.join_ref, m.ref, m.topic, m.event, m.payload];
    const out = (ev, p, r = null) => ws.send(JSON.stringify(Array.isArray(m) ? [joinRef, r, topic, ev, p] : { topic, event: ev, payload: p, ref: r, join_ref: joinRef }));
    if (payload?.access_token) signedIn = payload.access_token === token;
    const wants = payload?.config?.postgres_changes ?? [];
    const bound = wants.map((w, i) => ({ ...w, id: i + 1 }));
    out('phx_reply', { status: 'ok', response: { postgres_changes: bound } }, ref);
    if (event === 'phx_join') joins.push({ topic, signedIn: payload?.access_token === token, at: Date.now() });
    const chatWant = event === 'phx_join' && bound.find((w) => w.table === 'messages');
    if (chatWant) {
      // Like the real one: nothing for a connection that is not signed in, and nothing when the server does not announce the table.
      const pass = (r) => {
        if (!signedIn || mode === 'silent' || (chatWant.filter && chatWant.filter !== `chat_id=eq.${r.chat_id}`)) return;
        out('postgres_changes', { ids: [chatWant.id], data: { schema: 'public', table: 'messages', type: 'INSERT', commit_timestamp: r.created_at, errors: null, record: r, columns: Object.keys(r).map((name) => ({ name, type: 'text' })) } });
      };
      liveMessages.add(pass);
      mine.add(pass);
    }
    if (event === 'phx_join' && wants.some((w) => w.table === 'notices')) {
      const pass = (n) => out('postgres_changes', { ids: [bound.find((w) => w.table === 'notices').id], data: { schema: 'public', table: 'notices', type: 'INSERT', commit_timestamp: n.created_at, errors: null, record: n, columns: Object.keys(n).map((name) => ({ name, type: name === 'id' ? 'int8' : 'text' })) } });
      live.add(pass);
      mine.add(pass);
    }
  });
  ws.on('close', () => {
    sockets.delete(ws);
    mine.forEach((p) => live.delete(p) || liveMessages.delete(p));
  });
});
process.on('uncaughtException', (e) => console.log('kept going after', e.message));
server.listen(PORT, () => console.log(`fake supabase on ${PORT}`));

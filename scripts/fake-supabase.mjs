// A stand-in for Supabase, for the notification checks. It knows one user, Raghav, and answers everything else with an empty list.
// POST /test/notice queues a notice. Over an open live connection it also arrives there. GET /test/calls lists what the app asked for.
import http from 'node:http';
import ws from 'ws';

const PORT = Number(process.env.PORT) || 54399;
const ME = '00000000-0000-0000-0000-000000000001';
const user = { id: ME, aud: 'authenticated', role: 'authenticated', email: 'raghav@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
export const token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: ME, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 })}.c2ln`;
const profile = { id: ME, handle: 'raghav', display_name: 'Raghav', avatar_url: null, city: null, is_public: true, created_at: '2026-01-01T00:00:00Z' };

const notices = [];
const calls = [];
const live = new Set();
let muted = null;
const rpc = {
  latest_notice: () => notices.at(-1)?.id ?? 0,
  new_notices: ({ seen }) => notices.filter((n) => n.id > seen).map(({ id, title, body, url, tag }) => ({ id, title, body, url, tag, pushed: false })),
  push_key: () => process.env.VAPID ?? null,
  register_device: () => null,
  forget_device: () => null,
  invite_info: () => [],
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
    const body = raw ? JSON.parse(raw) : {};
    if (!url.pathname.startsWith('/test')) calls.push({ path: url.pathname, body, at: Date.now() });
    if (url.pathname === '/test/calls') return send(calls);
    if (url.pathname === '/test/token') return send({ token });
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
    if (url.pathname === '/rest/v1/profiles') return send(one ? profile : [profile]);
    if (url.pathname === '/rest/v1/notice_prefs') {
      if (req.method === 'POST') muted = (Array.isArray(body) ? body[0] : body).muted;
      return send(muted ? [{ muted }] : []);
    }
    if (one) return send({ code: 'PGRST116', message: 'no rows', details: 'The result contains 0 rows' }, 406);
    send([]);
  });
});

// Just enough of the live connection: join a channel, answer the heartbeat, pass on new notices.
new (ws.WebSocketServer ?? ws.Server)({ server }).on('connection', (ws) => {
  const mine = new Set();
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    const [joinRef, ref, topic, event, payload] = Array.isArray(m) ? m : [m.join_ref, m.ref, m.topic, m.event, m.payload];
    const out = (ev, p, r = null) => ws.send(JSON.stringify(Array.isArray(m) ? [joinRef, r, topic, ev, p] : { topic, event: ev, payload: p, ref: r, join_ref: joinRef }));
    const wants = payload?.config?.postgres_changes ?? [];
    const bound = wants.map((w, i) => ({ ...w, id: i + 1 }));
    out('phx_reply', { status: 'ok', response: { postgres_changes: bound } }, ref);
    if (event === 'phx_join' && wants.some((w) => w.table === 'notices')) {
      const pass = (n) => out('postgres_changes', { ids: [bound.find((w) => w.table === 'notices').id], data: { schema: 'public', table: 'notices', type: 'INSERT', commit_timestamp: n.created_at, errors: null, record: n, columns: Object.keys(n).map((name) => ({ name, type: name === 'id' ? 'int8' : 'text' })) } });
      live.add(pass);
      mine.add(pass);
    }
  });
  ws.on('close', () => mine.forEach((p) => live.delete(p)));
});
server.listen(PORT, () => console.log(`fake supabase on ${PORT}`));

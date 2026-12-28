// Copies everything people have from one Supabase project to another: accounts, data, files and sign-in settings.
// Run by .github/workflows/supabase-move.yml. The new project must have the tables already.
//   copy     empties the new project and fills it. Only while nobody uses it yet.
//   catchup  after the switch: brings over what old app versions still saved in the old one. Never touches what is there.
// Prints counts only. Never names, texts or keys.
const { TOKEN, OLD, NEW, MODE = 'copy' } = process.env;
const API = process.env.API ?? 'https://api.supabase.com/v1/projects/';
const host = (ref) => `https://${ref}.supabase.co`;
// The test answers from this machine.
const reach = (ref) => (process.env.HOST ? `${process.env.HOST}/${ref}` : host(ref));
if (!TOKEN || !/^[a-z0-9]{8,40}$/.test(OLD ?? '') || !/^[a-z0-9]{8,40}$/.test(NEW ?? '') || OLD === NEW) throw new Error('Needs TOKEN and two different project refs, OLD and NEW');
if (!['copy', 'catchup'].includes(MODE)) throw new Error('MODE is copy or catchup');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(ref, path, init = {}, tries = 5) {
  for (let i = 1; ; i++) {
    const r = await fetch(`${API}${ref}${path}`, { ...init, headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' } }).catch(() => null);
    if (r?.ok) return r.json();
    // Our own limit is 60 a minute per project.
    if (i < tries && (!r || r.status === 429 || r.status >= 500)) {
      await wait(i * (process.env.HOST ? 10 : 12_000));
      continue;
    }
    const why = r ? await r.json().catch(() => ({})) : {};
    // The reason can hold a person's data ("Key (email)=..."), so only its first line without the values.
    throw new Error(`${path}: HTTP ${r?.status}. ${String(why.message ?? '').split('\n')[0].replace(/\(.*?\)|".*?@.*?"/g, '(..)').slice(0, 200)}`);
  }
}
const sql = (ref, query) => api(ref, '/database/query', { method: 'POST', body: JSON.stringify({ query }) });
const id = (s) => `"${s.replaceAll('"', '""')}"`;

// Accounts and the devices they are signed in on. Without the last three everybody has to sign in again, nothing worse.
const AUTH = ['users', 'identities', 'sessions', 'refresh_tokens', 'mfa_amr_claims'];
const COLUMNS = `select n.nspname as s, c.relname as t, json_agg(a.attname order by a.attnum) as cols
  from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
  where c.relkind = 'r' and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname in (${AUTH.map((t) => `'${t}'`)}))) group by 1, 2 order by n.nspname, array_position(array[${AUTH.map((t) => `'${t}'`)}], c.relname::text), 2`;
const tablesOf = async (ref) => new Map((await sql(ref, COLUMNS)).map((r) => [`${r.s}.${r.t}`, r]));
const [from, to] = [await tablesOf(OLD), await tablesOf(NEW)];
const missing = [...from.keys()].filter((k) => k.startsWith('public.') && !to.has(k));
if (missing.length) throw new Error(`The new project misses tables: ${missing}`);
const tables = [...from.keys()].filter((k) => to.has(k));
const name = (k) => k.split('.').map(id).join('.');

if (MODE === 'copy') {
  const pub = tables.filter((k) => k.startsWith('public.')).map(name);
  await sql(NEW, `begin; set local session_replication_role = replica; truncate ${pub.join(', ')}; ${AUTH.filter((t) => to.has(`auth.${t}`)).reverse().map((t) => `delete from auth.${id(t)};`).join(' ')} commit; select 1 as ok`);
}

const oldHost = host(OLD);
const newHost = host(NEW);
const optional = new Set(['auth.sessions', 'auth.refresh_tokens', 'auth.mfa_amr_claims']);
const PAGE = Number(process.env.PAGE) || 400;
let bad = 0;
for (const k of tables) {
  try {
    const known = new Set(to.get(k).cols);
    // The new project gives sign-in tokens its own numbers.
    const cols = from.get(k).cols.filter((c) => known.has(c) && !(k === 'auth.refresh_tokens' && c === 'id')).map(id).join(', ');
    const key = (await sql(OLD, `select string_agg(quote_ident(a.attname), ', ' order by a.attnum) as key from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = '${name(k)}'::regclass and i.indisprimary`))[0].key;
    let read = 0;
    for (let at = 0; ; at += PAGE) {
      // Text all the way, so no number loses digits.
      const [{ n, rows }] = await sql(OLD, `select count(*)::int as n, coalesce(json_agg(x), '[]')::text as rows from (select ${cols} from ${name(k)} ${key ? `order by ${key}` : ''} limit ${PAGE} offset ${at}) x`);
      if (n) {
        const json = rows.replaceAll(oldHost, newHost);
        let q = '$move$';
        while (json.includes(q)) q = `$m${Math.random().toString(36).slice(2)}$`;
        await sql(NEW, `begin; set local session_replication_role = replica; insert into ${name(k)} (${cols}) overriding system value select ${cols} from json_populate_recordset(null::${name(k)}, ${q}${json}${q}) on conflict do nothing; commit; select 1 as ok`);
      }
      read += n;
      if (n < PAGE) break;
    }
    const have = (await sql(NEW, `select count(*)::int as n from ${name(k)}`))[0].n;
    console.log(`${have >= read ? 'ok  ' : 'LESS'} ${k}: ${read} there, ${have} here`);
    if (have < read && MODE === 'copy' && !optional.has(k)) bad++;
  } catch (e) {
    console.log(`${optional.has(k) ? 'skip' : 'FAIL'} ${k}: ${e.message}`);
    if (!optional.has(k)) bad++;
  }
}

// New rows must not take a number that is in use.
await sql(NEW, `do $$ declare r record; begin
  for r in select c.oid::regclass as t, a.attname as col, pg_get_serial_sequence(c.oid::regclass::text, a.attname) as s from pg_class c join pg_attribute a on a.attrelid = c.oid where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and pg_get_serial_sequence(c.oid::regclass::text, a.attname) is not null loop
    execute format('select setval(%L, greatest((select coalesce(max(%I), 0) from %s), (select last_value from %s)) + 1)', r.s, r.col, r.t, r.s);
  end loop; end $$; select 1 as ok`);

// Browsers trust the key they signed up with, so it moves along. The address of the sender is the new one.
const [{ c }] = await sql(OLD, 'select row_to_json(p)::text as c from private.push_config p');
if (MODE === 'copy') await sql(NEW, `update private.push_config p set secret = o.secret, vapid_public = o.vapid_public, vapid_private = o.vapid_private, url = '${newHost}/functions/v1/push' from json_populate_record(null::private.push_config, $move$${c}$move$) o; select 1 as ok`);

// Files, in the buckets the tables already made.
const keyOf = async (ref) => {
  const keys = await api(ref, '/api-keys?reveal=true');
  const k = (keys.find((x) => x.name === 'service_role') ?? keys.find((x) => x.type === 'secret'))?.api_key;
  if (!k) throw new Error('No service key for the files');
  return { apikey: k, ...(k.startsWith('sb_') ? {} : { Authorization: `Bearer ${k}` }) };
};
const [hOld, hNew] = [await keyOf(OLD), await keyOf(NEW)];
const LIST = "select bucket_id as b, name as n, coalesce(metadata->>'mimetype', 'application/octet-stream') as m from storage.objects where bucket_id in ('avatars', 'chat', 'ebooks') order by 1, 2";
const have = new Set((await sql(NEW, LIST)).map((f) => `${f.b}/${f.n}`));
const files = (await sql(OLD, LIST)).filter((f) => !have.has(`${f.b}/${f.n}`));
let moved = 0;
let lost = 0;
const path = (f) => `/storage/v1/object/${f.b}/${f.n.split('/').map(encodeURIComponent).join('/')}`;
const next = files.values();
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (const f of next) {
      let done = false;
      for (let i = 0; i < 3 && !done; i++) {
        const r = await fetch(reach(OLD) + path(f), { headers: hOld }).catch(() => null);
        if (!r?.ok) continue;
        const up = await fetch(reach(NEW) + path(f), { method: 'POST', headers: { ...hNew, 'Content-Type': f.m, 'x-upsert': 'true' }, body: await r.arrayBuffer() }).catch(() => null);
        done = !!up?.ok;
      }
      if (done) moved++;
      else lost++;
    }
  }),
);
console.log(`${lost ? 'FAIL' : 'ok  '} files: ${moved} moved, ${have.size} were here, ${lost} did not make it`);
bad += lost;

// How people sign in. Google's own keys come from the repo secrets, in the workflow.
if (MODE === 'copy') {
  const auth = await api(OLD, '/config/auth');
  const KEEP = ['site_url', 'uri_allow_list', 'disable_signup', 'external_email_enabled', 'external_anonymous_users_enabled', 'mailer_autoconfirm', 'password_min_length', 'jwt_exp', 'refresh_token_rotation_enabled', 'security_refresh_token_reuse_interval', 'mailer_otp_exp', 'mailer_otp_length'];
  await api(NEW, '/config/auth', { method: 'PATCH', body: JSON.stringify(Object.fromEntries(KEEP.filter((k) => auth[k] !== null && auth[k] !== undefined).map((k) => [k, auth[k]]))) });
  console.log(`ok   sign-in settings${auth.smtp_host ? '. The old project sends mail through your own mail server: set that up again by hand' : ''}`);
}
if (bad) throw new Error(`${bad} parts did not make it`);
console.log('Everything is over.');

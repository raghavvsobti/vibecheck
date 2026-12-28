// Sends new notices to phones (Firebase) and browsers (web push).
/// <reference lib="deno.ns" />
// The database calls this with a secret that only it and this function know. Nobody else gets an answer.
// Deploy: supabase functions deploy push --no-verify-jwt
// Secret (optional, for Android push): FIREBASE_SERVICE_ACCOUNT, the service account file in base64. See docs/push.md.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { b64, seal, vapid } from '../_shared/webpush.ts';

type Job = { id: number; title: string; body: string; url: string; tag: string; message?: string | null; actor?: string | null; token: string; platform: 'android' | 'web'; p256dh: string | null; auth: string | null };
type Result = 'sent' | 'dead' | 'failed';
const CONTACT = 'https://github.com/raghavvsobti/vibecheck';
const DAY = '86400';

const account = (() => {
  try {
    return JSON.parse(atob(Deno.env.get('FIREBASE_SERVICE_ACCOUNT') ?? '')) as { client_email: string; private_key: string; project_id: string };
  } catch {
    return null;
  }
})();

let google: { token: string; until: number } | null = null;
/** A one-hour pass for Firebase, made from the service account. Kept while this function stays warm. */
async function firebasePass(): Promise<string> {
  if (google && google.until > Date.now()) return google.token;
  const enc = new TextEncoder();
  const der = Uint8Array.from(atob(account!.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const part = (o: unknown) => b64(enc.encode(JSON.stringify(o)));
  const head = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: account!.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const jwt = `${head}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(head)))}`;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
  if (!r.ok) throw new Error(`google sign-in ${r.status}`);
  const j = await r.json();
  google = { token: j.access_token, until: Date.now() + (j.expires_in - 120) * 1000 };
  return google.token;
}

async function toAndroid(j: Job): Promise<Result> {
  if (!account) return 'failed';
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await firebasePass()}`, 'Content-Type': 'application/json' },
    // Data only: the app's notification code draws it, the same way as the ones it makes itself.
    body: JSON.stringify({ message: { token: j.token, android: { priority: 'HIGH', ttl: `${DAY}s` }, data: { title: j.title, message: j.body || ' ', channelId: 'updates', tag: j.tag, ...(j.url.startsWith('/chats/') ? { categoryId: 'message' } : {}), body: JSON.stringify({ url: j.url, id: j.id, message: j.message ?? undefined, actor: j.actor ?? undefined }) } } }),
  });
  if (r.ok) return 'sent';
  const why = await r.text();
  console.log(`fcm ${r.status} ${why.slice(0, 200)}`);
  return r.status === 404 || why.includes('UNREGISTERED') ? 'dead' : 'failed';
}

async function toBrowser(j: Job, pub: string, priv: string): Promise<Result> {
  if (!pub || !priv || !j.p256dh || !j.auth) return 'failed';
  const body = await seal({ token: j.token, p256dh: j.p256dh, auth: j.auth }, JSON.stringify({ title: j.title, body: j.body, url: j.url, tag: j.tag, message: j.message ?? undefined, actor: j.actor ?? undefined }));
  const r = await fetch(j.token, {
    method: 'POST',
    redirect: 'error',
    headers: { Authorization: await vapid(j.token, pub, priv, CONTACT), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: DAY, Urgency: 'high' },
    body: body as BodyInit,
  });
  if (r.ok) return 'sent';
  console.log(`web push ${r.status}`);
  return r.status === 404 || r.status === 410 ? 'dead' : 'failed';
}

Deno.serve(async (req) => {
  const key = req.headers.get('x-push-secret');
  const ids = (await req.json().catch(() => null))?.ids;
  if (req.method !== 'POST' || !key || !Array.isArray(ids) || !ids.every(Number.isSafeInteger)) return new Response('No', { status: 403 });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('push_job', { key, notice_ids: ids.slice(0, 500) });
  if (error) return new Response('No', { status: 403 });

  const sent = new Set<number>();
  const dead = new Set<string>();
  await Promise.all(
    (data.jobs as Job[]).map(async (j) => {
      const r = await (j.platform === 'android' ? toAndroid(j) : toBrowser(j, data.vapidPublic, data.vapidPrivate)).catch((e): Result => {
        console.log(`${j.platform}: ${e}`);
        return 'failed';
      });
      if (r === 'sent') sent.add(j.id);
      if (r === 'dead') dead.add(j.token);
    }),
  );
  if (sent.size || dead.size) await db.rpc('push_done', { key, sent: [...sent], dead: [...dead] });
  return Response.json({ jobs: data.jobs.length, sent: sent.size, dead: dead.size });
});

// Checks the two Firebase keys, without printing them. It says what is wrong and how to fix it.
//   node scripts/check-firebase.mjs                 both keys are right and Google accepts them
//   node scripts/check-firebase.mjs send <address>  sends one real test notification to a phone, shaped like the `push` function does it
import { createSign } from 'node:crypto';

const PKG = 'com.raghavvsobti.vibecheck';
let fails = 0;
const ok = (name, pass, fix = '') => {
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}`);
  if (!pass) {
    fails++;
    if (fix) console.log(`::error::${fix}`);
  }
  return pass;
};
const read = (name) => {
  const raw = process.env[name]?.trim();
  if (!ok(`${name} is there`, !!raw, `Add a GitHub secret with the exact name ${name}. It goes under Repository secrets.`)) return null;
  try {
    return JSON.parse(raw);
  } catch {
    ok(`${name} is complete`, false, `${name} is not the whole file. Open the file, copy all of it from the first { to the last }, and update the secret.`);
    return null;
  }
};

const app = read('GOOGLE_SERVICES_JSON');
const sender = read('FIREBASE_SERVICE_ACCOUNT');
const isApp = (j) => !!j?.project_info && Array.isArray(j.client);
const isSender = (j) => j?.type === 'service_account' && !!j.private_key && !!j.client_email;
if (isSender(app) && isApp(sender)) ok('each key holds its own file', false, 'The two files are swapped. GOOGLE_SERVICES_JSON needs google-services.json. FIREBASE_SERVICE_ACCOUNT needs the private key file.');
else {
  if (app) ok('GOOGLE_SERVICES_JSON holds google-services.json', isApp(app), 'GOOGLE_SERVICES_JSON holds another file. It needs google-services.json from the Android app in Firebase.');
  if (sender) ok('FIREBASE_SERVICE_ACCOUNT holds the private key file', isSender(sender), 'FIREBASE_SERVICE_ACCOUNT holds another file. In Firebase: Project settings > Service accounts > Generate new private key.');
}
if (isApp(app)) ok('the Android app has the right package name', app.client.some((c) => c.client_info?.android_client_info?.package_name === PKG), `The Android app in Firebase needs the package name ${PKG}. Add one with that exact name and download its google-services.json.`);
if (isApp(app) && isSender(sender)) ok('both files come from the same project', app.project_info.project_id === sender.project_id, 'The two files come from different Firebase projects. Download both from the same one.');
if (fails) process.exit(1);

const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: sender.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
let pass = null;
try {
  const jwt = `${head}.${createSign('RSA-SHA256').update(head).sign(sender.private_key, 'base64url')}`;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
  const j = await r.json();
  pass = j.access_token;
  if (!pass) console.log(`Google said: ${r.status} ${j.error}`);
} catch (e) {
  console.log(`Signing failed: ${e.code ?? e.name}`);
}
if (!ok('Google accepts the private key', !!pass, 'Google does not accept the private key. Generate a new one in Firebase and update FIREBASE_SERVICE_ACCOUNT.')) process.exit(1);

const PICK = { title: 'Aisha sent you a pick', message: 'Dune: Part Two', channelId: 'updates', tag: 'pick-test', body: JSON.stringify({ url: '/activity', id: 1 }) };
const CHAT = { title: 'Asha', message: 'Text from the push', channelId: 'updates', tag: 'chat-test', categoryId: 'message', body: JSON.stringify({ url: '/chats/00000000-0000-0000-0000-0000000000c1', id: 2, message: '00000000-0000-0000-0000-0000000000f1', actor: '00000000-0000-0000-0000-000000000002' }) };
const send = async (token, dry, data = PICK) => {
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sender.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${pass}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      validate_only: dry,
      message: { token, android: { priority: 'HIGH', ttl: '86400s' }, data },
    }),
  });
  return { status: r.status, error: r.ok ? null : (await r.json()).error };
};

if (process.argv[2] === 'send') {
  const { status, error } = await send(process.argv[3], false, process.argv[4] === 'chat' ? CHAT : PICK);
  ok('Firebase took the notification', status === 200, error ? `Firebase said ${status} ${error.status}: ${error.message}` : '');
} else {
  // A made-up phone. Firebase saying "that is not a phone" means we are allowed to send.
  const { status, error } = await send('not-a-phone', true);
  ok('Firebase lets us send', status === 400 && /registration token/i.test(error?.message ?? ''), `Firebase said ${status} ${error?.status}: ${error?.message}`);
}
process.exit(fails ? 1 : 0);

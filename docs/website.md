# The VibeCheck website

The website is the same app as the phone app, built for browsers. It uses the same Supabase database, so the same account, friends, check-ins and chats show on both.

## How it ships

1. Every push to `main` runs the **Website** workflow. It builds the site and pushes it to the `web-deploy` branch.
2. Render watches `web-deploy` and redeploys. Render only installs Express and starts `server.mjs`, so the free plan is enough.

## One-time setup on Render

1. Wait for the first **Website** run to finish (Actions tab). The `web-deploy` branch now exists.
2. In Render: **New > Blueprint**. Pick the `vibecheck` repo and the `web-deploy` branch. Render reads `render.yaml` and creates `vibecheck-web`.
3. Open the address Render gives you, like `https://vibecheck-web.onrender.com`.

You do not add any keys on Render. The Supabase address and public key are built into the site from the repo secrets.

## Let the website sign in

Google sign-in and email links come back to `https://<your site>/auth-callback`. Supabase must allow that address.

- Actions tab > **Allow website sign-in** > Run workflow > paste your Render address.

Email codes work without this step.

## Good to know

- The free Render plan sleeps after 15 minutes without visits. The next visit takes about a minute to wake it.
- On iPhone: open the site in Safari, tap Share, then **Add to Home Screen**. It opens full screen like an app.
- The server sends a strict security policy. A new image or data host that the browser must call directly has to be added to `connect-src` in `web/server.mjs`. Plain images from any https host already work.

## Run it on your computer

```bash
npx expo export --platform web --output-dir web/dist
cd web && npm install && npm start   # http://localhost:10000
```

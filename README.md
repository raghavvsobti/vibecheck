# VibeCheck

Friends recommend movies, TV, books, games and places. Check in, give a verdict (Loved it, Liked it, Timepass, Skip), keep a Top 10 per category, save to Watch, Read, Play and Visit lists.

React Native with Expo and Expo Router. Supabase for auth, data and the media Edge Function.

## Run it now (demo mode)

    npm install
    npx expo start

With no keys in `.env` the app runs in demo mode: accounts and friends are sample data on the device, but search and detail pages use real free sources (Wikipedia for movies, places and games, TVmaze for TV, Open Library for books). No API keys needed.

## Go live

1. Create a Supabase project and run `supabase/schema.sql`.
2. Edit the Magic Link email template to include `{{ .Token }}`.
3. Optional keys: TMDB (trailers, where to watch, cast), Google Places (live place photos), IGDB (games), Google Books. Without them the free sources cover every category.
4. `npx supabase link --project-ref REF`, then `npx supabase secrets set TMDB_READ_TOKEN=...`, then `npx supabase functions deploy media`.
5. `cp .env.example .env` and add the Supabase URL and anon key.
6. `npx eas-cli@latest build --profile preview`.

## Layout

- `src/lib/repoTypes.ts`: the data interface every screen uses.
- `src/lib/demoRepo.ts` and `src/lib/supabaseRepo.ts`: offline and live implementations. `src/lib/repo.ts` picks one.
- `src/hooks/data.ts`: react-query hooks.
- `supabase/schema.sql`: tables, row level security, functions.
- `supabase/functions/media`: search and details. Uses keyed sources when set, free ones otherwise.
- `supabase/functions/_shared/freeMedia.ts`: the free sources, shared by the app and the function. `scripts/check-media.ts` tests them live (runs in GitHub Actions).
- `supabase/upgrade-2026-12.sql`: run once if you ran schema.sql before December 2026 (adds blocking).

## Notes

- Netflix and Prime have no history API. Users import the Netflix CSV in Settings. See `src/lib/watchSync.ts` for other options.
- Before launch: trademark check on the name, your own accent color, custom SMTP, TMDB attribution.

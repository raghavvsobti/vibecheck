# Nextflix

Friends recommend movies, TV, books, games and places. Check in, give a verdict (Loved it, Liked it, Timepass, Skip), keep a Top 10 per category, save to Watch, Read, Play and Visit lists.

React Native with Expo and Expo Router. Supabase for auth, data and the media Edge Function.

## Run it now (demo mode)

    npm install
    npx expo start

With no keys in `.env` the app runs offline on seeded demo data.

## Go live

1. Create a Supabase project and run `supabase/schema.sql`.
2. Edit the Magic Link email template to include `{{ .Token }}`.
3. Get a TMDB read token. Google Books, Places and IGDB keys are optional.
4. `npx supabase link --project-ref REF`, then `npx supabase secrets set TMDB_READ_TOKEN=...`, then `npx supabase functions deploy media`.
5. `cp .env.example .env` and add the Supabase URL and anon key.
6. `npx eas-cli@latest build --profile preview`.

## Layout

- `src/lib/repoTypes.ts`: the data interface every screen uses.
- `src/lib/demoRepo.ts` and `src/lib/supabaseRepo.ts`: offline and live implementations. `src/lib/repo.ts` picks one.
- `src/hooks/data.ts`: react-query hooks.
- `supabase/schema.sql`: tables, row level security, functions.
- `supabase/functions/media`: search and details for TMDB, Google Books, Places and IGDB.

## Notes

- Netflix and Prime have no history API. Users import the Netflix CSV in Settings. See `src/lib/watchSync.ts` for other options.
- Before launch: trademark check on the name, your own accent color, custom SMTP, TMDB attribution.

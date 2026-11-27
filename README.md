# Nextflix

See what your friends watched, read, played and visited. Check in, rate it, save their picks.

## Run it

```bash
npm install
npx expo start
```

Press `i` for the iOS simulator, `a` for Android, or scan the QR code. The app uses
Reanimated, Haptics and Blur, which all ship in Expo Go.

All screens run on sample data in `src/data/mock.ts` until you connect Supabase.

## Screens

| Route | Screen |
| --- | --- |
| `/sign-in` | Sign in with Apple, Google or phone |
| `/(tabs)` | Feed with category filters |
| `/(tabs)/search` | Search people, movies, TV, books, places, games |
| `/check-in` | Check-in sheet: pick a verdict, note, friends, privacy |
| `/(tabs)/activity` | Watch-sync prompts ("You finished Ramayan. How was it?"), picks, friend requests |
| `/(tabs)/lists` | Watch, Read, Play and Visit lists |
| `/item/[id]` | Detail: trailer, where to watch, friends' verdicts |
| `/friend/[id]` | Friend profile with Top 10 per category and taste match |

Verdicts: Loved it, Liked it, Timepass, Skip.

## Theme

`src/theme/colors.ts` holds both palettes. Light mode follows iOS system colors. Dark mode
uses a black and red cinema look. The app follows the phone setting, and the button next to
your avatar on the feed switches it by hand.

## Backend

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the SQL editor. It creates tables, row level security, a feed view and a `taste_match()` function.
3. Copy `.env.example` to `.env` and add the project URL and anon key.

## Media data

`src/lib/media.ts` has lookups for TMDB (movies, TV, trailers, where to watch), Google Books
and Google Places. Move these into a Supabase Edge Function before launch so API keys stay
off the device, and cache results in the `items` table.

## Watch sync

Netflix and Prime Video have no public API for viewing history. `src/lib/watchSync.ts` covers
the options: Netflix CSV import (parser included), Trakt, Android now-playing, and a
"did you finish it?" fallback.

## Before launch

- Swap the red accent in `colors.ts` for your own brand color.
- Check the name: "Nextflix" sits close to a famous streaming brand. Get a trademark check before you publish.

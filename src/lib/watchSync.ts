// Watch sync: turns "you finished X" into a check-in prompt.
//
// Netflix and Prime Video have no public API for viewing history. Supported paths:
//
// 1. Netflix CSV import. Users download "Viewing activity" from their Netflix account
//    and pick the file here. One-time, not live. Parsed below.
// 2. Trakt. Users connect Trakt (public OAuth API), which logs plays from browser
//    extensions and media players. Poll /sync/history on the server and write watch_events.
// 3. Android now-playing. With notification access, a native module reads media sessions
//    from other apps. Needs a config plugin and a dev build. Test with each streaming app.
// 4. Fallback. When a saved title's runtime has passed, ask "Did you finish it?"

export type WatchEvent = { title: string; finishedAt: Date; provider: 'netflix' | 'prime' | 'trakt' | 'other' };

/** Parses Netflix's ViewingActivity CSV ("Title","Date"). Episodes come as "Show: Season 1: Episode". */
export function parseNetflixCsv(csv: string): WatchEvent[] {
  const rows = csv.trim().split(/\r?\n/).slice(1);
  const out: WatchEvent[] = [];
  for (const row of rows) {
    const m = row.match(/^"((?:[^"]|"")*)","([^"]+)"/);
    if (!m) continue;
    const title = m[1].replace(/""/g, '"').split(':')[0].trim();
    const date = new Date(m[2]);
    if (!Number.isNaN(date.getTime())) out.push({ title, finishedAt: date, provider: 'netflix' });
  }
  // Keep the latest event per show so one series makes one prompt.
  const latest = new Map<string, WatchEvent>();
  for (const e of out) {
    const prev = latest.get(e.title);
    if (!prev || prev.finishedAt < e.finishedAt) latest.set(e.title, e);
  }
  return [...latest.values()].sort((a, b) => b.finishedAt.getTime() - a.finishedAt.getTime());
}

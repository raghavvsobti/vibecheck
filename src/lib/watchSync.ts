// Watch sync: turns "you finished X" into a check-in prompt.
//
// Netflix and Prime Video have no public API for viewing history. Supported paths:
//
// 1. Netflix CSV import (built, Settings > Import Netflix history). Users download
//    "Viewing activity" from their Netflix account and pick the file. One-time, not live.
// 2. Trakt. Users connect Trakt (public OAuth API), which logs plays from browser
//    extensions and media players. Poll /sync/history from a server job and write watch_events.
// 3. Android now-playing. With notification access, a native module reads media sessions
//    from other apps. Needs a config plugin and a dev build. Test with each streaming app.
// 4. Fallback. When a saved title's runtime has passed, ask "Did you finish it?"

export type WatchEvent = { title: string; finishedAt: Date; provider: 'netflix' | 'prime' | 'trakt' | 'other' };

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Parses Netflix's ViewingActivity CSV. Columns: Profile Name, Start Time, Duration, ..., Title, ... */
export function parseNetflixCsv(csv: string): WatchEvent[] {
  const lines = csv.replace(/^﻿/, '').trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const header = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const titleCol = header.indexOf('title');
  let dateCol = header.indexOf('start time');
  if (dateCol < 0) dateCol = header.indexOf('date');
  if (titleCol < 0 || dateCol < 0) return [];

  const latest = new Map<string, WatchEvent>();
  for (const line of lines.slice(1)) {
    const cols = parseCsvLine(line);
    const raw = cols[titleCol]?.trim();
    // Netflix exports times in UTC.
    const when = new Date(`${(cols[dateCol] ?? '').trim().replace(' ', 'T')}Z`);
    if (!raw || Number.isNaN(when.getTime())) continue;
    // Episodes look like "Show: Season 1: Episode". Cut at the season marker so one series makes one prompt.
    // Movie titles with a colon ("Dune: Part Two") stay whole.
    const m = raw.match(/^(.+?):\s*(Season \d+|Series \d+|Limited Series|Volume \d+|Book \d+|Chapter \d+|Episode \d+)\b/i);
    const title = (m ? m[1] : raw).trim();
    const prev = latest.get(title.toLowerCase());
    if (!prev || prev.finishedAt < when) latest.set(title.toLowerCase(), { title, finishedAt: when, provider: 'netflix' });
  }
  return [...latest.values()].sort((a, b) => b.finishedAt.getTime() - a.finishedAt.getTime());
}

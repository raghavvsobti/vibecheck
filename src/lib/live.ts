import * as Network from 'expo-network';
import { AppState } from 'react-native';
import { supabase } from './supabase';

/**
 * One listener for new and changed rows, over the live connection. It looks after itself:
 * it tries again when the server or the network drops it, and starts fresh when you come back to the app,
 * because a phone cuts the connection in the background without telling anyone.
 */
type Row = Record<string, any>;
const reopen = new Set<() => void>();
let n = 0;

export type Watch = { table: string; filter?: string; onRow: (row: Row, isNew: boolean) => void };

export function listen(watch: Watch[], onState: (up: boolean) => void = () => {}): () => void {
  const sb = supabase!;
  let stopped = false;
  let ch: ReturnType<typeof sb.channel> | null = null;
  let again: ReturnType<typeof setTimeout> | null = null;

  const close = () => {
    if (again) clearTimeout(again);
    again = null;
    const old = ch;
    ch = null;
    if (old) sb.removeChannel(old).catch(() => {});
  };
  const open = async () => {
    close();
    onState(false);
    // A fresh name each time: the old one is still saying goodbye.
    const mine = sb.channel(`${watch[0].table}-${++n}`);
    ch = mine;
    const retry = () => {
      if (stopped || ch !== mine) return;
      onState(false);
      again ??= setTimeout(open, 4000);
    };
    // The server only passes on rows you are allowed to see, so it needs your current sign-in first.
    await sb.realtime.setAuth().catch(() => {});
    if (stopped || ch !== mine) return void sb.removeChannel(mine).catch(() => {});
    for (const w of watch)
      mine.on('postgres_changes', { event: '*', schema: 'public', table: w.table, filter: w.filter }, (e) => {
        if (e.eventType !== 'DELETE') w.onRow(e.new, e.eventType === 'INSERT');
      });
    mine.subscribe((status) => {
      if (stopped || ch !== mine) return;
      if (status !== 'SUBSCRIBED') return retry();
      if (again) clearTimeout(again);
      again = null;
      onState(true);
    });
  };
  open();
  reopen.add(open);
  return () => {
    stopped = true;
    reopen.delete(open);
    close();
  };
}

async function startOver() {
  if (!reopen.size || !supabase) return;
  await Promise.resolve(supabase.realtime.disconnect()).catch(() => {});
  reopen.forEach((open) => open());
}

let left = 0;
AppState.addEventListener('change', (s) => {
  if (s !== 'active') {
    left ||= Date.now();
    return;
  }
  const away = left ? Date.now() - left : 0;
  left = 0;
  if (away >= 10_000) startOver();
});

// From Wi-Fi to 5G or back: the old connection is dead, but nothing says so for a while.
let net: string | undefined;
Network.addNetworkStateListener((n) => {
  const now = n.isConnected ? String(n.type) : 'none';
  const was = net;
  net = now;
  if (was !== undefined && now !== 'none' && now !== was) startOver();
});

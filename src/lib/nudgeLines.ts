import type { Item, ListKind } from './types';

export type Lang = 'en' | 'hi';
export type Slot = 'noon' | 'five' | 'nine';
/** `{x}` becomes a title from your saved list. A line without it fits any time. */
type Line = { title: string; body: string; kind?: ListKind; days?: number[]; slot?: Slot };
const WEEKEND = [0, 6];
const FRIDAY = [5];
const WORK = [1, 2, 3, 4];

const hi: Line[] = [
  { slot: 'nine', days: FRIDAY, kind: 'watch', title: 'Friday night ka plan set hai?', body: '{x} aur popcorn. Bas tum ready ho jao.' },
  { slot: 'nine', kind: 'watch', title: '9 baj gaye boss', body: '{x} kab se list mein baitha hai. Aaj dekh lo na.' },
  { slot: 'nine', kind: 'watch', title: '{x} pooch raha hai', body: 'Mujhe save karke bhool gaye kya?' },
  { slot: 'nine', kind: 'watch', days: WORK, title: 'Bas ek episode...', body: 'Bolke 3 baje tak {x}. Hum judge nahi karenge.' },
  { slot: 'nine', title: '9 PM ho gaya', body: 'Aaj kya dekh rahe ho? Doston ko bhi batao.' },
  { slot: 'nine', kind: 'read', title: 'Reel band, kitaab chalu', body: '{x} ke do page. Neend free mein aayegi.' },
  { slot: 'nine', kind: 'play', title: 'Ek match ho jaye?', body: '{x} wait kar raha hai. Mummy so gayi kya?' },
  { slot: 'nine', title: 'Scroll scroll scroll', body: 'Itni der mein ek movie khatam ho jaati. Chalo, ek chuno.' },
  { slot: 'five', title: 'Chai time, gossip time', body: 'Aaj kya achha dekha ya khaya? Verdict do.' },
  { slot: 'five', kind: 'visit', title: 'Office se seedha ghar?', body: '{x} bhi toh jaana tha. Yaad dila diya bas.' },
  { slot: 'five', kind: 'watch', title: 'Raat ka plan abhi bana lo', body: '{x} kaisa rahega? 9 baje phir mat poochna.' },
  { slot: 'five', title: 'Dinner mein kya hai?', body: 'Agar jawab lauki hai, toh bahar chalte hain.' },
  { slot: 'five', days: FRIDAY, title: 'Weekend aa gaya!', body: 'KFC jaana hai ya ghar ka hi khaoge?' },
  { slot: 'five', days: FRIDAY, kind: 'visit', title: 'Weekend plan loading...', body: '{x} chalein? Group mein daal do, dekho kaun aata hai.' },
  { slot: 'five', kind: 'read', title: '5 baj gaye', body: 'Chai ke saath {x}. Combo ekdum sahi hai.' },
  { slot: 'noon', days: [0], kind: 'watch', title: 'Aaj toh Sunday hai', body: '{x} ko aaj nipta hi do!' },
  { slot: 'noon', days: [0], kind: 'visit', title: 'Sunday ko bhi sofa?', body: '{x} list mein pada hai. Utho, nahao, chalo.' },
  { slot: 'noon', days: [6], kind: 'visit', title: 'Saturday waste mat karna', body: '{x} ka mood hai? Doston ko pakdo.' },
  { slot: 'noon', days: WEEKEND, title: 'Lunch kahan hai aaj?', body: 'Achha khaya toh batana. Bura khaya toh zaroor batana.' },
  { slot: 'noon', days: [6], kind: 'watch', title: 'Movie marathon?', body: 'Shuru karo {x} se. Baaki hum sambhal lenge.' },
];
const en: Line[] = [
  { slot: 'nine', days: FRIDAY, kind: 'watch', title: 'Friday night, sorted?', body: '{x} and popcorn. You bring the popcorn.' },
  { slot: 'nine', kind: 'watch', title: 'It is 9 PM already', body: '{x} has been waiting in your list. Tonight?' },
  { slot: 'nine', kind: 'watch', title: '{x} has a question', body: 'Did you save me and forget me?' },
  { slot: 'nine', kind: 'watch', days: WORK, title: 'One episode, you said', body: '{x} knows how this ends. 3 AM.' },
  { slot: 'nine', title: 'It is 9 PM already', body: 'What are you watching? Tell your friends.' },
  { slot: 'nine', kind: 'read', title: 'Less scroll, more story', body: 'Two pages of {x}. You will sleep better.' },
  { slot: 'nine', kind: 'play', title: 'One quick game?', body: '{x} is ready when you are. It is never one.' },
  { slot: 'nine', title: 'Still scrolling?', body: 'You had time for a whole movie. Pick one.' },
  { slot: 'five', title: 'Tea break, verdict break', body: 'Seen or eaten anything good today?' },
  { slot: 'five', kind: 'visit', title: 'Straight home today?', body: '{x} is on your list. I only mention it.' },
  { slot: 'five', kind: 'watch', title: 'Plan tonight now', body: '{x}? Then nobody asks "what do we watch" at 9.' },
  { slot: 'five', title: 'What is for dinner?', body: 'If the answer is leftovers, go out.' },
  { slot: 'five', days: FRIDAY, title: 'The weekend is here', body: 'KFC, or are you cooking?' },
  { slot: 'five', days: FRIDAY, kind: 'visit', title: 'Weekend plan loading', body: '{x}? Drop it in the group and see who comes.' },
  { slot: 'five', kind: 'read', title: 'Five o\'clock', body: 'Tea and {x}. A good pair.' },
  { slot: 'noon', days: [0], kind: 'watch', title: 'It is Sunday', body: 'The perfect day to finish {x}.' },
  { slot: 'noon', days: [0], kind: 'visit', title: 'Sofa again?', body: '{x} is still on your list. Shoes on.' },
  { slot: 'noon', days: [6], kind: 'visit', title: 'Do not waste a Saturday', body: 'In the mood for {x}? Grab a friend.' },
  { slot: 'noon', days: WEEKEND, title: 'Where is lunch?', body: 'Good or bad, we want the verdict.' },
  { slot: 'noon', days: [6], kind: 'watch', title: 'Movie marathon?', body: 'Start with {x}.' },
];
const LINES = { hi, en };
const HOUR: Record<Slot, [number, number]> = { noon: [12, 10], five: [17, 5], nine: [21, 0] };

export type Nudge = { id: string; at: Date; title: string; body: string; url: string };

/** Two a day, at 5 and 9 in the evening, and a third at noon on weekends. No line twice while others are left. */
export function planNudges(now: Date, saved: Partial<Record<ListKind, Item[]>>, lang: Lang, days = 6, random: () => number = Math.random): Nudge[] {
  const out: Nudge[] = [];
  const used = new Set<Line>();
  const usedItems = new Set<string>();
  for (let d = 0; d < days; d++) {
    for (const slot of ['noon', 'five', 'nine'] as const) {
      const [h, m] = HOUR[slot];
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h, m);
      const day = at.getDay();
      if (at.getTime() < now.getTime() + 10 * 60_000 || (slot === 'noon' && !WEEKEND.includes(day))) continue;
      const fits = LINES[lang].filter((l) => l.slot === slot && (!l.days || l.days.includes(day)) && (!l.kind || saved[l.kind]?.length));
      const fresh = fits.filter((l) => !used.has(l));
      const from = fresh.length ? fresh : fits;
      if (!from.length) continue;
      // Lines made for this day, and lines with something of yours, come up more often.
      const weighted = from.flatMap((l) => Array(1 + (l.days ? 2 : 0) + (l.kind ? 2 : 0)).fill(l) as Line[]);
      const line = weighted[Math.floor(random() * weighted.length)];
      used.add(line);
      let item: Item | undefined;
      if (line.kind) {
        const all = saved[line.kind]!;
        const left = all.filter((i) => !usedItems.has(i.id));
        const pool = left.length ? left : all;
        item = pool[Math.floor(random() * pool.length)];
        usedItems.add(item.id);
      }
      const fill = (t: string) => t.replace('{x}', item?.title ?? '');
      out.push({ id: `nudge-${at.getFullYear()}-${at.getMonth() + 1}-${at.getDate()}-${slot}`, at, title: fill(line.title), body: fill(line.body), url: item ? `/item/${item.id}` : '/check-in' });
    }
  }
  return out;
}

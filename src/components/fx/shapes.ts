import type { Verdict } from '@/theme';

const f = (n: number) => n.toFixed(2);

/** A seal with `points` soft teeth. */
function burst(c: number, r: number, points = 14, depth = 0.14) {
  const out: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * (1 - depth);
    out.push(`${i === 0 ? 'M' : 'L'} ${f(c + Math.cos(a) * rr)} ${f(c + Math.sin(a) * rr)}`);
  }
  return `${out.join(' ')} Z`;
}

function polygon(c: number, r: number, sides: number, turn = 0) {
  const out: string[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + turn;
    out.push(`${i === 0 ? 'M' : 'L'} ${f(c + Math.cos(a) * r)} ${f(c + Math.sin(a) * r)}`);
  }
  return `${out.join(' ')} Z`;
}

/** A cinema ticket: a rounded bar with a bite out of each short side. */
function ticket(c: number, r: number) {
  const w = r * 2;
  const h = r * 1.36;
  const x = c - r;
  const y = c - h / 2;
  const k = h * 0.16; // corner
  const n = h * 0.17; // notch radius
  return [
    `M ${f(x + k)} ${f(y)}`,
    `L ${f(x + w - k)} ${f(y)} Q ${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + k)}`,
    `L ${f(x + w)} ${f(c - n)} A ${f(n)} ${f(n)} 0 0 0 ${f(x + w)} ${f(c + n)}`,
    `L ${f(x + w)} ${f(y + h - k)} Q ${f(x + w)} ${f(y + h)} ${f(x + w - k)} ${f(y + h)}`,
    `L ${f(x + k)} ${f(y + h)} Q ${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - k)}`,
    `L ${f(x)} ${f(c + n)} A ${f(n)} ${f(n)} 0 0 0 ${f(x)} ${f(c - n)}`,
    `L ${f(x)} ${f(y + k)} Q ${f(x)} ${f(y)} ${f(x + k)} ${f(y)} Z`,
  ].join(' ');
}

function circle(c: number, r: number) {
  return `M ${f(c)} ${f(c - r)} A ${f(r)} ${f(r)} 0 1 1 ${f(c)} ${f(c + r)} A ${f(r)} ${f(r)} 0 1 1 ${f(c)} ${f(c - r)} Z`;
}

/** Each verdict has its own sticker shape: a seal, a dot, a ticket and a stop sign. */
export function stickerPath(verdict: Verdict, box: number, r: number): string {
  const c = box / 2;
  if (verdict === 'loved') return burst(c, r);
  if (verdict === 'liked') return circle(c, r * 0.94);
  if (verdict === 'timepass') return ticket(c, r);
  return polygon(c, r * 0.98, 8, Math.PI / 8);
}

export const stickerWords: Record<Verdict, [string, string?]> = { loved: ['LOVED', 'IT'], liked: ['LIKED', 'IT'], timepass: ['TIME', 'PASS'], skip: ['SKIP'] };
export const stickerTilt: Record<Verdict, number> = { loved: -10, liked: 8, timepass: -6, skip: 7 };

/** Wedges fanning out from a point, like a film-poster sunburst. */
export function raysPath(cx: number, cy: number, reach: number, count = 14): string {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const a0 = (i / count) * Math.PI * 2;
    const a1 = a0 + Math.PI / count;
    out.push(`M ${f(cx)} ${f(cy)} L ${f(cx + Math.cos(a0) * reach)} ${f(cy + Math.sin(a0) * reach)} L ${f(cx + Math.cos(a1) * reach)} ${f(cy + Math.sin(a1) * reach)} Z`);
  }
  return out.join(' ');
}

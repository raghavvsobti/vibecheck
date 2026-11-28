export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'Just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'Yesterday';
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : (parts[0][1] ?? '');
  return (first + last).toUpperCase();
}

const AVATARS = ['#5E9CFF', '#FF9F0A', '#BF5AF2', '#30B0C7', '#FF6482', '#34C759', '#AC8E68', '#64D2FF'];
const POSTERS = ['#B5653A', '#3A4A6B', '#6A8CAF', '#7A7A55', '#8A2E3B', '#4A3A6B', '#3A6B5A', '#C08A4A', '#6E3B22', '#2E5E4E', '#9A4A6A', '#44342A'];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export const avatarColor = (seed: string) => AVATARS[hash(seed) % AVATARS.length];
export const posterColor = (seed: string) => POSTERS[hash(seed) % POSTERS.length];

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function validHandle(h: string) {
  return /^[a-z0-9_]{3,24}$/.test(h);
}

/** Two-letter country code from the device locale, for "where to watch". */
export function deviceRegion(): string {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    const region = locale.split('-').pop() ?? '';
    return /^[A-Z]{2}$/.test(region) ? region : 'US';
  } catch {
    return 'US';
  }
}

import type { Category } from './types';

/** "Asha is ___ Panchayat". */
export const doingWord: Record<Category, string> = { movie: 'watching', tv: 'watching', book: 'reading', game: 'playing', place: 'visiting', country: 'visiting', food: 'eating at', experience: 'doing', adventure: 'doing' };
/** The notification that asks how it was, and its buttons. */
export const DOING_TRAY = 'doing-';
export const VERDICT = 'verdict_';

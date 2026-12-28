import type { Media } from './types';

export const GONE = 'This message was deleted';
export const mediaName: Record<Media['kind'], string> = { image: 'Photo', audio: 'Voice message' };

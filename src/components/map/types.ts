import type { Pin, Region } from '@/lib/map';
import type { LivePerson } from '@/lib/types';

export type MapCanvasProps = {
  pins: Pin[];
  live: LivePerson[];
  me: { lat: number; lon: number } | null;
  dark: boolean;
  start: Region;
  selectedPin?: string;
  selectedPerson?: string;
  onPin: (id: string) => void;
  onPerson: (id: string) => void;
  onBackground: () => void;
  /** Space the bottom card covers, so a selected pin stays in view. */
  bottomPad: number;
};
export type MapCanvasRef = { flyTo: (r: Region) => void };

import type { Arc, GlobeLook } from '@/lib/globe';
import type { Bounds, Bunch, LatLon, Region } from '@/lib/map';
import type { mapLook } from '@/lib/mapStyle';

/** `earth` while the planet is on screen, `streets` once you are down among places. */
export type MapMode = 'earth' | 'streets';

/** A warm spot. `n` is how loved the place is, 0 to 4. */
export type Warm = LatLon & { n: number };

export type MapCanvasProps = {
  bunches: Bunch[];
  look: ReturnType<typeof mapLook>;
  start: Region;
  /** The id of the picked spot, like `pin-12`. */
  selected?: string;
  warm: Warm[];
  /** Lines of light from you to far friends and the places you all loved. */
  arcs: Arc[];
  /** Show names under single places. */
  names: boolean;
  /** Px at the top the buttons cover. The map credits sit under them. */
  topPad: number;
  onBunch: (b: Bunch) => void;
  onBackground: () => void;
  onSettle: (r: Region) => void;
  onMode: (m: MapMode) => void;
  /** The map did not load, mostly because there is no internet. */
  onTrouble: () => void;
};
export type Padding = { top: number; right: number; bottom: number; left: number };
export type MapCanvasRef = {
  flyTo: (r: Region) => void;
  fit: (b: Bounds, padding: Padding) => void;
  /** Pull all the way back to the whole planet. */
  earth: () => void;
};

export type { GlobeLook };

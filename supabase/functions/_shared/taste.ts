// The choices in the quick start, shared by the app and the media function.

/** Movie and TV genres people pick from. Names match normGenres. */
export const SCREEN_GENRES = ['Comedy', 'Thriller', 'Romance', 'Action', 'Drama', 'Crime', 'Horror', 'Science Fiction', 'Mystery', 'Fantasy', 'Animation', 'Documentary', 'Family', 'History', 'Music'];

export const LANGS: { code: string; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'pa', label: 'Punjabi' },
  { code: 'ko', label: 'Korean' },
  { code: 'ja', label: 'Japanese' },
  { code: 'es', label: 'Spanish' },
  { code: 'ar', label: 'Arabic' },
];

/** What a cuisine is called here, and the words OpenStreetMap uses for it. */
export const CUISINES: { label: string; tags: string[] }[] = [
  { label: 'Indian', tags: ['indian', 'north_indian', 'punjabi', 'mughlai', 'curry'] },
  { label: 'South Indian', tags: ['south_indian', 'dosa', 'kerala'] },
  { label: 'Biryani', tags: ['biryani', 'pakistani', 'hyderabadi'] },
  { label: 'Arabic', tags: ['arab', 'arabic', 'lebanese', 'middle_eastern', 'shawarma', 'kebab', 'turkish'] },
  { label: 'Italian', tags: ['italian', 'pasta'] },
  { label: 'Pizza', tags: ['pizza'] },
  { label: 'Burgers', tags: ['burger', 'american'] },
  { label: 'Chinese', tags: ['chinese', 'noodle', 'dumpling'] },
  { label: 'Japanese', tags: ['japanese', 'sushi', 'ramen'] },
  { label: 'Korean', tags: ['korean'] },
  { label: 'Thai', tags: ['thai'] },
  { label: 'Mexican', tags: ['mexican', 'tex-mex'] },
  { label: 'Seafood', tags: ['seafood', 'fish'] },
  { label: 'Steak and BBQ', tags: ['steak_house', 'steak', 'barbecue', 'bbq', 'grill'] },
  { label: 'Vegetarian', tags: ['vegetarian', 'vegan'] },
  { label: 'Coffee', tags: ['coffee_shop', 'coffee', 'cafe'] },
  { label: 'Dessert', tags: ['ice_cream', 'dessert', 'cake', 'bakery', 'sweets'] },
];

const flat = (s: string) => s.toLowerCase().replace(/[\s-]+/g, '_');
const BY_TAG = new Map(CUISINES.flatMap((c) => c.tags.map((t) => [t, c.label] as const)));

/** The cuisine choice a restaurant's label belongs to ("Sushi" is Japanese), or the label itself. */
export const cuisineGroup = (label: string) => BY_TAG.get(flat(label)) ?? label;
/** OpenStreetMap words for the chosen cuisines. */
export const cuisineTags = (labels: string[]) => [...new Set(CUISINES.filter((c) => labels.includes(c.label)).flatMap((c) => c.tags))];

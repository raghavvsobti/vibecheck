import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, type ImageProps } from 'expo-image';
import { Platform, View, type StyleProp, type ImageStyle } from 'react-native';
import { Text } from '@/components/Text';
import { imageHeaders } from '../../supabase/functions/_shared/freeMedia';
import { useImage } from '@/lib/images';
import { posterColor } from '@/lib/format';
import type { Item } from '@/lib/types';

/**
 * expo-image source with the headers some hosts require (Wikimedia refuses Android's default client name).
 * Browsers send their own client name and cannot change it, so the website loads images as plain images.
 */
export const imgSource = (uri: string) => (Platform.OS === 'web' ? { uri } : { uri, headers: imageHeaders(uri) });

/** Remote image that quietly falls back to a colour block when it fails. */
export function NetImage({ uri, style, fallback = '#2A2A2A', ...rest }: { uri?: string; style?: StyleProp<ImageStyle>; fallback?: string } & Omit<ImageProps, 'source' | 'style'>) {
  const { src, key, onError, onLoad } = useImage(uri);
  if (!src) return <View style={[{ backgroundColor: fallback }, style as object]} />;
  return <Image key={key} {...rest} source={imgSource(src)} style={style} cachePolicy="memory-disk" transition={150} onError={onError} onLoad={onLoad} />;
}

const ICON: Record<Item['category'], keyof typeof Ionicons.glyphMap> = {
  movie: 'film-outline',
  tv: 'tv-outline',
  book: 'book-outline',
  game: 'game-controller-outline',
  place: 'location-outline',
  experience: 'sparkles-outline',
  food: 'restaurant-outline',
  country: 'flag-outline',
  adventure: 'rocket-outline',
};

/** Closer icons for places without a photo, by kind. */
const KIND_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  Beach: 'sunny-outline',
  Nature: 'leaf-outline',
  Heritage: 'business-outline',
  Museum: 'business-outline',
  Market: 'basket-outline',
  Kayaking: 'boat-outline',
  'Boat trip': 'boat-outline',
  'Water park': 'water-outline',
  Diving: 'water-outline',
  Aquarium: 'fish-outline',
  Golf: 'golf-outline',
  Bowling: 'bowling-ball-outline',
  'Escape room': 'key-outline',
  Nightclub: 'musical-notes-outline',
  Cinema: 'film-outline',
  Theatre: 'ticket-outline',
  'Live events': 'ticket-outline',
  Arcade: 'game-controller-outline',
  Karting: 'car-sport-outline',
  'Sports centre': 'football-outline',
  Stadium: 'football-outline',
};

/** Real artwork when the item has it, a coloured block with an icon and the title otherwise. */
export function Poster({ item, width, height, radius = 8, backdrop = false, untitled = false }: { item: Item; width?: number | `${number}%`; height: number | `${number}%`; radius?: number; backdrop?: boolean; /** The screen already prints the title on top. */ untitled?: boolean }) {
  const uri = backdrop ? (item.backdropUrl ?? item.imageUrl) : item.imageUrl;
  const { src, key, onError, onLoad } = useImage(uri);
  const bg = posterColor(item.id);
  const kind = item.genres?.find((g) => KIND_ICON[g]);
  return (
    <View style={{ width, height, borderRadius: radius, backgroundColor: bg, overflow: 'hidden', justifyContent: 'flex-end' }}>
      {src ? (
        <Image
          key={key}
          source={imgSource(src)}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={150}
          accessibilityLabel={item.title}
          onError={onError}
          onLoad={onLoad}
        />
      ) : (
        <>
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={kind && (item.category === 'place' || item.category === 'experience') ? KIND_ICON[kind] : ICON[item.category]} size={typeof height === 'number' ? Math.min(42, Math.max(16, height * 0.3)) : 36} color="rgba(255,255,255,0.75)" />
          </View>
          {!untitled && (typeof height === 'string' || height >= 100) ? (
            <Text numberOfLines={3} style={{ fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.92)', padding: 10 }}>
              {item.title}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, type ImageProps } from 'expo-image';
import { useState } from 'react';
import { Platform, View, type StyleProp, type ImageStyle } from 'react-native';
import { Text } from '@/components/Text';
import { imageHeaders } from '../../supabase/functions/_shared/freeMedia';
import { posterColor } from '@/lib/format';
import type { Item } from '@/lib/types';

/**
 * expo-image source with the headers some hosts require (Wikimedia refuses Android's default client name).
 * Browsers send their own client name and cannot change it, so the website loads images as plain images.
 */
export const imgSource = (uri: string) => (Platform.OS === 'web' ? { uri } : { uri, headers: imageHeaders(uri) });

/** Remote image that quietly falls back to a colour block when it fails. */
export function NetImage({ uri, style, fallback = '#2A2A2A', ...rest }: { uri?: string; style?: StyleProp<ImageStyle>; fallback?: string } & Omit<ImageProps, 'source' | 'style'>) {
  const [failed, setFailed] = useState(false);
  if (!uri || failed) return <View style={[{ backgroundColor: fallback }, style as object]} />;
  return <Image {...rest} source={imgSource(uri)} style={style} cachePolicy="memory-disk" transition={150} onError={() => setFailed(true)} />;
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

/** Real artwork when the item has it, a coloured block with an icon and the title otherwise. */
export function Poster({ item, width, height, radius = 8, backdrop = false }: { item: Item; width?: number | `${number}%`; height: number | `${number}%`; radius?: number; backdrop?: boolean }) {
  const uri = backdrop ? (item.backdropUrl ?? item.imageUrl) : item.imageUrl;
  const [failed, setFailed] = useState(false);
  const bg = posterColor(item.id);
  const show = uri && !failed;
  return (
    <View style={{ width, height, borderRadius: radius, backgroundColor: bg, overflow: 'hidden', justifyContent: 'flex-end' }}>
      {show ? (
        <Image
          source={imgSource(uri)}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={150}
          accessibilityLabel={item.title}
          onError={() => setFailed(true)}
        />
      ) : (
        <>
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={ICON[item.category]} size={typeof height === 'number' ? Math.min(42, Math.max(16, height * 0.3)) : 36} color="rgba(255,255,255,0.75)" />
          </View>
          {typeof height === 'string' || height >= 100 ? (
            <Text numberOfLines={3} style={{ fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.92)', padding: 10 }}>
              {item.title}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}

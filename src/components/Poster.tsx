import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import { posterColor } from '@/lib/format';
import type { Item } from '@/lib/types';

/** Real artwork when the item has it, a colored block with the title otherwise. */
export function Poster({ item, width, height, radius = 8, backdrop = false }: { item: Item; width?: number | `${number}%`; height: number; radius?: number; backdrop?: boolean }) {
  const uri = backdrop ? (item.backdropUrl ?? item.imageUrl) : item.imageUrl;
  const bg = posterColor(item.id);
  return (
    <View style={{ width, height, borderRadius: radius, backgroundColor: bg, overflow: 'hidden', justifyContent: 'flex-end' }}>
      {uri ? (
        <Image source={{ uri }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={250} accessibilityLabel={item.title} />
      ) : height >= 100 ? (
        <Text numberOfLines={3} style={{ fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.92)', padding: 10 }}>
          {item.title}
        </Text>
      ) : null}
    </View>
  );
}

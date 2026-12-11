import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { Poster } from './Poster';
import { Bone } from './Skeleton';
import { PressScale } from './ui';
import { PickForMe } from './Vibe';
import { useForYou, useHot, useTrending } from '@/hooks/data';
import type { Category, Item } from '@/lib/types';
import { display, useTheme } from '@/theme';

/** Netflix-style rows: For you, Hot on the app, and Trending now. */
export function Discover({ categories }: { categories?: Category[] }) {
  const cats = categories?.length ? categories : undefined;
  const trendCats: Category[] = cats ?? ['movie', 'tv'];
  const forYou = useForYou(cats);
  const hot = useHot(cats);
  const trending = useTrending(trendCats);
  return (
    <View style={{ gap: 22 }}>
      <PickForMe />
      <Row
        title="For you"
        icon="sparkles"
        loading={forYou.isLoading}
        items={(forYou.data ?? []).map((x) => ({ item: x.item, line: x.reason }))}
        empty="Check in a few things you love and friends' best picks show up here."
      />
      <Row
        title="Hot this week"
        icon="flame"
        loading={hot.isLoading}
        items={(hot.data ?? []).map((x) => ({ item: x.item, line: x.loved ? `${x.loved} loved · ${x.people} ${x.people === 1 ? 'person' : 'people'}` : `${x.people} liked it` }))}
        empty="Nothing yet this week. Be the first to check something in."
      />
      <Row title="Trending now" icon="trending-up" loading={trending.isLoading} items={(trending.data ?? []).map((item) => ({ item, line: item.subtitle ?? undefined }))} />
    </View>
  );
}

function Row({ title, icon, items, loading, empty }: { title: string; icon: keyof typeof Ionicons.glyphMap; items: { item: Item; line?: string }[]; loading: boolean; empty?: string }) {
  const { colors } = useTheme();
  let body: ReactNode;
  if (loading) {
    body = (
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[0, 1, 2].map((i) => <Bone key={i} w={120} h={178} r={10} />)}
      </View>
    );
  } else if (items.length === 0) {
    if (!empty) return null;
    body = <Text style={{ fontSize: 14, color: colors.muted, paddingHorizontal: 2 }}>{empty}</Text>;
  } else {
    body = (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {items.slice(0, 15).map(({ item, line }, i) => (
          <PressScale key={item.id} haptic={false} onPress={() => router.push(`/item/${item.id}`)} accessibilityRole="button" accessibilityLabel={[item.title, line].filter(Boolean).join(', ')} style={{ width: 120, gap: 5 }}>
            <View>
              <Poster item={item} width={120} height={178} radius={10} />
              {title === 'Hot this week' && i < 10 ? (
                <View style={{ position: 'absolute', top: 6, left: 6, minWidth: 24, height: 24, borderRadius: 6, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.onAccent }}>{i + 1}</Text>
                </View>
              ) : null}
            </View>
            <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{item.title}</Text>
            {line ? <Text numberOfLines={2} style={{ fontSize: 12, color: colors.muted }}>{line}</Text> : null}
          </PressScale>
        ))}
      </ScrollView>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={icon} size={18} color={colors.accent} />
        <Text style={{ ...display, fontSize: 20, color: colors.text }}>{title}</Text>
      </View>
      {body}
    </View>
  );
}

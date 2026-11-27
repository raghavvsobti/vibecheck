import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { FeedCard } from '@/components/FeedCard';
import { Screen } from '@/components/Screen';
import { Avatar, Chip, LargeTitle, PressScale, Rise } from '@/components/ui';
import { feed, itemById, type Category } from '@/data/mock';
import { useTheme } from '@/theme';

const FILTERS: [string, Category[] | null][] = [
  ['All', null],
  ['Movies', ['movie']],
  ['TV', ['tv']],
  ['Books', ['book']],
  ['Places', ['place', 'experience']],
  ['Games', ['game']],
];

export default function Feed() {
  const { colors, mode, setMode, isDark } = useTheme();
  const [filter, setFilter] = useState(0);
  const cats = FILTERS[filter][1];
  const shown = feed.filter((c) => !cats || cats.includes(itemById(c.itemId).category));
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();

  return (
    <Screen>
      <Rise style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, paddingHorizontal: 4 }}>{today}</Text>
          <LargeTitle>Feed</LargeTitle>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <PressScale
            onPress={() => setMode(isDark ? 'light' : 'dark')}
            accessibilityLabel={`Switch to ${isDark ? 'light' : 'dark'} mode (now ${mode})`}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 16, color: colors.text }}>{isDark ? '☀︎' : '☾'}</Text>
          </PressScale>
          <Link href="/friend/aisha" asChild>
            <PressScale accessibilityLabel="Profile">
              <Avatar initials="AK" color="#5E9CFF" size={40} />
            </PressScale>
          </Link>
        </View>
      </Rise>

      <Rise index={1}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map(([label], i) => (
            <Chip key={label} label={label} active={i === filter} onPress={() => setFilter(i)} />
          ))}
        </ScrollView>
      </Rise>

      {shown.map((c, i) => (
        <Rise key={c.id} index={i + 2}>
          <FeedCard checkIn={c} />
        </Rise>
      ))}
    </Screen>
  );
}

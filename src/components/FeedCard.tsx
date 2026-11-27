import { Text, View } from 'react-native';
import { Link } from 'expo-router';
import Animated from 'react-native-reanimated';
import { Avatar, MediaBlock, PressScale, VerdictPill, usePop } from './ui';
import { categoryLabel, friendById, itemById, type CheckIn } from '@/data/mock';
import { useSaved } from '@/state/saved';
import { useTheme } from '@/theme';

const verb = { movie: 'just finished watching', tv: 'just finished watching', book: 'just finished reading', game: 'just finished playing', place: 'just visited', experience: 'just did' } as const;
const saveLabel = { movie: 'Add to Watchlist', tv: 'Add to Watchlist', book: 'Add to Read List', game: 'Add to Play List', place: 'Add to Visit List', experience: 'Add to Visit List' } as const;

export function FeedCard({ checkIn }: { checkIn: CheckIn }) {
  const { colors } = useTheme();
  const { saved, toggleSaved } = useSaved();
  const friend = friendById(checkIn.friendId);
  const item = itemById(checkIn.itemId);
  const on = saved.has(item.id);
  const pop = usePop(on);

  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 22, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 2 }}>
      <Link href={`/friend/${friend.id}`} asChild>
        <PressScale haptic={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, paddingHorizontal: 16 }}>
          <Avatar initials={friend.initials} color={friend.color} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, color: colors.text }}>
              <Text style={{ fontWeight: '600' }}>{friend.name.split(' ')[0]}</Text>
              <Text style={{ color: colors.muted }}> {verb[item.category]}</Text>
            </Text>
            <Text style={{ fontSize: 12, color: colors.muted }}>{categoryLabel[item.category]} · {checkIn.ago}</Text>
          </View>
          <VerdictPill verdict={checkIn.verdict} />
        </PressScale>
      </Link>

      <Link href={`/item/${item.id}`} asChild>
        <PressScale haptic={false}>
          <MediaBlock color={item.color} height={190} radius={0} label={item.source} />
        </PressScale>
      </Link>

      <View style={{ padding: 16, paddingTop: 14, gap: 6 }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text }}>{item.title}</Text>
        <Text style={{ fontSize: 15, lineHeight: 22, color: colors.text2 }}>{checkIn.note}</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          <Animated.View style={[{ flex: 1.4 }, pop]}>
            <PressScale
              onPress={() => toggleSaved(item.id)}
              accessibilityRole="button"
              style={{ minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.okBg : colors.accent }}
            >
              <Text style={{ fontSize: 15, fontWeight: '600', color: on ? colors.ok : colors.onAccent }}>{on ? 'Saved' : saveLabel[item.category]}</Text>
            </PressScale>
          </Animated.View>
          <Link href={`/item/${item.id}`} asChild>
            <PressScale style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{item.category === 'place' ? 'Map' : 'Details'}</Text>
            </PressScale>
          </Link>
        </View>
      </View>
    </View>
  );
}

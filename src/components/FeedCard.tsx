import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, router } from 'expo-router';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Poster } from './Poster';
import { Avatar, PressScale, VerdictPill, usePop } from './ui';
import { avatarColor, initials, timeAgo } from '@/lib/format';
import { categoryLabel, howLabel, withLabel, saveLabel, verbFor, type CheckIn } from '@/lib/types';
import { useSavedIds, useToggleSave } from '@/hooks/data';
import { useTheme } from '@/theme';

/** Hero card: big art, a dotted meta line, a white main button and a glass list button. */
export function FeedCard({ checkIn, mine = false }: { checkIn: CheckIn; mine?: boolean }) {
  const { colors, isDark } = useTheme();
  const { data: savedMap } = useSavedIds();
  const toggle = useToggleSave();
  const { user, item } = checkIn;
  const on = !!savedMap?.[item.id];
  const pop = usePop(on);
  const surface = isDark ? '#1B1B1B' : colors.card;
  const glass = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.07)';
  const meta = [categoryLabel[item.category], ...(item.genres ?? []).slice(0, 3), howLabel(checkIn)].filter(Boolean) as string[];
  const isPlace = item.category === 'place' || item.category === 'experience' || item.category === 'food';

  return (
    <View style={{ backgroundColor: surface, borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.08)' }}>
      <Link href={`/item/${item.id}`} asChild>
        <PressScale haptic={false} accessibilityLabel={`${item.title}, open details`}>
          <Poster item={item} height={300} radius={0} backdrop />
          <LinearGradient pointerEvents="none" colors={[`${surface}00`, surface]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 }} />
          <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 90 }} />
        </PressScale>
      </Link>

      <Link href={`/friend/${mine ? 'me' : user.id}`} asChild>
        <PressScale haptic={false} style={{ position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Avatar initials={initials(user.displayName)} color={avatarColor(user.id)} uri={user.avatarUrl} size={34} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontSize: 14, color: '#FFFFFF', fontWeight: '700' }}>
              {mine ? 'You' : user.displayName.split(' ')[0]}
              <Text style={{ fontWeight: '500', color: 'rgba(255,255,255,0.85)' }}> {verbFor[item.category]}</Text>
            </Text>
            <Text style={{ fontSize: 12, color: 'rgba(255,255,255,0.8)' }}>{timeAgo(checkIn.createdAt)}</Text>
          </View>
          <VerdictPill verdict={checkIn.verdict} />
        </PressScale>
      </Link>

      <View style={{ paddingHorizontal: 18, paddingBottom: 18, marginTop: -26, gap: 10 }}>
        <Text style={{ fontSize: 24, fontWeight: '800', letterSpacing: -0.4, color: colors.text, textAlign: 'center' }}>{item.title}</Text>
        <Text numberOfLines={1} style={{ fontSize: 14, color: colors.text2, textAlign: 'center' }}>
          {meta.map((m, i) => (
            <Text key={m + i}>
              {i ? <Text style={{ color: colors.muted }}>{'  •  '}</Text> : null}
              <Text style={{ fontWeight: i === 0 ? '700' : '500' }}>{m}</Text>
            </Text>
          ))}
        </Text>
        {withLabel(checkIn) ? <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: colors.text2, textAlign: 'center' }}>{withLabel(checkIn)}</Text> : null}
        {checkIn.note ? <Text numberOfLines={3} style={{ fontSize: 15, lineHeight: 21, color: colors.text2, textAlign: 'center' }}>{`"${checkIn.note}"`}</Text> : null}

        <Link href={`/item/${item.id}`} asChild>
          <PressScale accessibilityRole="button" style={{ minHeight: 50, borderRadius: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#FFFFFF' : '#000000', marginTop: 4 }}>
            <Ionicons name={isPlace ? 'map' : item.trailerKey ? 'play' : 'information-circle'} size={22} color={isDark ? '#000000' : '#FFFFFF'} />
            <Text style={{ fontSize: 17, fontWeight: '800', color: isDark ? '#000000' : '#FFFFFF' }}>{isPlace ? 'See on map' : item.trailerKey ? 'Play Trailer' : 'Details'}</Text>
          </PressScale>
        </Link>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {mine ? (
            <PressScale
              onPress={() => router.push({ pathname: '/check-in', params: { editId: checkIn.id } })}
              accessibilityRole="button"
              style={{ flex: 1, minHeight: 50, borderRadius: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: glass }}
            >
              <Ionicons name="create-outline" size={21} color={colors.text} />
              <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>Edit check-in</Text>
            </PressScale>
          ) : (
            <Animated.View style={[{ flex: 1 }, pop]}>
              <PressScale
                onPress={() => toggle.mutate({ item, saved: on, recommendedBy: user.id })}
                accessibilityRole="button"
                style={{ minHeight: 50, borderRadius: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: glass }}
              >
                <Ionicons name={on ? 'checkmark' : 'add'} size={24} color={colors.text} />
                <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{on ? 'Saved' : saveLabel[item.category].replace('Add to ', '')}</Text>
              </PressScale>
            </Animated.View>
          )}
          <PressScale
            onPress={() => router.push({ pathname: '/send', params: { itemId: item.id } })}
            accessibilityRole="button"
            accessibilityLabel={`Send ${item.title} to friends`}
            style={{ width: 50, minHeight: 50, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: glass }}
          >
            <Ionicons name="paper-plane-outline" size={21} color={colors.text} />
          </PressScale>

        </View>
      </View>
    </View>
  );
}

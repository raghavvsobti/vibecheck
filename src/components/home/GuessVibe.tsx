import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Pop } from '../fx/Pop';
import { Sticker } from '../fx/Sticker';
import { Poster } from '../Poster';
import { Text } from '../Text';
import { Avatar, PressScale } from '../ui';
import { avatarColor, initials } from '@/lib/format';
import { guessRounds } from '@/lib/home';
import { categoryLabel, type CheckIn, type Verdict } from '@/lib/types';
import { useGuessStats } from '@/state/prefs';
import { display, ink, verdictLabel, verdictSaid, verdicts } from '@/theme';

/**
 * A small game: guess what a friend said about something, then see their real verdict.
 * It teaches you your friends' taste, and the streak makes it worth coming back to.
 */
export function GuessVibe({ picks, meId }: { picks: CheckIn[]; meId?: string }) {
  const [rounds] = useState(() => guessRounds(picks, meId));
  const [i, setI] = useState(0);
  const [guess, setGuess] = useState<Verdict | null>(null);
  const [stats, addGuess] = useGuessStats();
  const round = rounds[i];
  if (rounds.length < 3 || !round) return null;
  const first = round.user.displayName.split(' ')[0];
  const right = guess === round.verdict;

  const pick = (v: Verdict) => {
    if (guess) return;
    setGuess(v);
    addGuess(v === round.verdict);
    if (Platform.OS !== 'web') Haptics.notificationAsync(v === round.verdict ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
  };
  const next = () => {
    setGuess(null);
    setI((n) => n + 1);
  };

  return (
    <View style={{ backgroundColor: ink.cobalt, borderRadius: 26, padding: 16, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text accessibilityRole="header" style={{ ...display, fontSize: 24, letterSpacing: -0.6, color: '#FFFFFF' }}>Guess the vibe</Text>
        {stats.total ? (
          <View accessible accessibilityLabel={`Streak ${stats.streak}. ${stats.right} right out of ${stats.total}.`} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.25)' }}>
            <Ionicons name="flame" size={14} color={ink.mango} />
            <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>{`${stats.streak}   ${stats.right}/${stats.total}`}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Poster item={round.item} width={64} height={88} radius={12} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Avatar initials={initials(round.user.displayName)} color={avatarColor(round.user.id)} uri={round.user.avatarUrl} size={24} />
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: '700', color: 'rgba(255,255,255,0.85)' }}>{`What did ${first} say?`}</Text>
          </View>
          <Text numberOfLines={2} style={{ ...display, fontSize: 21, lineHeight: 24, color: '#FFFFFF' }}>{round.item.title}</Text>
          <Text numberOfLines={1} style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)' }}>{categoryLabel[round.item.category]}</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {verdicts.map((v) => {
          const answer = guess !== null && v === round.verdict;
          return (
            <PressScale key={v} haptic={false} onPress={() => pick(v)} disabled={guess !== null} accessibilityRole="button" accessibilityLabel={`Guess ${verdictLabel[v]}`} accessibilityState={{ selected: guess === v }} style={{ alignItems: 'center', justifyContent: 'center', width: 76, height: 76, opacity: guess !== null && !answer && guess !== v ? 0.3 : 1 }}>
              {answer && right ? <Pop colors={[ink.mango, ink.chalk]} /> : null}
              <Sticker verdict={v} size={answer ? 74 : 62} dim={guess === v && !answer} />
            </PressScale>
          );
        })}
      </View>

      {guess ? (
        <Animated.View entering={FadeIn.duration(180)} style={{ gap: 10 }}>
          <Text accessibilityLiveRegion="polite" style={{ fontSize: 16, fontWeight: '700', color: '#FFFFFF' }}>
            {right ? `Nailed it. ${first} ${verdictSaid[round.verdict]}.` : `Nope. ${first} ${verdictSaid[round.verdict]}.`}
            {round.note ? <Text style={{ fontWeight: '500', color: 'rgba(255,255,255,0.8)' }}>{`  "${round.note}"`}</Text> : null}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {i < rounds.length - 1 ? (
              <PressScale onPress={next} accessibilityRole="button" style={{ flex: 1, minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: ink.mango }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: ink.black }}>Next one</Text>
              </PressScale>
            ) : null}
            <PressScale onPress={() => router.push(`/item/${round.item.id}`)} accessibilityRole="button" style={{ flex: 1, minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)' }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: '#FFFFFF' }}>Open it</Text>
            </PressScale>
          </View>
        </Animated.View>
      ) : (
        <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)' }}>Tap the sticker you think they picked.</Text>
      )}
    </View>
  );
}

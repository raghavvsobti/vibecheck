import { ReportButton } from '@/components/ReportButton';
import * as Haptics from 'expo-haptics';
import { memo, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Pop } from './fx/Pop';
import { Text } from './Text';
import { PressScale, usePop } from './ui';
import { useReact } from '@/hooks/data';
import type { CheckIn, Reaction } from '@/lib/types';
import { ink, useTheme } from '@/theme';

const LABEL: Record<Reaction, string> = { same: 'Same', noway: 'No way' };

function Pill({ kind, count, on, onPress }: { kind: Reaction; count: number; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const pop = usePop(on);
  // Sparks fly for half a second when you turn a reaction on, then the canvas goes away.
  const [spark, setSpark] = useState(false);
  useEffect(() => {
    if (!spark) return;
    const t = setTimeout(() => setSpark(false), 600);
    return () => clearTimeout(t);
  }, [spark]);
  const bg = on ? (kind === 'same' ? colors.accent : colors.text) : 'transparent';
  const fg = on ? (kind === 'same' ? colors.onAccent : colors.bg) : colors.muted;
  return (
    <Animated.View style={pop}>
      {spark ? <Pop colors={kind === 'same' ? [ink.mango, ink.magenta] : [ink.sky, ink.chalk]} /> : null}
      <PressScale
        haptic={false}
        onPress={() => {
          if (!on) setSpark(true);
          onPress();
        }}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${LABEL[kind]}${count ? `, ${count}` : ''}`}
        hitSlop={6}
        style={{ minHeight: 30, paddingHorizontal: 12, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: bg, borderWidth: on ? 0 : 1, borderColor: colors.sep }}
      >
        <Text style={{ fontSize: 13, fontWeight: '700', color: fg }}>{LABEL[kind]}</Text>
        {count ? <Text style={{ fontSize: 13, fontWeight: '700', color: fg, opacity: 0.8 }}>{count}</Text> : null}
      </PressScale>
    </Animated.View>
  );
}

/** "Same" and "No way" under a friend's check-in. Tap again to take it back. On your own check-in the counts just show. */
export const Reactions = memo(function Reactions({ checkIn, readOnly }: { checkIn: CheckIn; readOnly?: boolean }) {
  const { colors } = useTheme();
  const react = useReact();
  const r = checkIn.reactions ?? { same: 0, noway: 0 };
  if (readOnly) {
    const parts = [r.same ? `${r.same} said same` : '', r.noway ? `${r.noway} said no way` : ''].filter(Boolean);
    return parts.length ? <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted }}>{parts.join(', ')}</Text> : null;
  }
  const tap = (kind: Reaction) => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    react.mutate({ id: checkIn.id, kind: r.mine === kind ? null : kind });
  };
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Pill kind="same" count={r.same} on={r.mine === 'same'} onPress={() => tap('same')} />
      <Pill kind="noway" count={r.noway} on={r.mine === 'noway'} onPress={() => tap('noway')} />
      <ReportButton kind="checkin" id={checkIn.id} owner={checkIn.user.id} compact />
    </View>
  );
});

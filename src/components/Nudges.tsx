import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ComponentType, type ReactNode } from 'react';
import { View } from 'react-native';
import { ActionSheet } from '@/components/ActionSheet';
import { Text } from '@/components/Text';
import { PressScale } from '@/components/ui';
import type { Lang } from '@/lib/nudgeLines';
import { chooseNudges, nudgesHere, useNudgeChoice } from '@/lib/nudges';
import { useAuth } from '@/state/auth';
import { display, useTheme } from '@/theme';

const NAME: Record<Lang | 'off', string> = { hi: 'Hinglish', en: 'English', off: 'Off' };
const TASTE: Record<Lang, string> = { hi: '"9 baj gaye boss. Aaj kya dekh rahe ho?"', en: '"It is 9 PM already. What are you watching?"' };

function useChoose() {
  const qc = useQueryClient();
  return (c: Lang | 'off') => {
    qc.setQueryData(['nudge-lang'], c);
    chooseNudges(c).catch(() => {});
  };
}

/** On Home, once: which language should the reminders speak? */
export function NudgeCard() {
  const { colors } = useTheme();
  const { demo } = useAuth();
  const { data, isSuccess } = useNudgeChoice();
  const choose = useChoose();
  if (!nudgesHere || demo || !isSuccess || data !== null) return null;
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 22, padding: 16, gap: 12 }}>
      <View>
        <Text style={{ ...display, fontSize: 19, color: colors.text }}>Which language feels like home?</Text>
        <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 2 }}>Two or three fun reminders a day, from your own saved list.</Text>
      </View>
      {(['hi', 'en'] as const).map((l) => (
        <PressScale key={l} onPress={() => choose(l)} accessibilityRole="button" accessibilityLabel={`${NAME[l]}. ${TASTE[l]}`} style={{ minHeight: 60, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.fill, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{NAME[l]}</Text>
            <Text style={{ fontSize: 13, color: colors.text2 }}>{TASTE[l]}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </PressScale>
      ))}
      <PressScale onPress={() => choose('off')} accessibilityRole="button" style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.muted }}>No reminders</Text>
      </PressScale>
    </View>
  );
}

/** Settings: change the language or stop them. */
export function NudgeRow({ Row }: { Row: ComponentType<{ label: string; detail?: string; onPress?: () => void; right?: ReactNode }> }) {
  const { colors } = useTheme();
  const { data } = useNudgeChoice();
  const choose = useChoose();
  const [open, setOpen] = useState(false);
  if (!nudgesHere) return null;
  return (
    <>
      <Row label="Fun reminders" detail={data && data !== 'off' ? `${NAME[data]}, around 5 PM and 9 PM. One more on weekends.` : 'Off. Choose Hinglish or English.'} onPress={() => setOpen(true)} right={<Ionicons name="chevron-forward" size={18} color={colors.muted} />} />
      <ActionSheet
        visible={open}
        onClose={() => setOpen(false)}
        header={<Text style={{ ...display, fontSize: 18, color: colors.text, textAlign: 'center' }}>Fun reminders</Text>}
        options={(['hi', 'en', 'off'] as const).map((l) => ({ label: `${NAME[l]}${data === l ? ' (now)' : ''}`, icon: l === 'off' ? ('notifications-off-outline' as const) : ('chatbubble-ellipses-outline' as const), onPress: () => choose(l) }))}
      />
    </>
  );
}

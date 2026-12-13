import { FRAME_MAX } from '@/lib/frame';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { PressScale } from './ui';
import { monthName } from '@/lib/birthdays';
import { display, useTheme } from '@/theme';
import { ease } from '@/theme/motion';

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const tick = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/** "Fri 11 Dec 2026". */
export const dateLabel = (d: Date, withYear = true) => `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${monthName(d.getMonth() + 1).slice(0, 3)}${withYear ? ` ${d.getFullYear()}` : ''}`;
/** "7:30 PM". */
export const timeLabel = (h: number, m: number) => `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;

/** A bottom sheet shell: dim backdrop, slide-up card, grabber. */
function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [closing, setClosing] = useState(false);
  const close = (after?: () => void) => {
    setClosing(true);
    setTimeout(() => {
      onClose();
      setClosing(false);
      after?.();
    }, 200);
  };
  // Children get `close` so Done and Cancel animate out.
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close()}>
      {!closing && (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(180)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={() => close()} />
        </Animated.View>
      )}
      {!closing && (
        <Animated.View
          entering={SlideInDown.duration(280).easing(ease)}
          exiting={SlideOutDown.duration(200).easing(ease)}
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: FRAME_MAX, marginHorizontal: 'auto', backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: insets.bottom + 12, paddingTop: 8, paddingHorizontal: 16 }}
        >
          <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.sep, alignSelf: 'center', marginBottom: 8 }} />
          <CloseCtx.Provider value={close}>{children}</CloseCtx.Provider>
        </Animated.View>
      )}
    </Modal>
  );
}

const CloseCtx = createContext<(after?: () => void) => void>(() => {});

function Actions({ onDone, doneLabel = 'Done', disabled, extra }: { onDone: () => void; doneLabel?: string; disabled?: boolean; extra?: ReactNode }) {
  const { colors } = useTheme();
  const close = useContext(CloseCtx);
  return (
    <View style={{ gap: 8, marginTop: 12 }}>
      {extra}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <PressScale onPress={() => close()} accessibilityRole="button" style={{ flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>Cancel</Text>
        </PressScale>
        <PressScale onPress={() => !disabled && close(onDone)} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} style={{ flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, opacity: disabled ? 0.4 : 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.onAccent }}>{doneLabel}</Text>
        </PressScale>
      </View>
    </View>
  );
}

type View3 = 'days' | 'months' | 'years';

/**
 * Calendar in a bottom sheet. Tap the month and year to jump around.
 * `min` and `max` grey out days outside the range.
 * `allowNoYear` adds a button for birthdays where the year stays private.
 */
export function DateSheet({
  visible,
  onClose,
  value,
  onPick,
  min,
  max,
  title = 'Pick a date',
  startView = 'days',
  allowNoYear,
}: {
  visible: boolean;
  onClose: () => void;
  value: Date | null;
  onPick: (d: Date, withYear: boolean) => void;
  min?: Date;
  max?: Date;
  title?: string;
  startView?: View3;
  allowNoYear?: boolean;
}) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Calendar value={value} onPick={onPick} min={min} max={max} title={title} startView={startView} allowNoYear={allowNoYear} />
    </Sheet>
  );
}

function Calendar({ value, onPick, min, max, title, startView, allowNoYear }: { value: Date | null; onPick: (d: Date, withYear: boolean) => void; min?: Date; max?: Date; title: string; startView: View3; allowNoYear?: boolean }) {
  const { colors } = useTheme();
  const today = useMemo(() => startOfDay(new Date()), []);
  const lo = min ? startOfDay(min) : undefined;
  const hi = max ? startOfDay(max) : undefined;
  const [draft, setDraft] = useState<Date | null>(value);
  const seed = value ?? (hi && hi < today ? hi : lo && lo > today ? lo : today);
  const [shown, setShown] = useState({ y: seed.getFullYear(), m: seed.getMonth() });
  const [view, setView] = useState<View3>(startView);

  const first = new Date(shown.y, shown.m, 1).getDay();
  const count = new Date(shown.y, shown.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const off = (d: Date) => (lo ? d < lo : false) || (hi ? d > hi : false);
  const minY = lo ? lo.getFullYear() : 1900;
  const maxY = hi ? hi.getFullYear() : today.getFullYear() + 5;
  const years = Array.from({ length: maxY - minY + 1 }, (_, i) => maxY - i);
  const step = (n: number) => {
    tick();
    const d = new Date(shown.y, shown.m + n, 1);
    setShown({ y: d.getFullYear(), m: d.getMonth() });
  };
  const canPrev = !lo || new Date(shown.y, shown.m, 1) > new Date(lo.getFullYear(), lo.getMonth(), 1);
  const canNext = !hi || new Date(shown.y, shown.m, 1) < new Date(hi.getFullYear(), hi.getMonth(), 1);
  const yearsRef = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (view !== 'years') return;
    const row = Math.max(0, Math.floor(years.indexOf(shown.y) / 4) - 1);
    setTimeout(() => yearsRef.current?.scrollTo({ y: row * 52, animated: false }), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const arrow = (name: 'chevron-back' | 'chevron-forward', on: boolean, press: () => void, label: string) => (
    <PressScale onPress={press} disabled={!on} accessibilityRole="button" accessibilityLabel={label} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.25 }}>
      <Ionicons name={name} size={22} color={colors.text} />
    </PressScale>
  );

  return (
    <View>
      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, textAlign: 'center', marginBottom: 4 }}>{title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {view === 'days' ? arrow('chevron-back', canPrev, () => step(-1), 'Previous month') : <View style={{ width: 44 }} />}
        <Pressable onPress={() => setView(view === 'days' ? 'months' : 'days')} accessibilityRole="button" accessibilityLabel={`${monthName(shown.m + 1)} ${shown.y}, change month or year`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 8 }}>
          <Text style={{ ...display, fontSize: 20, color: colors.text }}>{view === 'years' ? 'Pick a year' : view === 'months' ? `${shown.y}` : `${monthName(shown.m + 1)} ${shown.y}`}</Text>
          <Ionicons name={view === 'days' ? 'chevron-down' : 'chevron-up'} size={16} color={colors.muted} />
        </Pressable>
        {view === 'days' ? arrow('chevron-forward', canNext, () => step(1), 'Next month') : <View style={{ width: 44 }} />}
      </View>

      {view === 'days' ? (
        <View style={{ marginTop: 6 }}>
          <View style={{ flexDirection: 'row' }}>
            {WEEK.map((w, i) => (
              <Text key={i} style={{ width: `${100 / 7}%`, textAlign: 'center', fontSize: 12, fontWeight: '600', color: colors.muted, paddingBottom: 6 }}>{w}</Text>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {cells.map((n, i) => {
              if (!n) return <View key={i} style={{ width: `${100 / 7}%`, height: 46 }} />;
              const d = new Date(shown.y, shown.m, n);
              const sel = !!draft && sameDay(d, draft);
              const dis = off(d);
              const isToday = sameDay(d, today);
              return (
                <View key={i} style={{ width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center' }}>
                  <PressScale
                    haptic={false}
                    disabled={dis}
                    onPress={() => {
                      tick();
                      setDraft(d);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={dateLabel(d)}
                    accessibilityState={{ selected: sel, disabled: dis }}
                    style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? colors.accent : 'transparent', borderWidth: isToday && !sel ? 1.5 : 0, borderColor: colors.accent }}
                  >
                    <Text style={{ fontSize: 16, fontWeight: sel || isToday ? '700' : '500', color: sel ? colors.onAccent : dis ? colors.muted : colors.text, opacity: dis ? 0.35 : 1 }}>{n}</Text>
                  </PressScale>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {view === 'months' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          {Array.from({ length: 12 }, (_, m) => {
            const on = m === shown.m;
            const dis = (lo ? new Date(shown.y, m + 1, 0) < lo : false) || (hi ? new Date(shown.y, m, 1) > hi : false);
            return (
              <View key={m} style={{ width: '33.33%', padding: 4 }}>
                <PressScale haptic={false} disabled={dis} onPress={() => { tick(); setShown({ y: shown.y, m }); setView('days'); }} accessibilityRole="button" accessibilityState={{ selected: on, disabled: dis }} style={{ minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accent : colors.fill, opacity: dis ? 0.35 : 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: on ? colors.onAccent : colors.text }}>{monthName(m + 1).slice(0, 3)}</Text>
                </PressScale>
              </View>
            );
          })}
          <PressScale onPress={() => setView('years')} accessibilityRole="button" style={{ width: '100%', minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 }}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.link }}>Change year</Text>
          </PressScale>
        </View>
      ) : null}

      {view === 'years' ? (
        <ScrollView ref={yearsRef} style={{ height: 260, marginTop: 8 }} showsVerticalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {years.map((y) => {
              const on = y === shown.y;
              return (
                <View key={y} style={{ width: '25%', padding: 4, height: 52 }}>
                  <PressScale haptic={false} onPress={() => { tick(); setShown({ y, m: shown.m }); setView('months'); }} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accent : colors.fill }}>
                    <Text style={{ fontSize: 16, fontWeight: '600', color: on ? colors.onAccent : colors.text }}>{y}</Text>
                  </PressScale>
                </View>
              );
            })}
          </View>
        </ScrollView>
      ) : null}

      <Actions
        onDone={() => draft && onPick(draft, true)}
        disabled={!draft}
        doneLabel={draft ? `Set ${dateLabel(draft, !allowNoYear)}` : 'Done'}
        extra={
          allowNoYear && draft ? (
            <PressScale onPress={() => onPick(draft, false)} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: colors.link }}>Skip the year</Text>
            </PressScale>
          ) : null
        }
      />
    </View>
  );
}

/** Hour, minute and AM or PM in a bottom sheet. */
export function TimeSheet({ visible, onClose, value, onPick, title = 'Pick a time' }: { visible: boolean; onClose: () => void; value: [number, number] | null; onPick: (h: number, m: number) => void; title?: string }) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Clock value={value} onPick={onPick} title={title} />
    </Sheet>
  );
}

function Clock({ value, onPick, title }: { value: [number, number] | null; onPick: (h: number, m: number) => void; title: string }) {
  const { colors } = useTheme();
  const [h24, m0] = value ?? [19, 30];
  const [hour, setHour] = useState(h24 % 12 || 12);
  const [min, setMin] = useState(Math.round(m0 / 5) * 5 === 60 ? 55 : Math.round(m0 / 5) * 5);
  const [pm, setPm] = useState(h24 >= 12);
  const out = [(hour % 12) + (pm ? 12 : 0), min] as const;

  const cell = (label: string, on: boolean, press: () => void, w: string) => (
    <View key={label} style={{ width: w as `${number}%`, padding: 4 }}>
      <PressScale haptic={false} onPress={() => { tick(); press(); }} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accent : colors.fill }}>
        <Text style={{ fontSize: 17, fontWeight: '600', color: on ? colors.onAccent : colors.text }}>{label}</Text>
      </PressScale>
    </View>
  );

  return (
    <View>
      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, textAlign: 'center' }}>{title}</Text>
      <Text style={{ ...display, fontSize: 40, color: colors.text, textAlign: 'center', marginVertical: 6 }}>{timeLabel(out[0], out[1])}</Text>
      <View style={{ flexDirection: 'row', backgroundColor: colors.fill, borderRadius: 12, padding: 3, marginBottom: 8 }}>
        {(['AM', 'PM'] as const).map((p) => {
          const on = (p === 'PM') === pm;
          return (
            <PressScale key={p} haptic={false} onPress={() => { tick(); setPm(p === 'PM'); }} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.card : 'transparent' }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: on ? colors.text : colors.muted }}>{p}</Text>
            </PressScale>
          );
        })}
      </View>
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.muted, paddingHorizontal: 4 }}>Hour</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{Array.from({ length: 12 }, (_, i) => i + 1).map((h) => cell(String(h), h === hour, () => setHour(h), '16.66%'))}</View>
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.muted, paddingHorizontal: 4, marginTop: 4 }}>Minute</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{Array.from({ length: 12 }, (_, i) => i * 5).map((m) => cell(String(m).padStart(2, '0'), m === min, () => setMin(m), '16.66%'))}</View>
      <Actions onDone={() => onPick(out[0], out[1])} doneLabel={`Set ${timeLabel(out[0], out[1])}`} />
    </View>
  );
}

/** A tappable field that shows the chosen date or time and opens its sheet. */
export function PickerField({ label, value, placeholder, icon = 'calendar-outline', onPress, style }: { label: string; value?: string; placeholder: string; icon?: 'calendar-outline' | 'time-outline'; onPress: () => void; style?: object }) {
  const { colors } = useTheme();
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}, ${value ?? 'not set'}`} style={[{ minHeight: 48, borderRadius: 12, backgroundColor: colors.fill, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }, style]}>
      <Ionicons name={icon} size={18} color={colors.muted} />
      <Text style={{ flex: 1, fontSize: 17, color: value ? colors.text : colors.muted }}>{value ?? placeholder}</Text>
      <Ionicons name="chevron-down" size={18} color={colors.muted} />
    </PressScale>
  );
}

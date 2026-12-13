import { FRAME_MAX } from '@/lib/frame';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GenreChips } from './GenreChips';
import { Avatar, PressScale } from './ui';
import { activeCount, applyFilters, EMPTY_FILTERS, optionsOf, SORTS, type Filters } from '@/lib/filters';
import { avatarColor, initials } from '@/lib/format';
import type { CheckIn } from '@/lib/types';
import { display, useTheme, verdictLabel, type Verdict } from '@/theme';
import { ease } from '@/theme/motion';

type Opts = { people?: boolean; peopleLabel?: string; /** What Clear all returns to. */ base?: Filters };

/** Filters button plus a quick genre row. Owns no state: pass the filters and a setter. */
export function FilterBar({ rows, value, onChange, people = true, peopleLabel = 'Watched by', base = EMPTY_FILTERS }: { rows: CheckIn[]; value: Filters; onChange: (f: Filters) => void } & Opts) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const options = useMemo(() => optionsOf(rows), [rows]);
  const n = activeCount(value) + (value.sort === base.sort ? 0 : 1);
  if (rows.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <PressScale
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={n ? `Filters, ${n} on` : 'Filters'}
        style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: n ? colors.text : colors.fill }}
      >
        <Ionicons name="options-outline" size={16} color={n ? colors.bg : colors.text} />
        <Text style={{ fontSize: 13, fontWeight: '700', color: n ? colors.bg : colors.text }}>{n ? `Filters · ${n}` : 'Filters'}</Text>
      </PressScale>
      <View style={{ flex: 1 }}>
        <GenreChips
          genres={options.genres.slice(0, 10)}
          value={value.genres.length === 1 ? value.genres[0] : null}
          onChange={(g) => onChange({ ...value, genres: g ? [g] : [] })}
        />
      </View>
      <FilterSheet visible={open} onClose={() => setOpen(false)} rows={rows} value={value} onChange={onChange} people={people} peopleLabel={peopleLabel} base={base} />
    </View>
  );
}

/** Bottom sheet with every filter group. Changes apply live. */
export function FilterSheet({ visible, onClose, rows, value, onChange, people = true, peopleLabel = 'Watched by', base = EMPTY_FILTERS }: { visible: boolean; onClose: () => void; rows: CheckIn[]; value: Filters; onChange: (f: Filters) => void } & Opts) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const o = useMemo(() => optionsOf(rows), [rows]);
  const results = useMemo(() => new Set(applyFilters(rows, value).map((c) => c.item.id)).size, [rows, value]);
  const flip = <K extends keyof Omit<Filters, 'sort'>>(k: K, v: Filters[K][number]) => {
    const cur = value[k] as string[];
    onChange({ ...value, [k]: cur.includes(v as string) ? cur.filter((x) => x !== v) : [...cur, v] });
  };

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {visible && (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(180)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <Pressable accessibilityLabel="Close filters" style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
      )}
      {visible && (
        <Animated.View
          entering={SlideInDown.duration(280).easing(ease)}
          exiting={SlideOutDown.duration(200).easing(ease)}
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: height * 0.85, maxWidth: FRAME_MAX, marginHorizontal: 'auto', backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 8 }}
        >
          <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.sep, alignSelf: 'center' }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12 }}>
            <Text style={{ ...display, fontSize: 22, color: colors.text }}>Filters</Text>
            <PressScale onPress={() => onChange(base)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: colors.accent }}>Clear all</Text>
            </PressScale>
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16, gap: 20 }}>
            <Group title="Sort by">
              <Wrap>
                {SORTS.map((s) => <Pill key={s.key} label={s.label} on={value.sort === s.key} onPress={() => onChange({ ...value, sort: s.key })} />)}
              </Wrap>
            </Group>

            {o.genres.length ? (
              <Group title="Genre">
                <Wrap>{o.genres.map((g) => <Pill key={g} label={g} on={value.genres.includes(g)} onPress={() => flip('genres', g)} />)}</Wrap>
              </Group>
            ) : null}

            {people && o.people.length > 1 ? (
              <Group title={peopleLabel}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                  {o.people.map((p) => {
                    const on = value.people.includes(p.id);
                    return (
                      <PressScale key={p.id} haptic={false} onPress={() => flip('people', p.id)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={p.displayName} style={{ alignItems: 'center', gap: 4, width: 60 }}>
                        <View style={{ borderRadius: 26, borderWidth: 2, borderColor: on ? colors.text : 'transparent', padding: 2, opacity: value.people.length && !on ? 0.5 : 1 }}>
                          <Avatar initials={initials(p.displayName)} color={avatarColor(p.id)} uri={p.avatarUrl} size={44} />
                        </View>
                        <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: on ? colors.text : colors.text2 }}>{p.displayName.split(' ')[0]}</Text>
                      </PressScale>
                    );
                  })}
                </ScrollView>
              </Group>
            ) : null}

            {o.verdicts.length > 1 ? (
              <Group title="Verdict">
                <Wrap>{o.verdicts.map((v: Verdict) => <Pill key={v} label={verdictLabel[v]} on={value.verdicts.includes(v)} onPress={() => flip('verdicts', v)} />)}</Wrap>
              </Group>
            ) : null}

            {o.released.length ? (
              <Group title="Released">
                <Wrap>{o.released.map((e) => <Pill key={e} label={e} on={value.released.includes(e)} onPress={() => flip('released', e)} />)}</Wrap>
              </Group>
            ) : null}

            {o.checkedIn.length > 1 ? (
              <Group title="Checked in">
                <Wrap>{o.checkedIn.map((w) => <Pill key={w} label={w} on={value.checkedIn.includes(w)} onPress={() => flip('checkedIn', w)} />)}</Wrap>
              </Group>
            ) : null}

            {o.how.length ? (
              <Group title="Watched on or read as">
                <Wrap>{o.how.map((h) => <Pill key={h} label={h} on={value.how.includes(h)} onPress={() => flip('how', h)} />)}</Wrap>
              </Group>
            ) : null}
          </ScrollView>

          <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 12, borderTopWidth: 0.5, borderTopColor: colors.sep }}>
            <PressScale onPress={onClose} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.text }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: colors.bg }}>{results === 1 ? 'Show 1 title' : `Show ${results} titles`}</Text>
            </PressScale>
          </View>
        </Animated.View>
      )}
    </Modal>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted }}>{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}

const Wrap = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;

function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale
      haptic={false}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center', borderWidth: 1, borderColor: on ? colors.text : colors.sep, backgroundColor: on ? colors.text : 'transparent' }}
    >
      <Text style={{ fontSize: 14, fontWeight: '600', color: on ? colors.bg : colors.text }}>{label}</Text>
    </PressScale>
  );
}

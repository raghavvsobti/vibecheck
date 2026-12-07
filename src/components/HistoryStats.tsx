import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { PressScale } from './ui';
import { useChartMode } from '@/state/prefs';
import { doneAt, howLabel, type Category, type CheckIn, type Verdict } from '@/lib/types';
import { useTheme, verdictLabel } from '@/theme';

const ORDER: Verdict[] = ['loved', 'liked', 'timepass', 'skip'];
const NOUN: Record<Category, [string, string]> = {
  movie: ['movie watched', 'movies watched'],
  tv: ['show watched', 'shows watched'],
  book: ['book read', 'books read'],
  game: ['game played', 'games played'],
  place: ['place visited', 'places visited'],
  experience: ['activity done', 'activities done'],
  food: ['place eaten at', 'places eaten at'],
};

function top(values: (string | undefined)[]): [string, number] | undefined {
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1])[0];
}

/** Totals for one category: how many, the verdict split, and a few highlights. */
export function HistoryStats({ rows, category }: { rows: CheckIn[]; category: Category }) {
  const { colors } = useTheme();
  const [mode, setMode] = useChartMode();
  if (rows.length === 0) return null;
  const total = rows.length;
  const year = new Date().getFullYear();
  const thisYear = rows.filter((c) => new Date(doneAt(c)).getFullYear() === year).length;
  const count = (v: Verdict) => rows.filter((c) => c.verdict === v).length;
  const genre = top(rows.flatMap((c) => c.item.genres ?? []));
  const how = top(rows.map((c) => howLabel(c)));
  const theatre = rows.filter((c) => c.inTheatre).length;
  const withFriends = rows.filter((c) => (c.withPeople?.length ?? 0) > 0 || c.withText).length;

  const facts: [string, string][] = [];
  if (thisYear) facts.push([String(thisYear), `in ${year}`]);
  if (category === 'movie' && theatre) facts.push([String(theatre), 'in theatres']);
  if (how && !(category === 'movie' && how[0] === 'In theatre')) facts.push([how[0], `top pick, ${how[1]}×`]);
  if (genre) facts.push([genre[0], 'top genre']);
  if (withFriends) facts.push([String(withFriends), 'with others']);

  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 16, padding: 16, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ fontSize: 34, fontWeight: '800', color: colors.text }}>{total}</Text>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text2 }}>{NOUN[category][total === 1 ? 0 : 1]}</Text>
        </View>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', backgroundColor: colors.fill, borderRadius: 10, padding: 3 }}>
          {(['bar', 'pie'] as const).map((m) => (
            <PressScale key={m} haptic={false} onPress={() => setMode(m)} accessibilityRole="radio" accessibilityState={{ selected: mode === m }} accessibilityLabel={m === 'bar' ? 'Bar chart' : 'Pie chart'} style={{ width: 40, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? colors.card : 'transparent' }}>
              <Ionicons name={m === 'bar' ? 'stats-chart' : 'pie-chart'} size={16} color={mode === m ? colors.text : colors.muted} />
            </PressScale>
          ))}
        </View>
      </View>

      {mode === 'pie' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
          <Donut parts={ORDER.map((v) => [count(v), colors.verdictSolid[v]] as [number, string])} total={total} track={colors.fill} label={`${Math.round((count('loved') / total) * 100)}%`} sub="loved" textColor={colors.text} subColor={colors.muted} />
          <View style={{ flex: 1, gap: 8 }}>
            {ORDER.map((v) => (
              <View key={v} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.verdictSolid[v] }} />
                <Text style={{ flex: 1, fontSize: 14, color: colors.text2 }}>{verdictLabel[v]}</Text>
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{count(v)}</Text>
                <Text style={{ width: 40, textAlign: 'right', fontSize: 13, color: colors.muted }}>{`${Math.round((count(v) / total) * 100)}%`}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : (
        <>
          <View accessibilityLabel={ORDER.map((v) => `${verdictLabel[v]} ${count(v)}`).join(', ')} style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.fill }}>
            {ORDER.map((v) => (count(v) ? <View key={v} style={{ flex: count(v), backgroundColor: colors.verdictSolid[v] }} /> : null))}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {ORDER.map((v) => (
              <View key={v} style={{ alignItems: 'center', flex: 1 }}>
                <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{count(v)}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.verdictSolid[v] }} />
                  <Text style={{ fontSize: 12, color: colors.muted }}>{verdictLabel[v]}</Text>
                </View>
              </View>
            ))}
          </View>
        </>
      )}

      {facts.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {facts.map(([big, small]) => (
            <View key={small} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.fill }}>
              <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{big}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>{small}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Ring chart: one arc per part, in order, with a label in the middle. */
function Donut({ parts, total, track, label, sub, textColor, subColor, size = 116, stroke = 16 }: { parts: [number, string][]; total: number; track: string; label: string; sub: string; textColor: string; subColor: string; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = parts.filter(([n]) => n > 0).length > 1 ? 2 : 0;
  // Where each arc starts: the sum of the arcs before it.
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((a, [n]) => a + (n / total) * c, 0));
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`${label} ${sub}`}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {parts.map(([n, color], i) => {
          if (!n) return null;
          const len = (n / total) * c;
          return <Circle key={i} cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeDasharray={`${Math.max(len - gap, 0.1)} ${c}`} strokeDashoffset={-starts[i]} />;
        })}
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: textColor }}>{label}</Text>
        <Text style={{ fontSize: 12, color: subColor }}>{sub}</Text>
      </View>
    </View>
  );
}

import { Text, View } from 'react-native';
import { doneAt, howLabel, type Category, type CheckIn, type Verdict } from '@/lib/types';
import { useTheme, verdictLabel } from '@/theme';

const ORDER: Verdict[] = ['loved', 'liked', 'timepass', 'skip'];
const NOUN: Record<Category, [string, string]> = {
  movie: ['movie watched', 'movies watched'],
  tv: ['show watched', 'shows watched'],
  book: ['book read', 'books read'],
  game: ['game played', 'games played'],
  place: ['place visited', 'places visited'],
  experience: ['place visited', 'places visited'],
};

function top(values: (string | undefined)[]): [string, number] | undefined {
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1])[0];
}

/** Totals for one category: how many, the verdict split, and a few highlights. */
export function HistoryStats({ rows, category }: { rows: CheckIn[]; category: Category }) {
  const { colors } = useTheme();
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
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={{ fontSize: 34, fontWeight: '800', color: colors.text }}>{total}</Text>
        <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text2 }}>{NOUN[category][total === 1 ? 0 : 1]}</Text>
      </View>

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

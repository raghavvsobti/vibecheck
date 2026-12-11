import { ScrollView } from 'react-native';
import { Text } from '@/components/Text';
import { PressScale } from './ui';
import type { Item } from '@/lib/types';
import { useTheme } from '@/theme';

/** Genres found in a set of items, most common first. */
export function genresOf(items: Item[], max = 12): string[] {
  const n = new Map<string, number>();
  for (const it of items) for (const g of it.genres ?? []) n.set(g, (n.get(g) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([g]) => g);
}

export const hasGenre = (it: Item, g: string | null) => !g || (it.genres ?? []).includes(g);

/** A small row of genre chips. Tap the active one again to clear it. Renders nothing when there are no genres. */
export function GenreChips({ genres, value, onChange }: { genres: string[]; value: string | null; onChange: (g: string | null) => void }) {
  const { colors } = useTheme();
  const list = value && !genres.includes(value) ? [value, ...genres] : genres;
  if (list.length === 0) return null;
  return (
    <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} accessibilityLabel="Genres">
      {list.map((g) => {
        const on = g === value;
        return (
          <PressScale
            key={g}
            haptic={false}
            onPress={() => onChange(on ? null : g)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${g} genre`}
            style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center', borderWidth: 1, borderColor: on ? colors.text : colors.sep, backgroundColor: on ? colors.text : 'transparent' }}
          >
            <Text style={{ fontSize: 13, fontWeight: '600', color: on ? colors.bg : colors.text2 }}>{g}</Text>
          </PressScale>
        );
      })}
    </ScrollView>
  );
}

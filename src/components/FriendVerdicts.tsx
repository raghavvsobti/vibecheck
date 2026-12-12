import { Text } from '@/components/Text';
import type { CheckIn, Verdict } from '@/lib/types';
import { useTheme, verdictSaid } from '@/theme';

const ORDER: Verdict[] = ['loved', 'liked', 'timepass', 'skip'];

/** "Aisha, Omar loved it · Sara says skip", in verdict colours. Nothing when no friend checked it in. */
export function FriendVerdicts({ picks }: { picks?: CheckIn[] }) {
  const { colors } = useTheme();
  if (!picks?.length) return null;
  const seen = new Set<string>();
  const latest = picks.filter((p) => (seen.has(p.user.id) ? false : (seen.add(p.user.id), true)));
  const parts = ORDER.map((v) => [v, latest.filter((p) => p.verdict === v).map((p) => p.user.displayName.split(' ')[0])] as const).filter(([, n]) => n.length);
  return (
    <Text numberOfLines={2} style={{ fontSize: 13, fontWeight: '600' }}>
      {parts.map(([v, names], i) => (
        <Text key={v}>
          {i ? <Text style={{ color: colors.muted }}>{'  ·  '}</Text> : null}
          <Text style={{ color: colors.verdictFg[v] }}>{`${names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ')} ${names.length > 1 ? verdictSaid[v].replace(/^says /, 'say ').replace(/^calls /, 'call ') : verdictSaid[v]}`}</Text>
        </Text>
      ))}
    </Text>
  );
}

/** Friends' check-ins grouped by item id. */
export function picksByItem(picks: CheckIn[] | undefined): Map<string, CheckIn[]> {
  const m = new Map<string, CheckIn[]>();
  for (const p of picks ?? []) m.set(p.item.id, [...(m.get(p.item.id) ?? []), p]);
  return m;
}

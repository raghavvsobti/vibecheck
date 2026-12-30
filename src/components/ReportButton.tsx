import Ionicons from '@expo/vector-icons/Ionicons';
import { PressScale } from '@/components/ui';
import { Text } from '@/components/Text';
import { useAuth } from '@/state/auth';
import { openReport, type ReportKind } from '@/lib/safety';
import { useTheme } from '@/theme';

export function ReportButton({ kind, id, owner, label = 'Report', compact = false, color }: { kind: ReportKind; id: string; owner?: string; label?: string; compact?: boolean; color?: string }) {
  const { profile, demo } = useAuth();
  const { colors } = useTheme();
  if (demo || owner === profile?.id) return null;
  const fg = color || colors.muted;
  return (
    <PressScale onPress={() => openReport(kind, id)} accessibilityRole="button" accessibilityLabel={label} style={{ minHeight: 40, minWidth: 40, paddingHorizontal: compact ? 8 : 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
      <Ionicons name="flag-outline" size={17} color={fg} />
      {!compact ? <Text style={{ fontSize: 12, fontWeight: '600', color: fg }}>{label}</Text> : null}
    </PressScale>
  );
}

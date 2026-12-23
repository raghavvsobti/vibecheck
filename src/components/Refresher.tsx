import { RefreshControl, type RefreshControlProps } from 'react-native';
import { useTheme } from '@/theme';

/** Pull to refresh. Pass it as `refreshControl` on any vertical list. `offset` is the height of a header floating over the list. */
export function Refresher({ offset = 0, ...props }: RefreshControlProps & { offset?: number }) {
  const { colors } = useTheme();
  return <RefreshControl progressViewOffset={offset} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.card} {...props} />;
}

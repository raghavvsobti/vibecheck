import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Tick } from '@/lib/chatLive';
import { useTheme } from '@/theme';

const NAME = { sending: 'time-outline', waiting: 'time-outline', failed: 'alert-circle', sent: 'checkmark', delivered: 'checkmark-done', read: 'checkmark-done' } as const;
export const tickWords: Record<Tick, string> = { sending: 'Sending', waiting: 'Waiting for a signal', failed: 'Not sent', sent: 'Sent', delivered: 'Delivered', read: 'Read' };

const bright = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 140;
};
/** A blue for "read" you see on this background. */
export const readBlue = (background: string) => (bright(background) ? '#0B57D0' : '#6FD3FF');

/** Clock, one tick, two ticks, two blue ticks. */
export function Ticks({ tick, on, color, size = 16 }: { tick: Tick; on: string; color: string; size?: number }) {
  const { isDark } = useTheme();
  // A send normally takes well under a second. A clock that flashes by only looks slow, so it waits a moment.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (tick !== 'sending') return;
    const t = setTimeout(() => setSlow(true), 1200);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [tick]);
  if (tick === 'sending' && !slow) return <View accessibilityLabel={tickWords.sending} style={{ width: size, height: size }} />;
  return <Ionicons name={NAME[tick]} size={size} accessibilityLabel={tickWords[tick]} color={tick === 'read' ? readBlue(on) : tick === 'failed' ? (isDark ? '#FF6961' : '#D70015') : color} />;
}

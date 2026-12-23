import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View, type RefreshControlProps } from 'react-native';
import { useTheme } from '@/theme';

const GO = 70;
const MAX = 110;

/**
 * Pull to refresh for the website. React Native's own control does nothing in a browser.
 * The list arrives as `children`. A pull only counts when it starts with every list under the finger at its top.
 */
export function Refresher({ offset = 0, refreshing, onRefresh, children, style }: RefreshControlProps & { offset?: number }) {
  const { colors } = useTheme();
  const box = useRef<React.ComponentRef<typeof View>>(null);
  const [pull, setPull] = useState(0);
  const latest = useRef({ refreshing, onRefresh });
  useEffect(() => {
    latest.current = { refreshing, onRefresh };
  });

  useEffect(() => {
    const el = box.current as unknown as HTMLElement | null;
    if (!el) return;
    let x = 0;
    let y = 0;
    let far = 0;
    let state: 'off' | 'maybe' | 'pulling' = 'off';
    const atTop = (t: EventTarget | null) => {
      for (let n = t as HTMLElement | null; n && n !== el; n = n.parentElement) if (n.scrollTop > 0) return false;
      return true;
    };
    const start = (e: TouchEvent) => {
      state = e.touches.length === 1 && !latest.current.refreshing && atTop(e.target) ? 'maybe' : 'off';
      x = e.touches[0].clientX;
      y = e.touches[0].clientY;
      far = 0;
    };
    const move = (e: TouchEvent) => {
      if (state === 'off') return;
      const dy = e.touches[0].clientY - y;
      const dx = Math.abs(e.touches[0].clientX - x);
      if (state === 'maybe') {
        if (dy < -4 || dx > 10) state = 'off';
        else if (dy > 10 && dy > dx * 1.5) state = 'pulling';
        if (state !== 'pulling') return;
      }
      e.preventDefault();
      far = Math.max(0, Math.min(MAX, (dy - 10) * 0.5));
      setPull(far);
    };
    const end = () => {
      if (state === 'pulling' && far >= GO) latest.current.onRefresh?.();
      state = 'off';
      setPull(0);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, []);

  const show = refreshing ? GO : pull;
  return (
    <View ref={box} style={[{ flexGrow: 1, flexShrink: 1, minHeight: 0 }, style]}>
      {children}
      {show > 0 ? (
        <View pointerEvents="none" accessibilityLabel={refreshing ? 'Refreshing' : undefined} style={{ position: 'absolute', top: offset - 44 + show, left: 0, right: 0, alignItems: 'center' }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.sep }}>
            {refreshing ? <ActivityIndicator size="small" color={colors.accent} /> : <Ionicons name="arrow-down" size={20} color={pull >= GO ? colors.accent : colors.muted} style={{ transform: [{ rotate: pull >= GO ? '180deg' : '0deg' }] }} />}
          </View>
        </View>
      ) : null}
    </View>
  );
}

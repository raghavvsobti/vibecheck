import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, ScrollView, View, type ScrollViewInstance } from 'react-native';

/**
 * Pages you swipe through sideways, following the finger and snapping to each page,
 * the way Instagram's and Netflix's tabs move. Tapping a tab elsewhere moves it too.
 * Only the current page and its neighbours render, so long lists stay fast; the rest show `placeholder`.
 */
export function SwipePager({ count, index, onIndexChange, renderPage, placeholder = null }: { count: number; index: number; onIndexChange: (i: number) => void; renderPage: (i: number) => ReactNode; placeholder?: ReactNode }) {
  const ref = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = useRef(index);

  // Follow taps on the tabs.
  useEffect(() => {
    if (!width || shown.current === index) return;
    shown.current = index;
    ref.current?.scrollTo({ x: index * width, animated: true });
  }, [index, width]);

  const onScroll = (x: number) => {
    if (settle.current) clearTimeout(settle.current);
    // A scroll has ended when no new position arrives for a moment (works on every platform).
    settle.current = setTimeout(() => {
      const i = Math.max(0, Math.min(count - 1, Math.round(x / width)));
      if (i !== shown.current) {
        shown.current = i;
        if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
        onIndexChange(i);
      }
    }, 90);
  };

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <ScrollView
          ref={ref}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          contentOffset={{ x: index * width, y: 0 }}
          onScroll={(e) => onScroll(e.nativeEvent.contentOffset.x)}
          nestedScrollEnabled
          style={{ marginHorizontal: 0 }}
        >
          {Array.from({ length: count }, (_, i) => (
            <View key={i} style={{ width, alignSelf: 'flex-start' }}>
              {Math.abs(i - index) <= 1 ? renderPage(i) : placeholder}
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

/** Small Nextflix mark: a red speech bubble with a play sign, over a darker one. */
export function AppMark({ size = 34 }: { size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <Ionicons name="chatbubble" size={size * 0.78} color="#7A0A12" style={{ position: 'absolute', right: -2, top: -1 }} />
      <Ionicons name="chatbubble" size={size * 0.86} color="#E50914" style={{ position: 'absolute', left: 0, bottom: 0, transform: [{ scaleX: -1 }] }} />
      <Ionicons name="play" size={size * 0.34} color="#141414" style={{ position: 'absolute', left: size * 0.27, top: size * 0.33 }} />
    </View>
  );
}

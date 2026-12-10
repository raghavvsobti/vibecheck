import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

/** The VibeCheck mark: a lime tile with a bold check and a pink dot. */
export function AppMark({ size = 34 }: { size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: '#C8FF3E', alignItems: 'center', justifyContent: 'center', shadowColor: '#C8FF3E', shadowOpacity: 0.6, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } }}>
      <Ionicons name="checkmark-sharp" size={size * 0.72} color="#0C0A12" />
      <View style={{ position: 'absolute', right: -size * 0.08, top: -size * 0.08, width: size * 0.3, height: size * 0.3, borderRadius: size * 0.15, backgroundColor: '#FF3D8B', borderWidth: 2, borderColor: '#0C0A12' }} />
    </View>
  );
}

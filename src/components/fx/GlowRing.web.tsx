import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme';

type Props = { value: number; size?: number; stroke?: number; colors?: string[]; delay?: number; children?: ReactNode };

/** Web stand-in for the Skia ring: a plain coloured circle. */
export function GlowRing({ value, size = 96, stroke = 9, children }: Props) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: stroke, borderColor: value > 0 ? colors.glow[0] : colors.fill, alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </View>
  );
}

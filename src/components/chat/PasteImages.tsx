import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';

export type PastedImage = { uri: string; width: number; height: number };
/** Only Android needs help here. The website listens for paste by itself (see Composer). */
export function PasteImages({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle>; onImage: (i: PastedImage) => void }) {
  return <View style={style}>{children}</View>;
}

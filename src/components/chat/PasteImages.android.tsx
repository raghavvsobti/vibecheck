import { requireNativeView } from 'expo';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

export type PastedImage = { uri: string; width: number; height: number };
const Native = requireNativeView<{ style?: StyleProp<ViewStyle>; children: ReactNode; onPasteImage: (e: { nativeEvent: PastedImage }) => void }>('PasteImages');

/** A text field in here takes pictures from the keyboard and the clipboard. */
export function PasteImages({ children, style, onImage }: { children: ReactNode; style?: StyleProp<ViewStyle>; onImage: (i: PastedImage) => void }) {
  return (
    <Native style={style} onPasteImage={(e) => onImage(e.nativeEvent)}>
      {children}
    </Native>
  );
}

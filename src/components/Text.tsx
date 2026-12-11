import { createContext, useContext, type ComponentProps } from 'react';
import { Text as RNText, TextInput as RNTextInput, StyleSheet, type TextStyle } from 'react-native';

type TextProps = ComponentProps<typeof RNText>;
type TextInputProps = ComponentProps<typeof RNTextInput>;

/** True inside another Text, where a child with no weight of its own should inherit the parent's face. */
const Inside = createContext(false);

/**
 * Picks the body font file for a weight. Custom fonts carry their weight in the family name,
 * so fontWeight goes back to normal. Otherwise Android smears a fake bold on top.
 */
function face(style: TextProps['style'], nested: boolean): TextStyle | null {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (flat.fontFamily) return null;
  const w = flat.fontWeight;
  if (nested && w == null) return null;
  const n = w === 'bold' ? 700 : w == null || w === 'normal' ? 400 : Number(w);
  return { fontFamily: n >= 700 ? 'BodyBold' : n >= 600 ? 'BodySemi' : n >= 500 ? 'BodyMedium' : 'Body', fontWeight: 'normal' };
}

/** App text. Same as the React Native one, set in the body typeface. */
export function Text({ style, ...rest }: TextProps) {
  const nested = useContext(Inside);
  const f = face(style, nested);
  const node = <RNText {...rest} style={f ? [style, f] : style} />;
  return nested ? node : <Inside.Provider value>{node}</Inside.Provider>;
}

/** App text field, set in the body typeface. */
export function TextInput({ style, ...rest }: TextInputProps) {
  const f = face(style, false);
  return <RNTextInput {...rest} style={f ? [style, f] : style} />;
}

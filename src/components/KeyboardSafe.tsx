import { useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, type KeyboardAvoidingViewProps } from 'react-native';

/**
 * Lifts its content above the keyboard on iPhone and Android.
 * Expo apps draw edge to edge, so Android no longer resizes the window for the keyboard.
 * Both platforms need `padding`. On the web the keyboard never covers the page, so this is a plain view there.
 * Give it your own `style` (usually `{ flex: 1 }`).
 */
export function KeyboardSafe(props: Omit<KeyboardAvoidingViewProps, 'behavior'>) {
  return <KeyboardAvoidingView behavior="padding" {...props} />;
}

/** True while the keyboard is up. Bars pinned to the bottom use it to drop the home-bar gap, which the keyboard already covers. */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

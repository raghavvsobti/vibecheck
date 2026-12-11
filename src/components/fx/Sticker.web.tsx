import { Text, View } from 'react-native';
import { stickerTilt, stickerWords } from './shapes';
import { display, ink, onVerdict, useTheme, type Verdict } from '@/theme';

type Props = { verdict: Verdict; size?: number; shine?: boolean; dim?: boolean };

/** Web stand-in for the Skia sticker: simple shapes with the same colours and tilt. */
export function Sticker({ verdict, size = 84, dim = false }: Props) {
  const { colors } = useTheme();
  const [top, bottom] = stickerWords[verdict];
  const fs = size * (verdict === 'skip' ? 0.25 : 0.2);
  const ticket = verdict === 'timepass';
  return (
    <View style={{ width: size, height: ticket ? size * 0.64 : size, marginVertical: ticket ? size * 0.18 : 0, borderRadius: ticket ? size * 0.12 : verdict === 'skip' ? size * 0.28 : size / 2, backgroundColor: colors.verdictSolid[verdict], borderWidth: Math.max(3, size * 0.05), borderColor: ink.chalk, alignItems: 'center', justifyContent: 'center', opacity: dim ? 0.45 : 1, transform: [{ rotate: `${stickerTilt[verdict]}deg` }], boxShadow: '3px 4px 0 rgba(0,0,0,0.4)' }}>
      <Text style={{ ...display, fontSize: fs, lineHeight: fs * 0.98, textAlign: 'center', color: onVerdict[verdict] }}>{bottom ? `${top}\n${bottom}` : top}</Text>
    </View>
  );
}

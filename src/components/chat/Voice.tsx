import Ionicons from '@expo/vector-icons/Ionicons';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState, type RecordingOptions } from 'expo-audio';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { PressScale } from '@/components/ui';
import { tell } from '@/lib/dialog';
import type { Media } from '@/lib/types';
import { useTheme } from '@/theme';
import { mmss } from './format';

// Browsers differ. mp4 plays everywhere, so use it where the browser records it.
const webType = () => {
  const can = (t: string) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t);
  return ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(can) ?? 'audio/webm';
};
const options = (): RecordingOptions => ({
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 48000,
  web: { mimeType: webType(), bitsPerSecond: 48000 },
});
/** Longest voice message: 10 minutes. */
const MAX = 10 * 60_000;

export async function mayRecord(): Promise<boolean> {
  const p = await AudioModule.requestRecordingPermissionsAsync().catch(() => null);
  if (p?.granted) return true;
  tell('The microphone is off', Platform.OS === 'web' ? 'Allow the microphone for this site in your browser, then try again.' : 'Allow the microphone for VibeCheck in your phone settings, then try again.');
  return false;
}

/** Records from the moment it shows. Bin, timer, send. */
export function VoiceRecorder({ onDone, onCancel }: { onDone: (m: Media & { mimeType: string }) => void; onCancel: () => void }) {
  const { colors } = useTheme();
  const [opts] = useState(options);
  const recorder = useAudioRecorder(opts);
  const state = useAudioRecorderState(recorder, 200);
  const began = useRef(0);
  const over = useRef(false);
  const [ready, setReady] = useState(false);
  const blink = useSharedValue(1);
  const dot = useAnimatedStyle(() => ({ opacity: blink.value }));

  useEffect(() => {
    blink.set(withRepeat(withTiming(0.2, { duration: 700 }), -1, true));
    let gone = false;
    (async () => {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (gone) return;
      recorder.record();
      began.current = Date.now();
      setReady(true);
    })().catch(() => {
      tell('Recording did not start', 'Another app may be using the microphone. Try again.');
      onCancel();
    });
    return () => {
      gone = true;
      if (!over.current) recorder.stop().catch(() => {});
      setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    };
    // Once, for this recording.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = async (send: boolean) => {
    if (over.current || !ready) return send ? undefined : onCancel();
    over.current = true;
    const ms = Date.now() - began.current;
    await recorder.stop().catch(() => {});
    // The server gets the plain type. A tap by mistake sends nothing.
    if (send && ms > 700 && recorder.uri) onDone({ kind: 'audio', url: recorder.uri, ms: Math.min(ms, MAX), mimeType: Platform.OS === 'web' ? opts.web!.mimeType!.split(';')[0] : 'audio/mp4' });
    else onCancel();
  };
  const ms = state.durationMillis || 0;
  useEffect(() => {
    if (ms >= MAX) finish(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms >= MAX]);

  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <PressScale onPress={() => finish(false)} accessibilityRole="button" accessibilityLabel="Throw this recording away" style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card }}>
        <Ionicons name="trash-outline" size={21} color={colors.text} />
      </PressScale>
      <View accessibilityLabel={`Recording, ${mmss(ms)}`} style={{ flex: 1, height: 44, borderRadius: 22, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
        <Animated.View style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#FF3B30' }, dot]} />
        <Text style={{ fontSize: 16, color: colors.text, fontVariant: ['tabular-nums'] }}>{mmss(ms)}</Text>
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: colors.muted, textAlign: 'right' }}>Recording</Text>
      </View>
      <PressScale onPress={() => finish(true)} accessibilityRole="button" accessibilityLabel="Send voice message" style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
        <Ionicons name="arrow-up" size={22} color={colors.onAccent} />
      </PressScale>
    </View>
  );
}

/** Only one voice message plays at a time. */
let quiet: (() => void) | null = null;
const SPEEDS = [1, 1.5, 2];

export function VoiceNote({ media, color, track, meta }: { media: Media; color: string; track: string; meta?: ReactNode }) {
  const [on, setOn] = useState(false);
  // A chat full of voice messages keeps no players open until you tap one.
  return on && media.url ? <Player media={media} url={media.url} color={color} track={track} meta={meta} /> : <Bar playing={false} at={0} ms={media.ms ?? 0} color={color} track={track} meta={meta} onPress={() => media.url && setOn(true)} />;
}

function Player({ media, url, color, track, meta }: { media: Media; url: string; color: string; track: string; meta?: ReactNode }) {
  // The link to the file changes every day. Keep the one this started with.
  const [src] = useState(url);
  const player = useAudioPlayer(src, { updateInterval: 100 });
  const s = useAudioPlayerStatus(player);
  const [speed, setSpeed] = useState(0);
  const total = s.duration && Number.isFinite(s.duration) ? s.duration * 1000 : (media.ms ?? 0);
  const play = () => {
    quiet?.();
    quiet = () => player.pause();
    player.play();
  };
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
    play();
    // Starts right after your tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!s.didJustFinish) return;
    player.pause();
    player.seekTo(0).catch(() => {});
  }, [s.didJustFinish, player]);
  return (
    <Bar
      playing={s.playing}
      at={s.currentTime * 1000}
      ms={total}
      color={color}
      track={track}
      meta={meta}
      onPress={() => (s.playing ? player.pause() : play())}
      onSeek={(f) => player.seekTo((f * total) / 1000).catch(() => {})}
      speed={SPEEDS[speed]}
      onSpeed={() => {
        const n = (speed + 1) % SPEEDS.length;
        setSpeed(n);
        player.setPlaybackRate(SPEEDS[n]);
      }}
    />
  );
}

function Bar({ playing, at, ms, color, track, meta, onPress, onSeek, speed, onSpeed }: { playing: boolean; at: number; ms: number; color: string; track: string; meta?: ReactNode; onPress: () => void; onSeek?: (f: number) => void; speed?: number; onSpeed?: () => void }) {
  const [w, setW] = useState(1);
  const f = ms ? Math.min(1, at / ms) : 0;
  return (
    <View style={{ width: 232 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : `Play voice message, ${mmss(ms)}`} hitSlop={4} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={playing ? 'pause' : 'play'} size={26} color={color} />
        </PressScale>
        <View onLayout={(e) => setW(e.nativeEvent.layout.width)} onStartShouldSetResponder={() => !!onSeek} onResponderRelease={(e: GestureResponderEvent) => onSeek?.(Math.max(0, Math.min(1, e.nativeEvent.locationX / w)))} style={{ flex: 1, height: 32, justifyContent: 'center' }}>
          <View pointerEvents="none" style={{ height: 4, borderRadius: 2, backgroundColor: track }}>
            <View style={{ width: `${f * 100}%`, height: 4, borderRadius: 2, backgroundColor: color }} />
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', left: Math.max(0, f * w - 6), width: 12, height: 12, borderRadius: 6, backgroundColor: color }} />
        </View>
        {onSpeed ? (
          <PressScale onPress={onSpeed} accessibilityRole="button" accessibilityLabel={`Speed ${speed} times`} hitSlop={6} style={{ width: 40, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: track }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color }}>{`${speed}x`}</Text>
          </PressScale>
        ) : (
          <Ionicons name="mic" size={20} color={color} style={{ opacity: 0.7, width: 40, textAlign: 'center' }} />
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 48, paddingRight: 6, marginTop: -4 }}>
        <Text style={{ fontSize: 12, color, opacity: 0.8, fontVariant: ['tabular-nums'] }}>{mmss(at > 0 ? at : ms)}</Text>
        {meta}
      </View>
    </View>
  );
}

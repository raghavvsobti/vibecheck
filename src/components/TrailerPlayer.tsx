import Constants from 'expo-constants';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

// YouTube refuses embeds that send no referrer ("Error 153"). Load the player inside a page
// with an app origin so the iframe request carries one.
const origin = `https://${Constants.expoConfig?.ios?.bundleIdentifier ?? 'com.raghavvsobti.vibecheck'}`;

const esc = (s: string) => s.replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c] ?? c);

/** Plays a YouTube trailer (TMDB) or a direct video file. */
export function TrailerPlayer({ youtube, url }: { youtube?: string; url?: string }) {
  const src = `https://www.youtube.com/embed/${encodeURIComponent(youtube ?? '')}?playsinline=1&autoplay=1&rel=0&origin=${encodeURIComponent(origin)}`;
  const body = youtube
    ? `<iframe src="${src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`
    : `<video src="${esc(url ?? '')}" controls autoplay playsinline></video>`;
  const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body{margin:0;height:100%;background:#000}iframe,video{border:0;width:100%;height:100%}</style></head><body>${body}</body></html>`;
  return (
    <View style={{ height: 200, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' }}>
      <WebView
        source={{ html, baseUrl: origin }}
        originWhitelist={['*']}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        style={{ backgroundColor: '#000' }}
      />
    </View>
  );
}

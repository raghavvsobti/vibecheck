import { View } from 'react-native';
import { WebView } from 'react-native-webview';

export function TrailerPlayer({ videoKey }: { videoKey: string }) {
  return (
    <View style={{ height: 200, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' }}>
      <WebView
        source={{ uri: `https://www.youtube.com/embed/${videoKey}?playsinline=1&autoplay=1&rel=0` }}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        style={{ backgroundColor: '#000' }}
      />
    </View>
  );
}

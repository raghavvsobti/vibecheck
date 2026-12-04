import { View } from 'react-native';

export function TrailerPlayer({ youtube, url }: { youtube?: string; url?: string }) {
  return (
    <View style={{ height: 200, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' }}>
      {youtube ? (
        <iframe
          title="Trailer"
          src={`https://www.youtube.com/embed/${encodeURIComponent(youtube)}?autoplay=1&rel=0`}
          style={{ border: 0, width: '100%', height: '100%' }}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <video src={url} controls autoPlay playsInline style={{ width: '100%', height: '100%' }} />
      )}
    </View>
  );
}

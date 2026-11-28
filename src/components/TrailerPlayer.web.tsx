import { View } from 'react-native';

export function TrailerPlayer({ videoKey }: { videoKey: string }) {
  return (
    <View style={{ height: 200, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' }}>
      <iframe
        title="Trailer"
        src={`https://www.youtube.com/embed/${videoKey}?autoplay=1&rel=0`}
        style={{ border: 0, width: '100%', height: '100%' }}
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    </View>
  );
}

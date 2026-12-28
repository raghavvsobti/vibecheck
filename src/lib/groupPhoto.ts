import * as ImagePicker from 'expo-image-picker';
import { shrinkPhoto } from './photo';

/** A square picture from the gallery, small enough for a face-sized circle and a full-screen look. */
export async function pickGroupPhoto(): Promise<{ uri: string; mimeType: string } | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [1, 1], quality: 1 });
  return res.canceled ? null : shrinkPhoto(res.assets[0], 640);
}

import { Image } from 'expo-image';
import { View } from 'react-native';
import { Avatar } from './ui';
import { avatarColor, initials } from '@/lib/format';
import type { Chat } from '@/lib/types';
import { useTheme } from '@/theme';

/** A chat's name: the group name, or the people in it. */
export function chatTitle(c: Pick<Chat, 'isGroup' | 'name' | 'members'>): string {
  if (c.isGroup && c.name) return c.name;
  if (!c.members.length) return 'Just you';
  const n = c.members.map((m) => (c.isGroup ? m.displayName.split(' ')[0] : m.displayName));
  return n.length <= 3 ? n.join(', ') : `${n.slice(0, 2).join(', ')} and ${n.length - 2} more`;
}

/** One face for a direct chat. Two overlapped faces for a group. */
export function ChatAvatar({ chat, size = 52 }: { chat: Pick<Chat, 'isGroup' | 'members' | 'photo'>; size?: number }) {
  const { colors } = useTheme();
  const [a, b] = chat.members;
  if (chat.isGroup && chat.photo?.url) return <Image source={{ uri: chat.photo.url, cacheKey: chat.photo.path }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.fill }} contentFit="cover" cachePolicy="memory-disk" />;
  if (!chat.isGroup || !b) {
    return <Avatar initials={initials(a?.displayName ?? '?')} color={avatarColor(a?.id ?? 'x')} uri={a?.avatarUrl} size={size} />;
  }
  const s = Math.round(size * 0.68);
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', right: 0, top: 0 }}>
        <Avatar initials={initials(b.displayName)} color={avatarColor(b.id)} uri={b.avatarUrl} size={s} />
      </View>
      <View style={{ position: 'absolute', left: 0, bottom: 0, borderRadius: s / 2 + 2, borderWidth: 2, borderColor: colors.bg }}>
        <Avatar initials={initials(a.displayName)} color={avatarColor(a.id)} uri={a.avatarUrl} size={s} />
      </View>
    </View>
  );
}

import { useQueryClient } from '@tanstack/react-query';
import type { ComponentType, ReactNode } from 'react';
import { Toggle } from '@/components/Toggle';
import { useChatPrivacy } from '@/hooks/data';
import { blueTicks } from '@/lib/chatLive';
import { tell } from '@/lib/dialog';
import { repo } from '@/lib/repo';
import type { ChatPrivacy } from '@/lib/types';
import { useTheme } from '@/theme';

/** Settings: who sees when you are here, and whether you read. */
export function ChatPrivacyRows({ Row }: { Row: ComponentType<{ label: string; detail?: string; right?: ReactNode }> }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const { data } = useChatPrivacy();
  const set = async (p: ChatPrivacy) => {
    qc.setQueryData(['chat-privacy'], p);
    blueTicks(p.read);
    try {
      await repo.saveChatPrivacy(p);
      qc.invalidateQueries({ queryKey: ['seen'] });
      qc.invalidateQueries({ queryKey: ['chats'] });
    } catch {
      qc.invalidateQueries({ queryKey: ['chat-privacy'] });
      tell('Not saved', 'Check your connection and try again.');
    }
  };
  if (!data) return null;
  return (
    <>
      <Row label="Online and last seen" detail={data.lastSeen ? 'Friends see when you are here.' : 'Hidden. You do not see theirs either.'} right={<Toggle value={data.lastSeen} onValueChange={(v) => set({ ...data, lastSeen: v })} trackColor={{ true: colors.accent }} />} />
      <Row label="Read receipts" detail={data.read ? 'Friends get blue ticks when you read.' : 'Friends only see that messages arrived. You do not see blue ticks either.'} right={<Toggle value={data.read} onValueChange={(v) => set({ ...data, read: v })} trackColor={{ true: colors.accent }} />} />
    </>
  );
}

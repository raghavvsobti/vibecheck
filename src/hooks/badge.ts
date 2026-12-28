import { useActivity, useFriendBirthdays, useParties, useWatchPrompts } from './data';
import { useAuth } from '@/state/auth';
import { useActivitySeen } from '@/lib/activitySeen';
import { upcoming } from '@/lib/birthdays';

/** New things in Activity: watch prompts, friend requests, today's birthdays, and picks and check-ins since you last looked. */
export function useActivityBadge(): number {
  const prompts = useWatchPrompts().data?.length ?? 0;
  const seen = useActivitySeen(useAuth().profile?.id);
  const events = useActivity().data ?? [];
  const requests = events.filter((e) => e.type === 'request').length;
  const fresh = seen === null ? 0 : events.filter((e) => e.type !== 'request' && Date.parse(e.createdAt) > seen).length;
  const birthdays = upcoming(useFriendBirthdays().data ?? [], 0).length;
  const invites = useParties().data?.filter((p) => p.me === 'invited').length ?? 0;
  return prompts + fresh + requests + birthdays + invites;
}

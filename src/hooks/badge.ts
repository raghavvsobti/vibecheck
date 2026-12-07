import { useActivity, useFriendBirthdays, useParties, useWatchPrompts } from './data';
import { upcoming } from '@/lib/birthdays';

/** New things in Activity: watch prompts, friend requests and today's birthdays. */
export function useActivityBadge(): number {
  const prompts = useWatchPrompts().data?.length ?? 0;
  const requests = useActivity().data?.filter((e) => e.type === 'request').length ?? 0;
  const birthdays = upcoming(useFriendBirthdays().data ?? [], 0).length;
  const invites = useParties().data?.filter((p) => p.me === 'invited').length ?? 0;
  return prompts + requests + birthdays + invites;
}

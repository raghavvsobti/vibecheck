import { useActivity, useFriendBirthdays, useWatchPrompts } from './data';
import { upcoming } from '@/lib/birthdays';

/** New things in Activity: watch prompts, friend requests and today's birthdays. */
export function useActivityBadge(): number {
  const prompts = useWatchPrompts().data?.length ?? 0;
  const requests = useActivity().data?.filter((e) => e.type === 'request').length ?? 0;
  const birthdays = upcoming(useFriendBirthdays().data ?? [], 0).length;
  return prompts + requests + birthdays;
}

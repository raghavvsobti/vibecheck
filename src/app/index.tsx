import { Redirect } from 'expo-router';

// TODO: check the Supabase session here and send signed-in users to the feed.
export default function Index() {
  return <Redirect href="/sign-in" />;
}

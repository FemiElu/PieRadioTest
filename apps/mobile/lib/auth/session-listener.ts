import type {
  AuthChangeEvent,
  Session,
  SupabaseClient,
} from "@supabase/supabase-js";

// Intentionally never return a subscriber's Promise to the SDK. Notifications
// can run under its session lock; profile/network work belongs in React effects.
export function listenForSession(
  auth: Pick<SupabaseClient["auth"], "onAuthStateChange">,
  onSession: (session: Session | null, event: AuthChangeEvent) => void,
) {
  const {
    data: { subscription },
  } = auth.onAuthStateChange((event, session) => {
    onSession(session, event);
  });
  return () => subscription.unsubscribe();
}

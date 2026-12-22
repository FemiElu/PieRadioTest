import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { supabase } from "@/lib/supabase";

export function useAuthRefresh() {
  useEffect(() => {
    if (Platform.OS === "web") return;
    let mounted = true;
    let active = AppState.currentState === "active";
    const update = (state: string) => {
      active = state === "active";
      if (!active) {
        void supabase.auth.stopAutoRefresh().catch(() => undefined);
        return;
      }
      void supabase.auth
        .startAutoRefresh()
        .then(() => {
          if (!mounted || !active) return supabase.auth.stopAutoRefresh();
        })
        .catch(() => undefined);
    };
    update(AppState.currentState);
    const subscription = AppState.addEventListener("change", update);
    return () => {
      mounted = false;
      subscription.remove();
      void supabase.auth.stopAutoRefresh().catch(() => undefined);
    };
  }, []);
}

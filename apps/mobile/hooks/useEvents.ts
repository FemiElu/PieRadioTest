import { useEffect, useState } from "react";
import { usePublicResource } from "./usePublicResource";
import { fetchEvents, isEvents } from "@/lib/data/content";

export function useEvents(category: string, search: string) {
  const [debouncedSearch, setSearch] = useState(search.trim());
  useEffect(() => {
    const timer = setTimeout(
      () => setSearch(search.trim()),
      search.trim() ? 350 : 0,
    );
    return () => clearTimeout(timer);
  }, [search]);
  const resource = usePublicResource({
    key: `events:${JSON.stringify([category, debouncedSearch])}`,
    operation: "events",
    load: (signal) => fetchEvents(category, debouncedSearch, signal),
    validate: isEvents,
    persist: !debouncedSearch,
  });
  const events = resource.data ?? [];
  return {
    ...resource,
    events,
    featuredEvents: events.filter((event) => event.is_featured),
  };
}

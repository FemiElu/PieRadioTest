import { usePublicResource } from "./usePublicResource";
import { fetchPresenters, isPresenters } from "@/lib/data/content";

export function usePresenters() {
  const resource = usePublicResource({
    key: "presenters:all",
    operation: "presenters",
    load: fetchPresenters,
    validate: isPresenters,
    ttl: 30 * 60_000,
  });
  return { ...resource, presenters: resource.data ?? [] };
}

import { supabase } from "@/lib/supabase";
import { usePublicResource } from "./usePublicResource";
import { unwrapRead } from "@/lib/data/request";

export interface CurrentShow {
  id: string;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
  is_live: boolean;
  image_url: string | null;
  presenter_name: string | null;
}
const valid = (value: unknown): value is CurrentShow | null => {
  if (value === null) return true;
  const show = value as CurrentShow;
  return (
    !!show &&
    typeof show.id === "string" &&
    typeof show.title === "string" &&
    Number.isFinite(Date.parse(show.start_time)) &&
    Number.isFinite(Date.parse(show.end_time))
  );
};
async function fetchCurrent(signal: AbortSignal): Promise<CurrentShow | null> {
  const now = new Date().toISOString();
  const result = await supabase
    .from("schedules")
    .select(
      "id,title,description,start_time,end_time,is_live,image_url,presenter:presenter_id(full_name,username)",
    )
    .lte("start_time", now)
    .gt("end_time", now)
    .order("start_time", { ascending: false })
    .limit(1)
    .abortSignal(signal);
  const show = unwrapRead(result, "the current show")?.[0];
  return show
    ? {
        id: show.id,
        title: show.title,
        description: show.description,
        start_time: show.start_time,
        end_time: show.end_time,
        is_live: !!show.is_live,
        image_url: show.image_url,
        presenter_name:
          show.presenter?.full_name || show.presenter?.username || null,
      }
    : null;
}
export function useCurrentShow() {
  const resource = usePublicResource({
    key: "schedule:current",
    operation: "schedule",
    load: fetchCurrent,
    validate: valid,
    ttl: 30_000,
    refreshMs: 60_000,
    persist: false,
  });
  const show = resource.data;
  // A cached show must stop appearing live at its actual end, even offline.
  const now = Date.now();
  const currentShow =
    show &&
    Date.parse(show.start_time) <= now &&
    Date.parse(show.end_time) > now
      ? show
      : null;
  return { currentShow, loading: resource.loading };
}

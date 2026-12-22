import { usePublicResource } from "./usePublicResource";
import { fetchScheduleDay, isSchedule, scheduleDay } from "@/lib/data/content";
export type { ScheduleItem } from "@/lib/data/content";

export function useSchedule(date: Date) {
  const day = scheduleDay(date);
  const resource = usePublicResource({
    key: `schedule:${day.start}`,
    operation: "schedule",
    load: (signal) => fetchScheduleDay(day, signal),
    validate: isSchedule,
    ttl: 60_000,
  });
  return { ...resource, schedule: resource.data ?? [] };
}

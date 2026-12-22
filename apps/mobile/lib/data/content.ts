import { supabase } from "@/lib/supabase";
import type { Event } from "@/lib/events/types";
import { unwrapRead } from "./request";

export interface ScheduleItem {
  id: string;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
  image_url: string | null;
  presenter_id: string | null;
  is_live: boolean;
  presenter?: {
    id?: string;
    full_name?: string | null;
    username?: string | null;
    slug?: string | null;
    avatar_url?: string | null;
  } | null;
}
export interface PublicPresenter {
  id: string;
  full_name: string | null;
  username: string | null;
  slug: string | null;
  avatar_url: string | null;
  bio: string | null;
  is_live: boolean | null;
  presenter_meta:
    | { category: string | null }
    | { category: string | null }[]
    | null;
}
const isRows = (value: unknown): value is Record<string, unknown>[] =>
  Array.isArray(value) &&
  value.every(
    (row) => row && typeof row === "object" && typeof row.id === "string",
  );
const validDate = (value: unknown) =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
export const isSchedule = (value: unknown): value is ScheduleItem[] =>
  isRows(value) &&
  value.every(
    (row) =>
      typeof row.title === "string" &&
      validDate(row.start_time) &&
      validDate(row.end_time) &&
      typeof row.is_live === "boolean",
  );
export const isPresenters = (value: unknown): value is PublicPresenter[] =>
  isRows(value) &&
  value.every(
    (row) =>
      (row.full_name === null || typeof row.full_name === "string") &&
      (row.username === null || typeof row.username === "string"),
  );
export const isEvents = (value: unknown): value is Event[] =>
  isRows(value) &&
  value.every(
    (row) =>
      typeof row.title === "string" &&
      validDate(row.start_time) &&
      (row.end_time === null || validDate(row.end_time)) &&
      typeof row.price_min === "number" &&
      typeof row.currency === "string",
  );

export function scheduleDay(date: Date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return { start: start.toISOString(), end: end.toISOString() };
}
export async function fetchScheduleDay(
  day: { start: string; end: string },
  signal: AbortSignal,
): Promise<ScheduleItem[]> {
  const result = await supabase
    .from("schedules")
    .select(
      "id,title,description,start_time,end_time,image_url,presenter_id,is_live,presenter:presenter_id(id,full_name,username,slug,avatar_url)",
    )
    .lt("start_time", day.end)
    .gt("end_time", day.start)
    .order("start_time", { ascending: true })
    .abortSignal(signal);
  return (unwrapRead(result, "the schedule") ?? []).map((row) => ({
    ...row,
    is_live: !!row.is_live,
  }));
}
export async function fetchPresenters(
  signal: AbortSignal,
): Promise<PublicPresenter[]> {
  const result = await supabase
    .from("profiles")
    .select(
      "id,full_name,username,slug,avatar_url,bio,is_live,presenter_meta(category)",
    )
    .eq("role", "presenter")
    .order("full_name")
    .abortSignal(signal)
    .overrideTypes<PublicPresenter[], { merge: false }>();
  return unwrapRead(result, "presenters") ?? [];
}
export async function fetchEvents(
  category: string,
  search: string,
  signal: AbortSignal,
): Promise<Event[]> {
  let query = supabase
    .from("events")
    .select(
      "id,slug,title,description,artist_name,category,status,start_time,end_time,location,venue_name,venue_address,venue_city,cover_image_url,price_min,price_max,currency,ticket_url,capacity,is_featured,created_at,updated_at",
    )
    .eq("status", "upcoming")
    .order("start_time", { ascending: true });
  if (category !== "all") query = query.eq("category", category);
  if (search.trim()) {
    const pattern =
      '"%' + search.trim().replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '%"';
    query = query.or(
      `title.ilike.${pattern},artist_name.ilike.${pattern},venue_name.ilike.${pattern}`,
    );
  }
  const result = await query
    .abortSignal(signal)
    .overrideTypes<Event[], { merge: false }>();
  return unwrapRead(result, "events") ?? [];
}

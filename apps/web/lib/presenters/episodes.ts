import type { Tables } from "@packages/types";

export const presenterEpisodeColumns = "id, title, description, aired_at, created_at, updated_at, file_key, cover_image_url";

export type PresenterEpisode = Pick<Tables<"episodes">,
    "id" | "title" | "description" | "aired_at" | "created_at" | "updated_at" | "file_key" | "cover_image_url"
>;

export type EpisodeCleanupOutcome = "pending" | "removed" | "retained" | "no_audio";

export const episodeTitleLimit = 200;
export const episodeDescriptionLimit = 5000;

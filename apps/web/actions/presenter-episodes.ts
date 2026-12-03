"use server";

import type { Database } from "@packages/types";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runPresenterEpisodeCleanup } from "@/lib/presenters/episode-cleanup";
import {
    episodeDescriptionLimit, episodeTitleLimit, presenterEpisodeColumns,
    type EpisodeCleanupOutcome, type PresenterEpisode,
} from "@/lib/presenters/episodes";
import { createClient } from "@/lib/supabase/server";

const metadataSchema = z.object({
    title: z.string().trim().min(1, "Enter a show title.").max(episodeTitleLimit),
    description: z.string().trim().max(episodeDescriptionLimit).transform(value => value || null),
    airedAt: z.union([z.iso.date(), z.literal("")]),
});
const audioKey = /^[a-z0-9]+_\d+\.mp3$/i;
const coverKey = /^presenter-episodes\/[a-z0-9]+_\d+\.(?:jpe?g|png|webp)$/i;
const createSchema = metadataSchema.extend({
    id: z.uuid(),
    airedAt: z.iso.date(),
    audioPath: z.string().max(500).regex(audioKey, "Upload an MP3 recording first."),
    imagePath: z.string().max(500).regex(coverKey, "Upload a JPEG, PNG, or WebP cover.").nullable(),
});
const updateSchema = metadataSchema.partial().extend({
    id: z.uuid(),
    updatedAt: z.iso.datetime({ offset: true }).nullable(),
});

const denied = { success: false, error: "Sign in as a presenter or admin to manage uploads." } as const;
const missing = { success: false, error: "This upload is unavailable or has changed. Refresh and try again." } as const;

async function presenterSession() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data: profile } = await supabase.from("profiles").select("role, slug, username")
        .eq("id", user.id).maybeSingle();
    if (profile?.role !== "presenter" && profile?.role !== "admin") return null;
    return { supabase, presenterId: user.id, profile };
}

function refreshPublicProfile(profile: { slug: string | null; username: string | null }) {
    for (const name of Array.from(new Set([profile.slug, profile.username]))) {
        if (!name) continue;
        try {
            revalidatePath(`/presenters/${encodeURIComponent(name)}`);
        } catch (error) {
            console.error("Could not refresh public presenter profile", error);
        }
    }
}

function metadata(values: Partial<z.infer<typeof metadataSchema>>) {
    return {
        ...(values.title === undefined ? {} : { title: values.title }),
        ...(values.description === undefined ? {} : { description: values.description }),
        ...(values.airedAt === undefined ? {} : { aired_at: values.airedAt ? `${values.airedAt}T00:00:00.000Z` : null }),
    };
}

type ListResult = { success: true; episodes: PresenterEpisode[]; hasNext: boolean } | { success: false; error: string };
const episodesPerPage = 24;

export async function listPresenterEpisodes(page = 1): Promise<ListResult> {
    if (!Number.isSafeInteger(page) || page < 1 || page >= 1_000_000) {
        return { success: false, error: "Choose a valid uploads page." };
    }
    try {
        const session = await presenterSession();
        if (!session) return denied;
        const start = (page - 1) * episodesPerPage;
        const { data, error } = await session.supabase.from("episodes").select(presenterEpisodeColumns)
            .eq("presenter_id", session.presenterId).is("category", null).is("partnership_page_id", null)
            .order("aired_at", { ascending: false, nullsFirst: false })
            .order("created_at", { ascending: false, nullsFirst: false }).order("id")
            .range(start, start + episodesPerPage);
        if (error) throw error;
        return { success: true, episodes: data.slice(0, episodesPerPage), hasNext: data.length > episodesPerPage };
    } catch (error) {
        console.error("Could not list presenter episodes", error);
        return { success: false, error: "Could not load your uploaded shows." };
    }
}

export async function createPresenterEpisode(input: unknown) {
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0].message } as const;

    try {
        const session = await presenterSession();
        if (!session) return denied;
        const { supabase, presenterId, profile } = session;
        const { id, audioPath, imagePath } = parsed.data;
        const { data: ownsAudio, error: ownershipError } = await supabase.rpc("presenter_owns_episode_audio", {
            p_file_key: audioPath,
        });
        if (ownershipError) throw ownershipError;
        if (!ownsAudio) return { success: false, error: "Upload your MP3 recording before saving." } as const;

        const coverUrl = imagePath ? supabase.storage.from("images").getPublicUrl(imagePath).data.publicUrl : null;
        const { error } = await supabase.from("episodes").insert({
            ...metadata(parsed.data), title: parsed.data.title, id, presenter_id: presenterId, file_key: audioPath,
            cover_image_url: coverUrl, published_at: new Date().toISOString(),
        });
        if (error?.code === "23505") {
            // A retried submission may have committed before its original response was lost.
            const previous = await supabase.from("episodes").select("id").eq("id", id)
                .eq("presenter_id", presenterId).eq("file_key", audioPath)
                .is("category", null).is("partnership_page_id", null).maybeSingle();
            if (!previous.data) throw previous.error ?? error;
        } else if (error) {
            throw error;
        }
        refreshPublicProfile(profile);
        return { success: true } as const;
    } catch (error) {
        console.error("Could not create presenter episode", error);
        return { success: false, error: "Could not save your upload. Please try again." } as const;
    }
}

export async function updatePresenterEpisode(input: unknown) {
    const parsed = updateSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0].message } as const;

    try {
        const session = await presenterSession();
        if (!session) return denied;
        const { id, updatedAt } = parsed.data;
        const changes = metadata(parsed.data);
        if (!Object.keys(changes).length) return { success: false, error: "Change a show detail before saving." } as const;
        const nextRevision = new Date(Math.max(Date.now(), updatedAt ? Date.parse(updatedAt) + 1 : 0)).toISOString();
        const query = session.supabase.from("episodes")
            .update({ ...changes, updated_at: nextRevision })
            .eq("id", id).eq("presenter_id", session.presenterId)
            .is("category", null).is("partnership_page_id", null);
        const { data, error } = await (updatedAt ? query.eq("updated_at", updatedAt) : query.is("updated_at", null))
            .select("id").maybeSingle();
        if (error) throw error;
        if (!data) return missing;
        refreshPublicProfile(session.profile);
        return { success: true } as const;
    } catch (error) {
        console.error("Could not update presenter episode", error);
        return { success: false, error: "Could not save your changes. Please try again." } as const;
    }
}

export async function deletePresenterEpisode(input: unknown) {
    const parsed = z.uuid().safeParse(input);
    if (!parsed.success) return { success: false, error: "Choose a valid show to delete." } as const;

    try {
        const session = await presenterSession();
        if (!session) return denied;
        const { data: outcome, error } = await session.supabase.rpc("delete_presenter_episode", { p_episode_id: parsed.data });
        if (error) throw error;
        if (outcome === "not_found") return missing;
        if (outcome !== "pending" && outcome !== "removed" && outcome !== "retained" && outcome !== "no_audio") {
            throw new Error("Unexpected episode deletion result");
        }
        refreshPublicProfile(session.profile);

        let cleanup: EpisodeCleanupOutcome = outcome;
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (outcome === "pending" && url && key) {
            try {
                const [result] = await runPresenterEpisodeCleanup(createSupabaseClient<Database>(url.trim(), key.trim()), parsed.data);
                cleanup = result ?? "pending";
            } catch (cleanupError) {
                console.error("Presenter audio cleanup will retry", cleanupError);
            }
        }
        return { success: true, cleanup } as const;
    } catch (error) {
        console.error("Could not delete presenter episode", error);
        return { success: false, error: "Could not delete this show. Please try again." } as const;
    }
}

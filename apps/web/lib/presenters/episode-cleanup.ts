import type { Database } from "@packages/types";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function runPresenterEpisodeCleanup(client: SupabaseClient<Database>, episodeId?: string) {
    const { data: jobs, error } = await client.rpc("claim_presenter_episode_cleanup", episodeId
        ? { p_episode_id: episodeId, p_limit: 1 }
        : { p_limit: 3 });
    if (error) throw error;

    return Promise.all((jobs ?? []).map(async (job) => {
        if (job.outcome === "retained" || job.outcome === "removed") return job.outcome;

        let failure: string | null = null;
        try {
            const { error: storageError } = await client.storage.from("pie-episodes").remove([job.file_key]);
            if (storageError && !/object.*not found|not found.*object|NoSuchKey/i.test(storageError.message)) {
                failure = storageError.message;
            }
        } catch (cause) {
            failure = cause instanceof Error ? cause.message : "Storage request failed";
        }

        const outcome = failure ? "pending" : "removed";
        const retryMinutes = Math.min(24 * 60, 2 ** Math.min(job.attempts, 10));
        const { data: saved, error: saveError } = await client.from("presenter_episode_cleanup_jobs")
            .update({
                outcome,
                last_error: failure?.slice(0, 2000) ?? null,
                next_attempt_at: new Date(Date.now() + retryMinutes * 60_000).toISOString(),
            })
            .eq("episode_id", job.episode_id).eq("attempts", job.attempts)
            .select("episode_id").maybeSingle();
        if (saveError) throw saveError;
        return saved ? outcome : "pending";
    }));
}

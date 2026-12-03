// @vitest-environment node
import type { Database } from "@packages/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { runPresenterEpisodeCleanup } from "@/lib/presenters/episode-cleanup";

function setup(outcome = "pending", storageError: { message: string } | null = null) {
    const job = { episode_id: "episode-1", file_key: "recording_123.mp3", attempts: 2, outcome };
    const rpc = vi.fn().mockResolvedValue({ data: [job], error: null });
    const remove = vi.fn().mockResolvedValue({ error: storageError });
    const bucket = vi.fn().mockReturnValue({ remove });
    const query = {
        update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: { episode_id: job.episode_id }, error: null }),
    };
    const client = { rpc, from: vi.fn().mockReturnValue(query), storage: { from: bucket } } as unknown as SupabaseClient<Database>;
    return { client, rpc, remove, bucket, query };
}

describe("presenter audio cleanup", () => {
    it("removes only the claimed MP3 and records completion against that lease", async () => {
        const { client, rpc, remove, bucket, query } = setup();
        expect(await runPresenterEpisodeCleanup(client, "episode-1")).toEqual(["removed"]);
        expect(rpc).toHaveBeenCalledWith("claim_presenter_episode_cleanup", { p_episode_id: "episode-1", p_limit: 1 });
        expect(bucket).toHaveBeenCalledWith("pie-episodes");
        expect(remove).toHaveBeenCalledWith(["recording_123.mp3"]);
        expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ outcome: "removed", last_error: null }));
        expect(query.eq).toHaveBeenCalledWith("attempts", 2);
    });

    it("retains shared or changed objects without calling Storage", async () => {
        const { client, remove } = setup("retained");
        expect(await runPresenterEpisodeCleanup(client)).toEqual(["retained"]);
        expect(remove).not.toHaveBeenCalled();
    });

    it("records a failed removal for retry, then completes when the object is already gone", async () => {
        const { client, query, remove } = setup("pending", { message: "Bucket temporarily unavailable" });
        expect(await runPresenterEpisodeCleanup(client)).toEqual(["pending"]);
        expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ outcome: "pending", last_error: "Bucket temporarily unavailable" }));
        remove.mockResolvedValue({ error: { message: "Object not found" } });
        expect(await runPresenterEpisodeCleanup(client)).toEqual(["removed"]);
    });
});

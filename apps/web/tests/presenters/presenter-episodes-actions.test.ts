// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPresenterEpisode, deletePresenterEpisode, listPresenterEpisodes, updatePresenterEpisode } from "@/actions/presenter-episodes";

const mocks = vi.hoisted(() => ({
    auth: vi.fn(), from: vi.fn(), rpc: vi.fn(), createWorker: vi.fn(), cleanup: vi.fn(), revalidate: vi.fn(), publicUrl: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({
    auth: { getUser: mocks.auth }, from: mocks.from, rpc: mocks.rpc,
    storage: { from: () => ({ getPublicUrl: mocks.publicUrl }) },
}) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createWorker }));
vi.mock("@/lib/presenters/episode-cleanup", () => ({ runPresenterEpisodeCleanup: mocks.cleanup }));

const owner = "a1000000-0000-4000-8000-000000000001";
const episodeId = "b1000000-0000-4000-8000-000000000001";
const updatedAt = "2026-06-05T18:49:12.012345+00:00";

function mockQuery(data: unknown, error = null) {
    const result = Promise.resolve({ data, error });
    const query = {
        select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
        range: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), update: vi.fn().mockReturnThis(),
        insert: vi.fn().mockResolvedValue({ error }), maybeSingle: vi.fn().mockResolvedValue({ data, error }),
        then: result.then.bind(result),
    };
    return query;
}

let episodes: ReturnType<typeof mockQuery>;

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "local-test-token");
    mocks.auth.mockResolvedValue({ data: { user: { id: owner } } });
    mocks.publicUrl.mockReturnValue({ data: { publicUrl: "https://example.supabase.co/storage/v1/object/public/images/dj_123.jpg" } });
    episodes = mockQuery([{ id: episodeId }]);
    mocks.from.mockImplementation(table => table === "profiles"
        ? mockQuery({ role: "presenter", slug: "first-dj", username: "dj-one" }) : episodes);
});
afterEach(() => vi.unstubAllEnvs());

describe("presenter episode actions", () => {
    it("queries only current presenter uploads and pages the newest rows", async () => {
        expect(await listPresenterEpisodes(2)).toEqual({ success: true, episodes: [{ id: episodeId }], hasNext: false });
        expect(episodes.eq).toHaveBeenCalledWith("presenter_id", owner);
        expect(episodes.is.mock.calls).toEqual([["category", null], ["partnership_page_id", null]]);
        expect(episodes.order).toHaveBeenNthCalledWith(1, "aired_at", { ascending: false, nullsFirst: false });
        expect(episodes.range).toHaveBeenCalledWith(24, 48);
    });

    it("rejects a listener and a logged-out session before reading or writing episodes", async () => {
        mocks.from.mockReturnValue(mockQuery({ role: "listener" }));
        expect(await listPresenterEpisodes()).toMatchObject({ success: false });
        expect(await updatePresenterEpisode({ id: episodeId, title: "Attempt", updatedAt })).toMatchObject({ success: false });
        mocks.auth.mockResolvedValue({ data: { user: null } });
        expect(await deletePresenterEpisode(episodeId)).toMatchObject({ success: false });
        expect(mocks.from).not.toHaveBeenCalledWith("episodes");
        expect(mocks.rpc).not.toHaveBeenCalled();
    });

    it("checks the uploaded MP3, derives ownership from the session, and refreshes public aliases", async () => {
        mocks.rpc.mockResolvedValue({ data: true, error: null });
        const result = await createPresenterEpisode({
            id: episodeId, title: "  Recorded show  ", description: "", airedAt: "2026-06-05",
            audioPath: "dj_123.mp3", imagePath: "presenter-episodes/dj_123.jpg", presenter_id: "another-user", category: "untrusted",
        });
        expect(result).toEqual({ success: true });
        expect(mocks.rpc).toHaveBeenCalledWith("presenter_owns_episode_audio", { p_file_key: "dj_123.mp3" });
        expect(episodes.insert).toHaveBeenCalledWith({
            id: episodeId, title: "Recorded show", description: null, aired_at: "2026-06-05T00:00:00.000Z",
            presenter_id: owner, file_key: "dj_123.mp3", cover_image_url: expect.stringContaining("dj_123.jpg"),
            published_at: expect.any(String),
        });
        expect(mocks.revalidate.mock.calls).toEqual([["/presenters/first-dj"], ["/presenters/dj-one"]]);
    });

    it("updates only changed metadata and treats a zero-row write as a conflict", async () => {
        episodes.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
        const result = await updatePresenterEpisode({ id: episodeId, description: "New notes", updatedAt, file_key: "other.mp3" });
        expect(result).toMatchObject({ success: false, error: expect.stringContaining("has changed") });
        expect(episodes.update).toHaveBeenCalledWith({ description: "New notes", updated_at: expect.any(String) });
        expect(episodes.eq.mock.calls).toEqual([["id", episodeId], ["presenter_id", owner], ["updated_at", updatedAt]]);
        expect(mocks.revalidate).not.toHaveBeenCalled();
    });

    it("lets admins use the presenter dashboard but still handles a foreign episode as unavailable", async () => {
        mocks.from.mockReturnValue(mockQuery({ role: "admin" }));
        mocks.rpc.mockResolvedValue({ data: "not_found", error: null });
        expect(await deletePresenterEpisode(episodeId)).toMatchObject({ success: false });
        expect(mocks.rpc).toHaveBeenCalledWith("delete_presenter_episode", { p_episode_id: episodeId });
        expect(mocks.createWorker).not.toHaveBeenCalled();
    });

    it("reports a committed deletion separately from a pending Storage retry", async () => {
        const worker = {};
        mocks.createWorker.mockReturnValue(worker);
        mocks.rpc.mockResolvedValue({ data: "pending", error: null });
        mocks.cleanup.mockResolvedValue(["pending"]);
        expect(await deletePresenterEpisode(episodeId)).toEqual({ success: true, cleanup: "pending" });
        expect(mocks.cleanup).toHaveBeenCalledWith(worker, episodeId);
        expect(mocks.revalidate).toHaveBeenCalledWith("/presenters/first-dj");
    });
});

import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UploadedShows } from "@/components/presenters/uploaded-shows";
import { UploadShowModal } from "@/components/presenters/upload-show-modal";
import type { PresenterEpisode } from "@/lib/presenters/episodes";

const mocks = vi.hoisted(() => ({
    create: vi.fn(), update: vi.fn(), remove: vi.fn(), upload: vi.fn(), play: vi.fn(), toast: vi.fn(), warning: vi.fn(),
}));
vi.mock("@/actions/presenter-episodes", () => ({
    createPresenterEpisode: mocks.create, updatePresenterEpisode: mocks.update, deletePresenterEpisode: mocks.remove,
}));
vi.mock("next/image", () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }));
vi.mock("next/link", () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ storage: { from: (bucket: string) => ({
    getPublicUrl: (key: string) => ({ data: { publicUrl: `https://example.supabase.co/${bucket}/${key}` } }), upload: mocks.upload,
}) } }) }));
vi.mock("@/context/audio-context", () => ({ useAudio: () => ({ playClip: mocks.play, clipUrl: null, isPlaying: false }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.toast, warning: mocks.warning } }));

const recording: PresenterEpisode = {
    id: "b1000000-0000-4000-8000-000000000001", title: "Early Breakfast", description: "Guest mix",
    aired_at: "2026-06-05T00:00:00Z", created_at: "2026-06-06T13:00:00Z", updated_at: null,
    file_key: "breakfast_123.mp3", cover_image_url: null,
};

function setup(episodes = [recording], error?: string) {
    const refresh = vi.fn();
    function DashboardUploads() {
        const [uploading, setUploading] = useState(false);
        return <>
            <UploadedShows episodes={episodes} error={error} presenterName="DJ Pie" refreshing={false}
                page={1} hasNext={false} onRefresh={refresh} onUpload={() => setUploading(true)} />
            <UploadShowModal open={uploading} onOpenChange={setUploading} onSuccess={refresh} />
        </>;
    }
    render(<DashboardUploads />);
    return { refresh, user: userEvent.setup() };
}

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

describe("My Uploaded Shows", () => {
    it("shows saved recordings and plays the selected MP3 through the site player", async () => {
        const { user } = setup();
        expect(screen.getByRole("heading", { name: "Early Breakfast" })).toBeInTheDocument();
        expect(screen.getByText("Guest mix")).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Play Early Breakfast" }));
        expect(mocks.play).toHaveBeenCalledWith("https://example.supabase.co/pie-episodes/breakfast_123.mp3", "Early Breakfast", "DJ Pie", undefined);
    });

    it("loads a prefilled metadata editor, retains values on failure, and refreshes on success", async () => {
        const { user, refresh } = setup();
        mocks.update.mockResolvedValueOnce({ success: false, error: "Temporary save failure" }).mockResolvedValueOnce({ success: true });
        await user.click(screen.getByRole("button", { name: "Edit Early Breakfast" }));
        const dialog = screen.getByRole("dialog", { name: "Edit Uploaded Show" });
        const title = within(dialog).getByLabelText("Show Title");
        expect(title).toHaveValue("Early Breakfast");
        expect(within(dialog).getByLabelText("Date Aired")).toHaveValue("2026-06-05");
        expect(within(dialog).getByLabelText("Description (Optional)")).toHaveValue("Guest mix");
        expect(within(dialog).queryByLabelText("Audio File (MP3)")).not.toBeInTheDocument();
        await user.clear(title);
        await user.type(title, "Breakfast Rewind");
        await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));
        expect(await within(dialog).findByRole("alert")).toHaveTextContent("Temporary save failure");
        expect(title).toHaveValue("Breakfast Rewind");
        expect(refresh).not.toHaveBeenCalled();
        await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));
        await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
        expect(mocks.update).toHaveBeenLastCalledWith({
            id: recording.id, updatedAt: null, title: "Breakfast Rewind", description: undefined, airedAt: undefined,
        });
    });

    it("cancels deletion without a write and surfaces pending cleanup on confirmation", async () => {
        const { user, refresh } = setup();
        mocks.remove.mockResolvedValue({ success: true, cleanup: "pending" });
        await user.click(screen.getByRole("button", { name: "Delete Early Breakfast" }));
        const dialog = screen.getByRole("dialog", { name: "Delete “Early Breakfast”?" });
        await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
        expect(mocks.remove).not.toHaveBeenCalled();
        await user.click(screen.getByRole("button", { name: "Delete Early Breakfast" }));
        await user.click(screen.getByRole("button", { name: "Delete Show" }));
        await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
        expect(mocks.remove).toHaveBeenCalledExactlyOnceWith(recording.id);
        expect(mocks.warning).toHaveBeenCalledWith(expect.stringContaining("Audio cleanup is pending"));
    });

    it("uploads a recording separately from saving it and then refreshes the list", async () => {
        const { user, refresh } = setup([]);
        mocks.upload.mockResolvedValue({ data: { path: "new_123.mp3" }, error: null });
        mocks.create.mockResolvedValue({ success: true });
        await user.click(screen.getByRole("button", { name: "Upload Show" }));
        const dialog = within(screen.getByRole("dialog", { name: "Upload Recent Show" }));
        await user.type(dialog.getByLabelText("Show Title"), "New recording");
        await user.upload(dialog.getByLabelText(/Audio File \(MP3\)/), new File(["audio"], "recording.mp3", { type: "audio/mpeg" }));
        await user.click(dialog.getByRole("button", { name: "Start Upload" }));
        expect(mocks.create).not.toHaveBeenCalled();
        await user.click(dialog.getByRole("button", { name: "Upload Show" }));
        await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
        expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ title: "New recording", audioPath: "new_123.mp3" }));
    });

    it("provides a retry for a failed list request", async () => {
        const { user, refresh } = setup([], "Could not load your uploaded shows.");
        expect(screen.getByRole("alert")).toHaveTextContent("Could not load your uploaded shows.");
        await user.click(screen.getByRole("button", { name: "Retry" }));
        expect(refresh).toHaveBeenCalledOnce();
    });
});

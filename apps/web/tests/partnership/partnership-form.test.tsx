import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PartnershipForm } from "@/components/admin/partnership-form";
import { createDefaultPartnership } from "@/components/partnerships/default-content";
import type { PartnershipPage } from "@/lib/partnerships/queries";

const navigation = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
const notifications = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
vi.mock("sonner", () => ({ toast: notifications }));
vi.mock("next/link", () => ({ default: ({ children, href, ...props }: React.ComponentProps<"a">) => <a href={href} {...props}>{children}</a> }));
vi.mock("@/context/audio-context", () => ({ useAudio: () => ({ playClip: vi.fn() }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ storage: { from: vi.fn() } }) }));
vi.mock("@/components/partnerships/markdown-editor", () => ({ MarkdownEditor: () => null }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("saving a partnership page", () => {
    it("previews and saves an optional YouTube video, then hides it when the link is cleared", async () => {
        const fetch = vi.fn(async (_url: string, _options?: RequestInit) => Response.json({
            id: "saved-page", slug: "video-test", updated_at: "2026-11-04T10:00:00.000Z",
        }, { status: 201 }));
        vi.stubGlobal("fetch", fetch);
        render(<PartnershipForm />);
        fireEvent.change(screen.getByLabelText("Page URL"), { target: { value: "video-test" } });
        fireEvent.click(screen.getByText("4. Featured video or playlist"));

        const url = screen.getByRole("textbox", { name: "YouTube video or playlist link" });
        fireEvent.change(url, { target: { value: "https://youtu.be/dQw4w9WgXcQ" } });
        fireEvent.change(screen.getByRole("textbox", { name: "Section heading (optional)" }), { target: { value: "Partner DJ mix" } });
        expect(screen.getByTitle("Partner DJ mix")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");

        fireEvent.change(url, { target: { value: "" } });
        expect(screen.queryByTitle("Partner DJ mix")).not.toBeInTheDocument();
        fireEvent.change(url, { target: { value: "https://youtu.be/dQw4w9WgXcQ" } });
        fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
        await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
        const body = JSON.parse(String(fetch.mock.calls[0][1]?.body));
        expect(body.content.video).toEqual({ youtubeUrl: "https://youtu.be/dQw4w9WgXcQ", title: "Partner DJ mix" });
    }, 20_000);

    it("accepts a pasted playlist link with sentence punctuation and saves it", async () => {
        const fetch = vi.fn(async (_url: string, _options?: RequestInit) => Response.json({
            id: "saved-page", slug: "playlist-test", updated_at: "2026-11-04T10:00:00.000Z",
        }, { status: 201 }));
        vi.stubGlobal("fetch", fetch);
        render(<PartnershipForm />);
        fireEvent.change(screen.getByLabelText("Page URL"), { target: { value: "playlist-test" } });
        fireEvent.click(screen.getByText("4. Featured video or playlist"));
        fireEvent.change(screen.getByRole("textbox", { name: "YouTube video or playlist link" }), {
            target: { value: "https://www.youtube.com/playlist?list=PLfErMy7vdJ6E." },
        });

        expect(screen.getByText("Playlist preview")).toBeInTheDocument();
        expect(screen.getByTitle("Watch the playlist")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed?listType=playlist&list=PLfErMy7vdJ6E");
        fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
        await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
        const body = JSON.parse(String(fetch.mock.calls[0][1]?.body));
        expect(body.content.video.youtubeUrl).toBe("https://www.youtube.com/playlist?list=PLfErMy7vdJ6E.");
    }, 20_000);

    it("opens Appearance on request and retains color edits when it closes", () => {
        render(<PartnershipForm />);
        const summary = screen.getByText("Appearance", { exact: true }).closest("summary")!;
        const section = summary.closest("details")!;
        expect(section.open).toBe(false);

        fireEvent.click(summary);
        expect(section.open).toBe(true);
        fireEvent.change(screen.getByRole("textbox", { name: "Brand color" }), { target: { value: "#123ABC" } });
        expect(section.open).toBe(true);

        fireEvent.click(summary);
        expect(section.open).toBe(false);
        fireEvent.click(summary);
        expect(screen.getByRole("textbox", { name: "Brand color" })).toHaveValue("#123ABC");
    });

    it("disables waitlist fields and saves the optional settings without clearing the copy", async () => {
        const fetch = vi.fn(async (_url: string, _options?: RequestInit) => new Response(JSON.stringify({
            id: "saved-page", slug: "options-test", updated_at: "2026-11-04T10:00:00.000Z",
        }), { status: 201 }));
        vi.stubGlobal("fetch", fetch);
        render(<PartnershipForm />);
        fireEvent.change(screen.getByLabelText("Page URL"), { target: { value: "options-test" } });
        fireEvent.click(screen.getByText("3. Event and waitlist"));

        const mode = screen.getByLabelText("Waitlist");
        const nameLabel = screen.getByLabelText("Name field label");
        const pressSwitch = screen.getByRole("switch", { name: "Show press release button" });
        const showSwitch = screen.getByRole("switch", { name: "Feature a radio show" });
        expect(mode).toHaveValue("off");
        expect(nameLabel).toBeDisabled();
        expect(screen.getByLabelText("Event flyer image URL")).toBeEnabled();
        expect(pressSwitch).not.toBeChecked();
        expect(showSwitch).not.toBeChecked();

        fireEvent.change(mode, { target: { value: "open" } });
        expect(nameLabel).toBeEnabled();
        fireEvent.change(nameLabel, { target: { value: "Attendee name" } });
        fireEvent.change(mode, { target: { value: "closed" } });
        expect(nameLabel).toBeDisabled();

        fireEvent.click(pressSwitch);
        fireEvent.change(screen.getByLabelText("Press link"), { target: { value: "/press/campaign" } });
        fireEvent.click(pressSwitch);
        expect(screen.queryByLabelText("Press link")).not.toBeInTheDocument();
        fireEvent.click(pressSwitch);
        expect(screen.getByLabelText("Press link")).toHaveValue("/press/campaign");
        fireEvent.click(showSwitch);
        fireEvent.change(screen.getByLabelText("Radio show heading"), { target: { value: "Weekend special" } });
        fireEvent.click(showSwitch);

        fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
        await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
        const body = JSON.parse(String(fetch.mock.calls[0][1]?.body));
        expect(body.content.options).toEqual({ waitlist: "closed", pressRelease: true, radioShow: false });
        expect(body.content.event.fullNameLabel).toBe("Attendee name");
        expect(body.content.hero.showHeading).toBe("Weekend special");
        expect(body.content.hero.pressHref).toBe("/press/campaign");
    });

    it.each(["second", "third"] as const)("saves and reopens the %s organization, then removes it independently", async (ordinal) => {
        const field = ordinal === "second" ? "secondPartner" : "thirdPartner";
        const label = ordinal === "second" ? "Second" : "Third";
        const otherField = ordinal === "second" ? "thirdPartner" : "secondPartner";
        const version = "2026-11-04T10:00:00.000Z";
        const initialData: PartnershipPage = {
            ...createDefaultPartnership(), id: "saved-page", created_by: "admin-id",
            created_at: version, updated_at: version, published_at: null,
        };
        initialData.content.hero[otherField] = { name: "Existing partner", logo: { src: "/existing.png", alt: "Existing partner logo" } };
        let saved = initialData;
        const fetch = vi.fn(async (_url: string, options?: RequestInit) => {
            if (options?.method !== "PATCH") return Response.json({ episodes: [] });
            saved = { ...saved, ...JSON.parse(String(options.body)), updated_at: "2026-11-04T11:00:00.000Z" };
            return Response.json({ id: saved.id, slug: saved.slug, updated_at: saved.updated_at });
        });
        vi.stubGlobal("fetch", fetch);
        const editor = render(<PartnershipForm initialData={initialData} />);
        fireEvent.click(screen.getByRole("button", { name: `Add ${ordinal} organization` }));
        fireEvent.change(screen.getByLabelText(`${label} organization name`), { target: { value: "Community Trust" } });
        expect(screen.queryByRole("button", { name: `Add ${ordinal} organization` })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /save draft/i }));
        await screen.findAllByText(/Saved at /);
        expect(saved.content.hero[field]).toEqual({ name: "Community Trust", logo: { src: "", alt: "" } });

        editor.unmount();
        render(<PartnershipForm initialData={saved} />);
        expect(screen.getByLabelText(`${label} organization name`)).toHaveValue("Community Trust");
        fireEvent.click(screen.getByRole("button", { name: `Remove ${ordinal} organization` }));
        fireEvent.click(screen.getByRole("button", { name: /save draft/i }));
        await waitFor(() => expect(saved.content.hero[field]).toBeNull());
        expect(saved.content.hero[otherField]).toEqual(initialData.content.hero[otherField]);
        await screen.findAllByText(/Saved at /);
    });

    it.each(["second", "third"] as const)("ignores a late logo upload after replacing the %s organization", async (ordinal) => {
        const label = ordinal === "second" ? "Second" : "Third";
        const version = "2026-11-04T10:00:00.000Z";
        const initialData: PartnershipPage = {
            ...createDefaultPartnership(), id: "saved-page", created_by: "admin-id",
            created_at: version, updated_at: version, published_at: null,
        };
        let finishUpload!: (response: Response) => void;
        const fetch = vi.fn((url: string) => url.endsWith("/upload")
            ? new Promise<Response>(resolve => { finishUpload = resolve; })
            : Promise.resolve(Response.json({ episodes: [] })));
        vi.stubGlobal("fetch", fetch);
        render(<PartnershipForm initialData={initialData} />);
        await screen.findByText("No mixes uploaded yet.");
        fireEvent.click(screen.getByRole("button", { name: `Add ${ordinal} organization` }));
        fireEvent.change(screen.getByLabelText(`Choose ${label} organization logo image`), {
            target: { files: [new File(["logo"], "logo.png", { type: "image/png" })] },
        });
        expect(fetch).toHaveBeenCalledWith("/api/admin/partnerships/saved-page/upload", expect.objectContaining({ method: "POST" }));
        fireEvent.click(screen.getByRole("button", { name: `Remove ${ordinal} organization` }));
        fireEvent.click(screen.getByRole("button", { name: `Add ${ordinal} organization` }));
        fireEvent.change(screen.getByLabelText(`${label} organization name`), { target: { value: "Another organization" } });
        await act(async () => finishUpload(Response.json({ src: "/assets/old-logo.png" })));
        expect(screen.getByLabelText(`${label} organization logo image URL`)).toHaveValue("");
        expect(screen.getByLabelText(`${label} organization name`)).toHaveValue("Another organization");
    });

    it("requires a campaign URL instead of silently reusing a shared default", async () => {
        const fetch = vi.fn();
        vi.stubGlobal("fetch", fetch);
        render(<PartnershipForm />);
        expect(screen.getByLabelText("Page URL")).toHaveValue("");
        fireEvent.click(screen.getByRole("button", { name: /save draft/i }));
        await waitFor(() => expect(screen.getByLabelText("Page URL")).toHaveAttribute("aria-invalid", "true"));
        expect(fetch).not.toHaveBeenCalled();
    });

    it("prevents repeated creates while the request and subsequent navigation are pending", async () => {
        let finishSave!: (response: Response) => void;
        const fetch = vi.fn(() => new Promise<Response>(resolve => { finishSave = resolve; }));
        vi.stubGlobal("fetch", fetch);
        render(<PartnershipForm />);
        fireEvent.change(screen.getByLabelText("Page URL"), { target: { value: "summer-campaign" } });
        const form = screen.getByRole("form", { name: "Partnership page content" });
        fireEvent.submit(form);
        fireEvent.submit(form);
        await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
        expect(screen.getByRole("button", { name: /saving/i })).toBeDisabled();

        finishSave(new Response(JSON.stringify({ id: "saved-page", slug: "summer-campaign" }), { status: 201 }));
        await screen.findByRole("heading", { name: "Draft saved" });
        expect(screen.queryByRole("button", { name: /save draft/i })).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: /continue editing/i })).toHaveAttribute("href", "/admin/partnerships/saved-page/edit");
        expect(navigation.replace).toHaveBeenCalledWith("/admin/partnerships/saved-page/edit");
        expect(navigation.refresh).not.toHaveBeenCalled();
        expect(notifications.success).toHaveBeenCalledWith("Draft saved", expect.any(Object));
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("preserves the form and links to the existing page when a URL is taken", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
            error: "That page URL is already in use.", code: "SLUG_IN_USE", existingPage: { id: "existing-page" },
        }), { status: 409 })));
        render(<PartnershipForm />);
        fireEvent.change(screen.getByLabelText("Page URL"), { target: { value: "popeyesuk" } });
        fireEvent.click(screen.getByRole("button", { name: /save draft/i }));
        expect(await screen.findByRole("link", { name: /edit the existing partnership page/i })).toHaveAttribute("href", "/admin/partnerships/existing-page/edit");
        expect(screen.getByLabelText("Page URL")).toHaveValue("popeyesuk");
        expect(screen.getByLabelText("Page URL")).toHaveAttribute("aria-invalid", "true");
        expect(screen.getByRole("button", { name: /save draft/i })).toBeEnabled();
    });

    it("keeps the actual audio form separate and saves page content with empty audio fields", async () => {
        const initialData: PartnershipPage = {
            ...createDefaultPartnership(), id: "saved-page", created_by: "admin-id",
            created_at: "2026-11-04T10:00:00.000Z", updated_at: "2026-11-04T10:00:00.000Z", published_at: null,
        };
        const fetch = vi.fn(async (_url: string, options?: RequestInit) => new Response(JSON.stringify(
            options?.method === "PATCH"
                ? { id: initialData.id, slug: initialData.slug, updated_at: "2026-11-04T11:00:00.000Z" }
                : { episodes: [] },
        )));
        vi.stubGlobal("fetch", fetch);
        const { container } = render(<PartnershipForm initialData={initialData} />);
        await screen.findByText("No mixes uploaded yet.");

        const pageForm = screen.getByRole("form", { name: "Partnership page content" });
        const audioForm = screen.getByRole("form", { name: "Upload partnership audio" });
        expect(container.querySelector("form form")).toBeNull();
        expect(pageForm).not.toContainElement(audioForm);
        expect((screen.getByRole("button", { name: /save draft/i }) as HTMLButtonElement).form).toBe(pageForm);
        expect((screen.getByLabelText("Audio title") as HTMLInputElement).form).toBe(audioForm);
        expect((screen.getByLabelText("MP3 audio file") as HTMLInputElement).form).toBe(audioForm);

        fireEvent.click(screen.getByRole("button", { name: /save draft/i }));
        await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/admin/partnerships/saved-page", expect.objectContaining({ method: "PATCH" })));
        expect(fetch.mock.calls.filter(([, options]) => options?.method === "PATCH")).toHaveLength(1);

        fetch.mockClear();
        fireEvent.submit(audioForm);
        await screen.findByText("Choose an MP3 to upload.");
        expect(fetch).not.toHaveBeenCalled();
    });

    it("uses the exact returned database timestamp for the next draft save", async () => {
        const versions = ["2026-11-04T10:00:00.123456+00:00", "2026-11-04T10:30:00.654321+00:00", "2026-11-04T11:00:00.987654+00:00"];
        const initialData: PartnershipPage = {
            ...createDefaultPartnership(), id: "saved-page", created_by: "admin-id",
            created_at: versions[0], updated_at: versions[0], published_at: null,
        };
        let saveCount = 0;
        const fetch = vi.fn(async (_url: string, options?: RequestInit) => new Response(JSON.stringify(
            options?.method === "PATCH"
                ? { id: initialData.id, slug: initialData.slug, updated_at: versions[++saveCount] }
                : { episodes: [] },
        )));
        vi.stubGlobal("fetch", fetch);
        render(<PartnershipForm initialData={initialData} />);
        await screen.findByText("No mixes uploaded yet.");

        fireEvent.click(screen.getByRole("button", { name: /save draft/i }));
        await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved at"));
        expect(screen.getByRole("button", { name: /save draft/i })).toBeEnabled();
        fireEvent.click(screen.getByRole("button", { name: /save draft/i }));
        await waitFor(() => expect(notifications.success).toHaveBeenCalledTimes(2));
        expect(navigation.refresh).not.toHaveBeenCalled();

        const saves = fetch.mock.calls.filter(([, options]) => options?.method === "PATCH");
        expect(saves.map(([, options]) => JSON.parse(options!.body as string).updated_at)).toEqual(versions.slice(0, 2));
    });

    it("retains entered content and the previous saved time after a failed save", async () => {
        const initialData: PartnershipPage = {
            ...createDefaultPartnership(), id: "saved-page", created_by: "admin-id",
            created_at: "2026-11-04T10:00:00.000Z", updated_at: "2026-11-04T10:00:00.123456+00:00", published_at: null,
        };
        vi.stubGlobal("fetch", vi.fn(async (_url: string, options?: RequestInit) => new Response(JSON.stringify(
            options?.method === "PATCH" ? { error: "Saving is temporarily unavailable" } : { episodes: [] },
        ), { status: options?.method === "PATCH" ? 500 : 200 })));
        render(<PartnershipForm initialData={initialData} />);
        await screen.findByText("No mixes uploaded yet.");
        const savedText = screen.getByRole("status").textContent;
        fireEvent.change(screen.getByLabelText("Admin page title"), { target: { value: "My unsaved changes" } });
        expect(screen.getByRole("status")).toHaveTextContent("Unsaved changes");
        fireEvent.click(screen.getByRole("button", { name: /save draft/i }));
        await screen.findByText("Saving is temporarily unavailable");
        expect(screen.getByLabelText("Admin page title")).toHaveValue("My unsaved changes");
        expect(notifications.success).not.toHaveBeenCalled();
        expect(notifications.error).toHaveBeenCalledWith("Saving is temporarily unavailable");
        fireEvent.change(screen.getByLabelText("Admin page title"), { target: { value: initialData.title } });
        expect(screen.getByRole("status").textContent).toBe(savedText);
    });

    it("labels a pending publication without claiming the draft is already live", () => {
        render(<PartnershipForm />);
        fireEvent.change(screen.getByLabelText("Publishing status"), { target: { value: "published" } });
        expect(screen.getByRole("button", { name: "Publish page" })).toBeInTheDocument();
        expect(screen.getByText(/Saving will publish this page on the public website/)).toBeInTheDocument();
        expect(screen.queryByText(/This page is live/)).not.toBeInTheDocument();
        expect(screen.getByText("Draft", { exact: true, selector: "span" })).toBeInTheDocument();
    });
});

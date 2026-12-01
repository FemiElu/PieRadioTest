// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@packages/types";
import { createDefaultPartnership } from "@/components/partnerships/default-content";
import { hasPublishedPartnershipMixes } from "@/lib/partnerships/audio";
import type { PartnershipPage } from "@/lib/partnerships/queries";

const page: PartnershipPage = {
    ...createDefaultPartnership(),
    id: "saved-page",
    created_by: null,
    created_at: "2026-11-04T10:00:00.000Z",
    updated_at: "2026-11-04T10:00:00.000Z",
    published_at: null,
};

it("skips the mix lookup for pages with the show off and preserves legacy visibility", async () => {
    const from = vi.fn();
    const supabase = { from } as unknown as SupabaseClient<Database>;
    expect(await hasPublishedPartnershipMixes(supabase, page)).toBe(false);
    expect(await hasPublishedPartnershipMixes(supabase, { ...page, content: { ...page.content, options: undefined } })).toBe(false);
    expect(from).not.toHaveBeenCalled();
});

it.each([
    { rows: [] },
    { rows: [{ id: "published-mix" }] },
])("checks for a published mix belonging to this page", async ({ rows }) => {
    const limit = vi.fn().mockResolvedValue({ data: rows, error: null });
    const not = vi.fn().mockReturnValue({ limit });
    const eq = vi.fn().mockReturnValue({ not });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });
    const supabase = { from } as unknown as SupabaseClient<Database>;
    const featured: PartnershipPage = {
        ...page,
        content: { ...page.content, options: { waitlist: "off", pressRelease: false, radioShow: true } },
    };

    expect(await hasPublishedPartnershipMixes(supabase, featured)).toBe(Boolean(rows.length));
    expect(from).toHaveBeenCalledWith("episodes");
    expect(eq).toHaveBeenCalledWith("partnership_page_id", page.id);
    expect(not).toHaveBeenCalledWith("published_at", "is", null);
    expect(limit).toHaveBeenCalledWith(1);
});

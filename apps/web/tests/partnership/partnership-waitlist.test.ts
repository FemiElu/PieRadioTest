// @vitest-environment node
import { joinPartnershipWaitlist } from "@/app/actions/partnership-waitlist";
import { joinWaitlist } from "@/app/actions/waitlist";

const mocks = vi.hoisted(() => ({ lookup: vi.fn(), insert: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
    createClient: async () => ({ from: () => ({ insert: mocks.insert }) }),
}));
vi.mock("@/lib/partnerships/queries", () => ({ getPartnershipBySlug: mocks.lookup }));

function signup() {
    const form = new FormData();
    form.set("fullName", "Test Visitor");
    form.set("email", "visitor@example.com");
    form.set("marketingConsent", "true");
    return form;
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.insert.mockResolvedValue({ error: null });
});
afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

it.each(["closed", "off"] as const)("rejects a stale sign-up when the saved waitlist is %s", async (waitlist) => {
    mocks.lookup.mockResolvedValue({ slug: "campaign", content: { options: { waitlist } } });
    const sync = vi.fn();
    vi.stubGlobal("fetch", sync);
    vi.stubEnv("WAITLIST_GOOGLE_SHEET_URL", "https://example.com/waitlist");

    const result = await joinPartnershipWaitlist("campaign", { message: "" }, signup());

    expect(result.message).toMatch(/closed|not available/);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();
});

it.each([["popeyesuk", "partnership_page"], ["campaign", "partnership:campaign"]])(
    "keeps the source for a legacy open waitlist at %s",
    async (slug, source) => {
        vi.stubEnv("WAITLIST_GOOGLE_SHEET_URL", "");
        mocks.lookup.mockResolvedValue({ slug, content: {} });

        expect(await joinPartnershipWaitlist(slug, { message: "" }, signup())).toMatchObject({
            success: true,
            submittedEmail: "visitor@example.com",
        });
        expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ source }));
    },
);

it("keeps the newsletter signup separate from any campaign waitlist", async () => {
    vi.stubEnv("WAITLIST_GOOGLE_SHEET_URL", "");
    const form = signup();
    form.set("source", "partnership:campaign");

    expect(await joinWaitlist(null, form)).toMatchObject({ success: true });

    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ source: "homepage_popup" }));
    expect(mocks.lookup).not.toHaveBeenCalled();
});

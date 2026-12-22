import { describe, expect, it } from "vitest";
import { CreatePartnershipSchema, DEFAULT_PARTNERSHIP_THEME, UpdatePartnershipSchema } from "@/lib/partnerships/schema";
import { createDefaultPartnership, getPartnershipPublishIssues, isPartnershipReadyToPublish } from "@/components/partnerships/default-content";

import { getPartnershipOptions } from "@/lib/partnerships/options";

describe("partnership page content", () => {
    it("loads older saved content without a theme using the original palette", () => {
        const draft = createDefaultPartnership();
        const { theme: _theme, ...legacyContent } = draft.content;
        const parsed = CreatePartnershipSchema.parse({ ...draft, content: legacyContent });
        expect(parsed.content.theme).toEqual(DEFAULT_PARTNERSHIP_THEME);
    });

    it("preserves custom colors and defaults omitted theme fields", () => {
        const draft = createDefaultPartnership();
        const parsed = CreatePartnershipSchema.parse({ ...draft, content: { ...draft.content, theme: { brandColor: "#123ABC" } } });
        expect(parsed.content.theme).toEqual({ ...DEFAULT_PARTNERSHIP_THEME, brandColor: "#123ABC" });
    });

    it.each(["red", "#fff", "#12345G", "url(https://example.com/image)"])("rejects invalid theme colors: %s", (brandColor) => {
        const draft = createDefaultPartnership();
        draft.content.theme.brandColor = brandColor;
        expect(CreatePartnershipSchema.safeParse(draft).success).toBe(false);
    });

    it("accepts a complete draft and allows empty draft assets and social links", () => {
        expect(CreatePartnershipSchema.safeParse(createDefaultPartnership()).success).toBe(true);
    });

    it("keeps video optional for existing pages and validates supplied YouTube links", () => {
        const draft = createDefaultPartnership();
        const { video: _video, ...legacyContent } = draft.content;
        expect(CreatePartnershipSchema.parse({ ...draft, content: legacyContent }).content.video).toBeUndefined();
        draft.content.video = { youtubeUrl: "https://youtu.be/dQw4w9WgXcQ", title: "Partner DJ mix" };
        expect(CreatePartnershipSchema.parse(draft).content.video).toEqual(draft.content.video);
        draft.content.video.youtubeUrl = "https://www.youtube.com/playlist?list=PLfErMy7vdJ6E.";
        expect(CreatePartnershipSchema.parse(draft).content.video?.youtubeUrl).toBe(draft.content.video.youtubeUrl);
        expect(CreatePartnershipSchema.parse({
            ...draft,
            content: { ...legacyContent, video: { youtubeUrl: "https://youtu.be/dQw4w9WgXcQ" } },
        }).content.video?.title).toBe("");
        draft.content.video = { ...draft.content.video, youtubeUrl: "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ" };
        expect(CreatePartnershipSchema.safeParse(draft).success).toBe(false);
    });

    it.each([
        "2026-11-04T10:00:00.123456+00:00",
        "2026-11-04T10:00:00.123456Z",
        "2026-11-04T11:00:00.123456+01:00",
    ])("accepts the version timestamp %s without changing its precision", (updated_at) => {
        const parsed = UpdatePartnershipSchema.parse({ ...createDefaultPartnership(), updated_at });
        expect(parsed.updated_at).toBe(updated_at);
    });

    it.each([
        "not-a-date",
        "2026-11-04",
        "2026-11-04T10:00:00",
        "2026-11-35T10:00:00+00:00",
    ])("rejects an invalid version timestamp: %s", (updated_at) => {
        expect(UpdatePartnershipSchema.safeParse({ ...createDefaultPartnership(), updated_at }).success).toBe(false);
    });

    it("rejects unsafe press URLs", () => {
        const draft = createDefaultPartnership();
        draft.content.hero.pressHref = "javascript:alert(1)";
        expect(CreatePartnershipSchema.safeParse(draft).success).toBe(false);
    });

    it("rejects unsafe asset URLs", () => {
        const draft = createDefaultPartnership();
        draft.content.hero.partnerLogo = { src: "javascript:alert(1)", alt: "Partner" };
        expect(CreatePartnershipSchema.safeParse(draft).success).toBe(false);
    });

    it.each(["secondPartner", "thirdPartner"] as const)("allows %s in a draft but rejects unsafe logo URLs", (field) => {
        const draft = createDefaultPartnership();
        draft.content.hero[field] = { name: "", logo: { src: "", alt: "" } };
        expect(CreatePartnershipSchema.parse(draft).content.hero[field]).toEqual(draft.content.hero[field]);
        draft.content.hero[field].logo.src = "javascript:alert(1)";
        expect(CreatePartnershipSchema.safeParse(draft).success).toBe(false);
    });

    it.each(["secondPartner", "thirdPartner"] as const)("requires complete assets and copy to publish with %s", (field) => {
        const draft = createDefaultPartnership();
        expect(isPartnershipReadyToPublish(draft)).toMatch(/image/);
        draft.content.hero.background = { src: "/hero.webp", alt: "A hero" };
        draft.content.hero.stationLogo = { src: "/logo.png", alt: "Pie Radio" };
        draft.content.hero.partnerLogo = { src: "/partner.png", alt: "Partner" };
        draft.content.event.flyer = { src: "/flyer.webp", alt: "Event flyer" };
        draft.content.gallery.images = [{ src: "/gallery.webp", alt: "Event" }];
        draft.content.socials.links.forEach((link) => { link.href = "https://example.com"; });
        expect(isPartnershipReadyToPublish(draft)).toBeNull();
        draft.content.hero[field] = { name: " ", logo: { src: "", alt: "" } };
        expect(isPartnershipReadyToPublish(draft)).toContain(field === "secondPartner" ? "second organization’s name" : "third organization’s name");
        draft.content.hero[field].name = "Community Trust";
        expect(isPartnershipReadyToPublish(draft)).toContain(field === "secondPartner" ? "second organization’s logo" : "third organization’s logo");
        draft.content.hero[field].logo = { src: "/trust.png", alt: "Community Trust logo" };
        expect(isPartnershipReadyToPublish(draft)).toBeNull();
    });

    it("keeps legacy features enabled and requires complete fields only for enabled features", () => {
        const draft = createDefaultPartnership();
        const content = draft.content;
        const { options: _options, ...legacy } = content;
        expect(getPartnershipOptions(legacy)).toEqual({ waitlist: "open", pressRelease: true, radioShow: true });
        expect(getPartnershipOptions(content)).toEqual({ waitlist: "off", pressRelease: false, radioShow: false });

        content.hero.background = { src: "/hero.webp", alt: "Hero" };
        content.hero.partnerLogo = { src: "/partner.png", alt: "Partner" };
        content.event.flyer = { src: "/flyer.webp", alt: "Flyer" };
        content.gallery.images = [{ src: "/gallery.webp", alt: "Event" }];
        content.socials.links.forEach((link) => { link.href = "https://example.com"; });
        content.hero.waitlistCta = "";
        content.event.consent = "";
        content.event.emailLabel = "";
        content.hero.pressCta = "";
        content.hero.showDetails = "";

        expect(CreatePartnershipSchema.safeParse(draft).success).toBe(true);
        expect(getPartnershipPublishIssues(draft)).toEqual([]);
        content.options = { waitlist: "closed", pressRelease: false, radioShow: false };
        expect(getPartnershipPublishIssues(draft)).toEqual([]);
        content.options = { waitlist: "open", pressRelease: true, radioShow: true };
        expect(getPartnershipPublishIssues(draft)).toEqual([
            expect.stringContaining("waitlist"),
            expect.stringContaining("press release"),
            expect.stringContaining("radio show"),
        ]);
    });
});

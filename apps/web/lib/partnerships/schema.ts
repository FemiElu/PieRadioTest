import { z } from "zod";
import { getYouTubeMedia } from "./youtube";

const contentHrefSchema = z.string().max(2_048).refine((value) => {
    if (value.trim() === "") return true;
    if (value.startsWith("/") && !value.startsWith("//")) return true;
    try {
        return ["https:", "http:"].includes(new URL(value).protocol);
    } catch {
        return false;
    }
}, "Use a local path or an HTTP(S) URL");

const assetSchema = z.object({
    src: contentHrefSchema,
    alt: z.string().max(300).default(""),
});

const textSchema = (max = 5_000) => z.string().max(max);
const optionalPartnerSchema = z.object({
    name: textSchema(120),
    logo: assetSchema,
}).nullish();

export const DEFAULT_PARTNERSHIP_THEME = {
    pageBackground: "#F7EFE6",
    galleryBackground: "#222222",
    galleryHeadingColor: "#FFFFFF",
    galleryBodyColor: "#FFFFFF",
    surfaceBackground: "#FFFFFF",
    headingColor: "#222222",
    bodyColor: "#222222",
    brandColor: "#FF6A00",
    accentColor: "#A31919",
    ctaBackground: "#FF6A00",
    ctaText: "#FFFFFF",
} as const;

const themeColorSchema = z.string().regex(/^#[\da-fA-F]{6}$/, "Enter a six-digit hex color, such as #FF6A00");
const PartnershipThemeSchema = z.object({
    pageBackground: themeColorSchema.default(DEFAULT_PARTNERSHIP_THEME.pageBackground),
    galleryBackground: themeColorSchema.default(DEFAULT_PARTNERSHIP_THEME.galleryBackground),
    galleryHeadingColor: themeColorSchema.default(DEFAULT_PARTNERSHIP_THEME.galleryHeadingColor),
    galleryBodyColor: themeColorSchema.default(DEFAULT_PARTNERSHIP_THEME.galleryBodyColor),
    surfaceBackground: themeColorSchema.default(DEFAULT_PARTNERSHIP_THEME.surfaceBackground),
    headingColor: themeColorSchema.default(DEFAULT_PARTNERSHIP_THEME.headingColor),
    bodyColor: themeColorSchema.default(DEFAULT_PARTNERSHIP_THEME.bodyColor),
    brandColor: themeColorSchema.default(DEFAULT_PARTNERSHIP_THEME.brandColor),
    accentColor: themeColorSchema.default(DEFAULT_PARTNERSHIP_THEME.accentColor),
    ctaBackground: themeColorSchema.default(DEFAULT_PARTNERSHIP_THEME.ctaBackground),
    ctaText: themeColorSchema.default(DEFAULT_PARTNERSHIP_THEME.ctaText),
}).default(DEFAULT_PARTNERSHIP_THEME);

export const PartnershipContentSchema = z.object({
    theme: PartnershipThemeSchema,
    hero: z.object({
        background: assetSchema,
        stationLogo: assetSchema,
        partnerLogo: assetSchema,
        title: z.string().min(1).max(120),
        accentTitle: z.string().min(1).max(120),
        intro: textSchema(),
        showHeading: textSchema(200),
        showDetails: textSchema(),
        closing: textSchema(),
        capacity: textSchema(500),
        waitlistCta: textSchema(80),
        pressCta: textSchema(80),
        pressHref: contentHrefSchema,
        audioCta: textSchema(80),
        secondPartner: optionalPartnerSchema,
        thirdPartner: optionalPartnerSchema,
    }),
    gallery: z.object({
        eyebrow: textSchema(120),
        title: z.string().min(1).max(120),
        images: z.array(assetSchema).max(12),
    }),
    event: z.object({
        flyer: assetSchema,
        badge: textSchema(120),
        title: z.string().min(1).max(120),
        accentTitle: textSchema(120),
        subtitle: textSchema(300),
        tags: z.array(textSchema(80)).max(8),
        facts: z.array(z.object({
            label: z.string().min(1).max(100),
            value: textSchema(500),
        })).length(3),
        fullNameLabel: textSchema(100),
        fullNamePlaceholder: textSchema(120),
        emailLabel: textSchema(100),
        emailPlaceholder: textSchema(120),
        consent: textSchema(500),
        submitLabel: textSchema(80),
        successTitle: textSchema(120),
        successMessage: textSchema(500),
    }),
    socials: z.object({
        eyebrow: textSchema(120),
        title: z.string().min(1).max(120),
        links: z.array(z.object({
            platform: z.enum(["instagram", "twitter", "facebook"]),
            label: z.string().min(1).max(100),
            href: contentHrefSchema,
        })).length(3),
    }),
    closing: z.object({
        badge: textSchema(120),
        title: z.string().min(1).max(160),
        body: textSchema(800),
    }),
    audio: z.object({
        showName: textSchema(120),
        brandName: textSchema(120),
        description: textSchema(500),
        eyebrow: textSchema(120),
        footer: textSchema(120),
    }),
    video: z.object({
        youtubeUrl: z.string().max(2_048).refine(
            (value) => !value.trim() || getYouTubeMedia(value) !== null,
            "Paste a valid YouTube video or playlist link",
        ),
        title: textSchema(120).default(""),
    }).optional(),
    options: z.object({
        waitlist: z.enum(["off", "open", "closed"]),
        pressRelease: z.boolean(),
        radioShow: z.boolean(),
    }).optional(),
});

export type PartnershipContent = z.infer<typeof PartnershipContentSchema>;

const PartnershipStatusSchema = z.enum(["draft", "published", "archived"]);

export const CreatePartnershipSchema = z.object({
    slug: z.string().min(3).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: z.string().min(3).max(200),
    brand_name: z.string().min(1).max(120),
    description: textSchema(500),
    social_image_url: contentHrefSchema,
    status: PartnershipStatusSchema.default("draft"),
    content: PartnershipContentSchema,
});

export const UpdatePartnershipSchema = CreatePartnershipSchema.extend({
    // PostgREST timestamps include offsets and can have microsecond precision.
    // Keep the original value intact: it is the optimistic concurrency token.
    updated_at: z.string().datetime({ offset: true }),
});

export type CreatePartnershipInput = z.infer<typeof CreatePartnershipSchema>;
export type UpdatePartnershipInput = z.infer<typeof UpdatePartnershipSchema>;

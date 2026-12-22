import { DEFAULT_PARTNERSHIP_THEME, type CreatePartnershipInput } from "@/lib/partnerships/schema";
import { getPartnershipOptions } from "@/lib/partnerships/options";
import { getPartnershipOrganizations } from "@/lib/partnerships/organizations";

export function createDefaultPartnership(): CreatePartnershipInput {
    return {
        slug: "new-partnership",
        title: "New partnership",
        brand_name: "Partner brand",
        description: "",
        social_image_url: "",
        status: "draft",
        content: {
            theme: { ...DEFAULT_PARTNERSHIP_THEME },
            hero: {
                background: { src: "", alt: "" },
                stationLogo: { src: "/assets/logo.png", alt: "Pie Radio logo" },
                partnerLogo: { src: "", alt: "" },
                title: "A Pie Radio partnership",
                accentTitle: "Brand collaboration",
                intro: "Add the partnership introduction here.",
                showHeading: "Featured radio show",
                showDetails: "Add the show schedule, presenters and details here.",
                closing: "Add details about the final event or collaboration here.",
                capacity: "",
                waitlistCta: "Join the Waitlist",
                pressCta: "See Press Release",
                pressHref: "",
                audioCta: "Listen to the Show",
            },
            gallery: { eyebrow: "Sneak Peek", title: "Behind the Scenes", images: [] },
            event: {
                flyer: { src: "", alt: "" },
                badge: "Exclusive Event",
                title: "Partner",
                accentTitle: "Event",
                subtitle: "Pie Radio · Exclusive Live Event",
                tags: ["Live DJ sets", "Special guests"],
                facts: [
                    { label: "Venue", value: "Add venue details" },
                    { label: "Date & Time", value: "Add date and time" },
                    { label: "Entry", value: "Add ticket or entry details" },
                ],
                fullNameLabel: "Full name",
                fullNamePlaceholder: "Your name",
                emailLabel: "Email address",
                emailPlaceholder: "you@example.com",
                consent: "I agree to receive updates about this event.",
                submitLabel: "Join the Waitlist",
                successTitle: "You’re in!",
                successMessage: "We’ll send event updates to your email.",
            },
            socials: {
                eyebrow: "Follow the vibe",
                title: "Stay Connected",
                links: [
                    { platform: "instagram", label: "Instagram", href: "" },
                    { platform: "twitter", label: "X (Twitter)", href: "" },
                    { platform: "facebook", label: "Facebook", href: "" },
                ],
            },
            closing: {
                badge: "Coming Soon",
                title: "Something is on the way",
                body: "Add the closing message for this partnership.",
            },
            audio: {
                showName: "Partner Radio Show",
                brandName: "Partner brand",
                description: "Listen back to the latest episodes of our sponsored show.",
                eyebrow: "Partner Spotlight",
                footer: "Powered by Pie Radio",
            },
            video: { youtubeUrl: "", title: "" },
            options: { waitlist: "off", pressRelease: false, radioShow: false },
        },
    };
}

export function getPartnershipPublishIssues(input: CreatePartnershipInput): string[] {
    const c = input.content;
    const options = getPartnershipOptions(c);
    const issues: string[] = [];
    const [primary] = getPartnershipOrganizations(input);
    const images = [c.hero.background, c.hero.stationLogo, primary.logo, c.event.flyer, ...c.gallery.images];
    if (images.some((image) => !image.src.trim() || !image.alt.trim())) {
        issues.push("Upload every required image and add descriptive alt text before publishing.");
    }
    if (!primary.name.trim()) issues.push("Enter the partner name before publishing.");
    for (const [partner, label] of [[c.hero.secondPartner, "second"], [c.hero.thirdPartner, "third"]] as const) {
        if (!partner) continue;
        if (!partner.name.trim()) issues.push(`Enter the ${label} organization’s name before publishing.`);
        if (!partner.logo.src.trim() || !partner.logo.alt.trim()) {
            issues.push(`Add the ${label} organization’s logo and descriptive alt text before publishing.`);
        }
    }
    if (c.gallery.images.length === 0) issues.push("Add at least one gallery image before publishing.");
    if ([c.hero.intro, c.event.subtitle, c.closing.body].some((value) => !value.trim())) {
        issues.push("Complete the partnership, event and closing copy before publishing.");
    }
    if (options.waitlist === "open" && [
        c.hero.waitlistCta, c.event.fullNameLabel, c.event.emailLabel, c.event.submitLabel, c.event.consent, c.event.successTitle,
    ].some((value) => !value.trim())) {
        issues.push("Complete the waitlist button, form labels, consent and confirmation title before publishing.");
    }
    if (options.pressRelease && (!c.hero.pressCta.trim() || !c.hero.pressHref.trim())) {
        issues.push("Add a press release button label and link before publishing.");
    }
    if (options.radioShow && !c.hero.showDetails.trim()) {
        issues.push("Add the radio show details before publishing.");
    }
    if (c.event.facts.some((fact) => !fact.label.trim() || !fact.value.trim())) {
        issues.push("Complete all three event details before publishing.");
    }
    if (c.socials.links.some((link) => !link.href.trim())) {
        issues.push("Add an approved social link for Instagram, X and Facebook before publishing.");
    }
    return issues;
}

export function isPartnershipReadyToPublish(input: CreatePartnershipInput): string | null {
    return getPartnershipPublishIssues(input)[0] ?? null;
}

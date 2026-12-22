import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { PartnershipPageView } from "@/components/partnerships/partnership-page";
import { createDefaultPartnership } from "@/components/partnerships/default-content";
import type { PartnershipPage } from "@/lib/partnerships/queries";

vi.mock("@/components/shared/show-preview-dialog", () => ({ ShowPreviewDialog: () => null }));

const page = {
    id: "b14a02ac-8727-4a8e-9ed1-29fd2571e329",
    slug: "sample-partner",
    title: "Pie Radio × Sample",
    brand_name: "Sample",
    description: "A sample partnership page",
    social_image_url: "",
    content: { ...createDefaultPartnership().content, options: undefined },
    status: "draft" as const,
    created_by: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    published_at: null,
} satisfies PartnershipPage;

describe("PartnershipPageView", () => {
    it("scopes the saved brand palette to the rendered partnership", () => {
        const themed = { ...page, content: { ...page.content, theme: { ...page.content.theme, brandColor: "#123ABC", pageBackground: "#F0F1F2" } } };
        const { container } = render(React.createElement(PartnershipPageView, { page: themed, preview: true }));
        const root = container.querySelector<HTMLElement>(".partnership-page")!;
        expect(root.style.getPropertyValue("--partnership-brand-color")).toBe("#123ABC");
        expect(root.style.getPropertyValue("--partnership-page-background")).toBe("#F0F1F2");
        expect(document.documentElement.style.getPropertyValue("--partnership-brand-color")).toBe("");
    });

    it("renders the fixed section order and partner supplied content", () => {
        render(React.createElement(PartnershipPageView, { page, preview: true }));
        expect(screen.getByText("A Pie Radio partnership")).toBeInTheDocument();
        expect(screen.getByText("Sample × Pie Radio")).toBeInTheDocument();
        expect(screen.queryByText("×", { exact: true })).not.toBeInTheDocument();
        expect(screen.getByText("Sneak Peek")).toBeInTheDocument();
        expect(screen.getByText("Exclusive Event")).toBeInTheDocument();
        expect(screen.getByText("Stay Connected")).toBeInTheDocument();
        expect(screen.getByText("Something is on the way")).toBeInTheDocument();
        expect(screen.getByText("Waitlist form is disabled in preview.")).toBeInTheDocument();
    });

    it.each([true, false])("renders both organizations in order when preview is %s", (preview) => {
        const content = structuredClone(page.content);
        content.hero.partnerLogo = { src: "/assets/sample.png", alt: "Sample logo" };
        content.hero.secondPartner = { name: "Community Trust", logo: { src: "/assets/trust.png", alt: "Community Trust logo" } };
        render(React.createElement(PartnershipPageView, { page: { ...page, content }, preview }));

        expect(screen.getByText("Sample × Community Trust × Pie Radio")).toBeInTheDocument();
        expect(screen.getAllByRole("img").map(image => image.getAttribute("alt"))).toEqual([
            "Pie Radio logo", "Sample logo", "Community Trust logo",
        ]);
        for (const separator of screen.getAllByText("×", { exact: true })) {
            expect(separator).toHaveAttribute("aria-hidden", "true");
        }
        expect(screen.getAllByText("×", { exact: true })).toHaveLength(2);
    });

    it.each([true, false])("renders three partners and Pie Radio in order when preview is %s", (preview) => {
        const content = structuredClone(page.content);
        content.hero.partnerLogo = { src: "/assets/sample.png", alt: "Sample logo" };
        content.hero.secondPartner = { name: "Community Trust", logo: { src: "/assets/trust.png", alt: "Community Trust logo" } };
        content.hero.thirdPartner = { name: "Event Studio", logo: { src: "/assets/studio.png", alt: "Event Studio logo" } };
        const { rerender } = render(<PartnershipPageView page={{ ...page, content }} preview={preview} />);

        expect(screen.getByText("Sample × Community Trust × Event Studio × Pie Radio")).toBeInTheDocument();
        expect(screen.getAllByRole("img").map(image => image.getAttribute("alt"))).toEqual([
            "Pie Radio logo", "Sample logo", "Community Trust logo", "Event Studio logo",
        ]);
        expect(screen.getAllByText("×", { exact: true })).toHaveLength(3);

        content.hero.secondPartner = null;
        rerender(<PartnershipPageView page={{ ...page, content }} preview={preview} />);
        expect(screen.getByText("Sample × Event Studio × Pie Radio")).toBeInTheDocument();
        expect(screen.queryByRole("img", { name: "Community Trust logo" })).not.toBeInTheDocument();
        expect(screen.getByRole("img", { name: "Event Studio logo" })).toBeInTheDocument();
        expect(screen.getAllByText("×", { exact: true })).toHaveLength(2);
    });

    it.each(["off", "closed", "open"] as const)("renders the event flyer when the waitlist is %s", (waitlist) => {
        const content = createDefaultPartnership().content;
        content.options = { waitlist, pressRelease: false, radioShow: false };
        content.event.flyer = { src: "/assets/event.webp", alt: "Event flyer" };
        content.hero.pressHref = "/press";
        render(<PartnershipPageView page={{ ...page, content }} />);

        expect(screen.getByRole("img", { name: "Event flyer" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "See Press Release" })).not.toBeInTheDocument();
        expect(screen.queryByText("Featured radio show")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Listen to the Show" })).not.toBeInTheDocument();
        if (waitlist === "open") {
            expect(screen.getByRole("link", { name: "Join the Waitlist" })).toHaveAttribute("href", "#waitlist");
            expect(screen.getByLabelText("Email address")).toBeInTheDocument();
        } else {
            expect(screen.queryByRole("link", { name: "Join the Waitlist" })).not.toBeInTheDocument();
            expect(screen.queryByLabelText("Email address")).not.toBeInTheDocument();
        }
        expect(Boolean(screen.queryByText("Sign-ups are closed."))).toBe(waitlist === "closed");
    });

    it("shows the featured show and press release and offers audio after a mix is published", () => {
        const content = createDefaultPartnership().content;
        content.options = { waitlist: "off", pressRelease: true, radioShow: true };
        content.hero.pressHref = "/press";
        const props = { page: { ...page, content }, preview: true };
        const { rerender } = render(<PartnershipPageView {...props} />);
        expect(screen.getByText("Featured radio show")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "See Press Release" })).toHaveAttribute("href", "/press");
        expect(screen.queryByRole("button", { name: "Listen to the Show" })).not.toBeInTheDocument();

        rerender(<PartnershipPageView {...props} hasPublishedMixes />);
        expect(screen.getByRole("button", { name: "Listen to the Show" })).toBeInTheDocument();
    });

    it("shows an optional video independently of the radio show and loads the player without autoplay", () => {
        const content = createDefaultPartnership().content;
        const { rerender } = render(<PartnershipPageView page={{ ...page, content }} preview />);
        expect(document.querySelector("#featured-video")).not.toBeInTheDocument();

        content.video = { youtubeUrl: "https://youtu.be/dQw4w9WgXcQ", title: "Partner DJ mix" };
        rerender(<PartnershipPageView page={{ ...page, content }} preview />);
        expect(screen.getByRole("heading", { name: "Partner DJ mix" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Listen to the Show" })).not.toBeInTheDocument();
        expect(screen.getByTitle("Partner DJ mix")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
        expect(screen.getByTitle("Partner DJ mix")).toHaveAttribute("loading", "lazy");
        expect(screen.getByRole("link", { name: "Watch on YouTube" })).toHaveAttribute("href", "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    });

    it("renders a playlist player and a playlist fallback link", () => {
        const content = createDefaultPartnership().content;
        content.video = { youtubeUrl: "https://www.youtube.com/playlist?list=PLfErMy7vdJ6E.", title: "" };
        render(<PartnershipPageView page={{ ...page, content }} preview />);

        expect(screen.getByText("Featured playlist")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Watch the playlist" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Open playlist on YouTube" })).toHaveAttribute("href", "https://www.youtube.com/playlist?list=PLfErMy7vdJ6E");
        expect(screen.getByTitle("Watch the playlist")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed?listType=playlist&list=PLfErMy7vdJ6E");
    });
});

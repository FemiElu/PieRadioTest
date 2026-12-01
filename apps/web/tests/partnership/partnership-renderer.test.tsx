import { render, screen } from "@testing-library/react";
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
    content: createDefaultPartnership().content,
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
});

import { render, screen } from "@testing-library/react";
import PartnershipBySlugPage from "@/app/partnerships/[slug]/page";
import PopeyesUkPage from "@/app/popeyesuk/page";
import { createDefaultPartnership } from "@/components/partnerships/default-content";

const db = vi.hoisted(() => ({ eq: vi.fn(), maybeSingle: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({
  from: () => ({ select: () => ({ eq: db.eq }) }),
}) }));
vi.mock("@/components/shared/show-preview-dialog", () => ({ ShowPreviewDialog: () => null }));

beforeEach(() => {
  vi.clearAllMocks();
  const { content } = createDefaultPartnership();
  content.hero.title = "Turning Up the Flavor.";
  content.hero.accentTitle = "Turning Up the Volume.";
  content.hero.partnerLogo = { src: "/assets/popeyeUse.png", alt: "Popeyes Louisiana Kitchen logo" };
  content.event.title = "Feel The";
  content.event.accentTitle = "Heat";
  db.eq.mockReturnValue({ eq: db.eq, maybeSingle: db.maybeSingle });
  db.maybeSingle.mockResolvedValue({
    data: { slug: "popeyesuk", status: "published", brand_name: "Popeyes® UK", content },
    error: null,
  });
});

describe("PopeyesUkPage", () => {
  it.each([
    ["/popeyesuk", PopeyesUkPage],
    ["/partnerships/popeyesuk", () => PartnershipBySlugPage({ params: Promise.resolve({ slug: "popeyesuk" }) })],
  ] as const)("renders the original one-organization campaign on %s", async (_path, loadPage) => {
    render(await loadPage());

    expect(screen.getByRole("heading", { name: /turning up the flavor\. turning up the volume\./i })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Popeyes Louisiana Kitchen logo" })).toBeInTheDocument();
    expect(screen.getByText("Popeyes® UK × Pie Radio")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Join the Waitlist" })).toHaveAttribute("href", "#waitlist");
    expect(screen.getByRole("button", { name: "Join the Waitlist" })).toBeInTheDocument();
    expect(db.eq).toHaveBeenCalledWith("slug", "popeyesuk");
    expect(db.eq).toHaveBeenCalledWith("status", "published");
  });
});



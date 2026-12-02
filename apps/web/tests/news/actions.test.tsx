import {
  fireEvent,
  render,
  screen,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NewsShareButton } from "@/components/news/news-share-button";
import { SaveArticleButton } from "@/components/news/save-button";
import { getNewsArticleUrl } from "@/lib/news/links";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
afterEach(cleanup);
beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, "share", {
    configurable: true,
    value: undefined,
  });
});
describe("news actions", () => {
  it("shares the stored slug on the public site", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });
    render(
      <NewsShareButton
        article={{ title: "A different headline", slug: "original-slug" }}
      />,
    );
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({
        title: "A different headline",
        url: "https://www.pieradio.co.uk/news/original-slug",
      }),
    );
    expect(getNewsArticleUrl("a/b")).toContain("a%2Fb");
  });
  it("provides a selectable URL and working copy fallback", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    render(<NewsShareButton article={{ title: "Story", slug: "story" }} />);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByLabelText("Article link")).toHaveValue(
      getNewsArticleUrl("story"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(getNewsArticleUrl("story")),
    );
  });
  it("quietly handles native share cancellation", async () => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: vi
        .fn()
        .mockRejectedValue(new DOMException("Cancelled", "AbortError")),
    });
    render(<NewsShareButton article={{ title: "Story", slug: "story" }} />);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(navigator.share).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("keeps a saved article across remounts and supports removal", async () => {
    const first = render(<SaveArticleButton id="article-id" />);
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    expect(screen.getByRole("button", { name: "Saved" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    first.unmount();
    render(<SaveArticleButton id="article-id" />);
    fireEvent.click(await screen.findByRole("button", { name: "Saved" }));
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});

it("does not confirm a save when browser storage rejects the write", async () => {
  const write = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw new DOMException("Storage blocked", "SecurityError");
    });
  render(<SaveArticleButton id="blocked" />);
  fireEvent.click(await screen.findByRole("button", { name: "Save" }));
  expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  write.mockRestore();
});

it("updates save state when another tab changes storage", async () => {
  render(<SaveArticleButton id="another-tab" />);
  await screen.findByRole("button", { name: "Save" });
  localStorage.setItem("pie.news.saved.v1.another-tab", String(Date.now()));
  fireEvent(window, new StorageEvent("storage"));
  expect(screen.getByRole("button", { name: "Saved" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

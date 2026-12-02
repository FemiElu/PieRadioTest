import { Share, Alert } from "react-native";
import { shareNewsArticle } from "@/lib/news/share";

describe("news sharing", () => {
  afterEach(() => jest.restoreAllMocks());
  it("includes the public URL even when the headline differs from the slug", async () => {
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: Share.sharedAction });
    await shareNewsArticle({
      title: "Updated headline",
      slug: "original-slug",
    });
    expect(share).toHaveBeenCalledWith({
      message:
        "Updated headline\n\nhttps://www.pieradio.co.uk/news/original-slug",
    });
  });
  it("reports share errors", async () => {
    jest.spyOn(Share, "share").mockRejectedValue(new Error("Unavailable"));
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await shareNewsArticle({ title: "Story", slug: "story" });
    expect(alert).toHaveBeenCalled();
  });
});

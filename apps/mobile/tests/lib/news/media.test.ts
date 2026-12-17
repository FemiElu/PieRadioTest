import {
  getYouTubeVideoId,
  resolveNewsImageUrl,
  resolveNewsLinkUrl,
} from "@/lib/news/media";

describe("news media URLs", () => {
  it("resolves public covers and legacy website assets", () => {
    expect(resolveNewsImageUrl(" https://images.example.com/cover.jpg ")).toBe(
      "https://images.example.com/cover.jpg",
    );
    expect(resolveNewsImageUrl("/assets/popeyes_manchester_0001.webp")).toBe(
      "https://www.pieradio.co.uk/assets/popeyes_manchester_0001.webp",
    );
  });

  it.each([
    null,
    "",
    " ",
    "broken",
    "https://",
    "file:///private/picture",
    "javascript:alert(1)",
    "data:image/png;base64,test",
    "https://user:password@example.com/image.jpg",
  ])("does not load invalid media: %s", (url) => {
    expect(resolveNewsImageUrl(url)).toBeNull();
    expect(resolveNewsLinkUrl(url)).toBeNull();
  });

  it.each([
    "dbII-NbH7BY",
    "https://www.youtube.com/watch?v=dbII-NbH7BY&feature=share",
    "https://youtu.be/dbII-NbH7BY?si=abc",
    "https://m.youtube.com/watch?v=dbII-NbH7BY",
    "https://www.youtube.com/embed/dbII-NbH7BY",
    "https://www.youtube.com/shorts/dbII-NbH7BY",
    "https://www.youtube.com/live/dbII-NbH7BY",
  ])("normalizes existing video URLs: %s", (url) => {
    expect(getYouTubeVideoId(url)).toBe("dbII-NbH7BY");
  });

  it.each([
    "https://youtube.com.evil.test/watch?v=dbII-NbH7BY",
    "https://example.com/dbII-NbH7BY",
    "https://youtu.be/short",
    "javascript:dbII-NbH7BY",
  ])("rejects non-video destinations: %s", (url) => {
    expect(getYouTubeVideoId(url)).toBeNull();
  });
});

import { Alert, Linking } from "react-native";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { ArticleImage } from "@/components/news/ArticleImage";
import { ArticleBody } from "@/components/news/ArticleBody";
import { NewsListItem } from "@/components/news/NewsListItem";
import { NewsHero } from "@/components/news/NewsHero";
import { articleFixture } from "../fixtures/news";

describe("news imagery and actions", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("renders a relative cover, handles failure, and retries when the article changes", () => {
    const { rerender } = render(
      <ArticleImage
        uri="/assets/cover.webp"
        alt="Story cover"
        variant="body"
      />,
    );
    const cover = screen.getByLabelText("Story cover");
    expect(cover.props.source).toEqual({
      uri: "https://www.pieradio.co.uk/assets/cover.webp",
    });
    expect(cover.props.resizeMode).toBe("contain");
    fireEvent(cover, "error");
    expect(
      screen.getByLabelText("Story cover. Image unavailable."),
    ).toBeTruthy();
    rerender(
      <ArticleImage
        uri="https://example.com/new.jpg"
        alt="New cover"
        variant="body"
      />,
    );
    expect(screen.getByLabelText("New cover").props.source.uri).toBe(
      "https://example.com/new.jpg",
    );
  });

  it("shows a neutral placeholder for an absent cover", () => {
    render(<ArticleImage uri={null} alt="Story cover" variant="thumbnail" />);
    expect(
      screen.getByLabelText("Story cover. Image unavailable."),
    ).toBeTruthy();
  });

  it("shares and saves without triggering article navigation", async () => {
    const article = articleFixture();
    const onPress = jest.fn();
    const onShare = jest.fn();
    const onToggleBookmark = jest.fn();
    render(
      <NewsListItem
        article={article}
        onPress={onPress}
        onShare={onShare}
        onToggleBookmark={onToggleBookmark}
        isBookmarked={false}
      />,
    );
    expect(screen.getByLabelText(article.title).props.source.uri).toBe(
      article.cover_image_url,
    );
    fireEvent.press(
      screen.getByRole("button", { name: `Share article ${article.title}` }),
    );
    fireEvent.press(
      screen.getByRole("button", { name: `Save article ${article.title}` }),
    );
    await waitFor(() =>
      expect(onToggleBookmark).toHaveBeenCalledWith(article.slug),
    );
    expect(onShare).toHaveBeenCalledWith(article);
    expect(onPress).not.toHaveBeenCalled();
    fireEvent.press(
      screen.getByRole("button", { name: `Open article ${article.title}` }),
    );
    expect(onPress).toHaveBeenCalledWith(article.slug);
  });

  it("exposes the saved state and reports persistence errors", async () => {
    const article = articleFixture();
    const alert = jest.spyOn(Alert, "alert");
    render(
      <NewsListItem
        article={article}
        onPress={jest.fn()}
        onShare={jest.fn()}
        onToggleBookmark={jest.fn().mockRejectedValue(new Error("Disk full"))}
        isBookmarked
      />,
    );
    const save = screen.getByRole("button", {
      name: `Unsave article ${article.title}`,
    });
    expect(save.props.accessibilityState.selected).toBe(true);
    fireEvent.press(save);
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith("Unable to save", expect.any(String)),
    );
  });

  it("does not label ordinary featured articles as breaking", () => {
    render(
      <NewsHero
        articles={[articleFixture({ tier: "update" })]}
        onPress={jest.fn()}
      />,
    );
    expect(screen.queryByText(/BREAKING/i)).toBeNull();
    expect(screen.getByLabelText(articleFixture().title)).toBeTruthy();
  });
});

describe("native article body", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("renders multiple direct and reference images and working prose links", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    render(
      <ArticleBody
        content={
          "# A headline\n\nSome **bold** text and [more information](/news/music-story).\n\n![First photo](/assets/one.webp)\n\n![Second photo][photo]\n\n[photo]: https://example.com/two.jpg"
        }
      />,
    );
    expect(screen.getByText("A headline")).toBeTruthy();
    expect(screen.getByLabelText("First photo").props.source.uri).toBe(
      "https://www.pieradio.co.uk/assets/one.webp",
    );
    expect(screen.getByLabelText("Second photo").props.source.uri).toBe(
      "https://example.com/two.jpg",
    );
    fireEvent.press(screen.getByRole("link", { name: "more information" }));
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith(
        "https://www.pieradio.co.uk/news/music-story",
      ),
    );
  });

  it("preserves images nested in emphasis and text links", () => {
    render(
      <ArticleBody
        content={
          "**![Artist portrait](https://example.com/artist.jpg)**\n\n[See ![Concert](https://example.com/concert.jpg) gallery](https://example.com/gallery)"
        }
      />,
    );
    expect(screen.getByLabelText("Artist portrait").props.source.uri).toBe(
      "https://example.com/artist.jpg",
    );
    expect(
      screen
        .getAllByLabelText("Concert")
        .some(
          (element) =>
            element.props.source?.uri === "https://example.com/concert.jpg",
        ),
    ).toBe(true);
  });

  it("renders a video-only DJ mix once and opens the correct video", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    render(
      <ArticleBody
        content="::youtube[https://youtu.be/dbII-NbH7BY]"
        youtubeUrl="https://www.youtube.com/watch?v=dbII-NbH7BY"
      />,
    );
    const videos = screen.getAllByRole("link", {
      name: "Watch video on YouTube",
    });
    expect(videos).toHaveLength(1);
    expect(screen.queryByText(/::youtube/)).toBeNull();
    fireEvent.press(videos[0]);
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith(
        "https://www.youtube.com/watch?v=dbII-NbH7BY",
      ),
    );
  });

  it("does not make unsafe destinations interactive and reports link-open failures", async () => {
    const open = jest
      .spyOn(Linking, "openURL")
      .mockRejectedValue(new Error("No browser"));
    const alert = jest.spyOn(Alert, "alert");
    render(
      <ArticleBody content="[Unsafe](javascript:alert) and [Official](https://www.pieradio.co.uk)" />,
    );
    expect(screen.queryByRole("link", { name: "Unsafe" })).toBeNull();
    fireEvent.press(screen.getByRole("link", { name: "Official" }));
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "Unable to open link",
        expect.any(String),
        expect.any(Array),
      ),
    );
    expect(open).toHaveBeenCalledTimes(1);
  });
});

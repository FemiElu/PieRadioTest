import { Share } from "react-native";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import NewsDetailScreen from "@/app/news/[slug]";
import { fetchPublishedArticleBySlug } from "@/lib/news/queries";

jest.mock("expo-router", () => ({
  Stack: {
    Screen: () => null,
  },
  useLocalSearchParams: jest.fn(() => ({ slug: "daily-headline" })),
}));

jest.mock("@/components/news/NewsStatusBar", () => ({
  NewsStatusBar: () => null,
}));

jest.mock("@/lib/news/queries", () => ({
  fetchPublishedArticleBySlug: jest.fn(),
}));
jest.mock("@/lib/news/preferences", () => ({
  loadNewsPreferences: jest.fn(async () => ({
    selectedCategory: "all",
    bookmarkedSlugs: [],
  })),
  saveNewsPreferences: jest.fn(async () => undefined),
  toggleBookmarkedSlug: jest.fn((preferences, slug) => ({
    ...preferences,
    bookmarkedSlugs: [...preferences.bookmarkedSlugs, slug],
  })),
}));

const mockedFetchBySlug = fetchPublishedArticleBySlug as jest.MockedFunction<
  typeof fetchPublishedArticleBySlug
>;

describe("News detail", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders fetched article content", async () => {
    mockedFetchBySlug.mockResolvedValue({
      id: "1",
      slug: "daily-headline",
      title: "Daily Headline",
      content: "Long-form article content.",
      summary: "Summary",
      cover_image_url: null,
      author_name: "Editorial Team",
      tier: "breaking",
      category: "News",
      is_featured: false,
      published_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      audio_preview_url: null,
      youtube_url: null,
      external_url: null,
    });

    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: Share.sharedAction });
    render(<NewsDetailScreen />);

    await waitFor(
      () => expect(screen.getByText("Daily Headline")).toBeTruthy(),
      { timeout: 5000 },
    );
    fireEvent.press(screen.getByText("Share"));
    expect(share).toHaveBeenCalledWith({
      message:
        "Daily Headline\n\nhttps://www.pieradio.co.uk/news/daily-headline",
    });
    share.mockRestore();
    expect(screen.getByText("Long-form article content.")).toBeTruthy();
  });

  it("renders empty-state error for missing article", async () => {
    mockedFetchBySlug.mockResolvedValue(null);

    render(<NewsDetailScreen />);

    await waitFor(() =>
      expect(screen.getByText("Unable to open article")).toBeTruthy(),
    );
    expect(screen.getByText("Article not found.")).toBeTruthy();
  });
});

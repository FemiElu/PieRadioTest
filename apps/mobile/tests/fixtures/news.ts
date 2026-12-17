import type { NewsArticleDetail } from "@/lib/news/types";

export function articleFixture(
  overrides: Partial<NewsArticleDetail> = {},
): NewsArticleDetail {
  return {
    id: "news-1",
    slug: "music-story",
    title: "The latest from Manchester music",
    summary: "Meet the artists shaping the city.",
    content: "First paragraph.\n\nSecond paragraph.",
    cover_image_url: "https://example.com/music.jpg",
    author_name: "Pie Radio",
    tier: "update",
    category: "Music",
    is_featured: false,
    published_at: "2026-11-18T12:00:00Z",
    created_at: "2026-11-18T12:00:00Z",
    audio_preview_url: null,
    youtube_url: null,
    external_url: null,
    ...overrides,
  };
}

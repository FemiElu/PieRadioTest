import type { Database } from "@packages/types";

export type NewsTier =
  | "breaking"
  | "trending"
  | "update"
  | "archive"
  | "audio"
  | "poll"
  | "sponsor";
export type NewsStatus = "draft" | "published" | "archived";

export type NewsArticleRow =
  Database["public"]["Tables"]["news_articles"]["Row"];

export interface NewsArticleCard {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  cover_image_url: string | null;
  author_name: string | null;
  tier: NewsTier;
  category: string | null;
  is_featured: boolean;
  published_at: string | null;
  created_at: string | null;
}

export interface NewsArticleDetail extends NewsArticleCard {
  content: string;
  audio_preview_url: string | null;
  youtube_url: string | null;
  external_url: string | null;
}

export function toNewsArticleCard(row: NewsArticleCard): NewsArticleCard {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    cover_image_url: row.cover_image_url,
    author_name: row.author_name,
    tier: row.tier,
    category: row.category,
    is_featured: row.is_featured,
    published_at: row.published_at,
    created_at: row.created_at,
  };
}

export function toNewsArticleDetail(row: NewsArticleDetail): NewsArticleDetail {
  return {
    ...toNewsArticleCard(row),
    content: row.content,
    audio_preview_url: row.audio_preview_url,
    youtube_url: row.youtube_url ?? null,
    external_url: row.external_url ?? null,
  };
}

export function isNewsPage(
  value: unknown,
): value is { articles: NewsArticleCard[]; total: number } {
  if (!value || typeof value !== "object") return false;
  const page = value as { articles?: unknown; total?: unknown };
  return (
    typeof page.total === "number" &&
    Number.isFinite(page.total) &&
    page.total >= 0 &&
    Array.isArray(page.articles) &&
    page.articles.every(
      (article) =>
        article &&
        typeof article.id === "string" &&
        typeof article.slug === "string" &&
        typeof article.title === "string" &&
        typeof article.tier === "string" &&
        (article.summary === null || typeof article.summary === "string") &&
        (article.cover_image_url === null ||
          typeof article.cover_image_url === "string"),
    )
  );
}

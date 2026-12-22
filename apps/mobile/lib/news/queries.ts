import { readPublic, ContentReadError } from "@/lib/data/request";
import { supabase } from "@/lib/supabase";
import {
  toNewsArticleCard,
  toNewsArticleDetail,
  type NewsArticleCard,
  type NewsArticleDetail,
} from "@/lib/news/types";

const LIST_COLUMNS =
  "id,slug,title,summary,cover_image_url,author_name,tier,category,is_featured,published_at,created_at";
const DETAIL_COLUMNS =
  "id,slug,title,content,summary,cover_image_url,author_name,tier,category,is_featured,published_at,created_at,audio_preview_url,youtube_url,external_url";

export async function fetchPublishedNewsCardsPage({
  page = 1,
  limit = 12,
  category = "all",
  search = "",
  signal,
}: {
  page?: number;
  limit?: number;
  category?: string;
  search?: string;
  signal?: AbortSignal;
}): Promise<{ articles: NewsArticleCard[]; total: number }> {
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = supabase
    .from("news_articles")
    .select(LIST_COLUMNS, { count: "exact" })
    .eq("status", "published")
    .order("published_at", { ascending: false, nullsFirst: false });

  if (category !== "all") {
    query = query.eq("category", category);
  }

  if (search.trim()) {
    query = query.or(`title.ilike.%${search}%,summary.ilike.%${search}%`);
  }

  const ranged = query.range(from, to);
  const { data, error, count, status } = await (signal
    ? ranged.abortSignal(signal)
    : ranged);

  if (error) {
    throw new ContentReadError("news", status === 0 || status >= 500);
  }

  return {
    articles: (data ?? []).map((row) => toNewsArticleCard(row)),
    total: count ?? 0,
  };
}

export async function fetchPublishedArticleBySlug(
  slug: string,
): Promise<NewsArticleDetail | null> {
  return readPublic("news", async (signal) => {
    const { data, error, status } = await supabase
      .from("news_articles")
      .select(DETAIL_COLUMNS)
      .eq("status", "published")
      .eq("slug", slug)
      .abortSignal(signal)
      .maybeSingle();
    if (error)
      throw new ContentReadError("this article", status === 0 || status >= 500);
    return data ? toNewsArticleDetail(data) : null;
  });
}

export async function fetchFeaturedArticle(): Promise<NewsArticleCard | null> {
  return readPublic("news", async (signal) => {
    const featured = await supabase
      .from("news_articles")
      .select(LIST_COLUMNS)
      .eq("status", "published")
      .eq("is_featured", true)
      .order("published_at", { ascending: false, nullsFirst: false })
      .limit(1)
      .abortSignal(signal)
      .maybeSingle();
    if (featured.error)
      throw new ContentReadError("news", featured.status === 0 || featured.status >= 500);
    if (featured.data) return toNewsArticleCard(featured.data);

    const latest = await supabase
      .from("news_articles")
      .select(LIST_COLUMNS)
      .eq("status", "published")
      .order("published_at", { ascending: false, nullsFirst: false })
      .limit(1)
      .abortSignal(signal)
      .maybeSingle();
    if (latest.error)
      throw new ContentReadError("news", latest.status === 0 || latest.status >= 500);
    return latest.data ? toNewsArticleCard(latest.data) : null;
  });
}

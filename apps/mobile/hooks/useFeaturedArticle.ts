import { useEffect, useState } from "react";
import { fetchFeaturedArticle } from "@/lib/news/queries";
import type { NewsArticleCard } from "@/lib/news/types";
import { supabase } from "@/lib/supabase";

// In-memory cache to prevent unnecessary network requests on component remounts
let featuredCache: NewsArticleCard | null = null;
let cacheTimestamp = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export function useFeaturedArticle() {
  const [featured, setFeatured] = useState<NewsArticleCard | null>(featuredCache);
  const [loading, setLoading] = useState(!featuredCache);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchFeatured() {
      const now = Date.now();
      if (featuredCache && now - cacheTimestamp < CACHE_TTL) {
        setFeatured(featuredCache);
        setLoading(false);
        return;
      }

      try {
        setError(null);
        const data = await fetchFeaturedArticle();
        if (data) {
          featuredCache = data;
          cacheTimestamp = now;
          setFeatured(data);
        } else {
          featuredCache = null;
          setFeatured(null);
        }
      } catch (err: any) {
        console.error("Error fetching featured article:", err);
        if (featuredCache) {
          setFeatured(featuredCache);
        } else {
          setError("Network error: " + err.message);
        }
      } finally {
        setLoading(false);
      }
    }

    fetchFeatured();

    // Subscribe to news changes to refetch in real-time
    const channel = supabase
      .channel("mobile_featured_news")
      .on("postgres_changes", { event: "*", schema: "public", table: "news_articles" }, () => {
        // Clear cache timestamp to force network request on change
        cacheTimestamp = 0;
        fetchFeatured();
      })
      .subscribe();

    return () => {
      if (typeof supabase.removeChannel === "function") {
        supabase.removeChannel(channel);
      }
    };
  }, []);

  return { featured, loading, error };
}

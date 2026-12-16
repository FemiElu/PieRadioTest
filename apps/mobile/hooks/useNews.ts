import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { supabase } from "@/lib/supabase";
import { fetchPublishedNewsCardsPage } from "@/lib/news/queries";
import {
  loadNewsPreferences,
  saveNewsPreferences,
  toggleBookmarkedSlug,
  type NewsPreferences,
} from "@/lib/news/preferences";
import type { NewsArticleCard } from "@/lib/news/types";

type UseNewsState = {
  featured: NewsArticleCard | null;
  articles: NewsArticleCard[];
  total: number;
  fetchedCount: number;
};

const NEWS_CACHE_KEY = "news-mvp";
const newsCache = new Map<string, UseNewsState>();
const PAGE_SIZE = 12;

export function __resetNewsCacheForTests() {
  newsCache.clear();
}

function pickFeatured(articles: NewsArticleCard[]): NewsArticleCard | null {
  return (
    articles.find(
      (article) => article.tier === "breaking" || article.tier === "trending",
    ) ??
    articles[0] ??
    null
  );
}

export function useNews() {
  const [state, setState] = useState<UseNewsState>({
    featured: null,
    articles: [],
    total: 0,
    fetchedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [prefsReady, setPrefsReady] = useState(false);
  const [preferences, setPreferences] = useState<NewsPreferences>({
    selectedCategory: "all",
    bookmarkedSlugs: [],
  });
  const [searchTerm, setSearchTerm] = useState("");
  const stateRef = useRef(state);
  const preferencesRef = useRef(preferences);
  const mountedRef = useRef(true);
  const requestEpoch = useRef(0);
  const morePending = useRef(false);
  const pageRef = useRef(1);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestEpoch.current++;
    };
  }, []);

  const fetchPage = useCallback(
    async (targetPage: number, isManualRefresh: boolean) => {
      const epoch =
        targetPage === 1 ? ++requestEpoch.current : requestEpoch.current;
      const isCurrent = () =>
        mountedRef.current && epoch === requestEpoch.current;
      const canUseCache =
        targetPage === 1 &&
        preferences.selectedCategory === "all" &&
        searchTerm.trim() === "";
      if (canUseCache && newsCache.has(NEWS_CACHE_KEY) && !isManualRefresh) {
        stateRef.current = newsCache.get(NEWS_CACHE_KEY)!;
        setState(stateRef.current);
        setLoading(false);
      } else if (targetPage === 1) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      if (isManualRefresh) {
        setRefreshing(true);
      }

      try {
        setError(null);
        const result = await fetchPublishedNewsCardsPage({
          page: targetPage,
          limit: PAGE_SIZE,
          category: preferences.selectedCategory,
          search: searchTerm.trim(),
        });
        if (!isCurrent()) return;

        const raw = result.articles;
        const featured =
          targetPage === 1 ? pickFeatured(raw) : stateRef.current.featured;
        const pageItems =
          targetPage === 1 && featured
            ? raw.filter((article) => article.id !== featured.id)
            : raw;
        const merged =
          targetPage === 1
            ? pageItems
            : [...stateRef.current.articles, ...pageItems];
        const fetchedCount =
          (targetPage === 1 ? 0 : stateRef.current.fetchedCount) + raw.length;
        const next = {
          featured,
          articles: Array.from(
            new Map(merged.map((article) => [article.id, article])).values(),
          ),
          total: result.total,
          // An empty page can occur after editorial changes; do not loop forever.
          fetchedCount: raw.length ? fetchedCount : result.total,
        };

        if (canUseCache && targetPage === 1) {
          newsCache.set(NEWS_CACHE_KEY, next);
        }

        stateRef.current = next;
        setState(next);
        pageRef.current = targetPage;
      } catch (err: unknown) {
        if (!isCurrent()) return;
        if (canUseCache && newsCache.has(NEWS_CACHE_KEY) && targetPage === 1) {
          const cached = newsCache.get(NEWS_CACHE_KEY)!;
          stateRef.current = cached;
          setState(cached);
          setError(null);
        } else {
          setError(err instanceof Error ? err.message : "Failed to load news.");
        }
      } finally {
        if (isCurrent()) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [preferences.selectedCategory, searchTerm],
  );

  const reloadPreferences = useCallback(async () => {
    try {
      const saved = await loadNewsPreferences();
      if (mountedRef.current) {
        preferencesRef.current = saved;
        setPreferences(saved);
      }
    } catch {
      // A storage read failure should not prevent reading published news.
    } finally {
      if (mountedRef.current) setPrefsReady(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reloadPreferences();
    }, [reloadPreferences]),
  );

  useEffect(() => {
    if (!prefsReady) return;
    fetchPage(1, false);
  }, [prefsReady, preferences.selectedCategory, searchTerm, fetchPage]);

  useEffect(() => {
    if (!prefsReady) return;

    const channel = supabase
      .channel("mobile_news_feed")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "news_articles" },
        () => {
          fetchPage(1, false);
        },
      )
      .subscribe();

    const interval = setInterval(
      () => {
        fetchPage(1, false);
      },
      5 * 60 * 1000,
    );

    return () => {
      clearInterval(interval);
      if (typeof supabase.removeChannel === "function") {
        supabase.removeChannel(channel);
      }
    };
  }, [fetchPage, prefsReady]);

  const refresh = useCallback(async () => {
    await fetchPage(1, true);
  }, [fetchPage]);

  const loadMore = useCallback(async () => {
    if (
      loading ||
      loadingMore ||
      morePending.current ||
      stateRef.current.fetchedCount >= stateRef.current.total
    )
      return;
    morePending.current = true;
    try {
      await fetchPage(pageRef.current + 1, false);
    } finally {
      morePending.current = false;
    }
  }, [fetchPage, loading, loadingMore]);

  const setCategory = useCallback((category: string) => {
    const next = { ...preferencesRef.current, selectedCategory: category };
    preferencesRef.current = next;
    setPreferences(next);
    saveNewsPreferences(next).catch(() => undefined);
  }, []);

  const toggleBookmark = useCallback(async (slug: string) => {
    const previous = preferencesRef.current;
    const next = toggleBookmarkedSlug(previous, slug);
    preferencesRef.current = next;
    setPreferences(next);
    try {
      await saveNewsPreferences(next);
    } catch (error) {
      if (mountedRef.current && preferencesRef.current === next) {
        preferencesRef.current = previous;
        setPreferences(previous);
      }
      throw error;
    }
  }, []);

  return useMemo(
    () => ({
      featured: state.featured,
      articles: state.articles,
      loading,
      loadingMore,
      error,
      refreshing,
      hasMore: state.fetchedCount < state.total,
      selectedCategory: preferences.selectedCategory,
      bookmarkedSlugs: preferences.bookmarkedSlugs,
      searchTerm,
      setSearchTerm,
      setCategory,
      toggleBookmark,
      reloadPreferences,
      refresh,
      loadMore,
    }),
    [
      state.featured,
      state.articles,
      loading,
      loadingMore,
      error,
      refreshing,
      preferences.selectedCategory,
      preferences.bookmarkedSlugs,
      searchTerm,
      setCategory,
      toggleBookmark,
      reloadPreferences,
      refresh,
      loadMore,
    ],
  );
}

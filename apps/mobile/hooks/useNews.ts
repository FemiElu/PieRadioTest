import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  loadPublicData,
  invalidatePublicData,
  __resetPublicCacheForTests,
} from "@/lib/data/public-cache";
import { isNewsPage } from "@/lib/news/types";
import { useDataRenderTiming } from "./useDataRenderTiming";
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

const PAGE_SIZE = 12;

export function __resetNewsCacheForTests() {
  __resetPublicCacheForTests();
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
  const preferencesReady = useRef(false);
  const categoryEdited = useRef(false);
  const activeQuery = useRef("");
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
  useDataRenderTiming(
    "news",
    JSON.stringify([preferences.selectedCategory, searchTerm]),
    !loading && !error,
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestEpoch.current++;
    };
  }, []);

  const fetchPage = useCallback(
    async (targetPage: number, force: boolean) => {
      const epoch =
        targetPage === 1 ? ++requestEpoch.current : requestEpoch.current;
      const isCurrent = () =>
        mountedRef.current && epoch === requestEpoch.current;
      const search = searchTerm.trim();
      const query = JSON.stringify([preferences.selectedCategory, search]);
      if (targetPage === 1 && activeQuery.current !== query) {
        activeQuery.current = query;
        stateRef.current = {
          featured: null,
          articles: [],
          total: 0,
          fetchedCount: 0,
        };
        setState(stateRef.current);
      }
      if (targetPage === 1) setLoading(true);
      else setLoadingMore(true);
      if (force && targetPage === 1) setRefreshing(true);
      const apply = (result: {
        articles: NewsArticleCard[];
        total: number;
      }) => {
        if (!isCurrent()) return;
        const raw = result.articles;
        const featured =
          targetPage === 1 ? pickFeatured(raw) : stateRef.current.featured;
        const items =
          targetPage === 1 && featured
            ? raw.filter((article) => article.id !== featured.id)
            : raw;
        const merged =
          targetPage === 1 ? items : [...stateRef.current.articles, ...items];
        const count =
          (targetPage === 1 ? 0 : stateRef.current.fetchedCount) + raw.length;
        const next = {
          featured,
          articles: Array.from(
            new Map(merged.map((article) => [article.id, article])).values(),
          ),
          total: result.total,
          fetchedCount: raw.length ? count : result.total,
        };
        stateRef.current = next;
        setState(next);
        pageRef.current = targetPage;
      };
      try {
        setError(null);
        const result = await loadPublicData({
          key: `news:${query}:${targetPage}`,
          operation: "news",
          load: (signal) =>
            fetchPublishedNewsCardsPage({
              page: targetPage,
              limit: PAGE_SIZE,
              category: preferences.selectedCategory,
              search,
              signal,
            }),
          validate: isNewsPage,
          force,
          persist: targetPage === 1 && !search,
          onCached:
            targetPage === 1
              ? (cached) => {
                  if (isCurrent()) {
                    apply(cached.value);
                    setLoading(false);
                  }
                }
              : undefined,
        });
        apply(result.value);
      } catch (err: unknown) {
        if (isCurrent())
          setError(err instanceof Error ? err.message : "Failed to load news.");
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
        const next = categoryEdited.current
          ? {
              ...saved,
              selectedCategory: preferencesRef.current.selectedCategory,
            }
          : saved;
        preferencesRef.current = next;
        preferencesReady.current = true;
        setPreferences(next);
        if (categoryEdited.current) {
          categoryEdited.current = false;
          void saveNewsPreferences(next).catch(() => undefined);
        }
      }
    } catch {
      // A storage read failure should not prevent reading published news.
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reloadPreferences();
    }, [reloadPreferences]),
  );

  useEffect(() => {
    fetchPage(1, false);
  }, [preferences.selectedCategory, searchTerm, fetchPage]);

  useEffect(() => {
    const channel = supabase
      .channel("mobile_news_feed")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "news_articles" },
        () => {
          invalidatePublicData("news:");
          return fetchPage(1, true);
        },
      )
      .subscribe();

    const interval = setInterval(
      () => {
        if (AppState.currentState === "active") void fetchPage(1, true);
      },
      5 * 60 * 1000,
    );
    const appStateSubscription = AppState.addEventListener(
      "change",
      (state) => {
        if (state === "active") void fetchPage(1, false);
      },
    );

    return () => {
      clearInterval(interval);
      appStateSubscription.remove();
      if (typeof supabase.removeChannel === "function") {
        supabase.removeChannel(channel);
      }
    };
  }, [fetchPage]);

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
    if (preferencesReady.current)
      saveNewsPreferences(next).catch(() => undefined);
    else categoryEdited.current = true;
  }, []);

  const toggleBookmark = useCallback(async (slug: string) => {
    if (!preferencesReady.current)
      throw new Error("Saved articles are still loading. Please try again.");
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

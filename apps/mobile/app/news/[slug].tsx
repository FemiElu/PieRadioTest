import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ArticleImage } from "@/components/news/ArticleImage";
import { ArticleBody, openArticleLink } from "@/components/news/ArticleBody";
import { NewsActions } from "@/components/news/NewsActions";
import { NewsStatusBar } from "@/components/news/NewsStatusBar";
import { fetchPublishedArticleBySlug } from "@/lib/news/queries";
import {
  loadNewsPreferences,
  saveNewsPreferences,
  toggleBookmarkedSlug,
} from "@/lib/news/preferences";
import { resolveNewsLinkUrl } from "@/lib/news/media";
import { shareNewsArticle } from "@/lib/news/share";
import type { NewsArticleDetail } from "@/lib/news/types";

function formatDate(date: string | null): string {
  if (!date || Number.isNaN(new Date(date).getTime())) return "Recently";
  return new Date(date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function NewsDetailScreen() {
  const params = useLocalSearchParams<{ slug?: string | string[] }>();
  const slug = useMemo(
    () => (Array.isArray(params.slug) ? params.slug[0] : params.slug) ?? "",
    [params.slug],
  );
  const [article, setArticle] = useState<NewsArticleDetail | null>(null);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preferenceError, setPreferenceError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const routeVersion = useRef(0);

  useEffect(() => {
    let active = true;
    routeVersion.current += 1;
    async function loadArticle() {
      setLoading(true);
      setError(null);
      setPreferenceError(null);
      setArticle(null);
      setIsBookmarked(false);
      if (!slug) {
        setError("Article not found.");
        setLoading(false);
        return;
      }
      try {
        const found = await fetchPublishedArticleBySlug(slug);
        if (!active) return;
        if (!found) {
          setError("Article not found.");
          return;
        }
        setArticle(found);
        try {
          const preferences = await loadNewsPreferences();
          if (active)
            setIsBookmarked(preferences.bookmarkedSlugs.includes(found.slug));
        } catch {
          if (active)
            setPreferenceError(
              "Saved articles could not be loaded. You can try saving again.",
            );
        }
      } catch (err: unknown) {
        if (active)
          setError(
            err instanceof Error ? err.message : "Failed to load article.",
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadArticle();
    return () => {
      active = false;
      routeVersion.current += 1;
    };
  }, [slug, reload]);

  async function saveArticle() {
    if (!article) return;
    const version = routeVersion.current;
    const currentSlug = article.slug;
    const preferences = await loadNewsPreferences();
    if (version !== routeVersion.current) return;
    const next = toggleBookmarkedSlug(preferences, currentSlug);
    await saveNewsPreferences(next);
    if (version === routeVersion.current) {
      setIsBookmarked(next.bookmarkedSlugs.includes(currentSlug));
      setPreferenceError(null);
    }
  }

  const externalUrl = resolveNewsLinkUrl(article?.external_url);
  return (
    <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
      <Stack.Screen
        options={{
          title: "News",
          headerShown: true,
          headerShadowVisible: false,
          headerTintColor: "#141827",
          headerStyle: { backgroundColor: "#fff" },
          headerTitleStyle: { fontSize: 17, fontWeight: "700" },
        }}
      />
      <NewsStatusBar />
      {loading ? (
        <View style={styles.state}>
          <ActivityIndicator size="large" color="#334aff" />
          <Text style={styles.stateText}>Loading article...</Text>
        </View>
      ) : error || !article ? (
        <View style={styles.state}>
          <Ionicons
            name="document-text-outline"
            size={34}
            color="#334aff"
            accessible={false}
          />
          <Text style={styles.stateTitle}>Unable to open article</Text>
          <Text style={styles.stateText}>{error ?? "Not found."}</Text>
          <Pressable
            onPress={() => setReload((value) => value + 1)}
            style={styles.retry}
            accessibilityRole="button"
          >
            <Text style={styles.retryLabel}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
        >
          <View style={styles.articleHeader}>
            <Text style={styles.category}>{article.category || "News"}</Text>
            <Text style={styles.headline} accessibilityRole="header">
              {article.title}
            </Text>
            <View style={styles.byline}>
              <Text style={styles.author}>
                {article.author_name || "Pie Radio"}
              </Text>
              <Text style={styles.date}>
                {formatDate(article.published_at ?? article.created_at)}
              </Text>
            </View>
            <NewsActions
              title={article.title}
              isBookmarked={isBookmarked}
              onShare={() => shareNewsArticle(article)}
              onSave={saveArticle}
            />
            {!!preferenceError && (
              <Text style={styles.preferenceError}>{preferenceError}</Text>
            )}
          </View>
          <ArticleImage
            uri={article.cover_image_url}
            alt={article.title}
            variant="body"
            style={styles.cover}
          />
          {!!article.summary && (
            <View style={styles.lead}>
              <Text style={styles.summary}>{article.summary}</Text>
            </View>
          )}
          <ArticleBody
            content={article.content}
            youtubeUrl={article.youtube_url}
          />
          {!!externalUrl && (
            <Pressable
              onPress={() => {
                void openArticleLink(externalUrl);
              }}
              accessibilityRole="link"
              accessibilityLabel="Read more"
              accessibilityHint="Opens in your browser"
              style={({ pressed }) => [
                styles.external,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text style={styles.externalLabel}>Read more</Text>
              <Ionicons
                name="open-outline"
                color="#334aff"
                size={18}
                accessible={false}
              />
            </Pressable>
          )}
          <View style={styles.end}>
            <View style={styles.endRule} />
            <Text style={styles.endLabel}>PIE RADIO</Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff" },
  scroll: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 32,
  },
  articleHeader: { marginBottom: 24 },
  category: {
    color: "#334aff",
    fontSize: 11,
    lineHeight: 18,
    letterSpacing: 1.3,
    fontWeight: "800",
    textTransform: "uppercase",
    marginBottom: 12,
  },
  headline: {
    color: "#141827",
    fontSize: 30,
    lineHeight: 38,
    letterSpacing: -0.7,
    fontWeight: "800",
  },
  byline: { marginTop: 18, marginBottom: 20, gap: 3 },
  author: { color: "#283042", fontSize: 13, lineHeight: 21, fontWeight: "700" },
  date: { color: "#5d6476", fontSize: 12, lineHeight: 20 },
  cover: { marginBottom: 26 },
  lead: {
    borderLeftWidth: 3,
    borderLeftColor: "#334aff",
    paddingLeft: 15,
    marginBottom: 26,
  },
  summary: {
    color: "#4d586d",
    fontSize: 18,
    lineHeight: 29,
    fontWeight: "500",
  },
  preferenceError: {
    color: "#5d6476",
    fontSize: 12,
    lineHeight: 19,
    marginTop: 10,
  },
  external: {
    alignSelf: "flex-start",
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#dce1fb",
    borderRadius: 11,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 6,
    marginBottom: 24,
  },
  externalLabel: { color: "#334aff", fontWeight: "700", fontSize: 14 },
  end: { alignItems: "center", paddingTop: 14, paddingBottom: 8 },
  endRule: {
    height: 2,
    width: 30,
    backgroundColor: "#dce1fb",
    marginBottom: 14,
  },
  endLabel: {
    color: "#5d6476",
    fontSize: 9,
    lineHeight: 16,
    letterSpacing: 2,
    fontWeight: "700",
  },
  state: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  stateTitle: {
    fontSize: 19,
    lineHeight: 27,
    fontWeight: "700",
    color: "#141827",
    textAlign: "center",
    marginTop: 12,
  },
  stateText: {
    color: "#5d6476",
    fontSize: 14,
    lineHeight: 22,
    marginTop: 10,
    textAlign: "center",
  },
  retry: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 20,
    marginTop: 12,
  },
  retryLabel: { color: "#334aff", fontSize: 14, fontWeight: "700" },
});

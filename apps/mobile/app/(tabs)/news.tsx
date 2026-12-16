import { useEffect, useRef } from "react";
import { shareNewsArticle } from "@/lib/news/share";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { InterestChips } from "@/components/news/InterestChips";
import { NewsHero } from "@/components/news/NewsHero";
import { NewsListItem } from "@/components/news/NewsListItem";
import { NewsStatusBar } from "@/components/news/NewsStatusBar";
import { useNews } from "@/hooks/useNews";
import type { NewsArticleCard } from "@/lib/news/types";

const CATEGORY_OPTIONS = [
  "all",
  "Afrobeats",
  "Hip-hop",
  "Gossip",
  "Shows",
  "Music",
  "Podcasts",
];

export default function NewsScreen() {
  const {
    featured,
    articles,
    loading,
    loadingMore,
    error,
    refreshing,
    hasMore,
    selectedCategory,
    bookmarkedSlugs,
    searchTerm,
    setSearchTerm,
    setCategory,
    toggleBookmark,
    refresh,
    loadMore,
  } = useNews();
  const navigateToDetail = (slug: string) => {
    router.push(`/news/${slug}`);
  };
  const handleShare = (article: NewsArticleCard) => shareNewsArticle(article);
  const hasResolvedFeed = useRef(false);
  useEffect(() => {
    if (!loading && !error) hasResolvedFeed.current = true;
  }, [loading, error]);
  const initialLoading =
    loading && !featured && articles.length === 0 && !hasResolvedFeed.current;
  const initialError =
    error && !featured && articles.length === 0 && !hasResolvedFeed.current;

  const header = (
    <View>
      <View style={styles.masthead}>
        <Text style={styles.eyebrow}>PIE RADIO</Text>
        <Text style={styles.title} accessibilityRole="header">
          News
        </Text>
        <Text style={styles.subtitle}>The stories behind the music.</Text>
      </View>
      <View style={styles.search}>
        <Ionicons
          name="search-outline"
          size={19}
          color="#5d6476"
          accessible={false}
        />
        <TextInput
          value={searchTerm}
          onChangeText={setSearchTerm}
          placeholder="Search news…"
          placeholderTextColor="#5d6476"
          accessibilityLabel="Search news"
          style={styles.searchInput}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>
      <InterestChips
        chips={CATEGORY_OPTIONS}
        selectedCategory={selectedCategory}
        onSelect={setCategory}
      />
      {!!error && !initialError && (
        <View style={styles.inlineError}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            onPress={refresh}
            style={styles.retry}
            accessibilityRole="button"
          >
            <Text style={styles.retryLabel}>Try again</Text>
          </Pressable>
        </View>
      )}
      {!!featured && (
        <View style={styles.hero}>
          <NewsHero articles={[featured]} onPress={navigateToDetail} />
        </View>
      )}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Recent Stories
        </Text>
        <View style={styles.sort}>
          <Ionicons
            name="time-outline"
            size={14}
            color="#5d6476"
            accessible={false}
          />
          <Text style={styles.sortLabel}>Latest first</Text>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <NewsStatusBar />
      {initialLoading ? (
        <View style={styles.state}>
          <ActivityIndicator size="large" color="#334aff" />
          <Text style={styles.stateText}>Loading news...</Text>
        </View>
      ) : initialError ? (
        <View style={styles.state}>
          <Ionicons
            name="cloud-offline-outline"
            size={34}
            color="#334aff"
            accessible={false}
          />
          <Text style={styles.stateTitle}>Unable to load news</Text>
          <Text style={styles.stateText}>{error}</Text>
          <Pressable
            onPress={refresh}
            style={styles.retry}
            accessibilityRole="button"
          >
            <Text style={styles.retryLabel}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={articles}
          keyExtractor={(item: NewsArticleCard) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          renderItem={({ item }) => (
            <NewsListItem
              article={item}
              onPress={navigateToDetail}
              isBookmarked={bookmarkedSlugs.includes(item.slug)}
              onToggleBookmark={toggleBookmark}
              onShare={handleShare}
            />
          )}
          ListHeaderComponent={header}
          ListEmptyComponent={
            featured ? null : loading ? (
              <View style={styles.empty}>
                <ActivityIndicator
                  color="#334aff"
                  accessibilityLabel="Updating news"
                />
              </View>
            ) : (
              <View style={styles.empty}>
                <Text style={styles.stateTitle}>
                  {searchTerm || selectedCategory !== "all"
                    ? "No matching stories"
                    : "No stories yet"}
                </Text>
                <Text style={styles.stateText}>
                  {searchTerm || selectedCategory !== "all"
                    ? "Try another search or category."
                    : "Check back soon for the latest from Pie Radio."}
                </Text>
              </View>
            )
          }
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor="#334aff"
              colors={["#334aff"]}
            />
          }
          onEndReachedThreshold={0.3}
          onEndReached={loadMore}
          ListFooterComponent={
            <View style={styles.footer}>
              {loadingMore ? (
                <ActivityIndicator
                  color="#334aff"
                  accessibilityLabel="Loading more articles"
                />
              ) : hasMore ? (
                <Pressable
                  style={styles.loadMore}
                  onPress={loadMore}
                  accessibilityRole="button"
                >
                  <Text style={styles.loadMoreLabel}>Load more stories</Text>
                  <Ionicons
                    name="arrow-down"
                    size={17}
                    color="#334aff"
                    accessible={false}
                  />
                </Pressable>
              ) : articles.length > 0 || featured ? (
                <>
                  <View style={styles.endRule} />
                  <Text style={styles.endText}>
                    You're all caught up for now.
                  </Text>
                </>
              ) : null}
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff" },
  content: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingBottom: 28,
  },
  masthead: { paddingTop: 20, paddingBottom: 22 },
  eyebrow: {
    fontSize: 10,
    lineHeight: 16,
    letterSpacing: 2.2,
    fontWeight: "800",
    color: "#334aff",
    marginBottom: 4,
  },
  title: {
    fontSize: 36,
    lineHeight: 43,
    fontWeight: "800",
    letterSpacing: -1.2,
    color: "#141827",
  },
  subtitle: { fontSize: 14, lineHeight: 22, color: "#5d6476", marginTop: 5 },
  search: {
    minHeight: 48,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    paddingHorizontal: 14,
    backgroundColor: "#f4f5f8",
    borderRadius: 12,
    marginBottom: 18,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    color: "#141827",
    minHeight: 48,
    paddingVertical: 11,
  },
  hero: { marginTop: 24 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 24,
    paddingBottom: 6,
  },
  sectionTitle: {
    fontSize: 23,
    lineHeight: 31,
    fontWeight: "800",
    color: "#141827",
    letterSpacing: -0.55,
  },
  sort: { flexDirection: "row", alignItems: "center", gap: 5 },
  sortLabel: { fontSize: 11, lineHeight: 18, color: "#5d6476" },
  state: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  stateTitle: {
    color: "#141827",
    fontSize: 19,
    lineHeight: 27,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 12,
  },
  stateText: {
    color: "#5d6476",
    fontSize: 14,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 10,
  },
  empty: { paddingVertical: 48 },
  inlineError: {
    marginTop: 16,
    padding: 14,
    borderRadius: 10,
    backgroundColor: "#f4f5f8",
  },
  errorText: { fontSize: 13, lineHeight: 20, color: "#5d6476" },
  retry: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 12,
  },
  retryLabel: { color: "#334aff", fontWeight: "700", fontSize: 14 },
  footer: { paddingTop: 28, paddingBottom: 8, alignItems: "center" },
  loadMore: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#dce1fb",
    borderRadius: 12,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  loadMoreLabel: { color: "#334aff", fontSize: 14, fontWeight: "700" },
  endRule: {
    width: 32,
    height: 2,
    backgroundColor: "#dce1fb",
    marginBottom: 12,
  },
  endText: { color: "#5d6476", fontSize: 12, lineHeight: 20 },
});

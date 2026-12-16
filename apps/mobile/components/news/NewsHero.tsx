import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewToken,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ArticleImage } from "@/components/news/ArticleImage";
import type { NewsArticleCard } from "@/lib/news/types";

interface NewsHeroProps {
  articles: NewsArticleCard[];
  onPress: (slug: string) => void;
}

function tierLabel(article: NewsArticleCard) {
  if (article.tier === "breaking") return "Breaking";
  if (article.tier === "trending") return "Trending";
  if (article.tier === "audio") return "Music & audio";
  if (article.tier === "sponsor") return "Sponsored";
  return "Featured story";
}

export function NewsHero({ articles, onPress }: NewsHeroProps) {
  const { width: screenWidth } = useWindowDimensions();
  const [width, setWidth] = useState(
    Math.min(720, Math.max(1, screenWidth - 40)),
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const list = useRef<FlatList<NewsArticleCard>>(null);
  const viewabilityConfig = useRef({
    viewAreaCoveragePercentThreshold: 50,
  }).current;
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (viewableItems[0]?.index != null)
        setCurrentIndex(viewableItems[0].index);
    },
  ).current;
  useEffect(() => {
    setCurrentIndex(0);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [width, articles[0]?.id]);
  if (!articles.length) return null;
  return (
    <View
      onLayout={(event) => {
        if (event.nativeEvent.layout.width > 0)
          setWidth(event.nativeEvent.layout.width);
      }}
      style={styles.container}
    >
      <FlatList
        ref={list}
        horizontal
        data={articles}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        pagingEnabled
        snapToInterval={width}
        decelerationRate="fast"
        viewabilityConfig={viewabilityConfig}
        onViewableItemsChanged={onViewableItemsChanged}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [{ width, opacity: pressed ? 0.88 : 1 }]}
            onPress={() => onPress(item.slug)}
            accessibilityRole="button"
            accessibilityLabel={`Read article ${item.title}`}
          >
            <ArticleImage
              uri={item.cover_image_url}
              alt={item.title}
              variant="hero"
              style={{ width, height: width / (16 / 10), borderRadius: 0 }}
            />
            <View style={styles.copy}>
              <View style={styles.labels}>
                <Text style={styles.tier}>{tierLabel(item)}</Text>
                {!!item.category && (
                  <Text style={styles.category}>{item.category}</Text>
                )}
              </View>
              <Text style={styles.title}>{item.title}</Text>
              {!!item.summary && item.title.trim().length <= 110 && (
                <Text style={styles.summary} numberOfLines={2}>
                  {item.summary}
                </Text>
              )}
              <View style={styles.readRow}>
                <Text style={styles.read}>Read story</Text>
                <Ionicons
                  name="arrow-forward"
                  color="#c8d0ff"
                  size={18}
                  accessible={false}
                />
              </View>
            </View>
          </Pressable>
        )}
      />
      {articles.length > 1 && (
        <View style={styles.indicators}>
          {articles.map((article, index) => (
            <View
              key={article.id}
              style={[styles.dot, index === currentIndex && styles.activeDot]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#141827",
    marginBottom: 28,
  },
  copy: { padding: 19, paddingBottom: 20 },
  labels: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 10,
  },
  tier: {
    color: "#fff",
    backgroundColor: "#334aff",
    fontSize: 10,
    lineHeight: 16,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    fontWeight: "800",
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: "hidden",
    borderRadius: 4,
  },
  category: {
    color: "#c7cbd6",
    fontSize: 10,
    lineHeight: 16,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    fontWeight: "700",
  },
  title: {
    fontSize: 23,
    lineHeight: 30,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: -0.45,
  },
  summary: { fontSize: 14, lineHeight: 21, color: "#c7cbd6", marginTop: 10 },
  readRow: {
    marginTop: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  read: { fontSize: 13, lineHeight: 19, fontWeight: "700", color: "#c8d0ff" },
  indicators: {
    paddingBottom: 14,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
  },
  dot: { height: 4, width: 5, borderRadius: 2, backgroundColor: "#656b7b" },
  activeDot: { width: 22, backgroundColor: "#8e9bff" },
});

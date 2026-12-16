import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { ArticleImage } from "@/components/news/ArticleImage";
import { NewsActions } from "@/components/news/NewsActions";
import type { NewsArticleCard } from "@/lib/news/types";

type NewsListItemProps = {
  article: NewsArticleCard;
  onPress: (slug: string) => void;
  isBookmarked: boolean;
  onToggleBookmark: (slug: string) => void | Promise<void>;
  onShare: (article: NewsArticleCard) => void | Promise<void>;
};

function formatDate(value: string | null) {
  if (!value || Number.isNaN(new Date(value).getTime())) return "Recently";
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function NewsListItem({
  article,
  onPress,
  isBookmarked,
  onToggleBookmark,
  onShare,
}: NewsListItemProps) {
  const { width } = useWindowDimensions();
  const thumbnailSize = width < 360 ? 88 : 96;
  const openArticle = () => onPress(article.slug);
  return (
    <View style={styles.row}>
      <Pressable
        onPress={openArticle}
        accessible={false}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <ArticleImage
          uri={article.cover_image_url}
          alt={article.title}
          variant="thumbnail"
          style={{ width: thumbnailSize, height: thumbnailSize }}
        />
      </Pressable>
      <View style={styles.copy}>
        <Pressable
          onPress={openArticle}
          accessibilityRole="button"
          accessibilityLabel={`Open article ${article.title}`}
          style={({ pressed }) => [
            styles.headlineTarget,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.category}>{article.category || "News"}</Text>
          <Text style={styles.headline} numberOfLines={2}>
            {article.title}
          </Text>
        </Pressable>
        <View style={styles.meta}>
          <Text style={styles.date}>
            {formatDate(article.published_at ?? article.created_at)}
          </Text>
          <NewsActions
            title={article.title}
            isBookmarked={isBookmarked}
            compact
            onShare={() => onShare(article)}
            onSave={() => onToggleBookmark(article.slug)}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 16,
    paddingVertical: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e7ed",
  },
  copy: { flex: 1, minWidth: 0 },
  headlineTarget: { minHeight: 44 },
  category: {
    color: "#334aff",
    fontSize: 10,
    lineHeight: 15,
    letterSpacing: 1,
    textTransform: "uppercase",
    fontWeight: "800",
    marginBottom: 5,
  },
  headline: {
    color: "#141827",
    fontSize: 16,
    lineHeight: 23,
    fontWeight: "700",
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 2,
  },
  date: {
    fontSize: 11,
    lineHeight: 17,
    color: "#5d6476",
    flexGrow: 1,
    paddingRight: 4,
  },
  pressed: { opacity: 0.65 },
});

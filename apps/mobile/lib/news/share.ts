import { Alert, Share } from "react-native";
import { getNewsArticleUrl } from "../../../../packages/news-links";

export async function shareNewsArticle(article: {
  title: string;
  slug: string;
}): Promise<void> {
  try {
    await Share.share({
      message: `${article.title}\n\n${getNewsArticleUrl(article.slug)}`,
    });
  } catch {
    Alert.alert("Unable to share", "Please try sharing this article again.");
  }
}

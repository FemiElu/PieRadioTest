import { Fragment, useMemo, type ReactNode } from "react";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Definition, Nodes, PhrasingContent, RootContent } from "mdast";
import { ArticleImage } from "@/components/news/ArticleImage";
import { parseArticleContent } from "@/lib/news/content";
import { resolveNewsImageUrl, resolveNewsLinkUrl } from "@/lib/news/media";

export async function openArticleLink(value: string) {
  const url = resolveNewsLinkUrl(value);
  if (!url) return;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(
      "Unable to open link",
      "Please check your connection and try again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Try again",
          onPress: () => {
            void openArticleLink(url);
          },
        },
      ],
    );
  }
}

function referenceKey(value: string) {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

export function ArticleBody({
  content,
  youtubeUrl,
}: {
  content: string;
  youtubeUrl?: string | null;
}) {
  const blocks = useMemo(
    () => parseArticleContent(content, youtubeUrl),
    [content, youtubeUrl],
  );
  const definitions = useMemo(() => {
    const result = new Map<string, Definition>();
    function visit(node: Nodes) {
      if (
        node.type === "definition" &&
        !result.has(referenceKey(node.identifier))
      )
        result.set(referenceKey(node.identifier), node);
      if ("children" in node)
        node.children.forEach((child) => visit(child as Nodes));
    }
    blocks.forEach((block) => {
      if (block.type === "markdown") block.nodes.forEach(visit);
    });
    return result;
  }, [blocks]);

  function image(node: PhrasingContent, key: string) {
    if (node.type === "image")
      return (
        <ArticleImage
          key={key}
          uri={node.url}
          alt={node.alt || "Article image"}
          variant="body"
          style={styles.bodyImage}
        />
      );
    if (node.type === "imageReference") {
      return (
        <ArticleImage
          key={key}
          uri={definitions.get(referenceKey(node.identifier))?.url}
          alt={node.alt || "Article image"}
          variant="body"
          style={styles.bodyImage}
        />
      );
    }
    return null;
  }

  function inline(node: PhrasingContent, key: string): ReactNode {
    if (node.type === "text") return node.value;
    if (node.type === "break") return "\n";
    if (node.type === "inlineCode")
      return (
        <Text key={key} style={styles.inlineCode}>
          {node.value}
        </Text>
      );
    if (node.type === "strong" || node.type === "emphasis")
      return (
        <Text
          key={key}
          style={node.type === "strong" ? styles.strong : styles.emphasis}
        >
          {node.children.map((child, index) =>
            inline(child, `${key}-${index}`),
          )}
        </Text>
      );
    if (node.type === "link" || node.type === "linkReference") {
      const value =
        node.type === "link"
          ? node.url
          : definitions.get(referenceKey(node.identifier))?.url;
      const url = resolveNewsLinkUrl(value);
      return (
        <Text
          key={key}
          style={url ? styles.link : undefined}
          accessibilityRole={url ? "link" : undefined}
          onPress={
            url
              ? () => {
                  void openArticleLink(url);
                }
              : undefined
          }
        >
          {node.children.map((child, index) =>
            inline(child, `${key}-${index}`),
          )}
        </Text>
      );
    }
    if (node.type === "image" || node.type === "imageReference")
      return node.alt || "Article image";
    if (node.type === "html") return node.value;
    return null;
  }

  type InlineSegment =
    | { type: "text"; node: PhrasingContent }
    | {
        type: "image";
        node: Extract<PhrasingContent, { type: "image" | "imageReference" }>;
        link: string | null;
      };

  // Native images must be siblings of Text. Lift them through emphasis and
  // link wrappers while retaining those wrappers on the surrounding text.
  function splitInline(
    node: PhrasingContent,
    activeLink: string | null = null,
  ): InlineSegment[] {
    if (node.type === "image" || node.type === "imageReference")
      return [{ type: "image", node, link: activeLink }];
    if (
      node.type !== "strong" &&
      node.type !== "emphasis" &&
      node.type !== "link" &&
      node.type !== "linkReference"
    )
      return [{ type: "text", node }];
    const link =
      node.type === "link"
        ? resolveNewsLinkUrl(node.url)
        : node.type === "linkReference"
          ? resolveNewsLinkUrl(
              definitions.get(referenceKey(node.identifier))?.url,
            )
          : activeLink;
    const result: InlineSegment[] = [];
    let children: PhrasingContent[] = [];
    function flush() {
      if (!children.length) return;
      result.push({
        type: "text",
        node: { ...node, children } as PhrasingContent,
      });
      children = [];
    }
    for (const child of node.children) {
      for (const segment of splitInline(child, link)) {
        if (segment.type === "text") children.push(segment.node);
        else {
          flush();
          result.push(segment);
        }
      }
    }
    flush();
    return result;
  }

  function paragraph(
    children: PhrasingContent[],
    key: string,
    textStyle?: TextStyle,
  ) {
    const parts: ReactNode[] = [];
    let text: PhrasingContent[] = [];
    function flush() {
      if (!text.length) return;
      if (text.every((node) => node.type === "text" && !node.value.trim())) {
        text = [];
        return;
      }
      const items = text;
      text = [];
      parts.push(
        <Text
          key={`${key}-text-${parts.length}`}
          style={[styles.paragraph, textStyle]}
        >
          {items.map((child, index) =>
            inline(child, `${key}-${parts.length}-${index}`),
          )}
        </Text>,
      );
    }
    children
      .flatMap((child) => splitInline(child))
      .forEach((segment, index) => {
        if (segment.type === "text") {
          text.push(segment.node);
          return;
        }
        flush();
        const media = image(segment.node, `${key}-image-${index}`);
        parts.push(
          segment.link ? (
            <Pressable
              key={`${key}-image-link-${index}`}
              accessibilityRole="link"
              accessibilityLabel={`Open image ${segment.node.alt || "Article image"}`}
              onPress={() => {
                void openArticleLink(segment.link!);
              }}
            >
              {media}
            </Pressable>
          ) : (
            media
          ),
        );
      });
    flush();
    return <Fragment key={key}>{parts}</Fragment>;
  }

  function renderNode(node: Nodes, key: string): ReactNode {
    switch (node.type) {
      case "definition":
        return null;
      case "paragraph":
        return paragraph(node.children, key);
      case "heading": {
        const size = [26, 24, 22, 20, 18, 18][node.depth - 1];
        return (
          <View
            key={key}
            style={styles.headingBlock}
            accessible
            accessibilityRole="header"
          >
            {paragraph(node.children, `${key}-heading`, {
              fontSize: size,
              lineHeight: size + 8,
              fontWeight: "800",
              color: "#141827",
            })}
          </View>
        );
      }
      case "blockquote":
        return (
          <View key={key} style={styles.quote}>
            {node.children.map((child, index) =>
              renderNode(child, `${key}-${index}`),
            )}
          </View>
        );
      case "list":
        return (
          <View key={key} style={styles.list}>
            {node.children.map((item, index) => (
              <View key={`${key}-${index}`} style={styles.listItem}>
                <Text style={styles.bullet}>
                  {node.ordered ? `${(node.start ?? 1) + index}.` : "•"}
                </Text>
                <View style={styles.listCopy}>
                  {item.children.map((child, childIndex) =>
                    renderNode(child, `${key}-${index}-${childIndex}`),
                  )}
                </View>
              </View>
            ))}
          </View>
        );
      case "code":
        return (
          <ScrollView
            key={key}
            horizontal
            style={styles.codeBlock}
            contentContainerStyle={styles.codeContent}
          >
            <Text selectable style={styles.code}>
              {node.value}
            </Text>
          </ScrollView>
        );
      case "thematicBreak":
        return <View key={key} style={styles.rule} />;
      case "html":
        return (
          <Text key={key} style={styles.paragraph}>
            {node.value}
          </Text>
        );
      default:
        return "children" in node ? (
          <View key={key}>
            {node.children.map((child, index) =>
              renderNode(child as Nodes, `${key}-${index}`),
            )}
          </View>
        ) : "value" in node ? (
          <Text key={key} style={styles.paragraph}>
            {String(node.value)}
          </Text>
        ) : null;
    }
  }

  const hasContent = blocks.some(
    (block) =>
      block.type === "youtube" ||
      block.nodes.some((node) => node.type !== "definition"),
  );
  if (!hasContent)
    return (
      <Text style={styles.empty}>
        More on this story will be available soon.
      </Text>
    );
  return (
    <View>
      {blocks.map((block, index) =>
        block.type === "youtube" ? (
          <YouTubePreview
            key={`video-${index}-${block.videoId}`}
            videoId={block.videoId}
          />
        ) : (
          <Fragment key={`text-${index}`}>
            {block.nodes.map((node: RootContent, childIndex) =>
              renderNode(node, `block-${index}-${childIndex}`),
            )}
          </Fragment>
        ),
      )}
    </View>
  );
}

function YouTubePreview({ videoId }: { videoId: string }) {
  const url = `https://www.youtube.com/watch?v=${videoId}`;
  const thumbnail = resolveNewsImageUrl(
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  );
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Watch video on YouTube"
      onPress={() => {
        void openArticleLink(url);
      }}
      style={({ pressed }) => [styles.video, pressed && { opacity: 0.8 }]}
    >
      <View>
        <ArticleImage
          uri={thumbnail}
          alt="YouTube video preview"
          variant="hero"
          style={{ borderRadius: 0 }}
        />
        <View style={styles.playOverlay}>
          <View style={styles.play}>
            <Ionicons name="play" size={26} color="#fff" accessible={false} />
          </View>
        </View>
      </View>
      <View style={styles.videoCopy}>
        <Ionicons
          name="logo-youtube"
          size={22}
          color="#d62525"
          accessible={false}
        />
        <View style={styles.videoText}>
          <Text style={styles.videoTitle}>Watch on YouTube</Text>
          <Text style={styles.videoSubtitle}>
            Opens YouTube or your browser
          </Text>
        </View>
        <Ionicons
          name="open-outline"
          size={18}
          color="#5d6476"
          accessible={false}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  paragraph: {
    color: "#283042",
    fontSize: 18,
    lineHeight: 29,
    marginBottom: 20,
  },
  strong: { fontWeight: "700" },
  emphasis: { fontStyle: "italic" },
  link: { color: "#334aff", textDecorationLine: "underline" },
  inlineCode: {
    fontFamily: "monospace",
    fontSize: 16,
    backgroundColor: "#edf0f6",
  },
  bodyImage: { marginTop: 4, marginBottom: 24 },
  headingBlock: { marginTop: 16 },
  quote: {
    borderLeftWidth: 3,
    borderLeftColor: "#334aff",
    paddingLeft: 16,
    marginVertical: 8,
  },
  list: { marginBottom: 10 },
  listItem: { flexDirection: "row", gap: 10 },
  bullet: {
    minWidth: 24,
    fontSize: 18,
    lineHeight: 29,
    color: "#334aff",
    textAlign: "right",
  },
  listCopy: { flex: 1, minWidth: 0 },
  codeBlock: { backgroundColor: "#f0f2f6", borderRadius: 10, marginBottom: 22 },
  codeContent: { padding: 16 },
  code: {
    fontFamily: "monospace",
    fontSize: 14,
    lineHeight: 22,
    color: "#283042",
  },
  rule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#d5d8e0",
    marginVertical: 24,
  },
  empty: { fontSize: 16, lineHeight: 25, color: "#5d6476", marginBottom: 20 },
  video: {
    borderWidth: 1,
    borderColor: "#e5e7ed",
    borderRadius: 14,
    overflow: "hidden",
    marginBottom: 24,
    backgroundColor: "#fff",
  },
  playOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  play: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#334aff",
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: 3,
  },
  videoCopy: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    padding: 16,
  },
  videoText: { flex: 1, minWidth: 0 },
  videoTitle: {
    color: "#141827",
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "700",
  },
  videoSubtitle: {
    color: "#5d6476",
    fontSize: 12,
    lineHeight: 19,
    marginTop: 2,
  },
});

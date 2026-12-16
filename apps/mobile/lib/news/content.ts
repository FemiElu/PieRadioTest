import { fromMarkdown } from "mdast-util-from-markdown";
import type { PhrasingContent, RootContent } from "mdast";
import { getYouTubeVideoId } from "./media";

export type ArticleContentBlock =
  | { type: "markdown"; nodes: RootContent[] }
  | { type: "youtube"; videoId: string };

/** Parse CMS Markdown, lifting video shortcodes out of normal paragraphs. */
export function parseArticleContent(
  content: string,
  youtubeUrl?: string | null,
): ArticleContentBlock[] {
  const blocks: ArticleContentBlock[] = [];
  const videoIds = new Set<string>();
  const appendNode = (node: RootContent) => {
    const previous = blocks[blocks.length - 1];
    if (previous?.type === "markdown") previous.nodes.push(node);
    else blocks.push({ type: "markdown", nodes: [node] });
  };
  for (const node of fromMarkdown(content).children) {
    if (node.type !== "paragraph") {
      appendNode(node);
      continue;
    }
    let children: PhrasingContent[] = [];
    const flush = () => {
      if (
        children.some((child) => child.type !== "text" || child.value.trim())
      ) {
        appendNode({ type: "paragraph", children });
      }
      children = [];
    };
    for (const child of node.children) {
      // Inline code, fenced code, and links never become executable media.
      if (child.type !== "text") {
        children.push(child);
        continue;
      }
      const pattern = /::youtube\[([^\]\n]+)\]/g;
      let offset = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(child.value))) {
        const id = getYouTubeVideoId(match[1]);
        if (!id) continue; // Malformed author content remains readable text.
        if (match.index > offset)
          children.push({
            type: "text",
            value: child.value.slice(offset, match.index),
          });
        flush();
        blocks.push({ type: "youtube", videoId: id });
        videoIds.add(id);
        offset = match.index + match[0].length;
      }
      if (offset < child.value.length)
        children.push({ type: "text", value: child.value.slice(offset) });
    }
    flush();
  }
  const videoId = getYouTubeVideoId(youtubeUrl);
  if (videoId && !videoIds.has(videoId))
    blocks.push({ type: "youtube", videoId });
  return blocks;
}

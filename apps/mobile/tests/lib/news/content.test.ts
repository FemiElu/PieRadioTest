import { parseArticleContent } from "@/lib/news/content";

describe("news article content", () => {
  it("keeps Markdown structure, links and multiple images for native rendering", () => {
    const blocks = parseArticleContent(
      "# Title\n\nA **bold** story with a [link](https://example.com).\n\n![First](/assets/first.webp)\n\n![Second](https://example.com/second.jpg)\n\n- One\n- Two",
    );
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe("markdown");
    if (blocks[0].type !== "markdown") throw Error("Expected markdown");
    expect(blocks[0].nodes.map((node) => node.type)).toEqual([
      "heading",
      "paragraph",
      "paragraph",
      "paragraph",
      "list",
    ]);
    expect(JSON.stringify(blocks)).toContain('"type":"image"');
    expect(JSON.stringify(blocks)).toContain('"type":"strong"');
  });

  it("turns video-only DJ mix content into a usable media block", () => {
    expect(
      parseArticleContent(
        "\n\n::youtube[https://www.youtube.com/watch?v=dbII-NbH7BY]\n\n",
      ),
    ).toEqual([{ type: "youtube", videoId: "dbII-NbH7BY" }]);
  });

  it("preserves prose before and after video and does not duplicate the article-level video", () => {
    const blocks = parseArticleContent(
      "Before ::youtube[dbII-NbH7BY] after.\n\nAnother paragraph.",
      "https://youtu.be/dbII-NbH7BY",
    );
    expect(blocks.map((block) => block.type)).toEqual([
      "markdown",
      "youtube",
      "markdown",
    ]);
    expect(blocks.filter((block) => block.type === "youtube")).toHaveLength(1);
    expect(JSON.stringify(blocks[0])).toContain("Before ");
    expect(JSON.stringify(blocks[2])).toContain("after.");
  });

  it("appends a separate article-level video once", () => {
    expect(
      parseArticleContent("Story", "https://youtu.be/6pIxO9Tq9TU").map(
        (block) => block.type,
      ),
    ).toEqual(["markdown", "youtube"]);
  });

  it("leaves invalid shortcodes and code examples as text", () => {
    const blocks = parseArticleContent(
      "::youtube[https://evil.test/video]\n\n`::youtube[dbII-NbH7BY]`\n\n```\n::youtube[6pIxO9Tq9TU]\n```",
    );
    expect(blocks.every((block) => block.type === "markdown")).toBe(true);
    expect(JSON.stringify(blocks)).toContain('"type":"inlineCode"');
    expect(JSON.stringify(blocks)).toContain('"type":"code"');
  });

  it("handles an empty article without creating empty text blocks", () => {
    expect(parseArticleContent(" \n\n ")).toEqual([]);
  });
});

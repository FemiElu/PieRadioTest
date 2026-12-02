"use client";

import { Share2 } from "lucide-react";
import { useArticleShare } from "./share-action";

export function NewsShareButton({
  article,
}: {
  article: { title: string; slug: string };
}) {
  const { share, dialog } = useArticleShare(article);
  return (
    <>
      {dialog}
      <button
        aria-label={`Share ${article.title}`}
        onClick={share}
        className="p-2"
      >
        <Share2 className="w-4 h-4" />
      </button>
    </>
  );
}

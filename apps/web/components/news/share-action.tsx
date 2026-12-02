"use client";

import { useState } from "react";
import { ShareModal } from "./NewsModals";
import { getNewsArticleUrl } from "@/lib/news/links";

export function useArticleShare(article: { title: string; slug: string }) {
  const [open, setOpen] = useState(false);
  const url = getNewsArticleUrl(article.slug);

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: article.title, url });
        return;
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "name" in error &&
          error.name === "AbortError"
        )
          return;
      }
    }
    setOpen(true);
  }

  return {
    share,
    dialog: (
      <ShareModal
        isOpen={open}
        onClose={() => setOpen(false)}
        articleTitle={article.title}
        url={url}
      />
    ),
  };
}

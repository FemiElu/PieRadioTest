"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

const KEY_PREFIX = "pie.news.saved.v1.";
export interface SavedArticle {
  id: string;
  savedAt: number;
}

function readSaved(): SavedArticle[] {
  const saved: SavedArticle[] = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key?.startsWith(KEY_PREFIX)) continue;
    const savedAt = Number(localStorage.getItem(key));
    if (Number.isFinite(savedAt) && savedAt > 0) {
      saved.push({ id: key.slice(KEY_PREFIX.length), savedAt });
    }
  }
  return saved.sort((a, b) => b.savedAt - a.savedAt);
}

export function useSavedArticles() {
  const [saved, setSaved] = useState<SavedArticle[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const refresh = () => {
      try {
        setSaved(readSaved());
        setReady(true);
        setError(false);
      } catch {
        setError(true);
        toast.error("Saved articles are unavailable in this browser.");
      }
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("pie-news-saved", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("pie-news-saved", refresh);
    };
  }, []);

  function toggle(id: string) {
    try {
      const key = KEY_PREFIX + id;
      if (localStorage.getItem(key)) localStorage.removeItem(key);
      else localStorage.setItem(key, String(Date.now()));
      window.dispatchEvent(new Event("pie-news-saved"));
    } catch {
      toast.error(
        "Unable to save this change. Check browser storage permissions.",
      );
    }
  }
  return { saved, ready, error, toggle };
}

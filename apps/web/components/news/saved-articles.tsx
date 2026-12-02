"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { getPublishedArticlesByIds } from "@/lib/news/queries";
import { useSavedArticles } from "@/lib/news/saved";

export function SavedArticles() {
  const { saved, ready, error, toggle } = useSavedArticles();
  const [articles, setArticles] = useState<
    Array<{ id: string; title: string; slug: string }>
  >([]);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    setStatus("loading");
    getPublishedArticlesByIds(
      createClient(),
      saved.map((entry) => entry.id),
    )
      .then((rows) => {
        if (active) {
          setArticles(rows);
          setStatus("ready");
        }
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [saved, ready, attempt]);
  if (error)
    return (
      <p role="alert">
        Saved articles are unavailable. Check browser storage permissions.
      </p>
    );
  if (!ready || status === "loading")
    return <p role="status">Loading saved articles…</p>;
  if (status === "error")
    return (
      <div role="alert">
        Unable to load saved articles.{" "}
        <button onClick={() => setAttempt(attempt + 1)}>Retry</button>
      </div>
    );
  if (!saved.length)
    return (
      <p>
        No saved articles yet. Save a story to read it later in this browser.
      </p>
    );
  return (
    <ul className="space-y-4">
      {saved.map((entry) => {
        const article = articles.find((item) => item.id === entry.id);
        return (
          <li
            key={entry.id}
            className="flex justify-between gap-4 border-b py-4"
          >
            {article ? (
              <Link
                className="font-bold hover:underline"
                href={`/news/${article.slug}`}
              >
                {article.title}
              </Link>
            ) : (
              <span>Article unavailable</span>
            )}
            <button
              className="text-primary"
              aria-label={`Remove ${article?.title ?? "unavailable article"} from saved`}
              onClick={() => toggle(entry.id)}
            >
              Remove
            </button>
          </li>
        );
      })}
    </ul>
  );
}

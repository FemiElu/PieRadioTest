"use client";

import { Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSavedArticles } from "@/lib/news/saved";

export function SaveArticleButton({ id }: { id: string }) {
  const { saved, ready, toggle } = useSavedArticles();
  const isSaved = saved.some((entry) => entry.id === id);
  return (
    <Button
      variant="outline"
      size="sm"
      className="rounded-full gap-2"
      disabled={!ready}
      aria-pressed={isSaved}
      onClick={() => toggle(id)}
    >
      <Bookmark className={isSaved ? "w-4 h-4 fill-current" : "w-4 h-4"} />
      {isSaved ? "Saved" : "Save"}
    </Button>
  );
}

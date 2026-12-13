-- Migration: add_is_featured_to_news
-- Adds is_featured column to public.news_articles

BEGIN;

ALTER TABLE public.news_articles
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT false;

-- Create an index to quickly query published and featured articles
CREATE INDEX IF NOT EXISTS idx_news_articles_is_featured_published_at
  ON public.news_articles (is_featured, status, published_at DESC)
  WHERE status = 'published';

COMMIT;




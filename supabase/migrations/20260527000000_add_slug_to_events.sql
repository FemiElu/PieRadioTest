

-- 1. Add slug column (nullable initially so we can backfill)
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS slug TEXT;

-- 2. Backfill existing events with slugs derived from their titles
-- Uses lower-case, hyphen-separated, alphanumeric-only slugs.
-- Appends a short ID suffix to guarantee uniqueness.
UPDATE public.events
SET slug = LOWER(
  REGEXP_REPLACE(
    REGEXP_REPLACE(
      TRIM(title),
      '[^a-zA-Z0-9\s-]', '', 'g'   -- strip non-alphanumeric (keep spaces & hyphens)
    ),
    '[\s]+', '-', 'g'               -- replace whitespace runs with single hyphen
  )
) || '-' || SUBSTRING(id::TEXT, 1, 8)
WHERE slug IS NULL;

-- 3. Now make slug NOT NULL and UNIQUE
ALTER TABLE public.events
  ALTER COLUMN slug SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'events_slug_unique'
  ) THEN
    ALTER TABLE public.events
      ADD CONSTRAINT events_slug_unique UNIQUE (slug);
  END IF;
END $$;

-- 4. Index for fast slug lookups
CREATE INDEX IF NOT EXISTS idx_events_slug ON public.events(slug);

-- 5. Function to generate a slug from a title
CREATE OR REPLACE FUNCTION public.generate_event_slug()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  base_slug TEXT;
  candidate TEXT;
  counter INTEGER := 0;
BEGIN
  -- Only generate if slug is not provided
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    -- Generate base slug from title
    base_slug := LOWER(
      REGEXP_REPLACE(
        REGEXP_REPLACE(
          TRIM(NEW.title),
          '[^a-zA-Z0-9\s-]', '', 'g'
        ),
        '[\s]+', '-', 'g'
      )
    );

    -- Remove leading/trailing hyphens
    base_slug := TRIM(BOTH '-' FROM base_slug);

    -- Ensure not empty
    IF base_slug = '' THEN
      base_slug := 'event';
    END IF;

    candidate := base_slug;

    -- Check for uniqueness, append numeric suffix if needed
    WHILE EXISTS (SELECT 1 FROM public.events WHERE slug = candidate AND id != NEW.id) LOOP
      counter := counter + 1;
      candidate := base_slug || '-' || counter;
    END LOOP;

    NEW.slug := candidate;
  END IF;

  RETURN NEW;
END;
$$;

-- 6. Trigger to auto-generate slug on INSERT
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'generate_event_slug_trigger'
  ) THEN
    CREATE TRIGGER generate_event_slug_trigger
      BEFORE INSERT ON public.events
      FOR EACH ROW EXECUTE FUNCTION public.generate_event_slug();
  END IF;
END $$;

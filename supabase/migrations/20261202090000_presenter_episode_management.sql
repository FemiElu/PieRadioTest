BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('pie-episodes', 'pie-episodes', true, 157286400, ARRAY['audio/mpeg', 'audio/mp3'])
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('images', 'images', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id IN ('pie-episodes', 'images') AND NOT public) THEN
    RAISE EXCEPTION 'Presenter episode buckets must be public for the existing playback and artwork URLs';
  END IF;
END $$;

DROP POLICY IF EXISTS "Allow presenters to upload episodes" ON storage.objects;
CREATE POLICY "Allow presenters to upload episodes" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'pie-episodes' AND public.is_presenter_or_admin());

DROP POLICY IF EXISTS "Allow presenters to update own episodes" ON storage.objects;
CREATE POLICY "Allow presenters to update own episodes" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'pie-episodes' AND (coalesce(owner_id, owner::text) = auth.uid()::text OR public.is_admin()))
  WITH CHECK (bucket_id = 'pie-episodes' AND (coalesce(owner_id, owner::text) = auth.uid()::text OR public.is_admin()));

DROP POLICY IF EXISTS "Allow presenters to delete own episodes" ON storage.objects;
CREATE POLICY "Allow presenters to delete own episodes" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'pie-episodes' AND (coalesce(owner_id, owner::text) = auth.uid()::text OR public.is_admin()));

DROP POLICY IF EXISTS presenter_episode_cover_insert ON storage.objects;
CREATE POLICY presenter_episode_cover_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'images' AND split_part(name, '/', 1) = 'presenter-episodes'
    AND public.is_presenter_or_admin());

CREATE INDEX IF NOT EXISTS episodes_presenter_air_date_idx
  ON public.episodes (presenter_id, aired_at DESC NULLS LAST, created_at DESC NULLS LAST, id)
  WHERE category IS NULL AND partnership_page_id IS NULL;

CREATE INDEX IF NOT EXISTS episodes_audio_key_idx ON public.episodes (file_key)
  WHERE file_key IS NOT NULL;

DROP POLICY IF EXISTS "Allow presenters to update own episodes" ON public.episodes;
CREATE POLICY "Allow presenters to update own episodes" ON public.episodes FOR UPDATE TO authenticated
  USING (public.is_admin() OR (public.is_presenter() AND presenter_id = auth.uid()
    AND category IS NULL AND partnership_page_id IS NULL))
  WITH CHECK (public.is_admin() OR (public.is_presenter() AND presenter_id = auth.uid()
    AND category IS NULL AND partnership_page_id IS NULL));

-- Presenter deletions go through the transaction below. The separate admin workflow retains its access.
DROP POLICY IF EXISTS "Allow presenters to delete own episodes" ON public.episodes;
CREATE POLICY "Allow admins to delete episodes" ON public.episodes FOR DELETE TO authenticated
  USING (public.is_admin());

CREATE TABLE public.presenter_episode_cleanup_jobs (
  episode_id uuid PRIMARY KEY,
  presenter_id uuid NOT NULL,
  file_key text,
  object_id uuid,
  outcome text NOT NULL CHECK (outcome IN ('pending', 'removed', 'retained', 'no_audio')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text
);

ALTER TABLE public.presenter_episode_cleanup_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.presenter_episode_cleanup_jobs FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON public.presenter_episode_cleanup_jobs TO service_role;

CREATE INDEX presenter_episode_cleanup_due_idx ON public.presenter_episode_cleanup_jobs (next_attempt_at)
  WHERE outcome = 'pending';
CREATE INDEX presenter_episode_cleanup_pending_key_idx ON public.presenter_episode_cleanup_jobs (file_key)
  WHERE outcome = 'pending';

-- Serialize new references and uploads for a key with the transaction that reserves it for cleanup.
CREATE FUNCTION public.presenter_episode_audio_available(p_file_key text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_file_key, 18675));
  RETURN NOT EXISTS (
    SELECT 1 FROM public.presenter_episode_cleanup_jobs
    WHERE file_key = p_file_key AND outcome = 'pending'
  );
END;
$$;
REVOKE ALL ON FUNCTION public.presenter_episode_audio_available(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.presenter_episode_audio_available(text) TO authenticated;

CREATE FUNCTION public.guard_presenter_episode_audio_reference() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.id IS DISTINCT FROM OLD.id THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(NEW.id::text, 18676));
    IF EXISTS (SELECT 1 FROM public.presenter_episode_cleanup_jobs WHERE episode_id = NEW.id) THEN
      RAISE EXCEPTION 'Episode has already been deleted' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF (TG_OP = 'INSERT' OR NEW.file_key IS DISTINCT FROM OLD.file_key) AND NEW.file_key IS NOT NULL
    AND NOT public.presenter_episode_audio_available(NEW.file_key) THEN
    RAISE EXCEPTION 'Episode audio is pending removal' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_presenter_episode_audio_reference() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_presenter_episode_audio_reference BEFORE INSERT OR UPDATE OF file_key, id ON public.episodes
  FOR EACH ROW EXECUTE FUNCTION public.guard_presenter_episode_audio_reference();

CREATE POLICY presenter_episode_audio_insert_reservation ON storage.objects AS RESTRICTIVE
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id <> 'pie-episodes' OR public.presenter_episode_audio_available(name)
  );
CREATE POLICY presenter_episode_audio_update_reservation ON storage.objects AS RESTRICTIVE
  FOR UPDATE TO authenticated WITH CHECK (
    bucket_id <> 'pie-episodes' OR public.presenter_episode_audio_available(name)
  );

CREATE FUNCTION public.presenter_owns_episode_audio(p_file_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_presenter_or_admin() AND EXISTS (
    SELECT 1 FROM storage.objects
    WHERE bucket_id = 'pie-episodes' AND name = p_file_key
      AND coalesce(owner_id, owner::text) = auth.uid()::text
  );
$$;
REVOKE ALL ON FUNCTION public.presenter_owns_episode_audio(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.presenter_owns_episode_audio(text) TO authenticated;

CREATE FUNCTION public.delete_presenter_episode(p_episode_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_key text;
  v_object uuid;
  v_owner text;
  v_outcome text;
BEGIN
  IF v_user IS NULL OR NOT coalesce(public.is_presenter_or_admin(), false) THEN
    RAISE EXCEPTION 'Presenter access required' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_episode_id::text, 18676));

  SELECT e.file_key INTO v_key FROM public.episodes e
  WHERE e.id = p_episode_id AND e.presenter_id = v_user
    AND e.category IS NULL AND e.partnership_page_id IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    SELECT outcome INTO v_outcome FROM public.presenter_episode_cleanup_jobs
    WHERE episode_id = p_episode_id AND presenter_id = v_user;
    RETURN coalesce(v_outcome, 'not_found');
  END IF;

  IF v_key IS NULL OR v_key = '' THEN
    v_outcome := 'no_audio';
  ELSIF v_key !~* '^[a-z0-9_/-][a-z0-9_./-]*[.]mp3$'
    OR v_key LIKE '/%' OR v_key LIKE '%//%' OR v_key LIKE '%..%' OR v_key LIKE '%/./%' THEN
    v_outcome := 'retained';
  ELSE
    PERFORM public.presenter_episode_audio_available(v_key);
    SELECT id, coalesce(owner_id, owner::text) INTO v_object, v_owner
    FROM storage.objects WHERE bucket_id = 'pie-episodes' AND name = v_key;

    IF v_object IS NULL THEN
      v_outcome := 'no_audio';
    ELSIF v_owner IS DISTINCT FROM v_user::text OR EXISTS (
      SELECT 1 FROM public.episodes WHERE file_key = v_key AND id <> p_episode_id
    ) THEN
      v_outcome := 'retained';
    ELSE
      v_outcome := 'pending';
    END IF;
  END IF;

  INSERT INTO public.presenter_episode_cleanup_jobs (episode_id, presenter_id, file_key, object_id, outcome)
  VALUES (p_episode_id, v_user, v_key, v_object, v_outcome);
  DELETE FROM public.episodes WHERE id = p_episode_id;
  RETURN v_outcome;
END;
$$;
REVOKE ALL ON FUNCTION public.delete_presenter_episode(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_presenter_episode(uuid) TO authenticated;

-- The database verifies object identity and references each time the Storage worker claims a job.
CREATE FUNCTION public.claim_presenter_episode_cleanup(p_episode_id uuid DEFAULT NULL, p_limit integer DEFAULT 3)
RETURNS TABLE (episode_id uuid, file_key text, attempts integer, outcome text)
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH ready AS (
    SELECT j.episode_id, CASE
      WHEN EXISTS (SELECT 1 FROM public.episodes e WHERE e.file_key = j.file_key) THEN 'retained'
      WHEN o.id IS NULL THEN 'removed'
      WHEN o.id IS DISTINCT FROM j.object_id
        OR coalesce(o.owner_id, o.owner::text) IS DISTINCT FROM j.presenter_id::text THEN 'retained'
      ELSE 'pending'
    END AS outcome
    FROM public.presenter_episode_cleanup_jobs j
    LEFT JOIN storage.objects o ON o.bucket_id = 'pie-episodes' AND o.name = j.file_key
    WHERE j.outcome = 'pending' AND j.next_attempt_at <= now()
      AND (p_episode_id IS NULL OR j.episode_id = p_episode_id)
    ORDER BY j.next_attempt_at, j.episode_id
    LIMIT least(greatest(p_limit, 1), 20)
    FOR UPDATE OF j SKIP LOCKED
  )
  UPDATE public.presenter_episode_cleanup_jobs j SET
    outcome = ready.outcome,
    attempts = j.attempts + 1,
    next_attempt_at = now() + interval '10 minutes',
    last_error = NULL
  FROM ready WHERE j.episode_id = ready.episode_id
  RETURNING j.episode_id, j.file_key, j.attempts, j.outcome;
$$;
REVOKE ALL ON FUNCTION public.claim_presenter_episode_cleanup(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_presenter_episode_cleanup(uuid, integer) TO service_role;

COMMIT;

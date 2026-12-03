-- Run as a database administrator after applying the Supabase migrations.
BEGIN;
SET LOCAL row_security = on;

INSERT INTO public.profiles (id, username, role) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'episode-test-one', 'presenter'),
  ('a1000000-0000-4000-8000-000000000002', 'episode-test-two', 'presenter'),
  ('a1000000-0000-4000-8000-000000000003', 'episode-test-listener', 'listener'),
  ('a1000000-0000-4000-8000-000000000004', 'episode-test-admin', 'admin');

INSERT INTO storage.buckets (id, name, public) VALUES ('pie-episodes', 'pie-episodes', true) ON CONFLICT DO NOTHING;
INSERT INTO storage.objects (bucket_id, name, owner_id) VALUES
  ('pie-episodes', 'presenter_test_exclusive.mp3', 'a1000000-0000-4000-8000-000000000001'),
  ('pie-episodes', 'presenter_test_shared.mp3', 'a1000000-0000-4000-8000-000000000001'),
  ('pie-episodes', 'presenter_test_other.mp3', 'a1000000-0000-4000-8000-000000000002');

INSERT INTO public.episodes (id, title, presenter_id, file_key, category) VALUES
  ('b1000000-0000-4000-8000-000000000001', 'My exclusive episode', 'a1000000-0000-4000-8000-000000000001', 'presenter_test_exclusive.mp3', NULL),
  ('b1000000-0000-4000-8000-000000000002', 'My shared episode', 'a1000000-0000-4000-8000-000000000001', 'presenter_test_shared.mp3', NULL),
  ('b1000000-0000-4000-8000-000000000003', 'Other presenter', 'a1000000-0000-4000-8000-000000000002', 'presenter_test_shared.mp3', NULL),
  ('b1000000-0000-4000-8000-000000000004', 'My unverified episode', 'a1000000-0000-4000-8000-000000000001', 'presenter_test_other.mp3', NULL),
  ('b1000000-0000-4000-8000-000000000005', 'My missing audio', 'a1000000-0000-4000-8000-000000000001', 'presenter_test_missing.mp3', NULL),
  ('b1000000-0000-4000-8000-000000000006', 'Unassigned', NULL, NULL, NULL),
  ('b1000000-0000-4000-8000-000000000007', 'Categorized', 'a1000000-0000-4000-8000-000000000001', NULL, 'episode-test-partnership'),
  ('b1000000-0000-4000-8000-000000000008', 'Former presenter', 'a1000000-0000-4000-8000-000000000003', NULL, NULL);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000003', true);
DO $$
BEGIN
  UPDATE public.episodes SET title = 'Not allowed' WHERE id = 'b1000000-0000-4000-8000-000000000008';
  IF FOUND THEN RAISE EXCEPTION 'A former presenter could edit'; END IF;
  BEGIN
    PERFORM public.delete_presenter_episode('b1000000-0000-4000-8000-000000000008');
    RAISE EXCEPTION 'A former presenter could delete';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000004', true);
DO $$ BEGIN
  IF public.delete_presenter_episode('b1000000-0000-4000-8000-000000000001') <> 'not_found' THEN
    RAISE EXCEPTION 'Admin could delete someone else through the presenter dashboard RPC';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
DO $$
BEGIN
  UPDATE public.episodes SET title = 'Not allowed' WHERE id = 'b1000000-0000-4000-8000-000000000003';
  IF FOUND THEN RAISE EXCEPTION 'Cross-presenter update succeeded'; END IF;
  UPDATE public.episodes SET title = 'Edited episode' WHERE id = 'b1000000-0000-4000-8000-000000000001';
  IF NOT FOUND THEN RAISE EXCEPTION 'Owner update failed'; END IF;
  DELETE FROM public.episodes WHERE id = 'b1000000-0000-4000-8000-000000000001';
  IF FOUND THEN RAISE EXCEPTION 'Owner bypassed the audio cleanup transaction'; END IF;

  IF NOT public.presenter_owns_episode_audio('presenter_test_exclusive.mp3')
    OR public.presenter_owns_episode_audio('presenter_test_other.mp3') THEN
    RAISE EXCEPTION 'Audio ownership check returned the wrong result';
  END IF;

  IF public.delete_presenter_episode('b1000000-0000-4000-8000-000000000003') <> 'not_found'
    OR public.delete_presenter_episode('b1000000-0000-4000-8000-000000000006') <> 'not_found'
    OR public.delete_presenter_episode('b1000000-0000-4000-8000-000000000007') <> 'not_found' THEN
    RAISE EXCEPTION 'Dashboard exposed an episode outside presenter management';
  END IF;

  IF public.delete_presenter_episode('b1000000-0000-4000-8000-000000000001') <> 'pending'
    OR public.delete_presenter_episode('b1000000-0000-4000-8000-000000000002') <> 'retained'
    OR public.delete_presenter_episode('b1000000-0000-4000-8000-000000000004') <> 'retained'
    OR public.delete_presenter_episode('b1000000-0000-4000-8000-000000000005') <> 'no_audio'
    OR public.delete_presenter_episode('b1000000-0000-4000-8000-000000000001') <> 'pending' THEN
    RAISE EXCEPTION 'Unexpected cleanup disposition';
  END IF;

  BEGIN
    INSERT INTO public.episodes (title, presenter_id, file_key)
    VALUES ('Reuse pending audio', auth.uid(), 'presenter_test_exclusive.mp3');
    RAISE EXCEPTION 'A new episode referenced reserved audio';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.episodes (id, title, presenter_id)
    VALUES ('b1000000-0000-4000-8000-000000000005', 'Replay a deleted upload', auth.uid());
    RAISE EXCEPTION 'A replay resurrected a deleted episode';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner_id)
    VALUES ('pie-episodes', 'presenter_test_exclusive.mp3', auth.uid()::text);
    RAISE EXCEPTION 'A browser upload reused a reserved key';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.claim_presenter_episode_cleanup();
    RAISE EXCEPTION 'Presenter had access to the cleanup worker';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.episodes WHERE id = 'b1000000-0000-4000-8000-000000000001')
    OR NOT EXISTS (SELECT 1 FROM public.episodes WHERE id = 'b1000000-0000-4000-8000-000000000003') THEN
    RAISE EXCEPTION 'Public episode listing did not reflect scoped deletion';
  END IF;
END $$;

SET LOCAL ROLE service_role;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.claim_presenter_episode_cleanup('b1000000-0000-4000-8000-000000000001')
       WHERE outcome = 'pending' AND attempts = 1 AND file_key = 'presenter_test_exclusive.mp3')
    OR EXISTS (SELECT 1 FROM public.claim_presenter_episode_cleanup('b1000000-0000-4000-8000-000000000001')) THEN
    RAISE EXCEPTION 'Cleanup did not exclusively claim the expected object';
  END IF;
END $$;

ROLLBACK;

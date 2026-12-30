-- Lookup indexes for the draft tables. Run once in the Supabase SQL editor, one statement at a time (CONCURRENTLY
-- cannot run inside a transaction). Adds nothing to and changes nothing in the saved data; members can keep drafting.
-- Without the first index, every saved pick reads the whole table of every pick ever made.
CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_mock_draft_picks_mock_draft_id ON public.mock_draft_picks (mock_draft_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_user_controlled_teams_mock_draft_id ON public.user_controlled_teams (mock_draft_id);
-- Check (read only): both rows should say true.
SELECT c.relname, i.indisvalid FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
WHERE c.relname IN ('ix_mock_draft_picks_mock_draft_id', 'ix_user_controlled_teams_mock_draft_id');
-- Undo: DROP INDEX CONCURRENTLY public.ix_mock_draft_picks_mock_draft_id; DROP INDEX CONCURRENTLY public.ix_user_controlled_teams_mock_draft_id;

-- Persist query geometry and evidence filters for saved searches and reruns.
-- NULL preserves the behavior of rows written before this migration.
alter table public.saved_searches
  add column if not exists search_options jsonb,
  add column if not exists last_result_source text;

alter table public.search_history
  add column if not exists exact_zip boolean;

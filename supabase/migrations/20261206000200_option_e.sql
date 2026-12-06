-- =============================================================================
-- Focus Brain by Dr. Ali — allow a fifth answer option (E)
-- ALTER TYPE ... ADD VALUE must be committed before the new value can be used,
-- so it lives in its own migration. Additive: existing four-option questions
-- are unaffected.
-- =============================================================================
alter type public.option_label add value if not exists 'E';

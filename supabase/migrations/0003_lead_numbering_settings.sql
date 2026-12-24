ALTER TABLE public.company_settings
  ADD COLUMN IF NOT EXISTS lead_prefix text NOT NULL DEFAULT 'LD-',
  ADD COLUMN IF NOT EXISTS lead_padding integer NOT NULL DEFAULT 5;

NOTIFY pgrst, 'reload schema';

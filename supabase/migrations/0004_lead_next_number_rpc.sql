-- Add editable lead_next_number & dynamic BEFORE INSERT trigger on leads
CREATE OR REPLACE FUNCTION erp_private.generate_lead_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix text := 'LD-';
  v_padding integer := 5;
  v_num bigint;
BEGIN
  IF NEW.lead_code IS NULL OR btrim(NEW.lead_code) = '' THEN
    SELECT COALESCE(NULLIF(lead_prefix, ''), 'LD-'), COALESCE(lead_padding, 5)
      INTO v_prefix, v_padding
    FROM public.company_settings
    WHERE id = 1;

    v_num := nextval('public.seq_lead_code');
    NEW.lead_code := v_prefix || lpad(v_num::text, GREATEST(1, LEAST(12, v_padding)), '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_leads_generate_code ON public.leads;
CREATE TRIGGER trg_leads_generate_code
  BEFORE INSERT ON public.leads
  FOR EACH ROW EXECUTE FUNCTION erp_private.generate_lead_code();

-- Remove static column default so the trigger controls prefix & padding
ALTER TABLE public.leads ALTER COLUMN lead_code SET DEFAULT '';

-- RPC for Settings page to update prefix, padding, and next sequence number atomically
CREATE OR REPLACE FUNCTION public.update_lead_number_settings(
  p_prefix text,
  p_padding integer,
  p_next_number bigint
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, erp_private
AS $$
DECLARE
  v_next bigint := GREATEST(1, COALESCE(p_next_number, 1));
  v_pad integer := GREATEST(1, LEAST(12, COALESCE(p_padding, 5)));
  v_pre text := COALESCE(NULLIF(btrim(p_prefix), ''), 'LD-');
BEGIN
  IF NOT (erp_private.is_super_or_admin() OR erp_private.has_permission('settings', 'edit')) THEN
    RAISE EXCEPTION 'Permission denied to edit lead numbering settings.';
  END IF;

  UPDATE public.company_settings
  SET lead_prefix = v_pre,
      lead_padding = v_pad
  WHERE id = 1;

  -- false = next call to nextval() will return exactly v_next
  PERFORM setval('public.seq_lead_code', v_next, false);
  RETURN v_next;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_next_lead_number()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN is_called THEN last_value + 1 ELSE last_value END
  FROM public.seq_lead_code;
$$;

GRANT EXECUTE ON FUNCTION public.update_lead_number_settings(text, integer, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_next_lead_number() TO authenticated;

NOTIFY pgrst, 'reload schema';

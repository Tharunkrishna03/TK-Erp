-- =============================================================================
-- Migration 0009: TK Employee Mobile App — Push Notification Device Tokens
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.employee_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_token text NOT NULL UNIQUE,
  platform text NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_employee_devices_user ON public.employee_devices(user_id);

DROP TRIGGER IF EXISTS trg_employee_devices_updated_at ON public.employee_devices;
CREATE TRIGGER trg_employee_devices_updated_at
  BEFORE UPDATE ON public.employee_devices
  FOR EACH ROW EXECUTE FUNCTION erp_private.set_updated_at();

ALTER TABLE public.employee_devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS employee_devices_own ON public.employee_devices;
CREATE POLICY employee_devices_own ON public.employee_devices
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_devices TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

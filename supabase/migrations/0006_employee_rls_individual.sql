DROP POLICY IF EXISTS employees_select ON public.employees;
CREATE POLICY employees_select ON public.employees FOR SELECT TO authenticated
  USING (
    profile_id = (SELECT auth.uid())
    OR erp_private.is_super_or_admin()
    OR erp_private.has_role('hr_manager')
  );

NOTIFY pgrst, 'reload schema';

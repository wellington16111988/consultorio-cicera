-- Applied in Supabase as migration 20261210121546.
-- Anonymous users must not access the patients table.
DROP POLICY IF EXISTS "Acesso exclusivo pacientes" ON public.patients;
CREATE POLICY "Acesso exclusivo pacientes"
ON public.patients
FOR ALL TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

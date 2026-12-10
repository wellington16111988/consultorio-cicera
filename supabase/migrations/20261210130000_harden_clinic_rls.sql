-- Harden tenant isolation for the clinic's sensitive records.
-- Every child row must reference records owned by the same authenticated user.

DROP POLICY IF EXISTS "Acesso exclusivo sessoes" ON public.sessions;
CREATE POLICY "Acesso exclusivo sessoes"
ON public.sessions
FOR ALL
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.patients p
    WHERE p.id = sessions.patient_id
      AND p.user_id = (SELECT auth.uid())
  )
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.patients p
    WHERE p.id = sessions.patient_id
      AND p.user_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS "Acesso exclusivo prontuario" ON public.clinical_notes;
CREATE POLICY "Acesso exclusivo prontuario"
ON public.clinical_notes
FOR ALL
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.patients p
    WHERE p.id = clinical_notes.patient_id
      AND p.user_id = (SELECT auth.uid())
  )
  AND (
    clinical_notes.session_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.sessions s
      WHERE s.id = clinical_notes.session_id
        AND s.user_id = (SELECT auth.uid())
        AND s.patient_id = clinical_notes.patient_id
    )
  )
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.patients p
    WHERE p.id = clinical_notes.patient_id
      AND p.user_id = (SELECT auth.uid())
  )
  AND (
    clinical_notes.session_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.sessions s
      WHERE s.id = clinical_notes.session_id
        AND s.user_id = (SELECT auth.uid())
        AND s.patient_id = clinical_notes.patient_id
    )
  )
);

-- The event trigger still invokes this function for DDL events.
-- It must not be callable through the exposed PostgREST RPC surface.
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

-- Index tenant filters and foreign-key lookups.
CREATE INDEX IF NOT EXISTS idx_patients_user_id ON public.patients (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON public.sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_patient_id ON public.sessions (patient_id);
CREATE INDEX IF NOT EXISTS idx_clinical_notes_user_id ON public.clinical_notes (user_id);
CREATE INDEX IF NOT EXISTS idx_clinical_notes_patient_id ON public.clinical_notes (patient_id);
CREATE INDEX IF NOT EXISTS idx_clinical_notes_session_id ON public.clinical_notes (session_id);

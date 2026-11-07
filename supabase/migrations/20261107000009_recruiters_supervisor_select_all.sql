-- Permitir a los supervisores leer todos los reclutadores (panel de administración).
-- El SELECT ya estaba restringido a la propia fila (id = auth.uid()) y a role='admin';
-- esta política suma lectura completa para role='supervisor' sin tocar las existentes.
DROP POLICY IF EXISTS "recruiters_select_supervisor_all" ON recruiters;
CREATE POLICY "recruiters_select_supervisor_all"
  ON recruiters FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM recruiters r
      WHERE r.id = auth.uid() AND r.role = 'supervisor'
    )
  );

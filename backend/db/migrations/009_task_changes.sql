-- =============================================================================
-- Migración 009 — «Mis cambios»: historial de ediciones de tareas importadas (hito 5, CP-008)
-- =============================================================================
-- Una fila por CAMPO cambiado; las filas de una misma edición comparten `version_id`
-- (una «versión»). Se conservan como máximo las 10 versiones más recientes por tarea (lo aplica
-- el repositorio). Al completar o borrar la tarea se borra su historial (ON DELETE CASCADE o
-- explícitamente); al desvincularla de Moodle con «Conservar» se mantiene.
--   kind = 'mine'           → «Cambiaste la fecha: A → B».
--   kind = 'moodleOverride' → «Moodle actualizó X; se aplicó su versión y se guardó la tuya».
-- Idempotente; no toca datos existentes.
-- =============================================================================

CREATE TABLE IF NOT EXISTS task_changes (
  id           UUID PRIMARY KEY,
  -- Orden de inserción (los empates de reloj no importan): la versión más nueva = seq mayor.
  seq          BIGSERIAL NOT NULL,
  user_id      UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  task_id      UUID NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  version_id   UUID NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('mine', 'moodleOverride')),
  field        TEXT NOT NULL CHECK (field IN ('title', 'description', 'dueDate', 'dueTime', 'subjectId')),
  moodle_value TEXT,
  my_value     TEXT,
  changed_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS task_changes_task_idx ON task_changes (task_id, seq DESC);
CREATE INDEX IF NOT EXISTS task_changes_user_idx ON task_changes (user_id);

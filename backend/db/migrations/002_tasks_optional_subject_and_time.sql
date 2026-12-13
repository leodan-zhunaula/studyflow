-- =============================================================================
-- Migración 002 — Materia opcional y hora de entrega (reglas v0.4 · 3 y 4)
-- =============================================================================
-- Qué cambia:
--   1. tasks.subject_id deja de ser NOT NULL: NULL = «Sin materia».
--   2. tasks.due_time (TIME, NULL): hora de entrega opcional. Sin hora, la
--      tarea vence al final del día.
--   3. CHECK tasks_time_needs_date_check: no puede haber hora sin fecha.
--
-- Consecuencias:
--   - DROP NOT NULL solo AFLOJA una regla: no cambia ni borra ninguna fila. Todas
--     las tareas existentes conservan su materia.
--   - La llave foránea (ON DELETE RESTRICT) NO cambia: la BD sigue sin dejar
--     borrar una materia con tareas. El backend las mueve o las deja sin materia
--     antes de borrar.
--   - La columna nueva admite NULL y no tiene DEFAULT: añadirla es instantáneo y
--     todas las tareas quedan "sin hora" (vencen al final del día, como hoy).
--   - El CHECK se valida contra las filas existentes; como todas tienen
--     due_time NULL, no puede fallar.
--   - Es IDEMPOTENTE: ejecutarla dos veces no da error.
--   - Todo va en una transacción: o se aplica entero o nada.
--
-- Cómo aplicarla (con tu .env local; revísala antes de usarla en producción):
--   psql "$DATABASE_URL" -f db/migrations/002_tasks_optional_subject_and_time.sql
--
-- Cómo deshacerla (solo si ninguna tarea quedó sin materia ni con hora):
--   ALTER TABLE tasks DROP CONSTRAINT tasks_time_needs_date_check;
--   ALTER TABLE tasks DROP COLUMN due_time;
--   ALTER TABLE tasks ALTER COLUMN subject_id SET NOT NULL;
-- -----------------------------------------------------------------------------

BEGIN;

ALTER TABLE tasks ALTER COLUMN subject_id DROP NOT NULL;

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS due_time TIME;

-- ADD CONSTRAINT no tiene IF NOT EXISTS: se comprueba a mano en el catálogo.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tasks_time_needs_date_check') THEN
    ALTER TABLE tasks ADD CONSTRAINT tasks_time_needs_date_check
      CHECK (due_time IS NULL OR due_date IS NOT NULL);
  END IF;
END $$;

COMMIT;

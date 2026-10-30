-- =============================================================================
-- Migración 001 — Archivo de revisión y UIDs descartados (sincronización Moodle)
-- =============================================================================
-- ¿QUÉ ES UNA MIGRACIÓN? schema.sql crea la base de datos DESDE CERO; una
-- migración lleva una base que YA tiene datos de la versión anterior a la
-- nueva, sin perderlos. Por eso aquí hay ALTER TABLE y no CREATE TABLE tasks.
--
-- Qué cambia:
--   1. tasks.archived_at  (TIMESTAMPTZ, NULL): cuándo se archivó la tarea.
--   2. tasks.confirmed_at (TIMESTAMPTZ, NULL): cuándo la confirmaste; ya no se
--      vuelve a archivar por faltar en el calendario.
--   3. CHECK: solo las tareas de Moodle pueden estar archivadas.
--   4. Tabla dismissed_external_uids: UIDs de tareas importadas que borraste,
--      para que la sincronización no las recree.
--
-- Consecuencias:
--   - Las columnas nuevas admiten NULL y no tienen DEFAULT: añadirlas es
--     instantáneo y TODAS las tareas existentes quedan "no archivadas, no
--     confirmadas". No se modifica ni borra ninguna fila.
--   - El CHECK se valida contra las filas existentes; como todas tienen
--     archived_at NULL, no puede fallar.
--   - Sin índices nuevos: con unos cientos de tareas, filtrar por
--     archived_at IS NULL recorriendo la tabla es instantáneo. external_uid ya
--     tiene índice (UNIQUE) y la tabla nueva usa su PRIMARY KEY.
--   - Es IDEMPOTENTE (IF NOT EXISTS): ejecutarla dos veces no da error.
--   - Todo va en una transacción: o se aplica entero o nada.
--
-- Cómo aplicarla (con tu .env local, NO en producción sin revisarla):
--   psql "$DATABASE_URL" -f db/migrations/001_moodle_sync_archive.sql
-- -----------------------------------------------------------------------------

BEGIN;

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS archived_at  TIMESTAMPTZ;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ;

-- ADD CONSTRAINT no tiene IF NOT EXISTS: se comprueba a mano en el catálogo
-- (pg_constraint) para que la migración se pueda repetir sin error.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tasks_archive_only_moodle_check') THEN
    ALTER TABLE tasks ADD CONSTRAINT tasks_archive_only_moodle_check
      CHECK (archived_at IS NULL OR source = 'moodle');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS dismissed_external_uids (
  external_uid TEXT PRIMARY KEY,
  dismissed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMIT;

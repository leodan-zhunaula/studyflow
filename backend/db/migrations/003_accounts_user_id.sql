-- =============================================================================
-- Migración 003 — Preparar cuentas (users, settings y user_id en tareas/materias)
-- =============================================================================
-- Qué cambia:
--   1. Crea la tabla `users` y una cuenta por defecto
--      ('00000000-0000-4000-8000-000000000001', coincide con DEFAULT_USER_ID).
--   2. Crea la tabla `settings` con `user_id NOT NULL UNIQUE` y la fila por
--      defecto para la cuenta inicial.
--   3. Añade `user_id NOT NULL` (FK a `users`) en `subjects`, `tasks` y
--      `dismissed_external_uids`, asignando TODAS las filas existentes a la
--      cuenta por defecto sin perder datos.
--   4. Cambia las restricciones únicas globales (`subjects.name` y
--      `tasks.external_uid`, más la PK de `dismissed_external_uids`) para que
--      sean únicas POR CUENTA.
--
-- Es IDEMPOTENTE: ejecutarla dos veces no da error ni modifica datos ya
-- asignados a otra cuenta (`WHERE user_id IS NULL`).
--
-- Cómo aplicarla:
--   psql "$DATABASE_URL" -f db/migrations/003_accounts_user_id.sql
-- -----------------------------------------------------------------------------

BEGIN;

-- 1. Tabla de cuentas y cuenta por defecto
CREATE TABLE IF NOT EXISTS users (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email               TEXT NOT NULL CHECK (length(trim(email)) > 0),
  name                TEXT NOT NULL CHECK (length(trim(name)) > 0),
  password_hash       TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  password_changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (lower(email));

INSERT INTO users (id, email, name) VALUES
  ('00000000-0000-4000-8000-000000000001', 'default@studyflow.local', 'Estudiante')
ON CONFLICT (id) DO NOTHING;

-- 2. Tabla de ajustes con user_id
CREATE TABLE IF NOT EXISTS settings (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  sync_on_open         BOOLEAN NOT NULL DEFAULT true,
  missing_task_mode    TEXT NOT NULL DEFAULT 'keep'
                       CHECK (missing_task_mode IN ('keep', 'autoDelete')),
  auto_delete_days     INTEGER CHECK (auto_delete_days IS NULL OR auto_delete_days >= 3),
  auto_priority        BOOLEAN NOT NULL DEFAULT false,
  default_priority     TEXT NOT NULL DEFAULT 'medium'
                       CHECK (default_priority IN ('low', 'medium', 'high')),
  time_format          TEXT NOT NULL DEFAULT '24h'
                       CHECK (time_format IN ('24h', '12h')),
  timezone             TEXT NOT NULL DEFAULT 'America/Guayaquil',
  week_starts_on       TEXT NOT NULL DEFAULT 'monday'
                       CHECK (week_starts_on IN ('monday', 'sunday')),
  university           TEXT NOT NULL DEFAULT '',
  notification_channel TEXT NOT NULL DEFAULT 'inApp'
                       CHECK (notification_channel IN ('inApp', 'inAndOut')),
  reminder_offsets     INTEGER[] NOT NULL DEFAULT '{1440,60}',
  reminder_delivery    JSONB NOT NULL DEFAULT '{"mode":"fixedTime","time":"20:00"}'::jsonb,
  overdue_daily_alert  BOOLEAN NOT NULL DEFAULT true,
  sync_alerts          BOOLEAN NOT NULL DEFAULT true,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT settings_auto_delete_requires_days CHECK (
    missing_task_mode <> 'autoDelete' OR auto_delete_days IS NOT NULL
  )
);

INSERT INTO settings (user_id) VALUES
  ('00000000-0000-4000-8000-000000000001')
ON CONFLICT (user_id) DO NOTHING;

-- 3. subjects.user_id
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS user_id UUID;
UPDATE subjects SET user_id = '00000000-0000-4000-8000-000000000001' WHERE user_id IS NULL;
ALTER TABLE subjects ALTER COLUMN user_id SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subjects_user_id_fkey') THEN
    ALTER TABLE subjects ADD CONSTRAINT subjects_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
  END IF;
END $$;

DROP INDEX IF EXISTS subjects_name_unique;
CREATE UNIQUE INDEX IF NOT EXISTS subjects_user_name_unique ON subjects (user_id, lower(name));
CREATE INDEX IF NOT EXISTS subjects_user_id_idx ON subjects (user_id);

-- 4. tasks.user_id
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS user_id UUID;
UPDATE tasks SET user_id = '00000000-0000-4000-8000-000000000001' WHERE user_id IS NULL;
ALTER TABLE tasks ALTER COLUMN user_id SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tasks_user_id_fkey') THEN
    ALTER TABLE tasks ADD CONSTRAINT tasks_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS tasks_user_id_idx ON tasks (user_id);

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_external_uid_key;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tasks_user_external_uid_unique') THEN
    ALTER TABLE tasks ADD CONSTRAINT tasks_user_external_uid_unique UNIQUE (user_id, external_uid);
  END IF;
END $$;

-- 5. dismissed_external_uids.user_id
ALTER TABLE dismissed_external_uids ADD COLUMN IF NOT EXISTS user_id UUID;
UPDATE dismissed_external_uids SET user_id = '00000000-0000-4000-8000-000000000001' WHERE user_id IS NULL;
ALTER TABLE dismissed_external_uids ALTER COLUMN user_id SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dismissed_external_uids_user_id_fkey') THEN
    ALTER TABLE dismissed_external_uids ADD CONSTRAINT dismissed_external_uids_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  -- Si la PK actual solo tiene una columna (external_uid), la reemplazamos por (user_id, external_uid).
  IF EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'dismissed_external_uids'
      AND c.contype = 'p'
      AND array_length(c.conkey, 1) = 1
  ) THEN
    ALTER TABLE dismissed_external_uids DROP CONSTRAINT dismissed_external_uids_pkey;
    ALTER TABLE dismissed_external_uids ADD PRIMARY KEY (user_id, external_uid);
  END IF;
END $$;

COMMIT;

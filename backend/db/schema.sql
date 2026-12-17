-- =============================================================================
-- db/schema.sql — Esquema de StudyFlow en PostgreSQL
-- =============================================================================
-- Crea las tablas desde cero. Las reglas (NOT NULL, CHECK, UNIQUE, FOREIGN KEY)
-- viven AQUÍ además de en el backend: si un día el código tiene un bug, la base
-- de datos sigue rechazando datos inválidos.
--
-- Convenciones:
--   - Nombres en snake_case (PostgreSQL pasa a minúsculas lo que no va entre
--     comillas: dueDate acabaría siendo duedate).
--   - La clave primaria de cada tabla se llama `id`; `<tabla>_id` es una FK.
--   - El repositorio traduce snake_case ↔ camelCase (due_date ↔ dueDate).
-- -----------------------------------------------------------------------------

-- Orden: primero `users`, luego `settings`, `subjects` y `tasks`.

CREATE TABLE users (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email               TEXT NOT NULL CHECK (length(trim(email)) > 0),
  name                TEXT NOT NULL CHECK (length(trim(name)) > 0),
  password_hash       TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  password_changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_email_unique ON users (lower(email));


CREATE TABLE settings (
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


CREATE TABLE subjects (
  -- UUID generado por PostgreSQL (gen_random_uuid() viene incluido desde la
  -- versión 13). No revela cuántas filas hay ni se puede adivinar.
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,

  -- NOT NULL no impide el texto vacío; el CHECK sí ('   ' también cuenta).
  name       TEXT NOT NULL CHECK (length(trim(name)) > 0),

  -- Guardamos una CLAVE de color, no clases de Tailwind: cómo se pinta es
  -- decisión del frontend. La lista coincide con VALID_SUBJECT_COLORS.
  color      TEXT NOT NULL DEFAULT 'blue'
             CHECK (color IN ('blue', 'cyan', 'indigo', 'emerald', 'purple', 'rose', 'amber', 'sky')),

  -- Código del curso si la materia vino de Moodle (migración 006).
  moodle_course_code TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX subjects_user_id_idx ON subjects (user_id);

-- Nombre único POR CUENTA y SIN distinguir mayúsculas: "Redes" y "redes" son
-- la misma materia dentro de la misma cuenta, pero otra cuenta sí puede tener
-- su propia materia "Redes".
CREATE UNIQUE INDEX subjects_user_name_unique ON subjects (user_id, lower(name));

-- Un código de curso de Moodle solo puede tener UNA materia por cuenta.
CREATE UNIQUE INDEX subjects_user_course_code_unique
  ON subjects (user_id, lower(moodle_course_code))
  WHERE moodle_course_code IS NOT NULL;


-- Reglas por curso de Moodle (migración 006, D-07): a qué materia van las
-- tareas de cada código de curso, o si la materia se vuelve a crear.
CREATE TABLE moodle_courses (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  code       TEXT NOT NULL CHECK (length(trim(code)) > 0),
  subject_id UUID REFERENCES subjects (id) ON DELETE SET NULL,
  policy     TEXT NOT NULL DEFAULT 'assign' CHECK (policy IN ('assign', 'recreate')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX moodle_courses_user_code_unique ON moodle_courses (user_id, lower(code));


CREATE TABLE tasks (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  user_id      UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,

  title        TEXT NOT NULL CHECK (length(trim(title)) > 0),

  -- "Sin descripción" = '' (una sola forma de decirlo, nunca NULL). El
  -- frontend trata description como string y llama a .toLowerCase().
  description  TEXT NOT NULL DEFAULT '',

  -- Cada tarea pertenece a UNA materia o a ninguna: NULL = «Sin materia»
  -- (reglas v0.4 · 3). ON DELETE RESTRICT sigue protegiendo: la BD no deja
  -- borrar una materia con tareas; el backend primero las mueve (fusionar) o
  -- las deja sin materia, y después borra (reglas v0.4 · 4).
  subject_id   UUID REFERENCES subjects (id) ON DELETE RESTRICT,

  -- Solo 3 valores fijos: un CHECK basta, no hace falta una tabla aparte.
  priority     TEXT NOT NULL DEFAULT 'medium'
               CHECK (priority IN ('low', 'medium', 'high')),

  -- DATE = solo el día ('2026-10-28'), sin hora ni zona horaria. NULL = sin
  -- fecha límite.
  due_date     DATE,

  -- Hora de entrega opcional (v0.4). NULL = sin hora: vence al FINAL del día.
  -- TIME no lleva zona horaria a propósito: "las 23:59 del 30" significa lo
  -- mismo estés donde estés. Ver docs/producto/PLAN-REDISENO.md, sección 4.
  due_time     TIME,

  completed    BOOLEAN NOT NULL DEFAULT false,

  -- De dónde viene la tarea. 'moodle' llegará con la importación del
  -- calendario iCal; mientras tanto todas son 'manual'.
  source       TEXT NOT NULL DEFAULT 'manual'
               CHECK (source IN ('manual', 'moodle')),

  -- UID del evento de Moodle, para no duplicar al reimportar dentro de la
  -- misma cuenta. UNIQUE (user_id, external_uid) permite varios NULL en
  -- PostgreSQL, así que las tareas manuales no chocan entre sí.
  external_uid TEXT,

  -- TIMESTAMPTZ = instante exacto (se guarda en UTC). El backend actualiza
  -- updated_at en cada edición.
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Archivo de revisión de Moodle (ver db/migrations/001_moodle_sync_archive.sql).
  -- archived_at: cuándo se archivó porque dejó de venir en el calendario; NULL =
  -- no archivada. confirmed_at: cuándo la confirmaste ("Confirmar"); una tarea
  -- confirmada ya no se archiva por faltar en el calendario.
  archived_at  TIMESTAMPTZ,
  confirmed_at TIMESTAMPTZ,

  -- Revisión v0.4 (migración 005). linked_to_moodle: true = Moodle la mantiene
  -- al día; false = manual o «Conservada» desde Revisión. moodle_snapshot es la
  -- copia de lo último que envió Moodle (no sale por la API).
  linked_to_moodle  BOOLEAN NOT NULL DEFAULT false,
  moodle_updated_at TIMESTAMPTZ,
  external_url      TEXT,
  moodle_snapshot   JSONB,

  -- CP-010 / CP-011 (migración 008). reminders: antelaciones en minutos (NULL = ajustes generales);
  -- reminder_at: instante exacto del aviso; completed_at: cuándo se completó (a las 24 h se borra).
  reminders    INTEGER[],
  reminder_at  TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,

  CONSTRAINT tasks_linked_only_moodle_check CHECK (linked_to_moodle = false OR source = 'moodle'),

  -- Coherencia entre las dos columnas de Moodle: una tarea manual no tiene
  -- UID externo y una de Moodle siempre lo tiene.
  CONSTRAINT tasks_source_uid_check CHECK (
    (source = 'manual' AND external_uid IS NULL) OR
    (source = 'moodle' AND external_uid IS NOT NULL)
  ),

  -- Una hora sin día no tiene sentido: la BD lo impide aunque el backend fallara.
  CONSTRAINT tasks_time_needs_date_check CHECK (due_time IS NULL OR due_date IS NOT NULL),

  -- Las tareas manuales NUNCA se archivan (regla de Leo). La BD lo garantiza
  -- aunque un bug del backend intentara archivar una.
  CONSTRAINT tasks_archive_only_moodle_check CHECK (archived_at IS NULL OR source = 'moodle'),

  CONSTRAINT tasks_user_external_uid_unique UNIQUE (user_id, external_uid)
);

-- PostgreSQL NO crea índices para las FK automáticamente. Estos aceleran
-- filtrar por cuenta o materia y las comprobaciones de FK.
CREATE INDEX tasks_user_id_idx ON tasks (user_id);
CREATE INDEX tasks_subject_id_idx ON tasks (subject_id);


-- Elementos de la Revisión v0.4 (migración 005): lo que Moodle dejó pendiente
-- de decidir. Al resolverlos se conservan (resolved_at, resolution) para no
-- volver a avisar de lo mismo.
CREATE TABLE review_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type                TEXT NOT NULL
                      CHECK (type IN ('missing', 'duplicate', 'changed', 'subject', 'returned')),
  task_id             UUID REFERENCES tasks (id) ON DELETE CASCADE,
  other_task_id       UUID REFERENCES tasks (id) ON DELETE CASCADE,
  subject_id          UUID REFERENCES subjects (id) ON DELETE CASCADE,
  similar_subject_id  UUID REFERENCES subjects (id) ON DELETE SET NULL,
  course_code         TEXT,
  similarity          INTEGER CHECK (similarity IS NULL OR similarity BETWEEN 0 AND 100),
  changes             JSONB,
  moodle_fields       JSONB,
  kept_at             TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at         TIMESTAMPTZ,
  resolution          TEXT
);

CREATE INDEX review_items_open_idx ON review_items (user_id, type) WHERE resolved_at IS NULL;
CREATE INDEX review_items_task_idx ON review_items (task_id);


-- UIDs de eventos de Moodle que BORRASTE a mano (una "lápida" o tombstone).
-- Al borrar una tarea importada, su UID se apunta aquí y la sincronización ya
-- no la vuelve a crear para esa cuenta.
CREATE TABLE dismissed_external_uids (
  user_id      UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  external_uid TEXT NOT NULL,
  dismissed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, external_uid)
);


-- Conexión con Moodle por cuenta: la URL se guarda cifrada (AES-256-GCM) y
-- nunca se devuelve por la API.
CREATE TABLE moodle_connections (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  encrypted_url     TEXT,
  domain            TEXT,
  last_sync_at      TIMESTAMPTZ,
  last_sync_events  INTEGER,
  last_error        JSONB,
  last_sync_summary JSONB,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Contador histórico de completadas por cuenta + triggers (migración 008, CP-011).
CREATE TABLE IF NOT EXISTS account_stats (
  user_id         UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  completed_total INTEGER NOT NULL DEFAULT 0 CHECK (completed_total >= 0)
);

-- Antes de guardar: una completada siempre tiene completed_at y una pendiente no.
CREATE OR REPLACE FUNCTION tasks_normalize_completed_at() RETURNS trigger AS $$
BEGIN
  IF NEW.completed THEN
    IF NEW.completed_at IS NULL THEN NEW.completed_at := now(); END IF;
  ELSE
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tasks_normalize_completed_at_trg ON tasks;
CREATE TRIGGER tasks_normalize_completed_at_trg
  BEFORE INSERT OR UPDATE OF completed, completed_at ON tasks
  FOR EACH ROW EXECUTE FUNCTION tasks_normalize_completed_at();

-- Después de guardar: completar suma 1; desmarcar resta 1 (sin bajar de 0). Borrar NO toca el contador.
CREATE OR REPLACE FUNCTION tasks_count_completed() RETURNS trigger AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.completed) OR (TG_OP = 'UPDATE' AND NEW.completed AND NOT OLD.completed) THEN
    INSERT INTO account_stats (user_id, completed_total) VALUES (NEW.user_id, 1)
    ON CONFLICT (user_id) DO UPDATE SET completed_total = account_stats.completed_total + 1;
  ELSIF TG_OP = 'UPDATE' AND NOT NEW.completed AND OLD.completed THEN
    UPDATE account_stats SET completed_total = GREATEST(completed_total - 1, 0) WHERE user_id = NEW.user_id;
  END IF;
  RETURN NULL;
END
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tasks_count_completed_trg ON tasks;
CREATE TRIGGER tasks_count_completed_trg
  AFTER INSERT OR UPDATE OF completed ON tasks
  FOR EACH ROW EXECUTE FUNCTION tasks_count_completed();

-- «Mis cambios» (migración 009, hito 5 / CP-008).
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

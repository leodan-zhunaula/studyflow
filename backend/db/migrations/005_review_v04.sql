-- =============================================================================
-- Migración 005 — Revisión v0.4 (hito 4)
-- =============================================================================
-- Qué cambia:
--   1. `tasks` gana cuatro columnas:
--        linked_to_moodle  true = Moodle la mantiene al día; false = manual o
--                          «Conservada» desde Revisión (D-09).
--        moodle_updated_at última vez que una sincronización la cambió.
--        external_url      enlace «Abrir en Moodle» (propiedad URL del .ics).
--        moodle_snapshot   copia de lo ÚLTIMO que envió Moodle (título,
--                          descripción, fecha, hora y materia). Sirve para
--                          distinguir «el estudiante editó» de «Moodle
--                          cambió». No sale por la API.
--      Las tareas importadas que ya existían pasan a linked_to_moodle = true.
--   2. Crea `review_items`: los elementos de la Revisión (ya no está en
--      Moodle, posible duplicado, cambió, materias, volvió). Se conservan al
--      resolverlos (`resolved_at`/`resolution`) para no volver a avisar de lo
--      mismo.
--
-- Es IDEMPOTENTE: el relleno de `linked_to_moodle` solo ocurre la PRIMERA vez
-- (cuando la columna aún no existe); si se ejecutara de nuevo, no volvería a
-- vincular las tareas que el estudiante «Conservó».
-- -----------------------------------------------------------------------------

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'tasks' AND column_name = 'linked_to_moodle'
  ) THEN
    ALTER TABLE tasks ADD COLUMN linked_to_moodle BOOLEAN NOT NULL DEFAULT false;
    UPDATE tasks SET linked_to_moodle = true WHERE source = 'moodle';
  END IF;
END $$;

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS moodle_updated_at TIMESTAMPTZ;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS external_url      TEXT;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS moodle_snapshot   JSONB;

-- Una tarea manual nunca está vinculada a Moodle.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tasks_linked_only_moodle_check') THEN
    ALTER TABLE tasks ADD CONSTRAINT tasks_linked_only_moodle_check
      CHECK (linked_to_moodle = false OR source = 'moodle');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS review_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type                TEXT NOT NULL
                      CHECK (type IN ('missing', 'duplicate', 'changed', 'subject', 'returned')),
  -- Si se borra la tarea (o la materia), sus elementos desaparecen con ella.
  task_id             UUID REFERENCES tasks (id) ON DELETE CASCADE,
  other_task_id       UUID REFERENCES tasks (id) ON DELETE CASCADE,
  subject_id          UUID REFERENCES subjects (id) ON DELETE CASCADE,
  similar_subject_id  UUID REFERENCES subjects (id) ON DELETE SET NULL,
  course_code         TEXT,
  similarity          INTEGER CHECK (similarity IS NULL OR similarity BETWEEN 0 AND 100),
  changes             JSONB,
  -- Lo que Moodle mandó (para aplicarlo al resolver). No sale por la API.
  moodle_fields       JSONB,
  kept_at             TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at         TIMESTAMPTZ,
  resolution          TEXT
);

-- Casi todas las consultas piden «los abiertos de esta cuenta».
CREATE INDEX IF NOT EXISTS review_items_open_idx ON review_items (user_id, type) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS review_items_task_idx ON review_items (task_id);

COMMIT;

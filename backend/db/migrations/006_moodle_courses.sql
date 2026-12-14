-- =============================================================================
-- Migración 006 — Cursos de Moodle por cuenta y código de curso en las materias
-- =============================================================================
-- Qué cambia (D-07, aprobado; hito 4):
--   1. `subjects.moodle_course_code`: código del curso si la materia vino de
--      Moodle (pantallas 25 y 27). Único por cuenta sin distinguir mayúsculas.
--   2. Tabla `moodle_courses`: una regla por (cuenta, código de curso) que dice
--      a qué materia van las tareas de ese curso (`assign`) o si la materia se
--      vuelve a crear al importar (`recreate`). Sustituye a MOODLE_COURSE_NAMES.
--      Si la materia se borra, `subject_id` pasa a NULL («Sin materia»).
--
-- Es IDEMPOTENTE (`IF NOT EXISTS`) y transaccional.
-- -----------------------------------------------------------------------------

BEGIN;

ALTER TABLE subjects ADD COLUMN IF NOT EXISTS moodle_course_code TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS subjects_user_course_code_unique
  ON subjects (user_id, lower(moodle_course_code))
  WHERE moodle_course_code IS NOT NULL;

CREATE TABLE IF NOT EXISTS moodle_courses (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  code       TEXT NOT NULL CHECK (length(trim(code)) > 0),
  subject_id UUID REFERENCES subjects (id) ON DELETE SET NULL,
  policy     TEXT NOT NULL DEFAULT 'assign' CHECK (policy IN ('assign', 'recreate')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS moodle_courses_user_code_unique ON moodle_courses (user_id, lower(code));

COMMIT;

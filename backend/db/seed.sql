-- =============================================================================
-- db/seed.sql — Datos de ejemplo para desarrollo (studyflow_dev)
-- =============================================================================
-- SOLO para desarrollo: nunca ejecutar en producción.
-- Es IDEMPOTENTE: se puede ejecutar varias veces sin duplicar filas
-- (ON CONFLICT DO NOTHING). No borra ni modifica datos existentes.
--
-- Usamos UUID fijos para poder referenciar las materias desde las tareas y
-- para que los datos sean reproducibles entre máquinas.
-- Requiere haber ejecutado antes db/schema.sql.
-- -----------------------------------------------------------------------------

-- Cuenta por defecto para desarrollo (coincide con DEFAULT_USER_ID).
INSERT INTO users (id, email, name) VALUES
  ('00000000-0000-4000-8000-000000000001', 'default@studyflow.local', 'Estudiante')
ON CONFLICT (id) DO NOTHING;

INSERT INTO settings (user_id) VALUES
  ('00000000-0000-4000-8000-000000000001')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO subjects (id, user_id, name, color) VALUES
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-4000-8000-000000000001', 'Desarrollo Web',          'blue'),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-4000-8000-000000000001', 'Bases de Datos',          'emerald'),
  ('33333333-3333-4333-8333-333333333333', '00000000-0000-4000-8000-000000000001', 'Ingeniería de Software',  'indigo'),
  -- Materia SIN tareas: sirve para probar que se puede borrar.
  ('44444444-4444-4444-8444-444444444444', '00000000-0000-4000-8000-000000000001', 'Redes',                   'rose')
ON CONFLICT (id) DO NOTHING;

-- Cubre: las 3 prioridades, con y sin fecha, hechas y pendientes, descripción
-- vacía, y las dos orígenes ('manual' sin UID; 'moodle' con UID).
INSERT INTO tasks (id, user_id, title, description, subject_id, priority, due_date, completed, source, external_uid, linked_to_moodle) VALUES
  ('aaaaaaa1-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Repasar arquitectura en capas',
   'Diferencia entre controlador, servicio y repositorio.',
   '33333333-3333-4333-8333-333333333333', 'high',   '2026-10-30', false, 'manual', NULL, false),

  ('aaaaaaa2-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Configurar conexión PostgreSQL',
   '',
   '22222222-2222-4222-8222-222222222222', 'medium', NULL,         false, 'manual', NULL, false),

  ('aaaaaaa3-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'Maquetar la vista de calendario',
   'Usar Tailwind.',
   '11111111-1111-4111-8111-111111111111', 'low',    '2026-11-05', true,  'manual', NULL, false),

  ('aaaaaaa4-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', 'Entrega: diagrama entidad-relación',
   'Importada del calendario de Moodle.',
   '22222222-2222-4222-8222-222222222222', 'high',   '2026-11-12', false, 'moodle', 'evt-2026-bd-0001@moodle.example', true)
ON CONFLICT (id) DO NOTHING;

-- Reglas v0.4 (requiere db/migrations/002_tasks_optional_subject_and_time.sql
-- o un schema.sql reciente): una tarea «Sin materia» y otra con hora de entrega.
INSERT INTO tasks (id, user_id, title, description, subject_id, priority, due_date, due_time, completed, source, external_uid) VALUES
  ('aaaaaaa5-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001', 'Comprar cuaderno de apuntes',
   '', NULL, 'low', NULL, NULL, false, 'manual', NULL),

  ('aaaaaaa6-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000001', 'Subir informe de laboratorio',
   'Antes de las 23:59 en el aula virtual.',
   '11111111-1111-4111-8111-111111111111', 'high', '2026-11-20', '23:59', false, 'manual', NULL)
ON CONFLICT (id) DO NOTHING;

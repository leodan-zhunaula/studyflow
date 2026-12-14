-- =============================================================================
-- Migración 007 — Pasar el archivo de 2 días (v0.2) a Revisión (CP-006, paso A)
-- =============================================================================
-- Contexto: hasta el hito 4, una tarea de Moodle que dejaba de venir en el
-- calendario se «archivaba» (`archived_at`) y esperaba 2 días en una pantalla
-- aparte. Desde el hito 4 esas tareas van a Revisión («Ya no está en Moodle»).
-- Esta migración convierte las que YA estaban archivadas.
--
-- Qué hace (solo datos, sin borrar nada):
--   1. Por cada tarea con `archived_at`, crea un aviso `missing` en
--      `review_items`, con `created_at` = la fecha en que se archivó (así el
--      borrado automático y «ya no está desde…» cuentan desde el día real).
--   2. Pone `archived_at = NULL` en esas tareas: dejan de estar «archivadas» y
--      pasan a estar ocultas de la lista por tener un aviso abierto.
--
-- Consecuencias:
--   - Ninguna tarea se borra ni cambia de título, fecha o materia.
--   - `GET /api/tasks/archived` devuelve [] (ya no hay archivadas).
--   - Las tareas siguen sin salir en `GET /api/tasks` hasta que el estudiante
--     las resuelva en Revisión (Conservar o Descartar), igual que antes
--     esperaban en el archivo.
--
-- Es IDEMPOTENTE: al ejecutarla otra vez ya no hay filas con `archived_at`, y
-- además no crea un aviso si la tarea ya tiene uno abierto.
-- -----------------------------------------------------------------------------

BEGIN;

INSERT INTO review_items (user_id, type, task_id, created_at)
SELECT t.user_id, 'missing', t.id, t.archived_at
FROM tasks t
WHERE t.archived_at IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM review_items r
    WHERE r.task_id = t.id AND r.type = 'missing' AND r.resolved_at IS NULL
  );

UPDATE tasks SET archived_at = NULL WHERE archived_at IS NOT NULL;

COMMIT;

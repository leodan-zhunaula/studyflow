-- =============================================================================
-- Migración 008 — Recordatorio propio de la tarea (CP-010) y completadas a las 24 h (CP-011)
-- =============================================================================
-- Qué hace (idempotente: se puede ejecutar varias veces):
--   1. tasks.reminders (INTEGER[]): antelaciones en minutos. NULL = usa los ajustes generales.
--   2. tasks.reminder_at (TIMESTAMPTZ): instante exacto del aviso; guarda un INSTANTE, así que
--      no depende de la zona horaria de quien lo lea.
--   3. tasks.completed_at (TIMESTAMPTZ): cuándo se completó; 24 h después un trabajo programado
--      borra la tarea.
--   4. Las tareas que YA están completadas reciben completed_at = la hora de esta migración
--      (24 h de gracia, nada más). Solo se tocan las que no tienen fecha.
--   5. account_stats.completed_total: contador histórico por cuenta. Arranca con las tareas ya
--      completadas, para que el porcentaje de Inicio no baje. NO baja al borrar tareas; solo al
--      desmarcar «completada». Lo mantiene un trigger, así que el cambio de la tarea y el del
--      contador ocurren en la MISMA transacción (atómico) sea cual sea la ruta que la complete.
-- No se borra ninguna fila ni columna.
-- =============================================================================

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS reminders    INTEGER[];
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS reminder_at  TIMESTAMPTZ;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

UPDATE tasks SET completed_at = now() WHERE completed AND completed_at IS NULL;

CREATE TABLE IF NOT EXISTS account_stats (
  user_id         UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  completed_total INTEGER NOT NULL DEFAULT 0 CHECK (completed_total >= 0)
);

INSERT INTO account_stats (user_id, completed_total)
SELECT user_id, count(*) FROM tasks WHERE completed GROUP BY user_id
ON CONFLICT (user_id) DO NOTHING;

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

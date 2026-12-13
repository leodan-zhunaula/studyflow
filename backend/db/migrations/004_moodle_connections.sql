-- =============================================================================
-- Migración 004 — Conexión con Moodle por cuenta (URL cifrada)
-- =============================================================================
-- Qué cambia:
--   1. Crea `moodle_connections` con `user_id NOT NULL UNIQUE` (una conexión
--      por cuenta), `encrypted_url` (solo escritura, cifrada con AES-256-GCM),
--      `domain`, estado de la última sincronización y último error.
--
-- Es IDEMPOTENTE (`IF NOT EXISTS`) y transaccional.
-- -----------------------------------------------------------------------------

BEGIN;

CREATE TABLE IF NOT EXISTS moodle_connections (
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

COMMIT;

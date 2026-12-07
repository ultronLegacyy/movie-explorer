-- Migración 002: cancelar el plan.
-- Para una base que ya tiene la migración 001. No borra nada. Se puede correr más de una vez.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migraciones/002-cancelar-plan.sql
BEGIN;
SET LOCAL client_min_messages = warning;

ALTER TABLE compras ADD COLUMN IF NOT EXISTS cancelada_en timestamptz;
ALTER TABLE compras DROP CONSTRAINT IF EXISTS compras_cancelada_check;
ALTER TABLE compras ADD CONSTRAINT compras_cancelada_check CHECK (cancelada_en IS NULL OR tipo = 'membresia');

COMMIT;

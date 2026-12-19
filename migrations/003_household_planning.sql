-- Additive: leaves all existing financial records and integrations untouched.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';
CREATE TABLE household_plans (
  "userId" text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  payload jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);
COMMIT;

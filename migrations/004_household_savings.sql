BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';
CREATE TABLE public.household_savings (
  "userId" text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
  month text NOT NULL CHECK (month ~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$'),
  person text NOT NULL CHECK (person IN ('douglas','fernanda')),
  amount integer NOT NULL CHECK (amount IN (0,50,100,200)),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  PRIMARY KEY ("userId", month, person)
);
COMMIT;

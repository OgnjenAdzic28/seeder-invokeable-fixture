ALTER TABLE "tasks" ADD COLUMN "idempotency_key" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "tasks_project_idempotency_key_idx"
  ON "tasks" ("project_id", "idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;

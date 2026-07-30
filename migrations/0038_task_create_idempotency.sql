-- Make create-task retries converge on the first committed task.
ALTER TABLE "tasks" ADD COLUMN "idempotency_key" TEXT;

CREATE UNIQUE INDEX "tasks_owner_project_idempotency_idx"
  ON "tasks" ("owner_id", "project_id", "idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;

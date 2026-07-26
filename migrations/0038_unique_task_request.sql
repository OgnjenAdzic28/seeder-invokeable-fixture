-- A client request may be converted into only one task. This is also the
-- database idempotency boundary for retried request-linked task creation.
CREATE UNIQUE INDEX "tasks_project_request_idx"
  ON "tasks" ("project_id", "request_id")
  WHERE "request_id" IS NOT NULL;

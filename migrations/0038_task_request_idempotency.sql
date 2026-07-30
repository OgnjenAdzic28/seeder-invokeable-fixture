-- A client request may be converted into only one task. The partial index
-- preserves the existing ability to create tasks without a linked request.
CREATE UNIQUE INDEX IF NOT EXISTS tasks_request_idx_unique
  ON tasks(request_id)
  WHERE request_id IS NOT NULL;

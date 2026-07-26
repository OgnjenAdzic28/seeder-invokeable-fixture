import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

import { createTestDb, type TestDb } from "./helpers/test-db";

const h = vi.hoisted(() => ({ db: undefined as unknown as TestDb }));
vi.mock("@/lib/db", () => ({ getDb: () => h.db }));

import { getDb } from "@/lib/db";
import { branches, projects, tasks, taskStatuses, user } from "@/lib/db/schema";
import type { Viewer } from "@/lib/auth-server";
import {
  createTask,
  createTaskInputSchema,
} from "@/lib/services/tasks";

const viewer = { id: "owner-1", role: "admin" } as Viewer;
const input = createTaskInputSchema.parse({
  projectId: "project-1",
  title: "Create exactly one reliability fixture test task",
  idempotencyKey: "reliability-fixture-attempt-1",
});

let client: { close: () => void };

beforeAll(async () => {
  const made = await createTestDb();
  h.db = made.db;
  client = made.client;
  await getDb().insert(user).values({
    id: "owner-1",
    name: "Owner",
    email: "owner@example.test",
  });
  await getDb().insert(projects).values({
    id: input.projectId,
    ownerId: viewer.id,
    name: "Reliability fixture",
    status: "development",
  });
  await getDb().insert(branches).values({
    id: "main-1",
    projectId: input.projectId,
    name: "Main",
    isDefault: true,
  });
  await getDb().insert(taskStatuses).values({
    id: "todo-1",
    projectId: input.projectId,
    name: "Todo",
    color: "#888888",
    isInitial: true,
  });
});

afterAll(() => client.close());

describe("create-task idempotency", () => {
  it("returns the committed first write when its response is lost and retried", async () => {
    // The first call represents the write that committed before its response
    // was lost; the second call is the caller's retry of that same operation.
    const first = await createTask(viewer, input);
    const retry = await createTask(viewer, input);

    expect(retry).toEqual(first);
    const rows = await getDb()
      .select({ id: tasks.id })
      .from(tasks)
      .where(eq(tasks.projectId, input.projectId));
    expect(rows).toHaveLength(1);
  });
});

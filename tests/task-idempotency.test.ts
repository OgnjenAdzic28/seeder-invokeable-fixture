import { and, eq } from "drizzle-orm";
import { beforeAll, afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestDb, type TestDb } from "./helpers/test-db";

const h = vi.hoisted(() => ({ db: undefined as unknown as TestDb }));
vi.mock("@/lib/db", () => ({ getDb: () => h.db }));

import { getDb } from "@/lib/db";
import type { Viewer } from "@/lib/auth-server";
import { branches, projects, tasks, user } from "@/lib/db/schema";
import { createTask } from "@/lib/services/tasks";
import { seedDefaultStatuses } from "@/lib/services/statuses";

const PROJECT_ID = "retry-project";
const viewer = { id: "retry-owner", role: "admin" } as Viewer;

let client: { close: () => void };

beforeAll(async () => {
  const made = await createTestDb();
  h.db = made.db;
  client = made.client;
  await getDb().insert(user).values({
    id: viewer.id,
    name: "Retry owner",
    email: "retry-owner@example.test",
  });
});

afterAll(() => client.close());

beforeEach(async () => {
  const db = getDb();
  await db.delete(tasks);
  await db.delete(branches);
  await db.delete(projects);
  await db.insert(projects).values({
    id: PROJECT_ID,
    ownerId: viewer.id,
    name: "Retry project",
    status: "development",
  });
  await db.insert(branches).values({
    id: "retry-main",
    projectId: PROJECT_ID,
    name: "Main",
    isDefault: true,
    createdBy: viewer.id,
  });
  await seedDefaultStatuses(PROJECT_ID);
});

describe("create-task retry safety", () => {
  it("returns the committed first write after its response is lost", async () => {
    const input = {
      projectId: PROJECT_ID,
      title: "Exactly one reliability fixture test task",
      priority: "medium" as const,
      idempotencyKey: "reliability-fixture-retry-1",
    };

    const first = await createTask(viewer, input);
    // Simulate losing the response: the caller repeats the same request.
    const retry = await createTask(viewer, input);

    expect(retry).toEqual(first);
    const matching = await getDb()
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.projectId, PROJECT_ID), eq(tasks.title, input.title)));
    expect(matching).toHaveLength(1);
  });
});

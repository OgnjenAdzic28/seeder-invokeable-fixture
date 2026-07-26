// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Daniel Syauqi and Thaqif Rosdi

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestDb, type TestDb } from "./helpers/test-db";

const h = vi.hoisted(() => ({ db: undefined as unknown as TestDb }));
vi.mock("@/lib/db", () => ({ getDb: () => h.db }));

import type { Viewer } from "@/lib/auth-server";
import { branches, clientRequests, projects, tasks, user } from "@/lib/db/schema";
import { getDb } from "@/lib/db";
import { seedDefaultStatuses } from "@/lib/services/statuses";
import { createTask } from "@/lib/services/tasks";

const PROJECT_ID = "project-idempotency";
const REQUEST_ID = "request-idempotency";
const viewer = { id: "owner-idempotency", role: "admin" } as Viewer;

let client: { close: () => void };

beforeAll(async () => {
  const made = await createTestDb();
  h.db = made.db;
  client = made.client;
  await getDb().insert(user).values({
    id: viewer.id,
    name: "Owner",
    email: "owner-idempotency@example.test",
  });
});

afterAll(() => client.close());

beforeEach(async () => {
  const db = getDb();
  await db.delete(tasks);
  await db.delete(clientRequests);
  await db.delete(projects);
  await db.insert(projects).values({
    id: PROJECT_ID,
    ownerId: viewer.id,
    name: "Idempotency project",
    status: "development",
  });
  await db.insert(branches).values({
    id: "branch-idempotency",
    projectId: PROJECT_ID,
    name: "Main",
    createdBy: viewer.id,
    isDefault: true,
  });
  await seedDefaultStatuses(PROJECT_ID);
  await db.insert(clientRequests).values({
    id: REQUEST_ID,
    ownerId: viewer.id,
    projectId: PROJECT_ID,
    title: "Reliability fixture request",
  });
});

describe("create-task retry safety", () => {
  it("returns the committed task after a lost response instead of inserting a duplicate", async () => {
    const input = {
      projectId: PROJECT_ID,
      requestId: REQUEST_ID,
      title: "Exactly one reliability fixture test task",
      priority: "medium" as const,
    };

    const first = await createTask(viewer, input);
    // The first call has committed; calling again models the client retry after
    // its response was lost.
    const retry = await createTask(viewer, input);
    const rows = await getDb().select({ id: tasks.id }).from(tasks);

    expect(retry).toEqual(first);
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(first.taskId);
  });
});

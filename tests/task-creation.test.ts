// SPDX-License-Identifier: MIT

import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestDb, type TestDb } from "./helpers/test-db";

const h = vi.hoisted(() => ({ db: undefined as unknown as TestDb }));
vi.mock("@/lib/db", () => ({ getDb: () => h.db }));
vi.mock("react", async (orig) => {
  const actual = await orig<typeof import("react")>();
  return { ...actual, cache: <T>(fn: T) => fn };
});

import type { Viewer } from "@/lib/auth-server";
import {
  branches,
  clientRequests,
  projects,
  tasks,
  user,
} from "@/lib/db/schema";
import { seedDefaultStatuses } from "@/lib/services/statuses";
import { createTask } from "@/lib/services/tasks";

const projectId = "project-1";
const requestId = "request-1";
const viewer = { id: "owner-1", role: "admin" } as Viewer;
let client: { close: () => void };

beforeAll(async () => {
  const made = await createTestDb();
  h.db = made.db;
  client = made.client;
  await h.db.insert(user).values({
    id: "owner-1",
    name: "Owner",
    email: "owner@example.test",
  });
});

afterAll(() => client.close());

beforeEach(async () => {
  await h.db.delete(tasks);
  await h.db.delete(clientRequests);
  await h.db.delete(branches);
  await h.db.delete(projects);
  await h.db.insert(projects).values({
    id: projectId,
    ownerId: viewer.id,
    name: "Project",
    status: "development",
  });
  await h.db.insert(branches).values({
    id: "main-1",
    projectId,
    name: "Main",
    isDefault: true,
  });
  await seedDefaultStatuses(projectId);
  await h.db.insert(clientRequests).values({
    id: requestId,
    ownerId: viewer.id,
    projectId,
    branchId: "main-1",
    title: "Request",
    codeNumber: 1,
  });
});

describe("createTask idempotency", () => {
  it("returns the committed task on a retry for the same client request", async () => {
    const input = {
      projectId,
      title: "Recover one committed task",
      priority: "medium" as const,
      requestId,
    };

    const first = await createTask(viewer, input);
    const retry = await createTask(viewer, input);
    const matching = await h.db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.projectId, projectId), eq(tasks.requestId, requestId)));

    expect(retry).toEqual(first);
    expect(matching).toHaveLength(1);
  });
});

export {};

import { beforeEach, expect, it, vi } from "vitest";
import { mailTaskAction } from "@/lib/actions";

const mock = vi.hoisted(() => ({
  owner: vi.fn(),
  load: vi.fn(),
  save: vi.fn(),
  get: vi.fn(),
  put: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ isOwner: mock.owner }));
vi.mock("@/lib/hq", () => ({ loadDashboard: mock.load, saveTask: mock.save }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@vercel/blob", () => ({
  get: mock.get,
  put: mock.put,
  BlobNotFoundError: class extends Error {},
  head: vi.fn(),
  list: vi.fn(),
  BlobPreconditionFailedError: class extends Error {},
}));

const mail = { id: "01964149-0871-7e58-9a19-e28bfc53eb58", direction: "received" };
const taskId = "1509a78e-17d2-4166-bd4d-dd5861292719";
const task = { title: "Call back", priority: "p1", due_on: "2027-01-15", project_slug: "rise" };
const dashboard = {
  tasks: [],
  triage: [],
  projects: [{ slug: "rise", name: "Rise", focus: "private" }],
};

beforeEach(() => {
  vi.resetAllMocks();
  mock.owner.mockResolvedValue(true);
  mock.load.mockResolvedValue(dashboard);
  mock.save.mockResolvedValue({ id: taskId });
  mock.get.mockResolvedValue(null);
  mock.put.mockResolvedValue({});
});

it("requires the owner and rejects malformed inputs or extra task fields before reading HQ", async () => {
  mock.owner.mockResolvedValueOnce(false);
  for (const input of [
    { ...mail, task },
    { ...mail, id: "bad-id" },
    { ...mail, direction: "other" },
    { ...mail, task: { ...task, title: " " } },
    { ...mail, task: { ...task, priority: "p5" } },
    { ...mail, task: { ...task, due_on: "2027-02-31" } },
    { ...mail, task: { ...task, detail: "body" } },
    { ...mail, task: { ...task, id: taskId } },
  ]) {
    expect((await mailTaskAction(input)).ok).toBe(false);
  }
  expect(mock.load).not.toHaveBeenCalled();
  expect(mock.save).not.toHaveBeenCalled();
});

it("only returns project choices on open and rejects unknown projects at save time", async () => {
  expect(await mailTaskAction(mail)).toEqual({
    ok: true,
    data: { kind: "draft", projects: [{ slug: "rise", name: "Rise" }] },
  });
  expect((await mailTaskAction({ ...mail, task: { ...task, project_slug: "unknown" } })).ok).toBe(
    false,
  );
  expect(mock.save).not.toHaveBeenCalled();
});

it.each([
  ["received", "inbox"],
  ["sent", "sent"],
])("creates a linked owner task for %s email", async (direction, folder) => {
  const draft = direction === "sent" ? { ...task, project_slug: null, due_on: null } : task;
  expect(await mailTaskAction({ ...mail, direction, task: draft })).toEqual({
    ok: true,
    data: { kind: "linked", taskId, existing: false },
  });
  expect(mock.save).toHaveBeenCalledExactlyOnceWith({
    ...draft,
    owner: "owner",
    detail: `/mail?message=${mail.id}&folder=${folder}`,
  });
});

it("checks for a task created after opening, and respects triage links off the board", async () => {
  await mailTaskAction(mail);
  mock.load.mockResolvedValueOnce({
    ...dashboard,
    tasks: [{ id: taskId, detail: `/mail?message=${mail.id}&folder=inbox` }],
  });
  expect(await mailTaskAction({ ...mail, task })).toEqual({
    ok: true,
    data: { kind: "linked", taskId, existing: true },
  });
  mock.load.mockResolvedValueOnce({
    ...dashboard,
    triage: [{ email_id: mail.id, direction: mail.direction, task_id: taskId }],
  });
  expect(await mailTaskAction({ ...mail, task })).toEqual({ ok: true, data: { kind: "archived" } });
  expect(mock.save).not.toHaveBeenCalled();
});

it("does not create a task if the lookup fails or expose internal errors", async () => {
  mock.load.mockRejectedValueOnce(new Error("private"));
  expect(await mailTaskAction({ ...mail, task })).toEqual({
    ok: false,
    error: expect.not.stringContaining("private"),
  });
  expect(mock.save).not.toHaveBeenCalled();
  mock.save.mockRejectedValueOnce(new Error("private"));
  expect(await mailTaskAction({ ...mail, task })).toEqual({
    ok: false,
    error: expect.not.stringContaining("private"),
  });
});

it("remembers an archived email task even after it leaves the dashboard", async () => {
  await mailTaskAction({ ...mail, task });
  expect(mock.put).toHaveBeenCalledWith(
    "mail-task-links/received/" + mail.id + ".json",
    JSON.stringify({ taskId }),
    expect.objectContaining({ access: "private", allowOverwrite: false }),
  );
  mock.get.mockResolvedValue({ stream: new Response(JSON.stringify({ taskId })).body });
  expect(await mailTaskAction({ ...mail, task })).toEqual({ ok: true, data: { kind: "archived" } });
  expect(mock.save).toHaveBeenCalledOnce();
});

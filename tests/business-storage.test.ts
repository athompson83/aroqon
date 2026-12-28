import { beforeEach, describe, expect, it, vi } from "vitest";
import { blankBusiness } from "@/lib/business";

const fixture = vi.hoisted(() => {
  class BlobNotFoundError extends Error {}
  class BlobPreconditionFailedError extends Error {}
  return {
    BlobNotFoundError,
    BlobPreconditionFailedError,
    head: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
    isOwner: vi.fn(),
    revalidatePath: vi.fn(),
  };
});
vi.mock("@vercel/blob", () => fixture);
vi.mock("@/lib/auth", () => ({ isOwner: fixture.isOwner }));
vi.mock("next/cache", () => ({ revalidatePath: fixture.revalidatePath }));

import { readBusiness, writeBusiness } from "@/lib/business-storage";
import { saveBusiness } from "@/app/(hq)/business/actions";

const state = { record: blankBusiness(), updatedAt: "2026-12-28T15:00:00Z" };
const asBlob = (s: unknown) => ({ statusCode: 200, stream: new Response(JSON.stringify(s)).body });
beforeEach(() => {
  vi.resetAllMocks();
  fixture.isOwner.mockResolvedValue(true);
  fixture.head.mockResolvedValue({ etag: "strong-r1" });
  fixture.get.mockImplementation(async () => asBlob(state));
});
describe("private company record", () => {
  it("does not read or write without an owner session", async () => {
    fixture.isOwner.mockResolvedValue(false);
    expect(await saveBusiness({ revision: null, record: state.record })).toMatchObject({
      ok: false,
      error: "Not signed in",
    });
    expect(fixture.head).not.toHaveBeenCalled();
    expect(fixture.put).not.toHaveBeenCalled();
  });
  it("only treats explicit not-found as a blank record", async () => {
    fixture.head.mockRejectedValueOnce(new fixture.BlobNotFoundError());
    expect(await readBusiness()).toEqual({
      record: blankBusiness(),
      updatedAt: null,
      revision: null,
    });
    fixture.head.mockRejectedValueOnce(new Error("storage unavailable"));
    await expect(readBusiness()).rejects.toThrow("storage unavailable");
  });
  it("does not substitute blanks for malformed or unexpectedly absent records", async () => {
    fixture.get.mockResolvedValueOnce(null);
    await expect(readBusiness()).rejects.toThrow();
    fixture.get.mockResolvedValueOnce(asBlob({ record: null }));
    await expect(readBusiness()).rejects.toThrow();
  });
  it("rejects an outdated edit without writing", async () => {
    const result = await writeBusiness({
      revision: "stale",
      record: { ...state.record, legalName: "New LLC" },
    });
    expect(result.ok).toBe(false);
    expect(fixture.put).not.toHaveBeenCalled();
  });
  it("does not overwrite a first-time record created concurrently", async () => {
    fixture.head.mockRejectedValueOnce(new fixture.BlobNotFoundError());
    fixture.put.mockRejectedValueOnce(new fixture.BlobPreconditionFailedError());
    expect(await writeBusiness({ revision: null, record: state.record })).toMatchObject({
      ok: false,
    });
    expect(fixture.put.mock.calls[0][2]).toMatchObject({
      access: "private",
      allowOverwrite: false,
      addRandomSuffix: false,
    });
  });
  it("writes only this private path with revision checks and read-back", async () => {
    const next = { ...state.record, legalName: "New LLC" };
    fixture.put.mockImplementationOnce(async (_path: string, value: string) => {
      const stored = JSON.parse(value);
      fixture.head.mockResolvedValue({ etag: "strong-r2" });
      fixture.get.mockImplementation(async () => asBlob(stored));
    });
    const result = await saveBusiness({ revision: "strong-r1", record: next });
    expect(result).toMatchObject({ ok: true, data: { record: next, revision: "strong-r2" } });
    expect(fixture.put).toHaveBeenCalledTimes(1);
    expect(fixture.put.mock.calls[0][0]).toBe("business-operations/company-v1.json");
    expect(fixture.put.mock.calls[0][2]).toMatchObject({
      access: "private",
      allowOverwrite: true,
      ifMatch: "strong-r1",
    });
    expect(fixture.revalidatePath).toHaveBeenCalledWith("/business");
  });
  it("does not write an unchanged saved record", async () => {
    expect(await writeBusiness({ revision: "strong-r1", record: state.record })).toMatchObject({
      ok: true,
    });
    expect(fixture.put).not.toHaveBeenCalled();
  });
  it("rejects inconsistent reads when another writer changes the version", async () => {
    fixture.head.mockResolvedValueOnce({ etag: "a" }).mockResolvedValueOnce({ etag: "b" });
    await expect(readBusiness()).rejects.toThrow(/changed/);
  });
});

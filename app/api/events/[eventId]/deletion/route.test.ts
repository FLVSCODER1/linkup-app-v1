import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  verify: vi.fn(), verified: vi.fn(), db: vi.fn(), get: vi.fn(),
  remove: vi.fn(), cleanup: vi.fn(), transaction: vi.fn(),
}));
vi.mock("../../../../lib/auth/server-auth", () => ({
  verifyRequestToken: mocks.verify, isDecodedAccountVerified: mocks.verified,
}));
vi.mock("../../../../lib/firebase-admin", () => ({ getAdminDb: mocks.db }));
vi.mock("../../../../lib/events/cloudinary.server", () => ({ deleteCloudinaryEventCover: mocks.cleanup }));

import { DELETE } from "./route";

const ref = { id: "sample-event" };
const event = { createdBy: "host", status: "draft", coverImagePublicId: null };
function snapshot(data: Record<string, unknown> = event) {
  return { exists: true, data: () => data };
}
function request(body: unknown = { expectedStatus: "draft" }) {
  return new NextRequest("http://localhost/api/events/sample-event/deletion", {
    method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}
const context = { params: Promise.resolve({ eventId: "sample-event" }) };

describe("verified host event deletion", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.verify.mockResolvedValue({ uid: "host" });
    mocks.verified.mockReturnValue(true);
    mocks.get.mockResolvedValue(snapshot());
    mocks.cleanup.mockResolvedValue(undefined);
    mocks.transaction.mockImplementation((callback: (tx: unknown) => unknown) =>
      callback({ get: mocks.get, delete: mocks.remove }));
    mocks.db.mockReturnValue({ collection: () => ({ doc: () => ref }), runTransaction: mocks.transaction });
  });

  it.each(["draft", "published", "cancelled"])("deletes only the verified host's current %s event", async (status) => {
    mocks.get.mockResolvedValue(snapshot({ ...event, status }));
    const response = await DELETE(request({ expectedStatus: status, createdBy: "ignored" }), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ deleted: true, coverCleanupPending: false });
    expect(mocks.remove).toHaveBeenCalledExactlyOnceWith(ref);
    expect(mocks.get.mock.invocationCallOrder[0]).toBeLessThan(mocks.remove.mock.invocationCallOrder[0]);
    expect(mocks.cleanup).not.toHaveBeenCalled();
  });

  it.each(["absent", "unverified"])("denies %s authentication before database access", async (kind) => {
    if (kind === "absent") mocks.verify.mockResolvedValue(null);
    else mocks.verified.mockReturnValue(false);
    expect((await DELETE(request(), context)).status).toBe(401);
    expect(mocks.db).not.toHaveBeenCalled();
  });

  it("denies non-owners even when they send a forged host identity", async () => {
    mocks.verify.mockResolvedValue({ uid: "other-student" });
    expect((await DELETE(request({ expectedStatus: "draft", createdBy: "host" }), context)).status).toBe(403);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.cleanup).not.toHaveBeenCalled();
  });

  it("returns 404 for missing events without cleanup", async () => {
    mocks.get.mockResolvedValue({ exists: false });
    expect((await DELETE(request(), context)).status).toBe(404);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.cleanup).not.toHaveBeenCalled();
  });

  it("rejects stale draft deletion after another tab publishes", async () => {
    mocks.get.mockResolvedValue(snapshot({ ...event, status: "published", coverImagePublicId: "linkup/event-covers/sample-event" }));
    expect((await DELETE(request(), context)).status).toBe(409);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.cleanup).not.toHaveBeenCalled();
  });

  it("rechecks state on transaction retry and never cleans up an aborted delete", async () => {
    mocks.get.mockResolvedValueOnce(snapshot()).mockResolvedValueOnce(snapshot({ ...event, status: "published" }));
    mocks.transaction.mockImplementationOnce(async (callback: (tx: unknown) => unknown) => {
      const tx = { get: mocks.get, delete: mocks.remove };
      await callback(tx); // discarded queue after a Firestore conflict
      return callback(tx);
    });
    expect((await DELETE(request(), context)).status).toBe(409);
    expect(mocks.get).toHaveBeenCalledTimes(2);
    expect(mocks.cleanup).not.toHaveBeenCalled();
  });

  it.each([null, {}, { expectedStatus: "unknown" }, []])("rejects malformed preconditions %j", async (body) => {
    expect((await DELETE(request(body), context)).status).toBe(400);
    expect(mocks.db).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid JSON before database access", async () => {
    const malformed = new NextRequest("http://localhost/api/events/sample-event/deletion", {
      method: "DELETE", body: "{broken",
    });
    expect((await DELETE(malformed, context)).status).toBe(400);
    expect(mocks.db).not.toHaveBeenCalled();
  });

  it.each(["", "a/b", ".", "..", "__reserved__", "x".repeat(1501)])("rejects invalid document identifier %s", async (eventId) => {
    expect((await DELETE(request(), { params: Promise.resolve({ eventId }) })).status).toBe(400);
    expect(mocks.db).not.toHaveBeenCalled();
  });

  it("cleans up only this event's exact cover after the transaction commits", async () => {
    mocks.get.mockResolvedValue(snapshot({ ...event, coverImagePublicId: "linkup/event-covers/sample-event" }));
    const response = await DELETE(request(), context);
    expect(response.status).toBe(200);
    expect(mocks.cleanup).toHaveBeenCalledWith("linkup/event-covers/sample-event", expect.any(AbortSignal));
    expect(mocks.remove.mock.invocationCallOrder[0]).toBeLessThan(mocks.cleanup.mock.invocationCallOrder[0]);
  });

  it("does not delete a foreign asset referenced by a malformed event", async () => {
    mocks.get.mockResolvedValue(snapshot({ ...event, coverImagePublicId: "linkup/event-covers/someone-else" }));
    const response = await DELETE(request(), context);
    expect(await response.json()).toEqual({ deleted: true, coverCleanupPending: true });
    expect(mocks.cleanup).not.toHaveBeenCalled();
  });

  it("keeps deletion successful when image cleanup fails", async () => {
    mocks.get.mockResolvedValue(snapshot({ ...event, coverImagePublicId: "linkup/event-covers/sample-event" }));
    mocks.cleanup.mockRejectedValue(new Error("private service error"));
    const response = await DELETE(request(), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true, coverCleanupPending: true });
  });

  it("never cleans up images if the database commit fails and sanitizes errors", async () => {
    mocks.transaction.mockRejectedValue(new Error("secret database details"));
    const response = await DELETE(request(), context);
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret");
    expect(mocks.cleanup).not.toHaveBeenCalled();
  });
});

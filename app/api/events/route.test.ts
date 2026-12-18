import { FieldValue } from "firebase-admin/firestore";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ verify: vi.fn(), verified: vi.fn(), db: vi.fn(), get: vi.fn(), create: vi.fn(), transaction: vi.fn(), doc: vi.fn() }));
vi.mock("../../lib/auth/server-auth", () => ({ verifyRequestToken: mocks.verify, isDecodedAccountVerified: mocks.verified }));
vi.mock("../../lib/firebase-admin", () => ({ getAdminDb: mocks.db }));
import { POST } from "./route";

const input = {
  title: "Robotics meetup", description: "Build together", location: "Room 201", category: "club",
  visibility: "school", status: "draft", startTime: "2030-01-10T16:00:00.000Z", endTime: "", capacity: "24", rsvpDeadline: "",
};
const profile = { school: "Alpha High", district: "Test District", displayName: "Student host" };
const eventRef = { id: "auto-event-id" };
const profileRef = { id: "host" };
function request(body: unknown = input) {
  return new NextRequest("http://localhost/api/events", { method: "POST", body: JSON.stringify(body) });
}

describe("verified server event creation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.verify.mockResolvedValue({ uid: "host" });
    mocks.verified.mockReturnValue(true);
    mocks.get.mockResolvedValue({ data: () => profile });
    mocks.doc.mockReturnValue(eventRef);
    mocks.transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback({ get: mocks.get, create: mocks.create }));
    mocks.db.mockReturnValue({
      collection: (name: string) => ({ doc: name === "events" ? mocks.doc : () => profileRef }),
      runTransaction: mocks.transaction,
    });
  });

  it.each(["draft", "published"])("creates %s with server identity, moderation, audit and fresh-ID fields", async (status) => {
    const response = await POST(request({ ...input, status }));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ eventId: "auto-event-id" });
    expect(mocks.doc).toHaveBeenCalledWith();
    expect(mocks.get).toHaveBeenCalledWith(profileRef);
    expect(mocks.create).toHaveBeenCalledExactlyOnceWith(eventRef, expect.objectContaining({
      status, createdBy: "host", school: "Alpha High", district: "Test District", hostName: "Student host",
      title: input.title, moderationStatus: "pending", source: "user-posted", imported: false,
      attendeeCount: 0, capacity: 24, coverImageUrl: null, coverImagePublicId: null,
      reviewedBy: null, reviewedAt: null, suppressionReason: null,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
      publishedAt: status === "published" ? FieldValue.serverTimestamp() : null,
    }));
    const data = mocks.create.mock.calls[0][1];
    expect(data.startTime.toDate().toISOString()).toBe(input.startTime);
    expect(mocks.get.mock.invocationCallOrder[0]).toBeLessThan(mocks.create.mock.invocationCallOrder[0]);
  });

  it.each([null, "unverified"])("denies invalid auth %s before database access", async (kind) => {
    if (kind === null) mocks.verify.mockResolvedValue(null);
    else mocks.verified.mockReturnValue(false);
    expect((await POST(request())).status).toBe(401);
    expect(mocks.db).not.toHaveBeenCalled();
  });
  it.each([undefined, {}, { school: "Alpha High" }, { ...profile, district: " " }])("denies incomplete stored school context %j", async (value) => {
    mocks.get.mockResolvedValue({ data: () => value });
    expect((await POST(request())).status).toBe(403);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("rejects forged school/host fields instead of spreading them into a write", async () => {
    expect((await POST(request({ ...input, school: "Other High", createdBy: "other" }))).status).toBe(400);
    expect(mocks.db).not.toHaveBeenCalled();
  });
  it("re-reads school assignment on transaction retry", async () => {
    mocks.get.mockResolvedValueOnce({ data: () => profile }).mockResolvedValueOnce({ data: () => ({ ...profile, school: "Updated High" }) });
    mocks.transaction.mockImplementationOnce(async (callback: (tx: unknown) => unknown) => {
      const tx = { get: mocks.get, create: mocks.create };
      await callback(tx); // first queue is discarded on conflict
      return callback(tx);
    });
    expect((await POST(request())).status).toBe(201);
    expect(mocks.create.mock.calls[1][1].school).toBe("Updated High");
  });
  it("does not acknowledge a failed create-only commit or expose its error", async () => {
    mocks.transaction.mockRejectedValue(new Error("private database details"));
    const response = await POST(request());
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("private");
  });
  it("rejects malformed JSON before accessing data", async () => {
    expect((await POST(new NextRequest("http://localhost/api/events", { method: "POST", body: "{bad" }))).status).toBe(400);
    expect(mocks.db).not.toHaveBeenCalled();
  });
  it("caps bytes actually read even when Content-Length is missing or false", async () => {
    const oversized = new NextRequest("http://localhost/api/events", {
      method: "POST", headers: { "Content-Length": "1" }, body: "x".repeat(16_385),
    });
    expect((await POST(oversized)).status).toBe(413);
    expect(mocks.db).not.toHaveBeenCalled();
  });
});

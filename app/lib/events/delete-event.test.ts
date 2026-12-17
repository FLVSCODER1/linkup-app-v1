import type { User } from "firebase/auth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteHostedEvent } from "./delete-event";

const token = vi.fn();
const fetchMock = vi.fn();
const user = { getIdToken: token } as unknown as User;

describe("host deletion client", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("fetch", fetchMock);
    token.mockResolvedValue("test-token");
    fetchMock.mockResolvedValue(Response.json({ deleted: true }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends the verified bearer token and explicit observed state", async () => {
    await deleteHostedEvent(user, "id with space", "draft");
    expect(token).toHaveBeenCalledWith(true);
    expect(fetchMock).toHaveBeenCalledWith("/api/events/id%20with%20space/deletion", {
      method: "DELETE", cache: "no-store",
      headers: { Authorization: "Bearer test-token", "Content-Type": "application/json" },
      body: JSON.stringify({ expectedStatus: "draft" }),
    });
  });

  it.each([401, 403, 404, 409, 500])("surfaces server failure %s instead of reporting success", async (status) => {
    fetchMock.mockResolvedValue(Response.json({ error: "Reload before deleting." }, { status }));
    await expect(deleteHostedEvent(user, "id", "draft")).rejects.toThrow("Reload before deleting.");
  });

  it.each([{}, null, "unexpected"])("rejects an unexpected success body %j without a deletion acknowledgement", async (payload) => {
    fetchMock.mockResolvedValue(Response.json(payload));
    await expect(deleteHostedEvent(user, "id", "draft")).rejects.toThrow("couldn't delete");
  });

  it("propagates network failure", async () => {
    fetchMock.mockRejectedValue(new Error("Offline"));
    await expect(deleteHostedEvent(user, "id", "draft")).rejects.toThrow("Offline");
  });

  it("does not send a request after token refresh fails", async () => {
    token.mockRejectedValue(new Error("Sign in again"));
    await expect(deleteHostedEvent(user, "id", "draft")).rejects.toThrow("Sign in again");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

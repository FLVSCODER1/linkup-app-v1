import type { User } from "firebase/auth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHostedEvent } from "./create-event";
import type { ValidatedEventInput } from "./management";

const fetchMock = vi.fn();
const token = vi.fn();
const user = { getIdToken: token } as unknown as User;
const value: ValidatedEventInput = {
  title: "Meetup", description: "", location: "TBD", category: "club", visibility: "school",
  startTime: new Date("2030-01-10T16:00:00.000Z"), endTime: null, rsvpDeadline: null, capacity: null,
};
describe("server creation client", () => {
  beforeEach(() => {
    vi.resetAllMocks(); vi.stubGlobal("fetch", fetchMock);
    token.mockResolvedValue("test-token");
    fetchMock.mockResolvedValue(Response.json({ eventId: "generated-id" }, { status: 201 }));
  });
  afterEach(() => vi.unstubAllGlobals());
  it.each(["draft", "published"] as const)("sends %s with UTC times but no school or owner fields", async (status) => {
    expect(await createHostedEvent(user, value, status)).toBe("generated-id");
    expect(token).toHaveBeenCalledWith(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/events");
    expect(init.headers.Authorization).toBe("Bearer test-token");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ status, startTime: "2030-01-10T16:00:00.000Z", endTime: "", capacity: "" });
    expect(body).not.toHaveProperty("school"); expect(body).not.toHaveProperty("createdBy");
  });
  it.each([null, {}, { eventId: "../unsafe" }])("rejects unacknowledged success %j", async (payload) => {
    fetchMock.mockResolvedValue(Response.json(payload));
    await expect(createHostedEvent(user, value, "draft")).rejects.toThrow("Check your events");
  });
  it("surfaces authorization failure", async () => {
    fetchMock.mockResolvedValue(Response.json({ error: "Unauthorized" }, { status: 401 }));
    await expect(createHostedEvent(user, value, "draft")).rejects.toThrow("Unauthorized");
  });
  it("preserves optional timestamps and numeric capacity", async () => {
    await createHostedEvent(user, { ...value,
      endTime: new Date("2030-01-10T17:30:00.000Z"),
      rsvpDeadline: new Date("2030-01-09T16:00:00.000Z"), capacity: 24,
    }, "published");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      endTime: "2030-01-10T17:30:00.000Z", rsvpDeadline: "2030-01-09T16:00:00.000Z", capacity: "24",
    });
  });
  it("does not make a request if token refresh fails", async () => {
    token.mockRejectedValue(new Error("Sign in again"));
    await expect(createHostedEvent(user, value, "draft")).rejects.toThrow("Sign in again");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("does not retry ambiguous network failure", async () => {
    fetchMock.mockRejectedValue(new Error("Offline"));
    await expect(createHostedEvent(user, value, "draft")).rejects.toThrow("Offline");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

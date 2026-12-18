import { describe, expect, it } from "vitest";
import { EVENT_CATEGORIES } from "./categories";
import { validateCreateEventRequest } from "./create-input";

export const validCreateInput = {
  title: "Robotics meetup", description: "Build together", location: "Room 201",
  category: "club", visibility: "school", status: "draft",
  startTime: "2030-01-10T16:00:00.000Z", endTime: "", capacity: "24", rsvpDeadline: "",
};

describe("server creation input", () => {
  it.each(EVENT_CATEGORIES)("accepts category %s", (category) => {
    expect(validateCreateEventRequest({ ...validCreateInput, category }).valid).toBe(true);
  });
  it.each([null, [], "text", {}, { ...validCreateInput, title: 1 }])("rejects malformed input %j", (body) => {
    expect(validateCreateEventRequest(body).valid).toBe(false);
  });
  it.each(["createdBy", "school", "district", "eventId", "moderationStatus", "attendeeCount", "coverImageUrl", "publishedAt"])("rejects supplied authoritative field %s", (key) => {
    expect(validateCreateEventRequest({ ...validCreateInput, [key]: "forged" }).valid).toBe(false);
  });
  it.each(["cancelled", "unknown", null])("rejects creation status %s", (status) => {
    expect(validateCreateEventRequest({ ...validCreateInput, status }).valid).toBe(false);
  });
  it.each(["2030-01-10T16:00", "2030-01-10", "bad-date", "2030-01-10T16:00:00.000Z\n"])("rejects ambiguous or invalid date %s", (startTime) => {
    expect(validateCreateEventRequest({ ...validCreateInput, startTime }).valid).toBe(false);
  });
  it("enforces field lengths, capacity, visibility, and ordering", () => {
    for (const override of [
      { title: "a" }, { description: "x".repeat(1001) }, { location: "x".repeat(121) },
      { capacity: "1" }, { visibility: "public" }, { endTime: "2030-01-10T15:00:00.000Z" },
      { rsvpDeadline: "2030-01-10T17:00:00.000Z" },
    ]) expect(validateCreateEventRequest({ ...validCreateInput, ...override }).valid).toBe(false);
  });
});

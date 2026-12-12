import type { User } from "firebase/auth";
import type { ValidatedEventInput } from "./management";

export async function createHostedEvent(user: User, value: ValidatedEventInput, status: "draft" | "published") {
  const token = await user.getIdToken(true);
  const response = await fetch("/api/events", {
    method: "POST", cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      title: value.title, description: value.description, location: value.location,
      category: value.category, visibility: value.visibility, status,
      startTime: value.startTime.toISOString(), endTime: value.endTime?.toISOString() ?? "",
      rsvpDeadline: value.rsvpDeadline?.toISOString() ?? "", capacity: value.capacity === null ? "" : String(value.capacity),
    }),
  });
  const payload: unknown = await response.json().catch(() => null);
  const body = (payload && typeof payload === "object" ? payload : {}) as { eventId?: unknown; error?: unknown };
  if (!response.ok || typeof body.eventId !== "string" || !/^[A-Za-z0-9_-]{1,180}$/.test(body.eventId)) {
    throw new Error(typeof body.error === "string" ? body.error : "We couldn't confirm creation. Check your events before retrying.");
  }
  return body.eventId;
}

import type { User } from "firebase/auth";

export async function deleteHostedEvent(
  user: User,
  eventId: string,
  expectedStatus: "draft" | "published" | "cancelled"
) {
  const token = await user.getIdToken(true);
  const response = await fetch(`/api/events/${encodeURIComponent(eventId)}/deletion`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ expectedStatus }),
    cache: "no-store",
  });
  const payload: unknown = await response.json().catch(() => null);
  const body = (payload && typeof payload === "object" ? payload : {}) as {
    deleted?: boolean; error?: string; coverCleanupPending?: boolean;
  };
  if (!response.ok || body.deleted !== true) {
    throw new Error(typeof body.error === "string" ? body.error : "We couldn't delete this event. Try again.");
  }
  if (body.coverCleanupPending) console.warn("Deleted event cover requires manual cleanup.");
}

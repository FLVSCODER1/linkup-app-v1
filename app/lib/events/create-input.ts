import { validateEventInput, type EventFormInput } from "./management";

const fields = ["title", "startTime", "endTime", "location", "category", "description", "capacity", "rsvpDeadline", "visibility"] as const;

export function validateCreateEventRequest(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, error: "Invalid event details." } as const;
  }
  const data = body as Record<string, unknown>;
  if (Object.keys(data).some((key) => key !== "status" && !fields.some((field) => field === key)) ||
      fields.some((field) => typeof data[field] !== "string" || (data[field] as string).length > 1000)) {
    return { valid: false, error: "Invalid event fields." } as const;
  }
  if (data.status !== "draft" && data.status !== "published") {
    return { valid: false, error: "Choose draft or published status." } as const;
  }
  const input = data as unknown as EventFormInput;
  if (input.location.trim().length > 120) {
    return { valid: false, error: "Keep the location under 121 characters." } as const;
  }
  // Canonical UTC avoids interpreting a student's local datetime in the server's timezone.
  for (const key of ["startTime", "endTime", "rsvpDeadline"] as const) {
    if (!input[key] && key !== "startTime") continue;
    const date = new Date(input[key]);
    if (Number.isNaN(date.getTime()) || date.toISOString() !== input[key]) {
      return { valid: false, error: "Send event dates as UTC ISO timestamps." } as const;
    }
  }
  const result = validateEventInput(input);
  return result.valid ? { ...result, status: data.status } : result;
}

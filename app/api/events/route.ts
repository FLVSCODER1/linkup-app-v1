import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { NextRequest, NextResponse } from "next/server";
import { isDecodedAccountVerified, verifyRequestToken } from "../../lib/auth/server-auth";
import { validateCreateEventRequest } from "../../lib/events/create-input";
import { getAdminDb } from "../../lib/firebase-admin";

export const dynamic = "force-dynamic";

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function readCreateBody(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) return { body: null };
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16_384) {
        await reader.cancel();
        return { tooLarge: true } as const;
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { body: JSON.parse(text) as unknown };
  } catch {
    return { body: null };
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = await verifyRequestToken(request);
    if (!token || !isDecodedAccountVerified(token)) return json({ error: "Unauthorized" }, 401);
    const payload = await readCreateBody(request);
    if ("tooLarge" in payload) return json({ error: "Event details are too large." }, 413);
    const validation = validateCreateEventRequest(payload.body);
    if (!validation.valid) return json({ error: validation.error }, 400);
    const db = getAdminDb();
    const ref = db.collection("events").doc();
    const profileRef = db.collection("users").doc(token.uid);
    const result = await db.runTransaction(async (transaction) => {
      const profile = (await transaction.get(profileRef)).data();
      if (!profile || typeof profile.school !== "string" || !profile.school.trim() ||
          typeof profile.district !== "string" || !profile.district.trim()) {
        return { error: "Your verified school profile is required." } as const;
      }
      const value = validation.value;
      transaction.create(ref, {
        title: value.title, description: value.description, location: value.location,
        category: value.category, visibility: value.visibility,
        district: profile.district, school: profile.school,
        createdBy: token.uid,
        hostName: typeof profile.displayName === "string" && profile.displayName ? profile.displayName : "Student host",
        status: validation.status, source: "user-posted", imported: false,
        startTime: Timestamp.fromDate(value.startTime),
        endTime: value.endTime ? Timestamp.fromDate(value.endTime) : null,
        capacity: value.capacity,
        rsvpDeadline: value.rsvpDeadline ? Timestamp.fromDate(value.rsvpDeadline) : null,
        attendeeCount: 0, coverImageUrl: null, coverImagePublicId: null,
        moderationStatus: "pending", suppressionReason: null, relevanceScore: 0,
        aiCategory: null, reviewedAt: null, reviewedBy: null,
        createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
        publishedAt: validation.status === "published" ? FieldValue.serverTimestamp() : null,
      });
      return { eventId: ref.id } as const;
    });
    return "error" in result ? json({ error: result.error }, 403) : json(result, 201);
  } catch {
    console.error("Hosted event creation failed.");
    return json({ error: "We couldn't create this event. Check your events before retrying." }, 500);
  }
}

import { NextRequest, NextResponse } from "next/server";

import { isDecodedAccountVerified, verifyRequestToken } from "../../../../lib/auth/server-auth";
import { deleteCloudinaryEventCover } from "../../../../lib/events/cloudinary.server";
import { getAdminDb } from "../../../../lib/firebase-admin";

export const dynamic = "force-dynamic";

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const token = await verifyRequestToken(request);
    if (!token || !isDecodedAccountVerified(token)) {
      return json({ error: "Sign in with a verified account." }, 401);
    }
    const { eventId } = await params;
    if (!eventId || eventId.includes("/") || eventId === "." || eventId === ".." ||
        /^__.*__$/.test(eventId) || Buffer.byteLength(eventId, "utf8") > 1500) {
      return json({ error: "Invalid event identifier." }, 400);
    }
    const body: unknown = await request.json().catch(() => null);
    const expectedStatus = body && typeof body === "object" && "expectedStatus" in body
      ? body.expectedStatus : null;
    if (expectedStatus !== "draft" && expectedStatus !== "published" && expectedStatus !== "cancelled") {
      return json({ error: "Reload the event before deleting it." }, 400);
    }

    const db = getAdminDb();
    const ref = db.collection("events").doc(eventId);
    const result = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) return { error: "Event not found.", status: 404 } as const;
      const event = snapshot.data() ?? {};
      if (event.createdBy !== token.uid) {
        return { error: "Only the event host can delete this event.", status: 403 } as const;
      }
      if (event.status !== expectedStatus) {
        return { error: "This event changed since you opened it. Reload before deleting it.", status: 409 } as const;
      }
      transaction.delete(ref);
      return { publicId: event.coverImagePublicId } as const;
    });
    if ("error" in result) return json({ error: result.error }, result.status);

    // Cleanup happens only after the authorized deletion commits. An image
    // outage must not trap the host's event or undo its deletion.
    let coverCleanupPending = false;
    if (result.publicId) {
      if (result.publicId !== `linkup/event-covers/${eventId}`) {
        coverCleanupPending = true;
      } else {
        try {
          await deleteCloudinaryEventCover(result.publicId, AbortSignal.timeout(5000));
        } catch {
          coverCleanupPending = true;
        }
      }
    }
    if (coverCleanupPending) console.warn("Deleted event cover requires manual cleanup.");
    return json({ deleted: true, coverCleanupPending });
  } catch {
    console.error("Hosted event deletion failed.");
    return json({ error: "We couldn't delete this event. Try again." }, 500);
  }
}

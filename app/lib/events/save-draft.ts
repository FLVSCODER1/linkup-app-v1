import {
  doc,
  runTransaction,
  serverTimestamp,
  type DocumentData,
  type Firestore,
} from "firebase/firestore";

export const DRAFT_CONFLICT_MESSAGE =
  "This event is no longer a draft. Your changes were not saved. Reload the event before editing again.";

/** Recheck inside the transaction so a stale editor cannot unpublish an event. */
export async function saveDraftEdits(
  db: Firestore,
  eventId: string,
  changes: DocumentData
) {
  const ref = doc(db, "events", eventId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) {
      throw new Error("This draft no longer exists. Your changes were not saved.");
    }
    if (snapshot.data().status !== "draft") {
      throw new Error(DRAFT_CONFLICT_MESSAGE);
    }

    transaction.update(ref, {
      ...changes,
      status: "draft",
      publishedAt: null,
      updatedAt: serverTimestamp(),
    });
  });
}

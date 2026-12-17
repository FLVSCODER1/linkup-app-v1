# Verified host deletion

`DELETE /api/events/:eventId/deletion` is the first bounded part of the P1
server-write migration. It accepts a Firebase bearer ID token and JSON
`{ "expectedStatus": "draft" | "published" | "cancelled" }`. Tokens use the
existing revocation-aware verifier and require email or manual verification.

Inside a Firestore transaction, the route reads the current event, requires
`createdBy` to equal the verified UID and checks the expected status before
deleting the event document. Firestore retries recheck that state. No client
host ID, school, role or asset ID is trusted. A draft published in another tab
cannot be deleted by a stale draft deletion request. This is a status
precondition, not full version locking: edits within the same status can still
be deleted after confirmation, matching the existing delete feature.

The editor keeps its existing confirmation, disables submission while deleting
and navigates only after an acknowledged success. Failed-create image rollback
also uses this endpoint, with the initial event status. Direct client deletion
is denied by Firestore rules, including older clients. Saved-event bookmark
deletion is unrelated and unchanged.

## Image cleanup and limits

After the database deletion commits, cleanup attempts only the exact stored
`linkup/event-covers/:eventId` public ID, with a five-second network deadline.
No cleanup runs for rejected, missing, unauthorized or aborted deletions. Image
failure does not undo the event deletion: the response sets
`coverCleanupPending: true` and a value-free server warning records that manual
cleanup is needed. There is no automated cleanup queue yet. This is not a
guarantee of erasing every public image copy or CDN cache.

The existing behavior deletes the parent event only, not attendee subcollections,
preferences, saved references or all derived data. Those require a separately
reviewed retention/cleanup plan; this change makes no recursive data deletion.
Do not reuse deleted event IDs when creating new events. Full create/update/
publish migration and image lifecycle hardening remain unchecked. Failed-create
rollback still cannot guarantee cleanup after loss of authentication or network.

## Review and release

This draft is stacked on #26 for its Admin Auth runtime repair. Review that PR
first, then retarget this one to main. It does not contain or replace #25's
profile migration, #27's calendar hardening, #28's incident runbook, #29's status
page or #30's draft-save protection.

Review app and rules together. Deploy the updated application through the normal
approved process before denying legacy client deletion; older cached clients
will fail safely and need a reload. No production rules deployment, migration,
credential or settings change is performed by this PR.

Unit route tests exercise auth, ownership, malformed preconditions, current
state, transaction retry/failure, scoped cleanup and sanitized errors. Emulator
tests deny direct client deletion; the smoke suite checks unauthenticated API
deletion returns 401 without a database write. Mocked Admin transactions are
not an authenticated end-to-end test.

Using a non-production project and dedicated account, cancel the confirmation,
delete a synthetic draft, and verify missing/non-owned/stale-status requests
fail without changing the event or image. Test cleanup failure, then normal
deletion of a synthetic published event. Confirm no success navigation after
network/auth failure. Do not exercise deletion on real student events.

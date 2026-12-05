# Draft save safety

A draft editor can become stale when another tab publishes the same event.
Hiding **Save draft** after initially loading a live event does not prevent that
race. Draft saves now read the current event in a Firestore transaction and
update it only while its stored status is still `draft`. Firestore retries the
transaction if that document changes before commit, rechecking the status.

If the event was published, cancelled or deleted, the editor keeps the entered
form values and shows an error instead of saving or navigating away. Cover
upload/removal runs only after the metadata save succeeds, so a rejected stale
draft save cannot change the image through that path. Reload manually before
editing the current event; unsaved text is not silently reapplied to live data.

Firestore rules independently require the existing status to be `draft` for any
client update whose resulting status is `draft`. Direct updates, merge writes
and full replacements therefore cannot demote a published/cancelled event,
even from an older client. New draft creation remains allowed. Draft-to-draft,
draft-to-published, and normal published edits keep their existing behavior.
Live edits still preserve the original publication timestamp.

## Scope and remaining work

This is not an unpublish, duplicate or separate revision-draft feature. It does
not copy a published event into a new draft. The original live event is left
unchanged when a stale draft save is rejected. Create/update/delete operations
still use client Firestore authorization; the master-plan item moving all event
writes behind verified server endpoints remains unchecked. Admin SDK writers
bypass rules and must preserve this invariant when those endpoints are built.
Two simultaneous edits to a still-draft event are not merged field by field.
Image lifecycle and upload rollback hardening remain separate work.

No production rules deployment or data migration is part of this PR. Release
through the normal reviewed rules/app process; older clients also receive the
server-side denial once the rules are deployed. Use a dedicated test project
for the following manual test, not student data.

## Verification

Unit tests cover fresh, missing, published, cancelled and unknown current state,
write ordering, server audit fields, and read failure. Firestore emulator tests
exercise successful draft/publication/live-edit transitions, direct update/merge/
replacement denial, stale-editor preservation and non-owner denial.

Manual preview test: open a synthetic draft in two tabs. Publish in tab B, then
save a changed title as a draft in tab A. Confirm the actionable error appears,
the text remains in the form, and the live title, status, publication timestamp
and cover remain unchanged. Reload A, update the live event normally, and check
it remains published. Repeat a normal draft save. Check the alert is announced
and readable at phone/desktop widths, keyboard-only and 200% zoom.

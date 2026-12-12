# Server-authorized event creation

`POST /api/events` handles the new-event form and the existing duplicate-to-draft
action. It requires the existing revocation-aware Firebase token verifier and
email/manual verification. The server reads the caller's stored school profile
inside the same transaction as the create-only write. A missing school/district
is rejected; request-supplied identity, school, moderation, cover and audit fields
are rejected rather than trusted.

The request accepts only the nine string-valued form fields plus `status`
(`draft` or `published`). The request body is capped at 16 KiB while streaming,
independently of Content-Length. Dates must be canonical UTC ISO strings; the browser
converts its local inputs to actual instants before sending. Field limits,
visibility, capacity and date ordering are validated server-side. Unknown
categories retain the existing normalization to `other`.

Firestore allocates a fresh auto-ID; `transaction.create` cannot replace an
existing event. The server sets the verified host UID, current school/district,
host display name, pending moderation, zero attendees, null cover, server audit
timestamps and publication timestamp. A duplicate copies editable content only,
not attendees, cover assets, moderation decisions, ownership or school. The
original event is never written by the duplication path.

Direct client creation is denied by rules, including older cached clients.
Calendar imports already use Admin SDK writes and are unchanged. Existing event
updates/publication still use the client rules and remain an unchecked P1 task;
this PR does not replace #30's stale draft-save protection.

## Limits

There is no idempotency key or automatic request retry yet. If a connection is
lost after commit, inspect your events/drafts before retrying: a second request
can create a second event. The create-only transaction prevents overwriting,
not duplicate content. No quotas, new retention policy, analytics or school
assignment policy are introduced. The pending profile authorization/migration
work in #25 is separate; this route uses stored identity, never a client copy.

Covers are compressed before creation, uploaded only after a confirmed event ID,
and failed upload rollback uses #31's verified deletion endpoint. Auth/network
failure can still prevent rollback; image lifecycle hardening remains separate.

## Review and release

This draft is stacked on #31, which depends on #26's Admin Auth runtime repair.
Review/retarget in that order and revalidate against the resulting main branch.
Ship the reviewed endpoint and both client paths before enforcing the new rules;
cached clients will fail safely and need a reload. No production deployment,
data migration, credentials or configuration change is part of this PR.

Unit tests cover payload validation, request-field exclusion, timestamps, current
profile derivation, transaction retries/failure and client errors. Emulator tests
deny client creates and retain live-event update coverage. The production-server
smoke suite checks an unauthenticated POST returns 401 before data access.

Authenticated browser testing remains pending. In a dedicated non-production
project, create a synthetic draft, publish a new synthetic event, upload a test
cover, and duplicate an owned event. Verify school/host and UTC time, a distinct
ID for the duplicate, and unchanged original content/attendees/cover. Verify
unauthenticated, incomplete-profile and malformed payload failures leave no new
event. Check error announcement, keyboard access and phone/desktop layout.
Never test by creating events for real students or running production imports.

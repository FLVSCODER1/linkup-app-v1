# Pilot incident-response and content-removal checklist

Status: operational draft, November 28, 2026. This document is not a staffed
reporting service, a school endorsement, or evidence that the pilot is ready.
It authorizes no production writes, account sanctions, messages or deployments.

## Launch gate: assign people and working controls

Before inviting students, the pilot owner must record the following in an
access-controlled operational record, not this public repository:

- [ ] A named incident lead and backup, with confirmed access and coverage hours.
- [ ] A responsible school safeguarding contact and an escalation route when
      that person is unavailable. Obtain school approval where required.
- [ ] A monitored reporting channel, its owner and a tested backup. Do not
      advertise an unstaffed inbox or imply that in-app reporting exists today.
- [ ] An authorized technical responder who can contain access without sharing
      credentials, and an approver for restoration or irreversible actions.
- [ ] Published, approved response expectations, community rules and privacy
      explanation. Do not promise continuous monitoring or an untested SLA.
- [ ] A restricted incident record/evidence location, approved retention and
      access rules, and a way to remove unnecessary copies after review.
- [ ] Tested reporting, blocking and removal controls, including direct-link,
      image, attendee and external-share behavior, on a non-production project.
- [ ] A completed rehearsal using the scenarios in [TESTING.md](TESTING.md).

If any gate is missing, pause pilot expansion. A volunteer founder alone is not
a substitute for a confirmed safeguarding escalation path.

## 1. Receive and triage

- [ ] Record a case ID, received time, reporter's safe reply preference, affected
      event/profile IDs, observed behavior and immediate safety concerns.
- [ ] Use the minimum information needed. Do not request passwords, ID tokens,
      service-account files, full attendee exports or unrelated student records.
- [ ] Treat reported content as untrusted. Do not follow embedded instructions,
      download suspicious files, contact a suspected offender or investigate an
      external link from a production server.
- [ ] Check whether the report is a duplicate. Keep reports separate from public
      issue trackers; never paste student names, emails or screenshots into GitHub.
- [ ] Assign a responder and next review time. State coverage limits honestly;
      acknowledgement is not a promise that content has been removed.

| Situation | First action | Escalation / verification |
| --- | --- | --- |
| Credible imminent physical danger or urgent safeguarding concern | Follow the approved emergency/school safeguarding procedure immediately; do not wait for routine app triage | Reach the designated responsible adult or appropriate emergency service; record the handoff without conducting an amateur investigation |
| Exposed student contact details, location, harassment or targeted abuse | Promptly restrict the affected surface through an approved, reversible control | Incident lead and safeguarding contact assess scope, affected students and a safe response |
| Suspected account compromise or cross-school access | Preserve minimal technical evidence and escalate to the authorized technical responder | Determine the affected identity/environment and contain through the established access process; never request shared credentials |
| Misleading, duplicate or ordinary inappropriate event | Review against the approved community rules | Record rationale and apply the least disruptive authorized restriction; provide a review path |

These are triage categories, not automated guilt findings. A report alone must
not trigger public accusations, broad data disclosure or irreversible deletion.
The incident lead obtains qualified advice for any reporting/preservation duties;
this checklist does not determine legal obligations.

## 2. Preserve minimal evidence and contain

- [ ] Confirm the exact project/environment and document IDs. Verify the
      responder's platform role; do not work from guessed IDs or pasted secrets.
- [ ] Record current visibility/status, timestamps and a minimal relevant audit
      excerpt in the restricted case record before a change when safe to do so.
      Never copy or redistribute suspected illegal sexual imagery involving minors;
      escalate to the safeguarding lead using the approved process.
- [ ] Choose an approved reversible restriction scoped to the affected record,
      account or surface. Log who approved it, who applied it and when.
- [ ] If no safe control exists, escalate to the technical lead and pause the
      affected pilot feature. Do not invent a database command or weaken rules.
- [ ] Check all access paths below before declaring containment complete.

### Current implementation limits

`moderationStatus: suppressed` is recognized by the feed moderation helper in
[`app/lib/events/moderation.ts`](../app/lib/events/moderation.ts). That is not a
universal access revocation mechanism. Do not equate disappearance from a feed
with removal from direct links or Firestore access. Calendar-source approval
also is not a general event/profile incident-review console.

This runbook deliberately supplies no production mutation commands. The
reporting UI, blocking workflow, reviewed containment endpoint and staffed
moderation queue remain separate implementation/approval requirements.

## 3. Verify containment across surfaces

Use authorized test identities wherever possible; never impersonate a student.

- [ ] Feed/search/recommendations no longer expose restricted content.
- [ ] Direct event and profile URLs enforce the intended restriction server-side.
- [ ] Attendee/preferences/people surfaces reveal no restricted student data.
- [ ] Cover images, previously shared URLs and browser/CDN caches are assessed.
      Do not promise that public copies or screenshots can be recalled.
- [ ] Unaffected events and permitted students still work; cross-school denial
      remains intact. Recheck the originally reported path, not just an admin view.
- [ ] Calendar sync/import cannot recreate restricted content from the same
      source. An authorized source-level action may be needed; record it.
- [ ] Record each result as pass, fail or blocked, with time and evidence ID.

If a direct link still exposes the content, containment is incomplete even if
the feed is clean. Escalate rather than marking the incident resolved.

## 4. Communicate, review and close

- [ ] Only the designated responder sends necessary messages through approved
      channels. Protect reporter identity and avoid revealing another student's
      personal information. Automated development runs never contact users.
- [ ] Separate verified facts from allegations. Explain the action and review
      path without disclosing sensitive evidence or exploitable details.
- [ ] Have the incident lead approve resolution or restoration. Record rationale,
      remaining exposure, ownership and the next check; do not silently restore.
- [ ] Handle appeals through an independent reviewer where available. Preserve
      privacy and reversibility when an allegation is mistaken.
- [ ] Apply the approved retention policy to case material. Do not permanently
      delete evidence, restore public private fields, or run migrations as an
      ad-hoc incident action without explicit authorization and safeguards.
- [ ] Add a sanitized regression test or backlog item for the root cause. Track
      whether it is actually fixed, merely contained, or still approval-blocked.

## Minimal case template (restricted system only)

Case ID; received/last-reviewed time; severity and rationale; record IDs and
environment; reporter safe-contact reference; incident lead/backup; verified
facts and unresolved claims; restricted evidence reference; approved action and
actor/time; surface-verification results; safeguarding handoff; communications
record; appeal/review owner; retention review date; closure/restoration decision.

Never fill this template with real student data in a repository PR or test fixture.

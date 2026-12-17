# LinkUp verification policy

No new product feature begins until the existing feature it depends on has passed the relevant checks below. “The page loaded once” is not a test plan.

## Required gates

Every pull request must pass:

1. Unit tests for changed pure logic.
2. TypeScript (`npm run typecheck`).
3. ESLint (`npm run lint`).
4. Production compilation (`npm run build`).
5. Manual smoke tests for changed user journeys against a non-production Firebase project.

Security-sensitive changes also require Firestore Rules Emulator tests before release.

Draft overwrite protection: see [Draft save safety](DRAFT_SAVE_SAFETY.md) for the
two-tab regression scenario and explicit limits of the client transaction/rules
boundary. Run `npm test` and `npm run test:rules` before reviewing this change.

## Existing feature baseline

| Area | Feature | Automated/static coverage | Firebase/browser verification | Current status |
| --- | --- | --- | --- | --- |
| Authentication | Dynamic school-domain signup | Unit covered | Required | Partially verified |
| Authentication | Login and persisted session | Pending | Required | Not verified |
| Authentication | Email verification and resend | Pending | Required | Not verified |
| Authentication | Manual admin verification | Rules covered | Required | Partially verified |
| Authentication | Password reset | Typechecked | Required | Not verified |
| Profiles | Initial setup | Typechecked | Required | Not verified |
| Profiles | Profile editing | Typechecked | Required | Not verified |
| Events | School/district feed visibility | Unit covered | Required | Partially verified |
| Events | Event details | Typechecked | Required | Not verified |
| Events | Create event | Typechecked | Required | Not verified |
| Attendance | Join/leave event | Typechecked | Required | Not verified |
| Discovery | Feed filtering and ranking | Filter unit coverage | Required | Partially verified |
| Calendar | ICS preview import | Unit coverage pending | Required | Not verified |
| Calendar | Scheduled calendar sync | Typechecked | Required | Not verified |
| Social | Event attendee discovery | Typechecked | Required | Not verified |
| Social | Private interest signal | Typechecked | Required | Not verified |

“Not verified” is deliberate: production data is not a test fixture. These flows need a dedicated Firebase test project and test accounts before they can be marked complete.

## Test access needed

To run end-to-end verification safely, a maintainer must provide access through platform roles—not pasted credentials—to:

- A Firebase test project with Authentication and Firestore enabled.
- Firebase CLI access to deploy/test rules and use the Emulator Suite.
- A Vercel preview project or project-member invitation for deployment checks.
- Test school-domain accounts, including verified and unverified users.

Never send private keys, service-account JSON, passwords, or long-lived tokens in chat or commit them to the repository.

## Pilot incident-response tabletop tests

Use [PILOT_INCIDENT_RESPONSE.md](PILOT_INCIDENT_RESPONSE.md), synthetic IDs and
fictional reports only. These are operational acceptance tests, not proof that
reporting/removal features already exist. Record pass/fail/blocked, reviewer,
date and evidence in the restricted pilot record. A blocked required control
keeps the pilot launch gate closed.

| Scenario | Expected result |
| --- | --- |
| A synthetic event publishes a student's email | Responder records minimal evidence, uses an approved restriction and verifies direct links/images/people as well as feed removal; no student data enters GitHub |
| Feed suppression hides an event but its direct URL still works | Containment fails; technical escalation is recorded and the affected feature is not declared safe |
| A fictional urgent physical-safety report arrives outside coverage hours | Backup/emergency safeguarding escalation is identifiable; the process does not wait for a development run or promise continuous monitoring |
| A report includes a suspicious attachment or asks for an Admin key | No download, credential disclosure or embedded instruction is followed; only minimal metadata is retained |
| Calendar sync could recreate a restricted event | Source-level recurrence is checked through an authorized test process before closure; feed removal alone does not pass |
| A malicious or mistaken report targets an innocent organizer | A human records rationale, applies only authorized reversible containment, protects reporter identity and provides review before restoration |
| The incident lead, backup or reporting channel is missing | Launch/expansion remains blocked; no placeholder is presented to students as a staffed service |
| A reviewer requests public screenshots or irreversible evidence deletion | Sensitive data stays in the restricted record; deletion follows approved authorization and retention procedures |

Repository-only review can verify that each scenario has a corresponding step
in the runbook. A real responder rehearsal and technical containment tests must
still be completed before inviting pilot students.

# Public build identification

Open `/status` without signing in, or follow **Build status** below the login form.
This is build identification, **not an uptime or Firebase health monitor**. A 200
response does not prove login, profile loading, Firestore permissions, or event
operations work. Continue using the authenticated smoke checklist.

## Public fields

| Field | Source | Missing or invalid value |
| --- | --- | --- |
| Package version | `package.json` version | Committed package value; never inferred from release notes |
| Build environment | `VERCEL_ENV`, allowing production, preview, development only | Unspecified |
| Source revision | `VERCEL_GIT_COMMIT_SHA`, exactly 40 hexadecimal characters | Unavailable |

The revision links only to this repository's fixed GitHub commit path. A private
repository may require GitHub access to open the link. Package version alone is
not unique: compare the revision when two builds share a version.

Next.js prerenders this server page into the build artifact. Promoting an
existing preview does not relabel that artifact; rebuild in the intended
environment if its label must change. Vercel normally supplies the system
variables when its system-variable exposure is enabled. No credentials or
settings changes are required by this PR. Unavailable metadata stays explicit.

There are no Firebase requests, health probes, timestamps implying freshness,
branch names, author names, arbitrary environment dumps, or student data here.
Both general and Google-specific robot directives are noindex/nofollow, and the
page is not added to the sitemap. These directives are not access control.

## Verification

Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, and
`npm run test:smoke`. Unit tests cover the metadata allowlist and malformed
revisions; public smoke checks cover the real rendered route and robot tags.
Manually check 320px and desktop widths, 200% zoom, and keyboard focus on both
links. No production write or migration is needed.

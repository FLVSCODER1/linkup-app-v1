import type { Metadata } from "next";
import Link from "next/link";
import { version } from "../../package.json";
import { getBuildInfo } from "../lib/build-info";

export const metadata: Metadata = {
  title: "Build status",
  description: "Public LinkUp build identifiers, not a service health monitor.",
  alternates: { canonical: "/status" },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function BuildStatusPage() {
  const build = getBuildInfo({
    version,
    environment: process.env.VERCEL_ENV,
    revision: process.env.VERCEL_GIT_COMMIT_SHA,
  });

  return (
    <main className="min-h-screen bg-[#F7F7FB] px-4 py-12 text-[#10172A]">
      <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8" aria-labelledby="build-heading">
        <h1 id="build-heading" className="text-3xl font-bold">LinkUp build status</h1>
        <p className="mt-4 leading-relaxed text-slate-600">
          Use these identifiers to tell builds apart when reporting a problem.
          This page is not a health check: it does not test login, profiles, or event access.
        </p>
        <dl className="mt-8 space-y-6">
          <div>
            <dt className="font-semibold">Package version</dt>
            <dd className="mt-1 break-words">{build.version}</dd>
          </div>
          <div>
            <dt className="font-semibold">Build environment</dt>
            <dd className="mt-1">{build.environment}</dd>
          </div>
          <div>
            <dt className="font-semibold">Source revision</dt>
            <dd className="mt-1 break-all font-mono text-sm">
              {build.revisionUrl ? (
                <a href={build.revisionUrl} className="inline-flex min-h-11 items-center text-[#2F50C9] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">
                  {build.revision}
                </a>
              ) : "Unavailable"}
            </dd>
          </div>
        </dl>
        <p className="mt-8 text-sm leading-relaxed text-slate-600">
          Identifiers describe the build artifact, not live service availability.
          Missing metadata is shown explicitly; production is never assumed.
          A promoted preview can still show Preview until rebuilt for production.
        </p>
        <Link href="/" className="mt-6 inline-flex min-h-11 items-center font-semibold text-[#2F50C9] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">
          Back to login
        </Link>
      </section>
    </main>
  );
}

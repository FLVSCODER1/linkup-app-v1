const environments: Record<string, string> = {
  production: "Production",
  preview: "Preview",
  development: "Development",
};

/** Only explicitly public, validated build identifiers belong on this surface. */
export function getBuildInfo(input: {
  version: string;
  environment?: string;
  revision?: string;
}) {
  const revision = input.revision?.length === 40 && /^[a-f0-9]{40}$/i.test(input.revision)
    ? input.revision!.toLowerCase()
    : null;

  return {
    version: input.version,
    environment: Object.hasOwn(environments, input.environment ?? "")
      ? environments[input.environment!]
      : "Unspecified",
    revision,
    revisionUrl: revision
      ? `https://github.com/FLVSCODER1/linkup-app-v1/commit/${revision}`
      : null,
  };
}

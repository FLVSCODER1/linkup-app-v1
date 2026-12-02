import { describe, expect, it } from "vitest";
import { getBuildInfo } from "./build-info";

describe("public build identifiers", () => {
  it.each(["production", "preview", "development"])("labels %s explicitly", (environment) => {
    expect(getBuildInfo({ version: "0.8.0-beta.2", environment }).environment)
      .toBe(environment[0].toUpperCase() + environment.slice(1));
  });

  it.each([undefined, "", "staging", "__proto__", "constructor", "secret-value"])("does not reflect unknown environment %s", (environment) => {
    expect(getBuildInfo({ version: "test", environment }).environment).toBe("Unspecified");
  });

  it("preserves the package version and links only a complete commit identifier", () => {
    const revision = "ABCDEF0123456789" + "0".repeat(24);
    expect(getBuildInfo({ version: "0.8.0-beta.2", revision })).toEqual({
      version: "0.8.0-beta.2",
      environment: "Unspecified",
      revision: revision.toLowerCase(),
      revisionUrl: `https://github.com/FLVSCODER1/linkup-app-v1/commit/${revision.toLowerCase()}`,
    });
  });

  it.each([undefined, "", "abcdef0", "g".repeat(40), "a".repeat(41), "a".repeat(40) + "\n", "https://example.com", "<script>secret</script>"])("rejects invalid revision %s", (revision) => {
    expect(getBuildInfo({ version: "test", revision })).toMatchObject({ revision: null, revisionUrl: null });
  });
});

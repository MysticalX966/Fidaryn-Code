import { describe, expect, it } from "vite-plus/test";

import { applyLegacyEnvAliases, readEnv, withLegacyEnvAliases } from "./env.ts";

describe("env compatibility", () => {
  it("prefers the new name and falls back to the old one", () => {
    expect(readEnv("FIDARYN_HOME", { FIDARYN_HOME: "/new", T3CODE_HOME: "/old" })).toBe("/new");
    expect(readEnv("FIDARYN_HOME", { T3CODE_HOME: "/old" })).toBe("/old");
    expect(readEnv("FIDARYN_HOME", {})).toBeUndefined();
  });

  it("copies old names onto missing new ones without overwriting", () => {
    const env: NodeJS.ProcessEnv = { T3CODE_PORT: "1", FIDARYN_HOME: "/new", T3CODE_HOME: "/old" };
    applyLegacyEnvAliases(env);
    expect(env.FIDARYN_PORT).toBe("1");
    expect(env.FIDARYN_HOME).toBe("/new");
  });

  it("gives a child both spellings", () => {
    const env = withLegacyEnvAliases({ T3CODE_PORT: "1", FIDARYN_HOME: "/new" });
    expect(env.FIDARYN_PORT).toBe("1");
    expect(env.T3CODE_HOME).toBe("/new");
  });
});

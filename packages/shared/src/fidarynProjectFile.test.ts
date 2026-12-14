import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { parseFidarynProjectFile, FidarynProjectFileFromJson } from "./fidarynProjectFile.ts";

const decodeJson = Schema.decodeUnknownSync(FidarynProjectFileFromJson);

describe("FidarynProjectFileFromJson", () => {
  it("decodes lenient JSONC with comments and trailing commas", () => {
    const decoded = decodeJson(`{
      // team scripts
      "iconPath": "assets/logo.svg",
      "scripts": [
        { "name": "Dev", "command": "pnpm dev", "stopOnSettle": true, },
      ],
    }`);

    expect(decoded.iconPath).toBe("assets/logo.svg");
    expect(decoded.scripts?.[0]).toEqual({ name: "Dev", command: "pnpm dev", stopOnSettle: true });
  });
});

describe("parseFidarynProjectFile", () => {
  it("reads project defaults from JSONC with a URL in a block comment", () => {
    expect(
      parseFidarynProjectFile(`{
        /* See https://t3.codes/schema/fidaryn.json */
        "defaultThreadEnvMode": "worktree"
      }`),
    ).toEqual({ defaultThreadEnvMode: "worktree" });
  });
});

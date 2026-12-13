import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, it, assert } from "@effect/vitest";
import { ProviderInstanceEnvironmentVariableName } from "@fidaryn/contracts";
import * as HostProcess from "@fidaryn/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";

import { withProviderDataFolderEnvironment } from "./providerDataFolder.ts";

const variable = (name: string, value: string) => ({
  name: ProviderInstanceEnvironmentVariableName.make(name),
  value,
  sensitive: false,
});

describe("withProviderDataFolderEnvironment", () => {
  it.effect("leaves an unset folder and environment untouched", () =>
    Effect.gen(function* () {
      const environment = [variable("KEEP", "1")];
      assert.strictEqual(
        yield* withProviderDataFolderEnvironment(environment, "  ", ["GROK_HOME"]),
        environment,
      );
      assert.deepStrictEqual(
        yield* withProviderDataFolderEnvironment(undefined, "", ["GROK_HOME"]),
        [],
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("expands ~ and sets every configured data-folder variable", () =>
    Effect.gen(function* () {
      const home = yield* HostProcess.HomeDirectory;
      const path = yield* Path.Path;
      const next = yield* withProviderDataFolderEnvironment(
        [variable("KEEP", "1")],
        "~/provider-data",
        ["OPENCODE_DATA_DIR", "OPENCODE_CONFIG_DIR"],
      );
      const values = Object.fromEntries(next.map((entry) => [entry.name, entry.value]));
      assert.strictEqual(values.KEEP, "1");
      assert.strictEqual(values.OPENCODE_DATA_DIR, path.join(home, "provider-data"));
      assert.strictEqual(values.OPENCODE_CONFIG_DIR, path.join(home, "provider-data"));
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("a configured folder replaces an instance variable of the same name", () =>
    Effect.gen(function* () {
      const next = yield* withProviderDataFolderEnvironment(
        [variable("KIRO_HOME", "/old"), variable("KEEP", "1")],
        "/custom/kiro",
        ["KIRO_HOME"],
      );
      const values = Object.fromEntries(next.map((entry) => [entry.name, entry.value]));
      assert.strictEqual(values.KIRO_HOME, "/custom/kiro");
      assert.strictEqual(values.KEEP, "1");
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

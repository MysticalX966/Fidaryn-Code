import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, it, assert } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { withProviderDataFolderEnvironment } from "@fidaryn/provider-core/server/providerDataFolder";
import {
  OPENCODE_DATA_FOLDER_ENVIRONMENT,
  OpenCodeSettings,
} from "@fidaryn/provider-opencode/settings";
import { GROK_DATA_FOLDER_ENVIRONMENT, GrokSettings } from "@fidaryn/provider-grok/settings";
import { KIRO_DATA_FOLDER_ENVIRONMENT, KiroSettings } from "@fidaryn/provider-kiro/settings";
import { PI_DATA_FOLDER_ENVIRONMENT, PiSettings } from "@fidaryn/provider-pi/settings";
import { FX_DATA_FOLDER_ENVIRONMENT, FxSettings } from "@fidaryn/provider-fx/settings";

const cases = [
  { name: "OpenCode", variables: OPENCODE_DATA_FOLDER_ENVIRONMENT },
  { name: "Grok", variables: GROK_DATA_FOLDER_ENVIRONMENT },
  { name: "Kiro", variables: KIRO_DATA_FOLDER_ENVIRONMENT },
  { name: "Pi", variables: PI_DATA_FOLDER_ENVIRONMENT },
  { name: "fx", variables: FX_DATA_FOLDER_ENVIRONMENT },
] as const;

describe("provider data-folder environment", () => {
  it.effect.each(cases)("$name hands its data folder to the CLI process", (testCase) =>
    Effect.gen(function* () {
      const environment = yield* withProviderDataFolderEnvironment(
        [],
        "/moved/provider",
        testCase.variables,
      );
      const values = Object.fromEntries(
        environment.map((variable) => [variable.name, variable.value]),
      );
      for (const name of testCase.variables) {
        assert.strictEqual(values[name], "/moved/provider");
      }
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("every provider with a data folder decodes an empty default", () => {
    for (const settings of [OpenCodeSettings, GrokSettings, KiroSettings, PiSettings, FxSettings]) {
      assert.strictEqual(Schema.decodeSync(settings)({}).homePath, "");
    }
    return Effect.void;
  });
});

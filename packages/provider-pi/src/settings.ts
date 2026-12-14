// Shared with the client settings form; keep schema code browser-safe.
import {
  CustomModelSetting,
  secretSetting,
  SettingsSecretValue,
  makeBinaryPathSetting,
  makeProviderSettingsSchema,
  TrimmedString,
} from "@fidaryn/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

export const PiSettings = makeProviderSettingsSchema(
  {
    enabled: Schema.Boolean.pipe(
      Schema.withDecodingDefault(Effect.succeed(false)),
      Schema.annotateKey({ providerSettingsForm: { hidden: true } }),
    ),
    binaryPath: makeBinaryPathSetting("pi").pipe(
      Schema.annotateKey({
        title: "Binary path",
        description: "Path to the Pi coding agent binary.",
        providerSettingsForm: { placeholder: "pi", clearWhenEmpty: "omit" },
      }),
    ),
    homePath: TrimmedString.pipe(
      Schema.withDecodingDefault(Effect.succeed("")),
      Schema.annotateKey({
        title: "Data folder",
        description: "Where Pi stores logins, history and configuration. Empty = default.",
        providerSettingsForm: {
          placeholder: "~/.pi/agent",
          clearWhenEmpty: "omit",
          dataFolder: true,
        },
      }),
    ),
    launchArgs: TrimmedString.pipe(
      Schema.withDecodingDefault(Effect.succeed("")),
      Schema.annotateKey({
        title: "Launch arguments",
        description: "Additional CLI arguments passed to pi --mode rpc on session start.",
        providerSettingsForm: { clearWhenEmpty: "omit" },
      }),
    ),
    customModels: Schema.Array(CustomModelSetting).pipe(
      Schema.withDecodingDefault(Effect.succeed([])),
      Schema.annotateKey({ providerSettingsForm: { hidden: true } }),
    ),
  },
  {
    order: ["binaryPath", "homePath", "launchArgs"],
  },
);
export type PiSettings = typeof PiSettings.Type;

export const PI_DATA_FOLDER_ENVIRONMENT = ["PI_CODING_AGENT_DIR"] as const;
export const OllamaSettings = makeProviderSettingsSchema(
  {
    enabled: PiSettings.fields.enabled,
    binaryPath: PiSettings.fields.binaryPath,
    host: TrimmedString.pipe(
      Schema.withDecodingDefault(Effect.succeed("http://localhost:11434")),
      Schema.annotateKey({ title: "Ollama host" }),
    ),
    apiKey: SettingsSecretValue.pipe(
      secretSetting,
      Schema.withDecodingDefault(Effect.succeed("")),
      Schema.annotateKey({
        title: "Ollama API key",
        providerSettingsForm: { control: "password" },
      }),
    ),
  },
  { order: ["host", "apiKey", "binaryPath"] },
);
export type OllamaSettings = typeof OllamaSettings.Type;

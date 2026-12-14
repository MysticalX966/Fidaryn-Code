import * as Path from "effect/Path";
import * as FileSystem from "effect/FileSystem";
import * as DateTime from "effect/DateTime";
import * as HttpClient from "effect/http/HttpClient";
import * as Request from "effect/http/HttpClientRequest";
import * as Response from "effect/http/HttpClientResponse";
import { ProviderDriverKind, type ServerProviderModel } from "@fidaryn/contracts";
import * as HostProcess from "@fidaryn/shared/HostProcess";
import { isLocalLoopbackHost } from "@fidaryn/shared/hostClassification";
import { SpawnExecutableResolution } from "@fidaryn/shared/shell";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Result from "effect/Result";
import * as Spawner from "effect/process/ChildProcessSpawner";
import * as ProviderHost from "@fidaryn/provider-core/server/ProviderHost";
import {
  defaultProviderContinuationIdentity,
  type ProviderDriver,
} from "@fidaryn/provider-core/server/driver";
import { ProviderDriverError } from "@fidaryn/provider-core/server/errors";
import { mergeProviderInstanceEnvironment } from "@fidaryn/provider-core/server/instanceEnvironment";
import { withInstanceIdentity } from "@fidaryn/provider-core/server/instanceIdentity";
import { makeManagedServerProvider } from "@fidaryn/provider-core/server/managedProvider";
import { makeManualOnlyProviderMaintenanceCapabilities } from "@fidaryn/provider-core/server/maintenanceResolver";
import {
  buildServerProvider,
  type ProviderProbeResult,
} from "@fidaryn/provider-core/server/snapshotProbe";
import {
  haveProviderSnapshotSettingsChanged,
  makeProviderSnapshotSettingsSource,
} from "@fidaryn/provider-core/server/snapshotSettings";
import { ProviderContinuationRequests } from "@fidaryn/provider-core/server/ProviderContinuationRequests";
import { makeUnavailableUsageLimits } from "@fidaryn/provider-core/server/usageLimits";
import { PiSettings, OllamaSettings } from "../settings.ts";
import { makePiAdapterV2, type PiAdapterV2DriverEnv } from "./adapter.ts";
import { makePiTextGeneration } from "./textGeneration.ts";
import { runPiVersionCommand } from "./status.ts";
import { EMPTY_PI_MODEL_CAPABILITIES } from "./modelCapabilities.ts";
import {
  ollamaCatalog,
  ollamaInstanceFolder,
  Balance,
  OllamaError,
  writeCatalog,
  ollamaBalance,
} from "./ollama.ts";
import { ollamaUsageFormat } from "./usage.ts";

const decodeSettings = Schema.decodeSync(OllamaSettings);
const driverKind = ProviderDriverKind.make("ollama");
const presentation = {
  displayName: "Ollama",
  showInteractionModeToggle: false,
  reportsContextWindow: true,
  supportedRuntimeModes: ["approval-required", "auto-accept-edits", "full-access"],
} as const;

export const ollamaReadiness = Effect.fn("Ollama.readiness")(function* (
  config: { readonly host: string; readonly apiKey: string },
  piInstalled: boolean,
  catalog: Result.Result<{ readonly models: readonly unknown[] }, OllamaError>,
  environment: NodeJS.ProcessEnv,
): Effect.fn.Return<Pick<ProviderProbeResult, "installed" | "status" | "message">> {
  if (!piInstalled) {
    return { installed: false, status: "error", message: "Install the Pi CLI to run Ollama." };
  }
  if (Result.isSuccess(catalog)) {
    return catalog.success.models.length > 0
      ? { installed: true, status: "ready" }
      : { installed: true, status: "error", message: "No Ollama chat models available." };
  }
  if (catalog.failure.message === "Invalid Ollama host") {
    return { installed: true, status: "error", message: catalog.failure.message };
  }
  if (!config.apiKey && isLocalLoopbackHost(new URL(config.host).hostname)) {
    const resolveExecutable = yield* SpawnExecutableResolution;
    if (resolveExecutable("ollama", yield* HostProcess.Platform, environment) === undefined) {
      return { installed: false, status: "error", message: "Install Ollama to run local models." };
    }
  }
  return { installed: true, status: "error", message: "Cannot reach the Ollama host." };
});

export const OllamaDriver: ProviderDriver<
  OllamaSettings,
  PiAdapterV2DriverEnv | HttpClient.HttpClient,
  Path.Path
> = {
  driverKind,
  metadata: { displayName: "Ollama", supportsMultipleInstances: true },
  configSchema: OllamaSettings,
  defaultConfig: () => decodeSettings({}),
  usage: {
    provider: "ollama",
    kind: "transcripts",
    format: ollamaUsageFormat,
    directories: Effect.fn("Ollama.usageDirectories")(function* ({ instanceId }, { stateDir }) {
      if (!stateDir) return [];
      const path = yield* Path.Path;
      return [{ dir: path.join(stateDir, "ollama", ollamaInstanceFolder(instanceId), "sessions") }];
    }),
  },
  create: Effect.fn("Ollama.create")(function* (input) {
    const { instanceId, enabled, displayName, accentColor } = input;
    const config = {
      ...input.config,
      apiKey: typeof input.config.apiKey === "string" ? input.config.apiKey.trim() : "",
    };
    const host = yield* ProviderHost.ProviderHost;
    const spawner = yield* Spawner.ChildProcessSpawner;
    const path = yield* Path.Path;
    const fs = yield* FileSystem.FileSystem;
    const client = yield* HttpClient.HttpClient;
    const dir = path.join(host.paths.stateDir, "ollama", ollamaInstanceFolder(instanceId));
    const inherited = yield* mergeProviderInstanceEnvironment(input.environment);
    const environment = {
      ...inherited,
      PI_CODING_AGENT_DIR: dir,
      PI_CODING_AGENT_SESSION_DIR: path.join(dir, "sessions"),
      FIDARYN_OLLAMA_CLOUD_KEY: config.apiKey,
    };
    const settings = {
      enabled,
      binaryPath: config.binaryPath,
      homePath: "",
      launchArgs: "",
      customModels: [],
    } satisfies PiSettings;
    const continuationIdentity = defaultProviderContinuationIdentity({ driverKind, instanceId });
    const stamp = withInstanceIdentity({
      driverKind,
      instanceId,
      displayName,
      accentColor,
      continuationGroupKey: continuationIdentity.continuationKey,
    });
    const build = (probe: ProviderProbeResult, models: readonly ServerProviderModel[] = []) =>
      Effect.map(DateTime.now, (now) =>
        stamp({
          ...buildServerProvider({
            driver: driverKind,
            presentation,
            enabled,
            checkedAt: DateTime.formatIso(now),
            models,
            probe,
          }),
          subProviders: [
            ...new Set(models.flatMap((m) => (m.subProvider ? [m.subProvider] : []))),
          ].map((name) => ({ name })),
        }),
      );
    const catalog = yield* Effect.cachedWithTTL(
      ollamaCatalog(config.host, Boolean(config.apiKey), client),
      "5 seconds",
    );
    const launchForModel = Effect.fn("Ollama.launchModel")(function* (slug: string) {
      const inventory = yield* catalog;
      if (!inventory.models.some((m) => m.slug === slug))
        return yield* new OllamaError({ message: "Ollama model unavailable" });
      yield* writeCatalog(dir, inventory.providers).pipe(
        Effect.provideService(Path.Path, path),
        Effect.provideService(FileSystem.FileSystem, fs),
        Effect.mapError(() => new OllamaError({ message: "Cannot write Ollama model catalog" })),
      );
      const slash = slug.indexOf("/");
      return ["--provider", slug.slice(0, slash), "--model", slug.slice(slash + 1)];
    });
    const checkUsageLimits = Effect.gen(function* () {
      const checkedAt = DateTime.formatIso(yield* DateTime.now);
      if (!enabled || !config.apiKey) return undefined;
      return yield* client
        .execute(
          Request.get("https://ollama.com/api/balance").pipe(Request.bearerToken(config.apiKey)),
        )
        .pipe(
          Effect.flatMap(Response.filterStatusOk),
          Effect.flatMap(Response.schemaBodyJson(Balance)),
          Effect.map((body) => ollamaBalance(body, checkedAt)),
          Effect.timeout(8000),
          Effect.orElseSucceed(() =>
            makeUnavailableUsageLimits({ checkedAt, reason: "probeFailed" }),
          ),
        );
    });
    const initial = () =>
      build({ installed: false, status: "warning", auth: { status: "unknown" }, version: null });
    const check = Effect.gen(function* () {
      if (!enabled) return yield* initial();
      const [version, inventory, usageLimits] = yield* Effect.all(
        [
          runPiVersionCommand(settings, environment).pipe(Effect.timeout(8000), Effect.result),
          Effect.result(catalog),
          checkUsageLimits,
        ],
        { concurrency: "unbounded" },
      );
      const readiness = yield* ollamaReadiness(
        config,
        Result.isSuccess(version) && version.success.code === 0,
        inventory,
        environment,
      );
      const models = Result.isSuccess(inventory)
        ? inventory.success.models.map((m) => ({ ...m, capabilities: EMPTY_PI_MODEL_CAPABILITIES }))
        : [];
      return yield* build(
        {
          ...readiness,
          version: null,
          auth: { status: "unknown" },
          ...(usageLimits ? { usageLimits } : {}),
        },
        models,
      );
    }).pipe(Effect.provideService(Spawner.ChildProcessSpawner, spawner));
    const source = yield* makeProviderSnapshotSettingsSource(config);
    const snapshot = yield* makeManagedServerProvider({
      ...source,
      haveSettingsChanged: haveProviderSnapshotSettingsChanged,
      initialSnapshot: initial,
      checkProvider: check,
      checkUsageLimits,
      resolveMaintenance: () =>
        Effect.succeed(
          makeManualOnlyProviderMaintenanceCapabilities({
            provider: driverKind,
            packageName: null,
          }),
        ),
    }).pipe(
      Effect.mapError(
        (cause) =>
          new ProviderDriverError({
            driver: driverKind,
            instanceId,
            detail: "Ollama snapshot unavailable",
            cause,
          }),
      ),
    );
    const orchestrationAdapter = yield* makePiAdapterV2({
      driver: driverKind,
      instanceId,
      settings,
      environment,
      launchForModel,
      continuationRequests: yield* ProviderContinuationRequests,
    });
    const textGeneration = yield* makePiTextGeneration(
      settings,
      environment,
      host.compatibility,
      launchForModel,
    );
    return {
      instanceId,
      driverKind,
      enabled,
      displayName,
      accentColor,
      continuationIdentity,
      snapshot,
      orchestrationAdapter,
      textGeneration,
    };
  }),
};

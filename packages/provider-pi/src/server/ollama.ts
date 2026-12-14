import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import * as Result from "effect/Result";
import * as HttpClient from "effect/http/HttpClient";
import * as Response from "effect/http/HttpClientResponse";
import { IsoDateTime } from "@fidaryn/contracts";

import * as Schema from "effect/Schema";

export class OllamaError extends Schema.TaggedError<OllamaError>()("OllamaError", {
  message: Schema.String,
}) {}
const encodeCatalog = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));
const Tags = Schema.Struct({
  models: Schema.Array(
    Schema.Struct({
      name: Schema.NonEmptyString,
      remote_model: Schema.optional(Schema.String),
      capabilities: Schema.optional(Schema.Array(Schema.String)),
      details: Schema.optional(Schema.Struct({ context_length: Schema.optional(Schema.Number) })),
    }),
  ),
});
export const ollamaInstanceFolder = (instanceId: string) =>
  Buffer.from(instanceId).toString("base64url");

const tags = Effect.fn("Ollama.tags")(function* (client: HttpClient.HttpClient, host: string) {
  const response = yield* client.get(host + "/api/tags");
  const body = yield* Response.schemaBodyJson(Tags)(yield* Response.filterStatusOk(response));
  return body.models.filter(
    (model) => !model.capabilities || model.capabilities.includes("completion"),
  );
}, Effect.timeout(8000));

export const ollamaCatalog = Effect.fn("Ollama.catalog")(function* (
  host: string,
  hasCloudKey: boolean,
  client: HttpClient.HttpClient,
) {
  const localHost = URL.canParse(host) ? new URL(host) : null;
  if (
    !localHost ||
    !["http:", "https:"].includes(localHost.protocol) ||
    localHost.username ||
    localHost.password ||
    localHost.search ||
    localHost.hash
  )
    return yield* new OllamaError({ message: "Invalid Ollama host" });
  const localBase = localHost.href.replace(/\/+$/, "");
  const cloudBase = "https://ollama.com";
  const [local, cloud] = yield* Effect.all(
    [
      Effect.result(localHost.origin === cloudBase ? Effect.succeed([]) : tags(client, localBase)),
      Effect.result(hasCloudKey ? tags(client, cloudBase) : Effect.succeed([])),
    ],
    { concurrency: "unbounded" },
  );
  if (
    (Result.isFailure(local) && !hasCloudKey) ||
    (Result.isFailure(cloud) && (Result.isFailure(local) || localHost.origin === cloudBase))
  )
    return yield* new OllamaError({ message: "Ollama catalog unavailable" });
  const models = [
    ...(Result.isSuccess(local)
      ? local.success.map((model) => ({
          model,
          route:
            model.remote_model ||
            /[:-]cloud$/.test(model.name) ||
            localHost.hostname === "ollama.com"
              ? "ollama-relay"
              : "ollama-local",
        }))
      : []),
    ...(Result.isSuccess(cloud)
      ? cloud.success.map((model) => ({ model, route: "ollama-cloud" }))
      : []),
  ];
  const providers = Object.fromEntries(
    [...new Set(models.map((m) => m.route))].map((route) => [
      route,
      {
        api: "openai-completions",
        baseUrl: (route === "ollama-cloud" ? cloudBase : localBase) + "/v1",
        apiKey: route === "ollama-cloud" ? "$FIDARYN_OLLAMA_CLOUD_KEY" : "ollama",
        models: models
          .filter((m) => m.route === route)
          .map(({ model }) => ({
            id: model.name,
            name: model.name,
            contextWindow: model.details?.context_length,
            reasoning: model.capabilities?.includes("thinking"),
            input: model.capabilities?.includes("vision") ? ["text", "image"] : ["text"],
          })),
      },
    ]),
  );
  return {
    providers,
    models: models.map(({ model, route }) => ({
      slug: route + "/" + model.name,
      name: model.name,
      subProvider: route === "ollama-local" ? "Local" : "Cloud",
      isCustom: false,
    })),
  };
});

export const writeCatalog = Effect.fn("Ollama.writeCatalog")(function* (
  dir: string,
  providers: Effect.Success<ReturnType<typeof ollamaCatalog>>["providers"],
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* fs.makeDirectory(dir, { recursive: true });
  yield* Effect.scoped(
    Effect.gen(function* () {
      const file = yield* fs.makeTempFileScoped({ directory: dir });
      yield* fs.writeFileString(file, yield* encodeCatalog({ providers }));
      yield* fs.rename(file, path.join(dir, "models.json"));
    }),
  );
});
export const Balance = Schema.Struct({
  included: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        balance_usd: Schema.Number,
        allowance_usd: Schema.Number,
        period: Schema.Struct({ until: IsoDateTime }),
      }),
    ),
  ),
  purchased: Schema.optional(Schema.NullOr(Schema.Struct({ balance_usd: Schema.Number }))),
});

export function ollamaBalance(raw: typeof Balance.Type, checkedAt: string) {
  const { included, purchased } = raw;
  const purchasedBalanceUsd = purchased?.balance_usd ?? 0;
  return {
    checkedAt,
    windows:
      included && included.allowance_usd > 0
        ? [
            {
              id: "included",
              kind: "monthly" as const,
              label: "Monthly",
              providerIds: ["ollama-cloud"],
              usedPercent: Math.min(
                100,
                Math.max(0, 100 * (1 - included.balance_usd / included.allowance_usd)),
              ),
              resetsAt: included.period.until,
            },
          ]
        : [],
    ...(purchasedBalanceUsd > 0 ? { purchasedBalanceUsd } : {}),
  };
}

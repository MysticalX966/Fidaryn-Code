import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Schema from "effect/Schema";
import * as Result from "effect/Result";
import { SpawnExecutableResolution } from "@fidaryn/shared/shell";
import { Balance, OllamaError, ollamaBalance, ollamaCatalog } from "./ollama.ts";
import { ollamaReadiness } from "./ollamaDriver.ts";
import { OllamaSettings } from "../settings.ts";
import { secretSettingsFields } from "@fidaryn/contracts";

describe("Ollama catalogs", () => {
  it.effect("checks for the Ollama executable only when a local-only catalog is unreachable", () =>
    Effect.gen(function* () {
      const local = "http://localhost:11434";
      const remote = "https://models.example";
      const unreachable = Result.fail(new OllamaError({ message: "Ollama catalog unavailable" }));
      const empty = Result.succeed({ models: [] });
      const available = Result.succeed({ models: ["model"] });
      const calls: string[] = [];
      const check = (
        host: string,
        cloud: boolean,
        catalog: typeof available | typeof unreachable,
        executable?: string,
        piInstalled = true,
      ) =>
        ollamaReadiness({ host, apiKey: cloud ? "test-key" : "" }, piInstalled, catalog, {}).pipe(
          Effect.provideService(SpawnExecutableResolution, (command) => {
            calls.push(command);
            return executable;
          }),
        );
      expect(yield* check(local, false, unreachable)).toMatchObject({ installed: false });
      expect(yield* check(local, false, unreachable, "/bin/ollama")).toMatchObject({
        installed: true,
        status: "error",
        message: "Cannot reach the Ollama host.",
      });
      expect(yield* check(local, false, empty)).toMatchObject({
        installed: true,
        status: "error",
        message: "No Ollama chat models available.",
      });
      expect(yield* check(remote, false, available)).toEqual({ installed: true, status: "ready" });
      expect(yield* check(remote, false, unreachable)).toMatchObject({
        installed: true,
        status: "error",
      });
      expect(yield* check(local, true, available)).toEqual({ installed: true, status: "ready" });
      expect(yield* check(local, true, unreachable)).toMatchObject({
        installed: true,
        status: "error",
      });
      expect(yield* check(local, false, available, undefined, false)).toMatchObject({
        installed: false,
      });
      expect(calls).toEqual(["ollama", "ollama"]);
    }),
  );
  it.effect("routes local, relayed and direct cloud models to their own endpoints", () =>
    Effect.gen(function* () {
      const local = "http://localhost:8000/proxy";
      const cloud = "https://ollama.com";
      const catalogs = new Map([
        [
          local + "/api/tags",
          [
            { name: "test:latest" },
            { name: "test:cloud" },
            { name: "alias", remote_model: "remote" },
            { name: "embedding", capabilities: ["embedding"] },
          ],
        ],
        [cloud + "/api/tags", [{ name: "test", capabilities: ["completion", "vision"] }]],
      ]);
      const client = HttpClient.make((request, url) => {
        const models = catalogs.get(url.href);
        return models
          ? Effect.succeed(HttpClientResponse.fromWeb(request, Response.json({ models })))
          : Effect.die("Unexpected catalog endpoint");
      });
      const catalog = yield* ollamaCatalog(local + "/", true, client);
      expect(catalog.models.map(({ slug, subProvider }) => [slug, subProvider])).toEqual([
        ["ollama-local/test:latest", "Local"],
        ["ollama-relay/test:cloud", "Cloud"],
        ["ollama-relay/alias", "Cloud"],
        ["ollama-cloud/test", "Cloud"],
      ]);
      expect(catalog.providers).toMatchObject({
        "ollama-local": { baseUrl: local + "/v1", apiKey: "ollama" },
        "ollama-relay": { baseUrl: local + "/v1", apiKey: "ollama" },
        "ollama-cloud": {
          baseUrl: cloud + "/v1",
          apiKey: "$FIDARYN_OLLAMA_CLOUD_KEY",
          models: [{ id: "test", input: ["text", "image"] }],
        },
      });
      expect((yield* ollamaCatalog(local, false, client)).providers).not.toHaveProperty(
        "ollama-cloud",
      );
      expect(Object.keys((yield* ollamaCatalog(cloud, true, client)).providers)).toEqual([
        "ollama-cloud",
      ]);
    }),
  );
});

describe("Ollama balance", () => {
  const checkedAt = "2026-12-02T12:00:00.000Z";
  const until = "2026-12-30T00:00:00Z";
  it("reports included usage and purchased credits independently", () => {
    const decode = Schema.decodeUnknownSync(Balance);
    const balance = ollamaBalance(
      decode({
        included: { balance_usd: 12, allowance_usd: 20, period: { until } },
        purchased: { balance_usd: 5 },
      }),
      checkedAt,
    );
    expect(balance.windows).toMatchObject([
      { label: "Monthly", usedPercent: 40, resetsAt: until, providerIds: ["ollama-cloud"] },
    ]);
    expect(balance.purchasedBalanceUsd).toBe(5);
    expect(ollamaBalance(decode({ purchased: { balance_usd: 5 } }), checkedAt)).toEqual({
      checkedAt,
      windows: [],
      purchasedBalanceUsd: 5,
    });
    expect(
      ollamaBalance(
        decode({
          included: { balance_usd: 0, allowance_usd: 0, period: { until } },
          purchased: { balance_usd: 0 },
        }),
        checkedAt,
      ),
    ).toEqual({ checkedAt, windows: [] });
    expect(() => decode({ included: { allowance_usd: "unknown" } })).toThrow();
  });
  it("stores the cloud credential in a secret slot", () => {
    expect(secretSettingsFields(OllamaSettings)).toContain("apiKey");
  });
});

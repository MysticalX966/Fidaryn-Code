import { type LeaderboardUsageRow, LeaderboardUsageUpload } from "@fidaryn/contracts";
import * as HostProcess from "@fidaryn/shared/HostProcess";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as TestClock from "effect/testing/TestClock";
import { HttpClient, HttpClientResponse } from "effect/http";

import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as ManagedPolicy from "../policy/ManagedPolicy.ts";
import { ProviderInstanceRegistry } from "../provider/ProviderInstanceRegistry.ts";
import { UsageService } from "../usage/UsageService.ts";
import { parseRateTable } from "../usage/usagePricing.ts";
import { makeWithLedger } from "./LeaderboardService.ts";

const start = Date.parse("2026-12-03T10:00:00Z");
const rates = parseRateTable({
  "claude-opus-5-5": {
    input_cost_per_token: 0.000005,
    output_cost_per_token: 0.000025,
    cache_read_input_token_cost: 0.0000005,
    cache_creation_input_token_cost: 0.00000625,
  },
  "claude-haiku-4-5": { input_cost_per_token: 0.000001, output_cost_per_token: 0.000005 },
});
const previous = {
  date: "2026-12-02",
  driver: "claudeAgent",
  instanceId: "fixture-claude",
  model: "claude-opus-5-5",
  usage: {
    usageStatus: "complete" as const,
    usageScope: "main_agent" as const,
    inputTokens: 25,
    outputTokens: 9,
    hasSubagents: false,
  },
};
const today = {
  ...previous,
  date: "2026-12-03",
  model: "/home/private/project/internal-model",
  prompt: "do not upload me",
  machine: "internal-machine",
  filePath: "C:/private/source.ts",
  exactTimestamp: "2026-12-03T10:23:42Z",
  usage: {
    ...previous.usage,
    reasoningTokens: 1,
    models: ["claude-opus-5-5"],
    byModel: [
      {
        model: "claude-opus-5-5",
        inputTokens: 25,
        outputTokens: 9,
        cachedInputTokens: 5,
        cacheCreationTokens: 2,
      },
      {
        model: "claude-haiku-4-5",
        inputTokens: 10,
        outputTokens: 4,
        cachedInputTokens: 1,
        cacheCreationTokens: 0,
      },
      {
        model: "/home/private/project/internal-model",
        inputTokens: 3,
        outputTokens: 4,
        cachedInputTokens: 0,
        cacheCreationTokens: 0,
      },
    ],
  },
};
const profile = {
  handle: "fixture",
  profile_url: "http://localhost:4490/u/fixture",
  visibility: "private",
  show_cost: false,
  season: { id: "2026-12", rank: 7, division: "silver", movement: 2 },
  streak_days: 4,
  last_upload_at: null,
  team: null,
};

const buildFixture = (options?: {
  readonly doNotTrack?: boolean;
  readonly disabledByPolicy?: boolean;
}) =>
  Effect.gen(function* () {
    const calls: string[] = [];
    const uploads: Array<ReadonlyArray<LeaderboardUsageRow>> = [];
    const rawUploads: Array<string> = [];
    const stored = new Map<string, Uint8Array>();
    let polls = 0;
    const decodeUpload = Schema.decodeUnknownEffect(Schema.fromJsonString(LeaderboardUsageUpload));
    const http = HttpClient.make((request) =>
      Effect.gen(function* () {
        const path = new URL(request.url).pathname;
        const route = `${request.method} ${path}`;
        calls.push(route);
        const reply = (status: number, body?: unknown) =>
          HttpClientResponse.fromWeb(
            request,
            new Response(body === undefined ? null : JSON.stringify(body), { status }),
          );
        if (route === "POST /api/v1/device/start")
          return reply(200, {
            device_code: "opaque",
            user_code: "AAAA-BBBB",
            verification_url: "http://localhost:4490/link?code=AAAA-BBBB",
            expires_in: 900,
            interval: 1,
          });
        if (route === "POST /api/v1/device/poll") {
          polls += 1;
          return polls === 1
            ? reply(428, { status: "pending" })
            : reply(200, {
                upload_token: "fcl_fixture",
                handle: profile.handle,
                profile_url: profile.profile_url,
              });
        }
        expect(request.headers.authorization).toBe("Bearer fcl_fixture");
        if (route === "POST /api/v1/usage" && request.body._tag === "Uint8Array") {
          const raw = new TextDecoder().decode(request.body.body);
          rawUploads.push(raw);
          const payload = yield* decodeUpload(raw).pipe(Effect.orDie);
          uploads.push(payload.days);
          return reply(200, { accepted: payload.days.length });
        }
        if (route === "GET /api/v1/me") return reply(200, profile);
        if (route === "DELETE /api/v1/me/data") return reply(204);
        return reply(404);
      }),
    );
    const deps = Layer.mergeAll(
      Layer.succeed(HttpClient.HttpClient, http),
      Layer.succeed(HostProcess.Environment, {
        FIDARYN_LEADERBOARD_URL: "http://localhost:4490",
        DO_NOT_TRACK: options?.doNotTrack ? "1" : undefined,
      }),
      Layer.mock(ServerSecretStore.ServerSecretStore)({
        get: (name) => Effect.sync(() => Option.fromNullishOr(stored.get(name))),
        set: (name, value) =>
          Effect.sync(() => {
            stored.set(name, value);
          }),
        remove: (name) =>
          Effect.sync(() => {
            stored.delete(name);
          }),
      }),
      Layer.mock(UsageService)({ getCachedRates: Effect.succeed(rates) }),
      Layer.mock(ProviderInstanceRegistry)({ listInstances: Effect.succeed([]) }),
      ManagedPolicy.layerTest(
        options?.disabledByPolicy
          ? { schemaVersion: 1, organization: "Fixture", limits: { leaderboard: false } }
          : undefined,
      ),
    );
    const service = yield* makeWithLedger({
      read: (from, to) =>
        Effect.succeed([previous, today].filter((row) => row.date >= from && row.date <= to)),
      oldest: () => Effect.succeed(previous.date),
    }).pipe(Effect.provide(deps));
    return { service, calls, uploads, rawUploads, stored };
  });

describe("Code League host service", () => {
  it.effect(
    "links without uploading, respects the UTC history choice, filters the payload, and clears the token on delete",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(start);
        const { service, calls, uploads, rawUploads, stored } = yield* buildFixture();
        expect(yield* service.status()).toMatchObject({
          connection: "disconnected",
          enabled: false,
        });
        expect(yield* service.connect).toMatchObject({ userCode: "AAAA-BBBB" });
        yield* TestClock.adjust("1 second");
        expect(yield* service.status()).toMatchObject({ connection: "pending", enabled: false });
        yield* TestClock.adjust("1 second");
        expect(yield* service.status(true)).toMatchObject({
          connection: "connected",
          enabled: false,
          historyFrom: "2026-12-02",
          historyDays: 2,
        });
        expect(uploads).toHaveLength(0);

        yield* service.enable(false);
        yield* service.uploadNow;
        expect(uploads).toHaveLength(1);
        expect(uploads[0]?.map(({ date }) => date)).toEqual([today.date, today.date, today.date]);
        expect(uploads[0]?.find(({ model }) => model === "claude-opus-5-5")).toMatchObject({
          provider: "claude",
          input_tokens: 18,
          output_tokens: 9,
          cache_read_tokens: 5,
          cache_write_tokens: 2,
          reasoning_tokens: 1,
          turns: 1,
        });
        expect(uploads[0]?.find(({ model }) => model === "other")).toMatchObject({
          input_tokens: 3,
          output_tokens: 4,
          est_cost_usd: null,
        });
        expect(Object.keys(JSON.parse(rawUploads[0]!).days[0]).sort()).toEqual([
          "cache_read_tokens",
          "cache_write_tokens",
          "cost_kind",
          "date",
          "est_cost_usd",
          "input_tokens",
          "model",
          "output_tokens",
          "provider",
          "reasoning_tokens",
          "turns",
        ]);
        expect(rawUploads[0]).not.toMatch(/do not upload me|internal-machine|private|10:23:42/);
        yield* service.pause;
        yield* service.uploadNow;
        expect(uploads).toHaveLength(1);
        yield* service.deleteAll;
        expect(calls.at(-1)).toBe("DELETE /api/v1/me/data");
        expect(stored.size).toBe(0);
        expect(yield* service.status()).toMatchObject({ connection: "deleted", enabled: false });
      }),
  );

  it.effect("disables Code League when tracking is turned off by the host or managed policy", () =>
    Effect.gen(function* () {
      for (const options of [{ doNotTrack: true }, { disabledByPolicy: true }]) {
        const { service, calls } = yield* buildFixture(options);
        expect((yield* service.status()).blockedBy).toBe(
          options.doNotTrack ? "do-not-track" : "policy",
        );
        expect((yield* Effect.exit(service.connect))._tag).toBe("Failure");
        yield* service.uploadNow;
        expect(calls).toEqual([]);
      }
    }),
  );
});

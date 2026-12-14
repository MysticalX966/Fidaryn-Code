import {
  LEADERBOARD_PROVIDERS,
  TurnTokenUsage,
  type LeaderboardUsageRow,
} from "@fidaryn/contracts";
import * as Effect from "effect/Effect";
import * as DateTime from "effect/DateTime";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";

import { priceUsage, type RateTable } from "../usage/usagePricing.ts";

const DAY_MS = 86_400_000;

export function utcDay(now: number, daysAgo = 0): string {
  return DateTime.formatIsoDate(DateTime.makeUnsafe(now - daysAgo * DAY_MS));
}

interface LedgerEntry {
  readonly date: string;
  readonly driver: string;
  readonly instanceId?: string;
  readonly model: string | null;
  readonly authKind?: LeaderboardUsageRow["cost_kind"];
  readonly usage: TurnTokenUsage;
}

function providerId(driver: string): LeaderboardUsageRow["provider"] {
  if (driver === "claudeAgent" || driver === "claude-agent") return "claude";
  if (driver === "grokBuild" || driver === "grok-build") return "grok";
  return LEADERBOARD_PROVIDERS.find((provider) => provider === driver) ?? "other";
}

export function aggregateLeagueUsage(
  entries: ReadonlyArray<LedgerEntry>,
  rates: RateTable,
  publicModel: (model: string) => string = (model) => (rates.has(model) ? model : "other"),
) {
  const rows = new Map<string, LeaderboardUsageRow>();
  for (const { date, driver, authKind, model: requestedModel, usage } of entries) {
    if (usage.localCommand || usage.usageStatus === "unavailable") continue;
    const provider = providerId(driver);
    const rootModel = usage.models?.length
      ? usage.models.length === 1
        ? usage.models[0]
        : null
      : requestedModel;
    const detail = usage.byModel?.length
      ? usage.byModel
      : [
          {
            model: rootModel ?? "",
            inputTokens: usage.inputTokens ?? 0,
            outputTokens: usage.outputTokens ?? 0,
            cachedInputTokens: usage.cachedInputTokens ?? 0,
            cacheCreationTokens: usage.cacheCreationTokens ?? 0,
          },
        ];
    const seenThisTurn = new Set<string>();
    for (const item of detail) {
      const model = item.model ? publicModel(item.model) : "other";
      const outputTokens = item.outputTokens;
      const cacheRead = item.cachedInputTokens;
      const cacheWrite = item.cacheCreationTokens;
      const inputTokens = Math.max(0, item.inputTokens - cacheRead - cacheWrite);
      const reasoning = item.model === (rootModel ?? "") ? (usage.reasoningTokens ?? 0) : 0;
      const cost_kind = provider === "ollama" ? "local" : (authKind ?? "unknown");
      const cost =
        !rates.has(model) || cost_kind === "local"
          ? null
          : priceUsage(rates, {
              model,
              speed: "standard",
              reportedCostUsd: null,
              totals: {
                outputTokens,
                cachedInputTokens: cacheRead,
                cacheCreationTokens: cacheWrite,
                uncachedInputTokens: inputTokens,
                reasoningTokens: reasoning,
              },
            }).costUsd;
      const key = JSON.stringify([date, provider, model]);
      const prior = rows.get(key);
      rows.set(key, {
        date,
        provider,
        model,
        input_tokens: (prior?.input_tokens ?? 0) + inputTokens,
        output_tokens: (prior?.output_tokens ?? 0) + outputTokens,
        cache_read_tokens: (prior?.cache_read_tokens ?? 0) + cacheRead,
        cache_write_tokens: (prior?.cache_write_tokens ?? 0) + cacheWrite,
        reasoning_tokens: (prior?.reasoning_tokens ?? 0) + reasoning,
        turns: (prior?.turns ?? 0) + (seenThisTurn.has(model) ? 0 : 1),
        est_cost_usd:
          cost === null || prior?.est_cost_usd === null ? null : (prior?.est_cost_usd ?? 0) + cost,
        cost_kind: prior && prior.cost_kind !== cost_kind ? "unknown" : cost_kind,
      });
      seenThisTurn.add(model);
    }
  }
  return [...rows.values()].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.provider.localeCompare(b.provider) ||
      a.model.localeCompare(b.model),
  );
}

const decodeTurnUsage = Schema.decodeUnknownOption(Schema.fromJsonString(TurnTokenUsage));

export const makeLeagueLedger = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const read = Effect.fn("LeaderboardService.readUsage")(function* (from: string, to: string) {
    const records = yield* sql<{
      date: string;
      driver: string;
      instanceId: string;
      model: string | null;
      usage: string;
    }>`
      SELECT date(COALESCE(turn.started_at, turn.completed_at)) AS date,
             provider.driver, provider.provider_instance_id AS "instanceId",
             json_extract(turn.payload_json, '$.model') AS model,
             json_extract(turn.payload_json, '$.turnTokenUsage') AS usage
      FROM orchestration_v2_projection_provider_turns AS turn
      JOIN orchestration_v2_projection_provider_threads AS provider
        ON provider.provider_thread_id = turn.provider_thread_id
      WHERE date(COALESCE(turn.started_at, turn.completed_at)) BETWEEN ${from} AND ${to}
        AND json_type(turn.payload_json, '$.turnTokenUsage') = 'object'
        AND turn.status IN ('completed', 'failed', 'interrupted', 'cancelled')
    `;
    return records.flatMap(({ usage: raw, ...record }) => {
      const usage = decodeTurnUsage(raw);
      return usage._tag === "Some" ? [{ ...record, usage: usage.value }] : [];
    });
  });
  const oldest = Effect.fn("LeaderboardService.oldestUsage")(function* (from: string, to: string) {
    const rows = yield* sql<{ date: string | null }>`
      SELECT min(date(COALESCE(started_at, completed_at))) AS date
      FROM orchestration_v2_projection_provider_turns
      WHERE date(COALESCE(started_at, completed_at)) BETWEEN ${from} AND ${to}
        AND json_type(payload_json, '$.turnTokenUsage') = 'object'
        AND COALESCE(json_extract(payload_json, '$.turnTokenUsage.localCommand'), 0) = 0
        AND json_extract(payload_json, '$.turnTokenUsage.usageStatus') != 'unavailable'
        AND status IN ('completed', 'failed', 'interrupted', 'cancelled')
    `;
    return rows[0]?.date ?? null;
  });
  return { read, oldest };
});

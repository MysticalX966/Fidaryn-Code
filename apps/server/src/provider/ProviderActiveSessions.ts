import type { ProviderDataFolderActiveSession, ProviderInstanceId } from "@fidaryn/contracts";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as ProjectionStore from "../orchestration-v2/ProjectionStore.ts";

const LIVE_STATUSES: ReadonlySet<string> = new Set([
  "queued",
  "preparing",
  "starting",
  "running",
  "waiting",
]);

/** Sessions of one provider instance that hold its data folder open. */
export class ProviderActiveSessions extends Context.Service<
  ProviderActiveSessions,
  {
    readonly list: (
      instanceId: ProviderInstanceId,
    ) => Effect.Effect<
      ReadonlyArray<ProviderDataFolderActiveSession>,
      ProjectionStore.ProjectionStoreV2Error
    >;
  }
>()("fidaryn/provider/ProviderActiveSessions") {}

const make = Effect.gen(function* () {
  const projections = yield* ProjectionStore.ProjectionStoreV2;

  const list: ProviderActiveSessions["Service"]["list"] = Effect.fn("ProviderActiveSessions.list")(
    function* (instanceId) {
      const snapshot = yield* projections.getShellSnapshot();
      return snapshot.threads.flatMap((thread) => {
        if (thread.providerInstanceId !== instanceId || thread.deletedAt !== null) return [];
        const waiting = thread.pendingRuntimeRequest !== null || thread.status === "waiting";
        if (!waiting && !LIVE_STATUSES.has(thread.status)) return [];
        const startedAt = thread.activityRunStartedAt ?? thread.latestRunStartedAt ?? null;
        return [
          {
            threadId: thread.id,
            title: thread.title,
            status: waiting ? ("waiting" as const) : ("running" as const),
            startedAt: startedAt === null ? null : DateTime.formatIso(startedAt),
          },
        ];
      });
    },
  );

  return ProviderActiveSessions.of({ list });
});

export const layer = Layer.effect(ProviderActiveSessions, make);

import type { ProviderInstanceId } from "@fidaryn/contracts";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";

/** Holds provider instances still while their data folder moves. */
export class ProviderDataFolderGate extends Context.Service<
  ProviderDataFolderGate,
  {
    readonly isBlocked: (instanceId: ProviderInstanceId) => Effect.Effect<boolean>;
    /** True when this call took the block; false when the instance was already blocked. */
    readonly block: (instanceId: ProviderInstanceId) => Effect.Effect<boolean>;
    readonly unblock: (instanceId: ProviderInstanceId) => Effect.Effect<void>;
  }
>()("fidaryn/provider/ProviderDataFolderGate") {}

const make = Effect.gen(function* () {
  const blocked = yield* Ref.make<ReadonlySet<ProviderInstanceId>>(new Set());

  const isBlocked: ProviderDataFolderGate["Service"]["isBlocked"] = (instanceId) =>
    Ref.get(blocked).pipe(Effect.map((current) => current.has(instanceId)));

  const block: ProviderDataFolderGate["Service"]["block"] = (instanceId) =>
    Ref.modify(blocked, (current) => {
      if (current.has(instanceId)) return [false, current] as const;
      const next = new Set(current);
      next.add(instanceId);
      return [true, next] as const;
    });

  const unblock: ProviderDataFolderGate["Service"]["unblock"] = (instanceId) =>
    Ref.update(blocked, (current) => {
      if (!current.has(instanceId)) return current;
      const next = new Set(current);
      next.delete(instanceId);
      return next;
    });

  return ProviderDataFolderGate.of({ isBlocked, block, unblock });
});

export const layer = Layer.effect(ProviderDataFolderGate, make);

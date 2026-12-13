import type {
  EnvironmentId,
  ProviderDataFolderMigrateInput,
  ProviderDataFolderMigrationEvent,
} from "@fidaryn/contracts";
import { WS_METHODS } from "@fidaryn/contracts";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import type { Atom } from "effect/reactivity";

import * as EnvironmentRegistry from "../connection/registry.ts";
import { runStreamGuarded, RpcPermissionGuard } from "../rpc/client.ts";
import * as Persistence from "../platform/persistence.ts";
import { createCommandPermissions } from "./commandPermissions.ts";
import { createRuntimeCommand, runStreamInEnvironment } from "./runtime.ts";

export interface ProviderDataFolderMigrateCommandInput extends ProviderDataFolderMigrateInput {
  readonly environmentId: EnvironmentId;
  readonly onProgress?: (event: ProviderDataFolderMigrationEvent) => void;
}

/** A stream command: progress reaches `onProgress`, the completed event resolves the run. */
export function createProviderDataFolderMigrateCommand<R, E>(
  runtime: Atom.AtomRuntime<
    EnvironmentRegistry.EnvironmentRegistry | Persistence.EnvironmentCacheStore | R,
    E
  >,
) {
  return createRuntimeCommand<
    R | Persistence.EnvironmentCacheStore | EnvironmentRegistry.EnvironmentRegistry,
    E,
    ProviderDataFolderMigrateCommandInput,
    ProviderDataFolderMigrationEvent,
    unknown
  >(runtime, {
    label: "environment-data:provider-data-folder:migrate",
    execute: (input, registry) => {
      const { environmentId, onProgress, ...rpcInput } = input;
      let completed: ProviderDataFolderMigrationEvent | undefined;
      return runStreamInEnvironment(
        environmentId,
        runStreamGuarded(WS_METHODS.providerDataFolderMigrate, rpcInput),
      ).pipe(
        Stream.runForEach((event) =>
          Effect.sync(() => {
            onProgress?.(event);
            if (event.type === "completed") completed = event;
          }),
        ),
        Effect.provideService(RpcPermissionGuard, {
          authorize: (id, method, payload) =>
            createCommandPermissions(runtime, method).authorize(registry, id, payload),
        }),
        Effect.flatMap(() =>
          completed === undefined
            ? Effect.die("The data folder copy ended without completing.")
            : Effect.succeed(completed),
        ),
      );
    },
  });
}

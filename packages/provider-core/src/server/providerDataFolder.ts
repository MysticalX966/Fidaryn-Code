import type { ResolvedProviderInstanceEnvironment } from "@fidaryn/contracts";
import { ProviderInstanceEnvironmentVariableName } from "@fidaryn/contracts";
import * as HostProcess from "@fidaryn/shared/HostProcess";
import * as Effect from "effect/Effect";

import { expandHomePath } from "./pathExpansion.ts";

/**
 * A configured data folder wins over an instance variable of the same name, so the settings
 * field stays authoritative after a move. Every name receives the same resolved folder.
 */
export const withProviderDataFolderEnvironment = Effect.fn("ProviderDataFolder.withEnvironment")(
  function* (
    environment: ResolvedProviderInstanceEnvironment | undefined,
    homePath: string,
    names: ReadonlyArray<string>,
  ) {
    const trimmed = homePath.trim();
    if (trimmed.length === 0) return environment ?? [];
    const home = yield* HostProcess.HomeDirectory;
    const folder = expandHomePath(trimmed, home);
    const replaced = new Set(names);
    return [
      ...(environment ?? []).filter((variable) => !replaced.has(variable.name)),
      ...names.map((name) => ({
        name: ProviderInstanceEnvironmentVariableName.make(name),
        value: folder,
        sensitive: false,
      })),
    ] satisfies ResolvedProviderInstanceEnvironment;
  },
);

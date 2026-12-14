// @effect-diagnostics nodeBuiltinImport:off -- statfs reports the target drive's free bytes; Effect has no disk-space API.
import * as NodeFSP from "node:fs/promises";

import {
  ProviderDataFolderMigrationError,
  type ProviderDataFolderInspectInput,
  type ProviderDataFolderInspectResult,
  type ProviderDataFolderMigrateInput,
  type ProviderDataFolderMigrationEvent,
  type ProviderInstanceConfig,
  isProviderDataFolderMigrationError,
} from "@fidaryn/contracts";
import { expandHomePath } from "@fidaryn/provider-core/server/pathExpansion";
import * as HostProcess from "@fidaryn/shared/HostProcess";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";

import * as ServerSettings from "../serverSettings.ts";
import * as ProviderActiveSessions from "./ProviderActiveSessions.ts";
import * as ProviderDataFolderGate from "./ProviderDataFolderGate.ts";
import * as ProviderInstanceRegistry from "./ProviderInstanceRegistry.ts";

export interface ProviderDataFolderMigrationShape {
  readonly inspect: (
    input: ProviderDataFolderInspectInput,
  ) => Effect.Effect<ProviderDataFolderInspectResult, ProviderDataFolderMigrationError>;
  readonly migrate: (
    input: ProviderDataFolderMigrateInput,
  ) => Stream.Stream<ProviderDataFolderMigrationEvent, ProviderDataFolderMigrationError>;
}

export class ProviderDataFolderMigration extends Context.Service<
  ProviderDataFolderMigration,
  ProviderDataFolderMigrationShape
>()("fidaryn/provider/ProviderDataFolderMigration") {}

const PROGRESS_INTERVAL_FILES = 25;
/** Entries (files, folders, links) inspect reads before it reports a lower bound. */
export const INSPECT_ENTRY_LIMIT = 2_000;

const migrationError = (
  input: { readonly instanceId: ProviderDataFolderInspectInput["instanceId"] },
  reason: ProviderDataFolderMigrationError["reason"],
  options?: {
    readonly copiedFiles?: number | undefined;
    readonly copiedPaths?: ReadonlyArray<string> | undefined;
    readonly cause?: unknown;
  },
) =>
  new ProviderDataFolderMigrationError({
    instanceId: input.instanceId,
    reason,
    ...(options?.copiedFiles === undefined ? {} : { copiedFiles: options.copiedFiles }),
    ...(options?.copiedPaths === undefined ? {} : { copiedPaths: options.copiedPaths }),
    ...(options?.cause === undefined ? {} : { cause: options.cause }),
  });

const make = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const serverSettings = yield* ServerSettings.ServerSettingsService;
  const providerInstances = yield* ProviderInstanceRegistry.ProviderInstanceRegistry;
  const activeSessions = yield* ProviderActiveSessions.ProviderActiveSessions;
  const gate = yield* ProviderDataFolderGate.ProviderDataFolderGate;

  const resolveFolder = Effect.fn("ProviderDataFolderMigration.resolveFolder")(function* (
    input: ProviderDataFolderInspectInput | ProviderDataFolderMigrateInput,
  ) {
    const home = yield* HostProcess.HomeDirectory;
    const fromPath = expandHomePath(input.fromPath.trim(), home);
    const toPath = expandHomePath(input.toPath.trim(), home);
    const contains = (parent: string, child: string) => {
      const relative = path.relative(parent, child);
      return !relative.startsWith("..") && !path.isAbsolute(relative);
    };
    const isRootOrHome = (folder: string) =>
      path.resolve(folder) === path.parse(path.resolve(folder)).root ||
      contains(path.resolve(folder), path.resolve(home));
    // Overwrite and deleteOld remove folders recursively, so nested, root or home paths are refused.
    if (
      fromPath.length === 0 ||
      toPath.length === 0 ||
      !path.isAbsolute(fromPath) ||
      !path.isAbsolute(toPath) ||
      contains(path.resolve(fromPath), path.resolve(toPath)) ||
      contains(path.resolve(toPath), path.resolve(fromPath)) ||
      isRootOrHome(fromPath) ||
      isRootOrHome(toPath)
    ) {
      return yield* migrationError(input, "invalidFolder");
    }
    return { fromPath, toPath };
  });

  type TreeSize = {
    readonly files: number;
    readonly bytes: number;
    readonly entries: number;
    readonly limited: boolean;
  };
  // The move dialog waits for inspect, so a large folder is counted only up to a bounded slice.
  const countTree: (
    root: string,
    limit?: number,
    relative?: string,
  ) => Effect.Effect<TreeSize, PlatformError.PlatformError> = Effect.fn(
    "ProviderDataFolderMigration.countTree",
  )(function* (root, limit = Number.POSITIVE_INFINITY, relative = "") {
    const entries = yield* fileSystem.readDirectoryEntries(path.join(root, relative));
    let files = 0;
    let bytes = 0;
    let counted = 0;
    let limited = false;
    for (const entry of entries) {
      if (counted >= limit) {
        limited = true;
        break;
      }
      counted += 1;
      const child = relative.length === 0 ? entry.name : path.join(relative, entry.name);
      if (entry.type === "Directory") {
        const nested = yield* countTree(root, limit - counted, child);
        files += nested.files;
        bytes += nested.bytes;
        counted += nested.entries;
        if (nested.limited) {
          limited = true;
          break;
        }
      } else if (entry.type === "File") {
        const info = yield* fileSystem.stat(path.join(root, child));
        files += 1;
        bytes += Number(info.size);
      } else if (entry.type === "SymbolicLink") {
        files += 1;
      }
    }
    return { files, bytes, entries: counted, limited };
  });

  const freeBytesAt = Effect.fn("ProviderDataFolderMigration.freeBytesAt")(function* (
    candidate: string,
  ) {
    let current = candidate;
    while (!(yield* fileSystem.exists(current))) {
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
    return yield* Effect.promise(async () => {
      try {
        const stats = await NodeFSP.statfs(current);
        return Number(stats.bavail * stats.bsize);
      } catch {
        return null;
      }
    });
  });

  const inspect: ProviderDataFolderMigrationShape["inspect"] = Effect.fn(
    "ProviderDataFolderMigration.inspect",
  )(function* (input) {
    return yield* Effect.gen(function* () {
      const settings = yield* serverSettings.getSettings;
      const stored = settings.providerInstances?.[input.instanceId];
      const instance = yield* providerInstances.getInstance(input.instanceId);
      if (stored === undefined && instance === undefined) {
        return yield* migrationError(input, "instanceNotFound");
      }
      const { fromPath, toPath } = yield* resolveFolder(input);
      const sourceExists = yield* fileSystem.exists(fromPath);
      const source = sourceExists
        ? yield* countTree(fromPath, INSPECT_ENTRY_LIMIT).pipe(
            Effect.mapError((cause) => migrationError(input, "invalidFolder", { cause })),
          )
        : { files: 0, bytes: 0, entries: 0, limited: false };
      const targetEntryCount = (yield* fileSystem.exists(toPath))
        ? (yield* fileSystem.readDirectoryEntries(toPath)).length
        : 0;
      const targetFreeBytes = yield* freeBytesAt(toPath);
      const sessions = yield* activeSessions
        .list(input.instanceId)
        .pipe(Effect.mapError((cause) => migrationError(input, "invalidFolder", { cause })));
      return {
        fromPath,
        toPath,
        sourceExists,
        sourceFileCount: source.files,
        sourceByteCount: source.bytes,
        sourceCountLimited: source.limited,
        targetEntryCount,
        targetFreeBytes,
        activeSessions: sessions,
      };
    }).pipe(
      Effect.mapError((error) =>
        isProviderDataFolderMigrationError(error)
          ? error
          : migrationError(input, "invalidFolder", { cause: error }),
      ),
    );
  });

  const copyTree: (
    root: string,
    target: string,
    onExisting: "merge" | "overwrite",
    progress: (file: string, bytes: number) => Effect.Effect<void>,
    relative?: string,
  ) => Effect.Effect<void, PlatformError.PlatformError> = Effect.fn(
    "ProviderDataFolderMigration.copyTree",
  )(function* (root, target, onExisting, progress, relative = "") {
    const entries = yield* fileSystem.readDirectoryEntries(path.join(root, relative));
    for (const entry of entries) {
      const child = relative.length === 0 ? entry.name : path.join(relative, entry.name);
      const sourcePath = path.join(root, child);
      const targetPath = path.join(target, child);
      if (entry.type === "Directory") {
        yield* fileSystem.makeDirectory(targetPath, { recursive: true });
        yield* copyTree(root, target, onExisting, progress, child);
        continue;
      }
      if (onExisting === "merge" && (yield* fileSystem.exists(targetPath))) {
        const info = entry.type === "File" ? yield* fileSystem.stat(sourcePath) : undefined;
        yield* progress(child, info === undefined ? 0 : Number(info.size));
        continue;
      }
      yield* fileSystem.makeDirectory(path.dirname(targetPath), { recursive: true });
      if (entry.type === "File") {
        const info = yield* fileSystem.stat(sourcePath);
        yield* fileSystem.copyFile(sourcePath, targetPath);
        yield* progress(child, Number(info.size));
      } else if (entry.type === "SymbolicLink") {
        const link = yield* fileSystem.readLink(sourcePath);
        yield* fileSystem.symlink(link, targetPath);
        yield* progress(child, 0);
      }
    }
  });

  const applyMigratedFolder = Effect.fn("ProviderDataFolderMigration.applyMigratedFolder")(
    function* (
      input: ProviderDataFolderMigrateInput,
      liveConfig: ProviderInstanceConfig,
      toPath: string,
    ) {
      const settings = yield* serverSettings.getSettings;
      const stored = settings.providerInstances?.[input.instanceId];
      const base: ProviderInstanceConfig = stored ?? liveConfig;
      const currentConfig: Record<string, unknown> =
        base.config !== null && typeof base.config === "object"
          ? { ...(base.config as Record<string, unknown>) }
          : {};
      yield* serverSettings.updateProviderInstance({
        operation: "upsert",
        instanceId: input.instanceId,
        instance: {
          ...base,
          config: { ...currentConfig, [input.field]: toPath },
        },
      });
    },
  );

  const migrate: ProviderDataFolderMigrationShape["migrate"] = (input) =>
    Stream.callback<ProviderDataFolderMigrationEvent, ProviderDataFolderMigrationError>((queue) =>
      Effect.gen(function* () {
        const blocked = yield* gate.block(input.instanceId);
        if (!blocked) {
          yield* Queue.fail(queue, migrationError(input, "alreadyMigrating"));
          return yield* Effect.never;
        }

        const run = Effect.gen(function* () {
          const settings = yield* serverSettings.getSettings;
          const stored = settings.providerInstances?.[input.instanceId];
          const instance = yield* providerInstances.getInstance(input.instanceId);
          if (stored === undefined && instance === undefined) {
            return yield* migrationError(input, "instanceNotFound");
          }
          const { fromPath, toPath } = yield* resolveFolder(input);
          const sessions = yield* activeSessions.list(input.instanceId);
          if (sessions.length > 0) {
            return yield* migrationError(input, "activeSessions");
          }

          if (yield* fileSystem.exists(toPath)) {
            if (input.onExisting === "overwrite") {
              yield* fileSystem.remove(toPath, { recursive: true, force: true });
            }
          }
          yield* fileSystem.makeDirectory(toPath, { recursive: true });

          const totals = yield* countTree(fromPath);
          let filesCopied = 0;
          let bytesCopied = 0;
          const copiedPaths: string[] = [];

          yield* copyTree(fromPath, toPath, input.onExisting, (file, bytes) =>
            Effect.gen(function* () {
              filesCopied += 1;
              bytesCopied += bytes;
              copiedPaths.push(file);
              if (filesCopied % PROGRESS_INTERVAL_FILES === 0 || filesCopied === totals.files) {
                yield* Queue.offer(queue, {
                  type: "progress",
                  filesCopied,
                  bytesCopied,
                  totalFiles: totals.files,
                  totalBytes: totals.bytes,
                });
              }
            }),
          ).pipe(
            Effect.mapError((cause) =>
              migrationError(input, "copyFailed", { copiedFiles: filesCopied, copiedPaths, cause }),
            ),
          );

          const instanceConfig =
            providerInstances.getConfig === undefined
              ? undefined
              : yield* providerInstances.getConfig(input.instanceId);
          const driver = stored?.driver ?? instance?.driverKind;
          if (driver === undefined) {
            return yield* migrationError(input, "instanceNotFound");
          }
          yield* applyMigratedFolder(input, instanceConfig ?? stored ?? { driver }, toPath).pipe(
            Effect.mapError((cause) =>
              migrationError(input, "settingUpdateFailed", {
                copiedFiles: filesCopied,
                copiedPaths,
                cause,
              }),
            ),
          );

          let oldPathDeleted = false;
          if (input.deleteOld) {
            oldPathDeleted = yield* fileSystem
              .remove(fromPath, { recursive: true, force: true })
              .pipe(
                Effect.as(true),
                Effect.orElseSucceed(() => false),
              );
          }

          yield* Queue.offer(queue, {
            type: "completed",
            filesCopied,
            bytesCopied,
            oldPathDeleted,
          });
        }).pipe(
          Effect.ensuring(gate.unblock(input.instanceId)),
          Effect.catch((error) =>
            Queue.fail(
              queue,
              isProviderDataFolderMigrationError(error)
                ? error
                : migrationError(input, "copyFailed", { cause: error }),
            ),
          ),
          Effect.ensuring(Queue.end(queue)),
        );

        yield* Effect.forkScoped(run);
        return yield* Effect.never.pipe(Effect.ensuring(gate.unblock(input.instanceId)));
      }),
    );

  return ProviderDataFolderMigration.of({ inspect, migrate });
});

export const layer = Layer.effect(ProviderDataFolderMigration, make);

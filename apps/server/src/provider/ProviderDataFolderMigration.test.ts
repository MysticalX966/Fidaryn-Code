import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, it, assert } from "@effect/vitest";
import {
  ProviderDataFolderField,
  ProviderDriverKind,
  ProviderInstanceId,
  type ProviderDataFolderActiveSession,
  type ProviderDataFolderMigrateInput,
} from "@fidaryn/contracts";
import * as HostProcess from "@fidaryn/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Stream from "effect/Stream";

import * as ServerSettings from "../serverSettings.ts";
import * as ProviderActiveSessions from "./ProviderActiveSessions.ts";
import * as ProviderDataFolderGate from "./ProviderDataFolderGate.ts";
import * as ProviderDataFolderMigration from "./ProviderDataFolderMigration.ts";
import { INSPECT_ENTRY_LIMIT } from "./ProviderDataFolderMigration.ts";
import * as ProviderInstanceRegistry from "./ProviderInstanceRegistry.ts";

const CODEX = ProviderDriverKind.make("codex");
const INSTANCE_ID = ProviderInstanceId.make("codex");
const HOME_FIELD = ProviderDataFolderField.make("homePath");

const activeSessionsLayer = (sessions: ReadonlyArray<ProviderDataFolderActiveSession>) =>
  Layer.succeed(ProviderActiveSessions.ProviderActiveSessions, {
    list: () => Effect.succeed(sessions),
  });

const registryLayer = (homePath: string) =>
  Layer.mock(ProviderInstanceRegistry.ProviderInstanceRegistry)({
    getInstance: () =>
      Effect.succeed({
        instanceId: INSTANCE_ID,
        driverKind: CODEX,
        displayName: undefined,
      } as never),
    getConfig: () =>
      Effect.succeed({
        driver: CODEX,
        config: { homePath },
      }),
  });

const settingsLayer = (homePath: string) =>
  ServerSettings.ServerSettingsService.layerTest({
    providerInstances: {
      [INSTANCE_ID]: { driver: CODEX, config: { homePath } },
    },
  });

const layerFor = (
  homePath: string,
  sessions: ReadonlyArray<ProviderDataFolderActiveSession> = [],
) =>
  ProviderDataFolderMigration.layer.pipe(
    Layer.provideMerge(ProviderDataFolderGate.layer),
    Layer.provideMerge(activeSessionsLayer(sessions)),
    Layer.provideMerge(registryLayer(homePath)),
    Layer.provideMerge(settingsLayer(homePath)),
    Layer.provideMerge(NodeServices.layer),
  );

const setup = Effect.fn("ProviderDataFolderMigration.test.setup")(function* (input: {
  readonly sourceFiles?: Readonly<Record<string, string>>;
  readonly targetFiles?: Readonly<Record<string, string>>;
}) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "fidaryn-data-folder-" });
  const source = path.join(root, "source");
  const target = path.join(root, "target");
  yield* fs.makeDirectory(source, { recursive: true });
  for (const [name, contents] of Object.entries(input.sourceFiles ?? { "a.txt": "hello" })) {
    const file = path.join(source, name);
    yield* fs.makeDirectory(path.dirname(file), { recursive: true });
    yield* fs.writeFileString(file, contents);
  }
  if (input.targetFiles !== undefined) {
    yield* fs.makeDirectory(target, { recursive: true });
    for (const [name, contents] of Object.entries(input.targetFiles)) {
      const file = path.join(target, name);
      yield* fs.makeDirectory(path.dirname(file), { recursive: true });
      yield* fs.writeFileString(file, contents);
    }
  }
  return { fs, path, root, source, target };
});

const migrateInput = (source: string, target: string): ProviderDataFolderMigrateInput => ({
  instanceId: INSTANCE_ID,
  field: HOME_FIELD,
  fromPath: source,
  toPath: target,
  onExisting: "merge",
  deleteOld: false,
});

const readHome = Effect.gen(function* () {
  const settings = yield* ServerSettings.ServerSettingsService;
  const current = yield* settings.getSettings;
  return (current.providerInstances?.[INSTANCE_ID]?.config as { homePath?: string } | undefined)
    ?.homePath;
});

describe("ProviderDataFolderMigration", () => {
  it.effect("inspect reports files, bytes, target entries and free space", () =>
    Effect.gen(function* () {
      const { source, target } = yield* setup({
        sourceFiles: { "a.txt": "hello", "nested/b.txt": "world!" },
        targetFiles: { "keep.txt": "keep" },
      });
      const migration = yield* ProviderDataFolderMigration.ProviderDataFolderMigration;
      const result = yield* migration.inspect({
        instanceId: INSTANCE_ID,
        field: HOME_FIELD,
        fromPath: source,
        toPath: target,
      });
      assert.isTrue(result.sourceExists);
      assert.strictEqual(result.sourceFileCount, 2);
      assert.strictEqual(result.sourceByteCount, 11);
      assert.strictEqual(result.targetEntryCount, 1);
      assert.isAtLeast(result.targetFreeBytes ?? 0, 0);
      assert.lengthOf(result.activeSessions, 0);
    }).pipe(Effect.provide(layerFor("/configured/codex"))),
  );

  it.effect("a source folder larger than the inspection limit reports a partial count", () =>
    Effect.gen(function* () {
      const { fs, path, source, target } = yield* setup({});
      yield* Effect.forEach(
        Array.from({ length: INSPECT_ENTRY_LIMIT + 1 }, (_, index) => index),
        (index) => fs.writeFileString(path.join(source, `many-${index}.txt`), ""),
        { concurrency: 64 },
      );
      const migration = yield* ProviderDataFolderMigration.ProviderDataFolderMigration;
      const result = yield* migration.inspect({
        instanceId: INSTANCE_ID,
        field: HOME_FIELD,
        fromPath: source,
        toPath: target,
      });
      assert.isTrue(result.sourceCountLimited);
      assert.isAtMost(result.sourceFileCount, INSPECT_ENTRY_LIMIT);
      assert.isAbove(result.sourceFileCount, 0);
    }).pipe(Effect.provide(layerFor("/configured/codex"))),
  );

  it.effect("merge keeps existing target files and copies the rest", () =>
    Effect.gen(function* () {
      const { fs, path, source, target } = yield* setup({
        sourceFiles: { "a.txt": "new", "nested/b.txt": "world" },
        targetFiles: { "a.txt": "old", "keep.txt": "keep" },
      });
      const migration = yield* ProviderDataFolderMigration.ProviderDataFolderMigration;
      const events = yield* Stream.runCollect(
        migration.migrate({ ...migrateInput(source, target) }),
      );
      assert.strictEqual(events.at(-1)?.type, "completed");
      assert.strictEqual(yield* fs.readFileString(path.join(target, "a.txt")), "old");
      assert.strictEqual(yield* fs.readFileString(path.join(target, "keep.txt")), "keep");
      assert.strictEqual(yield* fs.readFileString(path.join(target, "nested", "b.txt")), "world");
      assert.strictEqual(yield* readHome, target);
    }).pipe(Effect.provide(layerFor("/configured/codex"))),
  );

  it.effect("overwrite replaces the target contents", () =>
    Effect.gen(function* () {
      const { fs, path, source, target } = yield* setup({
        sourceFiles: { "a.txt": "new" },
        targetFiles: { "a.txt": "old", "stale.txt": "stale" },
      });
      const migration = yield* ProviderDataFolderMigration.ProviderDataFolderMigration;
      yield* Stream.runCollect(
        migration.migrate({ ...migrateInput(source, target), onExisting: "overwrite" }),
      );
      assert.strictEqual(yield* fs.readFileString(path.join(target, "a.txt")), "new");
      assert.isFalse(yield* fs.exists(path.join(target, "stale.txt")));
    }).pipe(Effect.provide(layerFor("/configured/codex"))),
  );

  it.effect("refuses to copy while a session is active and keeps the setting", () =>
    Effect.gen(function* () {
      const { fs, path, source, target } = yield* setup({});
      const migration = yield* ProviderDataFolderMigration.ProviderDataFolderMigration;
      const error = yield* Stream.runCollect(migration.migrate(migrateInput(source, target))).pipe(
        Effect.flip,
      );
      assert.strictEqual(error.reason, "activeSessions");
      assert.strictEqual(yield* readHome, "/configured/codex");
      assert.isFalse(yield* fs.exists(path.join(target, "a.txt")));
    }).pipe(
      Effect.provide(
        layerFor("/configured/codex", [
          {
            threadId: "thread-1" as never,
            title: "Running task",
            status: "running",
            startedAt: null,
          },
        ]),
      ),
    ),
  );

  it.effect("leaves the setting unchanged when the copy fails", () =>
    Effect.gen(function* () {
      const { fs, path, root, source } = yield* setup({});
      const blocked = path.join(root, "blocked");
      yield* fs.writeFileString(blocked, "not a folder");
      const target = path.join(blocked, "target");
      const migration = yield* ProviderDataFolderMigration.ProviderDataFolderMigration;
      const error = yield* Stream.runCollect(migration.migrate(migrateInput(source, target))).pipe(
        Effect.flip,
      );
      assert.strictEqual(error.reason, "copyFailed");
      assert.strictEqual(yield* readHome, "/configured/codex");
    }).pipe(Effect.provide(layerFor("/configured/codex"))),
  );

  it.effect("refuses nested folders and the home folder before touching anything", () =>
    Effect.gen(function* () {
      const { fs, path, source } = yield* setup({});
      const home = yield* HostProcess.HomeDirectory;
      const migration = yield* ProviderDataFolderMigration.ProviderDataFolderMigration;
      for (const [from, to] of [
        [source, path.join(source, "inner")],
        [path.join(source, "inner"), source],
        [source, home],
        [source, path.parse(source).root],
      ] as const) {
        const error = yield* Stream.runCollect(
          migration.migrate({
            ...migrateInput(from, to),
            onExisting: "overwrite",
            deleteOld: true,
          }),
        ).pipe(Effect.flip);
        assert.strictEqual(error.reason, "invalidFolder");
      }
      assert.isTrue(yield* fs.exists(path.join(source, "a.txt")));
      assert.strictEqual(yield* readHome, "/configured/codex");
    }).pipe(Effect.provide(layerFor("/configured/codex"))),
  );

  it.effect("deleteOld removes the old folder after a successful copy", () =>
    Effect.gen(function* () {
      const { fs, source, target } = yield* setup({});
      const migration = yield* ProviderDataFolderMigration.ProviderDataFolderMigration;
      yield* Stream.runCollect(
        migration.migrate({ ...migrateInput(source, target), deleteOld: true }),
      );
      assert.isFalse(yield* fs.exists(source));
      assert.strictEqual(yield* readHome, target);
    }).pipe(Effect.provide(layerFor("/configured/codex"))),
  );
});

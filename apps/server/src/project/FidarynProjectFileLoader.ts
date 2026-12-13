import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import {
  FIDARYN_PROJECT_FILE_NAME,
  LEGACY_PROJECT_FILE_NAME,
  type FidarynProjectFile,
} from "@fidaryn/contracts";
import { FidarynProjectFileFromJson } from "@fidaryn/shared/fidarynProjectFile";

const decodeFidarynProjectFileJson = Schema.decodeEffect(FidarynProjectFileFromJson);

export class FidarynProjectFileLoadError extends Schema.TaggedError<FidarynProjectFileLoadError>()(
  "FidarynProjectFileLoadError",
  {
    operation: Schema.Literals(["read", "decode"]),
    workspaceRoot: Schema.String,
    filePath: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Failed to ${this.operation} ${FIDARYN_PROJECT_FILE_NAME} at ${this.filePath}.`;
  }
}

export class FidarynProjectFileLoader extends Context.Service<
  FidarynProjectFileLoader,
  {
    /** Never fails; missing/unreadable/invalid files return none, with warnings for invalid files. */
    readonly load: (workspaceRoot: string) => Effect.Effect<Option.Option<FidarynProjectFile>>;
  }
>()("fidaryn/project/FidarynProjectFileLoader") {}

const logFidarynProjectFileLoadError = (error: FidarynProjectFileLoadError) =>
  Effect.logWarning(error).pipe(
    Effect.annotateLogs({
      operation: error.operation,
      workspaceRoot: error.workspaceRoot,
      filePath: error.filePath,
      errorTag: error._tag,
    }),
  );

/** @public */
export const make = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const load: FidarynProjectFileLoader["Service"]["load"] = Effect.fn(
    "FidarynProjectFileLoader.load",
  )(function* (workspaceRoot) {
    const read = (filePath: string) =>
      fileSystem.readFileString(filePath).pipe(
        Effect.asSome,
        Effect.catchTags({
          PlatformError: (error) =>
            error.reason._tag === "NotFound"
              ? Effect.succeed(Option.none<string>())
              : logFidarynProjectFileLoadError(
                  new FidarynProjectFileLoadError({
                    operation: "read",
                    workspaceRoot,
                    filePath,
                    cause: error,
                  }),
                ).pipe(Effect.as(Option.none<string>())),
        }),
      );

    let filePath = path.join(workspaceRoot, FIDARYN_PROJECT_FILE_NAME);
    let raw = yield* read(filePath);
    if (Option.isNone(raw)) {
      filePath = path.join(workspaceRoot, LEGACY_PROJECT_FILE_NAME);
      raw = yield* read(filePath);
    }
    if (Option.isNone(raw)) {
      return Option.none<FidarynProjectFile>();
    }
    return yield* decodeFidarynProjectFileJson(raw.value).pipe(
      Effect.asSome,
      Effect.catchTags({
        SchemaError: (error) =>
          logFidarynProjectFileLoadError(
            new FidarynProjectFileLoadError({
              operation: "decode",
              workspaceRoot,
              filePath,
              cause: error,
            }),
          ).pipe(Effect.as(Option.none<FidarynProjectFile>())),
      }),
    );
  });

  return FidarynProjectFileLoader.of({ load });
});

export const layer = Layer.effect(FidarynProjectFileLoader, make);

import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { IsoDateTime, NonNegativeInt, TrimmedString } from "./baseSchemas.ts";
import { ProviderInstanceId } from "./providerInstance.ts";
import { ThreadId } from "./baseSchemas.ts";

export const ProviderDataFolderField = Schema.Literals(["homePath", "shadowHomePath"]);
export type ProviderDataFolderField = typeof ProviderDataFolderField.Type;

export const ProviderDataFolderActiveSession = Schema.Struct({
  threadId: ThreadId,
  title: Schema.String,
  status: Schema.Literals(["running", "waiting"]),
  startedAt: Schema.NullOr(IsoDateTime),
});
export type ProviderDataFolderActiveSession = typeof ProviderDataFolderActiveSession.Type;

export const ProviderDataFolderInspectInput = Schema.Struct({
  instanceId: ProviderInstanceId,
  field: ProviderDataFolderField,
  fromPath: TrimmedString,
  toPath: TrimmedString,
});
export type ProviderDataFolderInspectInput = typeof ProviderDataFolderInspectInput.Type;

export const ProviderDataFolderInspectResult = Schema.Struct({
  /** The expanded source folder the dialog describes. */
  fromPath: Schema.String,
  toPath: Schema.String,
  sourceExists: Schema.Boolean,
  sourceFileCount: NonNegativeInt,
  sourceByteCount: NonNegativeInt,
  /** True when the inspection stopped at its entry limit, so the counts are lower bounds. */
  sourceCountLimited: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))),
  targetEntryCount: NonNegativeInt,
  targetFreeBytes: Schema.NullOr(NonNegativeInt),
  activeSessions: Schema.Array(ProviderDataFolderActiveSession),
});
export type ProviderDataFolderInspectResult = typeof ProviderDataFolderInspectResult.Type;

export const ProviderDataFolderExistingChoice = Schema.Literals(["merge", "overwrite"]);
export type ProviderDataFolderExistingChoice = typeof ProviderDataFolderExistingChoice.Type;

export const ProviderDataFolderMigrateInput = Schema.Struct({
  instanceId: ProviderInstanceId,
  field: ProviderDataFolderField,
  fromPath: TrimmedString,
  toPath: TrimmedString,
  onExisting: ProviderDataFolderExistingChoice,
  deleteOld: Schema.Boolean,
});
export type ProviderDataFolderMigrateInput = typeof ProviderDataFolderMigrateInput.Type;

export const ProviderDataFolderProgress = Schema.Struct({
  type: Schema.Literal("progress"),
  filesCopied: NonNegativeInt,
  bytesCopied: NonNegativeInt,
  totalFiles: NonNegativeInt,
  totalBytes: NonNegativeInt,
});
export type ProviderDataFolderProgress = typeof ProviderDataFolderProgress.Type;

export const ProviderDataFolderMigrated = Schema.Struct({
  type: Schema.Literal("completed"),
  filesCopied: NonNegativeInt,
  bytesCopied: NonNegativeInt,
  oldPathDeleted: Schema.Boolean,
});
export type ProviderDataFolderMigrated = typeof ProviderDataFolderMigrated.Type;

export const ProviderDataFolderMigrationEvent = Schema.Union([
  ProviderDataFolderProgress,
  ProviderDataFolderMigrated,
]);
export type ProviderDataFolderMigrationEvent = typeof ProviderDataFolderMigrationEvent.Type;

export const ProviderDataFolderMigrationReason = Schema.Literals([
  "instanceNotFound",
  "invalidFolder",
  "activeSessions",
  "alreadyMigrating",
  "copyFailed",
  "settingUpdateFailed",
]);
export type ProviderDataFolderMigrationReason = typeof ProviderDataFolderMigrationReason.Type;

export class ProviderDataFolderMigrationError extends Schema.TaggedError<ProviderDataFolderMigrationError>()(
  "ProviderDataFolderMigrationError",
  {
    instanceId: ProviderInstanceId,
    reason: ProviderDataFolderMigrationReason,
    /** Files already written when a copy failed or was interrupted; the old setting stays active. */
    copiedFiles: Schema.optionalKey(NonNegativeInt),
    copiedPaths: Schema.optionalKey(Schema.Array(Schema.String)),
    cause: Schema.optionalKey(Schema.Defect()),
  },
) {
  override get message(): string {
    return `Moving the data folder failed (${this.reason}).`;
  }
}

export const isProviderDataFolderMigrationError = Schema.is(ProviderDataFolderMigrationError);

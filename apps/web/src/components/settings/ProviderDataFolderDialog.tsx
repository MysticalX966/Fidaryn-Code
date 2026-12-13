import {
  type EnvironmentId,
  type ProviderDataFolderField,
  type ProviderDataFolderInspectResult,
  type ProviderDataFolderMigrationEvent,
  type ProviderInstanceId,
} from "@fidaryn/contracts";
import {
  isAtomCommandInterrupted,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@fidaryn/client-runtime/state/runtime";
import { AsyncResult } from "effect/reactivity";
import { useGT } from "gt-react";
import { CheckIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { formatBytes } from "../../lib/formatBytes";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { serverEnvironment } from "../../state/server";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";

type Phase =
  | { readonly type: "confirm" }
  | { readonly type: "existing" }
  | {
      readonly type: "copying";
      readonly filesCopied: number;
      readonly bytesCopied: number;
      readonly totalFiles: number;
      readonly totalBytes: number;
    }
  | { readonly type: "error"; readonly message: string };

export interface ProviderDataFolderDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly environmentId: EnvironmentId;
  readonly instanceId: ProviderInstanceId;
  readonly providerLabel: string;
  readonly field: ProviderDataFolderField;
  readonly inspect: ProviderDataFolderInspectResult;
  readonly onOnlyChangePath: () => void;
  readonly onMigrated: () => void;
}

export function ProviderDataFolderDialog({
  open,
  onOpenChange,
  environmentId,
  instanceId,
  providerLabel,
  field,
  inspect: initialInspect,
  onOnlyChangePath,
  onMigrated,
}: ProviderDataFolderDialogProps) {
  const gt = useGT();
  const [details, setDetails] = useState(initialInspect);
  const [phase, setPhase] = useState<Phase>({ type: "confirm" });
  const [deleteOld, setDeleteOld] = useState(false);
  const [stopping, setStopping] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const inspectFolder = useAtomCommand(serverEnvironment.providerDataFolderInspect, {
    reportFailure: false,
  });
  const stopThread = useAtomCommand(threadEnvironment.interruptTurn, {
    reportFailure: false,
  });

  // A session can start or finish while the dialog is open; the list reflects the host.
  // oxlint-disable-next-line fidaryn/no-unreasoned-state-sync -- keeps the active-session list in step with the host
  useEffect(() => {
    if (!open || phase.type === "copying") return;
    let active = true;
    const refresh = () => {
      void inspectFolder({
        environmentId,
        input: {
          instanceId,
          field,
          fromPath: initialInspect.fromPath,
          toPath: initialInspect.toPath,
        },
      }).then((result) => {
        if (active && AsyncResult.isSuccess(result)) setDetails(result.value);
      });
    };
    const id = setInterval(refresh, 2_000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [
    environmentId,
    field,
    initialInspect.fromPath,
    initialInspect.toPath,
    instanceId,
    open,
    phase.type,
    inspectFolder,
  ]);

  const close = (next: boolean) => {
    if (phase.type === "copying") abortRef.current?.abort();
    onOpenChange(next);
  };

  const start = async (onExisting: "merge" | "overwrite" | undefined) => {
    if (details.targetEntryCount > 0 && onExisting === undefined) {
      setPhase({ type: "existing" });
      return;
    }
    const choice = onExisting ?? "merge";
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase({
      type: "copying",
      filesCopied: 0,
      bytesCopied: 0,
      totalFiles: details.sourceFileCount,
      totalBytes: details.sourceByteCount,
    });
    const result = await runAtomCommand(
      appAtomRegistry,
      serverEnvironment.providerDataFolderMigrate,
      {
        environmentId,
        instanceId,
        field,
        fromPath: details.fromPath,
        toPath: details.toPath,
        onExisting: choice,
        deleteOld,
        onProgress: (event: ProviderDataFolderMigrationEvent) => {
          if (event.type !== "progress") return;
          setPhase({
            type: "copying",
            filesCopied: event.filesCopied,
            bytesCopied: event.bytesCopied,
            totalFiles: event.totalFiles,
            totalBytes: event.totalBytes,
          });
        },
      },
      { signal: controller.signal, reportFailure: false },
    );
    abortRef.current = null;
    if (AsyncResult.isSuccess(result)) {
      onMigrated();
      onOpenChange(false);
      return;
    }
    if (isAtomCommandInterrupted(result)) {
      setPhase({
        type: "error",
        message: gt("Copy canceled. Files already copied remain in the target folder."),
      });
      return;
    }
    const error = squashAtomCommandFailure(result);
    setPhase({
      type: "error",
      message:
        error instanceof Error
          ? error.message
          : gt("The copy failed. The old folder stays active."),
    });
  };

  const activeSessions = details.activeSessions;
  const blocked = activeSessions.length > 0;
  const copyPercent =
    phase.type === "copying" && phase.totalBytes > 0
      ? Math.min(100, Math.round((phase.bytesCopied / phase.totalBytes) * 100))
      : 0;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {phase.type === "copying"
              ? gt("Copying {provider} data…", { provider: providerLabel })
              : phase.type === "existing"
                ? gt("The target folder already has files")
                : gt("Move {provider}'s data folder?", { provider: providerLabel })}
          </DialogTitle>
          <DialogDescription>
            {phase.type === "copying"
              ? gt(
                  "{provider} is locked until the copy finishes. If it fails, the old folder stays active.",
                  { provider: providerLabel },
                )
              : phase.type === "existing"
                ? gt("{path} contains {count} files. What should happen?", {
                    path: details.toPath,
                    count: details.targetEntryCount,
                  })
                : gt(
                    "FIDARYN copies everything from the old folder into the new one and uses the new folder afterwards. The old folder stays as a backup.",
                  )}
          </DialogDescription>
        </DialogHeader>

        {phase.type === "copying" ? (
          <div className="grid gap-2 px-6 pb-2">
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${copyPercent}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {gt("{files} of {totalFiles} files · {bytes} of {totalBytes}", {
                files: phase.filesCopied,
                totalFiles: phase.totalFiles,
                bytes: formatBytes(phase.bytesCopied),
                totalBytes: formatBytes(phase.totalBytes),
              })}
            </p>
          </div>
        ) : phase.type === "existing" ? null : (
          <div className="grid gap-3 px-6 pb-2">
            <code className="rounded-md border border-border/70 bg-muted/40 px-2.5 py-1.5 font-mono text-xs [overflow-wrap:anywhere]">
              {details.fromPath}
            </code>
            <span className="text-xs text-muted-foreground">{gt("↓ copy to")}</span>
            <code className="rounded-md border border-border/70 bg-muted/40 px-2.5 py-1.5 font-mono text-xs [overflow-wrap:anywhere]">
              {details.toPath}
            </code>
            <p className="text-xs text-muted-foreground">
              {details.sourceCountLimited
                ? gt("At least {files} files · {bytes} or more · on the target drive {free} free", {
                    files: details.sourceFileCount,
                    bytes: formatBytes(details.sourceByteCount),
                    free:
                      details.targetFreeBytes === null
                        ? gt("Unknown")
                        : formatBytes(details.targetFreeBytes),
                  })
                : gt("{files} files · {bytes} · on the target drive {free} free", {
                    files: details.sourceFileCount,
                    bytes: formatBytes(details.sourceByteCount),
                    free:
                      details.targetFreeBytes === null
                        ? gt("Unknown")
                        : formatBytes(details.targetFreeBytes),
                  })}
            </p>
            {blocked ? (
              <div className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs">
                <p className="font-medium text-warning">
                  {gt("{count} {provider} sessions are still working. Moving now can lose data.", {
                    count: activeSessions.length,
                    provider: providerLabel,
                  })}
                </p>
                <ul className="mt-1.5 grid gap-1 text-foreground">
                  {activeSessions.map((session) => (
                    <li key={session.threadId}>
                      „{session.title}“ ·{" "}
                      {session.status === "waiting" ? gt("waiting for your answer") : gt("running")}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-muted-foreground">
                  {gt("Wait until they finish, or stop them.")}
                </p>
              </div>
            ) : (
              <p className="flex items-center gap-2 text-xs text-success">
                <CheckIcon className="size-3.5" />
                {gt("No running {provider} session", { provider: providerLabel })}
              </p>
            )}
            {!blocked ? (
              <label className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={deleteOld}
                  onCheckedChange={(checked) => setDeleteOld(checked === true)}
                />
                {gt("Delete the old folder after a successful copy")}
              </label>
            ) : null}
            {phase.type === "error" ? (
              <p className="text-xs text-destructive">{phase.message}</p>
            ) : null}
          </div>
        )}

        <DialogFooter>
          {phase.type === "existing" ? (
            <>
              <Button variant="outline" onClick={() => close(false)}>
                {gt("Cancel")}
              </Button>
              <Button variant="outline" onClick={() => void start("merge")}>
                {gt("Keep existing, add the rest")}
              </Button>
              <Button onClick={() => void start("overwrite")}>{gt("Overwrite")}</Button>
            </>
          ) : phase.type === "copying" ? (
            <Button variant="outline" onClick={() => abortRef.current?.abort()}>
              {gt("Cancel")}
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  onOnlyChangePath();
                  onOpenChange(false);
                }}
              >
                {gt("Only change the path, copy nothing")}
              </Button>
              <Button variant="outline" onClick={() => close(false)}>
                {gt("Cancel")}
              </Button>
              {blocked ? (
                <Button
                  variant="outline"
                  disabled={stopping}
                  onClick={() => {
                    setStopping(true);
                    void Promise.all(
                      activeSessions.map((session) =>
                        stopThread({
                          environmentId,
                          input: { threadId: session.threadId },
                        }),
                      ),
                    ).finally(() => setStopping(false));
                  }}
                >
                  {gt("Stop sessions")}
                </Button>
              ) : (
                <Button
                  onClick={() => void start(details.targetEntryCount > 0 ? undefined : "merge")}
                >
                  {gt("Copy and switch")}
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

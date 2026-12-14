import {
  AuthSettingsWriteScope,
  ENVIRONMENT_NAME_MAX_LENGTH,
  type EnvironmentId,
  type ServerConfig,
} from "@fidaryn/contracts";
import { PencilIcon } from "lucide-react";
import { msg, T, useGT, useMessages } from "gt-react";
import { useId, useState } from "react";

import { m, type MessageResolver } from "../../i18n/messages";
import { useUpdateEnvironmentSettings } from "../../hooks/useSettings";
import { useEnvironmentScope } from "../../state/session";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { MenuItem } from "../ui/menu";

/** Why this session cannot rename the environment, or null when it can. */
function resolveEnvironmentNameLock(
  operateAccess: "granted" | "denied" | "pending",
  resolve: MessageResolver = m,
): string | null {
  return operateAccess === "granted"
    ? null
    : resolve(msg("Your session on this environment cannot change its settings."));
}

export function EnvironmentNameMenuItem({
  environmentId,
  serverConfig,
  onRename,
}: {
  readonly environmentId: EnvironmentId;
  readonly serverConfig: Pick<ServerConfig, "environment"> | null;
  readonly onRename: () => void;
}) {
  const resolve = useMessages();
  const operateAccess = useEnvironmentScope(environmentId, AuthSettingsWriteScope)
    ? "granted"
    : "denied";
  // The menu lives in another popup, so the dialog is opened by the parent and survives its close.
  if (serverConfig?.environment.capabilities.environmentName !== true) return null;
  const lock = resolveEnvironmentNameLock(operateAccess, resolve);

  return (
    <MenuItem disabled={lock !== null} onClick={onRename}>
      <PencilIcon />
      <span className="flex min-w-0 flex-col">
        <span>
          <T>Rename…</T>
        </span>
        {lock !== null ? <span className="text-muted-foreground text-xs">{lock}</span> : null}
      </span>
    </MenuItem>
  );
}

export function EnvironmentNameDialog({
  environmentId,
  serverConfig,
  open,
  onOpenChange,
}: {
  readonly environmentId: EnvironmentId;
  readonly serverConfig: Pick<ServerConfig, "environment" | "settings">;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const gt = useGT();
  const inputId = useId();
  const formId = useId();
  const updateSettings = useUpdateEnvironmentSettings(environmentId);
  const hostName = serverConfig.environment.label;
  const [name, setName] = useState(serverConfig.settings.environmentName ?? hostName);
  const trimmed = name.trim();

  const save = () => {
    updateSettings({ environmentName: trimmed === "" || trimmed === hostName ? null : trimmed });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-md">
        <form
          id={formId}
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              <T>Rename environment</T>
            </DialogTitle>
            <DialogDescription>
              {gt(
                "Shown instead of {hostName} everywhere this environment appears. Leave empty to keep the host name.",
                { hostName },
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="grid gap-1.5">
              <Label htmlFor={inputId}>
                <T>Name</T>
              </Label>
              <Input
                id={inputId}
                autoFocus
                maxLength={ENVIRONMENT_NAME_MAX_LENGTH}
                placeholder={hostName}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
          </DialogPanel>
          <DialogFooter variant="bare">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              <T>Cancel</T>
            </Button>
            <Button type="submit" form={formId}>
              <T>Save</T>
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import {
  LeaderboardVisibility,
  type EnvironmentId,
  type LeaderboardAction,
} from "@fidaryn/contracts";
import * as Schema from "effect/Schema";
import { AsyncResult } from "effect/reactivity";
import { T, useGT } from "gt-react";
import { useState } from "react";

import { ensureLocalApi } from "../../localApi";
import { usePrimaryEnvironmentId } from "../../state/environments";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { useSettingsScope } from "./SettingsScopeContext";
import { SettingsScopeNotice } from "./SettingsScopeNotice";
import { SettingsPageContainer, SettingsRow, SettingsSection } from "./settingsLayout";

const isVisibility = Schema.is(LeaderboardVisibility);

function saveExport(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "fidaryn-code-league.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CodeLeagueSettings() {
  const gt = useGT();
  const { scope, connectedEnvironments } = useSettingsScope();
  if (
    scope.kind === "project" ||
    scope.kind === "checkout" ||
    (scope.kind === "all" && connectedEnvironments.length > 1)
  ) {
    return (
      <SettingsScopeNotice target="environment">
        {gt("Environment-wide setting. Select an environment to change it.")}
      </SettingsScopeNotice>
    );
  }
  const environmentId =
    scope.kind === "environment" ? scope.environmentId : connectedEnvironments[0]?.environmentId;
  return (
    <SettingsPageContainer>
      {environmentId ? (
        <LeagueDevice key={environmentId} environmentId={environmentId} />
      ) : (
        <p>
          <T>Connect an environment to manage Code League.</T>
        </p>
      )}
    </SettingsPageContainer>
  );
}

function LeagueDevice({ environmentId }: { environmentId: EnvironmentId }) {
  const canManage = useAtomValue(
    serverEnvironment.leaderboardControl.permissionAtom(environmentId),
  );
  if (!canManage)
    return (
      <p>
        <T>Environment maintenance access is required for Code League.</T>
      </p>
    );
  return <LeagueControls environmentId={environmentId} />;
}

function LeagueControls({ environmentId }: { environmentId: EnvironmentId }) {
  const gt = useGT();
  const atom = serverEnvironment.leaderboardStatus({
    environmentId,
    input: { includeHistory: true },
  });
  const result = useAtomValue(atom);
  const current = AsyncResult.getOrElse(result, () => null);
  const refresh = useAtomRefresh(atom);
  const run = useAtomCommand(serverEnvironment.leaderboardControl);
  const [includeHistory, setIncludeHistory] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [link, setLink] = useState<{ userCode: string; verificationUrl: string } | null>(null);
  const profile = current?.profile;
  const connected = current?.connection === "connected";
  const waiting = current?.connection === "pending";
  const blocked = current?.blockedBy != null;
  const visibilityLabels = {
    public: gt("Public"),
    unlisted: gt("Anyone with the link"),
    private: gt("Private"),
  };

  const act = async (input: typeof LeaderboardAction.Type) => {
    setBusy(true);
    setFailed(false);
    try {
      const answer = await run({ environmentId, input });
      if (answer._tag !== "Success") {
        setFailed(true);
        return;
      }
      if (answer.value.link) {
        setLink(answer.value.link);
        await ensureLocalApi().shell.openExternal(answer.value.link.verificationUrl);
      }
      if (answer.value.exportJson !== undefined) saveExport(answer.value.exportJson);
      setConfirmDelete(false);
    } catch {
      setFailed(true);
    } finally {
      refresh();
      setBusy(false);
    }
  };

  return (
    <>
      <SettingsSection title={gt("Code League")}>
        <SettingsRow
          title={gt("Code League account")}
          description={
            profile?.handle ?? gt("Link this environment to take part in the public leaderboard.")
          }
          control={
            connected || waiting ? (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void act({ action: "disconnect" })}
              >
                {waiting ? gt("Cancel sign-in") : gt("Disconnect")}
              </Button>
            ) : (
              <Button
                disabled={busy || blocked || current === null}
                onClick={() => void act({ action: "connect" })}
              >
                {current?.connection === "revoked" || current?.connection === "deleted"
                  ? gt("Reconnect")
                  : gt("Connect to Code League")}
              </Button>
            )
          }
        />
        {waiting && link ? (
          <SettingsRow
            title={gt("Confirm sign-in in your browser")}
            description={gt("Verification code: {code}", { code: link.userCode })}
            control={
              <Button
                variant="outline"
                onClick={() => void ensureLocalApi().shell.openExternal(link.verificationUrl)}
              >
                <T>Open sign-in page</T>
              </Button>
            }
          />
        ) : null}
        {current?.connection === "expired" || current?.connection === "denied" ? (
          <SettingsRow title={gt("Sign-in was not completed. Try connecting again.")} />
        ) : null}
        {current?.connection === "deleted" ? (
          <SettingsRow title={gt("Data deleted. Reconnect to participate again.")} />
        ) : null}
      </SettingsSection>
      <SettingsSection title={gt("Participation")}>
        <SettingsRow
          title={gt("Upload usage")}
          description={
            current?.blockedBy === "policy"
              ? gt("Disabled by the environment policy.")
              : current?.blockedBy === "do-not-track"
                ? gt("Disabled by Do Not Track.")
                : gt("Share daily totals from this environment with Code League.")
          }
          control={
            <Switch
              aria-label={gt("Upload usage")}
              checked={current?.enabled ?? false}
              disabled={busy || !connected || blocked}
              onCheckedChange={(enabled) =>
                void act(
                  enabled
                    ? {
                        action: "enable",
                        includeHistory: includeHistory && current?.historyFrom != null,
                      }
                    : { action: "pause" },
                )
              }
            />
          }
        />
        {profile ? (
          <>
            <SettingsRow
              title={gt("League status")}
              description={gt("Rank {rank} · {division} · {days} day streak", {
                rank: profile.season.rank,
                division: profile.season.division,
                days: profile.streak_days,
              })}
              status={
                profile.last_upload_at
                  ? gt("Last upload: {date}", {
                      date: new Date(profile.last_upload_at).toLocaleString(),
                    })
                  : gt("No upload yet")
              }
            />
            <SettingsRow
              title={gt("Profile visibility")}
              control={
                <Select
                  disabled={busy}
                  value={profile.visibility}
                  onValueChange={(visibility) => {
                    if (isVisibility(visibility))
                      void act({ action: "update", patch: { visibility } });
                  }}
                >
                  <SelectTrigger size="sm" aria-label={gt("Profile visibility")}>
                    <SelectValue>{visibilityLabels[profile.visibility]}</SelectValue>
                  </SelectTrigger>
                  <SelectPopup align="end" alignItemWithTrigger={false}>
                    {LeaderboardVisibility.literals.map((value) => (
                      <SelectItem key={value} value={value}>
                        {visibilityLabels[value]}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              }
            />
            <SettingsRow
              title={gt("Show estimated costs")}
              description={gt("Display list-price estimates on your profile.")}
              control={
                <Switch
                  aria-label={gt("Show estimated costs")}
                  checked={profile.show_cost}
                  disabled={busy}
                  onCheckedChange={(show_cost) =>
                    void act({ action: "update", patch: { show_cost } })
                  }
                />
              }
            />
          </>
        ) : null}
      </SettingsSection>
      <SettingsSection title={gt("Your data")}>
        <SettingsRow
          title={gt("Sent")}
          description={gt(
            "UTC date, provider, public model name, token counts, turns, cost category, estimated list-price cost when available, and app version.",
          )}
        />
        <SettingsRow
          title={gt("Never sent")}
          description={gt(
            "Prompts, code, paths, project and thread names, MCP server names, machine name, and time of day.",
          )}
        />
        {current?.historyChoiceAvailable && current.historyFrom ? (
          <SettingsRow
            title={gt("Include previous usage")}
            description={gt(
              "Up to {days} days, from {date}. Without this option, only dates from today (UTC) are eligible.",
              {
                days: current.historyDays,
                date: current.historyFrom,
              },
            )}
            control={
              <Switch
                aria-label={gt("Include previous usage")}
                checked={includeHistory}
                disabled={busy || blocked}
                onCheckedChange={setIncludeHistory}
              />
            }
          />
        ) : null}
        {connected ? (
          <SettingsRow
            title={gt("Manage account data")}
            control={
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => void act({ action: "export" })}
                >
                  <T>Export</T>
                </Button>
                <Button variant="outline" disabled={busy} onClick={() => setConfirmDelete(true)}>
                  <T>Delete all data</T>
                </Button>
              </div>
            }
          />
        ) : null}
        {confirmDelete && connected ? (
          <SettingsRow
            title={gt("Delete all League usage and disconnect every device?")}
            description={gt("You can reconnect to participate again starting the next UTC day.")}
            control={
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={busy} onClick={() => setConfirmDelete(false)}>
                  <T>Cancel</T>
                </Button>
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() => void act({ action: "deleteAll" })}
                >
                  <T>Delete all data</T>
                </Button>
              </div>
            }
          />
        ) : null}
        {failed ? (
          <SettingsRow title={gt("Code League could not complete this action. Try again.")} />
        ) : null}
        {current === null && result._tag === "Failure" ? (
          <SettingsRow title={gt("Code League is unavailable on this environment.")} />
        ) : null}
      </SettingsSection>
    </>
  );
}

export function LeagueStatusChip() {
  const environmentId = usePrimaryEnvironmentId();
  const canManage = useAtomValue(
    serverEnvironment.leaderboardControl.permissionAtom(environmentId),
  );
  return environmentId && canManage ? (
    <DeviceLeagueStatusChip environmentId={environmentId} />
  ) : null;
}

function DeviceLeagueStatusChip({ environmentId }: { environmentId: EnvironmentId }) {
  const gt = useGT();
  const navigate = useNavigate();
  const result = useAtomValue(serverEnvironment.leaderboardStatus({ environmentId, input: {} }));
  const status = AsyncResult.getOrElse(result, () => null);
  if (!status?.enabled || !status.profile || status.profile.season.rank < 1) return null;
  return (
    <Button
      size="xs"
      variant="ghost"
      onClick={() =>
        void navigate({ to: "/settings/code-league", search: { machine: environmentId } })
      }
    >
      {gt("League · #{rank}", { rank: status.profile.season.rank })}
    </Button>
  );
}

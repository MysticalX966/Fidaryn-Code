import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@fidaryn/contracts";
import { AsyncResult } from "effect/reactivity";
import { useGT } from "gt-react-native";
import { useState } from "react";

import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { SettingsRow } from "./components/SettingsRow";
import { SettingsSection } from "./components/SettingsSection";
import { SettingsSwitchRow } from "./components/SettingsSwitchRow";

export function CodeLeagueDeviceSection({ environmentId }: { environmentId: EnvironmentId }) {
  const canManage = useAtomValue(
    serverEnvironment.leaderboardControl.permissionAtom(environmentId),
  );
  return canManage ? <LeagueDeviceStatus environmentId={environmentId} /> : null;
}

function LeagueDeviceStatus({ environmentId }: { environmentId: EnvironmentId }) {
  const gt = useGT();
  const atom = serverEnvironment.leaderboardStatus({
    environmentId,
    input: { includeHistory: true },
  });
  const status = AsyncResult.getOrElse(useAtomValue(atom), () => null);
  const refresh = useAtomRefresh(atom);
  const run = useAtomCommand(serverEnvironment.leaderboardControl);
  const [includeHistory, setIncludeHistory] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!status) return null;
  const profile = status.profile;
  const connected = status.connection === "connected";
  const toggle = async (enable: boolean) => {
    setBusy(true);
    const answer = await run({
      environmentId,
      input: enable
        ? { action: "enable", includeHistory: includeHistory && status.historyFrom !== null }
        : { action: "pause" },
    }).catch(() => null);
    setFailed(answer?._tag !== "Success");
    refresh();
    setBusy(false);
  };
  return (
    <SettingsSection title={gt("Code League")}>
      <SettingsSwitchRow
        label={gt("Upload usage")}
        subtitle={
          status.blockedBy !== null
            ? gt("Upload is disabled on this environment.")
            : connected
              ? gt("Share daily token totals, model names, and estimated costs.")
              : gt("Link this environment to Code League from web or desktop.")
        }
        value={status.enabled}
        disabled={busy || !connected || status.blockedBy !== null}
        onValueChange={(enabled) => void toggle(enabled)}
      />
      {connected && status.historyChoiceAvailable && status.historyFrom ? (
        <SettingsSwitchRow
          label={gt("Include previous usage")}
          subtitle={gt(
            "Up to {days} days, from {date}. Without this option, only dates from today (UTC) are eligible.",
            {
              days: status.historyDays,
              date: status.historyFrom,
            },
          )}
          value={includeHistory}
          disabled={busy || status.blockedBy !== null}
          onValueChange={setIncludeHistory}
        />
      ) : null}
      {profile ? (
        <SettingsRow
          icon={undefined}
          label={gt("Rank {rank} · {division} · {days} day streak", {
            rank: profile.season.rank,
            division: profile.season.division,
            days: profile.streak_days,
          })}
          valuePosition="below"
          value={
            profile.last_upload_at
              ? gt("Last upload: {date}", {
                  date: new Date(profile.last_upload_at).toLocaleString(),
                })
              : gt("No upload yet")
          }
        />
      ) : null}
      {failed ? (
        <SettingsRow
          icon={undefined}
          label={gt("Code League could not complete this action. Try again.")}
        />
      ) : null}
    </SettingsSection>
  );
}

import { resolvePullRequestDetailChecks } from "@fidaryn/client-runtime/pull-request-checks";
import { sourceControlClients } from "@fidaryn/client-runtime/source-control-clients";
import { findProjectForChangeRequest } from "@fidaryn/client-runtime/change-request-links";
import { selectEnvironmentQueryData } from "@fidaryn/client-runtime/state/runtime";
import type { EnvironmentProject } from "@fidaryn/client-runtime/state/shell";
import type { ProjectId, PullRequestRef, ScopedThreadRef } from "@fidaryn/contracts";
import { AsyncResult } from "effect/reactivity";
import { useGT } from "gt-react";
import type { ReactNode } from "react";

import { useLiveRefresh } from "~/hooks/useLiveRefresh";
import { usePullRequestChecksRefresh } from "~/hooks/usePullRequestChecksRefresh";
import { useOpenPrLink } from "~/lib/openPullRequestLink";
import { cn } from "~/lib/utils";
import { useProjects, useQuietThreadShell, useServerConfigs } from "~/state/entities";
import { pullRequestEnvironment } from "~/state/pullRequests";
import {
  useEnvironmentQueryIsNewer,
  useEnvironmentQueryRefresh,
  useEnvironmentQuerySelector,
} from "~/state/query";

import { PullRequestChecksPopover } from "../pullRequest/PullRequestChecksPopover";
import {
  PullRequestDiffStat,
  pullRequestChecksState,
} from "../pullRequest/pullRequestPresentation";
import { useThreadDisplayedPullRequest } from "../ThreadStatusIndicators";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { ComposerBanner } from "./ComposerBanner";

// A null checks response is settled; polling cannot find checks.
const isSettledWithoutChecks = (result: AsyncResult.AsyncResult<unknown, unknown>) =>
  result._tag === "Success" && result.value === null;

/**
 * The session's pull request and its CI checks as the top card of the composer's notice stack,
 * outlined in the PR state colour. It renders nothing without a PR so the stack joins cleanly.
 */
export function ChatSessionStatusBar({
  threadRef,
  project,
}: {
  threadRef: ScopedThreadRef;
  project: EnvironmentProject | null;
}) {
  const thread = useQuietThreadShell(threadRef);
  const { number, url, status } = useThreadDisplayedPullRequest(threadRef.environmentId, thread);
  if (number === undefined || url === undefined || status === null) return null;
  return (
    <ComposerBanner.Attachment>
      <ComposerBanner.Root
        className={cn(
          "has-[[data-pr-state=open]]:[--chat-composer-attached-outline:color-mix(in_srgb,var(--success)_60%,transparent)]",
          "has-[[data-pr-state=closed]]:[--chat-composer-attached-outline:color-mix(in_srgb,var(--destructive)_60%,transparent)]",
          "has-[[data-pr-state=merged]]:[--chat-composer-attached-outline:color-mix(in_srgb,var(--color-merged)_60%,transparent)]",
        )}
      >
        <div
          data-chat-session-status
          className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-1.5 text-2xs text-muted-foreground"
        >
          <PullRequestItems threadRef={threadRef} project={project} />
        </div>
      </ComposerBanner.Root>
    </ComposerBanner.Attachment>
  );
}

function StatusItem({
  children,
  tooltip,
  onClick,
}: {
  children: ReactNode;
  tooltip: ReactNode;
  onClick?: ((event: React.MouseEvent<HTMLElement>) => void) | undefined;
}) {
  const className =
    "inline-flex h-5 min-w-0 items-center gap-1.5 rounded-md px-1 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary/30";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          onClick ? (
            <button
              type="button"
              className={cn(className, "cursor-pointer hover:bg-muted/40 hover:text-foreground")}
              onClick={onClick}
              onAuxClick={onClick}
            />
          ) : (
            <span tabIndex={0} className={className} />
          )
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipPopup side="top">
        <div className="flex flex-col gap-0.5">{tooltip}</div>
      </TooltipPopup>
    </Tooltip>
  );
}

function PullRequestItems({
  threadRef,
  project,
}: {
  threadRef: ScopedThreadRef;
  project: EnvironmentProject | null;
}) {
  const gt = useGT();
  const thread = useQuietThreadShell(threadRef);
  const displayed = useThreadDisplayedPullRequest(threadRef.environmentId, thread);
  const openPrLink = useOpenPrLink(threadRef);
  const projects = useProjects();
  const serverConfigs = useServerConfigs();
  const { environmentId } = threadRef;
  const { currentLink, pr, number, url, status } = displayed;

  const parsed =
    currentLink === null
      ? undefined
      : sourceControlClients.parseChangeRequestUrl(currentLink.url)?.link;
  const rowProject =
    parsed === undefined || (project !== null && findProjectForChangeRequest([project], parsed))
      ? project
      : (findProjectForChangeRequest(
          projects.filter((candidate) => candidate.environmentId === environmentId),
          parsed,
        ) ?? project);
  const repository = sourceControlClients.repositorySelector(rowProject?.repositoryIdentity);
  const reference: PullRequestRef | null =
    serverConfigs.get(environmentId) === undefined || rowProject === null || number === undefined
      ? null
      : currentLink
        ? {
            host: currentLink.host,
            repository: currentLink.repository,
            number: currentLink.number,
            projectId: rowProject.id as ProjectId,
          }
        : repository !== null
          ? { projectId: rowProject.id as ProjectId, repository, number }
          : null;

  const detailAtom =
    reference === null
      ? null
      : pullRequestEnvironment.detail({
          environmentId,
          input: { ...reference, allowStale: false },
        });
  const detailData = useEnvironmentQuerySelector(detailAtom, selectEnvironmentQueryData);
  const detailQuery = useEnvironmentQueryRefresh(detailAtom);
  const supportsChecks =
    serverConfigs.get(environmentId)?.environment.capabilities.pullRequestChecks === true;
  const checksAtom =
    supportsChecks && reference !== null && detailData !== null
      ? pullRequestEnvironment.checks({ environmentId, input: reference })
      : null;
  const checksData = useEnvironmentQuerySelector(checksAtom, selectEnvironmentQueryData);
  const checksSettledEmpty = useEnvironmentQuerySelector(checksAtom, isSettledWithoutChecks);
  const checksQuery = useEnvironmentQueryRefresh(checksAtom);
  const checksAreNewer = useEnvironmentQueryIsNewer(checksAtom, detailAtom);
  const detail = resolvePullRequestDetailChecks(detailData, checksData, checksAreNewer);
  const open = reference !== null && (detail?.state ?? pr?.state) === "open";
  const refreshKey = `${environmentId}:${rowProject?.id}:${reference?.host}:${reference?.repository}:${number}`;
  useLiveRefresh(
    () => {
      if (!detailQuery.isPending()) detailQuery.refresh();
    },
    { enabled: open, key: `chat-status-pr:${refreshKey}`, intervalMs: 10 * 60_000 },
  );
  usePullRequestChecksRefresh({
    refresh: () => {
      if (!checksQuery.isPending() && !detailQuery.isPending()) checksQuery.refresh();
    },
    enabled: open && supportsChecks && !checksSettledEmpty,
    key: `chat-status-pr-checks:${refreshKey}`,
    checks: detail?.checks ?? [],
  });

  if (number === undefined || url === undefined || status === null) return null;
  const repositoryName = (reference?.repository ?? parsed?.repository ?? "")
    .split("/")
    .slice(-2)
    .join("/");
  const title = detail?.title ?? pr?.title ?? null;
  const checksRollup = detail === null ? null : pullRequestChecksState(detail.checks);
  const openPr = (event: React.MouseEvent<HTMLElement>) => openPrLink(event, url);

  return (
    <>
      <StatusItem
        onClick={openPr}
        tooltip={
          <>
            <span className="text-foreground">{status.tooltipLead}</span>
            <span className="text-muted-foreground">{status.tooltipTitle}</span>
            {detail ? (
              <span className="text-muted-foreground">
                {detail.baseBranch} ← {detail.headBranch}
              </span>
            ) : null}
            {detail?.mergeability === "conflicting" ? (
              <span className="text-destructive">{gt("Has merge conflicts")}</span>
            ) : null}
          </>
        }
      >
        <span hidden data-pr-state={detail?.state ?? pr?.state} />
        <status.Icon aria-hidden className={cn("size-3 shrink-0", status.colorClass)} />
        <span className="shrink-0 text-foreground/90">
          {repositoryName ? `${repositoryName}#${number}` : `#${number}`}
        </span>
        {title ? <span className="min-w-0 truncate">· {title}</span> : null}
        {detail ? (
          <PullRequestDiffStat additions={detail.additions} deletions={detail.deletions} />
        ) : null}
      </StatusItem>
      {open && checksRollup !== null && detail && reference ? (
        <span className="inline-flex min-w-0 items-center gap-0.5">
          <span className="hidden sm:inline">{gt("CI checks")}</span>
          <PullRequestChecksPopover
            checksState={checksRollup}
            checks={detail.checks}
            environmentId={environmentId}
            reference={reference}
            threadRef={threadRef}
            variant="count"
            render={
              <button
                type="button"
                className="inline-flex h-5 min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-1 outline-none hover:bg-muted/40 hover:text-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary/30"
              />
            }
          />
        </span>
      ) : null}
    </>
  );
}

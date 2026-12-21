import type { PullRequestChangeBreakdown } from "@fidaryn/contracts";
import { summarizeChangedFiles } from "@fidaryn/shared/changedFileKind";
import type { ProviderFileStats } from "@fidaryn/source-control-core/server/PullRequestProvider";

export function toChangeBreakdown(stats: ProviderFileStats): PullRequestChangeBreakdown {
  if (stats.truncated) return null;
  return summarizeChangedFiles(stats.files);
}

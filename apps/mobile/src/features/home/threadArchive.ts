import {
  threadRuntimeCanArchive,
  type ThreadRuntimeSummary,
} from "@fidaryn/client-runtime/state/models";

export function threadCanArchive(runtime: ThreadRuntimeSummary | null | undefined): boolean {
  return threadRuntimeCanArchive(runtime);
}

import {
  FIDARYN_PROJECT_FILE_NAME,
  type EnvironmentId,
  type FidarynProjectFile,
  type FidarynProjectFileScript,
} from "@fidaryn/contracts";
import { parseFidarynProjectFile } from "@fidaryn/shared/fidarynProjectFile";

import { useProjectFileQuery } from "~/components/files/projectFilesQueryState";

const NO_SCRIPTS: ReadonlyArray<FidarynProjectFileScript> = [];

export interface FidarynProjectFileState {
  status: "loading" | "missing" | "invalid" | "valid";
  file: FidarynProjectFile | null;
  scripts: ReadonlyArray<FidarynProjectFileScript>;
}

export function useFidarynProjectFileState(
  environmentId: EnvironmentId,
  cwd: string | null,
): FidarynProjectFileState {
  const query = useProjectFileQuery(
    environmentId,
    cwd ?? "",
    FIDARYN_PROJECT_FILE_NAME,
    cwd !== null,
  );
  const contents = query.data && !query.data.truncated ? query.data.contents : null;
  const isPending = query.isPending;
  if (contents === null) {
    return {
      status: isPending ? "loading" : "missing",
      file: null,
      scripts: NO_SCRIPTS,
    } as const;
  }
  const file = parseFidarynProjectFile(contents);
  if (file === null) {
    return { status: "invalid", file: null, scripts: NO_SCRIPTS } as const;
  }
  return { status: "valid", file, scripts: file.scripts ?? NO_SCRIPTS } as const;
}

export function useFidarynProjectFileScripts(
  environmentId: EnvironmentId,
  cwd: string | null,
): ReadonlyArray<FidarynProjectFileScript> {
  return useFidarynProjectFileState(environmentId, cwd).scripts;
}

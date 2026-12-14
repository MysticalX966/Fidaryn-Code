import { DEFAULT_CODE_HOME_BASENAME } from "@fidaryn/shared/devHome";
import * as Option from "effect/Option";

export type JoinPath = (first: string, ...segments: string[]) => string;

function normalizeConfiguredBaseDir(fidarynHome: Option.Option<string>): Option.Option<string> {
  if (Option.isNone(fidarynHome)) {
    return Option.none();
  }
  const trimmed = fidarynHome.value.trim();
  return trimmed.length > 0 ? Option.some(trimmed) : Option.none();
}

export function resolveDesktopBaseDir(input: {
  readonly homeDirectory: string;
  readonly joinPath: JoinPath;
  readonly fidarynHome: Option.Option<string>;
}): string {
  return Option.getOrElse(normalizeConfiguredBaseDir(input.fidarynHome), () =>
    input.joinPath(input.homeDirectory, DEFAULT_CODE_HOME_BASENAME),
  );
}

export function resolveDesktopStateDir(input: {
  readonly baseDir: string;
  readonly isDevelopment: boolean;
  readonly joinPath: JoinPath;
  readonly fidarynHome: Option.Option<string>;
}): string {
  const useDevSubdir =
    input.isDevelopment && Option.isNone(normalizeConfiguredBaseDir(input.fidarynHome));
  return input.joinPath(input.baseDir, useDevSubdir ? "dev" : "userdata");
}

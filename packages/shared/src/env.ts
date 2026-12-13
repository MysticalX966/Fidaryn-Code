/**
 * New environment names win. The old prefix stays readable so an in-place upgrade does not
 * silently drop an existing data directory, port, or credential.
 */
const ENV_PREFIX = "FIDARYN_";
const LEGACY_ENV_PREFIX = "T3CODE_";

function legacyEnvName(name: string): string | undefined {
  return name.startsWith(ENV_PREFIX)
    ? `${LEGACY_ENV_PREFIX}${name.slice(ENV_PREFIX.length)}`
    : undefined;
}

export type Environment = Readonly<Record<string, string | undefined>>;

export function readEnv(name: string, env: Environment = process.env): string | undefined {
  const value = env[name];
  if (value !== undefined) return value;
  const legacy = legacyEnvName(name);
  return legacy === undefined ? undefined : env[legacy];
}

/** Copies old names onto new ones once per process, before any config is read. */
export function applyLegacyEnvAliases(env: Record<string, string | undefined> = process.env): void {
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || !key.startsWith(LEGACY_ENV_PREFIX)) continue;
    const name = `${ENV_PREFIX}${key.slice(LEGACY_ENV_PREFIX.length)}`;
    if (env[name] === undefined) env[name] = value;
  }
}

/** Both spellings, for a child that may still be an older build. */
export function withLegacyEnvAliases(env: Environment): Record<string, string | undefined> {
  const next: Record<string, string | undefined> = { ...env };
  applyLegacyEnvAliases(next);
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined || !key.startsWith(ENV_PREFIX)) continue;
    const legacy = `${LEGACY_ENV_PREFIX}${key.slice(ENV_PREFIX.length)}`;
    if (next[legacy] === undefined) next[legacy] = value;
  }
  return next;
}

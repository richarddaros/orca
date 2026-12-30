/** Fork-owned (richarddaros/orca): preserves an explicit per-session CLAUDE_CONFIG_DIR pin across host account overlays. */
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'

export const EXPLICIT_CLAUDE_PROFILE_STRIPPED_ENV_KEYS = [
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
] as const

/**
 * True when the caller explicitly pinned `CLAUDE_CONFIG_DIR` for this session without setting
 * `ORCA_CLAUDE_INJECTED_CONFIG_DIR`. Global host account overlays must not replace this pin.
 */
export function hasExplicitClaudeProfilePin(
  env: Readonly<Record<string, string>> | undefined
): boolean {
  return Boolean(env?.CLAUDE_CONFIG_DIR && !env[CLAUDE_INJECTED_CONFIG_DIR_ENV])
}

/**
 * Merges a host Claude account overlay (`terminalEnv` or `claudeAuth.envPatch`) into `baseEnv`.
 * Without an explicit pin, matches `{ ...baseEnv, ...overlay }`; with one, keeps `CLAUDE_CONFIG_DIR`
 * and drops host-injected markers so `claude-shell-function.ts` never follows the global pointer.
 */
export function mergeClaudeEnvRespectingExplicitPin<Env extends Record<string, string> | undefined>(
  baseEnv: Env,
  overlay: Readonly<Record<string, string>> | undefined
): Env | Record<string, string> {
  if (!overlay) {
    return baseEnv
  }
  if (!hasExplicitClaudeProfilePin(baseEnv)) {
    return { ...baseEnv, ...overlay }
  }
  const {
    CLAUDE_CONFIG_DIR: _globalConfigDir,
    [CLAUDE_INJECTED_CONFIG_DIR_ENV]: _injected,
    [CLAUDE_USER_CONFIG_DIR_ENV]: _userDir,
    ...nonProfileOverlay
  } = overlay
  const merged: Record<string, string> = { ...nonProfileOverlay, ...baseEnv }
  delete merged[CLAUDE_INJECTED_CONFIG_DIR_ENV]
  delete merged[CLAUDE_USER_CONFIG_DIR_ENV]
  return merged
}

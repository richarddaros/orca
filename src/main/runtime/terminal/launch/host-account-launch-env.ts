/** Fork-owned (richarddaros/orca): merges host account env while preserving explicit per-session CLAUDE_CONFIG_DIR pins. */
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import { isExplicitClaudeProfileAccountEnv } from '../../../claude-accounts/profiles/routing/claude-explicit-profile-pin'
import type { TerminalCreateOptions } from './terminal-create-options'

/** Desktop-selected account env overrides the launch plan; explicit caller env/accountEnv still wins. */
export function withHostAccountLaunchEnv(
  requested: Pick<TerminalCreateOptions, 'env' | 'accountEnv' | 'explicitClaudeProfilePin'>,
  launch: TerminalCreateOptions,
  accountEnv: Readonly<Record<string, string>>
): TerminalCreateOptions {
  const explicitPin =
    requested.explicitClaudeProfilePin === true ||
    launch.explicitClaudeProfilePin === true ||
    isExplicitClaudeProfileAccountEnv(requested.accountEnv)
  if (Object.keys(accountEnv).length === 0) {
    return explicitPin && !launch.explicitClaudeProfilePin
      ? { ...launch, explicitClaudeProfilePin: true }
      : launch
  }
  const env: Record<string, string> = {
    ...launch.env,
    ...accountEnv,
    ...requested.env,
    ...requested.accountEnv
  }
  // Why: explicit CLAUDE_CONFIG_DIR pins (originated strictly from accountEnv/startupAccountEnv)
  // must clear host-injected markers so `claude-shell-function.ts` never follows the global pointer.
  if (explicitPin && env.CLAUDE_CONFIG_DIR) {
    delete env[CLAUDE_INJECTED_CONFIG_DIR_ENV]
    delete env[CLAUDE_USER_CONFIG_DIR_ENV]
    return { ...launch, env, explicitClaudeProfilePin: true }
  }
  return { ...launch, env }
}

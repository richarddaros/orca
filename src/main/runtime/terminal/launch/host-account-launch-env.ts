/** Fork-owned (richarddaros/orca): merges host account env while preserving explicit per-session CLAUDE_CONFIG_DIR pins. */
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import { hasExplicitClaudeProfilePin } from '../../../claude-accounts/profiles/routing/claude-explicit-profile-pin'
import type { TerminalCreateOptions } from './terminal-create-options'

/** Desktop-selected account env overrides the launch plan; explicit caller env/accountEnv still wins. */
export function withHostAccountLaunchEnv(
  requested: Pick<TerminalCreateOptions, 'env' | 'accountEnv'>,
  launch: TerminalCreateOptions,
  accountEnv: Readonly<Record<string, string>>
): TerminalCreateOptions {
  if (Object.keys(accountEnv).length === 0) {
    return launch
  }
  const env: Record<string, string> = {
    ...launch.env,
    ...accountEnv,
    ...requested.env,
    ...requested.accountEnv
  }
  // Why: explicit CLAUDE_CONFIG_DIR (via accountEnv or worktree-create startup env) without
  // ORCA_CLAUDE_INJECTED_CONFIG_DIR pins this session's profile against the global pointer.
  if (
    hasExplicitClaudeProfilePin(requested.accountEnv) ||
    hasExplicitClaudeProfilePin(requested.env)
  ) {
    delete env[CLAUDE_INJECTED_CONFIG_DIR_ENV]
    delete env[CLAUDE_USER_CONFIG_DIR_ENV]
  }
  return { ...launch, env }
}

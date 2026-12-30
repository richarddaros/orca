/** Fork-owned (richarddaros/orca): resolves `--claude-profile` to a session-pinned `CLAUDE_CONFIG_DIR`. */
import { homedir } from 'node:os'
import { isAbsolute, join, posix } from 'node:path'
import type { ClaudeRateLimitAccountsState } from '../../shared/agent-accounts/managed-account-types'
import { getManagedAccountLookupNames } from '../../shared/agent-accounts/managed-account-display-names'
import type { TuiAgent } from '../../shared/agent-launch/catalog/tui-agent'
import type { AgentLaunchSurface } from '../../shared/agent-launch/contracts/agent-launch-surface'
import { getRequiredStringFlag } from '../arguments/flags'
import type { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'

type Flags = Map<string, string | boolean>

type ClaudeAccountsSnapshot = {
  claude: ClaudeRateLimitAccountsState
}

const MAX_CLAUDE_CONFIG_DIR_LENGTH = 4096

export function readCliClaudeProfileFlag(
  flags: Flags,
  agent: TuiAgent,
  surface: AgentLaunchSurface | undefined
): string | undefined {
  if (!flags.has('claude-profile')) {
    return undefined
  }
  const value = getRequiredStringFlag(flags, 'claude-profile').trim()
  if (!value) {
    throw new RuntimeClientError(
      'invalid_argument',
      '--claude-profile requires a profile id, label, email, or absolute directory path.'
    )
  }
  if (agent !== 'claude') {
    throw new RuntimeClientError(
      'invalid_argument',
      '--claude-profile is only supported with --agent claude.'
    )
  }
  if (surface === 'chat') {
    throw new RuntimeClientError(
      'invalid_argument',
      '--claude-profile is only supported for terminal launches; omit --surface chat or pass --surface terminal.'
    )
  }
  return value
}

function isExplicitDirectoryPath(value: string): boolean {
  return (
    value.startsWith('/') ||
    value.startsWith('~/') ||
    value.startsWith('./') ||
    value.startsWith('../') ||
    isAbsolute(value)
  )
}

function normalizeAndValidatePosixConfigDir(rawPath: string): string {
  if (
    rawPath.length === 0 ||
    rawPath.length > MAX_CLAUDE_CONFIG_DIR_LENGTH ||
    /[\0\r\n]/.test(rawPath)
  ) {
    throw new RuntimeClientError('invalid_argument', `Invalid Claude profile path "${rawPath}".`)
  }
  if (!rawPath.startsWith('/')) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Claude profile path "${rawPath}" must be an absolute POSIX directory path.`
    )
  }
  if (rawPath.split('/').includes('..')) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Claude profile path "${rawPath}" must not contain "..".`
    )
  }
  const normalized = posix.normalize(rawPath)
  return normalized.length > 1 && normalized.endsWith('/') ? normalized.slice(0, -1) : normalized
}

/**
 * Resolves `--claude-profile <id|label|email|path>` to `{ CLAUDE_CONFIG_DIR }`.
 * Never sets `ORCA_CLAUDE_INJECTED_CONFIG_DIR`, so `claude-shell-function.ts` preserves the
 * explicit per-session profile instead of overwriting it from the global profile pointer.
 */
export async function resolveClaudeProfileAccountEnv(
  client: Pick<RuntimeClient, 'call' | 'isRemote'>,
  profile: string
): Promise<{ CLAUDE_CONFIG_DIR: string }> {
  if (isExplicitDirectoryPath(profile)) {
    if (profile.startsWith('~/')) {
      if (client.isRemote) {
        throw new RuntimeClientError(
          'invalid_argument',
          'Pass an absolute path on the execution host for --claude-profile on remote runtimes.'
        )
      }
      return {
        CLAUDE_CONFIG_DIR: normalizeAndValidatePosixConfigDir(join(homedir(), profile.slice(2)))
      }
    }
    return { CLAUDE_CONFIG_DIR: normalizeAndValidatePosixConfigDir(profile) }
  }

  const response = await client.call<ClaudeAccountsSnapshot>('accounts.list', {
    refreshUsage: false
  })
  const state = response.result.claude
  const lookup = getManagedAccountLookupNames(state.accounts)
  const byId = state.accounts.find((account) => account.id === profile)
  const matched = byId
    ? [byId]
    : state.accounts.filter((_account, index) =>
        lookup[index]?.names.some((name) => name?.toLowerCase() === profile.toLowerCase())
      )
  if (matched.length > 1) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Several Claude profiles match "${profile}"; pass one of their ids: ${matched
        .map((account) => account.id)
        .join(', ')}.`
    )
  }
  const account = matched[0]
  if (!account) {
    throw new RuntimeClientError(
      'invalid_argument',
      `No managed Claude profile matches "${profile}". Run \`orca account list --agent claude\` or pass an absolute directory path.`
    )
  }
  if (account.needsSignIn) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Claude profile "${account.id}" has no saved login yet. Sign in to that account first or pass an absolute directory path to --claude-profile.`
    )
  }
  if (account.runsOnSystemDefault) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Claude profile "${account.id}" runs on System default and has no isolated login folder. Sign in to that account separately or pass an absolute directory path to --claude-profile.`
    )
  }
  const configDir = account.home
  if (!configDir) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Claude profile "${account.id}" has no resolved config directory on this host.`
    )
  }
  return { CLAUDE_CONFIG_DIR: normalizeAndValidatePosixConfigDir(configDir) }
}

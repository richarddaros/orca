/** Fork-owned (richarddaros/orca): verifies WSL orcad account env patching respects explicitClaudeProfilePin on paired terminal RPCs. */
import { describe, expect, it, vi } from 'vitest'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from '../../../shared/agent-accounts/claude/claude-profile-routing'
import {
  withWslOrcadAccountEnv,
  type WslOrcadAccountEnvDependencies
} from './wsl-orcad-account-env'

const EXTERNAL_PROFILE = '/home/wsl/.custom-claude-01'
const MANAGED_PROFILE = '/home/wsl/.config/orca/claude-profiles/acc-work/home'
const CODEX_HOME = '/home/wsl/.config/orca/codex-profiles/codex-work/home'

function readPatchedEnv(params: unknown): Record<string, string> | undefined {
  if (typeof params !== 'object' || params === null || !('env' in params)) {
    return undefined
  }
  const { env } = params
  if (typeof env !== 'object' || env === null) {
    return undefined
  }
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === 'string') {
      out[key] = value
    }
  }
  return out
}

function makeDependencies(): WslOrcadAccountEnvDependencies {
  return {
    prepareClaudeLaunch: vi.fn(async () => ({
      configDir: MANAGED_PROFILE,
      runtime: 'wsl' as const,
      wslDistro: 'Ubuntu',
      envPatch: {
        CLAUDE_CONFIG_DIR: MANAGED_PROFILE,
        [CLAUDE_INJECTED_CONFIG_DIR_ENV]: MANAGED_PROFILE,
        [CLAUDE_USER_CONFIG_DIR_ENV]: '/home/wsl/.claude'
      },
      provenance: 'managed-account:acc-work'
    })),
    claudeTerminalEnv: vi.fn(() => ({
      [CLAUDE_INJECTED_CONFIG_DIR_ENV]: MANAGED_PROFILE
    })),
    prepareCodexHome: vi.fn(async () => CODEX_HOME),
    managedAccountSelected: vi.fn(() => true),
    accountNotApplied: vi.fn()
  }
}

describe('withWslOrcadAccountEnv explicitClaudeProfilePin preservation', () => {
  it.each(['session.tabs.createTerminal', 'terminal.create'] as const)(
    '%s preserves external CLAUDE_CONFIG_DIR and omits host-injected markers when explicitClaudeProfilePin is true',
    async (method) => {
      const result = await withWslOrcadAccountEnv(
        {
          environmentId: 'wsl:Ubuntu',
          method,
          params: {
            worktree: 'id:wt-1',
            launchAgent: 'claude',
            command: 'claude --resume sess-1',
            env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE, KEEP_ME: '1' },
            explicitClaudeProfilePin: true
          },
          hostSupports: async () => 'supported'
        },
        makeDependencies(),
        () => 'Ubuntu'
      )

      expect(result.ok).toBe(true)
      if (!result.ok) {
        return
      }
      const env = readPatchedEnv(result.params)
      expect(env).toEqual({
        CODEX_HOME,
        CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE,
        KEEP_ME: '1'
      })
      expect(env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBeUndefined()
      expect(env?.[CLAUDE_USER_CONFIG_DIR_ENV]).toBeUndefined()
    }
  )

  it.each(['session.tabs.createTerminal', 'terminal.create'] as const)(
    '%s lets the WSL managed account overlay win when explicitClaudeProfilePin is not set',
    async (method) => {
      const result = await withWslOrcadAccountEnv(
        {
          environmentId: 'wsl:Ubuntu',
          method,
          params: {
            worktree: 'id:wt-1',
            launchAgent: 'claude',
            command: 'claude --resume sess-2',
            env: { CLAUDE_CONFIG_DIR: '/home/wsl/default-env-dir', KEEP_ME: '1' }
          },
          hostSupports: async () => 'supported'
        },
        makeDependencies(),
        () => 'Ubuntu'
      )

      expect(result.ok).toBe(true)
      if (!result.ok) {
        return
      }
      const env = readPatchedEnv(result.params)
      expect(env).toEqual({
        CLAUDE_CONFIG_DIR: MANAGED_PROFILE,
        [CLAUDE_INJECTED_CONFIG_DIR_ENV]: MANAGED_PROFILE,
        CODEX_HOME,
        KEEP_ME: '1'
      })
    }
  )
})

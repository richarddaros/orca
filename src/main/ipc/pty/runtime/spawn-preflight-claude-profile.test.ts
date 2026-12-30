import { afterEach, describe, expect, it } from 'vitest'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import type { ClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-router'
import { installClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import { assemblePtySpawnEnvDeletions } from '../spawn/spawn-env-deletions'
import { prepareRuntimePtySpawn } from './spawn-preflight'
import { createRuntimePtySpawnState } from './spawn-state'
import { makeRuntimePtySpawnTestDeps } from './spawn-preflight-test-deps-fixture'

const GLOBAL_HOME = '/home/dev/.config/orca/claude-profiles/work/home'
const PINNED_HOME = '/home/dev/.config/orca/claude-profiles/personal/home'
const USER_HOME = '/home/dev/.claude'
const POINTER_PATH = '/home/dev/.config/orca/claude-pointer'

function installGlobalClaudeRouter(): void {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: terminal preflight only calls `terminalEnv` on the installed router.
  const router = {
    terminalEnv: () => ({
      CLAUDE_CONFIG_DIR: GLOBAL_HOME,
      [CLAUDE_INJECTED_CONFIG_DIR_ENV]: GLOBAL_HOME,
      [CLAUDE_USER_CONFIG_DIR_ENV]: USER_HOME,
      [CLAUDE_PROFILE_POINTER_ENV]: POINTER_PATH
    })
  } as unknown as ClaudeProfileRouter
  installClaudeProfileRouter(router)
}

function makeDepsWithGlobalClaudeAuth() {
  return {
    ...makeRuntimePtySpawnTestDeps('bash'),
    prepareClaudeAuth: async () => ({
      configDir: GLOBAL_HOME,
      runtime: 'host' as const,
      wslDistro: null,
      wslLinuxConfigDir: null,
      envPatch: {
        CLAUDE_CONFIG_DIR: GLOBAL_HOME,
        [CLAUDE_INJECTED_CONFIG_DIR_ENV]: GLOBAL_HOME
      },
      provenance: 'profile:work',
      readingAccount: { accountId: 'work', runtime: 'host' as const, wslDistro: null }
    })
  }
}

afterEach(() => {
  installClaudeProfileRouter(undefined)
})

describe('runtime PTY preflight explicit Claude profile pin', () => {
  it('keeps an explicit CLAUDE_CONFIG_DIR pin over the global desktop account and strips routing markers via envToDelete', async () => {
    installGlobalClaudeRouter()
    const state = createRuntimePtySpawnState(makeDepsWithGlobalClaudeAuth(), {
      worktreeId: 'repo-1::/tmp/wt',
      cwd: '/tmp/wt',
      cols: 80,
      rows: 24,
      command: 'claude',
      launchAgent: 'claude',
      env: { CLAUDE_CONFIG_DIR: PINNED_HOME },
      explicitClaudeProfilePin: true
    })

    const early = await prepareRuntimePtySpawn(state)
    expect(early).toBeNull()
    expect(state.env?.CLAUDE_CONFIG_DIR).toBe(PINNED_HOME)
    expect(state.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBeUndefined()
    expect(state.env?.[CLAUDE_USER_CONFIG_DIR_ENV]).toBeUndefined()
    expect(state.env?.[CLAUDE_PROFILE_POINTER_ENV]).toBe(POINTER_PATH)

    const deletions = assemblePtySpawnEnvDeletions({
      env: state.env,
      callerEnvToDelete: state.args.envToDelete,
      agentTeamsEnvToDelete: [],
      isDaemonHostSpawn: false,
      connectionId: null,
      skipCodexHomeEnv: false,
      stripInheritedOrcaCodexHome: false,
      codexResumeHomeSelected: false,
      explicitClaudeProfilePin: state.args.explicitClaudeProfilePin === true,
      settings: undefined
    })
    expect(deletions.env?.CLAUDE_CONFIG_DIR).toBe(PINNED_HOME)
    expect(deletions.envToDelete).toContain(CLAUDE_INJECTED_CONFIG_DIR_ENV)
    expect(deletions.envToDelete).toContain(CLAUDE_USER_CONFIG_DIR_ENV)
  })

  it('keeps managed global Claude account precedence when agentDefaultEnv supplies CLAUDE_CONFIG_DIR without an explicit pin', async () => {
    installGlobalClaudeRouter()
    const state = createRuntimePtySpawnState(makeDepsWithGlobalClaudeAuth(), {
      worktreeId: 'repo-1::/tmp/wt',
      cwd: '/tmp/wt',
      cols: 80,
      rows: 24,
      command: 'claude',
      launchAgent: 'claude',
      env: { CLAUDE_CONFIG_DIR: '/home/dev/custom-agent-default-env' }
    })

    const early = await prepareRuntimePtySpawn(state)
    expect(early).toBeNull()
    expect(state.env?.CLAUDE_CONFIG_DIR).toBe(GLOBAL_HOME)
    expect(state.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBe(GLOBAL_HOME)
    expect(state.env?.[CLAUDE_USER_CONFIG_DIR_ENV]).toBe(USER_HOME)
    expect(state.env?.[CLAUDE_PROFILE_POINTER_ENV]).toBe(POINTER_PATH)

    const deletions = assemblePtySpawnEnvDeletions({
      env: state.env,
      callerEnvToDelete: state.args.envToDelete,
      agentTeamsEnvToDelete: [],
      isDaemonHostSpawn: false,
      connectionId: null,
      skipCodexHomeEnv: false,
      stripInheritedOrcaCodexHome: false,
      codexResumeHomeSelected: false,
      explicitClaudeProfilePin: state.args.explicitClaudeProfilePin === true,
      settings: undefined
    })
    expect(deletions.env?.CLAUDE_CONFIG_DIR).toBe(GLOBAL_HOME)
    expect(deletions.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBe(GLOBAL_HOME)
    expect(deletions.envToDelete).not.toContain(CLAUDE_INJECTED_CONFIG_DIR_ENV)
    expect(deletions.envToDelete).not.toContain(CLAUDE_USER_CONFIG_DIR_ENV)
  })

  it('preserves standard global Claude account routing when no explicit profile pin is passed', async () => {
    installGlobalClaudeRouter()
    const state = createRuntimePtySpawnState(makeDepsWithGlobalClaudeAuth(), {
      worktreeId: 'repo-1::/tmp/wt',
      cwd: '/tmp/wt',
      cols: 80,
      rows: 24,
      command: 'claude',
      launchAgent: 'claude',
      env: {}
    })

    const early = await prepareRuntimePtySpawn(state)
    expect(early).toBeNull()
    expect(state.env?.CLAUDE_CONFIG_DIR).toBe(GLOBAL_HOME)
    expect(state.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBe(GLOBAL_HOME)
    expect(state.env?.[CLAUDE_USER_CONFIG_DIR_ENV]).toBe(USER_HOME)
    expect(state.env?.[CLAUDE_PROFILE_POINTER_ENV]).toBe(POINTER_PATH)

    const deletions = assemblePtySpawnEnvDeletions({
      env: state.env,
      callerEnvToDelete: state.args.envToDelete,
      agentTeamsEnvToDelete: [],
      isDaemonHostSpawn: false,
      connectionId: null,
      skipCodexHomeEnv: false,
      stripInheritedOrcaCodexHome: false,
      codexResumeHomeSelected: false,
      explicitClaudeProfilePin: state.args.explicitClaudeProfilePin === true,
      settings: undefined
    })
    expect(deletions.env?.CLAUDE_CONFIG_DIR).toBe(GLOBAL_HOME)
    expect(deletions.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBe(GLOBAL_HOME)
    expect(deletions.envToDelete).not.toContain(CLAUDE_INJECTED_CONFIG_DIR_ENV)
    expect(deletions.envToDelete).not.toContain(CLAUDE_USER_CONFIG_DIR_ENV)
  })
})

import { afterEach, describe, expect, it } from 'vitest'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import type { ClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-router'
import { installClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import { assemblePtySpawnEnvDeletions } from '../spawn/spawn-env-deletions'
import { assemblePtyIpcSpawnEnv } from './spawn-env'
import { preparePtyIpcSpawnPreflight } from './spawn-preflight'
import { createPtyIpcSpawnState } from './spawn-state'
import type { PtySpawnIpcDeps } from './spawn-types'

const GLOBAL_HOME = '/home/dev/.config/orca/claude-profiles/work/home'
const PINNED_HOME = '/home/dev/.config/orca/claude-profiles/personal/home'
const USER_HOME = '/home/dev/.claude'
const POINTER_PATH = '/home/dev/.config/orca/claude-pointer'

function installGlobalClaudeRouter(): void {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: IPC preflight only calls `terminalEnv` on the installed router.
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

function makeIpcSpawnTestDeps(): PtySpawnIpcDeps {
  const noCodexResumeLaunch: PtySpawnIpcDeps['noCodexResumeLaunch'] = (command) => ({
    codexResumeHome: null,
    command,
    notifyResumeUnavailable: false,
    droppedResumeArgv: false,
    providerSession: null
  })
  return {
    getSettings: () => getDefaultSettings('/tmp'),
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
    }),
    prepareCodexResumeHome: () => null,
    resolveCodexResumeLaunch: async (command) => noCodexResumeLaunch(command),
    noCodexResumeLaunch,
    reconcileSharedRuntimeResumeHome: async (resumeHome) => resumeHome.codexHomePath,
    stripSequencedStartupResumeArgv: (env) => env,
    getLocalPtyStartupPromise: () => undefined,
    adoptStablePane: async () => null,
    assertWorkspaceAcceptsNewPty: () => undefined,
    resolvePtySpawnStartupCwd: (_worktreeId, cwd) => cwd,
    transitionSpawnHiddenRendererPtyDeliveryState: () => {},
    trustedTerminalHandleEnv: new Set(),
    sendPtySpawnedToRenderer: () => {},
    syncPtyBackgroundedDelivery: () => {},
    stopReplacedPty: async () => {}
  }
}

afterEach(() => {
  installClaudeProfileRouter(undefined)
})

describe('IPC window PTY spawn explicit Claude profile pin', () => {
  it('preserves an explicit CLAUDE_CONFIG_DIR pin supplied via PtySpawnIpcArgs and strips routing markers on the IPC path', async () => {
    installGlobalClaudeRouter()
    const ctx = createPtyIpcSpawnState(makeIpcSpawnTestDeps(), {
      worktreeId: 'repo-1::/tmp/wt',
      cwd: '/tmp/wt',
      cols: 80,
      rows: 24,
      command: 'claude',
      launchAgent: 'claude',
      env: { CLAUDE_CONFIG_DIR: PINNED_HOME },
      explicitClaudeProfilePin: true
    })

    expect(ctx.explicitClaudeProfilePin).toBe(true)
    await preparePtyIpcSpawnPreflight(ctx)
    await assemblePtyIpcSpawnEnv(ctx)

    expect(ctx.env?.CLAUDE_CONFIG_DIR).toBe(PINNED_HOME)
    expect(ctx.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBeUndefined()
    expect(ctx.env?.[CLAUDE_USER_CONFIG_DIR_ENV]).toBeUndefined()
    expect(ctx.env?.[CLAUDE_PROFILE_POINTER_ENV]).toBe(POINTER_PATH)

    const deletions = assemblePtySpawnEnvDeletions({
      env: ctx.env,
      callerEnvToDelete: ctx.args.envToDelete,
      agentTeamsEnvToDelete: ctx.agentTeamsEnvToDelete ?? [],
      isDaemonHostSpawn: ctx.isDaemonHostSpawn,
      connectionId: ctx.args.connectionId,
      skipCodexHomeEnv: ctx.skipCodexHomeEnv,
      stripInheritedOrcaCodexHome: ctx.stripInheritedOrcaCodexHome,
      codexResumeHomeSelected: ctx.codexResumeHomeSelected,
      explicitClaudeProfilePin: ctx.explicitClaudeProfilePin,
      settings: undefined
    })
    expect(deletions.env?.CLAUDE_CONFIG_DIR).toBe(PINNED_HOME)
    expect(deletions.envToDelete).toContain(CLAUDE_INJECTED_CONFIG_DIR_ENV)
    expect(deletions.envToDelete).toContain(CLAUDE_USER_CONFIG_DIR_ENV)
  })

  it('keeps managed global Claude account precedence on the IPC path when agentDefaultEnv sets CLAUDE_CONFIG_DIR without an explicit pin', async () => {
    installGlobalClaudeRouter()
    const ctx = createPtyIpcSpawnState(makeIpcSpawnTestDeps(), {
      worktreeId: 'repo-1::/tmp/wt',
      cwd: '/tmp/wt',
      cols: 80,
      rows: 24,
      command: 'claude',
      launchAgent: 'claude',
      env: { CLAUDE_CONFIG_DIR: '/home/dev/custom-agent-default-env' }
    })

    await preparePtyIpcSpawnPreflight(ctx)
    await assemblePtyIpcSpawnEnv(ctx)

    expect(ctx.env?.CLAUDE_CONFIG_DIR).toBe(GLOBAL_HOME)
    expect(ctx.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBe(GLOBAL_HOME)
    expect(ctx.env?.[CLAUDE_USER_CONFIG_DIR_ENV]).toBe(USER_HOME)
    expect(ctx.env?.[CLAUDE_PROFILE_POINTER_ENV]).toBe(POINTER_PATH)

    const deletions = assemblePtySpawnEnvDeletions({
      env: ctx.env,
      callerEnvToDelete: ctx.args.envToDelete,
      agentTeamsEnvToDelete: ctx.agentTeamsEnvToDelete ?? [],
      isDaemonHostSpawn: ctx.isDaemonHostSpawn,
      connectionId: ctx.args.connectionId,
      skipCodexHomeEnv: ctx.skipCodexHomeEnv,
      stripInheritedOrcaCodexHome: ctx.stripInheritedOrcaCodexHome,
      codexResumeHomeSelected: ctx.codexResumeHomeSelected,
      explicitClaudeProfilePin: ctx.explicitClaudeProfilePin,
      settings: undefined
    })
    expect(deletions.env?.CLAUDE_CONFIG_DIR).toBe(GLOBAL_HOME)
    expect(deletions.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBe(GLOBAL_HOME)
    expect(deletions.envToDelete).not.toContain(CLAUDE_INJECTED_CONFIG_DIR_ENV)
    expect(deletions.envToDelete).not.toContain(CLAUDE_USER_CONFIG_DIR_ENV)
  })
})

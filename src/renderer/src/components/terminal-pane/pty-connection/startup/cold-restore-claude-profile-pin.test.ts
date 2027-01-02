/** Fork-owned (richarddaros/orca): verifies cold restore derives/propagates explicitClaudeProfilePin while account-switch restart stays unpinned. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store/index'
import { spawnIpcPty } from '../../pty-transport/ipc/ipc-pty-spawn-request'
import { bindBuildColdRestoreAgentResumeStartup } from './cold-restore-resume-startup'
import { bindStartFreshSpawn } from '../spawn/fresh-spawn-start'
import { startDeferredSessionReattach } from '../reattach/deferred-session-reattach-connect'
import type { ConnectPanePtySession } from '../connect-pane-pty-session'
import type { SleepingAgentSessionRecord } from '../../../../../../shared/agent-session/lifecycle/agent-session-resume'
import { resolveAgentAccountRestartResumeStartup } from '@/lib/agent-session/accounts/agent-account-restart-startup'
import { launchSleepingAgentSession } from '@/lib/agent-session/resume/sleeping-agent-session-launch'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from '../../../../../../shared/agent-accounts/claude/claude-profile-routing'

const WORKTREE_ID = 'folder:wt-1'
const TAB_ID = 'tab-1'
const LEAF_ID = '11111111-1111-4111-8111-111111111111'
const PANE_KEY = `${TAB_ID}:${LEAF_ID}`
const EXTERNAL_PROFILE = '/home/dev/.custom-claude-01'
const MANAGED_PROFILE = '/home/dev/.config/orca/claude-profiles/acc-work/home'

function makeSleepingRecord(
  transcriptPath: string,
  launchConfig?: SleepingAgentSessionRecord['launchConfig']
): SleepingAgentSessionRecord {
  return {
    paneKey: PANE_KEY,
    tabId: TAB_ID,
    worktreeId: WORKTREE_ID,
    agent: 'claude',
    providerSession: {
      key: 'session_id',
      id: 'sess-cold-1',
      transcriptPath
    },
    prompt: '',
    state: 'done',
    origin: 'quit',
    capturedAt: 1,
    updatedAt: 1,
    ...(launchConfig ? { launchConfig } : {})
  }
}

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('cold restore Claude profile pin recovery and transport', () => {
  it('derives CLAUDE_CONFIG_DIR + explicitClaudeProfilePin from external transcriptPath and forwards it through connect and spawnIpcPty', async () => {
    const record = makeSleepingRecord(`${EXTERNAL_PROFILE}/projects/-tmp-wt/sess-cold-1.jsonl`, {
      agentArgs: '',
      agentEnv: {}
    })
    const connect = vi.fn(async (_opts: Parameters<typeof spawnIpcPty>[1]) => ({
      id: 'pty-restored-1'
    }))
    const transport = {
      connect,
      getPtyId: () => 'pty-restored-1',
      isConnected: () => true
    }
    const spawn = vi.fn(async (_opts: unknown) => ({ id: 'pty-restored-1' }))
    vi.stubGlobal('window', {
      api: {
        pty: {
          spawn,
          declarePendingPaneSerializer: async () => 1,
          settlePaneSerializer: async () => {},
          clearPendingPaneSerializer: async () => {}
        }
      }
    })

    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: tests cold-restore builder and fresh-spawn connect forwarding on a minimal session bag.
    const session = {
      cacheKey: PANE_KEY,
      pendingSpawnKey: PANE_KEY,
      executionHostId: 'local',
      runtimeEnvironmentId: null,
      pendingStartupCommand: null,
      paneStartup: null,
      tabGeneration: 1,
      transportStreamGeneration: 1,
      authoritativeReattachGeneration: 0,
      cols: 80,
      rows: 24,
      disposed: false,
      userRestart: false,
      worktree: { path: '/tmp/wt' },
      waitTeardowns: [],
      pane: { id: 1, leafId: LEAF_ID, terminal: {} },
      transport,
      transportOptions: {},
      deps: {
        worktreeId: WORKTREE_ID,
        tabId: TAB_ID,
        isVisibleRef: { current: true },
        paneTransportsRef: { current: new Map([[1, transport]]) }
      },
      getSleepingRecordForPane: () => ({ paneKey: PANE_KEY, record }),
      mergeStartupEnvWithPaneIdentity: (env: Record<string, string>) => env,
      shouldDeclareHiddenAtSpawn: () => false,
      clearPaneMode2031State: () => {},
      clearHiddenOutputRestoreState: () => {},
      resetFreshSpawnFollowOutput: () => {},
      groundInputModesForNewProcess: () => {},
      prepareFreshShellViewportForSpawn: () => {},
      finishReattachLiveDataDeferral: () => {},
      clearRegisteredStartupLaunchConfig: () => {},
      registerEffectiveLaunchConfig: () => {},
      noteBoundProcessIncarnation: () => {},
      showSessionRestoredBanner: () => {},
      keepResumeRecordAfterColdRestoreSpawn: () => {},
      bindActivePanePty: () => {},
      reconcilePtySizeAfterSpawn: () => {},
      registerPaneSerializerFor: () => {},
      beginReattachLiveDataDeferral: () => {},
      settlePaneAttachAttempt: () => {},
      reportError: () => {},
      handleReattachResult: async () => true,
      captureTransportOutputCallbacks: () => ({
        generation: 1,
        launchContext: {},
        callbacks: { onError: () => {} }
      })
    } as unknown as ConnectPanePtySession

    bindBuildColdRestoreAgentResumeStartup(session)
    bindStartFreshSpawn(session)

    const startup = session.buildColdRestoreAgentResumeStartup()
    expect(startup).not.toBeNull()
    expect(startup?.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(startup?.launchConfig.agentEnv.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(startup?.explicitClaudeProfilePin).toBe(true)

    await session.startFreshSpawn(startup)
    expect(connect).toHaveBeenCalledWith(
      expect.objectContaining({
        env: expect.objectContaining({ CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE }),
        explicitClaudeProfilePin: true
      })
    )

    const connectCall = connect.mock.calls[0]?.[0]
    expect(connectCall).toBeDefined()
    await spawnIpcPty({ worktreeId: WORKTREE_ID, cwd: '/tmp/wt' }, connectCall!)
    expect(spawn).toHaveBeenCalledWith(
      expect.objectContaining({
        env: expect.objectContaining({ CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE }),
        explicitClaudeProfilePin: true
      })
    )

    // Primary post-reboot reattach path (`startDeferredSessionReattach` -> `buildDeferredReattachConnectFields`).
    connect.mockClear()
    spawn.mockClear()
    startDeferredSessionReattach(session, 'pty-dead-before-reboot')
    await vi.waitFor(() => {
      expect(connect).toHaveBeenCalledTimes(1)
    })
    const reattachConnectCall = connect.mock.calls[0]?.[0]
    expect(reattachConnectCall).toEqual(
      expect.objectContaining({
        sessionId: 'pty-dead-before-reboot',
        env: expect.objectContaining({ CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE }),
        explicitClaudeProfilePin: true
      })
    )
    await spawnIpcPty(
      { worktreeId: WORKTREE_ID, cwd: '/tmp/wt' },
      reattachConnectCall!,
      reattachConnectCall!.sessionId
    )
    expect(spawn).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'pty-dead-before-reboot',
        env: expect.objectContaining({ CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE }),
        explicitClaudeProfilePin: true
      })
    )
  })

  it('launchSleepingAgentSession queues CLAUDE_CONFIG_DIR and explicitClaudeProfilePin for legacy external records', () => {
    const record = makeSleepingRecord(`${EXTERNAL_PROFILE}/projects/-tmp-wt/sess-wake-1.jsonl`, {
      agentArgs: '',
      agentEnv: {}
    })
    useAppStore.setState({
      sleepingAgentSessionsByPaneKey: { [PANE_KEY]: record }
    })

    let launchedTabId: string | undefined
    const launched = launchSleepingAgentSession(record, {
      suppressNavigation: true,
      onSessionLaunched: (tabId) => {
        launchedTabId = tabId
      }
    })
    expect(launched).toBe(true)
    expect(launchedTabId).toBeDefined()
    const pending = useAppStore.getState().pendingStartupByTabId[launchedTabId!]
    expect(pending?.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(pending?.launchConfig?.agentEnv.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(pending?.explicitClaudeProfilePin).toBe(true)
  })

  it('does not inject CLAUDE_CONFIG_DIR from transcriptPath and strips persisted Claude routing env during account-switch restarts', () => {
    for (const dir of [MANAGED_PROFILE, EXTERNAL_PROFILE]) {
      const record = makeSleepingRecord(`${dir}/projects/-tmp-wt/sess-cold-1.jsonl`, {
        agentArgs: '',
        agentEnv: {}
      })
      useAppStore.setState({
        sleepingAgentSessionsByPaneKey: { [PANE_KEY]: record }
      })

      const restart = resolveAgentAccountRestartResumeStartup('claude', {
        tabId: TAB_ID,
        leafId: LEAF_ID,
        worktreeId: WORKTREE_ID
      })
      expect(restart).not.toBeNull()
      expect(restart?.env?.CLAUDE_CONFIG_DIR).toBeUndefined()
      expect(restart?.launchConfig?.agentEnv.CLAUDE_CONFIG_DIR).toBeUndefined()
    }

    const pinnedManagedRecord = makeSleepingRecord(
      `${MANAGED_PROFILE}/projects/-tmp-wt/sess-cold-pinned.jsonl`,
      {
        agentArgs: '',
        agentEnv: {
          CLAUDE_CONFIG_DIR: MANAGED_PROFILE,
          [CLAUDE_INJECTED_CONFIG_DIR_ENV]: MANAGED_PROFILE,
          [CLAUDE_USER_CONFIG_DIR_ENV]: '/home/dev/.claude',
          KEEP_ME: '1'
        }
      }
    )
    useAppStore.setState({
      sleepingAgentSessionsByPaneKey: { [PANE_KEY]: pinnedManagedRecord }
    })

    const restart = resolveAgentAccountRestartResumeStartup('claude', {
      tabId: TAB_ID,
      leafId: LEAF_ID,
      worktreeId: WORKTREE_ID
    })
    expect(restart).not.toBeNull()
    expect(restart?.env?.CLAUDE_CONFIG_DIR).toBeUndefined()
    expect(restart?.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBeUndefined()
    expect(restart?.env?.[CLAUDE_USER_CONFIG_DIR_ENV]).toBeUndefined()
    expect(restart?.env?.KEEP_ME).toBe('1')
    expect(restart?.launchConfig?.agentEnv).toEqual({ KEEP_ME: '1' })
  })
})

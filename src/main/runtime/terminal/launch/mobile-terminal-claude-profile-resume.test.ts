/** Fork-owned (richarddaros/orca): verifies main-owned pane restore and ensureAgentSession propagate CLAUDE_CONFIG_DIR and explicitClaudeProfilePin to PTY spawn. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RuntimePtyController } from '../lifecycle/runtime-pty-controller-contract'
import { setRuntimeDesktopSurface } from '../../construction/runtime-desktop-surface'
import {
  LEAF_A,
  PTY_A,
  REPO,
  TAB_ID,
  WORKTREE_ID,
  setupMainOwnedWorkspace
} from '../layout/main-owned-workspace-runtime-fixture'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import { CLAUDE_INJECTED_CONFIG_DIR_ENV } from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import type { SleepingAgentLaunchConfig } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import type { WorkspaceSessionState } from '../../../../shared/workspace-session/workspace-session-state-types'
import { RpcDispatcher } from '../../rpc/dispatcher'
import { TERMINAL_LIFECYCLE_METHODS } from '../../rpc/methods/terminal/terminal-lifecycle-methods'

vi.mock('../../../../shared/workspace-layout/layout-owner-switch', () => ({
  ORCA_LAYOUT_OWNER_IS_MAIN: true
}))

type RuntimePtySpawnOptions = Parameters<NonNullable<RuntimePtyController['spawn']>>[0]

const TAB = 'tab-claude-restore'
const LEAF = '44444444-4444-4444-8444-444444444444'
const PANE_KEY = `${TAB}:${LEAF}`
const EXTERNAL_PROFILE = '/home/dev/.custom-claude-01'
const MANAGED_PROFILE = '/home/dev/.config/orca/claude-profiles/acc-personal/home'

afterEach(() => {
  setRuntimeDesktopSurface(null)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function runRestoredPaneStart(args: {
  sessionId: string
  transcriptPath: string
  launchConfig?: SleepingAgentLaunchConfig
}): Promise<RuntimePtySpawnOptions | undefined> {
  const fixture = await setupMainOwnedWorkspace()
  const { runtime } = fixture
  type StoreAccess = {
    store: {
      getSettings: () => unknown
      getWorktreeMeta?: () => undefined
      setWorkspaceSession: (next: WorkspaceSessionState) => void
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the shared fixture exposes a minimal store whose settings default to {}.
  const { store } = runtime as unknown as StoreAccess
  store.getSettings = () => getDefaultSettings('/home/dev')
  store.getWorktreeMeta = () => undefined

  const spawned: RuntimePtySpawnOptions[] = []
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: ensureRestoredPaneStarted invokes only spawn, write, kill, and foreground checks.
  runtime.setPtyController({
    spawn: async (opts: RuntimePtySpawnOptions) => {
      spawned.push(opts)
      const current = fixture.session()
      const layout = current.terminalLayoutsByTabId[TAB]!
      store.setWorkspaceSession({
        ...current,
        terminalLayoutsByTabId: {
          ...current.terminalLayoutsByTabId,
          [TAB]: { ...layout, ptyIdsByLeafId: { [LEAF]: 'pty-restored' } }
        }
      })
      return { id: 'pty-restored' }
    },
    write: () => true,
    kill: () => true,
    getForegroundProcess: async () => null
  } as never)

  vi.spyOn(runtime, 'resolveTerminalWorkspaceLaunchScope').mockResolvedValue({
    id: WORKTREE_ID,
    path: REPO.path,
    connectionId: null,
    repo: null,
    folderWorkspace: null
  })

  await runtime.applyLayoutCommand({
    type: 'createTerminalTab',
    workspace: WORKTREE_ID,
    tabId: TAB,
    leafId: LEAF
  })

  const current = fixture.session()
  store.setWorkspaceSession({
    ...current,
    sleepingAgentSessionsByPaneKey: {
      [PANE_KEY]: {
        paneKey: PANE_KEY,
        tabId: TAB,
        worktreeId: WORKTREE_ID,
        agent: 'claude',
        providerSession: {
          key: 'session_id',
          id: args.sessionId,
          transcriptPath: args.transcriptPath
        },
        prompt: '',
        state: 'done',
        origin: 'quit',
        capturedAt: 1,
        updatedAt: 1,
        ...(args.launchConfig ? { launchConfig: args.launchConfig } : {})
      }
    }
  })

  const started = await runtime.ensureRestoredPaneStarted({
    worktreeId: WORKTREE_ID,
    tabId: TAB,
    leafId: LEAF
  })
  expect(started?.id).toBe('pty-restored')
  return spawned[0]
}

describe('main ensureRestoredPaneStarted Claude profile pin recovery', () => {
  it('derives CLAUDE_CONFIG_DIR and explicitClaudeProfilePin from external transcriptPath for legacy empty-env and missing-launchConfig records', async () => {
    const fromEmptyEnv = await runRestoredPaneStart({
      sessionId: 'sess-legacy-1',
      transcriptPath: `${EXTERNAL_PROFILE}/projects/-workspace/sess-legacy-1.jsonl`,
      launchConfig: { agentArgs: '', agentEnv: {} }
    })
    expect(fromEmptyEnv?.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(fromEmptyEnv?.launchConfig?.agentEnv.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(fromEmptyEnv?.explicitClaudeProfilePin).toBe(true)

    const fromMissingLaunchConfig = await runRestoredPaneStart({
      sessionId: 'sess-legacy-2',
      transcriptPath: `${EXTERNAL_PROFILE}/projects/-workspace/sess-legacy-2.jsonl`
    })
    expect(fromMissingLaunchConfig?.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(fromMissingLaunchConfig?.launchConfig?.agentEnv.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(fromMissingLaunchConfig?.explicitClaudeProfilePin).toBe(true)
  })

  it('preserves recorded managed profile pins while leaving unpinned default and managed sessions unpinned', async () => {
    const recordedManagedPin = await runRestoredPaneStart({
      sessionId: 'sess-managed-pin',
      transcriptPath: `${MANAGED_PROFILE}/projects/-workspace/sess-managed-pin.jsonl`,
      launchConfig: { agentArgs: '', agentEnv: { CLAUDE_CONFIG_DIR: MANAGED_PROFILE } }
    })
    expect(recordedManagedPin?.env?.CLAUDE_CONFIG_DIR).toBe(MANAGED_PROFILE)
    expect(recordedManagedPin?.explicitClaudeProfilePin).toBe(true)

    const unpinnedManaged = await runRestoredPaneStart({
      sessionId: 'sess-managed-normal',
      transcriptPath: `${MANAGED_PROFILE}/projects/-workspace/sess-managed-normal.jsonl`,
      launchConfig: { agentArgs: '', agentEnv: {} }
    })
    expect(unpinnedManaged?.env?.CLAUDE_CONFIG_DIR).toBeUndefined()
    expect(unpinnedManaged?.explicitClaudeProfilePin).toBeUndefined()

    const unpinnedDefault = await runRestoredPaneStart({
      sessionId: 'sess-default',
      transcriptPath: '/home/dev/.claude/projects/-workspace/sess-default.jsonl'
    })
    expect(unpinnedDefault?.env?.CLAUDE_CONFIG_DIR).toBeUndefined()
    expect(unpinnedDefault?.explicitClaudeProfilePin).toBeUndefined()
  })

  it('ensureAgentSession pins external transcripts and explicit accountEnv without inferring a pin from settings.agentDefaultEnv', async () => {
    const fixture = await setupMainOwnedWorkspace()
    const { runtime } = fixture
    type StoreAccess = {
      store: {
        getSettings: () => unknown
        getWorktreeMeta?: () => undefined
        setWorkspaceSession: (next: WorkspaceSessionState) => void
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the shared fixture exposes a minimal store whose settings default to {}.
    const { store } = runtime as unknown as StoreAccess
    store.getSettings = () => ({
      ...getDefaultSettings('/home/dev'),
      agentDefaultEnv: { claude: { CLAUDE_CONFIG_DIR: '/home/dev/custom-agent-default' } }
    })
    store.getWorktreeMeta = () => undefined

    const spawned: RuntimePtySpawnOptions[] = []
    let nextId = 1
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: ensureAgentSession invokes only spawn, write, kill, and foreground checks.
    runtime.setPtyController({
      spawn: async (opts: RuntimePtySpawnOptions) => {
        const id = `pty-ensured-${nextId++}`
        spawned.push(opts)
        if (opts.tabId && opts.leafId) {
          const current = fixture.session()
          const layout = current.terminalLayoutsByTabId[opts.tabId]
          if (layout) {
            store.setWorkspaceSession({
              ...current,
              terminalLayoutsByTabId: {
                ...current.terminalLayoutsByTabId,
                [opts.tabId]: { ...layout, ptyIdsByLeafId: { [opts.leafId]: id } }
              }
            })
          }
        }
        return { id }
      },
      write: () => true,
      kill: () => true,
      getForegroundProcess: async () => null
    } as never)

    vi.spyOn(runtime, 'resolveTerminalWorkspaceLaunchScope').mockResolvedValue({
      id: WORKTREE_ID,
      path: REPO.path,
      connectionId: null,
      repo: null,
      folderWorkspace: null
    })

    const placements = [
      { tabId: 'tab-ensure-1', leafId: '55555555-5555-4555-8555-555555555551' },
      { tabId: 'tab-ensure-2', leafId: '55555555-5555-4555-8555-555555555552' },
      { tabId: 'tab-ensure-3', leafId: '55555555-5555-4555-8555-555555555553' },
      { tabId: 'tab-ensure-4', leafId: '55555555-5555-4555-8555-555555555554' }
    ] as const
    for (const placement of placements) {
      await runtime.applyLayoutCommand({
        type: 'createTerminalTab',
        workspace: WORKTREE_ID,
        ...placement
      })
    }

    await runtime.ensureAgentSession({
      kind: 'explicit',
      worktree: `id:${WORKTREE_ID}`,
      agent: 'claude',
      placement: placements[0],
      providerSession: {
        key: 'session_id',
        id: 'sess-ensure-ext',
        transcriptPath: `${EXTERNAL_PROFILE}/projects/-workspace/sess-ensure-ext.jsonl`
      }
    })
    expect(spawned[0]?.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(spawned[0]?.launchConfig?.agentEnv.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(spawned[0]?.explicitClaudeProfilePin).toBe(true)

    await runtime.ensureAgentSession({
      kind: 'explicit',
      worktree: `id:${WORKTREE_ID}`,
      agent: 'claude',
      placement: placements[1],
      providerSession: {
        key: 'session_id',
        id: 'sess-ensure-default',
        transcriptPath: '/home/dev/.claude/projects/-workspace/sess-ensure-default.jsonl'
      }
    })
    expect(spawned[1]?.explicitClaudeProfilePin).toBeUndefined()

    await runtime.ensureAgentSession({
      kind: 'explicit',
      worktree: `id:${WORKTREE_ID}`,
      agent: 'claude',
      placement: placements[2],
      providerSession: {
        key: 'session_id',
        id: 'sess-ensure-account-env'
      },
      accountEnv: { CLAUDE_CONFIG_DIR: MANAGED_PROFILE }
    })
    expect(spawned[2]?.env?.CLAUDE_CONFIG_DIR).toBe(MANAGED_PROFILE)
    expect(spawned[2]?.launchConfig?.agentEnv.CLAUDE_CONFIG_DIR).toBe(MANAGED_PROFILE)
    expect(spawned[2]?.explicitClaudeProfilePin).toBe(true)

    await runtime.ensureAgentSession({
      kind: 'explicit',
      worktree: `id:${WORKTREE_ID}`,
      agent: 'claude',
      placement: placements[3],
      providerSession: {
        key: 'session_id',
        id: 'sess-ensure-wsl-overlay',
        transcriptPath: `${EXTERNAL_PROFILE}/projects/-workspace/sess-ensure-wsl-overlay.jsonl`
      },
      accountEnv: {
        CLAUDE_CONFIG_DIR: MANAGED_PROFILE,
        [CLAUDE_INJECTED_CONFIG_DIR_ENV]: MANAGED_PROFILE,
        CODEX_HOME: '/home/dev/.codex-work'
      }
    })
    expect(spawned[3]?.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(spawned[3]?.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBeUndefined()
    expect(spawned[3]?.env?.CODEX_HOME).toBe('/home/dev/.codex-work')
    expect(spawned[3]?.launchConfig?.agentEnv.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(spawned[3]?.explicitClaudeProfilePin).toBe(true)
  })

  it('restartAgentPaneInPlace strips CLAUDE_CONFIG_DIR pin for account switch while keeping it for non-switch restarts', async () => {
    const runRestart = async (forAccountSwitch: boolean) => {
      const fixture = await setupMainOwnedWorkspace()
      const { runtime } = fixture
      type StoreAccess = {
        store: {
          getSettings: () => unknown
          getWorktreeMeta?: () => undefined
          setWorkspaceSession: (next: WorkspaceSessionState) => void
        }
      }
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the shared fixture exposes a minimal store whose settings default to {}.
      const { store } = runtime as unknown as StoreAccess
      store.getSettings = () => getDefaultSettings('/home/dev')
      store.getWorktreeMeta = () => undefined

      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the shared fixture returns the live RuntimePtyWorktreeRecord stored in ptysById.
      const ptyRecord = fixture.ptyRecord(PTY_A) as unknown as {
        launchConfig?: SleepingAgentLaunchConfig
      }
      ptyRecord.launchConfig = {
        agentArgs: '',
        agentEnv: { CLAUDE_CONFIG_DIR: MANAGED_PROFILE, KEEP_ME: '1' }
      }

      const spawned: RuntimePtySpawnOptions[] = []
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: restartAgentPaneInPlace invokes only stopAndWait, spawn, write, kill, and foreground checks.
      runtime.setPtyController({
        stopAndWait: async () => true,
        spawn: async (opts: RuntimePtySpawnOptions) => {
          spawned.push(opts)
          const current = fixture.session()
          const layout = current.terminalLayoutsByTabId[TAB_ID]!
          store.setWorkspaceSession({
            ...current,
            terminalLayoutsByTabId: {
              ...current.terminalLayoutsByTabId,
              [TAB_ID]: { ...layout, ptyIdsByLeafId: { [LEAF_A]: 'pty-restarted' } }
            }
          })
          return { id: 'pty-restarted' }
        },
        write: () => true,
        kill: () => true,
        getForegroundProcess: async () => 'claude'
      } as never)

      vi.spyOn(runtime, 'resolveTerminalWorkspaceLaunchScope').mockResolvedValue({
        id: WORKTREE_ID,
        path: REPO.path,
        connectionId: null,
        repo: null,
        folderWorkspace: null
      })

      const result = await runtime.restartAgentPaneInPlace(
        PTY_A,
        {
          agent: 'claude',
          providerSession: {
            key: 'session_id',
            id: 'sess-restart-1',
            transcriptPath: `${MANAGED_PROFILE}/projects/-workspace/sess-restart-1.jsonl`
          }
        },
        undefined,
        undefined,
        forAccountSwitch ? { forAccountSwitch: true } : undefined
      )
      expect(result).toEqual({ ok: true, ptyId: 'pty-restarted' })
      return spawned[0]
    }

    const accountSwitchSpawn = await runRestart(true)
    expect(accountSwitchSpawn?.explicitClaudeProfilePin).toBeUndefined()
    expect(accountSwitchSpawn?.env?.CLAUDE_CONFIG_DIR).toBeUndefined()
    expect(accountSwitchSpawn?.env?.KEEP_ME).toBe('1')
    expect(accountSwitchSpawn?.launchConfig?.agentEnv).toEqual({ KEEP_ME: '1' })

    const mcpStaleSpawn = await runRestart(false)
    expect(mcpStaleSpawn?.explicitClaudeProfilePin).toBe(true)
    expect(mcpStaleSpawn?.env?.CLAUDE_CONFIG_DIR).toBe(MANAGED_PROFILE)
    expect(mcpStaleSpawn?.env?.KEEP_ME).toBe('1')
    expect(mcpStaleSpawn?.launchConfig?.agentEnv).toEqual({
      CLAUDE_CONFIG_DIR: MANAGED_PROFILE,
      KEEP_ME: '1'
    })
  })

  it('createMobileSessionTerminal forwards explicitClaudeProfilePin to headless PTY spawn', async () => {
    const fixture = await setupMainOwnedWorkspace()
    const { runtime } = fixture
    type StoreAccess = {
      store: {
        getSettings: () => unknown
        getWorktreeMeta?: () => undefined
        setWorkspaceSession: (next: WorkspaceSessionState) => void
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the shared fixture exposes a minimal store whose settings default to {}.
    const { store } = runtime as unknown as StoreAccess
    store.getSettings = () => getDefaultSettings('/home/dev')
    store.getWorktreeMeta = () => undefined

    const spawned: RuntimePtySpawnOptions[] = []
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: createMobileSessionTerminal invokes only spawn, write, kill, and foreground checks.
    runtime.setPtyController({
      spawn: async (opts: RuntimePtySpawnOptions) => {
        spawned.push(opts)
        if (opts.tabId && opts.leafId) {
          const current = fixture.session()
          store.setWorkspaceSession({
            ...current,
            tabsByWorktree: {
              ...current.tabsByWorktree,
              [WORKTREE_ID]: [
                ...(current.tabsByWorktree[WORKTREE_ID] ?? []),
                {
                  id: opts.tabId,
                  ptyId: 'pty-mobile-pin',
                  worktreeId: WORKTREE_ID,
                  title: 'Terminal',
                  customTitle: null,
                  color: null,
                  sortOrder: 1,
                  createdAt: 2
                }
              ]
            },
            terminalLayoutsByTabId: {
              ...current.terminalLayoutsByTabId,
              [opts.tabId]: {
                root: { type: 'leaf', leafId: opts.leafId },
                activeLeafId: opts.leafId,
                expandedLeafId: null,
                ptyIdsByLeafId: { [opts.leafId]: 'pty-mobile-pin' }
              }
            }
          })
        }
        return { id: 'pty-mobile-pin' }
      },
      write: () => true,
      kill: () => true,
      getForegroundProcess: async () => null
    } as never)

    vi.spyOn(runtime, 'resolveTerminalWorkspaceLaunchScope').mockResolvedValue({
      id: WORKTREE_ID,
      path: REPO.path,
      connectionId: null,
      repo: null,
      folderWorkspace: null
    })

    await runtime.createMobileSessionTerminal(`id:${WORKTREE_ID}`, {
      person: 'owner',
      command: 'claude --resume sess-remote-1',
      env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE },
      explicitClaudeProfilePin: true,
      launchAgent: 'claude',
      launchConfig: { agentArgs: '', agentEnv: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE } }
    })
    expect(spawned[0]?.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(spawned[0]?.explicitClaudeProfilePin).toBe(true)
  })

  it('createMobileSessionTerminal hidden-renderer fallback forwards explicitClaudeProfilePin to PTY spawn', async () => {
    vi.useFakeTimers()
    const fixture = await setupMainOwnedWorkspace()
    const { runtime } = fixture
    type StoreAccess = {
      store: {
        getSettings: () => unknown
        getWorktreeMeta?: () => undefined
        setWorkspaceSession: (next: WorkspaceSessionState) => void
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the shared fixture exposes a minimal store whose settings default to {}.
    const { store } = runtime as unknown as StoreAccess
    store.getSettings = () => getDefaultSettings('/home/dev')
    store.getWorktreeMeta = () => undefined

    const hiddenTabId = 'tab-hidden-renderer'
    const hiddenLeafId = '66666666-6666-4666-8666-666666666666'
    const rendererPayloads: object[] = []
    setRuntimeDesktopSurface({
      showNotification: () => false,
      hasWindow: (windowId: number) => windowId === 1,
      hasLiveRenderer: (windowId: number) => windowId === 1,
      sendToWindow: () => true,
      requestRenderer: async (_windowId, request) => {
        rendererPayloads.push(request.payload)
        await runtime.applyLayoutCommand({
          type: 'createTerminalTab',
          workspace: WORKTREE_ID,
          tabId: hiddenTabId,
          leafId: hiddenLeafId
        })
        // Publish a pending terminal shell (ptyId: null) as a hidden renderer does before spawn.
        await runtime.syncWindowGraph(1, {
          tabs: [],
          leaves: [],
          mobileSessionTabs: [
            {
              worktree: WORKTREE_ID,
              publicationEpoch: 'epoch-hidden',
              snapshotVersion: 1,
              activeGroupId: 'group-1',
              activeTabId: `${hiddenTabId}::${hiddenLeafId}`,
              activeTabType: 'terminal',
              tabGroups: [{ id: 'group-1', tabOrder: [hiddenTabId], activeTabId: hiddenTabId }],
              tabs: [
                {
                  type: 'terminal',
                  id: `${hiddenTabId}::${hiddenLeafId}`,
                  title: 'Terminal',
                  parentTabId: hiddenTabId,
                  leafId: hiddenLeafId,
                  ptyId: null,
                  isActive: true
                }
              ]
            }
          ]
        })
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: requestRenderer is generic on the caller's reply type; this matches terminal:tabCreateReply.
        return { requestId: 'req-hidden', tabId: hiddenTabId, title: 'Terminal' } as never
      }
    })
    runtime.attachWindow(1)
    await runtime.syncWindowGraph(1, { tabs: [], leaves: [] })

    const spawned: RuntimePtySpawnOptions[] = []
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: createMobileSessionTerminal fallback invokes only spawn, write, kill, and foreground checks.
    runtime.setPtyController({
      spawn: async (opts: RuntimePtySpawnOptions) => {
        spawned.push(opts)
        const current = fixture.session()
        const layout = current.terminalLayoutsByTabId[hiddenTabId]!
        store.setWorkspaceSession({
          ...current,
          terminalLayoutsByTabId: {
            ...current.terminalLayoutsByTabId,
            [hiddenTabId]: { ...layout, ptyIdsByLeafId: { [hiddenLeafId]: 'pty-hidden-fallback' } }
          }
        })
        return { id: 'pty-hidden-fallback' }
      },
      write: () => true,
      kill: () => true,
      getForegroundProcess: async () => null
    } as never)

    vi.spyOn(runtime, 'resolveTerminalWorkspaceLaunchScope').mockResolvedValue({
      id: WORKTREE_ID,
      path: REPO.path,
      connectionId: null,
      repo: null,
      folderWorkspace: null
    })

    const createPromise = runtime.createMobileSessionTerminal(`id:${WORKTREE_ID}`, {
      person: 'owner',
      command: 'claude --resume sess-hidden-1',
      env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE },
      explicitClaudeProfilePin: true,
      launchAgent: 'claude',
      launchConfig: { agentArgs: '', agentEnv: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE } }
    })
    await vi.advanceTimersByTimeAsync(1_500)
    await createPromise

    expect(rendererPayloads[0]).toEqual(
      expect.objectContaining({
        env: expect.objectContaining({ CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE }),
        explicitClaudeProfilePin: true
      })
    )
    expect(spawned[0]?.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(spawned[0]?.explicitClaudeProfilePin).toBe(true)
  })

  it('terminal.create RPC non-windowTab handler forwards explicitClaudeProfilePin to runtime.createTerminal', async () => {
    const fixture = await setupMainOwnedWorkspace()
    const { runtime } = fixture
    const createTerminalSpy = vi.spyOn(runtime, 'createTerminal').mockResolvedValue({
      handle: 'term_rpc_pin',
      ptyId: 'pty-rpc-pin',
      worktreeId: WORKTREE_ID,
      tabId: TAB_ID,
      title: 'Terminal'
    })
    const dispatcher = new RpcDispatcher({ runtime, methods: TERMINAL_LIFECYCLE_METHODS })

    const pinnedReply = await dispatcher.dispatch({
      id: 'create-pinned',
      authToken: 'local',
      method: 'terminal.create',
      params: {
        worktree: `id:${WORKTREE_ID}`,
        command: 'claude --resume sess-rpc-1',
        env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE },
        explicitClaudeProfilePin: true
      }
    })
    expect(pinnedReply.ok).toBe(true)
    expect(createTerminalSpy).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      expect.objectContaining({
        env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE },
        explicitClaudeProfilePin: true
      })
    )

    const unpinnedReply = await dispatcher.dispatch({
      id: 'create-unpinned',
      authToken: 'local',
      method: 'terminal.create',
      params: {
        worktree: `id:${WORKTREE_ID}`,
        command: 'claude --resume sess-rpc-2',
        env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE }
      }
    })
    expect(unpinnedReply.ok).toBe(true)
    expect(createTerminalSpy.mock.calls[1]?.[1]?.explicitClaudeProfilePin).toBeUndefined()
  })
})

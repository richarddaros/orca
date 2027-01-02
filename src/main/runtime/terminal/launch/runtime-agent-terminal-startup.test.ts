import type { PathLike } from 'node:fs'
import type * as fsPromises from 'node:fs/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import type { RuntimeStore } from '../../construction/runtime-store-contract'
import type { TerminalWorkspaceLaunchScope } from '../../orchestration/terminal-authority/structured-sessions/runtime-legacy-worker-terminal-recovery-types'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import {
  resolveAgentTerminalCreateOptions,
  withHostAccountLaunchEnv
} from './runtime-agent-terminal-startup'

const gitBashProbe = vi.hoisted(() => ({ access: vi.fn<(path: string) => Promise<void>>() }))

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof fsPromises>()
  return {
    ...actual,
    access: (path: PathLike, mode?: number) =>
      String(path).toLowerCase().endsWith('bash.exe')
        ? gitBashProbe.access(String(path))
        : actual.access(path, mode)
  }
})

const NO_SUCH_FILE = Object.assign(new Error('ENOENT: no such file or directory'), {
  code: 'ENOENT'
})
const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform')

let releaseProbe: (() => void) | undefined
// The fake clock; each test starts 60 seconds after the previous one (see beforeEach).
let fakeNow = Date.now()

function setHostPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, 'platform', { configurable: true, value: platform })
}

// A scope without a repo has no project runtime, so only its path and the settings decide the launch.
function folderScope(path: string): TerminalWorkspaceLaunchScope {
  return { id: `folder:${path}`, path, connectionId: null, repo: null, folderWorkspace: null }
}

function settingsWith(overrides: Partial<GlobalSettings>): GlobalSettings {
  return { ...getDefaultSettings('/home/me'), ...overrides }
}

function createAgentTerminal(scope: TerminalWorkspaceLaunchScope, settings: GlobalSettings) {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: these launches read only settings from the store
  const store = { getSettings: () => settings } as unknown as RuntimeStore
  return resolveAgentTerminalCreateOptions(
    scope,
    { startupAgent: 'claude' },
    { store, hostIdentity: 'local', toSessionOptions: () => undefined }
  )
}

describe('Git Bash probe for agent terminal launches', () => {
  beforeEach(() => {
    // The availability cache lasts 30 seconds. Advance from the previous test's clock, not from real time:
    // an answer cached during a test is stamped with the faked time, so a real-time reset would keep it fresh.
    fakeNow += 60_000
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(fakeNow)
    vi.stubEnv('ProgramFiles', 'C:\\Program Files')
    gitBashProbe.access.mockReset()
    gitBashProbe.access.mockRejectedValue(NO_SUCH_FILE)
  })

  afterEach(() => {
    releaseProbe?.()
    releaseProbe = undefined
    vi.useRealTimers()
    vi.unstubAllEnvs()
    if (realPlatform) {
      Object.defineProperty(process, 'platform', realPlatform)
    }
  })

  // Both UNC spellings of a WSL folder; each must skip the probe.
  it.each([['\\\\wsl.localhost\\Ubuntu\\home\\me\\repo'], ['\\\\wsl$\\Ubuntu\\home\\me\\repo']])(
    'does not wait for the Git Bash probe for the WSL folder %s',
    async (wslPath) => {
      setHostPlatform('win32')
      gitBashProbe.access.mockReturnValueOnce(
        new Promise<void>((_resolve, reject) => {
          releaseProbe = () => reject(NO_SUCH_FILE)
        })
      )

      const created = await createAgentTerminal(
        folderScope(wslPath),
        settingsWith({ terminalWindowsShell: 'git-bash' })
      )

      expect(created.launchRuntime?.platform).toBe('linux')
    }
  )

  it('still waits for the Git Bash probe before a Windows-host launch', async () => {
    setHostPlatform('win32')
    gitBashProbe.access.mockReturnValueOnce(
      new Promise<void>((_resolve, reject) => {
        releaseProbe = () => reject(NO_SUCH_FILE)
      })
    )
    let settled = false

    const launch = createAgentTerminal(
      folderScope('C:\\Users\\me\\repo'),
      settingsWith({ terminalWindowsShell: 'git-bash' })
    ).finally(() => {
      settled = true
    })
    // Let every step that doesn't wait on the probe run before checking.
    await new Promise((resolve) => setImmediate(resolve))
    expect(gitBashProbe.access).toHaveBeenCalled()
    expect(settled).toBe(false)

    releaseProbe?.()
    expect((await launch).launchRuntime?.platform).toBe('win32')
  })
})

describe('withHostAccountLaunchEnv', () => {
  const hostEnv = {
    CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/acc-work/home',
    [CLAUDE_INJECTED_CONFIG_DIR_ENV]: '/home/dev/.config/orca/claude-profiles/acc-work/home',
    [CLAUDE_USER_CONFIG_DIR_ENV]: '/home/dev/.claude',
    [CLAUDE_PROFILE_POINTER_ENV]: '/home/dev/.config/orca/claude-pointer'
  }

  it('clears host-injected Claude markers and propagates explicitClaudeProfilePin from accountEnv', () => {
    const merged = withHostAccountLaunchEnv(
      {
        accountEnv: {
          CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/acc-work/home'
        }
      },
      { env: { EXISTING: '1' } },
      hostEnv
    )

    expect(merged.explicitClaudeProfilePin).toBe(true)
    expect(merged.env?.CLAUDE_CONFIG_DIR).toBe(
      '/home/dev/.config/orca/claude-profiles/acc-work/home'
    )
    expect(merged.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBeUndefined()
    expect(merged.env?.[CLAUDE_USER_CONFIG_DIR_ENV]).toBeUndefined()
    expect(merged.env?.[CLAUDE_PROFILE_POINTER_ENV]).toBe('/home/dev/.config/orca/claude-pointer')

    const withoutHostOverlay = withHostAccountLaunchEnv(
      {
        accountEnv: {
          CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/acc-personal/home'
        }
      },
      { env: { CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/acc-personal/home' } },
      {}
    )
    expect(withoutHostOverlay.explicitClaudeProfilePin).toBe(true)
  })

  it('clears host-injected Claude markers when worktree create forwards explicitClaudeProfilePin', () => {
    const merged = withHostAccountLaunchEnv(
      {
        env: {
          CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/acc-personal/home'
        },
        explicitClaudeProfilePin: true
      },
      { env: {} },
      hostEnv
    )

    expect(merged.explicitClaudeProfilePin).toBe(true)
    expect(merged.env?.CLAUDE_CONFIG_DIR).toBe(
      '/home/dev/.config/orca/claude-profiles/acc-personal/home'
    )
    expect(merged.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBeUndefined()
    expect(merged.env?.[CLAUDE_USER_CONFIG_DIR_ENV]).toBeUndefined()
  })

  it('does not treat unflagged requested.env CLAUDE_CONFIG_DIR (e.g. agentDefaultEnv) as an explicit pin', () => {
    const merged = withHostAccountLaunchEnv(
      {
        env: {
          CLAUDE_CONFIG_DIR: '/home/dev/custom-default-claude'
        }
      },
      { env: {} },
      hostEnv
    )

    expect(merged.explicitClaudeProfilePin).toBeUndefined()
    expect(merged.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBe(
      '/home/dev/.config/orca/claude-profiles/acc-work/home'
    )
    expect(merged.env?.[CLAUDE_USER_CONFIG_DIR_ENV]).toBe('/home/dev/.claude')
  })

  it('sets explicitClaudeProfilePin from resolveAgentTerminalCreateOptions only when accountEnv pins CLAUDE_CONFIG_DIR', async () => {
    const settings = settingsWith({
      agentDefaultEnv: { claude: { CLAUDE_CONFIG_DIR: '/home/dev/custom-default-claude' } }
    })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: launch resolution reads only settings from the store.
    const store = { getSettings: () => settings } as unknown as RuntimeStore
    const scope = folderScope('/tmp/wt')
    const host = { store, hostIdentity: 'local', toSessionOptions: () => undefined }

    const fromDefaultEnvOnly = await resolveAgentTerminalCreateOptions(
      scope,
      { startupAgent: 'claude' },
      host
    )
    expect(fromDefaultEnvOnly.env?.CLAUDE_CONFIG_DIR).toBe('/home/dev/custom-default-claude')
    expect(fromDefaultEnvOnly.launchConfig?.agentEnv).toEqual({
      CLAUDE_CONFIG_DIR: '/home/dev/custom-default-claude'
    })
    expect(fromDefaultEnvOnly.explicitClaudeProfilePin).toBeUndefined()

    const fromAccountEnvPin = await resolveAgentTerminalCreateOptions(
      scope,
      {
        startupAgent: 'claude',
        accountEnv: {
          CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/personal/home',
          TRANSIENT_ACCOUNT_VAR: 'do-not-persist'
        }
      },
      host
    )
    expect(fromAccountEnvPin.env?.CLAUDE_CONFIG_DIR).toBe(
      '/home/dev/.config/orca/claude-profiles/personal/home'
    )
    expect(fromAccountEnvPin.launchConfig?.agentEnv).toEqual({
      CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/personal/home'
    })
    expect(fromAccountEnvPin.explicitClaudeProfilePin).toBe(true)
  })
})

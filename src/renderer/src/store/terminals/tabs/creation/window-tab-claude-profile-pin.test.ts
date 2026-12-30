import { afterEach, describe, expect, it, vi } from 'vitest'
import { spawnIpcPty } from '@/components/terminal-pane/pty-transport/ipc/ipc-pty-spawn-request'
import { windowTabStartupParams } from './window-tab-start-request'

const PINNED_HOME = '/home/dev/.config/orca/claude-profiles/personal/home'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('window startup handoff explicitClaudeProfilePin transport', () => {
  it('forwards explicitClaudeProfilePin through windowTabStartupParams and spawnIpcPty', async () => {
    const paramsWithPin = windowTabStartupParams({
      command: 'claude',
      env: { CLAUDE_CONFIG_DIR: PINNED_HOME },
      explicitClaudeProfilePin: true
    })
    expect(paramsWithPin.explicitClaudeProfilePin).toBe(true)

    const paramsWithoutPin = windowTabStartupParams({
      command: 'claude',
      env: { CLAUDE_CONFIG_DIR: '/home/dev/custom-agent-default-env' }
    })
    expect(paramsWithoutPin.explicitClaudeProfilePin).toBeUndefined()

    const spawn = vi.fn(async (_opts: unknown) => ({ id: 'pty-1' }))
    vi.stubGlobal('window', { api: { pty: { spawn } } })

    await spawnIpcPty(
      {
        worktreeId: 'repo-1::/tmp/wt',
        cwd: '/tmp/wt',
        command: 'claude',
        env: { CLAUDE_CONFIG_DIR: PINNED_HOME },
        explicitClaudeProfilePin: true
      },
      { url: '', cols: 80, rows: 24, callbacks: {} }
    )
    expect(spawn).toHaveBeenCalledWith(
      expect.objectContaining({
        env: { CLAUDE_CONFIG_DIR: PINNED_HOME },
        explicitClaudeProfilePin: true
      })
    )

    spawn.mockClear()
    await spawnIpcPty(
      {
        worktreeId: 'repo-1::/tmp/wt',
        cwd: '/tmp/wt',
        command: 'claude',
        env: { CLAUDE_CONFIG_DIR: '/home/dev/custom-agent-default-env' }
      },
      { url: '', cols: 80, rows: 24, callbacks: {} }
    )
    expect(spawn).toHaveBeenCalledWith(
      expect.not.objectContaining({ explicitClaudeProfilePin: true })
    )
  })
})

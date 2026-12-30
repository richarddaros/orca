import { afterEach, describe, expect, it, vi } from 'vitest'
import type { HandlerContext } from '../dispatch/dispatch'
import type { RuntimeClient } from '../runtime/client'
import { WORKTREE_SLEEP_HANDLERS } from './worktree-sleep'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('CLI `orca worktree sleep`', () => {
  it('calls worktree.sleep with the resolved selector and prints JSON output', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const call = vi.fn(async () => ({
      ok: true,
      runtimeId: 'local-rt',
      result: {
        worktreeId: 'repo-1::/tmp/wt-1',
        chatFailed: false,
        receipts: []
      }
    }))
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: worktree sleep calls only `call` on RuntimeClient.
    const client = { call, isRemote: false } as unknown as RuntimeClient
    const ctx: HandlerContext = {
      flags: new Map([['worktree', 'branch:feat/sleep-test']]),
      client,
      cwd: '/tmp/repo',
      json: true
    }

    await WORKTREE_SLEEP_HANDLERS['worktree sleep']!(ctx)

    expect(call).toHaveBeenCalledWith('worktree.sleep', { worktree: 'branch:feat/sleep-test' })
    expect(logSpy).toHaveBeenCalledTimes(1)
    const printed = JSON.parse(String(logSpy.mock.calls[0]?.[0]))
    expect(printed.result.worktreeId).toBe('repo-1::/tmp/wt-1')
  })

  it('requires --worktree', async () => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: fails before invoking RuntimeClient.
    const client = { call: vi.fn(), isRemote: false } as unknown as RuntimeClient
    const ctx: HandlerContext = {
      flags: new Map(),
      client,
      cwd: '/tmp/repo',
      json: true
    }

    await expect(WORKTREE_SLEEP_HANDLERS['worktree sleep']!(ctx)).rejects.toThrow('--worktree')
  })
})

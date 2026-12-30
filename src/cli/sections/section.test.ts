import { afterEach, describe, expect, it, vi } from 'vitest'
import type { HandlerContext } from '../dispatch/dispatch'
import type { RuntimeClient } from '../runtime/client'
import { SECTION_HANDLERS } from './section'

function makeContext(overrides: {
  flags?: Record<string, string | boolean>
  callImpl?: (method: string, params?: unknown) => Promise<unknown>
  isRemote?: boolean
}): { ctx: HandlerContext; call: ReturnType<typeof vi.fn> } {
  const call = vi.fn(
    overrides.callImpl ??
      (async () => ({
        ok: true,
        runtimeId: 'local-rt',
        result: { version: 1, sections: [] }
      }))
  )
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: section handlers call only `call` and read `isRemote` on RuntimeClient.
  const client = {
    call,
    isRemote: overrides.isRemote ?? false
  } as unknown as RuntimeClient
  return {
    call,
    ctx: {
      flags: new Map(Object.entries(overrides.flags ?? {})),
      client,
      cwd: '/tmp/repo',
      json: true
    }
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('CLI `orca section` handlers', () => {
  it('resolves --worktree to a host-qualified memberKey and forwards --create-if-missing on assign', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const { ctx, call } = makeContext({
      flags: {
        section: 'Alertas Slack',
        worktree: 'branch:feat/slack',
        'create-if-missing': true
      },
      callImpl: async (method) => {
        if (method === 'worktree.show') {
          return {
            ok: true,
            runtimeId: 'local-rt',
            result: {
              worktree: {
                id: 'repo-1::/tmp/wt-slack',
                hostId: 'ssh:box',
                isPinned: true
              }
            }
          }
        }
        return {
          ok: true,
          runtimeId: 'local-rt',
          result: {
            version: 1,
            section: {
              id: 's-1',
              name: 'Alertas Slack',
              members: ['ssh:box|repo-1::/tmp/wt-slack']
            },
            memberKey: 'ssh:box|repo-1::/tmp/wt-slack',
            created: true,
            unpinned: true,
            sections: []
          }
        }
      }
    })

    await SECTION_HANDLERS['section assign']!(ctx)

    expect(call).toHaveBeenNthCalledWith(1, 'worktree.show', {
      worktree: 'branch:feat/slack',
      matchFolderWorkspaces: true
    })
    expect(call).toHaveBeenNthCalledWith(2, 'customSections.assign', {
      section: 'Alertas Slack',
      worktree: 'branch:feat/slack',
      memberKey: 'ssh:box|repo-1::/tmp/wt-slack',
      createIfMissing: true
    })
    expect(logSpy).toHaveBeenCalledTimes(1)
  })

  it('forwards list, create, rename, delete and unassign to customSections.* RPCs', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const listHarness = makeContext({})
    await SECTION_HANDLERS['section list']!(listHarness.ctx)
    expect(listHarness.call).toHaveBeenCalledWith('customSections.list', undefined)

    const createHarness = makeContext({ flags: { name: 'Ops' } })
    await SECTION_HANDLERS['section create']!(createHarness.ctx)
    expect(createHarness.call).toHaveBeenCalledWith('customSections.create', { name: 'Ops' })

    const renameHarness = makeContext({ flags: { section: 's-1', name: 'Infra' } })
    await SECTION_HANDLERS['section rename']!(renameHarness.ctx)
    expect(renameHarness.call).toHaveBeenCalledWith('customSections.rename', {
      section: 's-1',
      name: 'Infra'
    })

    const deleteHarness = makeContext({ flags: { section: 's-1' } })
    await SECTION_HANDLERS['section delete']!(deleteHarness.ctx)
    expect(deleteHarness.call).toHaveBeenCalledWith('customSections.delete', { section: 's-1' })

    const unassignHarness = makeContext({
      flags: { worktree: 'id:repo-1::/tmp/wt' },
      callImpl: async (method) =>
        method === 'worktree.show'
          ? {
              ok: true,
              runtimeId: 'local-rt',
              result: { worktree: { id: 'repo-1::/tmp/wt' } }
            }
          : {
              ok: true,
              runtimeId: 'local-rt',
              result: {
                version: 1,
                memberKey: 'local|repo-1::/tmp/wt',
                removed: true,
                unpinned: false,
                sections: []
              }
            }
    })
    await SECTION_HANDLERS['section unassign']!(unassignHarness.ctx)
    expect(unassignHarness.call).toHaveBeenNthCalledWith(2, 'customSections.unassign', {
      worktree: 'id:repo-1::/tmp/wt',
      memberKey: 'local|repo-1::/tmp/wt'
    })
  })

  it('rejects remote runtimes and remote selection flags', async () => {
    const remoteFlag = makeContext({ flags: { environment: 'sandbox' } })
    await expect(SECTION_HANDLERS['section list']!(remoteFlag.ctx)).rejects.toThrow('--environment')
    expect(remoteFlag.call).not.toHaveBeenCalled()

    const pairingFlag = makeContext({ flags: { 'pairing-code': 'orca://pair?token=abc' } })
    await expect(SECTION_HANDLERS['section list']!(pairingFlag.ctx)).rejects.toThrow(
      '--pairing-code'
    )
    expect(pairingFlag.call).not.toHaveBeenCalled()

    const remoteClient = makeContext({ isRemote: true })
    await expect(SECTION_HANDLERS['section list']!(remoteClient.ctx)).rejects.toThrow('local-only')
    expect(remoteClient.call).not.toHaveBeenCalled()
  })
})

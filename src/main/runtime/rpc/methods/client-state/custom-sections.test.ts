import '../../dispatch/testing/unused-default-rpc-methods.test-fixture'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { getDefaultUIState } from '../../../../../shared/orca-profiles/constants'
import {
  MAX_CUSTOM_SECTIONS,
  PINNED_CUSTOM_SECTION_ID,
  type CustomSidebarSectionsState
} from '../../../../../shared/custom-sidebar-sections/custom-sidebar-sections-state'
import type { RuntimeWorktreeRecord } from '../../../../../shared/worktree/catalog/runtime-worktree-contracts'
import type { OrcaRuntimeService } from '../../../orca-runtime'
import { RpcDispatcher } from '../../dispatcher'
import { CUSTOM_SECTION_METHODS } from './custom-sections'

const OkReply = z.object({ ok: z.literal(true), result: z.record(z.string(), z.unknown()) })
const ErrReply = z.object({ ok: z.literal(false), error: z.object({ message: z.string() }) })

function makeWorktreeRecord(
  id: string,
  overrides: Partial<RuntimeWorktreeRecord> = {}
): RuntimeWorktreeRecord {
  return {
    id,
    repoId: 'repo-1',
    path: `/tmp/${id}`,
    branch: 'feat/test',
    head: 'abc123',
    isBare: false,
    displayName: id,
    isMainWorktree: false,
    isArchived: false,
    isUnread: false,
    isPinned: false,
    comment: '',
    linkedIssue: null,
    linkedPR: null,
    linkedLinearIssue: null,
    sortOrder: 0,
    lastActivityAt: 0,
    hostId: 'local',
    parentWorktreeId: null,
    childWorktreeIds: [],
    lineage: null,
    git: {
      path: `/tmp/${id}`,
      head: 'abc123',
      branch: 'feat/test',
      isBare: false,
      isMainWorktree: false
    },
    ...overrides
  }
}

function createHarness(
  options: {
    initial?: CustomSidebarSectionsState
    worktrees?: Record<string, RuntimeWorktreeRecord>
  } = {}
) {
  let ui = {
    ...getDefaultUIState(),
    ...(options.initial ? { customSidebarSections: options.initial } : {})
  }
  const worktrees = options.worktrees ?? {}
  const updateUIState = vi.fn((updates: Record<string, unknown>) => {
    ui = { ...ui, ...updates }
    return ui
  })
  const showManagedWorktree = vi.fn(async (selector: string) => {
    const record = worktrees[selector]
    if (!record) {
      throw new Error(`worktree_not_found: ${selector}`)
    }
    return record
  })
  const updateManagedWorktreeMeta = vi.fn(async () => ({}))
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: customSections handlers read only these runtime members.
  const runtime = {
    getRuntimeId: () => 'test-runtime',
    getUIState: vi.fn(() => ui),
    updateUIState,
    showManagedWorktree,
    updateManagedWorktreeMeta
  } as unknown as OrcaRuntimeService
  const dispatcher = new RpcDispatcher({ runtime, methods: CUSTOM_SECTION_METHODS })
  const call = (
    method: string,
    params?: Record<string, unknown>,
    context?: Parameters<RpcDispatcher['dispatch']>[1]
  ) =>
    dispatcher.dispatch(
      {
        id: 'req-1',
        authToken: 'tok',
        method,
        ...(params !== undefined ? { params } : {})
      },
      context
    )
  return { runtime, updateUIState, showManagedWorktree, updateManagedWorktreeMeta, call }
}

describe('customSections local-only RPC methods', () => {
  it('lists, creates, renames and deletes sections locally via updateUIState', async () => {
    const { call, updateUIState } = createHarness()

    const listed = OkReply.parse(await call('customSections.list')).result
    expect(listed).toEqual({
      version: 1,
      sections: [{ id: PINNED_CUSTOM_SECTION_ID, name: '', members: [] }]
    })
    expect(updateUIState).not.toHaveBeenCalled()

    const created = OkReply.parse(
      await call('customSections.create', { name: 'Alertas Slack' })
    ).result
    const createdSection = z
      .object({ id: z.string(), name: z.string(), members: z.array(z.string()) })
      .parse(created.section)
    expect(createdSection.name).toBe('Alertas Slack')
    expect(createdSection.members).toEqual([])
    expect(updateUIState).toHaveBeenCalledTimes(1)

    const renamed = OkReply.parse(
      await call('customSections.rename', { section: createdSection.id, name: 'Incidentes' })
    ).result
    expect(z.object({ name: z.string() }).parse(renamed.section).name).toBe('Incidentes')

    const deleted = OkReply.parse(
      await call('customSections.delete', { section: 'Incidentes' })
    ).result
    expect(deleted.deletedSectionId).toBe(createdSection.id)

    const deletePinned = ErrReply.parse(
      await call('customSections.delete', { section: PINNED_CUSTOM_SECTION_ID })
    )
    expect(deletePinned.error.message).toContain('Pinned')
  })

  it('assigns with createIfMissing by name, unpins a pinned worktree, and unassigns it', async () => {
    const wt = makeWorktreeRecord('repo-1::/tmp/wt-a', { isPinned: true, hostId: 'local' })
    const { call, updateManagedWorktreeMeta } = createHarness({
      worktrees: {
        'id:repo-1::/tmp/wt-a': wt,
        'branch:feat/test': wt
      }
    })

    const missingWithoutFlag = ErrReply.parse(
      await call('customSections.assign', {
        section: 'Canal #infra',
        worktree: 'branch:feat/test'
      })
    )
    expect(missingWithoutFlag.error.message).toContain('not found')

    const assigned = OkReply.parse(
      await call('customSections.assign', {
        section: 'Canal #infra',
        worktree: 'branch:feat/test',
        createIfMissing: true
      })
    ).result
    expect(assigned.created).toBe(true)
    expect(assigned.unpinned).toBe(true)
    expect(assigned.memberKey).toBe('local|repo-1::/tmp/wt-a')
    expect(updateManagedWorktreeMeta).toHaveBeenCalledWith(
      'id:repo-1::/tmp/wt-a',
      { isPinned: false },
      undefined
    )

    const unassigned = OkReply.parse(
      await call('customSections.unassign', { memberKey: 'local|repo-1::/tmp/wt-a' })
    ).result
    expect(unassigned.removed).toBe(true)
  })

  it('rejects paired, mobile and non-owner callers', async () => {
    const { call } = createHarness()
    for (const context of [
      { clientKind: 'mobile' as const },
      { clientKind: 'runtime' as const },
      { callerScope: { kind: 'runtime-paired' as const, grants: [] } }
    ]) {
      const reply = ErrReply.parse(await call('customSections.list', undefined, context))
      expect(reply.error.message).toContain('local-only')
    }
  })

  it('allows creating sections up to MAX_CUSTOM_SECTIONS and refuses beyond it', async () => {
    const existing = Array.from({ length: MAX_CUSTOM_SECTIONS - 1 }, (_, i) => ({
      id: `s-${i}`,
      name: `Section ${i}`,
      members: []
    }))
    const { call } = createHarness({
      initial: {
        version: 1,
        sections: [{ id: PINNED_CUSTOM_SECTION_ID, name: '', members: [] }, ...existing]
      }
    })
    const overflow = ErrReply.parse(await call('customSections.create', { name: 'Overflow' }))
    expect(overflow.error.message).toContain(String(MAX_CUSTOM_SECTIONS))
  })

  it('preserves every member on concurrent assign calls without duplicating createIfMissing sections', async () => {
    const w1 = makeWorktreeRecord('repo-1::/tmp/w1', { isPinned: true })
    const w2 = makeWorktreeRecord('repo-1::/tmp/w2', { isPinned: false })
    const w3 = makeWorktreeRecord('repo-1::/tmp/w3', { isPinned: true })
    const { call } = createHarness({
      worktrees: {
        'id:repo-1::/tmp/w1': w1,
        'id:repo-1::/tmp/w2': w2,
        'id:repo-1::/tmp/w3': w3
      }
    })

    const results = await Promise.all([
      call('customSections.assign', {
        section: 'Canal #paralelo',
        worktree: 'id:repo-1::/tmp/w1',
        createIfMissing: true
      }),
      call('customSections.assign', {
        section: 'Canal #paralelo',
        worktree: 'id:repo-1::/tmp/w2',
        createIfMissing: true
      }),
      call('customSections.assign', {
        section: 'Canal #paralelo',
        worktree: 'id:repo-1::/tmp/w3',
        createIfMissing: true
      })
    ])
    for (const reply of results) {
      expect(OkReply.parse(reply).ok).toBe(true)
    }

    const listed = OkReply.parse(await call('customSections.list')).result
    const sections = z
      .array(z.object({ id: z.string(), name: z.string(), members: z.array(z.string()) }))
      .parse(listed.sections)
    const created = sections.filter((section) => section.name === 'Canal #paralelo')
    expect(created).toHaveLength(1)
    expect(created[0]?.members).toEqual([
      'local|repo-1::/tmp/w1',
      'local|repo-1::/tmp/w2',
      'local|repo-1::/tmp/w3'
    ])
  })

  it('reuses an existing section on repeated assign --create-if-missing with names longer than 60 chars', async () => {
    const longName =
      'Slack Thread Muito Longa Para Testar Truncamento Em Sessenta Caracteres Sem Duplicar'
    const { call } = createHarness()

    const first = OkReply.parse(
      await call('customSections.assign', {
        section: longName,
        memberKey: 'local|repo-1::/tmp/a',
        createIfMissing: true
      })
    ).result
    const second = OkReply.parse(
      await call('customSections.assign', {
        section: longName,
        memberKey: 'local|repo-1::/tmp/b',
        createIfMissing: true
      })
    ).result

    expect(first.created).toBe(true)
    expect(second.created).toBe(false)
    const listed = OkReply.parse(await call('customSections.list')).result
    const sections = z
      .array(z.object({ id: z.string(), name: z.string(), members: z.array(z.string()) }))
      .parse(listed.sections)
    expect(sections).toHaveLength(2)
    expect(sections[1]?.members).toEqual(['local|repo-1::/tmp/a', 'local|repo-1::/tmp/b'])
  })

  it('reuses the section when truncation at 60 characters lands on a space', async () => {
    const nameWithSpaceAtCut = `${'a'.repeat(59)} suffix1234`
    const { call } = createHarness()

    const first = OkReply.parse(
      await call('customSections.assign', {
        section: nameWithSpaceAtCut,
        memberKey: 'local|repo-1::/tmp/a',
        createIfMissing: true
      })
    ).result
    const second = OkReply.parse(
      await call('customSections.assign', {
        section: nameWithSpaceAtCut,
        memberKey: 'local|repo-1::/tmp/b',
        createIfMissing: true
      })
    ).result
    const third = OkReply.parse(
      await call('customSections.assign', {
        section: nameWithSpaceAtCut,
        memberKey: 'local|repo-1::/tmp/c',
        createIfMissing: true
      })
    ).result

    expect(first.created).toBe(true)
    expect(second.created).toBe(false)
    expect(third.created).toBe(false)
    const listed = OkReply.parse(await call('customSections.list')).result
    const sections = z
      .array(z.object({ id: z.string(), name: z.string(), members: z.array(z.string()) }))
      .parse(listed.sections)
    expect(sections).toHaveLength(2)
    expect(sections[1]?.name).toBe('a'.repeat(59))
    expect(sections[1]?.members).toEqual([
      'local|repo-1::/tmp/a',
      'local|repo-1::/tmp/b',
      'local|repo-1::/tmp/c'
    ])
  })
})

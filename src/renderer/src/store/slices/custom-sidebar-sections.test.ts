import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getWorktreeHostIdentity } from '../../../../shared/worktree/host-qualified-identity'
import { PINNED_GROUP_KEY } from '../../../../shared/sidebar-list/sections/group-keys'
import { getCustomSectionGroupKey } from '../../../../shared/custom-sidebar-sections/custom-sidebar-sections-state'
import type { PersistedUIState } from '../../../../shared/orca-profiles/persisted-ui-state-types'
import { createTestStore } from '../testing/app-store-test-fixture'
import { makeWorktree } from './worktrees/worktree.test-fixture'

const uiSet = vi.fn<(updates: Record<string, unknown>) => Promise<void>>()
const uiGet = vi.fn<() => Promise<Record<string, unknown>>>()

beforeEach(() => {
  uiSet.mockReset().mockResolvedValue(undefined)
  uiGet.mockReset().mockResolvedValue({})
  vi.stubGlobal('window', { api: { ui: { set: uiSet, get: uiGet } } })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function hydratedStore() {
  const store = createTestStore()
  const setPinned = vi.fn()
  store.setState({ setWorktreesPinnedAndReveal: setPinned })
  store.getState().hydrateCustomSidebarSections(undefined, 'startup')
  return { store, setPinned }
}

const pinnedWorktree = makeWorktree({ id: 'wt-pinned', repoId: 'repo', isPinned: true })
const pinnedWorkspace = { key: getWorktreeHostIdentity(pinnedWorktree), worktree: pinnedWorktree }
const sectionIds = (store: ReturnType<typeof createTestStore>) =>
  store.getState().customSidebarSections?.sections.map((section) => section.id)

describe('custom sidebar sections slice', () => {
  // Why: the hydration hook sits in the store composition, not in the UI slice, so only a hydrate through the store proves it still runs.
  it('hydrates the sections when the persisted UI hydrates', () => {
    const store = createTestStore()
    const ui: Partial<PersistedUIState> = {
      customSidebarSections: { version: 1, sections: [{ id: 'old', name: 'Old', members: [] }] }
    }

    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: this hydration reads only the sections field; every other persisted field keeps its default.
    store.getState().hydratePersistedUI(ui as PersistedUIState, 'startup')

    expect(sectionIds(store)).toEqual(['pinned', 'old'])
  })

  it('stays inactive and writes nothing while sections were never used', () => {
    const { store } = hydratedStore()
    store.getState().reconcileCustomSidebarSections([{ key: pinnedWorkspace.key, isPinned: true }])

    expect(store.getState().customSidebarSections).toBeNull()
    expect(store.getState().reorderCustomSectionByDrag(PINNED_GROUP_KEY, ['wt-pinned'])).toBe(false)
    expect(uiSet).not.toHaveBeenCalled()
  })

  it('reads saved sections from disk before the first write, and writes nothing if that read fails', async () => {
    const { store } = hydratedStore()
    uiGet.mockResolvedValueOnce({
      customSidebarSections: { version: 1, sections: [{ id: 'old', name: 'Old', members: [] }] }
    })
    const id = await store.getState().createCustomSection('MCF')
    expect(sectionIds(store)).toEqual(['pinned', 'old', id])
    expect(uiSet).toHaveBeenCalledWith({
      customSidebarSections: store.getState().customSidebarSections
    })

    const degraded = hydratedStore().store
    uiGet.mockRejectedValueOnce(new Error('ui.get failed'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    uiSet.mockClear()
    expect(await degraded.getState().createCustomSection('MCF')).toBeNull()
    expect(uiSet).not.toHaveBeenCalled()
  })

  it('unpins a workspace through the shared Pin action when it moves to a user section', async () => {
    const { store, setPinned } = hydratedStore()
    const id = await store.getState().createCustomSection('MCF', pinnedWorkspace)

    expect(setPinned).toHaveBeenCalledWith([pinnedWorktree], false)
    expect(store.getState().customSidebarSections?.sections.find((s) => s.id === id)).toEqual({
      id,
      name: 'MCF',
      members: [pinnedWorkspace.key]
    })
  })

  it('pins a workspace moved into Pinned, never deletes Pinned and keeps the pin when a section is full', async () => {
    const { store, setPinned } = hydratedStore()
    const unpinned = { ...pinnedWorktree, isPinned: false }
    await store
      .getState()
      .moveWorkspaceToCustomSection({ key: pinnedWorkspace.key, worktree: unpinned }, 'pinned')
    expect(setPinned).toHaveBeenCalledWith([unpinned], true)
    // The new pin joins after the pins already shown, via reconcile.
    store.getState().reconcileCustomSidebarSections([
      { key: pinnedWorkspace.key, isPinned: true },
      { key: 'local|shown-first', isPinned: true }
    ])
    expect(store.getState().customSidebarSections?.sections[0].members).toEqual([
      pinnedWorkspace.key,
      'local|shown-first'
    ])

    uiSet.mockClear()
    await store.getState().deleteCustomSection('pinned')
    expect(uiSet).not.toHaveBeenCalled()

    const members = Array.from({ length: 500 }, (_, index) => `local|m${index}`)
    store.setState({
      customSidebarSections: {
        version: 1,
        sections: [
          { id: 'pinned', name: '', members: [] },
          { id: 'full', name: 'Full', members }
        ]
      }
    })
    setPinned.mockClear()
    await store.getState().moveWorkspaceToCustomSection(pinnedWorkspace, 'full')
    expect(setPinned).not.toHaveBeenCalled()
  })

  it('takes over drags inside an active section and leaves other groups to the manual sort', async () => {
    const { store } = hydratedStore()
    const id = (await store.getState().createCustomSection('MCF'))!
    await store.getState().moveWorkspaceToCustomSection({ key: 'local|a' }, id)
    await store.getState().moveWorkspaceToCustomSection({ key: 'local|b' }, id)

    expect(
      store
        .getState()
        .reorderCustomSectionByDrag(getCustomSectionGroupKey(id), ['local|b', 'local|a'])
    ).toBe(true)
    expect(store.getState().customSidebarSections?.sections.at(-1)?.members).toEqual([
      'local|b',
      'local|a'
    ])
    expect(store.getState().reorderCustomSectionByDrag('repo:repo', ['local|a'])).toBe(false)
  })

  it('drops dragged workspaces into a user section or Pinned with the same Pin/Unpin as the menu', async () => {
    const { store, setPinned } = hydratedStore()
    const id = (await store.getState().createCustomSection('MCF'))!
    await store.getState().moveWorkspaceToCustomSection({ key: 'local|b' }, id)
    setPinned.mockClear()
    const membersOf = (sectionId: string) =>
      store.getState().customSidebarSections?.sections.find((s) => s.id === sectionId)?.members

    store
      .getState()
      .dropWorkspacesIntoCustomSection([pinnedWorkspace], getCustomSectionGroupKey(id), 'local|b')
    expect(setPinned).toHaveBeenCalledWith([pinnedWorktree], false)
    expect(membersOf(id)).toEqual([pinnedWorkspace.key, 'local|b'])

    const unpinned = { ...pinnedWorktree, isPinned: false }
    store
      .getState()
      .dropWorkspacesIntoCustomSection(
        [{ key: pinnedWorkspace.key, worktree: unpinned }],
        PINNED_GROUP_KEY,
        null
      )
    expect(setPinned).toHaveBeenLastCalledWith([unpinned], true)
    expect(membersOf('pinned')).toEqual([pinnedWorkspace.key])
    expect(membersOf(id)).toEqual(['local|b'])
  })

  it('does not unpin a card dropped into a full section', () => {
    const { store, setPinned } = hydratedStore()
    const members = Array.from({ length: 500 }, (_, i) => `local|m${i}`)
    store.setState({
      customSidebarSections: {
        version: 1,
        sections: [
          { id: 'pinned', name: '', members: [] },
          { id: 'full', name: 'Full', members }
        ]
      }
    })

    store
      .getState()
      .dropWorkspacesIntoCustomSection([pinnedWorkspace], getCustomSectionGroupKey('full'), null)

    expect(setPinned).not.toHaveBeenCalled()
    expect(store.getState().customSidebarSections?.sections[1]?.members).toEqual(members)
    expect(uiSet).not.toHaveBeenCalled()
  })

  it('ignores a sync echo while a newer local write is in flight', async () => {
    const { store } = hydratedStore()
    const id = (await store.getState().createCustomSection('MCF'))!
    await Promise.resolve()
    const staleEcho = store.getState().customSidebarSections

    let finishWrite: () => void = () => {}
    uiSet.mockReturnValueOnce(new Promise<void>((resolve) => (finishWrite = resolve)))
    await store.getState().renameCustomSection(id, 'Operações')
    store.getState().hydrateCustomSidebarSections(staleEcho, 'sync')
    expect(store.getState().customSidebarSections?.sections.at(-1)?.name).toBe('Operações')

    finishWrite()
    await vi.waitFor(() => {
      store.getState().hydrateCustomSidebarSections(staleEcho, 'sync')
      expect(store.getState().customSidebarSections?.sections.at(-1)?.name).toBe('MCF')
    })
  })

  it('stays inactive on the paired web client', async () => {
    vi.stubGlobal('__ORCA_WEB_CLIENT__', true)
    const store = createTestStore()
    store.getState().hydrateCustomSidebarSections({ version: 1, sections: [] }, 'startup')
    expect(store.getState().customSidebarSections).toBeNull()
    expect(await store.getState().createCustomSection('MCF')).toBeNull()
    expect(uiGet).not.toHaveBeenCalled()
  })

  it('ignores degraded startup-fallback hydration so sections stay inactive until disk read', () => {
    const store = createTestStore()
    store
      .getState()
      .hydrateCustomSidebarSections(
        { version: 1, sections: [{ id: 's1', name: 'MCF', members: [] }] },
        'startup-fallback'
      )
    expect(store.getState().customSidebarSections).toBeNull()
  })

  it('ignores startup-fallback when routed through withCustomSectionsHydration', () => {
    const store = createTestStore()
    const ui: Partial<PersistedUIState> = {
      customSidebarSections: { version: 1, sections: [{ id: 's1', name: 'MCF', members: [] }] }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only the sections field is exercised; other persisted UI fields keep defaults.
    store.getState().hydratePersistedUI(ui as PersistedUIState, 'startup-fallback')
    expect(store.getState().customSidebarSections).toBeNull()
    expect(store.getState().persistedUIReady).toBe(true)
  })
})

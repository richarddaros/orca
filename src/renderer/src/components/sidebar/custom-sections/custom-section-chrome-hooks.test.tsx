// @vitest-environment happy-dom

import type React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ConfirmationDialogContext } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useAppStore } from '@/store'
import { TEST_REPO } from '@/store/repos/repo.test-fixture'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { SidebarHeaderActions } from '../chrome/sidebar-header-actions'
import WorktreeContextMenu from '../workspace-actions/context-menu/WorktreeContextMenu'

const declineConfirmation = async (): Promise<boolean> => false

// The popup loads lazily on first right-click; a cold import must not count against findByRole's 1 s wait.
beforeAll(async () => {
  await import('../workspace-actions/context-menu/WorktreeContextMenuPopup')
})

afterEach(() => {
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

function renderWithProviders(ui: React.ReactElement): void {
  render(
    <ConfirmationDialogContext.Provider value={declineConfirmation}>
      <TooltipProvider>{ui}</TooltipProvider>
    </ConfirmationDialogContext.Provider>
  )
}

describe('custom section sidebar chrome hooks', () => {
  it('places New section before Add project, reserves its size-6 slot in agents view, and omits the slot while keeping CustomSectionDialogHost mounted when inboxShowing is true', async () => {
    const onMenuOpenChange = vi.fn()
    useAppStore.setState({ persistedUIReady: true })

    const { container, rerender } = render(
      <TooltipProvider>
        <SidebarHeaderActions
          onWorkspaceBoardMenuOpenChange={onMenuOpenChange}
          agentsViewActive={false}
          inboxShowing={false}
        />
      </TooltipProvider>
    )

    const actions = container.querySelector('[data-sidebar-header-actions]')
    expect(actions).toBeTruthy()
    const directSize6Slots = (): Element[] =>
      Array.from(actions?.children ?? []).filter(
        (child) => child.tagName === 'DIV' && child.classList.contains('size-6')
      )
    const buttonLabels = Array.from(actions?.querySelectorAll('button') ?? []).map(
      (button) => button.getAttribute('aria-label') ?? ''
    )
    const newSectionIndex = buttonLabels.indexOf('New section')
    const addProjectIndex = buttonLabels.indexOf('Add project')
    expect(newSectionIndex).toBeGreaterThan(-1)
    expect(addProjectIndex).toBeGreaterThan(newSectionIndex)
    // Two direct size-6 slots when inboxShowing is false: workspace options + CustomSectionHeaderSlot.
    expect(directSize6Slots()).toHaveLength(2)

    rerender(
      <TooltipProvider>
        <SidebarHeaderActions
          onWorkspaceBoardMenuOpenChange={onMenuOpenChange}
          agentsViewActive={true}
          inboxShowing={false}
        />
      </TooltipProvider>
    )

    expect(screen.queryByRole('button', { name: 'New section' })).toBeNull()
    expect(directSize6Slots()).toHaveLength(2)

    // Isolates inboxShowing independently of agentsViewActive: hides button and omits size-6 wrapper.
    for (const agentsViewActive of [false, true]) {
      rerender(
        <TooltipProvider>
          <SidebarHeaderActions
            onWorkspaceBoardMenuOpenChange={onMenuOpenChange}
            agentsViewActive={agentsViewActive}
            inboxShowing={true}
          />
        </TooltipProvider>
      )

      expect(screen.queryByRole('button', { name: 'New section' })).toBeNull()
      expect(directSize6Slots()).toHaveLength(0)
    }

    act(() => {
      useAppStore.getState().setCustomSectionDialog({ mode: 'create' })
    })

    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('New section')
  })

  it('renders CustomSectionCardMenuItems immediately after Pin/Unpin in WorktreeContextMenuPopup for single selection and omits them for multi-selection', async () => {
    const primary = makeWorktree({
      id: `${TEST_REPO.id}::/one`,
      repoId: TEST_REPO.id,
      instanceId: 'one-instance',
      displayName: 'Workspace One'
    })
    const pinned = makeWorktree({
      id: `${TEST_REPO.id}::/pinned`,
      repoId: TEST_REPO.id,
      instanceId: 'pinned-instance',
      displayName: 'Pinned Workspace',
      isPinned: true
    })
    useAppStore.setState({
      persistedUIReady: true,
      repos: [TEST_REPO],
      worktreesByRepo: { [TEST_REPO.id]: [primary, pinned] }
    })

    for (const [worktree, label, pinLabel] of [
      [primary, 'Workspace One', 'Pin'],
      [pinned, 'Pinned Workspace', 'Unpin']
    ] as const) {
      renderWithProviders(
        <WorktreeContextMenu worktree={worktree}>
          <div>{label}</div>
        </WorktreeContextMenu>
      )

      fireEvent.contextMenu(screen.getByText(label))
      const menu = await screen.findByRole('menu')
      const items = Array.from(menu.querySelectorAll('[role="menuitem"]')).map(
        (item) => item.textContent?.trim() ?? ''
      )
      const pinIndex = items.indexOf(pinLabel)
      const moveIndex = items.findIndex((text) => text.includes('Move to section'))
      expect(pinIndex).toBeGreaterThan(-1)
      expect(moveIndex).toBe(pinIndex + 1)
      cleanup()
    }

    renderWithProviders(
      <WorktreeContextMenu worktree={primary} selectedWorktrees={[primary, pinned]}>
        <div>Workspace One</div>
      </WorktreeContextMenu>
    )

    fireEvent.contextMenu(screen.getByText('Workspace One'))
    const multiMenu = await screen.findByRole('menu')
    expect(multiMenu.textContent).not.toContain('Move to section')
  })
})

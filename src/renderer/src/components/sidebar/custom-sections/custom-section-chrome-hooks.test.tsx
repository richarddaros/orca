// @vitest-environment happy-dom

import type React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConfirmationDialogContext } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useAppStore } from '@/store'
import { TEST_REPO } from '@/store/repos/repo.test-fixture'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { SidebarHeaderActions } from '../chrome/sidebar-header-actions'
import WorktreeContextMenu from '../workspace-actions/context-menu/WorktreeContextMenu'

const declineConfirmation = async (): Promise<boolean> => false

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
  it('shows New section when inboxShowing is false and keeps CustomSectionDialogHost mounted when inboxShowing is true', async () => {
    const onMenuOpenChange = vi.fn()
    useAppStore.setState({ persistedUIReady: true })

    const { rerender } = render(
      <TooltipProvider>
        <SidebarHeaderActions
          onWorkspaceBoardMenuOpenChange={onMenuOpenChange}
          agentsViewActive={false}
          inboxShowing={false}
        />
      </TooltipProvider>
    )

    expect(screen.getByRole('button', { name: 'New section' })).toBeTruthy()

    rerender(
      <TooltipProvider>
        <SidebarHeaderActions
          onWorkspaceBoardMenuOpenChange={onMenuOpenChange}
          agentsViewActive={true}
          inboxShowing={true}
        />
      </TooltipProvider>
    )

    expect(screen.queryByRole('button', { name: 'New section' })).toBeNull()

    act(() => {
      useAppStore.getState().setCustomSectionDialog({ mode: 'create' })
    })

    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('New section')
  })

  it('renders CustomSectionCardMenuItems after Pin/Unpin in WorktreeContextMenuPopup for single selection and omits them for multi-selection', async () => {
    const primary = makeWorktree({
      id: `${TEST_REPO.id}::/one`,
      repoId: TEST_REPO.id,
      instanceId: 'one-instance',
      displayName: 'Workspace One'
    })
    const secondary = makeWorktree({
      id: `${TEST_REPO.id}::/two`,
      repoId: TEST_REPO.id,
      instanceId: 'two-instance',
      displayName: 'Workspace Two'
    })
    useAppStore.setState({
      persistedUIReady: true,
      repos: [TEST_REPO],
      worktreesByRepo: { [TEST_REPO.id]: [primary, secondary] }
    })

    renderWithProviders(
      <WorktreeContextMenu worktree={primary}>
        <div>Workspace One</div>
      </WorktreeContextMenu>
    )

    fireEvent.contextMenu(screen.getByText('Workspace One'))
    const menu = await screen.findByRole('menu')
    const items = Array.from(menu.querySelectorAll('[role="menuitem"]')).map(
      (item) => item.textContent?.trim() ?? ''
    )
    const pinIndex = items.indexOf('Pin')
    const moveIndex = items.findIndex((text) => text.includes('Move to section'))
    expect(pinIndex).toBeGreaterThan(-1)
    expect(moveIndex).toBeGreaterThan(pinIndex)

    cleanup()

    renderWithProviders(
      <WorktreeContextMenu worktree={primary} selectedWorktrees={[primary, secondary]}>
        <div>Workspace One</div>
      </WorktreeContextMenu>
    )

    fireEvent.contextMenu(screen.getByText('Workspace One'))
    const multiMenu = await screen.findByRole('menu')
    expect(multiMenu.textContent).not.toContain('Move to section')
  })
})

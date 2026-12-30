// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DropdownMenu, DropdownMenuContent } from '@/components/ui/dropdown-menu'
import { useAppStore } from '@/store'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { PINNED_CUSTOM_SECTION_ID } from '../../../../../shared/custom-sidebar-sections/custom-sidebar-sections-state'
import { CustomSectionCardMenuItems } from './CustomSectionCardMenuItems'

afterEach(() => {
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

describe('CustomSectionCardMenuItems scale and quick filter', () => {
  it('renders a scrollable list with a quick filter when many sections exist', async () => {
    const worktree = makeWorktree({ id: 'repo-1::/wt-1', repoId: 'repo-1', hostId: 'local' })
    useAppStore.setState({
      persistedUIReady: true,
      customSidebarSections: {
        version: 1,
        sections: [
          { id: PINNED_CUSTOM_SECTION_ID, name: '', members: [] },
          ...Array.from({ length: 12 }, (_, index) => ({
            id: `s-${index}`,
            name: index === 7 ? 'Alertas Slack' : `Projeto ${index}`,
            members: []
          }))
        ]
      }
    })

    render(
      <DropdownMenu open={true} modal={false}>
        <DropdownMenuContent>
          <CustomSectionCardMenuItems worktree={worktree} disabled={false} />
        </DropdownMenuContent>
      </DropdownMenu>
    )

    const trigger = await screen.findByRole('menuitem', { name: 'Move to section' })
    fireEvent.pointerMove(trigger)
    fireEvent.click(trigger)
    fireEvent.keyDown(trigger, { key: 'ArrowRight' })

    const filterInput = await screen.findByLabelText('Filter sections')
    const scrollContainer = filterInput
      .closest('[data-slot="dropdown-menu-sub-content"]')
      ?.querySelector('.max-h-72')
    expect(scrollContainer?.className).toContain('overflow-y-auto')

    fireEvent.change(filterInput, { target: { value: 'slack' } })
    expect(screen.getByText('Alertas Slack')).toBeTruthy()
    expect(screen.queryByText('Projeto 0')).toBeNull()
  })
})

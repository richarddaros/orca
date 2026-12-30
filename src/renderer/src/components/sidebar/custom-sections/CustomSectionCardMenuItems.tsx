import React, { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ListMinus, ListPlus, Search } from 'lucide-react'
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import {
  PINNED_CUSTOM_SECTION_ID,
  getAdjacentShownMemberIndex,
  type CustomSidebarSectionsState
} from '../../../../../shared/custom-sidebar-sections/custom-sidebar-sections-state'
import {
  composeWorktreeHostIdentity,
  getWorktreeHostIdentity
} from '../../../../../shared/worktree/host-qualified-identity'
import type { Worktree } from '../../../../../shared/worktree/types'
import { getVisibleWorktreeShortcutTargets } from '../worktree-list/listing/visible-worktrees'
import { getCustomSectionDisplayName } from './custom-section-display-name'
import { useShownCustomSidebarSections } from './use-shown-custom-sidebar-sections'

type CardMenuItemsProps = { worktree: Worktree; disabled: boolean }

const SECTION_FILTER_THRESHOLD = 8

/** Fork (richarddaros/orca): section items for a workspace card's menu, after Pin/Unpin. */
export function CustomSectionCardMenuItems(props: CardMenuItemsProps): React.JSX.Element | null {
  const sections = useShownCustomSidebarSections()
  return sections ? <SectionItems {...props} sections={sections} /> : null
}

function SectionItems({
  worktree,
  disabled,
  sections
}: CardMenuItemsProps & { sections: CustomSidebarSectionsState }): React.JSX.Element {
  const t = useTranslate()
  const moveToSection = useAppStore((s) => s.moveWorkspaceToCustomSection)
  const removeFromSection = useAppStore((s) => s.removeWorkspaceFromCustomSection)
  const setDialog = useAppStore((s) => s.setCustomSectionDialog)
  const [sectionFilter, setSectionFilter] = useState('')
  const showFilter = sections.sections.length > SECTION_FILTER_THRESHOLD
  const normalizedFilter = sectionFilter.trim().toLowerCase()
  const filteredSections = useMemo(
    () =>
      normalizedFilter
        ? sections.sections.filter((section) =>
            getCustomSectionDisplayName(section).toLowerCase().includes(normalizedFilter)
          )
        : sections.sections,
    [normalizedFilter, sections.sections]
  )
  // Why: Move up/down skips members hidden by archive, filters or host scope, so one click always moves the card.
  const shownKeys = useMemo(
    () =>
      new Set<string>(
        getVisibleWorktreeShortcutTargets().map((target) =>
          composeWorktreeHostIdentity(target.executionHostId, target.id)
        )
      ),
    []
  )
  const key = getWorktreeHostIdentity(worktree)
  const workspace = { key, worktree }
  const current = worktree.isPinned
    ? sections.sections.find((section) => section.id === PINNED_CUSTOM_SECTION_ID)
    : sections.sections.find((section) => section.members.includes(key))
  const neighbour = (direction: -1 | 1): number | null =>
    current
      ? getAdjacentShownMemberIndex(current.members, key, direction, (member) =>
          shownKeys.has(member)
        )
      : null
  const above = neighbour(-1)
  const below = neighbour(1)

  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuSub
        onOpenChange={(open) => {
          if (!open) {
            setSectionFilter('')
          }
        }}
      >
        <DropdownMenuSubTrigger disabled={disabled}>
          <ListPlus className="size-3.5" />
          {t('customSections.moveToSection', 'Move to section')}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          {showFilter ? (
            <div
              className="border-b border-border px-2 py-1.5"
              onClick={(event) => event.stopPropagation()}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2 size-3 text-muted-foreground" />
                <input
                  type="text"
                  value={sectionFilter}
                  aria-label={t('customSections.filterSections', 'Filter sections')}
                  placeholder={t('customSections.filterSectionsPlaceholder', 'Filter sections…')}
                  className="h-7 w-full rounded-md border border-border bg-background pr-2 pl-7 text-xs text-foreground placeholder:text-muted-foreground focus:ring-1 focus:ring-ring focus:outline-none"
                  onChange={(event) => setSectionFilter(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Escape') {
                      event.stopPropagation()
                    }
                  }}
                />
              </div>
            </div>
          ) : null}
          <div className="max-h-72 overflow-y-auto scrollbar-sleek">
            {filteredSections.length > 0 ? (
              filteredSections.map((section) => (
                <DropdownMenuItem
                  key={section.id}
                  disabled={section.id === current?.id}
                  onSelect={() => void moveToSection(workspace, section.id)}
                >
                  <span className="max-w-48 truncate">{getCustomSectionDisplayName(section)}</span>
                </DropdownMenuItem>
              ))
            ) : (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">
                {t('customSections.noMatchingSections', 'No matching sections')}
              </p>
            )}
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setDialog({ mode: 'create', firstMember: workspace })}>
            {t('customSections.newSectionWithWorkspace', 'New section with this workspace')}
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      {current ? (
        <>
          <DropdownMenuItem
            disabled={disabled || above === null}
            onSelect={() => above !== null && void moveToSection(workspace, current.id, above)}
          >
            <ArrowUp className="size-3.5" />
            {t('customSections.moveWorkspaceUp', 'Move up in section')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={disabled || below === null}
            onSelect={() => below !== null && void moveToSection(workspace, current.id, below)}
          >
            <ArrowDown className="size-3.5" />
            {t('customSections.moveWorkspaceDown', 'Move down in section')}
          </DropdownMenuItem>
          {current.id === PINNED_CUSTOM_SECTION_ID ? null : (
            <DropdownMenuItem disabled={disabled} onSelect={() => removeFromSection(workspace)}>
              <ListMinus className="size-3.5" />
              {t('customSections.removeFromSection', 'Remove from section')}
            </DropdownMenuItem>
          )}
        </>
      ) : null}
      <DropdownMenuSeparator />
    </>
  )
}

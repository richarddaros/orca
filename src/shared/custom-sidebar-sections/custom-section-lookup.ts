/** Fork-owned (richarddaros/orca): fast worktree-to-section name lookup for Cmd+P palette indexing. */
import { LOCAL_EXECUTION_HOST_ID } from '../execution-host/execution-host'
import {
  composeWorktreeHostIdentity,
  getWorktreeHostIdentity
} from '../worktree/host-qualified-identity'
import type { Worktree } from '../worktree/types'
import {
  PINNED_CUSTOM_SECTION_ID,
  type CustomSidebarSectionsState
} from './custom-sidebar-sections-state'

export type CustomSectionNameIndex = {
  byIdentity: ReadonlyMap<string, string>
  pinnedName: string | undefined
}

const LOCAL_PREFIX = `${LOCAL_EXECUTION_HOST_ID}|`

export function buildCustomSectionNameIndex(
  state: CustomSidebarSectionsState | null | undefined
): CustomSectionNameIndex | null {
  if (!state) {
    return null
  }
  const byIdentity = new Map<string, string>()
  let pinnedName: string | undefined
  for (const section of state.sections) {
    const trimmed = section.name.trim()
    if (section.id === PINNED_CUSTOM_SECTION_ID) {
      if (trimmed) {
        pinnedName = trimmed
      }
      continue
    }
    if (!trimmed) {
      continue
    }
    for (const member of section.members) {
      if (!byIdentity.has(member)) {
        byIdentity.set(member, trimmed)
      }
      if (member.startsWith(LOCAL_PREFIX)) {
        const bare = `|${member.slice(LOCAL_PREFIX.length)}`
        if (!byIdentity.has(bare)) {
          byIdentity.set(bare, trimmed)
        }
      } else if (member.startsWith('|')) {
        const local = `${LOCAL_PREFIX}${member.slice(1)}`
        if (!byIdentity.has(local)) {
          byIdentity.set(local, trimmed)
        }
      }
    }
  }
  return { byIdentity, pinnedName }
}

export function resolveWorktreeCustomSectionName(
  worktree: Pick<Worktree, 'id' | 'hostId' | 'isPinned'>,
  index: CustomSectionNameIndex | null | undefined
): string | undefined {
  if (!index) {
    return undefined
  }
  if (worktree.isPinned === true) {
    return index.pinnedName
  }
  const direct = index.byIdentity.get(getWorktreeHostIdentity(worktree))
  if (direct) {
    return direct
  }
  if (worktree.hostId === undefined || worktree.hostId === LOCAL_EXECUTION_HOST_ID) {
    return (
      index.byIdentity.get(composeWorktreeHostIdentity(LOCAL_EXECUTION_HOST_ID, worktree.id)) ??
      index.byIdentity.get(composeWorktreeHostIdentity(undefined, worktree.id))
    )
  }
  return undefined
}

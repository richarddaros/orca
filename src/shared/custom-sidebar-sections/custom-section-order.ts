/** Fork-owned (richarddaros/orca): row order inside Pinned and user sections, independent of the sort. */
import { getWorktreeHostIdentity } from '../worktree/host-qualified-identity'
import type { Worktree } from '../worktree/types'
import { compareCodePoints } from '../sidebar-list/sorting/text-order'

const identityOf = getWorktreeHostIdentity

// Why: lineage children follow their parent; creation time keeps their order independent of activity.
export function compareFollowers(left: Worktree, right: Worktree): number {
  return (
    (left.createdAt ?? 0) - (right.createdAt ?? 0) ||
    compareCodePoints(identityOf(left), identityOf(right))
  )
}

/** Each root followed by its lineage followers, as the rows show them; hidden rows are walked through. */
export function inDisplayOrder(
  roots: readonly Worktree[],
  followers: readonly Worktree[],
  childrenByParentIdentity: ReadonlyMap<string, readonly Worktree[]>
): Worktree[] {
  const unplaced = new Map(followers.map((row) => [identityOf(row), row]))
  const ordered: Worktree[] = []
  const seen = new Set<string>()
  const visit = (parent: Worktree): void => {
    for (const child of [...(childrenByParentIdentity.get(identityOf(parent)) ?? [])].sort(
      compareFollowers
    )) {
      const identity = identityOf(child)
      if (seen.has(identity)) {
        continue
      }
      seen.add(identity)
      const follower = unplaced.get(identity)
      if (follower) {
        unplaced.delete(identity)
        ordered.push(follower)
      }
      visit(child)
    }
  }
  for (const root of roots) {
    ordered.push(root)
    visit(root)
  }
  return [...ordered, ...unplaced.values()]
}

export function orderByRank(rows: readonly Worktree[], members: readonly string[]): Worktree[] {
  const rank = new Map(members.map((member, index) => [member, index]))
  const explicit = rows.filter((row) => rank.has(identityOf(row)))
  const rest = rows.filter((row) => !rank.has(identityOf(row)))
  explicit.sort(
    (left, right) => (rank.get(identityOf(left)) ?? 0) - (rank.get(identityOf(right)) ?? 0)
  )
  return [...explicit, ...rest]
}

/** Assigns visible worktrees and their lineage descendants to user sections, stopping at explicit roots. */
export function assignCustomSectionRows(
  rows: readonly Worktree[],
  sectionIdByMember: ReadonlyMap<string, string>,
  childrenByParentIdentity: ReadonlyMap<string, readonly Worktree[]>
): Map<string, string> {
  const visible = new Map(rows.map((row) => [identityOf(row), row]))
  const isExplicitRoot = (row: Worktree): boolean =>
    row.isPinned === true || sectionIdByMember.has(identityOf(row))
  const assigned = new Map<string, string>()
  for (const row of rows) {
    const sectionId = sectionIdByMember.get(identityOf(row))
    if (!sectionId || row.isPinned === true) {
      continue
    }
    assigned.set(identityOf(row), sectionId)
    const seen = new Set([identityOf(row)])
    const pending = [...(childrenByParentIdentity.get(identityOf(row)) ?? [])]
    while (pending.length > 0) {
      const current = pending.pop()
      if (!current || seen.has(identityOf(current))) {
        continue
      }
      const identity = identityOf(current)
      seen.add(identity)
      const visibleRow = visible.get(identity)
      if (visibleRow && isExplicitRoot(visibleRow)) {
        continue
      }
      if (visibleRow) {
        assigned.set(identity, sectionId)
      }
      // Why: like Pinned, walk through hidden rows so a visible grandchild still follows.
      pending.push(...(childrenByParentIdentity.get(identity) ?? []))
    }
  }
  return assigned
}

/** Groups visible rows by assigned section id in a single O(N) pass so 1000 sections avoid O(N*M) scans. */
export function groupAssignedSectionRows(
  rows: readonly Worktree[],
  assigned: ReadonlyMap<string, string>
): Map<string, Worktree[]> {
  const grouped = new Map<string, Worktree[]>()
  for (const row of rows) {
    const sectionId = assigned.get(identityOf(row))
    if (!sectionId) {
      continue
    }
    const bucket = grouped.get(sectionId)
    if (bucket) {
      bucket.push(row)
    } else {
      grouped.set(sectionId, [row])
    }
  }
  return grouped
}

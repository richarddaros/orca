import { describe, expect, it } from 'vitest'
import {
  PINNED_CUSTOM_SECTION_ID,
  type CustomSidebarSectionsState
} from '../../../../../../shared/custom-sidebar-sections/custom-sidebar-sections-state'
import { NO_HIDDEN_PROJECTS } from '../../../../../../shared/project/catalog/hidden-projects'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { getWorktreePaletteSearchScope, searchWorktrees } from './worktree-palette-search'

const repo: Repo = {
  id: 'repo-1',
  path: '/tmp/orca',
  displayName: 'orca',
  badgeColor: '#000000',
  addedAt: 0
}

function makeWorktree(id: string, overrides: Partial<Worktree> = {}): Worktree {
  return {
    id,
    instanceId: `${id}-instance`,
    repoId: repo.id,
    path: `/tmp/${id}`,
    branch: `refs/heads/${id}`,
    head: 'abc123',
    isBare: false,
    isMainWorktree: false,
    linkedIssue: null,
    linkedPR: null,
    linkedLinearIssue: null,
    isArchived: false,
    comment: '',
    isUnread: false,
    isPinned: false,
    displayName: id,
    sortOrder: 0,
    lastActivityAt: 0,
    ...overrides
  }
}

describe('Cmd+P worktree palette search by custom section name', () => {
  it('finds active and sleeping worktrees by their custom section name', () => {
    const activeWt = makeWorktree('repo-1::/tmp/alpha', {
      displayName: 'alpha',
      hostId: 'local'
    })
    const sleepingWt = makeWorktree('repo-1::/tmp/beta', {
      displayName: 'beta',
      hostId: 'local'
    })
    const outsiderWt = makeWorktree('repo-1::/tmp/gamma', {
      displayName: 'gamma',
      hostId: 'local'
    })
    const customSidebarSections: CustomSidebarSectionsState = {
      version: 1,
      sections: [
        { id: PINNED_CUSTOM_SECTION_ID, name: '', members: [] },
        {
          id: 's-slack',
          name: 'Alertas Slack',
          members: [`local|${activeWt.id}`, `local|${sleepingWt.id}`]
        }
      ]
    }

    // Empty-query list hides sleepingWt; typed search recovers it across all non-archived worktrees.
    const scope = getWorktreePaletteSearchScope({
      hasQuery: true,
      allWorktrees: [activeWt, sleepingWt, outsiderWt],
      emptyQueryWorktrees: [activeWt, outsiderWt],
      hiddenProjects: NO_HIDDEN_PROJECTS
    })
    expect(scope.map((wt) => wt.id)).toContain(sleepingWt.id)

    const results = searchWorktrees(scope, 'Alertas Slack', new Map([[repo.id, repo]]), {
      customSidebarSections
    })
    expect(results.map((r) => r.worktreeId)).toEqual([activeWt.id, sleepingWt.id])
    expect(results[0]?.supportingText?.labelKind).toBe('section')
    expect(results[0]?.supportingText?.text).toBe('Alertas Slack')
  })

  it('keeps same-id worktrees on different hosts isolated by host-qualified identity', () => {
    const localWt = makeWorktree('repo-1::/tmp/twin', {
      displayName: 'local-twin',
      hostId: 'local'
    })
    const remoteWt = makeWorktree('repo-1::/tmp/twin', {
      displayName: 'remote-twin',
      hostId: 'ssh:builder'
    })
    const customSidebarSections: CustomSidebarSectionsState = {
      version: 1,
      sections: [
        { id: PINNED_CUSTOM_SECTION_ID, name: '', members: [] },
        { id: 's-remote', name: 'Remotos', members: [`ssh:builder|${remoteWt.id}`] }
      ]
    }

    const results = searchWorktrees([localWt, remoteWt], 'Remotos', new Map([[repo.id, repo]]), {
      customSidebarSections
    })
    expect(results).toHaveLength(1)
    expect(results[0]?.worktreeHostId).toBe('ssh:builder')
  })
})

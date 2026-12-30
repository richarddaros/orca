/** Fork-owned (richarddaros/orca): local-only CLI handlers for custom sidebar sections. */
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import { composeWorktreeHostIdentity } from '../../shared/worktree/host-qualified-identity'
import type { RuntimeWorktreeRecord } from '../../shared/worktree/catalog/runtime-worktree-contracts'
import type {
  CustomSidebarSection,
  CustomSidebarSectionsState
} from '../../shared/custom-sidebar-sections/custom-sidebar-sections-state'
import {
  getOptionalNonNegativeIntegerFlag,
  getRequiredStringFlag,
  getRequiredStringFlagAllowingEmpty
} from '../arguments/flags'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { rejectRemoteSelectionFlags } from '../dispatch/remote-selection-flag-rejection'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { getRequiredWorktreeSelector } from '../workspace-selection/workspace-selector'

type CustomSectionsListResult = CustomSidebarSectionsState

type CustomSectionsMutateResult = CustomSidebarSectionsState & {
  section: CustomSidebarSection
}

type CustomSectionsDeleteResult = CustomSidebarSectionsState & {
  deletedSectionId: string
}

type CustomSectionsAssignResult = CustomSidebarSectionsState & {
  section: CustomSidebarSection
  memberKey: string
  created: boolean
  unpinned: boolean
}

type CustomSectionsUnassignResult = CustomSidebarSectionsState & {
  memberKey: string
  removed: boolean
  unpinned: boolean
}

function assertLocalSectionContext(ctx: Pick<HandlerContext, 'flags' | 'client'>): void {
  rejectRemoteSelectionFlags(ctx.flags, 'local custom sidebar sections')
  if (ctx.client.isRemote) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Custom sidebar sections are local-only; run `orca section` against the local Orca runtime.'
    )
  }
}

async function resolveWorktreeMemberKey(
  ctx: Pick<HandlerContext, 'flags' | 'client' | 'cwd'>
): Promise<{ worktree: string; memberKey: string }> {
  const worktree = await getRequiredWorktreeSelector(ctx.flags, 'worktree', ctx.cwd, ctx.client)
  const shown = await ctx.client.call<{ worktree: RuntimeWorktreeRecord }>('worktree.show', {
    worktree,
    matchFolderWorkspaces: true
  })
  const record = shown.result.worktree
  return {
    worktree,
    memberKey: composeWorktreeHostIdentity(record.hostId ?? LOCAL_EXECUTION_HOST_ID, record.id)
  }
}

function formatSectionsList(state: CustomSectionsListResult): string {
  return state.sections
    .map((section) => {
      const label = section.name || (section.id === 'pinned' ? '(Pinned)' : '(unnamed)')
      return `${section.id}\t${label}\t(${section.members.length})`
    })
    .join('\n')
}

export const SECTION_HANDLERS: Record<string, CommandHandler> = {
  'section list': async (ctx) => {
    assertLocalSectionContext(ctx)
    const result = await ctx.client.call<CustomSectionsListResult>('customSections.list', undefined)
    printResult(result, ctx.json, formatSectionsList)
  },
  'section create': async (ctx) => {
    assertLocalSectionContext(ctx)
    const name = getRequiredStringFlag(ctx.flags, 'name')
    const result = await ctx.client.call<CustomSectionsMutateResult>('customSections.create', {
      name
    })
    printResult(result, ctx.json, (value) => `created: ${value.section.id} (${value.section.name})`)
  },
  'section rename': async (ctx) => {
    assertLocalSectionContext(ctx)
    const section = getRequiredStringFlag(ctx.flags, 'section')
    const name = getRequiredStringFlagAllowingEmpty(ctx.flags, 'name')
    const result = await ctx.client.call<CustomSectionsMutateResult>('customSections.rename', {
      section,
      name
    })
    printResult(result, ctx.json, (value) => `renamed: ${value.section.id} (${value.section.name})`)
  },
  'section delete': async (ctx) => {
    assertLocalSectionContext(ctx)
    const section = getRequiredStringFlag(ctx.flags, 'section')
    const result = await ctx.client.call<CustomSectionsDeleteResult>('customSections.delete', {
      section
    })
    printResult(result, ctx.json, (value) => `deleted: ${value.deletedSectionId}`)
  },
  'section assign': async (ctx) => {
    assertLocalSectionContext(ctx)
    const section = getRequiredStringFlag(ctx.flags, 'section')
    const createIfMissing = ctx.flags.get('create-if-missing') === true
    const index = getOptionalNonNegativeIntegerFlag(ctx.flags, 'index')
    const { worktree, memberKey } = await resolveWorktreeMemberKey(ctx)
    const result = await ctx.client.call<CustomSectionsAssignResult>('customSections.assign', {
      section,
      worktree,
      memberKey,
      ...(createIfMissing ? { createIfMissing: true } : {}),
      ...(index !== undefined ? { index } : {})
    })
    printResult(
      result,
      ctx.json,
      (value) =>
        `assigned: ${value.memberKey} -> ${value.section.id} (${value.section.name || 'Pinned'})`
    )
  },
  'section unassign': async (ctx) => {
    assertLocalSectionContext(ctx)
    const { worktree, memberKey } = await resolveWorktreeMemberKey(ctx)
    const result = await ctx.client.call<CustomSectionsUnassignResult>('customSections.unassign', {
      worktree,
      memberKey
    })
    printResult(
      result,
      ctx.json,
      (value) => `unassigned: ${value.memberKey} (removed: ${value.removed})`
    )
  }
}

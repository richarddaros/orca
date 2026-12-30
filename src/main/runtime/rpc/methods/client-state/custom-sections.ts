/** Fork-owned (richarddaros/orca): local-only RPC methods for desktop custom sidebar sections. */
import { randomBytes } from 'node:crypto'
import {
  MAX_CUSTOM_SECTIONS,
  PINNED_CUSTOM_SECTION_ID,
  addCustomSection,
  deleteCustomSection,
  normalizeCustomSidebarSections,
  placeCustomSectionMember,
  removeCustomSectionMember,
  renameCustomSection,
  type CustomSidebarSection,
  type CustomSidebarSectionsState
} from '../../../../../shared/custom-sidebar-sections/custom-sidebar-sections-state'
import {
  CustomSectionsAssignParams,
  CustomSectionsCreateParams,
  CustomSectionsDeleteParams,
  CustomSectionsRenameParams,
  CustomSectionsUnassignParams
} from '../../../../../shared/rpc-contract/client-ui/custom-sections-params'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import {
  composeWorktreeHostIdentity,
  getWorktreeIdFromHostIdentity,
  isWorktreeHostIdentity
} from '../../../../../shared/worktree/host-qualified-identity'
import type { RuntimeWorktreeRecord } from '../../../../../shared/worktree/catalog/runtime-worktree-contracts'
import { defineMethod, InvalidArgumentError, type RpcContext } from '../../core'

function assertLocalCustomSectionsCaller(
  context: Pick<RpcContext, 'clientKind' | 'callerScope'>
): void {
  if (
    context.clientKind !== undefined ||
    (context.callerScope !== undefined && context.callerScope.kind !== 'owner')
  ) {
    throw new InvalidArgumentError(
      'Custom sidebar sections are local-only and cannot be accessed from paired or remote clients.'
    )
  }
}

function newCustomSectionId(): string {
  return `s-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`
}

function readNormalizedSections(runtime: RpcContext['runtime']): CustomSidebarSectionsState {
  return normalizeCustomSidebarSections(runtime.getUIState().customSidebarSections)
}

function resolveSectionByIdOrName(
  state: CustomSidebarSectionsState,
  query: string
): CustomSidebarSection | null {
  const byId = state.sections.find((section) => section.id === query)
  if (byId) {
    return byId
  }
  const needle = query.trim().toLowerCase()
  const matches = state.sections.filter(
    (section) => section.name.trim().length > 0 && section.name.trim().toLowerCase() === needle
  )
  if (matches.length === 1) {
    return matches[0]
  }
  if (matches.length > 1) {
    throw new InvalidArgumentError(
      `Multiple sections match "${query}"; pass one of their ids: ${matches
        .map((section) => section.id)
        .join(', ')}.`
    )
  }
  return null
}

function requireSectionByIdOrName(
  state: CustomSidebarSectionsState,
  query: string
): CustomSidebarSection {
  const found = resolveSectionByIdOrName(state, query)
  if (!found) {
    throw new InvalidArgumentError(`Custom section "${query}" not found.`)
  }
  return found
}

async function resolveMemberTarget(
  params: { memberKey?: string; worktree?: string },
  runtime: RpcContext['runtime']
): Promise<{ memberKey: string; record: RuntimeWorktreeRecord | null }> {
  if (params.worktree) {
    const record = await runtime.showManagedWorktree(params.worktree, undefined, {
      matchFolders: true
    })
    const memberKey =
      params.memberKey ??
      composeWorktreeHostIdentity(record.hostId ?? LOCAL_EXECUTION_HOST_ID, record.id)
    return { memberKey, record }
  }
  const memberKey = params.memberKey!
  if (isWorktreeHostIdentity(memberKey) && typeof runtime.showManagedWorktree === 'function') {
    const rawId = getWorktreeIdFromHostIdentity(memberKey)
    if (rawId) {
      const record = await runtime
        .showManagedWorktree(`id:${rawId}`, undefined, { matchFolders: true })
        .catch(() => null)
      return { memberKey, record }
    }
  }
  return { memberKey, record: null }
}

async function syncPinnedState(
  record: RuntimeWorktreeRecord | null,
  desiredPinned: boolean,
  context: RpcContext
): Promise<boolean> {
  if (!record || Boolean(record.isPinned) === desiredPinned) {
    return false
  }
  await context.runtime.updateManagedWorktreeMeta(
    `id:${record.id}`,
    { isPinned: desiredPinned },
    context.callerScope
  )
  return true
}

export const CUSTOM_SECTION_METHODS = [
  defineMethod({
    name: 'customSections.list',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: (_params, context) => {
      assertLocalCustomSectionsCaller(context)
      const state = readNormalizedSections(context.runtime)
      return { version: state.version, sections: state.sections }
    }
  }),
  defineMethod({
    name: 'customSections.create',
    permission: 'workspace',
    share: 'not-shared',
    params: CustomSectionsCreateParams,
    handler: async (params, context) => {
      assertLocalCustomSectionsCaller(context)
      const current = readNormalizedSections(context.runtime)
      const id = params.id ?? newCustomSectionId()
      if (id === PINNED_CUSTOM_SECTION_ID || current.sections.some((s) => s.id === id)) {
        throw new InvalidArgumentError(`Custom section id "${id}" already exists.`)
      }
      if (current.sections.length >= MAX_CUSTOM_SECTIONS) {
        throw new InvalidArgumentError(`Maximum of ${MAX_CUSTOM_SECTIONS} custom sections reached.`)
      }
      const next = addCustomSection(current, { id, name: params.name }, params.firstMember)
      if (params.firstMember) {
        const { record } = await resolveMemberTarget(
          { memberKey: params.firstMember },
          context.runtime
        )
        await syncPinnedState(record, false, context)
      }
      context.runtime.updateUIState({ customSidebarSections: next })
      const section = next.sections.find((candidate) => candidate.id === id)!
      return { section, version: next.version, sections: next.sections }
    }
  }),
  defineMethod({
    name: 'customSections.rename',
    permission: 'workspace',
    share: 'not-shared',
    params: CustomSectionsRenameParams,
    handler: (params, context) => {
      assertLocalCustomSectionsCaller(context)
      const current = readNormalizedSections(context.runtime)
      const target = requireSectionByIdOrName(current, params.section)
      if (target.id !== PINNED_CUSTOM_SECTION_ID && !params.name.trim()) {
        throw new InvalidArgumentError('Custom section name cannot be empty.')
      }
      const next = renameCustomSection(current, target.id, params.name)
      context.runtime.updateUIState({ customSidebarSections: next })
      const section = next.sections.find((candidate) => candidate.id === target.id)!
      return { section, version: next.version, sections: next.sections }
    }
  }),
  defineMethod({
    name: 'customSections.delete',
    permission: 'workspace',
    share: 'not-shared',
    params: CustomSectionsDeleteParams,
    handler: (params, context) => {
      assertLocalCustomSectionsCaller(context)
      const current = readNormalizedSections(context.runtime)
      const target = requireSectionByIdOrName(current, params.section)
      if (target.id === PINNED_CUSTOM_SECTION_ID) {
        throw new InvalidArgumentError('Pinned section cannot be deleted.')
      }
      const next = deleteCustomSection(current, target.id)
      context.runtime.updateUIState({ customSidebarSections: next })
      return { deletedSectionId: target.id, version: next.version, sections: next.sections }
    }
  }),
  defineMethod({
    name: 'customSections.assign',
    permission: 'workspace',
    share: 'not-shared',
    params: CustomSectionsAssignParams,
    handler: async (params, context) => {
      assertLocalCustomSectionsCaller(context)
      const current = readNormalizedSections(context.runtime)
      const { memberKey, record } = await resolveMemberTarget(params, context.runtime)
      const existing = resolveSectionByIdOrName(current, params.section)
      if (!existing) {
        if (!params.createIfMissing) {
          throw new InvalidArgumentError(`Custom section "${params.section}" not found.`)
        }
        if (current.sections.length >= MAX_CUSTOM_SECTIONS) {
          throw new InvalidArgumentError(
            `Maximum of ${MAX_CUSTOM_SECTIONS} custom sections reached.`
          )
        }
        const id = newCustomSectionId()
        const next = addCustomSection(current, { id, name: params.section }, memberKey)
        const unpinned = await syncPinnedState(record, false, context)
        context.runtime.updateUIState({ customSidebarSections: next })
        const section = next.sections.find((candidate) => candidate.id === id)!
        return {
          section,
          memberKey,
          created: true,
          unpinned,
          version: next.version,
          sections: next.sections
        }
      }
      const toPinned = existing.id === PINNED_CUSTOM_SECTION_ID
      const next = placeCustomSectionMember(current, memberKey, existing.id, params.index)
      if (next === current && !existing.members.includes(memberKey)) {
        throw new InvalidArgumentError(`Custom section "${existing.name || existing.id}" is full.`)
      }
      const pinnedChanged = await syncPinnedState(record, toPinned, context)
      context.runtime.updateUIState({ customSidebarSections: next })
      const section = next.sections.find((candidate) => candidate.id === existing.id)!
      return {
        section,
        memberKey,
        created: false,
        unpinned: !toPinned && pinnedChanged,
        version: next.version,
        sections: next.sections
      }
    }
  }),
  defineMethod({
    name: 'customSections.unassign',
    permission: 'workspace',
    share: 'not-shared',
    params: CustomSectionsUnassignParams,
    handler: async (params, context) => {
      assertLocalCustomSectionsCaller(context)
      const current = readNormalizedSections(context.runtime)
      const { memberKey, record } = await resolveMemberTarget(params, context.runtime)
      const next = removeCustomSectionMember(current, memberKey)
      const unpinned = await syncPinnedState(record, false, context)
      if (next !== current) {
        context.runtime.updateUIState({ customSidebarSections: next })
      }
      return {
        memberKey,
        removed: next !== current,
        unpinned,
        version: next.version,
        sections: next.sections
      }
    }
  })
]

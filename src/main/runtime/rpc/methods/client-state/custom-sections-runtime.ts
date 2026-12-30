/** Fork-owned (richarddaros/orca): serialization, section/member lookup, and pin sync for local customSections RPCs. */
import { randomBytes } from 'node:crypto'
import {
  normalizeCustomSectionName,
  normalizeCustomSidebarSections,
  type CustomSidebarSection,
  type CustomSidebarSectionsState
} from '../../../../../shared/custom-sidebar-sections/custom-sidebar-sections-state'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import {
  composeWorktreeHostIdentity,
  getWorktreeIdFromHostIdentity,
  isWorktreeHostIdentity
} from '../../../../../shared/worktree/host-qualified-identity'
import type { RuntimeWorktreeRecord } from '../../../../../shared/worktree/catalog/runtime-worktree-contracts'
import { InvalidArgumentError, type RpcContext } from '../../core'

const mutationQueueByRuntime = new WeakMap<object, Promise<void>>()

/** Serializes async section mutations per runtime so concurrent calls cannot clobber each other. */
export async function withSectionMutationLock<T>(
  runtime: object,
  run: () => Promise<T>
): Promise<T> {
  const previous = mutationQueueByRuntime.get(runtime) ?? Promise.resolve()
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const tail = previous.then(() => gate)
  mutationQueueByRuntime.set(runtime, tail)
  await previous
  try {
    return await run()
  } finally {
    release()
    if (mutationQueueByRuntime.get(runtime) === tail) {
      mutationQueueByRuntime.delete(runtime)
    }
  }
}

export function assertLocalCustomSectionsCaller(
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

export function newCustomSectionId(): string {
  return `s-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`
}

export function readNormalizedSections(runtime: RpcContext['runtime']): CustomSidebarSectionsState {
  return normalizeCustomSidebarSections(runtime.getUIState().customSidebarSections)
}

export function resolveSectionByIdOrName(
  state: CustomSidebarSectionsState,
  query: string
): CustomSidebarSection | null {
  const byId = state.sections.find((section) => section.id === query)
  if (byId) {
    return byId
  }
  // Why: addCustomSection normalizes names via normalizeCustomSectionName; match using the same rule.
  const needle = normalizeCustomSectionName(query).toLowerCase()
  if (!needle) {
    return null
  }
  const matches = state.sections.filter(
    (section) =>
      section.name.trim().length > 0 &&
      normalizeCustomSectionName(section.name).toLowerCase() === needle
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

export function requireSectionByIdOrName(
  state: CustomSidebarSectionsState,
  query: string
): CustomSidebarSection {
  const found = resolveSectionByIdOrName(state, query)
  if (!found) {
    throw new InvalidArgumentError(`Custom section "${query}" not found.`)
  }
  return found
}

export async function resolveCustomSectionMemberTarget(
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

export async function syncCustomSectionPinnedState(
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

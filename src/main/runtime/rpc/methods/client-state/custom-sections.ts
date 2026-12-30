/** Fork-owned (richarddaros/orca): local-only RPC methods for desktop custom sidebar sections. */
import {
  MAX_CUSTOM_SECTIONS,
  PINNED_CUSTOM_SECTION_ID,
  addCustomSection,
  deleteCustomSection,
  placeCustomSectionMember,
  removeCustomSectionMember,
  renameCustomSection
} from '../../../../../shared/custom-sidebar-sections/custom-sidebar-sections-state'
import {
  CustomSectionsAssignParams,
  CustomSectionsCreateParams,
  CustomSectionsDeleteParams,
  CustomSectionsRenameParams,
  CustomSectionsUnassignParams
} from '../../../../../shared/rpc-contract/client-ui/custom-sections-params'
import { defineMethod, InvalidArgumentError } from '../../core'
import {
  assertLocalCustomSectionsCaller,
  newCustomSectionId,
  readNormalizedSections,
  requireSectionByIdOrName,
  resolveCustomSectionMemberTarget,
  resolveSectionByIdOrName,
  syncCustomSectionPinnedState,
  withSectionMutationLock
} from './custom-sections-runtime'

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
    handler: (params, context) => {
      assertLocalCustomSectionsCaller(context)
      return withSectionMutationLock(context.runtime, async () => {
        const id = params.id ?? newCustomSectionId()
        const precheck = readNormalizedSections(context.runtime)
        if (id === PINNED_CUSTOM_SECTION_ID || precheck.sections.some((s) => s.id === id)) {
          throw new InvalidArgumentError(`Custom section id "${id}" already exists.`)
        }
        if (precheck.sections.length >= MAX_CUSTOM_SECTIONS) {
          throw new InvalidArgumentError(
            `Maximum of ${MAX_CUSTOM_SECTIONS} custom sections reached.`
          )
        }
        if (params.firstMember) {
          const { record } = await resolveCustomSectionMemberTarget(
            { memberKey: params.firstMember },
            context.runtime
          )
          await syncCustomSectionPinnedState(record, false, context)
        }
        // Re-read after all awaits so concurrent UI edits are never overwritten.
        const current = readNormalizedSections(context.runtime)
        if (id === PINNED_CUSTOM_SECTION_ID || current.sections.some((s) => s.id === id)) {
          throw new InvalidArgumentError(`Custom section id "${id}" already exists.`)
        }
        if (current.sections.length >= MAX_CUSTOM_SECTIONS) {
          throw new InvalidArgumentError(
            `Maximum of ${MAX_CUSTOM_SECTIONS} custom sections reached.`
          )
        }
        const next = addCustomSection(current, { id, name: params.name }, params.firstMember)
        context.runtime.updateUIState({ customSidebarSections: next })
        const section = next.sections.find((candidate) => candidate.id === id)!
        return { section, version: next.version, sections: next.sections }
      })
    }
  }),
  defineMethod({
    name: 'customSections.rename',
    permission: 'workspace',
    share: 'not-shared',
    params: CustomSectionsRenameParams,
    handler: (params, context) => {
      assertLocalCustomSectionsCaller(context)
      return withSectionMutationLock(context.runtime, async () => {
        const current = readNormalizedSections(context.runtime)
        const target = requireSectionByIdOrName(current, params.section)
        if (target.id !== PINNED_CUSTOM_SECTION_ID && !params.name.trim()) {
          throw new InvalidArgumentError('Custom section name cannot be empty.')
        }
        const next = renameCustomSection(current, target.id, params.name)
        context.runtime.updateUIState({ customSidebarSections: next })
        const section = next.sections.find((candidate) => candidate.id === target.id)!
        return { section, version: next.version, sections: next.sections }
      })
    }
  }),
  defineMethod({
    name: 'customSections.delete',
    permission: 'workspace',
    share: 'not-shared',
    params: CustomSectionsDeleteParams,
    handler: (params, context) => {
      assertLocalCustomSectionsCaller(context)
      return withSectionMutationLock(context.runtime, async () => {
        const current = readNormalizedSections(context.runtime)
        const target = requireSectionByIdOrName(current, params.section)
        if (target.id === PINNED_CUSTOM_SECTION_ID) {
          throw new InvalidArgumentError('Pinned section cannot be deleted.')
        }
        const next = deleteCustomSection(current, target.id)
        context.runtime.updateUIState({ customSidebarSections: next })
        return { deletedSectionId: target.id, version: next.version, sections: next.sections }
      })
    }
  }),
  defineMethod({
    name: 'customSections.assign',
    permission: 'workspace',
    share: 'not-shared',
    params: CustomSectionsAssignParams,
    handler: (params, context) => {
      assertLocalCustomSectionsCaller(context)
      return withSectionMutationLock(context.runtime, async () => {
        const { memberKey, record } = await resolveCustomSectionMemberTarget(
          params,
          context.runtime
        )
        const precheck = readNormalizedSections(context.runtime)
        const precheckTarget = resolveSectionByIdOrName(precheck, params.section)
        if (!precheckTarget && !params.createIfMissing) {
          throw new InvalidArgumentError(`Custom section "${params.section}" not found.`)
        }
        if (!precheckTarget && precheck.sections.length >= MAX_CUSTOM_SECTIONS) {
          throw new InvalidArgumentError(
            `Maximum of ${MAX_CUSTOM_SECTIONS} custom sections reached.`
          )
        }
        if (
          precheckTarget &&
          placeCustomSectionMember(precheck, memberKey, precheckTarget.id, params.index) ===
            precheck &&
          !precheckTarget.members.includes(memberKey)
        ) {
          throw new InvalidArgumentError(
            `Custom section "${precheckTarget.name || precheckTarget.id}" is full.`
          )
        }
        const desiredPinned = precheckTarget?.id === PINNED_CUSTOM_SECTION_ID
        const pinnedChanged = await syncCustomSectionPinnedState(record, desiredPinned, context)
        // Re-read after all awaits so concurrent sidebar edits are never lost.
        const current = readNormalizedSections(context.runtime)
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
          context.runtime.updateUIState({ customSidebarSections: next })
          const section = next.sections.find((candidate) => candidate.id === id)!
          return {
            section,
            memberKey,
            created: true,
            unpinned: pinnedChanged,
            version: next.version,
            sections: next.sections
          }
        }
        const toPinned = existing.id === PINNED_CUSTOM_SECTION_ID
        const next = placeCustomSectionMember(current, memberKey, existing.id, params.index)
        if (next === current && !existing.members.includes(memberKey)) {
          throw new InvalidArgumentError(
            `Custom section "${existing.name || existing.id}" is full.`
          )
        }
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
      })
    }
  }),
  defineMethod({
    name: 'customSections.unassign',
    permission: 'workspace',
    share: 'not-shared',
    params: CustomSectionsUnassignParams,
    handler: (params, context) => {
      assertLocalCustomSectionsCaller(context)
      return withSectionMutationLock(context.runtime, async () => {
        const { memberKey, record } = await resolveCustomSectionMemberTarget(
          params,
          context.runtime
        )
        const unpinned = await syncCustomSectionPinnedState(record, false, context)
        // Re-read after all awaits so concurrent sidebar edits are never lost.
        const current = readNormalizedSections(context.runtime)
        const next = removeCustomSectionMember(current, memberKey)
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
      })
    }
  })
]

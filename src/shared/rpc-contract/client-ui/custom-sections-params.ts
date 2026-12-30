/** Fork-owned (richarddaros/orca): local-only RPC contracts for custom sidebar sections. */
import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

const NonEmptyTrimmedString = lazyZodSchema(() => z.string().trim().min(1))

export const CustomSectionsCreateParams = lazyZodSchema(() =>
  z.object({
    name: NonEmptyTrimmedString,
    id: NonEmptyTrimmedString.optional(),
    firstMember: z.string().min(1).optional()
  })
)

export const CustomSectionsRenameParams = lazyZodSchema(() =>
  z.object({
    section: NonEmptyTrimmedString,
    name: z.string()
  })
)

export const CustomSectionsDeleteParams = lazyZodSchema(() =>
  z.object({
    section: NonEmptyTrimmedString
  })
)

export const CustomSectionsAssignParams = lazyZodSchema(() =>
  z
    .object({
      section: NonEmptyTrimmedString,
      memberKey: z.string().min(1).optional(),
      worktree: z.string().min(1).optional(),
      createIfMissing: z.boolean().optional(),
      index: z.number().int().min(0).optional()
    })
    .superRefine((params, ctx) => {
      if (!params.memberKey && !params.worktree) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Pass memberKey or worktree'
        })
      }
    })
)

export const CustomSectionsUnassignParams = lazyZodSchema(() =>
  z
    .object({
      memberKey: z.string().min(1).optional(),
      worktree: z.string().min(1).optional()
    })
    .superRefine((params, ctx) => {
      if (!params.memberKey && !params.worktree) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Pass memberKey or worktree'
        })
      }
    })
)

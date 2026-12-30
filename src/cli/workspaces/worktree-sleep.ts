/** Fork-owned (richarddaros/orca): CLI command exposing the existing `worktree.sleep` RPC. */
import type { WorkspaceSleepOutcome } from '../../shared/workspace/lifecycle/workspace-sleep'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { getRequiredWorktreeSelector } from '../workspace-selection/workspace-selector'

type WorktreeSleepResult = { worktreeId: string } & Partial<WorkspaceSleepOutcome>

function formatWorktreeSleep(result: WorktreeSleepResult): string {
  const lines = [`slept: ${result.worktreeId}`]
  if (result.chatFailed) {
    lines.push('warning: one or more chats could not be confirmed stopped')
  }
  if (result.vmSuspendFailure) {
    lines.push(`warning: VM suspend failed (${result.vmSuspendFailure})`)
  }
  return lines.join('\n')
}

export const WORKTREE_SLEEP_HANDLERS: Record<string, CommandHandler> = {
  'worktree sleep': async ({ flags, client, cwd, json }) => {
    const worktree = await getRequiredWorktreeSelector(flags, 'worktree', cwd, client)
    const result = await client.call<WorktreeSleepResult>('worktree.sleep', { worktree })
    printResult(result, json, formatWorktreeSleep)
  }
}

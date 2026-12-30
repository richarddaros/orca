/** Fork-owned (richarddaros/orca): CLI spec for `orca worktree sleep`. */
import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const WORKTREE_SLEEP_COMMAND_SPEC: CommandSpec = {
  path: ['worktree', 'sleep'],
  summary: 'Put a worktree to sleep, stopping its running terminals and marking its chats asleep',
  usage: 'orca worktree sleep --worktree <selector> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'worktree'],
  notes: [
    'Stops running terminals and chats for the target workspace on this host without deleting the checkout or branch.'
  ],
  examples: [
    'orca worktree sleep --worktree active --json',
    'orca worktree sleep --worktree branch:fix-login --json'
  ]
}

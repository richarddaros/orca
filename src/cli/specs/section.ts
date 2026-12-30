/** Fork-owned (richarddaros/orca): CLI command specs for local custom sidebar sections. */
import { LOCAL_COMMAND_FLAGS } from '../arguments/args'
import type { CommandSpec } from '../discovery/command-spec'

export const SECTION_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['section', 'list'],
    summary: 'List desktop custom sidebar sections on this Orca host',
    usage: 'orca section list [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS],
    notes: [
      'Custom sidebar sections are local to this desktop runtime and never sync to paired clients.'
    ],
    examples: ['orca section list --json']
  },
  {
    path: ['section', 'create'],
    summary: 'Create a custom sidebar section on this Orca host',
    usage: 'orca section create --name <name> [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'name'],
    examples: ['orca section create --name "Alertas Slack" --json']
  },
  {
    path: ['section', 'rename'],
    summary: 'Rename a custom sidebar section on this Orca host',
    usage: 'orca section rename --section <id|name> --name <new-name> [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'section', 'name'],
    notes: ['Pass --name "" on pinned to restore its default label.'],
    examples: ['orca section rename --section s-abc123 --name "Urgente" --json']
  },
  {
    path: ['section', 'delete'],
    destructive: true,
    summary: 'Delete a custom sidebar section on this Orca host',
    usage: 'orca section delete --section <id|name> [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'section'],
    notes: [
      'Deleting a section returns its workspaces to the normal sidebar list; no workspace is deleted. Pinned cannot be deleted.'
    ],
    examples: ['orca section delete --section s-abc123 --json']
  },
  {
    path: ['section', 'assign'],
    summary: 'Assign a workspace to a custom sidebar section on this Orca host',
    usage:
      'orca section assign --section <id|name> --worktree <selector> [--create-if-missing] [--index <n>] [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'section', 'worktree', 'create-if-missing', 'index'],
    booleanFlags: ['create-if-missing'],
    notes: [
      'Resolves --worktree to its host-qualified identity key and unpins pinned workspaces when assigned to a user section.',
      'Pass --create-if-missing to create a section with the given name when none matches.'
    ],
    examples: [
      'orca section assign --section "Alertas Slack" --worktree active --create-if-missing --json'
    ]
  },
  {
    path: ['section', 'unassign'],
    summary: 'Remove a workspace from its custom sidebar section on this Orca host',
    usage: 'orca section unassign --worktree <selector> [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'worktree'],
    examples: ['orca section unassign --worktree active --json']
  }
]

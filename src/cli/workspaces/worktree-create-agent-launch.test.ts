import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import {
  AGENT_LAUNCH_LOCAL_PRESENTATION_RUNTIME_CAPABILITY,
  AGENT_LAUNCH_REPLAY_REQUIRED_RUNTIME_CAPABILITY,
  AGENT_LAUNCH_RUNTIME_CAPABILITY,
  AGENT_LAUNCH_SURFACE_RUNTIME_CAPABILITY
} from '../../shared/agent-launch/contracts/agent-launch-runtime-capability'
import { CLAUDE_INJECTED_CONFIG_DIR_ENV } from '../../shared/agent-accounts/claude/claude-profile-routing'
import { readCliAgentLaunch } from '../agents/agent-launch-request'
import type { RuntimeClient } from '../runtime/client'
import { createWorktreeWithAgent } from './worktree-create-agent-launch'

const LaunchWireSchema = z.object({
  surface: z.string().optional(),
  claudeProfile: z.unknown().optional(),
  accountEnv: z.record(z.string(), z.string()).optional()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('createWorktreeWithAgent --claude-profile', () => {
  it('forwards only { CLAUDE_CONFIG_DIR } in accountEnv and forces terminal surface on worktree create', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const call = vi.fn(async (method: string, _params?: unknown) => {
      if (method === 'status.get') {
        return {
          ok: true,
          runtimeId: 'local-rt',
          result: {
            capabilities: [
              AGENT_LAUNCH_RUNTIME_CAPABILITY,
              AGENT_LAUNCH_LOCAL_PRESENTATION_RUNTIME_CAPABILITY,
              AGENT_LAUNCH_REPLAY_REQUIRED_RUNTIME_CAPABILITY,
              AGENT_LAUNCH_SURFACE_RUNTIME_CAPABILITY
            ]
          }
        }
      }
      if (method === 'accounts.list') {
        return {
          ok: true,
          runtimeId: 'local-rt',
          result: {
            claude: {
              activeAccountId: 'acc-work',
              accounts: [
                {
                  id: 'acc-personal',
                  email: 'personal@example.com',
                  displayName: 'Personal',
                  authMethod: 'subscription-oauth',
                  createdAt: 1,
                  updatedAt: 1,
                  lastAuthenticatedAt: 1,
                  home: '/home/dev/.config/orca/claude-profiles/personal/home'
                }
              ]
            }
          }
        }
      }
      if (method === 'worktree.show') {
        return {
          ok: true,
          runtimeId: 'local-rt',
          result: {
            worktree: {
              id: 'repo-1::/tmp/wt-new',
              repoId: 'repo-1',
              path: '/tmp/wt-new',
              branch: 'feat/new',
              head: 'abc',
              displayName: 'new',
              lineage: null
            }
          }
        }
      }
      return {
        ok: true,
        runtimeId: 'local-rt',
        result: {
          worktreeId: 'repo-1::/tmp/wt-new',
          outcome: { kind: 'terminal', handle: 'term-1' },
          receipt: { mode: 'terminal', detail: 'requested terminal' }
        }
      }
    })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: createWorktreeWithAgent calls only `call` and reads `isRemote`.
    const client = { call, isRemote: false } as unknown as RuntimeClient
    const flags = new Map<string, string | boolean>([['claude-profile', 'Personal']])
    const launch = readCliAgentLaunch(flags, 'claude', { createsWorktree: true })

    await createWorktreeWithAgent({
      client,
      flags,
      create: { repo: 'id:repo-1', name: 'new-wt' },
      launch,
      json: true
    })

    const launchCall = call.mock.calls.find(([method]) => method === 'agent.launchReplay')
    expect(launchCall).toBeDefined()
    const parsed = LaunchWireSchema.parse(launchCall?.[1])
    expect(parsed.surface).toBe('terminal')
    expect(parsed.claudeProfile).toBeUndefined()
    expect(parsed.accountEnv).toEqual({
      CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/personal/home'
    })
    expect(parsed.accountEnv).not.toHaveProperty(CLAUDE_INJECTED_CONFIG_DIR_ENV)
  })

  it('refuses --claude-profile on an older host that lacks agent.launch capabilities', async () => {
    const call = vi.fn(async () => ({
      ok: true,
      runtimeId: 'old-rt',
      result: { capabilities: [] }
    }))
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: fails before any other RuntimeClient access.
    const client = { call, isRemote: false } as unknown as RuntimeClient
    const flags = new Map<string, string | boolean>([['claude-profile', '/opt/claude']])
    const launch = readCliAgentLaunch(flags, 'claude', { createsWorktree: true })

    await expect(
      createWorktreeWithAgent({
        client,
        flags,
        create: { repo: 'id:repo-1', name: 'new-wt' },
        launch,
        json: true
      })
    ).rejects.toThrow('--claude-profile')
  })
})

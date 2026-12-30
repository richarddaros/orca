import { describe, expect, it, vi } from 'vitest'
import {
  AGENT_LAUNCH_LOCAL_PRESENTATION_RUNTIME_CAPABILITY,
  AGENT_LAUNCH_REPLAY_REQUIRED_RUNTIME_CAPABILITY,
  AGENT_LAUNCH_SURFACE_RUNTIME_CAPABILITY
} from '../../shared/agent-launch/contracts/agent-launch-runtime-capability'
import { CLAUDE_INJECTED_CONFIG_DIR_ENV } from '../../shared/agent-accounts/claude/claude-profile-routing'
import type { RuntimeClient } from '../runtime/client'
import { callAgentLaunch, readCliAgentLaunch } from './agent-launch-request'
import { resolveClaudeProfileAccountEnv } from './claude-profile-resolution'

function mockClient(accountsResponse: unknown, isRemote = false) {
  const call = vi.fn(async (method: string, _params?: unknown) => {
    if (method === 'accounts.list') {
      return { ok: true, runtimeId: 'local-rt', result: accountsResponse }
    }
    return {
      ok: true,
      runtimeId: 'local-rt',
      result: {
        worktreeId: 'repo-1::/tmp/wt',
        outcome: { kind: 'terminal', handle: 'term-1' },
        receipt: { mode: 'terminal', detail: 'requested terminal' }
      }
    }
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: tests exercise only `call` and `isRemote`.
  return { call, client: { call, isRemote } as unknown as RuntimeClient }
}

const sampleAccounts = {
  claude: {
    activeAccountId: 'acc-work',
    systemDefaultHome: '/home/dev/.claude',
    accounts: [
      {
        id: 'acc-work',
        email: 'work@example.com',
        displayName: 'Work',
        authMethod: 'subscription-oauth',
        createdAt: 1,
        updatedAt: 1,
        lastAuthenticatedAt: 1,
        home: '/home/dev/.config/orca/claude-profiles/acc-work/home'
      },
      {
        id: 'acc-personal',
        email: 'personal@example.com',
        displayName: 'Personal',
        authMethod: 'subscription-oauth',
        createdAt: 2,
        updatedAt: 2,
        lastAuthenticatedAt: 2,
        home: '/home/dev/.config/orca/claude-profiles/acc-personal/home'
      }
    ]
  }
}

describe('--claude-profile resolution and accountEnv propagation', () => {
  it('resolves by id, label, email and absolute path with ONLY CLAUDE_CONFIG_DIR', async () => {
    const { client, call } = mockClient(sampleAccounts)

    expect(await resolveClaudeProfileAccountEnv(client, 'acc-personal')).toEqual({
      CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/acc-personal/home'
    })
    expect(await resolveClaudeProfileAccountEnv(client, 'work')).toEqual({
      CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/acc-work/home'
    })
    expect(await resolveClaudeProfileAccountEnv(client, 'PERSONAL@EXAMPLE.COM')).toEqual({
      CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/acc-personal/home'
    })

    call.mockClear()
    const fromPath = await resolveClaudeProfileAccountEnv(client, '/opt/claude-profiles/custom')
    expect(fromPath).toEqual({ CLAUDE_CONFIG_DIR: '/opt/claude-profiles/custom' })
    expect(Object.keys(fromPath)).toEqual(['CLAUDE_CONFIG_DIR'])
    expect(call).not.toHaveBeenCalled()
  })

  it('rejects --claude-profile on non-claude agents or chat surface', () => {
    expect(() =>
      readCliAgentLaunch(new Map([['claude-profile', 'Work']]), 'codex', { createsWorktree: false })
    ).toThrow('--agent claude')

    expect(() =>
      readCliAgentLaunch(
        new Map([
          ['claude-profile', 'Work'],
          ['surface', 'chat']
        ]),
        'claude',
        { createsWorktree: false }
      )
    ).toThrow('terminal')
  })

  it('sends only { CLAUDE_CONFIG_DIR } in params.accountEnv and never ORCA_CLAUDE_INJECTED_CONFIG_DIR', async () => {
    const { client, call } = mockClient(sampleAccounts)
    const launch = readCliAgentLaunch(
      new Map([
        ['claude-profile', 'Personal'],
        ['surface', 'terminal']
      ]),
      'claude',
      { createsWorktree: false }
    )

    await callAgentLaunch(
      client,
      launch,
      { target: { kind: 'existing', worktree: 'id:repo-1::/tmp/wt' }, presentation: 'background' },
      [
        AGENT_LAUNCH_LOCAL_PRESENTATION_RUNTIME_CAPABILITY,
        AGENT_LAUNCH_REPLAY_REQUIRED_RUNTIME_CAPABILITY,
        AGENT_LAUNCH_SURFACE_RUNTIME_CAPABILITY
      ]
    )

    const launchCall = call.mock.calls.find(([method]) => method === 'agent.launchReplay')
    expect(launchCall).toBeDefined()
    const params = launchCall?.[1] as Record<string, unknown> | undefined
    expect(params?.claudeProfile).toBeUndefined()
    expect(params?.accountEnv).toEqual({
      CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/acc-personal/home'
    })
    expect(params?.accountEnv).not.toHaveProperty(CLAUDE_INJECTED_CONFIG_DIR_ENV)
  })
})

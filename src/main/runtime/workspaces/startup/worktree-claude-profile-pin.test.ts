import { describe, expect, it } from 'vitest'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import type { AgentLaunchRuntime } from '../../../../shared/agent-launch/startup/agent-launch-runtime'
import { withHostAccountLaunchEnv } from '../../terminal/launch/host-account-launch-env'
import { terminalSpawnOptions } from '../../terminal/launch/terminal-spawn-options'
import { resolveManagedWorktreeCreateStartup } from './managed-worktree-create-startup'

const PINNED_HOME = '/home/dev/.config/orca/claude-profiles/personal/home'
const GLOBAL_HOME = '/home/dev/.config/orca/claude-profiles/work/home'
const AGENT_DEFAULT_HOME = '/home/dev/custom-agent-default-env'

const linuxLaunchRuntime: AgentLaunchRuntime = {
  platform: 'linux',
  pty: { shellOverride: undefined, terminalWindowsWslDistro: null }
}

const claudeTelemetry = {
  agent_kind: 'claude-code' as const,
  launch_source: 'cli' as const,
  request_kind: 'new' as const
}

function makeStartupBuilders(env: Record<string, string>) {
  return {
    agent: async () => ({
      agent: 'claude' as const,
      startup: {
        command: 'claude',
        env,
        launchConfig: { agentArgs: '', agentEnv: { ...env } },
        launchAgent: 'claude' as const,
        telemetry: claudeTelemetry
      },
      launchRuntime: linuxLaunchRuntime
    }),
    draft: async () => ({
      agent: 'claude' as const,
      startup: {
        command: 'claude',
        env,
        launchConfig: { agentArgs: '', agentEnv: { ...env } },
        launchAgent: 'claude' as const,
        telemetry: claudeTelemetry
      },
      launchRuntime: linuxLaunchRuntime
    })
  }
}

describe('worktree create explicitClaudeProfilePin propagation invariant', () => {
  it('propagates explicitClaudeProfilePin from startupAccountEnv through terminalSpawnOptions for agent and draft startups', async () => {
    const builders = makeStartupBuilders({ CLAUDE_CONFIG_DIR: AGENT_DEFAULT_HOME })
    const agentResult = await resolveManagedWorktreeCreateStartup(
      {
        startupAgent: 'claude',
        startupAccountEnv: { CLAUDE_CONFIG_DIR: PINNED_HOME, TRANSIENT_ONLY: 'skip' }
      },
      [],
      builders
    )
    expect(agentResult.effectiveStartup?.explicitClaudeProfilePin).toBe(true)
    expect(agentResult.effectiveStartup?.env?.CLAUDE_CONFIG_DIR).toBe(PINNED_HOME)
    expect(agentResult.effectiveStartup?.launchConfig?.agentEnv).toEqual({
      CLAUDE_CONFIG_DIR: PINNED_HOME
    })

    const merged = withHostAccountLaunchEnv(
      {
        env: agentResult.effectiveStartup?.env,
        explicitClaudeProfilePin: agentResult.effectiveStartup?.explicitClaudeProfilePin
      },
      { env: agentResult.effectiveStartup?.env },
      {
        CLAUDE_CONFIG_DIR: GLOBAL_HOME,
        [CLAUDE_INJECTED_CONFIG_DIR_ENV]: GLOBAL_HOME,
        [CLAUDE_USER_CONFIG_DIR_ENV]: '/home/dev/.claude'
      }
    )
    const spawnOpts = terminalSpawnOptions({
      launchOpts: merged,
      workspace: { id: 'repo-1::/tmp/wt' },
      preAllocatedHandle: 'h-1',
      tabId: 'tab-1',
      leafId: 'leaf-1',
      terminalColorQueryReplies: null,
      launcherSpawnArgs: {},
      commit: () => {},
      operation: { mustExist: false }
    })
    expect(spawnOpts.explicitClaudeProfilePin).toBe(true)
    expect(merged.env?.CLAUDE_CONFIG_DIR).toBe(PINNED_HOME)
    expect(merged.env?.[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBeUndefined()

    const draftResult = await resolveManagedWorktreeCreateStartup(
      {
        startupDraft: 'hello',
        startupDraftAgent: 'claude',
        startupAccountEnv: { CLAUDE_CONFIG_DIR: PINNED_HOME, TRANSIENT_ONLY: 'skip' }
      },
      [],
      builders
    )
    expect(draftResult.effectiveStartup?.explicitClaudeProfilePin).toBe(true)
    expect(draftResult.effectiveStartup?.launchConfig?.agentEnv).toEqual({
      CLAUDE_CONFIG_DIR: PINNED_HOME
    })
  })

  it('leaves explicitClaudeProfilePin undefined when only agentDefaultEnv sets CLAUDE_CONFIG_DIR', async () => {
    const builders = makeStartupBuilders({ CLAUDE_CONFIG_DIR: AGENT_DEFAULT_HOME })
    const result = await resolveManagedWorktreeCreateStartup(
      { startupAgent: 'claude' },
      [],
      builders
    )
    expect(result.effectiveStartup?.explicitClaudeProfilePin).toBeUndefined()
    expect(result.effectiveStartup?.launchConfig?.agentEnv).toEqual({
      CLAUDE_CONFIG_DIR: AGENT_DEFAULT_HOME
    })

    const merged = withHostAccountLaunchEnv(
      {
        env: result.effectiveStartup?.env,
        explicitClaudeProfilePin: result.effectiveStartup?.explicitClaudeProfilePin
      },
      { env: result.effectiveStartup?.env },
      {
        CLAUDE_CONFIG_DIR: GLOBAL_HOME,
        [CLAUDE_INJECTED_CONFIG_DIR_ENV]: GLOBAL_HOME
      }
    )
    const spawnOpts = terminalSpawnOptions({
      launchOpts: merged,
      workspace: { id: 'repo-1::/tmp/wt' },
      preAllocatedHandle: 'h-2',
      tabId: 'tab-2',
      leafId: 'leaf-2',
      terminalColorQueryReplies: null,
      launcherSpawnArgs: {},
      commit: () => {},
      operation: { mustExist: false }
    })
    expect(spawnOpts.explicitClaudeProfilePin).toBeUndefined()
  })
})

/** Fork-owned (richarddaros/orca): verifies AI Vault resume and fork pin external Claude profile dirs without altering default/managed sessions. */
import { describe, expect, it } from 'vitest'
import {
  buildAiVaultForkStartup,
  buildAiVaultLocalResumeStartup,
  getAiVaultAgentProviderSession
} from './ai-vault-resume-startup'
import { buildAiVaultRemoteResumeStartup } from './ai-vault-resume-host-startup'

const EXTERNAL_PROFILE = '/home/dev/.custom-claude-01'
const DEFAULT_PROFILE = '/home/dev/.claude'
const MANAGED_PROFILE = '/home/dev/.config/orca/claude-profiles/acc-work/home'

const linuxHost = {
  platform: 'linux' as const,
  codexHome: null,
  liveShell: undefined
}

describe('AI Vault Claude external profile pin', () => {
  it('injects CLAUDE_CONFIG_DIR and explicitClaudeProfilePin for external profile resumes and forks', () => {
    const session = {
      agent: 'claude' as const,
      sessionId: 'sess-vault-1',
      cwd: '/tmp/wt',
      codexHome: null,
      filePath: `${EXTERNAL_PROFILE}/projects/-tmp-wt/sess-vault-1.jsonl`
    }

    const resumed = buildAiVaultLocalResumeStartup({
      session,
      host: linuxHost,
      settings: null,
      embedCwd: false
    })
    expect(resumed.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(resumed.launchConfig?.agentEnv.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(resumed.explicitClaudeProfilePin).toBe(true)
    expect(resumed.providerSession).toEqual({
      key: 'session_id',
      id: 'sess-vault-1',
      transcriptPath: session.filePath
    })
    expect(getAiVaultAgentProviderSession(session)).toEqual({
      key: 'session_id',
      id: 'sess-vault-1',
      transcriptPath: session.filePath
    })

    const forked = buildAiVaultForkStartup({
      session,
      host: linuxHost,
      settings: null
    })
    expect(forked?.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(forked?.launchConfig?.agentEnv.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(forked?.explicitClaudeProfilePin).toBe(true)

    const remote = buildAiVaultRemoteResumeStartup(
      {
        ...session,
        executionHostId: 'ssh:box',
        resumeCommand: 'claude --resume sess-vault-1'
      },
      null
    )
    expect(remote?.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(remote?.explicitClaudeProfilePin).toBe(true)
  })

  it('leaves default ~/.claude and Orca-managed profile transcripts unpinned in AI Vault resume and fork', () => {
    for (const dir of [DEFAULT_PROFILE, MANAGED_PROFILE]) {
      const session = {
        agent: 'claude' as const,
        sessionId: 'sess-vault-2',
        cwd: '/tmp/wt',
        codexHome: null,
        filePath: `${dir}/projects/-tmp-wt/sess-vault-2.jsonl`
      }

      const resumed = buildAiVaultLocalResumeStartup({
        session,
        host: linuxHost,
        settings: null,
        embedCwd: false
      })
      expect(resumed.env?.CLAUDE_CONFIG_DIR).toBeUndefined()
      expect(resumed.explicitClaudeProfilePin).toBeUndefined()
      expect(resumed.providerSession).toEqual({ key: 'session_id', id: 'sess-vault-2' })
      expect(getAiVaultAgentProviderSession(session)).toEqual({
        key: 'session_id',
        id: 'sess-vault-2'
      })

      const forked = buildAiVaultForkStartup({
        session,
        host: linuxHost,
        settings: null
      })
      expect(forked?.env?.CLAUDE_CONFIG_DIR).toBeUndefined()
      expect(forked?.explicitClaudeProfilePin).toBeUndefined()
    }
  })
})

/** Fork-owned (richarddaros/orca): verifies AI Vault drag payload round-trip and paired-host legacy params preserve explicitClaudeProfilePin. */
import { afterEach, describe, expect, it } from 'vitest'
import {
  AI_VAULT_SESSION_DRAG_TYPE,
  clearAiVaultSessionDragData,
  readAiVaultSessionDragData,
  writeAiVaultSessionDragData
} from './ai-vault-session-drag'
import { buildLegacyAgentCreateTerminalParams } from '@/runtime/hosted-terminals/creation/web-runtime-legacy-agent-create-params'
import { CreateTerminalTab } from '../../../../../../shared/rpc-contract/session-tabs/session-tabs-schemas-params'

const EXTERNAL_PROFILE = '/home/dev/.custom-claude-01'

function makeMemoryDataTransfer(): DataTransfer {
  const store = new Map<string, string>()
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: tests DataTransfer setData/getData/types contract for drag serialization.
  return {
    effectAllowed: 'none',
    get types() {
      return [...store.keys()]
    },
    setData(type: string, value: string) {
      store.set(type, value)
    },
    getData(type: string) {
      return store.get(type) ?? ''
    }
  } as unknown as DataTransfer
}

afterEach(() => {
  clearAiVaultSessionDragData()
})

describe('AI Vault drag payload and paired-host legacy params explicitClaudeProfilePin', () => {
  it('round-trips explicitClaudeProfilePin through DataTransfer and rejects invalid non-boolean pin values', () => {
    const dt = makeMemoryDataTransfer()
    writeAiVaultSessionDragData(dt, {
      agent: 'claude',
      sessionId: 'sess-drag-1',
      title: 'External profile session',
      command: 'claude --resume sess-drag-1',
      sessionFilePath: `${EXTERNAL_PROFILE}/projects/-repo/sess-drag-1.jsonl`,
      sessionExecutionHostId: 'local',
      codexHome: null,
      sessionCwd: '/repo',
      env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE },
      explicitClaudeProfilePin: true,
      launchConfig: { agentArgs: '', agentEnv: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE } },
      realHomeStartup: {
        command: 'claude --resume sess-drag-1',
        env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE },
        explicitClaudeProfilePin: true
      }
    })

    const parsed = readAiVaultSessionDragData(dt)
    expect(parsed?.explicitClaudeProfilePin).toBe(true)
    expect(parsed?.env?.CLAUDE_CONFIG_DIR).toBe(EXTERNAL_PROFILE)
    expect(parsed?.realHomeStartup?.explicitClaudeProfilePin).toBe(true)

    const invalidDt = makeMemoryDataTransfer()
    invalidDt.setData(
      AI_VAULT_SESSION_DRAG_TYPE,
      JSON.stringify({
        kind: 'ai-vault-session',
        version: 1,
        agent: 'claude',
        sessionId: 'sess-drag-2',
        title: 'Bad pin',
        command: 'claude --resume sess-drag-2',
        explicitClaudeProfilePin: 'true'
      })
    )
    expect(readAiVaultSessionDragData(invalidDt)).toBeNull()
  })

  it('forwards explicitClaudeProfilePin through buildLegacyAgentCreateTerminalParams and CreateTerminalTab RPC schema', () => {
    const params = buildLegacyAgentCreateTerminalParams(
      {
        worktreeId: 'repo-1::/tmp/wt',
        agent: 'claude',
        launchAgent: 'claude',
        command: 'claude --resume sess-remote-1',
        env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE },
        explicitClaudeProfilePin: true,
        launchConfig: { agentArgs: '', agentEnv: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE } }
      },
      undefined,
      {}
    )
    expect(params.explicitClaudeProfilePin).toBe(true)

    const validated = CreateTerminalTab.safeParse(params)
    expect(validated.success).toBe(true)
    if (validated.success) {
      expect(validated.data.explicitClaudeProfilePin).toBe(true)
    }

    const forkWithPin = CreateTerminalTab.safeParse({
      worktree: 'id:repo-1::/tmp/wt',
      clientMutationId: 'mut-1',
      sourceChatFork: { sessionId: 'chat-1' },
      explicitClaudeProfilePin: true
    })
    expect(forkWithPin.success).toBe(false)
  })
})

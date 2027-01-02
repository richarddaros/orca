/** Fork-owned (richarddaros/orca): verifies createRemoteRuntimePtyTransport forwards explicitClaudeProfilePin on legacy terminal.create fallbacks. */
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { createRemoteRuntimeTransportMocks } from '../remote/remote-runtime-pty-transport-test-harness'
import type { MultiplexSubscriptionCallbacks } from '../remote/remote-runtime-pty-transport-stream-fixtures'

vi.mock('@/store/index', () => ({ useAppStore: { getState: vi.fn() } }))

const EXTERNAL_PROFILE = '/home/dev/.custom-claude-01'

let subscriptionCallbacks: MultiplexSubscriptionCallbacks = null
let resolvedPaneHandle = 'terminal-1'

const {
  runtimeCall,
  latestSubscribePayload,
  emitSnapshot,
  subscribeFrameCount,
  resetRemoteRuntimeTransport
} = createRemoteRuntimeTransportMocks({
  getCallbacks: () => subscriptionCallbacks,
  setCallbacks: (callbacks) => {
    subscriptionCallbacks = callbacks
  },
  getResolvedPaneHandle: () => resolvedPaneHandle,
  setResolvedPaneHandle: (handle) => {
    resolvedPaneHandle = handle
  }
})

async function finishConnect(connectResult: unknown): Promise<void> {
  await vi.waitFor(() => expect(subscribeFrameCount()).toBe(1))
  const streamId = latestSubscribePayload().streamId
  subscriptionCallbacks?.onResponse({
    ok: true,
    result: { type: 'subscribed', streamId, capabilities: {} }
  })
  emitSnapshot(streamId, 'prompt$ ')
  await connectResult
}

function terminalCreateCalls(): Record<string, unknown>[] {
  const calls: Record<string, unknown>[] = []
  for (const [request] of runtimeCall.mock.calls) {
    if (
      typeof request === 'object' &&
      request !== null &&
      'method' in request &&
      request.method === 'terminal.create' &&
      'params' in request &&
      typeof request.params === 'object' &&
      request.params !== null
    ) {
      calls.push(Object.fromEntries(Object.entries(request.params)))
    }
  }
  return calls
}

describe('createRemoteRuntimePtyTransport legacy terminal.create explicitClaudeProfilePin', () => {
  beforeEach(() => {
    resetRemoteRuntimeTransport()
  })

  it('forwards explicitClaudeProfilePin from transport options to legacy terminal.create', async () => {
    const { createRemoteRuntimePtyTransport } = await import('./remote-runtime-pty-transport')
    const transport = createRemoteRuntimePtyTransport('env-1', {
      worktreeId: 'wt-1',
      tabId: 'tab-legacy-1',
      leafId: 'leaf-legacy-1',
      command: 'claude --resume sess-1',
      env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE },
      explicitClaudeProfilePin: true
    })
    onTestFinished(() => transport.destroy?.())

    await finishConnect(transport.connect({ url: '', cols: 80, rows: 24, callbacks: {} }))

    expect(terminalCreateCalls()[0]).toEqual(
      expect.objectContaining({
        env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE },
        explicitClaudeProfilePin: true
      })
    )
  })

  it('forwards explicitClaudeProfilePin from connect options and lets explicit false override transport pin', async () => {
    const { createRemoteRuntimePtyTransport } = await import('./remote-runtime-pty-transport')
    const fromConnect = createRemoteRuntimePtyTransport('env-1', {
      worktreeId: 'wt-1',
      tabId: 'tab-legacy-2',
      leafId: 'leaf-legacy-2'
    })
    onTestFinished(() => fromConnect.destroy?.())

    await finishConnect(
      fromConnect.connect({
        url: '',
        cols: 80,
        rows: 24,
        command: 'claude --resume sess-2',
        env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE },
        explicitClaudeProfilePin: true,
        callbacks: {}
      })
    )

    expect(terminalCreateCalls()[0]).toEqual(
      expect.objectContaining({
        env: { CLAUDE_CONFIG_DIR: EXTERNAL_PROFILE },
        explicitClaudeProfilePin: true
      })
    )

    resetRemoteRuntimeTransport()
    const unpinnedOnReconnect = createRemoteRuntimePtyTransport('env-1', {
      worktreeId: 'wt-1',
      tabId: 'tab-legacy-3',
      leafId: 'leaf-legacy-3',
      explicitClaudeProfilePin: true
    })
    onTestFinished(() => unpinnedOnReconnect.destroy?.())

    await finishConnect(
      unpinnedOnReconnect.connect({
        url: '',
        cols: 80,
        rows: 24,
        command: 'claude --resume sess-3',
        env: {},
        explicitClaudeProfilePin: false,
        callbacks: {}
      })
    )

    expect(terminalCreateCalls()[0]?.explicitClaudeProfilePin).toBeUndefined()
  })
})

/** Fork-owned (richarddaros/orca): unit tests for cross-platform Claude transcript configDir parsing and profile pin resolution. */
import { describe, expect, it } from 'vitest'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from './claude-profile-routing'
import {
  extractClaudeConfigDirFromTranscriptPath,
  extractExternalClaudeProfileConfigDir,
  isExternalClaudeProfileConfigDir,
  resolveClaudeResumeProfilePin,
  withClaudeResumeProfileEnv
} from './claude-transcript-config-dir'

describe('extractClaudeConfigDirFromTranscriptPath', () => {
  it('extracts configDir across POSIX, Windows drive, UNC, nested subagents, and ancestor projects segments', () => {
    expect(
      extractClaudeConfigDirFromTranscriptPath(
        '/home/dev/.custom-claude-01/projects/-workspace-repo/sess-1.jsonl'
      )
    ).toBe('/home/dev/.custom-claude-01')

    expect(
      extractClaudeConfigDirFromTranscriptPath(
        '/home/dev/projects/.custom-claude-01/projects/-mnt-repo/sess-1/subagents/agent-a.jsonl'
      )
    ).toBe('/home/dev/projects/.custom-claude-01')

    expect(
      extractClaudeConfigDirFromTranscriptPath(
        'C:\\Users\\dev\\.custom-claude-01\\projects\\-repo\\sess-1.jsonl'
      )
    ).toBe('C:\\Users\\dev\\.custom-claude-01')

    expect(
      extractClaudeConfigDirFromTranscriptPath(
        'C:/Users/dev/.custom-claude-01/projects/-repo/sess-1.jsonl'
      )
    ).toBe('C:/Users/dev/.custom-claude-01')

    expect(
      extractClaudeConfigDirFromTranscriptPath(
        '\\\\wsl.localhost\\Ubuntu\\home\\dev\\.custom-claude-01\\projects\\-repo\\sess-1.jsonl'
      )
    ).toBe('\\\\wsl.localhost\\Ubuntu\\home\\dev\\.custom-claude-01')

    expect(
      extractClaudeConfigDirFromTranscriptPath(
        '\\\\fileserver\\share\\.claude-work\\projects\\-repo\\sess-1.jsonl'
      )
    ).toBe('\\\\fileserver\\share\\.claude-work')
  })

  it('rejects traversal, control characters, relative paths, bare roots, and non-jsonl files', () => {
    const invalid = [
      '',
      '   ',
      '.custom-claude-01/projects/-repo/sess.jsonl',
      './.custom-claude-01/projects/-repo/sess.jsonl',
      '~/.custom-claude-01/projects/-repo/sess.jsonl',
      'C:relative\\.custom-claude-01\\projects\\-repo\\sess.jsonl',
      '/home/dev/.custom-claude-01/../.ssh/projects/-repo/sess.jsonl',
      '/home/dev/.custom-claude-01/projects/-repo/../../etc/passwd.jsonl',
      '/home/dev/./.custom-claude-01/projects/-repo/sess.jsonl',
      '/home/dev/.custom-claude-01/projects/-repo/sess.jsonl\0',
      '/home/dev/.custom-claude-01\n/projects/-repo/sess.jsonl',
      '/home/dev/.custom-claude-01\r/projects/-repo/sess.jsonl',
      '\n/home/dev/.custom-claude-01/projects/-repo/sess.jsonl',
      '/home/dev/.custom-claude-01/projects/-repo/sess.jsonl\r',
      '\t/home/dev/.custom-claude-01/projects/-repo/sess.jsonl',
      '/projects/-repo/sess.jsonl',
      'C:\\projects\\-repo\\sess.jsonl',
      '\\\\wsl.localhost\\Ubuntu\\projects\\-repo\\sess.jsonl',
      '/home/dev/.custom-claude-01/projects/sess.jsonl',
      '/home/dev/.custom-claude-01/projects/-repo/.jsonl',
      '/home/dev/.custom-claude-01/projects/-repo/notes.txt'
    ]
    for (const candidate of invalid) {
      expect(extractClaudeConfigDirFromTranscriptPath(candidate)).toBeNull()
    }
  })
})

describe('isExternalClaudeProfileConfigDir', () => {
  it('distinguishes custom own-folder profiles from default Claude homes and Orca-managed profiles', () => {
    expect(isExternalClaudeProfileConfigDir('/home/dev/.custom-claude-01')).toBe(true)
    expect(isExternalClaudeProfileConfigDir('/home/dev/.claude-work')).toBe(true)
    expect(isExternalClaudeProfileConfigDir('/opt/claude-profiles/custom')).toBe(true)
    expect(isExternalClaudeProfileConfigDir('C:\\Users\\dev\\.custom-claude-01')).toBe(true)
    expect(
      isExternalClaudeProfileConfigDir('\\\\wsl.localhost\\Ubuntu\\home\\dev\\.custom-claude-01')
    ).toBe(true)

    expect(isExternalClaudeProfileConfigDir('/home/dev/.claude')).toBe(false)
    expect(isExternalClaudeProfileConfigDir('C:\\Users\\dev\\.claude')).toBe(false)
    expect(isExternalClaudeProfileConfigDir('/home/dev/.config/claude')).toBe(false)
    expect(
      isExternalClaudeProfileConfigDir('/home/dev/.config/orca/claude-profiles/acc-work/home')
    ).toBe(false)
    expect(
      isExternalClaudeProfileConfigDir(
        'C:\\Users\\dev\\AppData\\Roaming\\Orca\\claude-profiles\\acc-work\\home'
      )
    ).toBe(false)
    expect(isExternalClaudeProfileConfigDir('../.custom-claude-01')).toBe(false)
    expect(isExternalClaudeProfileConfigDir('\n/home/dev/.custom-claude-01')).toBe(false)
    expect(isExternalClaudeProfileConfigDir('/home/dev/.custom-claude-01\r')).toBe(false)
    expect(isExternalClaudeProfileConfigDir('\t/home/dev/.custom-claude-01')).toBe(false)
  })

  it('extractExternalClaudeProfileConfigDir returns null for default and managed transcripts', () => {
    expect(
      extractExternalClaudeProfileConfigDir('/home/dev/.custom-claude-01/projects/-repo/s.jsonl')
    ).toBe('/home/dev/.custom-claude-01')
    expect(
      extractExternalClaudeProfileConfigDir('/home/dev/.claude/projects/-repo/s.jsonl')
    ).toBeNull()
    expect(
      extractExternalClaudeProfileConfigDir(
        '/home/dev/.config/orca/claude-profiles/acc-1/home/projects/-repo/s.jsonl'
      )
    ).toBeNull()
  })
})

describe('resolveClaudeResumeProfilePin and withClaudeResumeProfileEnv', () => {
  it('preserves recorded explicit CLAUDE_CONFIG_DIR pins (including managed homes) and strips injected markers', () => {
    const managedHome = '/home/dev/.config/orca/claude-profiles/acc-personal/home'
    const pin = resolveClaudeResumeProfilePin({
      agent: 'claude',
      agentEnv: { CLAUDE_CONFIG_DIR: `${managedHome}/` },
      transcriptPath: `${managedHome}/projects/-repo/sess-1.jsonl`
    })
    expect(pin).toEqual({ configDir: managedHome, explicitClaudeProfilePin: true })

    const applied = withClaudeResumeProfileEnv(
      {
        EXISTING: '1',
        [CLAUDE_INJECTED_CONFIG_DIR_ENV]: '/home/dev/.config/orca/claude-profiles/work/home',
        [CLAUDE_USER_CONFIG_DIR_ENV]: '/home/dev/.claude'
      },
      pin
    )
    expect(applied).toEqual({ EXISTING: '1', CLAUDE_CONFIG_DIR: managedHome })
  })

  it('recovers legacy records with empty agentEnv when transcriptPath belongs to an external profile', () => {
    const pin = resolveClaudeResumeProfilePin({
      agent: 'claude',
      agentEnv: {},
      transcriptPath: '/home/dev/.custom-claude-01/projects/-repo/sess-legacy.jsonl'
    })
    expect(pin).toEqual({
      configDir: '/home/dev/.custom-claude-01',
      explicitClaudeProfilePin: true
    })
  })

  it('does not pin default/managed transcripts without a matching recorded pin or non-claude agents', () => {
    expect(
      resolveClaudeResumeProfilePin({
        agent: 'claude',
        agentEnv: {},
        transcriptPath: '/home/dev/.claude/projects/-repo/sess-default.jsonl'
      })
    ).toBeNull()

    expect(
      resolveClaudeResumeProfilePin({
        agent: 'claude',
        agentEnv: {},
        transcriptPath:
          '/home/dev/.config/orca/claude-profiles/acc-work/home/projects/-repo/sess-managed.jsonl'
      })
    ).toBeNull()

    // Session launched with agentDefaultEnv.claude.CLAUDE_CONFIG_DIR overridden by global managed account.
    expect(
      resolveClaudeResumeProfilePin({
        agent: 'claude',
        agentEnv: { CLAUDE_CONFIG_DIR: '/home/dev/custom-agent-default' },
        transcriptPath:
          '/home/dev/.config/orca/claude-profiles/acc-work/home/projects/-repo/sess-managed.jsonl'
      })
    ).toBeNull()

    // Recorded env carrying ORCA_CLAUDE_INJECTED_CONFIG_DIR is not an explicit user pin.
    expect(
      resolveClaudeResumeProfilePin({
        agent: 'claude',
        agentEnv: {
          CLAUDE_CONFIG_DIR: '/home/dev/.config/orca/claude-profiles/acc-work/home',
          [CLAUDE_INJECTED_CONFIG_DIR_ENV]: '/home/dev/.config/orca/claude-profiles/acc-work/home'
        },
        transcriptPath:
          '/home/dev/.config/orca/claude-profiles/acc-work/home/projects/-repo/sess-managed.jsonl'
      })
    ).toBeNull()

    expect(
      resolveClaudeResumeProfilePin({
        agent: 'codex',
        agentEnv: {},
        transcriptPath: '/home/dev/.custom-claude-01/projects/-repo/sess-1.jsonl'
      })
    ).toBeNull()
  })
})

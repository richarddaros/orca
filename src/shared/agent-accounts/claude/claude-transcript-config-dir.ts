/** Fork-owned (richarddaros/orca): extracts and classifies Claude config dirs from transcript paths for profile-pinned resumes. */
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from './claude-profile-routing'

const MAX_CLAUDE_PATH_LENGTH = 4096

export type ClaudeResumeProfilePin = {
  configDir: string
  explicitClaudeProfilePin: true
}

type ParsedAbsolutePath =
  | {
      kind: 'posix'
      caseInsensitive: false
      sep: '/'
      root: '/'
      segments: string[]
    }
  | {
      kind: 'drive'
      caseInsensitive: true
      sep: '/' | '\\'
      drive: string
      segments: string[]
    }
  | {
      kind: 'unc'
      caseInsensitive: boolean
      sep: '/' | '\\'
      prefix: '\\\\' | '//'
      server: string
      share: string
      segments: string[]
    }

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) {
      return true
    }
  }
  return false
}

function splitCleanSegments(rest: string, pattern: string | RegExp): string[] | null {
  if (!rest) {
    return []
  }
  const raw = rest.split(pattern)
  const cleaned: string[] = []
  for (const part of raw) {
    if (part === '.' || part === '..') {
      return null
    }
    if (part.length > 0) {
      cleaned.push(part)
    }
  }
  return cleaned
}

function parseAbsolutePath(rawPath: string | null | undefined): ParsedAbsolutePath | null {
  if (
    typeof rawPath !== 'string' ||
    rawPath.length > MAX_CLAUDE_PATH_LENGTH ||
    hasControlChar(rawPath)
  ) {
    return null
  }
  const trimmed = rawPath.trim()
  if (trimmed.length === 0) {
    return null
  }

  if (trimmed.startsWith('\\\\') || trimmed.startsWith('//')) {
    const match = /^(\\\\|\/\/)([^\\/]+)[\\/]([^\\/]+)(?:[\\/](.*))?$/.exec(trimmed)
    if (!match) {
      return null
    }
    const prefix: '\\\\' | '//' = match[1] === '\\\\' ? '\\\\' : '//'
    const server = match[2]
    const share = match[3]
    const rest = match[4] ?? ''
    if (server === '.' || server === '..' || server === '?' || share === '.' || share === '..') {
      return null
    }
    const segments = splitCleanSegments(rest, /[\\/]/)
    if (!segments) {
      return null
    }
    const serverLower = server.toLowerCase()
    const isWslUnc = serverLower === 'wsl.localhost' || serverLower === 'wsl$'
    return {
      kind: 'unc',
      caseInsensitive: !isWslUnc,
      sep: prefix === '\\\\' || trimmed.includes('\\') ? '\\' : '/',
      prefix,
      server,
      share,
      segments
    }
  }

  const driveMatch = /^([A-Za-z]:)([\\/])(.*)$/.exec(trimmed)
  if (driveMatch) {
    const drive = driveMatch[1]
    const sep: '/' | '\\' = driveMatch[2] === '\\' ? '\\' : '/'
    const segments = splitCleanSegments(driveMatch[3], /[\\/]/)
    if (!segments) {
      return null
    }
    return {
      kind: 'drive',
      caseInsensitive: true,
      sep,
      drive,
      segments
    }
  }

  if (trimmed.startsWith('/')) {
    const segments = splitCleanSegments(trimmed.slice(1), '/')
    if (!segments) {
      return null
    }
    return {
      kind: 'posix',
      caseInsensitive: false,
      sep: '/',
      root: '/',
      segments
    }
  }

  return null
}

function formatParsedPath(parsed: ParsedAbsolutePath, segments: readonly string[]): string {
  switch (parsed.kind) {
    case 'posix':
      return `/${segments.join('/')}`
    case 'drive':
      return `${parsed.drive}${parsed.sep}${segments.join(parsed.sep)}`
    case 'unc':
      return `${parsed.prefix}${parsed.server}${parsed.sep}${parsed.share}${parsed.sep}${segments.join(parsed.sep)}`
  }
}

function comparablePathKey(parsed: ParsedAbsolutePath): string {
  const segs = parsed.caseInsensitive
    ? parsed.segments.map((segment) => segment.toLowerCase())
    : parsed.segments
  switch (parsed.kind) {
    case 'posix':
      return `posix:/${segs.join('/')}`
    case 'drive':
      return `drive:${parsed.drive.toLowerCase()}/${segs.join('/')}`
    case 'unc':
      return `unc://${parsed.server.toLowerCase()}/${parsed.share.toLowerCase()}/${segs.join('/')}`
  }
}

/**
 * Extracts `<configDir>` from a Claude transcript path of the form
 * `<configDir>/projects/<projectDir>/.../<file>.jsonl` (POSIX, Windows drive, or UNC).
 * Rejects relative paths, control characters, traversal segments, and malformed paths.
 */
export function extractClaudeConfigDirFromTranscriptPath(
  transcriptPath: string | null | undefined
): string | null {
  const parsed = parseAbsolutePath(transcriptPath)
  // Require at least `<configDir>/projects/<projectDir>/<file>.jsonl`.
  if (!parsed || parsed.segments.length < 4) {
    return null
  }
  const fileName = parsed.segments.at(-1)
  if (
    !fileName ||
    fileName.length <= '.jsonl'.length ||
    !fileName.toLowerCase().endsWith('.jsonl')
  ) {
    return null
  }
  for (let i = parsed.segments.length - 3; i >= 1; i -= 1) {
    const segment = parsed.segments[i]
    const isProjects = parsed.caseInsensitive
      ? segment.toLowerCase() === 'projects'
      : segment === 'projects'
    if (isProjects) {
      return formatParsedPath(parsed, parsed.segments.slice(0, i))
    }
  }
  return null
}

/**
 * True when `configDir` is a custom/external Claude profile directory (`own-folder`),
 * excluding Claude's default homes (`~/.claude`, `~/.config/claude`) and Orca-managed
 * account homes (`.../claude-profiles/<id>/home`).
 */
export function isExternalClaudeProfileConfigDir(configDir: string | null | undefined): boolean {
  const parsed = parseAbsolutePath(configDir)
  if (!parsed || parsed.segments.length === 0) {
    return false
  }
  const lower = parsed.segments.map((segment) => segment.toLowerCase())
  const last = lower.at(-1)
  const prev = lower.at(-2) ?? null
  const prev2 = lower.at(-3) ?? null
  if (last === '.claude') {
    return false
  }
  if (prev === '.config' && last === 'claude') {
    return false
  }
  if (prev2 === 'claude-profiles' && prev !== null && prev.length > 0 && last === 'home') {
    return false
  }
  return true
}

/** Extracts `<configDir>` from a Claude transcript path only when it points to an external custom profile folder. */
export function extractExternalClaudeProfileConfigDir(
  transcriptPath: string | null | undefined
): string | null {
  const configDir = extractClaudeConfigDirFromTranscriptPath(transcriptPath)
  return configDir && isExternalClaudeProfileConfigDir(configDir) ? configDir : null
}

/**
 * Resolves whether a Claude resume carries an explicit `CLAUDE_CONFIG_DIR` profile pin.
 * - Preserves an explicitly recorded `launchConfig.agentEnv.CLAUDE_CONFIG_DIR` (without
 *   `ORCA_CLAUDE_INJECTED_CONFIG_DIR`) unless `transcriptPath` proves the session ran in a
 *   different managed/default home (e.g. `agentDefaultEnv` overridden by the desktop account).
 * - Otherwise derives an external custom profile folder from `transcriptPath`, recovering legacy
 *   records saved with empty `launchConfig.agentEnv`.
 */
export function resolveClaudeResumeProfilePin(args: {
  agent: string
  agentEnv?: Readonly<Record<string, string>> | null
  transcriptPath?: string | null
}): ClaudeResumeProfilePin | null {
  if (args.agent !== 'claude') {
    return null
  }
  const recordedRaw =
    args.agentEnv && !args.agentEnv[CLAUDE_INJECTED_CONFIG_DIR_ENV]
      ? args.agentEnv.CLAUDE_CONFIG_DIR
      : undefined
  const recordedParsed = parseAbsolutePath(recordedRaw)
  const recordedDir =
    recordedParsed && recordedParsed.segments.length > 0
      ? formatParsedPath(recordedParsed, recordedParsed.segments)
      : null
  const transcriptDir = extractClaudeConfigDirFromTranscriptPath(args.transcriptPath)
  const transcriptParsed = transcriptDir ? parseAbsolutePath(transcriptDir) : null

  if (recordedDir && recordedParsed) {
    if (!transcriptDir || !transcriptParsed) {
      return { configDir: recordedDir, explicitClaudeProfilePin: true }
    }
    if (comparablePathKey(recordedParsed) === comparablePathKey(transcriptParsed)) {
      return { configDir: recordedDir, explicitClaudeProfilePin: true }
    }
    if (isExternalClaudeProfileConfigDir(transcriptDir)) {
      return { configDir: transcriptDir, explicitClaudeProfilePin: true }
    }
    return null
  }

  if (transcriptDir && isExternalClaudeProfileConfigDir(transcriptDir)) {
    return { configDir: transcriptDir, explicitClaudeProfilePin: true }
  }
  return null
}

/** Applies a resolved Claude profile pin to `agentEnv` and drops Orca-injected routing markers. */
export function withClaudeResumeProfileEnv(
  agentEnv: Readonly<Record<string, string>> | null | undefined,
  pin: ClaudeResumeProfilePin | null
): Record<string, string> {
  if (!pin) {
    return agentEnv ? { ...agentEnv } : {}
  }
  const next: Record<string, string> = {
    ...agentEnv,
    CLAUDE_CONFIG_DIR: pin.configDir
  }
  delete next[CLAUDE_INJECTED_CONFIG_DIR_ENV]
  delete next[CLAUDE_USER_CONFIG_DIR_ENV]
  return next
}

/** Removes persisted Claude profile routing env vars so account-switch restarts target the newly selected account. */
export function stripClaudeProfileEnvKeys(
  agentEnv: Readonly<Record<string, string>>
): Record<string, string> {
  const {
    CLAUDE_CONFIG_DIR: _configDir,
    [CLAUDE_INJECTED_CONFIG_DIR_ENV]: _injected,
    [CLAUDE_USER_CONFIG_DIR_ENV]: _userDir,
    ...rest
  } = agentEnv
  return rest
}

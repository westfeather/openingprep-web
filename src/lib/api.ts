import type { Color, Game, MoveStat, Speed } from './types'

import { DirectUnavailable, periodStart, SiteError, type Period, type Progress } from './sources/common'
import { streamLichess, fetchStudyDirect } from './sources/lichess'
import { streamChesscom } from './sources/chesscom'
import { FETCH_IN_BROWSER } from '../config'

export type { Period, Progress }
export type Site = 'lichess' | 'chesscom' | 'masters'

/**
 * Streams a player's games. `onBatch` is called for every chunk that arrives, so the
 * opening tree can grow while loading.
 *
 * First choice: the visitor's browser asks Lichess / Chess.com directly (each visitor has
 * their own rate limit there). If the browser can't reach the site (blocked by CORS, an
 * extension, a firewall) before any game arrived, our own server fetches them instead.
 */
export async function streamGames(
  site: Site,
  username: string,
  period: Period,
  since: string | null,
  speeds: Speed[],
  color: Color,
  onBatch: (games: Game[], progress: Progress) => void,
  signal: AbortSignal,
): Promise<{ capped: boolean }> {
  if (site === 'masters') return streamMastersPlayer(username, period, since, color, onBatch, signal)
  if (FETCH_IN_BROWSER) {
    let received = 0
    const counting = (games: Game[], p: Progress) => {
      received += games.length
      onBatch(games, p)
    }
    try {
      const opts = { username, since: periodStart(period, since), speeds, color, signal }
      await (site === 'lichess' ? streamLichess(opts, counting) : streamChesscom(opts, counting))
      return { capped: false }
    } catch (err) {
      if (!(err instanceof DirectUnavailable) || received > 0) {
        if (err instanceof SiteError) throw new Error(err.message)
        throw err
      }
      console.info(`[OpeningPrep] ${site} not reachable from the browser (${err.message}); loading via the server.`)
    }
  }
  return streamGamesViaServer(site, username, period, since, speeds, color, onBatch, signal)
}

async function streamGamesViaServer(
  site: Site,
  username: string,
  period: Period,
  since: string | null,
  speeds: Speed[],
  color: Color,
  onBatch: (games: Game[], progress: Progress) => void,
  signal: AbortSignal,
): Promise<{ capped: boolean }> {
  const params = new URLSearchParams({ source: site, username, period })
  if (period === 'custom' && since) params.set('since', since)
  params.set('speeds', speeds.join(','))
  params.set('color', color)
  const res = await fetch(`/api/games/stream?${params}`, { signal })
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.detail ?? `HTTP ${res.status}`)
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.trim()) continue
      const msg = JSON.parse(line)
      if (msg.type === 'batch') onBatch(msg.games, { loaded: msg.loaded, percent: msg.percent })
      else if (msg.type === 'error') throw new Error(msg.detail)
      else if (msg.type === 'done') return { capped: msg.capped }
    }
  }
  throw new Error('Connection closed before all games arrived')
}

/** A player from our masters database (`key` from the search) as the opponent. */
async function streamMastersPlayer(
  key: string,
  period: Period,
  since: string | null,
  color: Color,
  onBatch: (games: Game[], progress: Progress) => void,
  signal: AbortSignal,
): Promise<{ capped: boolean }> {
  const params = new URLSearchParams({ key, color, period })
  if (period === 'custom' && since) params.set('since', since)
  const res = await fetch(`/api/masters/player?${params}`, { signal })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.detail ?? `HTTP ${res.status}`)
  }
  const { games } = (await res.json()) as { games: Game[] }
  onBatch(games, { loaded: games.length, percent: 100 })
  return { capped: false }
}

export interface MastersPlayer {
  key: string
  name: string
  fide: number | null
  games: number
  first_played: number | null
  last_played: number | null
  max_elo: number | null
}

/** Players in the masters database whose name matches what was typed. */
export async function searchMastersPlayers(q: string, signal: AbortSignal): Promise<MastersPlayer[]> {
  const res = await fetch(`/api/masters/players?${new URLSearchParams({ q })}`, { signal })
  if (!res.ok) return []
  return (await res.json()).players ?? []
}

export interface MastersInfo {
  available: boolean
  games?: number
  min_elo?: number
  /** Games per rating limit, e.g. {"2000": 448000, "2200": 300000}. Missing on an old database. */
  bands?: Record<string, number>
  first_date?: string
  last_date?: string
  source?: string
  license?: string
}

export async function fetchMastersInfo(): Promise<MastersInfo> {
  const res = await fetch('/api/masters/info')
  return res.ok ? res.json() : { available: false }
}

export async function fetchMasters(fen: string, minElo: number, signal: AbortSignal): Promise<MoveStat[]> {
  const res = await fetch(`/api/masters?${new URLSearchParams({ fen, min_elo: String(minElo) })}`, { signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()).moves
}

/** PGN of a public/unlisted Lichess study (link), or of all public studies of a Lichess user. */
export async function fetchLichessStudy(ref: string): Promise<string> {
  if (FETCH_IN_BROWSER) {
    try {
      return await fetchStudyDirect(ref)
    } catch (err) {
      if (!(err instanceof DirectUnavailable)) throw err
    }
  }
  const res = await fetch(`/api/lichess/study?${new URLSearchParams({ ref })}`)
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.detail ?? `HTTP ${res.status}`)
  }
  return res.text()
}

export interface FoundAccount {
  site: 'lichess' | 'chesscom'
  username: string
  url: string
  real_name: string | null
  country: string | null
  location: string | null
  title: string | null
  score: number
  reasons: string[]
}

export interface FindResult {
  candidates: FoundAccount[]
  fide: { name: string; federation: string; standard: number | null; year: number | null; title: string | null } | null
  web: boolean
}

/** Searches Lichess / Chess.com accounts for a real name (on our server). `onStep` tells what it is doing. */
export async function findAccount(
  name: string, country: string, rating: string, onStep: (text: string) => void,
  onPartial: (candidates: FoundAccount[]) => void, signal: AbortSignal,
): Promise<FindResult> {
  const params = new URLSearchParams({ name })
  if (country) params.set('country', country)
  if (rating) params.set('rating', rating)
  const res = await fetch(`/api/find-account?${params}`, { signal })
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null)
    throw new Error(typeof body?.detail === 'string' ? body.detail : `HTTP ${res.status}`)
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.trim()) continue
      const msg = JSON.parse(line)
      if (msg.type === 'step') onStep(msg.text)
      else if (msg.type === 'partial') onPartial(msg.candidates)
      else if (msg.type === 'error') throw new Error(msg.detail)
      else if (msg.type === 'result') return msg as FindResult
    }
  }
  throw new Error('Connection closed before the search finished')
}

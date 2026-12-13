// Chess.com, straight from the browser: the public monthly game archives (Published-Data API).
import type { Game, Speed } from '../types'
import { Batcher, directFetch, MAX_PLIES, SiteError, type FetchOptions, type Progress } from './common'

const SPEEDS: Record<string, Speed> = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', daily: 'correspondence' }

/** SAN moves from a PGN, without checking them (the background worker replays and checks every game). */
export function pgnMoves(pgn: string): string[] {
  const movetext = pgn.replace(/^\[.*\]\s*$/gm, '').replace(/\{[^}]*\}/g, ' ').replace(/\([^()]*\)/g, ' ')
  const out: string[] = []
  for (const tok of movetext.split(/\s+/)) {
    if (!tok || /^\d+\.+$/.test(tok) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok) || tok.startsWith('$')) continue
    out.push(tok.replace(/^\d+\.+/, '').replace(/[!?]+$/, ''))
    if (out.length >= MAX_PLIES) break
  }
  return out.filter(Boolean)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseChesscomGame(data: any): Game | null {
  if ((data.rules ?? 'chess') !== 'chess') return null
  const pgn: string = data.pgn ?? ''
  if (pgn.includes('[SetUp "1"]')) return null
  const moves = pgnMoves(pgn)
  if (!moves.length) return null
  const white = data.white ?? {}, black = data.black ?? {}
  const result = white.result === 'win' ? '1-0' : black.result === 'win' ? '0-1' : '1/2-1/2'
  const url: string | undefined = data.url
  return {
    id: url ? url.split('/').pop()! : String(data.end_time),
    source: 'chesscom',
    url: url ?? null,
    white: white.username ?? '?',
    black: black.username ?? '?',
    white_rating: white.rating ?? null,
    black_rating: black.rating ?? null,
    result,
    speed: SPEEDS[data.time_class] ?? 'other',
    played_at: Number(data.end_time ?? 0),
    moves,
  }
}

const monthStart = (url: string) => {
  const [y, m] = url.replace(/\/+$/, '').split('/').slice(-2).map(Number)
  return Date.UTC(y, m - 1, 1) / 1000
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function streamChesscom(opts: FetchOptions, onBatch: (g: Game[], p: Progress) => void): Promise<number> {
  const { username, speeds, color, signal } = opts
  const lower = username.toLowerCase()
  const res = await directFetch(`https://api.chess.com/pub/player/${encodeURIComponent(lower)}/games/archives`, { signal })
  if (res.status === 404) throw new SiteError(`Chess.com user '${username}' not found`)
  if (!res.ok) throw new SiteError(`Chess.com answered ${res.status}`)
  const archives: string[] = (await res.json()).archives ?? []
  const since = Math.max(opts.since, archives.length ? monthStart(archives[0]) : opts.since)

  const batcher = new Batcher(since, onBatch)
  for (const url of [...archives].reverse()) {
    if (monthStart(url) + 31 * 86400 < since) break // this month ends before the period starts
    let month = await directFetch(url, { signal })
    if (month.status === 429) { // rate limited: wait and retry once
      await sleep(2000)
      month = await directFetch(url, { signal })
    }
    if (!month.ok) throw new SiteError(`Chess.com answered ${month.status}`)
    const games = ((await month.json()).games ?? []).reverse()
    for (const data of games) {
      if (data.rated === false || Number(data.end_time ?? 0) < since) continue
      if (!speeds.includes(SPEEDS[data.time_class] ?? 'other')) continue
      if ((data[color]?.username ?? '').toLowerCase() !== lower) continue
      const game = parseChesscomGame(data)
      if (game) batcher.add(game)
    }
  }
  return batcher.finish()
}

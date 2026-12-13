// Lichess, straight from the browser: public games export (newest first, streamed as NDJSON).
import type { Game, Speed } from '../types'
import { Batcher, directFetch, MAX_PLIES, readLines, SiteError, type FetchOptions, type Progress } from './common'

const SPEEDS: Record<string, Speed> = {
  ultraBullet: 'bullet', bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', classical: 'classical', correspondence: 'correspondence',
}
const PERF_TYPES: Record<string, string> = {
  bullet: 'ultraBullet,bullet', blitz: 'blitz', rapid: 'rapid', classical: 'classical', correspondence: 'correspondence',
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseLichessGame(data: any): Game | null {
  if ((data.variant ?? 'standard') !== 'standard' || data.initialFen) return null
  const moves: string[] = (data.moves ?? '').split(' ').filter(Boolean)
  if (!moves.length) return null
  const players = data.players ?? {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const name = (p: any) => p?.user?.name ?? (p?.aiLevel ? `Stockfish level ${p.aiLevel}` : '?')
  const result = data.winner === 'white' ? '1-0' : data.winner === 'black' ? '0-1'
    : ['started', 'created'].includes(data.status) ? '*' : '1/2-1/2'
  return {
    id: data.id,
    source: 'lichess',
    url: `https://lichess.org/${data.id}`,
    white: name(players.white),
    black: name(players.black),
    white_rating: players.white?.rating ?? null,
    black_rating: players.black?.rating ?? null,
    result,
    speed: SPEEDS[data.speed] ?? 'other',
    played_at: Math.floor((data.createdAt ?? 0) / 1000),
    moves: moves.slice(0, MAX_PLIES),
  }
}

async function check(res: Response, username: string) {
  if (res.status === 404) throw new SiteError(`Lichess user '${username}' not found`)
  if (res.status === 429) throw new SiteError('Lichess is rate limiting you. Wait a minute and try again.')
  if (!res.ok) throw new SiteError(`Lichess answered ${res.status}`)
}

export async function streamLichess(opts: FetchOptions, onBatch: (g: Game[], p: Progress) => void): Promise<number> {
  const { username, speeds, color, signal } = opts
  let since = opts.since

  // Checks the user exists; for "all time" start at the account's creation date
  const userRes = await directFetch(`https://lichess.org/api/user/${encodeURIComponent(username)}`, { signal })
  await check(userRes, username)
  const created = Math.floor(((await userRes.json()).createdAt ?? 0) / 1000)
  since = Math.max(since, created)

  const params = new URLSearchParams({
    since: String(since * 1000), moves: 'true', rated: 'true', pgnInJson: 'false',
    clocks: 'false', evals: 'false', opening: 'false', color,
    perfType: [...speeds].sort().map((s) => PERF_TYPES[s]).join(','),
  })
  const res = await directFetch(`https://lichess.org/api/games/user/${encodeURIComponent(username)}?${params}`, {
    headers: { Accept: 'application/x-ndjson' },
    signal,
  })
  await check(res, username)
  if (!res.body) throw new SiteError('Empty answer from Lichess')

  const batcher = new Batcher(since, onBatch)
  for await (const line of readLines(res.body)) {
    if (!line.trim()) continue
    const game = parseLichessGame(JSON.parse(line))
    if (game) batcher.add(game)
  }
  return batcher.finish()
}

const STUDY_RE = /lichess\.org\/study\/([A-Za-z0-9]{8})/
const USERNAME_RE = /^[A-Za-z0-9_-]{2,30}$/

/** Export URL for a study link, or for all public studies of a username. */
export function studyExportUrl(ref: string): string {
  const m = ref.match(STUDY_RE)
  const params = 'clocks=false&comments=true&variations=true&orientation=true'
  if (m) return `https://lichess.org/api/study/${m[1]}.pgn?${params}`
  const name = ref.trim().replace(/^https?:\/\//, '').replace(/^lichess\.org\/@\//, '').replace(/\/+$/, '')
  if (USERNAME_RE.test(name)) return `https://lichess.org/api/study/by/${name}/export.pgn?${params}`
  throw new SiteError('Paste a Lichess study link or a Lichess username')
}

export async function fetchStudyDirect(ref: string): Promise<string> {
  const res = await directFetch(studyExportUrl(ref), {})
  if (res.status === 404) throw new SiteError("Study not found. Is it public or unlisted? Private studies can't be read.")
  if (res.status === 429) throw new SiteError('Lichess is rate limiting you. Wait a minute and try again.')
  if (!res.ok) throw new SiteError(`Lichess answered ${res.status}`)
  const text = await res.text()
  if (!text.trim()) throw new SiteError('No public studies found for this user.')
  return text
}

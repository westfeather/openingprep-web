// Repertoires: PGN files (with variations and comments) turned into "what do I play here?" per position.
import { Chess } from 'chess.js'
import { positionKey } from './tree'
import type { Color } from './types'

export interface Repertoire {
  id: string
  name: string
  /** The side this repertoire is for: your moves are this colour's moves. */
  side: Color
  pgn: string
  enabled: boolean
  source: 'file' | 'paste' | 'lichess'
  addedAt: number
}

export interface RepertoireMove {
  san: string
  /** Repertoires (names) that contain this move here. */
  from: string[]
  comments: string[]
  /** True when it's the repertoire's own side to move: this is the move you play. */
  yours: boolean
}

/** position key -> san -> move info */
export type RepertoireIndex = Map<string, Map<string, RepertoireMove>>

export interface ParseResult {
  chapters: number
  positions: number
  errors: number
  /** Orientation tag from a Lichess study, if every chapter agrees. */
  orientation: Color | null
}

const TOKEN_RE = /\{[^}]*\}|;[^\n]*|\(|\)|\$\d+|[^\s(){};]+/g
const RESULT_RE = /^(1-0|0-1|1\/2-1\/2|\*)$/
const MOVE_NUMBER_RE = /^\d+\.+$/

function cleanComment(text: string): string {
  return text
    .replace(/\[%[^\]]*\]/g, '') // engine/clock commands like [%eval 0.3] [%cal Ge2e4]
    .replace(/\s+/g, ' ')
    .trim()
}

/** Splits a PGN file into games (chapters): each with its headers and movetext. */
function splitGames(text: string): { headers: Record<string, string>; movetext: string }[] {
  const games: { headers: Record<string, string>; movetext: string }[] = []
  let headers: Record<string, string> = {}
  let movetext: string[] = []
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const m = raw.match(/^\s*\[(\w+)\s+"(.*)"\]\s*$/)
    if (m) {
      if (movetext.join('').trim()) {
        games.push({ headers, movetext: movetext.join('\n') })
        headers = {}
        movetext = []
      }
      headers[m[1]] = m[2]
    } else {
      movetext.push(raw)
    }
  }
  if (movetext.join('').trim()) games.push({ headers, movetext: movetext.join('\n') })
  return games
}

/**
 * Adds every move of every variation of a PGN to the index.
 * A variation "( … )" is an alternative to the move right before it.
 */
export function indexPgn(index: RepertoireIndex, rep: Pick<Repertoire, 'name' | 'side' | 'pgn'>): ParseResult {
  const games = splitGames(rep.pgn)
  let positions = 0
  let errors = 0
  const orientations = new Set<string>()

  for (const { headers, movetext } of games) {
    if (headers.Orientation) orientations.add(headers.Orientation.toLowerCase())
    const startFen = headers.SetUp === '1' && headers.FEN ? headers.FEN : undefined
    let board: Chess
    try {
      board = new Chess(startFen)
    } catch {
      errors++
      continue
    }
    // fenBefore: position before the last move played (where a variation would branch off)
    let fenBefore = board.fen()
    let lastEdge: RepertoireMove | null = null
    const stack: { fen: string; fenBefore: string; lastEdge: RepertoireMove | null }[] = []
    let skipDepth = 0 // inside a variation that couldn't be followed

    for (const tok of movetext.match(TOKEN_RE) ?? []) {
      if (tok === '(') {
        if (skipDepth) { skipDepth++; continue }
        stack.push({ fen: board.fen(), fenBefore, lastEdge })
        board = new Chess(fenBefore)
        lastEdge = null
        continue
      }
      if (tok === ')') {
        if (skipDepth) { skipDepth--; continue }
        const prev = stack.pop()
        if (prev) {
          board = new Chess(prev.fen)
          fenBefore = prev.fenBefore
          lastEdge = prev.lastEdge
        }
        continue
      }
      if (skipDepth) continue
      if (tok.startsWith('{') || tok.startsWith(';')) {
        const comment = cleanComment(tok.startsWith('{') ? tok.slice(1, -1) : tok.slice(1))
        if (comment && lastEdge && !lastEdge.comments.includes(comment)) lastEdge.comments.push(comment)
        continue
      }
      if (tok.startsWith('$') || RESULT_RE.test(tok) || MOVE_NUMBER_RE.test(tok)) continue

      const san = tok.replace(/^\d+\.+/, '').replace(/[!?]+$/, '')
      if (!san) continue
      const key = positionKey(board.fen())
      const before = board.fen()
      let move
      try {
        move = board.move(san)
      } catch {
        // An illegal move: ignore the rest of this line (until its variation closes)
        errors++
        if (stack.length) skipDepth = 1
        else break
        continue
      }
      fenBefore = before
      let node = index.get(key)
      if (!node) index.set(key, (node = new Map()))
      let edge = node.get(move.san)
      if (!edge) {
        edge = { san: move.san, from: [], comments: [], yours: (move.color === 'w') === (rep.side === 'white') }
        node.set(move.san, edge)
        positions++
      }
      if (!edge.from.includes(rep.name)) edge.from.push(rep.name)
      lastEdge = edge
    }
  }

  const orientation = orientations.size === 1 ? ([...orientations][0] as Color) : null
  return { chapters: games.length, positions, errors, orientation: orientation === 'white' || orientation === 'black' ? orientation : null }
}

export function buildIndex(reps: Repertoire[]): RepertoireIndex {
  const index: RepertoireIndex = new Map()
  for (const rep of reps) if (rep.enabled) indexPgn(index, rep)
  return index
}

export function repertoireAt(index: RepertoireIndex, fen: string): RepertoireMove[] {
  const node = index.get(positionKey(fen))
  return node ? [...node.values()] : []
}

// ---------------------------------------------------------------- storage (in this browser)

const STORAGE_KEY = 'openingprep.repertoires.v1'
const OLD_STORAGE_KEY = 'chessprep.repertoires.v1' // from before the rename to OpeningPrep

export function loadRepertoires(): Repertoire[] {
  try {
    let raw = localStorage.getItem(STORAGE_KEY)
    if (raw === null && (raw = localStorage.getItem(OLD_STORAGE_KEY)) !== null) {
      // Move repertoires saved under the old name
      localStorage.setItem(STORAGE_KEY, raw)
      localStorage.removeItem(OLD_STORAGE_KEY)
    }
    return raw ? (JSON.parse(raw) as Repertoire[]) : []
  } catch {
    return []
  }
}

/** Returns false if the browser refused (storage full or blocked). */
export function saveRepertoires(reps: Repertoire[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reps))
    return true
  } catch {
    return false
  }
}

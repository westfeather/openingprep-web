// Reads a PGN file in the browser, so users can load games from their own databases.
import { Chess } from 'chess.js'
import type { Game, Result, Speed } from './types'

const MAX_PLIES = 40

function header(block: string, tag: string): string | undefined {
  return block.match(new RegExp(`\\[${tag} "([^"]*)"\\]`))?.[1]
}

function speedFromTimeControl(tc?: string): Speed {
  if (!tc || tc === '-' || tc === '?') return 'other'
  const [base, inc] = tc.split('+').map(Number)
  if (Number.isNaN(base)) return 'other'
  const est = base + 40 * (inc || 0) // Lichess' estimate of game duration
  if (est < 180) return 'bullet'
  if (est < 480) return 'blitz'
  if (est < 1500) return 'rapid'
  return 'classical'
}

export function parsePgn(text: string, fileName: string): Game[] {
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n(?=\[)/)
  const games: Game[] = []
  const chess = new Chess()
  blocks.forEach((block, i) => {
    if (!block.trim() || header(block, 'SetUp') === '1') return
    const movetext = block.replace(/^\[.*\]$/gm, '')
      .replace(/\{[^}]*\}/g, ' ')         // comments
      .replace(/\([^()]*\)/g, ' ')        // simple variations
      .replace(/\$\d+/g, ' ')             // NAGs
      .replace(/\d+\.(\.\.)?/g, ' ')      // move numbers
      .replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, '')
    chess.reset()
    const moves: string[] = []
    for (const token of movetext.split(/\s+/).filter(Boolean)) {
      if (moves.length >= MAX_PLIES) break
      try {
        moves.push(chess.move(token.replace(/[!?]+$/, '')).san)
      } catch {
        break
      }
    }
    if (!moves.length) return
    const date = header(block, 'UTCDate') ?? header(block, 'Date') ?? ''
    const ts = Date.parse(date.replace(/\./g, '-').replace(/\?\?/g, '01'))
    const result = (header(block, 'Result') ?? '*') as Result
    games.push({
      id: `${fileName}-${i}`,
      source: 'pgn',
      url: null,
      white: header(block, 'White') ?? '?',
      black: header(block, 'Black') ?? '?',
      white_rating: Number(header(block, 'WhiteElo')) || null,
      black_rating: Number(header(block, 'BlackElo')) || null,
      result: ['1-0', '0-1', '1/2-1/2'].includes(result) ? result : '*',
      speed: speedFromTimeControl(header(block, 'TimeControl')),
      played_at: Number.isNaN(ts) ? 0 : Math.floor(ts / 1000),
      moves,
    })
  })
  return games
}

// Builds an opening tree keyed by position, so transpositions end up in the same node.
import { Chess } from 'chess.js'
import type { Game, MoveStat } from './types'

export type Tree = Map<string, Map<string, MoveStat>>

/** A game with the position before each move worked out once, so filtering stays instant. */
export interface PreparedGame {
  game: Game
  keys: string[] // position key before each move
  sans: string[] // the move played from that position
}

/** FEN without the move counters: two move orders reaching the same position share a key. */
export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

const chess = new Chess()

export function prepareGames(games: Game[]): PreparedGame[] {
  return games.map((game) => {
    chess.reset()
    const keys: string[] = []
    const sans: string[] = []
    for (const san of game.moves) {
      const key = positionKey(chess.fen())
      try {
        sans.push(chess.move(san).san)
      } catch {
        break // corrupt or unexpected move: stop this game here
      }
      keys.push(key)
    }
    return { game, keys, sans }
  })
}

export function buildTree(prepared: PreparedGame[]): Tree {
  const tree: Tree = new Map()
  for (const { game, keys, sans } of prepared) {
    for (let i = 0; i < keys.length; i++) {
      let node = tree.get(keys[i])
      if (!node) tree.set(keys[i], (node = new Map()))
      let stat = node.get(sans[i])
      if (!stat) node.set(sans[i], (stat = { san: sans[i], games: 0, white: 0, draws: 0, black: 0, lastPlayed: 0, game }))
      stat.games++
      if (game.result === '1-0') stat.white++
      else if (game.result === '0-1') stat.black++
      else stat.draws++
      if (game.played_at > stat.lastPlayed) {
        stat.lastPlayed = game.played_at
        stat.game = game
      }
    }
  }
  return tree
}

export function movesAt(tree: Tree, fen: string): MoveStat[] {
  const node = tree.get(positionKey(fen))
  if (!node) return []
  return [...node.values()].sort((a, b) => b.games - a.games)
}

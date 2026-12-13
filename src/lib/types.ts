export type Speed = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'correspondence' | 'other'
export type Result = '1-0' | '0-1' | '1/2-1/2' | '*'
export type Color = 'white' | 'black'

export interface Game {
  id: string
  source: 'lichess' | 'chesscom' | 'pgn' | 'broadcast'
  url: string | null
  white: string
  black: string
  white_rating: number | null
  black_rating: number | null
  result: Result
  speed: Speed
  played_at: number
  moves: string[]
  /** Tournament name, for master games. */
  event?: string | null
}

export interface MoveStat {
  san: string
  games: number
  white: number
  draws: number
  black: number
  lastPlayed: number
  /** The most recent game with this move (shown when there is only one). */
  game: Game
}

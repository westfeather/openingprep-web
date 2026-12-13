// Works out the positions of incoming games off the main thread, so the page never freezes
// (replaying moves costs about 0.1 ms each: 5000 games take several seconds).
import { prepareGames } from './tree'
import type { Game } from './types'

self.onmessage = (e: MessageEvent<{ loadId: number; games: Game[] }>) => {
  const { loadId, games } = e.data
  self.postMessage({ loadId, prepared: prepareGames(games) })
}

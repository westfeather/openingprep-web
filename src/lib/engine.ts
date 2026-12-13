// Thin wrapper around Stockfish running in a Web Worker (UCI protocol).
import { ENGINE_MAX_DEPTH, ENGINE_URL } from '../config'

export const ENGINE_LINES = 2

export interface EngineInfo {
  /** 1 = best line, 2 = second best, … */
  multipv: number
  depth: number
  /** Score from White's point of view, in centipawns. */
  cp?: number
  /** Mate in n from White's point of view (negative: Black mates). */
  mate?: number
  pv: string[] // UCI moves
  fen: string
}

export class Engine {
  private worker: Worker
  private ready: Promise<void>
  private currentFen = ''
  onInfo: (info: EngineInfo) => void = () => {}

  constructor() {
    this.worker = new Worker(ENGINE_URL)
    this.ready = new Promise((resolve) => {
      const onReady = (e: MessageEvent) => {
        if (e.data === 'readyok') {
          this.worker.removeEventListener('message', onReady)
          resolve()
        }
      }
      this.worker.addEventListener('message', onReady)
    })
    this.worker.addEventListener('message', (e) => this.handle(String(e.data)))
    this.send('uci')
    this.send('setoption name Hash value 32')
    this.send(`setoption name MultiPV value ${ENGINE_LINES}`)
    this.send('isready')
  }

  private send(cmd: string) {
    this.worker.postMessage(cmd)
  }

  private handle(line: string) {
    if (!line.startsWith('info') || !line.includes(' pv ')) return
    const multipv = Number(line.match(/ multipv (\d+)/)?.[1] ?? 1)
    const depth = Number(line.match(/ depth (\d+)/)?.[1] ?? 0)
    const cpMatch = line.match(/ score cp (-?\d+)/)
    const mateMatch = line.match(/ score mate (-?\d+)/)
    const pv = line.split(' pv ')[1].trim().split(/\s+/)
    const whiteToMove = this.currentFen.split(' ')[1] === 'w'
    const sign = whiteToMove ? 1 : -1 // UCI scores are from the side to move
    this.onInfo({
      multipv,
      depth,
      cp: cpMatch ? sign * Number(cpMatch[1]) : undefined,
      mate: mateMatch ? sign * Number(mateMatch[1]) : undefined,
      pv,
      fen: this.currentFen,
    })
  }

  async analyse(fen: string) {
    await this.ready
    this.send('stop')
    this.currentFen = fen
    this.send(`position fen ${fen}`)
    this.send(`go depth ${ENGINE_MAX_DEPTH}`)
  }

  stop() {
    this.send('stop')
  }

  destroy() {
    this.worker.terminate()
  }
}

/** "+0.35", "−1.20", "+M3" (mate in 3 for White), "−M2" (Black mates). */
export function formatScore(info: EngineInfo): string {
  if (info.mate !== undefined) return `${info.mate > 0 ? '+' : '−'}M${Math.abs(info.mate)}`
  const v = (info.cp ?? 0) / 100
  return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2)
}

/** White's share of the eval bar, 0–100, squashed so +5 already looks decisive. */
export function whiteShare(info?: EngineInfo): number {
  if (!info) return 50
  if (info.mate !== undefined) return info.mate > 0 ? 100 : 0
  return 50 + 50 * (2 / (1 + Math.exp(-0.004 * (info.cp ?? 0))) - 1)
}

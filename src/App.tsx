import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Chess } from 'chess.js'
import Board from './components/Board'
import SearchPanel from './components/SearchPanel'
import MoveTable from './components/MoveTable'
import EnginePanel from './components/EnginePanel'
import EvalBar from './components/EvalBar'
import RepertoireTable from './components/RepertoireTable'
import RepertoireManager from './components/RepertoireManager'
import { buildIndex, loadRepertoires, repertoireAt, saveRepertoires, type Repertoire } from './lib/repertoire'
import type { EngineInfo } from './lib/engine'
import AdSlot from './components/AdSlot'
import { buildTree, movesAt, type PreparedGame } from './lib/tree'
import { fetchMasters, fetchMastersInfo, type MastersInfo } from './lib/api'
import type { Color, Game, MoveStat, Speed } from './lib/types'
import { ADS_ENABLED, SITE_NAME, SUPPORT_URL } from './config'

/** Reopens Google's consent message (when ads run with Google's certified consent tool). */
function openPrivacySettings() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any
  w.googlefc = w.googlefc || {}
  w.googlefc.callbackQueue = w.googlefc.callbackQueue || []
  w.googlefc.callbackQueue.push(() => w.googlefc.showRevocationMessage())
}


export default function App() {
  const { t } = useTranslation()

  // Loaded data
  const [games, setGames] = useState<PreparedGame[]>([])
  const [opponent, setOpponent] = useState<string | null>(null)

  // Filters
  const [opponentColor, setOpponentColor] = useState<Color>('white')
  const [speeds, setSpeeds] = useState<Set<Speed>>(new Set(['bullet', 'blitz', 'rapid', 'classical']))

  // Board state: the line played from the start position, and how far along it we are
  const [line, setLine] = useState<string[]>([])
  const [ply, setPly] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [bestMoves, setBestMoves] = useState<string[]>([])
  const [engineOn, setEngineOn] = useState(false)
  const [evalInfo, setEvalInfo] = useState<EngineInfo>()

  // Positions are worked out in a background worker; loadId drops results from an earlier load.
  const worker = useRef<Worker | null>(null)
  const loadId = useRef(0)
  const [pending, setPending] = useState(0)

  useEffect(() => {
    const w = new Worker(new URL('./lib/prepare.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<{ loadId: number; prepared: PreparedGame[] }>) => {
      if (e.data.loadId !== loadId.current) return
      setPending((n) => n - e.data.prepared.length)
      setGames((prev) => [...prev, ...e.data.prepared])
    }
    worker.current = w
    return () => w.terminate()
  }, [])

  const onStart = useCallback((name: string | null) => {
    loadId.current++
    setPending(0)
    setGames([])
    setOpponent(name)
    setLine([])
    setPly(0)
  }, [])

  const onGames = useCallback((more: Game[]) => {
    if (!more.length) return
    setPending((n) => n + more.length)
    worker.current?.postMessage({ loadId: loadId.current, games: more })
  }, [])

  const filtered = useMemo(() => {
    const name = opponent?.toLowerCase()
    return games.filter(({ game: g }) => {
      if (!speeds.has(g.speed)) return false
      if (name) {
        const side = opponentColor === 'white' ? g.white : g.black
        if (side.toLowerCase() !== name) return false
      }
      return true
    })
  }, [games, speeds, opponent, opponentColor])

  const tree = useMemo(() => buildTree(filtered), [filtered])

  // Replay the line up to the current ply
  const { fen, lastMove, sanList } = useMemo(() => {
    const chess = new Chess()
    let last: [string, string] | undefined
    for (const san of line.slice(0, ply)) {
      const m = chess.move(san)
      last = [m.from, m.to]
    }
    return { fen: chess.fen(), lastMove: last, sanList: line.slice(0, ply) }
  }, [line, ply])

  const play = useCallback((san: string) => {
    try {
      new Chess(fen).move(san) // ignore clicks on a move that isn't legal here
    } catch {
      return
    }
    const next = [...line.slice(0, ply), san]
    // Keep the rest of the line if the user replays the move that was already next
    setLine(line[ply] === san ? line : next)
    setPly(ply + 1)
  }, [fen, line, ply])

  const onBoardMove = useCallback((from: string, to: string) => {
    const chess = new Chess(fen)
    try {
      play(chess.move({ from, to, promotion: 'q' }).san)
    } catch {
      /* illegal: chessground already prevents this */
    }
  }, [fen, play])

  // Keyboard navigation: ← → Home End
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) return
      if (e.key === 'ArrowLeft') setPly((p) => Math.max(0, p - 1))
      if (e.key === 'ArrowRight') setPly((p) => Math.min(line.length, p + 1))
      if (e.key === 'Home') setPly(0)
      if (e.key === 'End') setPly(line.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [line.length])

  // Masters column: what the database contains, and the moves in the current position
  const [mastersInfo, setMastersInfo] = useState<MastersInfo | null>(null)
  const [mastersData, setMastersData] = useState<{ fen: string; moves: MoveStat[] } | null>(null)
  const mastersCache = useRef(new Map<string, MoveStat[]>())

  useEffect(() => {
    fetchMastersInfo().then(setMastersInfo).catch(() => setMastersInfo({ available: false }))
  }, [])

  useEffect(() => {
    if (!mastersInfo?.available) return
    const cached = mastersCache.current.get(fen)
    if (cached) {
      setMastersData({ fen, moves: cached })
      return
    }
    const controller = new AbortController()
    fetchMasters(fen, controller.signal)
      .then((moves) => {
        mastersCache.current.set(fen, moves)
        setMastersData({ fen, moves })
      })
      .catch(() => {})
    return () => controller.abort()
  }, [fen, mastersInfo])

  const mastersSubtitle = mastersInfo?.available ? (
    <>
      {t('columns.mastersInfo', {
        count: mastersInfo.games?.toLocaleString(),
        elo: mastersInfo.min_elo,
        from: mastersInfo.first_date?.slice(0, 4),
        to: mastersInfo.last_date?.slice(0, 4),
      })}
      <a href="https://database.lichess.org/#broadcasts" target="_blank" rel="noreferrer">{t('columns.mastersSource')}</a>
    </>
  ) : undefined

  // Repertoires: stored in this browser, combined into one index of "what do I play here"
  const [repertoires, setRepertoires] = useState<Repertoire[]>(loadRepertoires)
  const [managing, setManaging] = useState(false)
  const repIndex = useMemo(() => buildIndex(repertoires), [repertoires])
  const repMoves = repertoireAt(repIndex, fen)
  const updateRepertoires = useCallback((reps: Repertoire[]) => {
    if (!saveRepertoires(reps)) window.alert(t('rep.storageFull'))
    setRepertoires(reps)
  }, [t])
  // When it's the opponent's turn in your repertoire, mark which of their moves you're prepared for
  const prepared = repMoves.some((m) => !m.yours) ? new Set(repMoves.filter((m) => !m.yours).map((m) => m.san)) : null

  const opponentMoves = movesAt(tree, fen)
  const [, turn, , , , fullmove] = fen.split(' ')
  const moveNumber = turn === 'w' ? `${fullmove}.` : `${fullmove}…`
  // You sit on the other side of the board from your opponent
  const orientation: Color = (opponentColor === 'white') !== flipped ? 'black' : 'white'

  const toggleSpeed = (s: Speed) => {
    const next = new Set(speeds)
    if (next.has(s)) next.delete(s)
    else next.add(s)
    setSpeeds(next)
  }

  return (
    <div className={`app ${ADS_ENABLED ? '' : 'no-ads'}`}>
      <header className="header">
        <div className="brand">
          <span className="logo">♞</span>
          <strong>{SITE_NAME}</strong>
          <span className="muted tagline">{t('tagline')}</span>
        </div>
        <nav className="header-links">
          <a href="/credits">{t('footer.credits')}</a>
          <a href="/privacy">{t('footer.privacy')}</a>
          {ADS_ENABLED && (
            <button className="link-button" onClick={openPrivacySettings}>{t('footer.privacySettings')}</button>
          )}
          <a className="support" href={SUPPORT_URL} target="_blank" rel="noreferrer">🍺 {t('support')}</a>
        </nav>
      </header>

      <main className="layout">
        <aside className="left">
          <SearchPanel
            onStart={onStart}
            onGames={onGames}
            opponentColor={opponentColor}
            onColorChange={setOpponentColor}
            speeds={speeds}
            onToggleSpeed={toggleSpeed}
            matching={games.length || pending ? filtered.length : null}
            pending={pending}
          />
          <AdSlot variant="side" />
        </aside>

        <section className="center">
          <div className="board-row">
            {/* The bar keeps its space when the engine is off, so the board never changes size */}
            <EvalBar info={engineOn ? evalInfo : undefined} orientation={orientation} hidden={!engineOn} />
            <Board fen={fen} lastMove={lastMove} orientation={orientation} bestMoves={bestMoves} onMove={onBoardMove} />
          </div>
          <div className="nav">
            <button onClick={() => setPly(0)} title={t('board.start')}>⏮</button>
            <button onClick={() => setPly(Math.max(0, ply - 1))} title={t('board.back')}>◀</button>
            <button onClick={() => setPly(Math.min(line.length, ply + 1))} title={t('board.forward')}>▶</button>
            <button onClick={() => setFlipped(!flipped)} title={t('board.flip')}>⇅</button>
          </div>
          <div className="line" aria-label={t('board.line')}>
            {sanList.map((san, i) => (
              <button key={i} className="ply" onClick={() => setPly(i + 1)}>
                {i % 2 === 0 ? `${i / 2 + 1}. ` : ''}{san}
              </button>
            ))}
          </div>
          <EnginePanel fen={fen} on={engineOn} onBestMoves={setBestMoves} onEval={setEvalInfo} />
        </section>

        <aside className="right">
          <button
            type="button"
            role="switch"
            aria-checked={engineOn}
            className={`engine-toggle ${engineOn ? 'on' : ''}`}
            onClick={() => setEngineOn(!engineOn)}
          >
            <span className="engine-toggle-label">{t('engine.title')}</span>
            <span className="engine-toggle-track"><span className="engine-toggle-knob" /></span>
            <span className="engine-toggle-state">{engineOn ? t('engine.onShort') : t('engine.offShort')}</span>
          </button>
          <MoveTable
            moveNumber={moveNumber}
            title={opponent ? t('columns.opponent', { name: opponent }) : t('columns.opponentGeneric')}
            moves={opponentMoves}
            prepared={prepared}
            emptyText={games.length ? t('columns.noGames') : t('columns.loadFirst')}
            onPlay={play}
          />
          <MoveTable
            moveNumber={moveNumber}
            title={t('columns.masters', { elo: mastersInfo?.min_elo ?? 2000 })}
            subtitle={mastersSubtitle}
            // While the next position loads, keep showing the previous moves (dimmed) so nothing jumps
            moves={mastersInfo?.available ? mastersData?.moves ?? [] : []}
            stale={mastersData !== null && mastersData.fen !== fen}
            emptyText={mastersInfo?.available ? t('columns.noGames') : t('columns.mastersMissing')}
            onPlay={play}
          />
          <RepertoireTable
            moveNumber={moveNumber}
            moves={repMoves}
            active={repertoires.filter((r) => r.enabled).length}
            total={repertoires.length}
            onPlay={play}
            onManage={() => setManaging(true)}
          />
          <AdSlot variant="box" />
        </aside>
      </main>

      {managing && (
        <RepertoireManager repertoires={repertoires} onChange={updateRepertoires} onClose={() => setManaging(false)} />
      )}
    </div>
  )
}

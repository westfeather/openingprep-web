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
import Logo from './components/Logo'
import { buildTree, movesAt, type PreparedGame } from './lib/tree'
import { fetchMasters, fetchMastersInfo, type MastersInfo } from './lib/api'
import type { Color, Game, MoveStat, Speed } from './lib/types'
import { track } from './lib/analytics'
import { engineArrows, moveArrows } from './lib/arrows'
import { loadOpenings, openingFor } from './lib/openings'
import { useCloudEvals } from './lib/cloudEval'
import { ADS_ENABLED, SITE_NAME, SUPPORT_URL } from './config'

/** Reopens Google's consent message (when ads run with Google's certified consent tool). */
/** A setting remembered in this browser. */
function useStoredState<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : (JSON.parse(raw) as T)
    } catch {
      return initial
    }
  })
  const set = useCallback((v: T) => {
    setValue(v)
    try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* storage blocked: just don't remember */ }
  }, [key])
  return [value, set]
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  const { t } = useTranslation()
  return (
    <button type="button" role="switch" aria-checked={on} className={`engine-toggle ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      <span className="engine-toggle-label">{label}</span>
      <span className="engine-toggle-track"><span className="engine-toggle-knob" /></span>
      <span className="engine-toggle-state">{on ? t('engine.onShort') : t('engine.offShort')}</span>
    </button>
  )
}

const MASTERS_LIMITS = [2000, 2200, 2400]
type MobileTab = 'search' | 'opponent' | 'masters' | 'repertoire'

/** Small on/off button for the arrows of one column. */
function ArrowToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { t } = useTranslation()
  return (
    <button type="button" role="switch" aria-checked={on} className={`arrow-toggle ${on ? 'on' : ''}`}
            title={t('engine.arrowsHint')} onClick={() => onChange(!on)}>
      <span aria-hidden>↗</span> {t('engine.arrows')}
    </button>
  )
}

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
  const [speeds, setSpeeds] = useState<Set<Speed>>(new Set(['blitz', 'rapid']))

  // Board state: the line played from the start position, and how far along it we are
  const [line, setLine] = useState<string[]>([])
  const [ply, setPly] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [bestMoves, setBestMoves] = useState<string[]>([])
  const [engineOn, setEngineOn] = useState(false)
  const [evalInfo, setEvalInfo] = useState<EngineInfo>()
  const [opponentArrows, setOpponentArrows] = useStoredState('openingprep.arrows.opponent', true)
  const [repArrows, setRepArrows] = useStoredState('openingprep.arrows.repertoire', true)
  const [storedMinElo, setMastersMinElo] = useStoredState('openingprep.mastersMinElo', 2000)
  // Only these limits are offered; an older choice (e.g. 2300) falls back to the one below it
  const mastersMinElo = [...MASTERS_LIMITS].reverse().find((l) => l <= storedMinElo) ?? MASTERS_LIMITS[0]
  // Phones show one panel at a time under the board
  const [mobileTab, setMobileTab] = useState<MobileTab>('search')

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
    if (name) setMobileTab('opponent')
  }, [])

  const onGames = useCallback((more: Game[]) => {
    if (!more.length) return
    setPending((n) => n + more.length)
    worker.current?.postMessage({ loadId: loadId.current, games: more })
  }, [])

  const filtered = useMemo(() => {
    const name = opponent?.toLowerCase()
    return games.filter(({ game: g }) => {
      // Masters games are over-the-board: the time-control filter is for online games
      if (g.source !== 'broadcast' && !speeds.has(g.speed)) return false
      if (name) {
        const side = opponentColor === 'white' ? g.white : g.black
        if (side.toLowerCase() !== name) return false
      }
      return true
    })
  }, [games, speeds, opponent, opponentColor])

  const tree = useMemo(() => buildTree(filtered), [filtered])

  // Replay the line up to the current ply
  const { fen, lastMove, sanList, fens } = useMemo(() => {
    const chess = new Chess()
    let last: [string, string] | undefined
    const fens: string[] = []
    for (const san of line.slice(0, ply)) {
      const m = chess.move(san)
      last = [m.from, m.to]
      fens.push(chess.fen())
    }
    return { fen: chess.fen(), lastMove: last, sanList: line.slice(0, ply), fens }
  }, [line, ply])

  // Opening name of the current line (table loads in the background on first use)
  const [openingsReady, setOpeningsReady] = useState(false)
  useEffect(() => { loadOpenings().then(() => setOpeningsReady(true)).catch(() => {}) }, [])
  const opening = useMemo(() => (openingsReady ? openingFor(fens) : null), [openingsReady, fens])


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
  const [mastersData, setMastersData] = useState<{ key: string; moves: MoveStat[] } | null>(null)
  const mastersCache = useRef(new Map<string, MoveStat[]>())

  useEffect(() => {
    fetchMastersInfo().then(setMastersInfo).catch(() => setMastersInfo({ available: false }))
  }, [])

  useEffect(() => {
    if (!mastersInfo?.available) return
    const key = `${mastersMinElo}|${fen}`
    const cached = mastersCache.current.get(key)
    if (cached) {
      setMastersData({ key, moves: cached })
      return
    }
    const controller = new AbortController()
    fetchMasters(fen, mastersMinElo, controller.signal)
      .then((moves) => {
        mastersCache.current.set(key, moves)
        setMastersData({ key, moves })
      })
      .catch(() => {})
    return () => controller.abort()
  }, [fen, mastersInfo, mastersMinElo])
  const mastersKey = `${mastersMinElo}|${fen}`
  // An older database (still being rebuilt on the server) has no rating bands yet
  const bands = mastersInfo?.bands && Object.keys(mastersInfo.bands).length ? mastersInfo.bands : null
  const minElo = bands ? mastersMinElo : (mastersInfo?.min_elo ?? 2000)

  const mastersSubtitle = mastersInfo?.available ? (
    <>
      {t('columns.mastersInfo', {
        count: (bands?.[String(minElo)] ?? mastersInfo.games)?.toLocaleString(),
        elo: minElo,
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
  const repMoves = useMemo(() => repertoireAt(repIndex, fen), [repIndex, fen])
  const updateRepertoires = useCallback((reps: Repertoire[]) => {
    if (!saveRepertoires(reps)) window.alert(t('rep.storageFull'))
    setRepertoires(reps)
  }, [t])
  // When it's the opponent's turn in your repertoire, mark which of their moves you're prepared for
  const prepared = repMoves.some((m) => !m.yours) ? new Set(repMoves.filter((m) => !m.yours).map((m) => m.san)) : null

  const opponentMoves = useMemo(() => movesAt(tree, fen), [tree, fen])
  const shapes = useMemo(() => [
    // Your book moves only when it's your turn (the moves you prepared for the opponent are not drawn)
    ...moveArrows(fen, opponentArrows ? opponentMoves : [], repArrows ? repMoves.filter((m) => m.yours).map((m) => m.san) : []),
    ...(engineOn ? engineArrows(bestMoves) : []),
  ], [opponentArrows, repArrows, engineOn, fen, opponentMoves, repMoves, bestMoves])
  const [, turn, , , , fullmove] = fen.split(' ')
  const moveNumber = turn === 'w' ? `${fullmove}.` : `${fullmove}…`
  // Cloud evals for the opponent's most played moves here (top 6, fetched one at a time)
  const evalSans = useMemo(() => opponentMoves.slice(0, 6).map((m) => m.san), [opponentMoves])
  const evals = useCloudEvals(fen, evalSans, evalSans.length > 0)
  // You sit on the other side of the board from your opponent
  // White at the bottom, until games of an opponent playing White are loaded: then you play Black
  const orientation: Color = (Boolean(opponent) && opponentColor === 'white') !== flipped ? 'black' : 'white'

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
          <h1 className="brand-title" aria-label={SITE_NAME}><Logo /></h1>
          <span className="muted tagline">{t('tagline')}</span>
        </div>
        <nav className="header-links">
          <a href="/credits">{t('footer.credits')}</a>
          <a href="/privacy">{t('footer.privacy')}</a>
          {ADS_ENABLED && (
            <button className="link-button" onClick={openPrivacySettings}>{t('footer.privacySettings')}</button>
          )}
          <a className="support" href={SUPPORT_URL} target="_blank" rel="noreferrer" onClick={() => track('support_click')}>🍺 <span className="support-text">{t('support')}</span></a>
        </nav>
      </header>

      <main className={`layout tab-${mobileTab}`}>
        <aside className="left m-panel m-search">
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
            <Board fen={fen} lastMove={lastMove} orientation={orientation} shapes={shapes} onMove={onBoardMove} />
          </div>
          <div className="nav">
            <button onClick={() => setPly(0)} title={t('board.start')}>⏮</button>
            <button onClick={() => setPly(Math.max(0, ply - 1))} title={t('board.back')}>◀</button>
            <button onClick={() => setPly(Math.min(line.length, ply + 1))} title={t('board.forward')}>▶</button>
            <button onClick={() => setFlipped(!flipped)} title={t('board.flip')}>⇅</button>
          </div>
          <div className="opening-name" title={opening ? `${opening.eco} ${opening.name}` : undefined}>
            {opening ? <><span className="eco">{opening.eco}</span> {opening.name}</> : ply === 0 ? t('board.startPosition') : ''}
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
          <div className="toggles">
            <Switch label={t('engine.title')} on={engineOn}
                    onChange={(on) => { if (on) track('engine_on'); setEngineOn(on) }} />
          </div>
          {/* Phones: one panel at a time */}
          <nav className="mobile-tabs" role="tablist">
            {(['search', 'opponent', 'masters', 'repertoire'] as MobileTab[]).map((tab) => (
              <button key={tab} role="tab" aria-selected={mobileTab === tab}
                      className={mobileTab === tab ? 'active' : ''} onClick={() => setMobileTab(tab)}>
                {t(`tabs.${tab}`)}
              </button>
            ))}
          </nav>
          <div className="m-panel m-opponent">
            <MoveTable
              moveNumber={moveNumber}
              title={opponent ? t('columns.opponent', { name: opponent }) : t('columns.opponentGeneric')}
              titleExtra={<ArrowToggle on={opponentArrows} onChange={setOpponentArrows} />}
              moves={opponentMoves}
              prepared={prepared}
              evals={opponentMoves.length ? evals : undefined}
              turn={turn as 'w' | 'b'}
              emptyText={games.length ? t('columns.noGames') : t('columns.loadFirst')}
              onPlay={play}
            />
          </div>
          <div className="m-panel m-masters">
            <MoveTable
              moveNumber={moveNumber}
              title={t('columns.masters')}
              titleExtra={bands && (
                <select className="elo-select" value={mastersMinElo} title={t('columns.minElo')} aria-label={t('columns.minElo')}
                        onChange={(e) => { const v = Number(e.target.value); setMastersMinElo(v); track('masters_min_elo', { elo: v }) }}>
                  {MASTERS_LIMITS.map((elo) => <option key={elo} value={elo}>{elo}+</option>)}
                </select>
              )}
              subtitle={mastersSubtitle}
              // While the next position loads, keep showing the previous moves (dimmed) so nothing jumps
              moves={mastersInfo?.available ? mastersData?.moves ?? [] : []}
              stale={mastersData !== null && mastersData.key !== mastersKey}
              emptyText={mastersInfo?.available ? t('columns.noGames') : t('columns.mastersMissing')}
              onPlay={play}
            />
          </div>
          <div className="m-panel m-repertoire">
            <RepertoireTable
              moveNumber={moveNumber}
              moves={repMoves}
              repertoires={repertoires}
              // Only one colour at a time: switching one on switches the other off (both off is fine)
              onToggleSide={(side, on) => updateRepertoires(repertoires.map((r) => (r.side === side ? { ...r, enabled: on } : on ? { ...r, enabled: false } : r)))}
              onPlay={play}
              onManage={() => setManaging(true)}
              titleExtra={<ArrowToggle on={repArrows} onChange={setRepArrows} />}
            />
          </div>
          <AdSlot variant="box" />
        </aside>
      </main>

      {managing && (
        <RepertoireManager repertoires={repertoires} onChange={updateRepertoires} onClose={() => setManaging(false)} />
      )}
    </div>
  )
}

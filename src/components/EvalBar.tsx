import { formatScore, whiteShare, type EngineInfo } from '../lib/engine'

interface Props {
  info?: EngineInfo
  /** Which side is at the bottom of the board: White's part of the bar starts there. */
  orientation: 'white' | 'black'
  hidden?: boolean
}

/** Vertical evaluation bar next to the board, like on Chess.com and Lichess. */
export default function EvalBar({ info, orientation, hidden }: Props) {
  const share = whiteShare(info)
  const whiteAhead = share >= 50
  const label = info ? formatScore(info).replace(/^[+−]/, '') : ''
  // The score sits at the end of the bar that belongs to the side that is better
  const labelAtBottom = whiteAhead === (orientation === 'white')
  return (
    <div className={`evalbar-v ${orientation === 'black' ? 'flipped' : ''}`} style={hidden ? { visibility: 'hidden' } : undefined} aria-label={info ? formatScore(info) : undefined}>
      <div className="evalbar-v-white" style={{ height: `${share}%` }} />
      {info && (
        <span className={`evalbar-v-label ${labelAtBottom ? 'bottom' : 'top'} ${whiteAhead ? 'on-white' : 'on-black'}`}>
          {label}
        </span>
      )}
    </div>
  )
}

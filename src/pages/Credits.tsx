import LegalLayout from './LegalLayout'
import { SITE_NAME, SOURCE_CODE_URL } from '../config'

const ext = { target: '_blank', rel: 'noreferrer' } as const

// Sources and licences. Several of these licences require this attribution.
export default function Credits() {
  return (
    <LegalLayout title="Credits & sources">
      <p>{SITE_NAME} is built on the work and open data of others. Thank you!</p>

      <h2>Data</h2>
      <ul>
        <li>
          <strong>Masters games</strong>: over-the-board games from the official{' '}
          <a href="https://lichess.org/broadcast" {...ext}>Lichess broadcasts</a>, downloaded from the{' '}
          <a href="https://database.lichess.org/#broadcasts" {...ext}>Lichess open database</a>, licensed under{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" {...ext}>CC BY-SA 4.0</a>. The move statistics in
          the Masters column are derived from these games and are shared under the same licence.
        </li>
        <li>
          <strong>Players' games</strong>: fetched live from the public{' '}
          <a href="https://lichess.org/api" {...ext}>Lichess API</a> and the{' '}
          <a href="https://www.chess.com/news/view/published-data-api" {...ext}>Chess.com Published-Data API</a>.
        </li>
        <li>
          <strong>Lichess studies</strong> you import come from the Lichess API and stay under their authors' terms.
        </li>
      </ul>
      <p className="muted">
        {SITE_NAME} is an independent project and is not affiliated with, endorsed by or sponsored by Lichess or
        Chess.com.
      </p>

      <h2>Software</h2>
      <ul>
        <li>
          <a href="https://stockfishchess.org" {...ext}>Stockfish 19</a> chess engine, compiled for the browser by{' '}
          <a href="https://github.com/nmrugg/stockfish.js" {...ext}>stockfish.js</a>, licensed under{' '}
          <a href="https://www.gnu.org/licenses/gpl-3.0.html" {...ext}>GPL-3.0</a>. Source code:{' '}
          <a href="https://github.com/official-stockfish/Stockfish" {...ext}>official-stockfish/Stockfish</a>.
        </li>
        <li>
          <a href="https://github.com/lichess-org/chessground" {...ext}>chessground</a> chessboard by Lichess,
          licensed under GPL-3.0-or-later, with the “cburnett” piece set by Colin M.L. Burnett.
        </li>
        <li>
          Opening names come from the <a href="https://github.com/lichess-org/chess-openings" {...ext}>Lichess chess-openings</a> list (CC0, public domain).
        </li>
        <li>
          The logo uses the <a href="https://github.com/Outfitio/Outfit-Fonts" {...ext}>Outfit</a> typeface (SIL Open Font License 1.1).
        </li>
        <li><a href="https://github.com/jhlywa/chess.js" {...ext}>chess.js</a> (BSD-2-Clause) for move rules.</li>
        <li><a href="https://react.dev" {...ext}>React</a> and <a href="https://www.i18next.com" {...ext}>i18next</a> (MIT).</li>
        <li>
          Server: <a href="https://fastapi.tiangolo.com" {...ext}>FastAPI</a> (MIT),{' '}
          <a href="https://github.com/niklasf/python-chess" {...ext}>python-chess</a> (GPL-3.0),{' '}
          <a href="https://github.com/indygreg/python-zstandard" {...ext}>zstandard</a> (BSD).
        </li>
      </ul>

      <h2>Source code</h2>
      <p>
        Because the website includes GPL-licensed software, its source code is available under the GPL-3.0 licence:{' '}
        {SOURCE_CODE_URL.startsWith('http') ? <a href={SOURCE_CODE_URL} {...ext}>{SOURCE_CODE_URL}</a> : SOURCE_CODE_URL}.
      </p>
    </LegalLayout>
  )
}

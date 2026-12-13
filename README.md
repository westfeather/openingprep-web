# OpeningPrep — website

The browser part of **OpeningPrep**, a tool to prepare for a chess opponent: their opening tree from Lichess or Chess.com, master games, your own repertoire and Stockfish, side by side.

This repository contains the website (frontend) only. It is published because it includes software licensed under the GNU GPL v3 (the [chessground](https://github.com/lichess-org/chessground) board and the [Stockfish](https://github.com/official-stockfish/Stockfish) engine), and is itself available under the **GPL-3.0-or-later** licence: see [LICENSE](LICENSE).

## Run it

Requires Node.js 20+.

```bash
npm install      # also copies Stockfish into public/stockfish
npm run dev      # development server on http://localhost:5173
npm run build    # production build in dist/
```

The site talks to a small API (`/api/...`) for the masters database; without it, the masters column stays empty but everything else works.

## Built with

React, chess.js, chessground, Stockfish 19 (stockfish.js), i18next. Masters statistics are derived from the Lichess broadcast database (CC BY-SA 4.0). Full credits are on the site's `/credits` page.

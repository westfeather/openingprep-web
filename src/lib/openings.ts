// Opening names (ECO code + name) from the Lichess chess-openings list (CC0).
// The table is ~60 KB gzipped, so it is loaded on first use, not with the page.
type Table = Record<string, [eco: string, name: string]>

let table: Table | null = null
let loading: Promise<Table> | null = null

export function loadOpenings(): Promise<Table> {
  loading ??= import('../data/openings.json').then((m) => (table = m.default as unknown as Table))
  return loading
}

/** Position key used in the table: pieces, side to move, castling rights. */
const key = (fen: string) => fen.split(' ').slice(0, 3).join(' ')

/** The name of the last named position along the line (the current one if it has a name). */
export function openingFor(fens: string[]): { eco: string; name: string } | null {
  if (!table) return null
  for (let i = fens.length - 1; i >= 0; i--) {
    const hit = table[key(fens[i])]
    if (hit) return { eco: hit[0], name: hit[1] }
  }
  return null
}

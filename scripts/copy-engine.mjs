// Copies the single-threaded Stockfish build into public/ so the browser can load it as a Web Worker.
import { copyFileSync, mkdirSync } from 'node:fs'

const files = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']
mkdirSync('public/stockfish', { recursive: true })
for (const f of files) copyFileSync(`node_modules/stockfish/bin/${f}`, `public/stockfish/${f}`)
console.log('Stockfish copied to public/stockfish')

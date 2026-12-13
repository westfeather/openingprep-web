// Site-wide settings. Change these before going live.
export const SITE_NAME = 'ChessPrep'
export const BUY_ME_A_COFFEE_URL = 'https://www.buymeacoffee.com/YOUR_NAME' // TODO: your own page
export const ADS_ENABLED = false // switch on once AdSense (or another network) has approved the site
export const ENGINE_URL = '/stockfish/stockfish-19-lite-single.js'
export const ENGINE_MAX_DEPTH = 22
// Fetch players' games straight from Lichess / Chess.com in the visitor's browser (falls back to our server if blocked)
export const FETCH_IN_BROWSER = true

// ---- Legal pages (/privacy and /credits). Fill these in before going public. ----
export const OPERATOR_NAME = 'Riny'                    // who runs the site (the "controller" under the GDPR)
export const CONTACT_EMAIL = 'westfeather1@gmail.com'  // where people can reach you about privacy
export const HOSTING_PROVIDER = 'STRATO AG (Germany)'
/** Where the website's source code is published (needed because it includes GPL-licensed software). */
export const SOURCE_CODE_URL = 'https://github.com/westfeather/chessprep-web' // make the repository public before sharing the site
export const PRIVACY_LAST_UPDATED = '2026-12-13'

// Anonymous, cookieless visitor statistics with Umami, running on our own server.
// The server fills in the website id (see deploy/server_install.sh); until then,
// and during local development, nothing is loaded or sent.

type Data = Record<string, string | number | boolean>
declare global {
  interface Window {
    umami?: { track: (event: string, data?: Data) => void }
  }
}

const LIVE_HOST = 'openingprep.org'

function websiteId(): string | null {
  const id = document.querySelector<HTMLMetaElement>('meta[name="op-stats"]')?.content ?? ''
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null
}

export function initAnalytics() {
  const id = websiteId()
  if (!id || location.hostname !== LIVE_HOST) return
  const s = document.createElement('script')
  s.defer = true
  s.src = '/s/script.js' // proxied to Umami by Caddy, so it stays on our own domain
  s.dataset.websiteId = id
  s.dataset.domains = LIVE_HOST
  document.head.appendChild(s)
}

/** Count something people do. Never pass usernames or anything else that identifies a person. */
export function track(event: string, data?: Data) {
  try {
    window.umami?.track(event, data)
  } catch {
    /* statistics must never break the site */
  }
}

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { track } from '../lib/analytics'
import { fetchLichessStudy } from '../lib/api'
import { indexPgn, type Repertoire } from '../lib/repertoire'
import type { Color } from '../lib/types'

interface Props {
  repertoires: Repertoire[]
  onChange: (reps: Repertoire[]) => void
  onClose: () => void
}

type Source = 'file' | 'paste' | 'lichess'

/** Dialog to add, switch on/off and remove repertoires. Everything stays in this browser. */
export default function RepertoireManager({ repertoires, onChange, onClose }: Props) {
  const { t } = useTranslation()
  const [source, setSource] = useState<Source>('file')
  const [name, setName] = useState('')
  const [side, setSide] = useState<Color>('white')
  const [pasted, setPasted] = useState('')
  const [studyRef, setStudyRef] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function add() {
    setMessage(null)
    setBusy(true)
    try {
      let pgn = ''
      let defaultName = ''
      if (source === 'file') {
        if (!file) throw new Error(t('rep.pickFile'))
        pgn = await file.text()
        defaultName = file.name.replace(/\.pgn$/i, '')
      } else if (source === 'paste') {
        pgn = pasted
        defaultName = t('rep.pastedName')
      } else {
        if (!studyRef.trim()) throw new Error(t('rep.enterStudy'))
        pgn = await fetchLichessStudy(studyRef)
        defaultName = pgn.match(/\[StudyName "([^"]*)"\]/)?.[1] ?? 'Lichess study'
      }

      // Parse once to check it contains moves, and to pick up the study's orientation
      const check = indexPgn(new Map(), { name: 'check', side, pgn })
      if (check.positions === 0) throw new Error(t('rep.noMoves'))
      const finalSide = source === 'lichess' && check.orientation ? check.orientation : side

      const rep: Repertoire = {
        id: crypto.randomUUID(),
        name: name.trim() || defaultName,
        side: finalSide,
        pgn,
        enabled: true,
        source,
        addedAt: Date.now(),
      }
      onChange([...repertoires, rep])
      track('repertoire_added', { source, side: finalSide })
      setMessage({
        kind: 'ok',
        text: t('rep.added', { name: rep.name, moves: check.positions, chapters: check.chapters })
          + (check.errors ? ' ' + t('rep.skipped', { count: check.errors }) : ''),
      })
      setName('')
      setPasted('')
      setStudyRef('')
      setFile(null)
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const toggle = (id: string) => onChange(repertoires.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)))
  const remove = (rep: Repertoire) => {
    if (window.confirm(t('rep.confirmRemove', { name: rep.name }))) onChange(repertoires.filter((r) => r.id !== rep.id))
  }
  const setRepSide = (id: string, s: Color) => onChange(repertoires.map((r) => (r.id === id ? { ...r, side: s } : r)))

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={t('rep.manageTitle')}>
        <div className="modal-head">
          <h2>{t('rep.manageTitle')}</h2>
          <button className="icon-button" onClick={onClose} aria-label={t('rep.close')}>✕</button>
        </div>
        <p className="muted small">{t('rep.privacy')}</p>

        {repertoires.length > 0 && (
          <ul className="rep-list">
            {repertoires.map((r) => (
              <li key={r.id} className={r.enabled ? '' : 'off'}>
                <label className="rep-name">
                  <input type="checkbox" checked={r.enabled} onChange={() => toggle(r.id)} />
                  <span>{r.name}</span>
                </label>
                <div className="segmented small-seg">
                  {(['white', 'black'] as Color[]).map((c) => (
                    <button type="button" key={c} className={r.side === c ? 'active' : ''} onClick={() => setRepSide(r.id, c)}>
                      {t(`filters.${c}`)}
                    </button>
                  ))}
                </div>
                <button className="icon-button" onClick={() => remove(r)} title={t('rep.remove')}>🗑</button>
              </li>
            ))}
          </ul>
        )}

        <h3>{t('rep.addTitle')}</h3>
        <div className="tabs">
          {(['file', 'paste', 'lichess'] as Source[]).map((s) => (
            <button key={s} type="button" className={source === s ? 'active' : ''} onClick={() => { setSource(s); setMessage(null) }}>
              {t(`rep.source.${s}`)}
            </button>
          ))}
        </div>

        <div className="form">
          {source === 'file' && (
            <label className="file-pick">
              <input type="file" accept=".pgn,text/plain" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <span className="file-button">{t('rep.chooseFile')}</span>
              <span className="muted">{file ? file.name : t('rep.noFile')}</span>
            </label>
          )}
          {source === 'paste' && (
            <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={7} placeholder={t('rep.pastePlaceholder')} />
          )}
          {source === 'lichess' && (
            <>
              <input value={studyRef} onChange={(e) => setStudyRef(e.target.value)} placeholder={t('rep.studyPlaceholder')} />
              <p className="muted small">{t('rep.studyHint')}</p>
            </>
          )}
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('rep.namePlaceholder')} />
          <div className="inline-field">
            <span>{t('rep.iPlay')}</span>
            <div className="segmented">
              {(['white', 'black'] as Color[]).map((c) => (
                <button type="button" key={c} className={side === c ? 'active' : ''} onClick={() => setSide(c)}>
                  {t(`filters.${c}`)}
                </button>
              ))}
            </div>
          </div>
          <button type="button" onClick={add} disabled={busy}>{busy ? t('rep.adding') : t('rep.add')}</button>
          {message && <p className={`status ${message.kind}`} style={{ whiteSpace: 'normal' }}>{message.text}</p>}
        </div>
      </div>
    </div>
  )
}

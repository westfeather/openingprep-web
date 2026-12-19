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
      // A new repertoire is switched on, so those of the other colour go off
      onChange([...repertoires.map((r) => (r.side !== rep.side ? { ...r, enabled: false } : r)), rep])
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

  // Only one colour at a time: switching a repertoire on switches those of the other colour off
  const toggle = (id: string) => {
    const target = repertoires.find((r) => r.id === id)
    if (!target) return
    const on = !target.enabled
    onChange(repertoires.map((r) => (r.id === id ? { ...r, enabled: on } : on && r.side !== target.side ? { ...r, enabled: false } : r)))
  }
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

        {(['white', 'black'] as Color[]).map((c) => {
          const group = repertoires.filter((r) => r.side === c)
          if (group.length === 0) return null
          const other: Color = c === 'white' ? 'black' : 'white'
          return (
            <div key={c} className="rep-group">
              <h4>{t(c === 'white' ? 'rep.asWhite' : 'rep.asBlack')}</h4>
              <ul className="rep-list">
                {group.map((r) => (
                  <li key={r.id} className={r.enabled ? '' : 'off'}>
                    <button type="button" role="switch" aria-checked={r.enabled} className={`mini-switch ${r.enabled ? 'on' : ''}`}
                            onClick={() => toggle(r.id)} aria-label={r.name}>
                      <span className="mini-switch-track"><span className="mini-switch-knob" /></span>
                      <span className="mini-switch-state">{r.enabled ? t('rep.on') : t('rep.off')}</span>
                    </button>
                    <span className="rep-name" title={r.name}>{r.name}</span>
                    <button type="button" className="link-button rep-move" onClick={() => setRepSide(r.id, other)}
                            title={t('rep.moveToHint')}>
                      {t(other === 'white' ? 'rep.moveToWhite' : 'rep.moveToBlack')}
                    </button>
                    <button className="icon-button" onClick={() => remove(r)} title={t('rep.remove')} aria-label={t('rep.remove')}>🗑</button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}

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

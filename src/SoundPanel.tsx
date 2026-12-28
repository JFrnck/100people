import { useEffect, useRef, useState } from 'react'
import { Plus, ArrowLeft, Headphones, Square, Tv, VolumeX, Volume2 } from 'lucide-react'
import { room } from './firebase'
import type { Board } from './game'
import { clipURL, groups, sendSound, useCue, type Pad } from './sounds'
import { InstantEditor, InstantPads, type Editor } from './MyInstants'
import { readInstants, type Instant } from './instants'
import './sounds.css'

export default function Sounds({ board, online, uid }: { uid: string; board: Board | null; online: boolean }) {
  const { cue, denied } = useCue(online)
  const storageKey = 'myinstants:' + room + ':' + uid
  const [items, setItems] = useState(() => {
    try {
      return readInstants(storageKey)
    } catch {
      return null
    }
  })
  const [editor, setEditor] = useState<Editor | null>(null)
  const [mode, setMode] = useState<'tv' | 'preview' | 'custom'>('tv')
  const [revision, resetFrames] = useState(0)
  const preview = mode === 'preview'
  const custom = mode === 'custom'
  function choose(next: typeof mode) {
    stopPreview()
    setMode(next)
    setError('')
  }
  function save(next: Instant[]) {
    localStorage.setItem(storageKey, JSON.stringify(next))
    setItems(next)
    setEditor(null)
    choose(next.length ? 'custom' : 'preview')
  }
  const [localPad, setLocalPad] = useState<Pad | null>(null)
  const [error, setError] = useState('')
  const player = useRef<HTMLAudioElement>(null)
  const active = preview ? localPad : cue?.pad
  const muted = board?.muted || board?.volume === 0
  const blocked = !preview && (!online || denied || muted)
  function stopPreview() {
    player.current?.pause()
    setLocalPad(null)
  }
  useEffect(() => {
    const clip = player.current!
    return () => clip.pause()
  }, [])
  function send(id: string) {
    setError('')
    sendSound(id).catch(() => setError('No se pudo enviar el sonido. Comprueba tu acceso.'))
  }
  function play(pad: Pad) {
    if (!preview) return send(pad[0])
    const clip = player.current!
    stopPreview()
    setError('')
    clip.src = clipURL(pad[0])
    setLocalPad(pad)
    clip.play().catch((err) => {
      if (err.name === 'AbortError') return
      setLocalPad(null)
      setError('No se pudo reproducir el sonido en este dispositivo.')
    })
  }
  return (
    <main className="sounds">
      <div className="sounds-top">
        <a href={'/control/' + room}><ArrowLeft /> Mando</a>
        <div className={'status' + (online ? '' : ' offline')}>
          <i />{online ? 'Conectado' : 'Reconectando…'}
        </div>
      </div>
      <div className="sound-heading">
        <h1>Sonidos</h1>
        <button className="gold" onClick={() => setEditor({ mode: 'add' })} disabled={!items}>
          <Plus /> Nuevo sonido
        </button>
      </div>
      <div className="sound-target" role="group" aria-label="Panel de sonidos">
        <button aria-pressed={mode === 'tv'} onClick={() => choose('tv')}><Tv /> Enviar a TV</button>
        <button aria-pressed={preview} onClick={() => choose('preview')}><Headphones /> Probar aquí</button>
        {!!items?.length && (
          <button aria-pressed={custom} onClick={() => choose('custom')}>Mis sonidos</button>
        )}
      </div>
      {!items && <p role="alert">No se pudo leer el almacenamiento local de este navegador.</p>}
      {editor && items && (
        <InstantEditor editor={editor} items={items} save={save} close={() => setEditor(null)} />
      )}
      <audio ref={player} onEnded={() => setLocalPad(null)} />
      {custom && items ? (
        <>
          <InstantPads items={items} key={revision} edit={setEditor} />
          <div className="sound-bar">
            <div><small>Mis sonidos</small><strong>Este dispositivo</strong></div>
            <button className="red" onClick={() => resetFrames((n) => n + 1)}>
              <Square fill="currentColor" size={16} /> Detener
            </button>
          </div>
        </>
      ) : (
        <>
          {error ? <p role="alert">{error}</p> : preview ? (
            <p>Solo se escuchará en este dispositivo.</p>
          ) : denied ? (
            <p role="alert">Falta publicar las reglas de sonidos en Firebase. Puedes usar «Probar aquí».</p>
          ) : muted ? (
            <p role="alert"><VolumeX /> Activa el sonido en Ajustes del mando.</p>
          ) : (
            <p>Entra con sonido en la TV y toca un efecto.</p>
          )}
          {groups.map(({ title, pads }) => (
            <section key={title}>
              <h2>{title}</h2>
              <div className="pads">
                {pads.map((pad) => (
                  <button key={pad[0]} disabled={blocked} aria-pressed={active?.[0] === pad[0]}
                    onClick={() => play(pad)}>
                    <span aria-hidden="true">{pad[2]}</span>
                    {pad[1]}
                  </button>
                ))}
              </div>
            </section>
          ))}
          <div className="sound-bar">
            <div role="status">
              <Volume2 />
              <div>
                <small>{preview ? 'Este dispositivo' : 'Televisor'}</small>
                <strong>{active?.[1] ?? 'En espera'}</strong>
              </div>
            </div>
            <button className="red" disabled={preview ? !localPad : !online || denied}
              onClick={() => preview ? stopPreview() : send('stop')}>
              <Square fill="currentColor" size={16} /> Detener
            </button>
          </div>
        </>
      )}
    </main>
  )
}

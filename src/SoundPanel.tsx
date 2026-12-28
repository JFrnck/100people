import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Headphones, Square, Tv, VolumeX, Volume2 } from 'lucide-react'
import { room } from './firebase'
import type { Board } from './game'
import { clipURL, groups, sendSound, useCue, type Pad } from './sounds'
import './sounds.css'

export default function Sounds({ board, online }: { board: Board | null; online: boolean }) {
  const { cue, denied } = useCue(online)
  const [preview, setPreview] = useState(false)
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
      <h1>Sonidos</h1>
      <div className="sound-target" role="group" aria-label="Salida del sonido">
        {[false, true].map((local) => (
          <button key={String(local)} aria-pressed={preview === local}
            onClick={() => {
              if (local === preview) return
              stopPreview()
              setPreview(local)
              setError('')
            }}>
            {local ? <Headphones /> : <Tv />}
            {local ? 'Probar aquí' : 'Enviar a TV'}
          </button>
        ))}
      </div>
      <audio ref={player} onEnded={() => setLocalPad(null)} />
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
    </main>
  )
}

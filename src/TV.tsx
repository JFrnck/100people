import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, X, Trophy } from 'lucide-react'
import { positions, type Board } from './game'
import { room, useConnection } from './firebase'
import { Logo } from './main'

function sound(ctx: AudioContext, error: boolean, volume: number) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const t = ctx.currentTime
  osc.type = error ? 'sawtooth' : 'sine'
  osc.frequency.value = error ? 113 : 1260
  if (error) osc.frequency.linearRampToValueAtTime(76, t + 0.5)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(volume * (error ? 0.17 : 0.48), t + 0.009)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + (error ? 0.5 : 0.38))
  osc.connect(gain).connect(ctx.destination)
  osc.start()
  osc.stop(t + 0.51)
}
export function TV() {
  const { board: b, online } = useConnection(true)
  const audio = useRef<AudioContext | null>(null)
  const [entered, enter] = useState(sessionStorage['tv-' + room] === '1')
  const [flash, show] = useState(false)
  const [unlock, prompt] = useState(entered && sessionStorage['silent-' + room] !== '1')
  const prev = useRef<Board | null>(null)
  const timer = useRef<number | undefined>(undefined)
  function enable() {
    const ctx = (audio.current ??= new AudioContext())
    ctx
      .resume()
      .then(() => prompt(false))
      .catch(() => prompt(true))
    return ctx
  }
  useEffect(() => {
    if (!entered || !unlock) return
    const resume = () => {
      enable()
    }
    window.addEventListener('click', resume)
    window.addEventListener('keydown', resume)
    return () => {
      window.removeEventListener('click', resume)
      window.removeEventListener('keydown', resume)
    }
  }, [entered, unlock])
  useEffect(() => {
    const last = prev.current
    prev.current = b ?? null
    if (!entered || !b || !last || last.round !== b.round || last.strikes > b.strikes || !online) {
      clearTimeout(timer.current)
      show(false)
      return
    }
    if (b.rev <= last.rev || b.effect === 'silent') return
    const error = b.effect === 'buzz'
    if (error) {
      show(true)
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => show(false), 800)
    }
    if (!b.muted && b.volume && sessionStorage['silent-' + room] !== '1') {
      if (audio.current?.state === 'running') sound(audio.current, error, b.volume / 100)
      else prompt(true)
    }
  }, [b, entered, online])
  useLayoutEffect(() => {
    if (!entered) return
    function fit() {
      document.querySelectorAll<HTMLElement>('.screen h1,.screen section strong').forEach((el) => {
        el.style.fontSize = el.dataset.size!
        const max = el.parentElement!.clientHeight
        let size = parseFloat(getComputedStyle(el).fontSize)
        while (size > 12 && (el.scrollHeight > max - 6 || el.scrollWidth > el.clientWidth + 1)) {
          size -= 1
          el.style.fontSize = size + 'px'
        }
      })
    }
    fit()
    document.fonts.ready.then(fit)
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [entered, b?.title, b?.rows])
  function start(silent: boolean) {
    sessionStorage['silent-' + room] = silent ? '1' : '0'
    if (!silent) enable()
    else prompt(false)
    sessionStorage['tv-' + room] = '1'
    enter(true)
    document.documentElement.requestFullscreen?.().catch(() => {})
  }
  if (!entered)
    return (
      <main className="center">
        <div className="panel">
          <Logo />
          <h2>Tablero para TV</h2>
          <p>
            Conecta la laptop al televisor por HDMI. Selecciona el televisor como salida de audio en
            la laptop y prueba el volumen.
          </p>
          <button className="gold" onClick={() => start(false)}>
            <Volume2 />
            Entrar con sonido
          </button>
          <button onClick={() => start(true)}>
            <VolumeX />
            Entrar en silencio
          </button>
          <button onClick={() => sound(enable(), false, (b?.volume ?? 75) / 100)}>
            Probar volumen
          </button>
        </div>
      </main>
    )
  return (
    <main className="screen">
      <Logo />
      <h1
        data-size={
          (b?.title.length ?? 0) > 95 ? '2.55vw' : (b?.title.length ?? 0) > 52 ? '3.15vw' : '4.15vw'
        }
      >
        {b?.title ?? 'Esperando la pregunta…'}
      </h1>
      <section>
        {positions.map((n) => {
          const row = b?.rows?.['r' + n]
          return (
            <div key={n}>
              <b className="num">{n}</b>
              {row && (
                <strong
                  data-size={
                    row.text.length > 40 ? '2.48vw' : row.text.length > 28 ? '3.25vw' : '4vw'
                  }
                >
                  {row.text}
                  <b>{row.points}</b>
                </strong>
              )}
            </div>
          )
        })}
        {flash && <X className="flash" />}
      </section>
      <div className="totals">
        {[0, 1].map((i) => (
          <div className={'team t' + i} key={i}>
            <Trophy />
            Equipo {i + 1}
            <strong style={{ fontSize: String(b?.scores[i]).length > 6 ? '2vw' : undefined }}>
              {b?.scores[i] ?? 0}
            </strong>
          </div>
        ))}
        <div className="strikes">
          {[1, 2, 3].map((i) => (
            <X key={i} className={i <= (b?.strikes ?? 0) ? 'hit' : ''} />
          ))}
        </div>
      </div>
      {!online ? (
        <small>Reconectando…</small>
      ) : (
        unlock && <small>Haz clic para activar el sonido</small>
      )}
    </main>
  )
}

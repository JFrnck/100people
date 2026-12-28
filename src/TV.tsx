import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, X, Trophy } from 'lucide-react'
import { defaultNames, positions, type Board } from './game'
import { room, useConnection } from './firebase'
import { useCountdown } from './clock'
import { Logo } from './main'

function sound(ctx: AudioContext, error: boolean, volume: number) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const t = ctx.currentTime
  osc.type = error ? 'sawtooth' : 'sine'
  osc.frequency.value = error ? 113 : 1260
  if (error) osc.frequency.linearRampToValueAtTime(76, t + 0.5)
  gain.gain.setValueAtTime(0, t)
  const peak = volume * (error ? 0.45 : 0.79)
  gain.gain.linearRampToValueAtTime(peak, t + 0.01)
  gain.gain.setValueAtTime(peak * 0.85, t + (error ? 0.32 : 0.115))
  gain.gain.exponentialRampToValueAtTime(0.0001, t + (error ? 0.5 : 0.38))
  osc.connect(gain).connect(ctx.destination)
  osc.start()
  osc.stop(t + 0.51)
}
export function TV() {
  const { board: b, online } = useConnection(true)
  const audio = useRef<AudioContext | null>(null)
  const [entered, enter] = useState(sessionStorage['tv-' + room] === '1')
  const [flash, show] = useState<number | null>(null)
  const [intro, playIntro] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const { seconds, expired } = useCountdown(b?.timerEnd)
  const strikes = Array.isArray(b?.strikes) ? b.strikes : [0, 0]
  const names = b?.names ?? defaultNames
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
    if (!entered || !b || !last || last.round !== b.round || intro || !online) {
      clearTimeout(timer.current)
      show(null)
      return
    }
    if (
      Array.isArray(last.strikes) &&
      Array.isArray(b.strikes) &&
      b.strikes.some((n, i) => n < last.strikes[i])
    ) {
      show(null)
      clearTimeout(timer.current)
    }
    if (b.rev <= last.rev || b.effect === 'silent') return
    const error = b.effect === 'buzz'
    if (error) {
      const team = b.strikes.findIndex((n, i) => n > (last.strikes[i] ?? 0))
      if (team < 0) return
      show(team)
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => show(null), 800)
    }
    if (!b.muted && b.volume && sessionStorage['silent-' + room] !== '1') {
      if (audio.current?.state === 'running') sound(audio.current, error, b.volume / 100)
      else prompt(true)
    }
  }, [b, entered, online, intro])
  useEffect(() => {
    if (video.current) video.current.volume = (b?.volume ?? 90) / 100
  }, [b?.volume, intro])
  useEffect(() => {
    if (!intro) return
    const limit = window.setTimeout(() => playIntro(false), 18000)
    return () => clearTimeout(limit)
  }, [intro])
  useLayoutEffect(() => {
    if (!entered || intro) return
    function fit() {
      document
        .querySelectorAll<HTMLElement>('.screen h1,.screen section strong,.screen .team-label')
        .forEach((el) => {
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
  }, [entered, intro, b?.title, b?.rows, b?.names, b?.scores])
  function start(silent: boolean) {
    sessionStorage['silent-' + room] = silent ? '1' : '0'
    if (!silent) enable()
    else prompt(false)
    sessionStorage['tv-' + room] = '1'
    const clip = video.current
    if (clip && !clip.error) {
      clip.muted = silent || !!b?.muted
      clip.volume = (b?.volume ?? 90) / 100
      playIntro(true)
      clip.play().catch(() => playIntro(false))
    }
    enter(true)
    document.documentElement.requestFullscreen?.().catch(() => {})
  }
  if (!entered || intro)
    return (
      <main className={intro ? 'intro playing' : 'intro center'}>
        <video
          ref={video}
          playsInline
          preload="auto"
          aria-label="Presentación de Ronda Familiar"
          src="/intro.mp4"
          muted={!!b?.muted || (entered && sessionStorage['silent-' + room] === '1')}
          onEnded={() => playIntro(false)}
          onError={() => playIntro(false)}
        />
        {intro ? (
          <button className="skip-intro" onClick={() => playIntro(false)}>
            Saltar presentación
          </button>
        ) : (
          <div className="panel">
            <Logo />
            <h2>Tablero para TV</h2>
            <p>
              Conecta la laptop al televisor por HDMI. Selecciona el televisor como salida de audio
              en la laptop y prueba el volumen.
            </p>
            <button className="gold" onClick={() => start(false)}>
              <Volume2 />
              Entrar con sonido
            </button>
            <button onClick={() => start(true)}>
              <VolumeX />
              Entrar en silencio
            </button>
            <button onClick={() => sound(enable(), false, (b?.volume ?? 90) / 100)}>
              Probar volumen
            </button>
          </div>
        )}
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
        {flash !== null && (
          <div className={'flash t' + flash} key={flash + '-' + strikes[flash]}>
            <span>{names[flash]}</span>
            <div>
              {Array.from({ length: strikes[flash] }, (_, i) => (
                <X key={i} />
              ))}
            </div>
          </div>
        )}
      </section>
      <div className="totals">
        {[0, 1].map((i) => (
          <div className={'team t' + i} key={i}>
            <span className="team-label" data-size="2.35vw">
              {names[i]}
            </span>
            <div className="strikes" aria-label={strikes[i] + ' de 2 errores'}>
              {[1, 2].map((n) => (
                <X key={n} className={n <= strikes[i] ? 'hit' : ''} />
              ))}
            </div>
            <strong
              style={{
                fontSize:
                  String(b?.scores[i]).length > 6
                    ? '1.5vw'
                    : String(b?.scores[i]).length > 4
                      ? '3vw'
                      : undefined,
              }}
            >
              {b?.scores[i] ?? 0}
            </strong>
          </div>
        ))}
        <div className={'countdown' + (seconds <= 5 ? ' urgent' : '')}>
          {seconds ? (
            <>
              <span>Tiempo para pensar</span>
              <b role="timer">{seconds}</b>
            </>
          ) : expired ? (
            <span>¡Tiempo!</span>
          ) : (
            <Trophy />
          )}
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

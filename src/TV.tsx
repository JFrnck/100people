import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, X, Trophy } from 'lucide-react'
import { defaultNames, positions, thinkTime, type Board } from './game'
import { room, useConnection } from './firebase'
import { useCountdown } from './clock'
import { Logo } from './main'
import { useTVSounds } from './sounds'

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

function Countdown({ seconds }: { seconds: number }) {
  const ticks = thinkTime / 1000
  return (
    <div className={'countdown' + (seconds <= 5 ? ' urgent' : '')}>
      {seconds ? (
        <>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            {Array.from({ length: ticks }, (_, i) => (
              <circle
                key={i}
                cx="50"
                cy="50"
                r="46"
                pathLength={ticks}
                strokeDasharray={`0.88 ${ticks - 0.88}`}
                transform={`rotate(${-90 + ((i + 0.06) * 360) / ticks} 50 50)`}
                opacity={i < seconds ? 1 : 0.13}
              />
            ))}
          </svg>
          <b role="timer" key={seconds}>
            {seconds}
          </b>
        </>
      ) : (
        <span>¡Tiempo!</span>
      )}
    </div>
  )
}

export function TV() {
  const { board: b, online } = useConnection(true)
  const audio = useRef<AudioContext | null>(null)
  const [entered, enter] = useState(sessionStorage['tv-' + room] === '1')
  const [flash, show] = useState<number | null>(null)
  const [intro, playIntro] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const { seconds, expired, localEnd } = useCountdown(b?.timerEnd)
  const [track, setTrack] = useState<AudioBuffer | null>(null)
  const volume = b?.muted || sessionStorage['silent-' + room] === '1' ? 0 : (b?.volume ?? 90) / 100
  const strikes = Array.isArray(b?.strikes) ? b.strikes : [0, 0]
  const names = b?.names ?? defaultNames
  const [unlock, prompt] = useState(entered && sessionStorage['silent-' + room] !== '1')
  useTVSounds(audio, entered && !intro && online && !unlock, volume)
  // La locución dice «¡Tiempo!» durante el aviso que sigue al último segundo.
  const playingUntil = entered && !intro && (seconds || expired) && !unlock ? localEnd : 0
  const prev = useRef<Board | null>(null)
  const timer = useRef<number | undefined>(undefined)
  function enable() {
    if (!audio.current) {
      const context = new AudioContext()
      audio.current = context
      fetch('/cuenta-locutor.mp3')
        .then((res) => res.arrayBuffer())
        .then((data) => context.decodeAudioData(data))
        .then(setTrack)
        .catch(() => console.warn('No se pudo cargar el audio de la cuenta regresiva.'))
    }
    const ctx = audio.current
    ctx
      .resume()
      .then(() => prompt(false))
      .catch(() => prompt(true))
    return ctx
  }
  useEffect(() => {
    const ctx = audio.current
    if (!ctx || !track || !playingUntil || !volume) return
    // La voz y la música comparten una pista. Al reconectar, saltamos al tiempo de la sala.
    const elapsed = (Date.now() + thinkTime - playingUntil) / 1000
    if (elapsed >= track.duration) return
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = track
    gain.gain.value = volume
    source.connect(gain).connect(ctx.destination)
    source.start(ctx.currentTime + Math.max(0, -elapsed), Math.max(0, elapsed))
    return () => {
      source.stop()
      source.disconnect()
      gain.disconnect()
    }
  }, [playingUntil, track, volume])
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
    if (volume) {
      if (audio.current?.state === 'running') sound(audio.current, error, volume)
      else prompt(true)
    }
  }, [b, entered, online, intro, volume])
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
        <Trophy className="trophy" />
      </div>
      {(seconds > 0 || expired) && <Countdown seconds={seconds} />}
      {!online ? (
        <small>Reconectando…</small>
      ) : (
        unlock && <small>Haz clic para activar el sonido</small>
      )}
    </main>
  )
}

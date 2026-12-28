import { onValue, ref, serverTimestamp, set } from 'firebase/database'
import { useEffect, useState, type RefObject } from 'react'
import { db, room } from './firebase'

export const groups = [
  {
    title: 'Público',
    pads: [
      ['aplausos', 'Aplausos', '👏', 3060],
      ['risas', 'Risas', '😂', 3405],
      ['ovacion', 'Ovación', '🙌', 4350],
      ['sorpresa', 'Sorpresa', '😮', 2056],
      ['decepcion', 'Decepción', '😔', 2720],
      ['grillos', 'Grillos', '🦗', 3920],
    ],
  },
  {
    title: 'Animales',
    pads: [
      ['perro', 'Perro', '🐶', 2960],
      ['gato', 'Gato', '🐱', 3350],
      ['gallo', 'Gallo', '🐓', 2485],
      ['vaca', 'Vaca', '🐮', 1799],
      ['pato', 'Pato', '🦆', 2560],
      ['caballo', 'Caballo', '🐴', 3500],
    ],
  },
  {
    title: 'Ambiente',
    pads: [
      ['lluvia', 'Lluvia', '🌧️', 4850],
      ['trueno', 'Trueno', '⚡', 3820],
      ['olas', 'Olas', '🌊', 5170],
      ['pajaros', 'Pájaros', '🐦', 4640],
      ['viento', 'Viento', '💨', 4530],
      ['fuego', 'Fogata', '🔥', 4830],
    ],
  },
] as const
export type Pad = (typeof groups)[number]['pads'][number]
const pads: Pad[] = groups.flatMap((group): Pad[] => [...group.pads])
const channel = ref(db, 'sonidos/' + room)
export const clipURL = (id: string) => '/sonidos/' + id + '.mp3?v=2'

export function sendSound(id: string) {
  return set(channel, { clip: id, at: serverTimestamp() })
}

// Solo hay una orden por sala. Un segundo mando puede reemplazarla o detenerla.
export function useCue(enabled: boolean) {
  const [cue, setCue] = useState<{ pad: Pad; start: number } | null>(null)
  const [denied, setDenied] = useState(false)
  useEffect(() => {
    setCue(null)
    if (!enabled) return
    let offset = 0
    let timer: number | undefined
    const clock = onValue(ref(db, '.info/serverTimeOffset'), (s) => (offset = s.val() ?? 0))
    const cancel = onValue(channel, (snapshot) => {
      clearTimeout(timer)
      setDenied(false)
      const command = snapshot.val()
      const pad = pads.find(([id]) => id === command?.clip)
      // En una orden en vivo, conserva el ataque del sonido aunque la red tarde unos milisegundos.
      // Al reconectar a mitad de un efecto, la TV se incorpora en el punto actual.
      const sent = command?.at - offset
      const now = Date.now()
      const start = Math.abs(now - sent) < 350 ? now : sent
      const left = pad && start + pad[3] - now
      if (!pad || !left || left <= 0 || left > pad[3] + 1000) {
        setCue(null)
        return
      }
      setCue({ pad, start })
      timer = window.setTimeout(() => setCue(null), left)
    }, () => setDenied(true))
    return () => {
      cancel()
      clock()
      clearTimeout(timer)
    }
  }, [enabled])
  return { cue, denied }
}

export function useTVSounds(audio: RefObject<AudioContext | null>, enabled: boolean, volume: number) {
  const { cue } = useCue(enabled)
  const [clips] = useState(() => new Map<string, Promise<AudioBuffer>>())

  function load(ctx: AudioContext, id: string) {
    const cached = clips.get(id)
    if (cached) return cached
    const request = fetch(clipURL(id))
      .then((res) => {
        if (!res.ok) throw Error('Audio no disponible: ' + id)
        return res.arrayBuffer()
      })
      .then((bytes) => ctx.decodeAudioData(bytes))
    clips.set(id, request)
    request.catch(() => clips.delete(id))
    return request
  }

  useEffect(() => {
    const ctx = audio.current
    if (!enabled || !ctx) return
    for (const [id] of pads) void load(ctx, id)
  }, [audio, enabled])

  useEffect(() => {
    const ctx = audio.current
    if (!ctx || !enabled || !cue || !volume) return
    let cancelled = false
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    gain.gain.value = volume
    load(ctx, cue.pad[0]).then((buffer) => {
      if (cancelled) return
      const offset = Math.max(0, (Date.now() - cue.start) / 1000)
      if (offset >= buffer.duration) return
      source.buffer = buffer
      source.connect(gain).connect(ctx.destination)
      source.start(0, offset)
    }).catch(() => console.warn('No se pudo reproducir el efecto', cue.pad[0]))
    return () => {
      cancelled = true
      if (source.buffer) source.stop()
      source.disconnect()
      gain.disconnect()
    }
  }, [audio, enabled, cue, volume])
}

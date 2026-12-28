import { onValue, ref, serverTimestamp, set } from 'firebase/database'
import { useEffect, useState, type RefObject } from 'react'
import { db, room } from './firebase'

export const groups = [
  {
    title: 'Público',
    pads: [
      ['aplausos', 'Aplausos', '👏', 3130],
      ['risas', 'Risas', '😂', 3240],
      ['ovacion', 'Ovación', '🙌', 3940],
      ['sorpresa', 'Sorpresa', '😮', 1950],
      ['decepcion', 'Decepción', '😔', 2540],
      ['grillos', 'Grillos', '🦗', 3430],
    ],
  },
  {
    title: 'Animales',
    pads: [
      ['perro', 'Perro', '🐶', 1530],
      ['gato', 'Gato', '🐱', 1760],
      ['gallo', 'Gallo', '🐓', 1810],
      ['vaca', 'Vaca', '🐮', 1800],
      ['pato', 'Pato', '🦆', 1940],
      ['caballo', 'Caballo', '🐴', 1660],
    ],
  },
  {
    title: 'Ambiente',
    pads: [
      ['lluvia', 'Lluvia', '🌧️', 4820],
      ['trueno', 'Trueno', '⚡', 3810],
      ['olas', 'Olas', '🌊', 3620],
      ['pajaros', 'Pájaros', '🐦', 4660],
      ['viento', 'Viento', '💨', 4250],
      ['fuego', 'Fogata', '🔥', 4610],
    ],
  },
] as const
export type Pad = (typeof groups)[number]['pads'][number]
const pads: Pad[] = groups.flatMap((group): Pad[] => [...group.pads])
const channel = ref(db, 'sonidos/' + room)
export const clipURL = (id: string) => '/sonidos/' + id + '.mp3'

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
      const start = command?.at - offset
      const left = pad && start + pad[3] - Date.now()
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

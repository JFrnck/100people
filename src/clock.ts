import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db } from './firebase'
import { thinkTime } from './game'

// Los dos mandos y la TV calculan el tiempo a partir de la misma hora de fin.
export function useCountdown(end?: number) {
  const [offset, setOffset] = useState(0)
  const [now, setNow] = useState(Date.now)
  useEffect(
    () =>
      onValue(ref(db, '.info/serverTimeOffset'), (snapshot) => {
        setOffset(snapshot.val() ?? 0)
        setNow(Date.now())
      }),
    [],
  )
  useEffect(() => {
    const finish = end ?? 0
    if (!finish) return
    let handle: number
    function tick() {
      clearTimeout(handle)
      const time = Date.now()
      setNow(time)
      const left = finish - (time + offset)
      if (left > -2000)
        handle = window.setTimeout(tick, left > 0 ? (left % 1000) + 10 : left + 2000)
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(handle)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [end, offset])
  const seconds = Math.max(
    0,
    Math.min(thinkTime / 1000, Math.ceil(((end ?? 0) - now - offset) / 1000)),
  )
  const expired = !!end && seconds === 0 && end + 2000 > now + offset
  return {
    seconds,
    expired,
    localEnd: end ? end - offset : 0,
    deadline: () => Math.round(Date.now() + offset + thinkTime),
  }
}

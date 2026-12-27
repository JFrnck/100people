import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import {
  getDatabase,
  connectDatabaseEmulator,
  ref,
  onValue,
  get,
  runTransaction,
  goOffline,
  goOnline,
} from 'firebase/database'
import { useEffect, useRef, useState } from 'react'
import { reduce, type Action, type Game, type Bank, type Board } from './game'

const env = import.meta.env
export const local =
  env.DEV && !env.VITE_FIREBASE_PROJECT_ID && ['localhost', '127.0.0.1'].includes(location.hostname)
const app = initializeApp(
  local
    ? {
        projectId: 'demo-ronda',
        databaseURL: 'https://demo-ronda-default-rtdb.firebaseio.com',
        apiKey: 'demo-key',
      }
    : {
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        databaseURL: env.VITE_FIREBASE_DATABASE_URL,
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        appId: env.VITE_FIREBASE_APP_ID,
      },
)
export const auth = getAuth(app)
export const db = getDatabase(app)
if (local) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectDatabaseEmulator(db, '127.0.0.1', 9011)
}
export const familyControl = '/control/familia'
const path = location.pathname.replace(/\/+$/, '')
if (['', '/tv'].includes(path)) {
  const destination = path === '/tv' ? '/tv/familia' : familyControl
  history.replaceState(null, '', destination + location.search + location.hash)
}
const roomName = location.pathname.split('/')[2] || ''
export const roomPattern = /^[a-zA-Z0-9_-]{1,80}$/
export const room = roomPattern.test(roomName) ? roomName : ''
export const gameRef = ref(db, 'partidas/' + (room || 'sin-sala'))
export const bankRef = ref(db, 'bancos/' + (room || 'sin-sala'))
export const tvURL = location.origin + '/tv/' + room

// Solo se consulta una clave privada. Firebase comprueba el rol incluso si aún no hay ronda.
export async function canOpenFamily() {
  await get(ref(db, 'partidas/familia/privado/key'))
}

export function useConnection(publicOnly = false) {
  const [online, setOnline] = useState(false)
  const [denied, setDenied] = useState(false)
  const [board, setBoard] = useState<Board | null>()
  const [game, setGame] = useState<Game | null>()
  const [bank, setBank] = useState<Bank>()
  const fresh = useRef(false)
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    let sequence = 0
    const path = publicOnly ? ref(db, 'partidas/' + room + '/publico') : gameRef
    const fail = () => setDenied(true)
    function paint(data: any, initial = false) {
      if (!publicOnly) setGame(data)
      const next = publicOnly ? data : data?.publico
      setBoard((old) => {
        if (old && next && old.rev >= next.rev) return old
        return initial && next ? { ...next, effect: 'silent' } : (next ?? null)
      })
    }
    let unsub: () => void = () => {}
    const unsubBank = publicOnly
      ? () => {}
      : onValue(bankRef, (snap) => setBank(snap.val() ?? {}), fail)
    // Leer antes de suscribirse evita que get() reutilice una instantánea vieja al reconectar.
    const conn = onValue(ref(db, '.info/connected'), async (snap) => {
      const turn = ++sequence
      unsub()
      fresh.current = false
      setOnline(false)
      if (!snap.val()) return
      try {
        const state = await get(path)
        if (turn !== sequence) return
        paint(state.val(), true)
        fresh.current = true
        setOnline(true)
        unsub = onValue(
          path,
          (value) => {
            if (fresh.current && turn === sequence) paint(value.val())
          },
          fail,
        )
      } catch {
        if (turn === sequence) fail()
      }
    })
    function resume() {
      if (document.visibilityState === 'visible' && !publicOnly) {
        fresh.current = false
        setOnline(false)
        goOffline(db)
        goOnline(db)
      }
    }
    document.addEventListener('visibilitychange', resume)
    return () => {
      sequence++
      unsub()
      unsubBank()
      conn()
      document.removeEventListener('visibilitychange', resume)
    }
  }, [publicOnly])

  async function perform(work: () => Promise<unknown>) {
    if (!fresh.current || pending.current) return
    pending.current = true
    setBusy(true)
    try {
      await work()
      setMessage('Guardado')
    } catch {
      setMessage('No se pudo guardar. Revisa la sala.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 2400)
    return () => clearTimeout(timer)
  }, [message])
  function send(action: Action) {
    const op = {
      action,
      id: crypto.randomUUID(),
      expected: board?.round ?? '',
      rev: board?.rev ?? 0,
    }
    return perform(async () => {
      const result = await runTransaction(
        gameRef,
        (current: Game | null) => {
          if (!current && op.expected) return
          const next = reduce(current, op)
          return next === current ? undefined : next
        },
        { applyLocally: false },
      )
      if (!result.committed && !result.snapshot.val()?.privado?.recent?.includes(op.id))
        throw Error()
    })
  }
  return { online, denied, board, game, bank, busy, message, send, perform }
}

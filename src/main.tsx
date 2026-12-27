import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth'
import {
  auth,
  canOpenFamily,
  familyControl,
  familyTV,
  local,
  room,
  useConnection,
  tvURL,
} from './firebase'
import { positions, type Action, type Question } from './game'
import {
  Settings,
  Smartphone,
  Tv,
  Star,
  LibraryBig,
  Eye,
  EyeOff,
  Plus,
  Minus,
  Undo2,
  X,
  ArrowRight,
  RotateCcw,
  Volume2,
  VolumeX,
  Copy,
  LogOut,
  Trophy,
  ChevronDown,
  Check,
  CircleX,
} from 'lucide-react'
import { BankPanel, Preview } from './Bank'
import { TV } from './TV'
import '@fontsource-variable/outfit/index.css'
import '@fontsource-variable/nunito-sans/index.css'
import './style.css'

export function Logo() {
  return (
    <div className="logo">
      <span>RONDA</span>FAMILIAR
    </div>
  )
}
function Center({ children }: { children: React.ReactNode }) {
  return (
    <main className="center">
      <div className="panel">
        <Logo />
        {children}
      </div>
    </main>
  )
}
function Login() {
  const [user, setUser] = useState<User | null>()
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [signingIn, setSigningIn] = useState(false)
  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        if (!u && local && sessionStorage.skipDemo !== '1') {
          signInWithEmailAndPassword(auth, 'mando@ronda.test', 'ronda-local').catch(() => {
            setError('Inicia los emuladores y ejecuta npm run seed.')
            setUser(null)
          })
        } else setUser(u)
      }),
    [],
  )
  if (user) return <Control key={user.uid} user={user} />
  return (
    <Center>
      {user === undefined ? (
        'Conectando…'
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (signingIn) return
            setSigningIn(true)
            setError('')
            const data = new FormData(e.currentTarget)
            try {
              await signInWithEmailAndPassword(
                auth,
                String(data.get('email')).trim(),
                String(data.get('password')),
              )
            } catch (err) {
              const code = (err as { code?: string }).code
              if (code === 'auth/network-request-failed')
                setError('Revisa tu conexión y vuelve a entrar.')
              else if (code === 'auth/too-many-requests')
                setError('Espera unos minutos antes de volver a entrar.')
              else
                setError(
                  'Revisa tu correo y contraseña. Puedes tocar el ojo para ver lo que escribiste.',
                )
            } finally {
              setSigningIn(false)
            }
          }}
        >
          <h2>Mando del juego</h2>
          <p>
            Entra con tu correo y contraseña para dirigir el juego.
          </p>
          <label htmlFor="email">Correo</label>
          <input
            id="email"
            name="email"
            autoComplete="username"
            autoCapitalize="none"
            type="email"
            required
          />
          <label htmlFor="password">Contraseña</label>
          <div className="password-field">
            <input
              id="password"
              name="password"
              autoComplete="current-password"
              type={showPassword ? 'text' : 'password'}
              required
            />
            <button
              type="button"
              aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="gold" disabled={signingIn}>
            {signingIn ? 'Entrando…' : 'Entrar al mando'}
          </button>
        </form>
      )}
    </Center>
  )
}
type Panel = 'bank' | 'settings' | 'link' | 'score' | 'confirm' | 'preview' | 'end' | 'help' | null
const logout = () => {
  sessionStorage.skipDemo = '1'
  void signOut(auth)
}
// Los enlaces antiguos generados desde la portada llevaban un UUID sin permisos.
const generatedLink = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(room)
function AccessHelp({ user }: { user: User }) {
  const [checking, setChecking] = useState(generatedLink)
  useEffect(() => {
    if (!generatedLink) return
    let active = true
    canOpenFamily().then(
      () => {
        if (active && auth.currentUser?.uid === user.uid) location.replace(familyControl)
      },
      () => {
        if (active) setChecking(false)
      },
    )
    return () => {
      active = false
    }
  }, [user.uid])
  if (checking) return <Center>Buscando tu partida…</Center>
  return (
    <Center>
      <h2>Revisa tu acceso</h2>
      <p>
        Tu cuenta <strong>{user.email}</strong> no pudo abrir el mando.
      </p>
      {room !== 'familia' && (
        <a className="gold" href={familyControl}>
          Unirse a familia
        </a>
      )}
      <p>Si el correo es correcto, pide al organizador que revise tu acceso.</p>
      <button className={room === 'familia' ? 'gold' : ''} onClick={logout}>
        Cambiar cuenta
      </button>
      <button onClick={() => location.reload()}>Volver a intentar</button>
    </Center>
  )
}
function Control({ user }: { user: User }) {
  const { online, denied, game, board: b, bank, busy, message, send, perform } = useConnection()
  const [panel, open] = useState<Panel>(null)
  const [confirm, ask] = useState<{ title: string; description: string; action: Action }>()
  const [selected, select] = useState<{ key: string; question: Question }>()
  const [team, setTeam] = useState(0)
  const [sign, setSign] = useState(1)
  const [amount, setAmount] = useState('')
  const [copied, copy] = useState(false)
  const [volume, setVolume] = useState<number>()
  const [round, setRound] = useState('')
  function close() {
    open(null)
  }
  useEffect(() => {
    if (round && round !== b?.round) close()
    setRound(b?.round ?? '')
  }, [b?.round])
  if (denied) return <AccessHelp user={user} />
  if (b === undefined || bank === undefined)
    return <Center>{online ? 'Cargando preguntas…' : 'Conectando al juego…'}</Center>
  const list = Object.entries(bank).sort(([, a], [, b]) => a.order - b.order)
  const p = game?.privado
  const index = list.findIndex(([id]) => id === p?.key)
  const next =
    index >= 0 ? list[index + 1] : list.find(([, q]) => q.order > (p?.question.order ?? 0))
  const disabled = busy || !online
  function apply(a: Action) {
    void send(a)
    close()
  }
  function confirmAction(title: string, description: string, action: Action) {
    ask({ title, description, action })
    open('confirm')
  }
  function choose(key: string, question: Question) {
    select({ key, question })
    open('preview')
  }
  function adjust(i: number, s: number) {
    setSign(s)
    setTeam(i)
    setAmount('')
    open('score')
  }
  const delta = sign * Number(amount)
  return (
    <div className="shell">
      <header>
        <Logo />
        <div className={'status ' + (online ? '' : 'offline')} role="status">
          <i />
          {online ? (busy ? 'Guardando' : message || 'Conectado') : 'Reconectando…'}
        </div>
        <nav>
          <button onClick={() => open('bank')}>
            <LibraryBig />
            <span>Banco de preguntas</span>
          </button>
          <button
            aria-label="Pantalla TV"
            onClick={() => {
              copy(false)
              open('link')
            }}
          >
            <Tv />
            <span>Pantalla TV</span>
          </button>
          <button
            aria-label="Ajustes"
            onClick={() => {
              copy(false)
              open('settings')
            }}
          >
            <Settings />
          </button>
        </nav>
      </header>
      {b && p ? (
        <>
          <main className="live">
            <div className="question">
              <Star className="star left" />
              <Star className="star right" />
              <button onClick={() => open('bank')}>
                Pregunta {index >= 0 ? String(index + 1).padStart(2, '0') : ''}{' '}
                <ChevronDown size={16} />
              </button>
              <h1>{b.title}</h1>
            </div>
            <section className="rows">
              {p.question.answers.map(({ text, points }, i) => {
                const visible = !!b.rows?.['r' + (i + 1)]
                return (
                  <div className={'answer ' + (visible ? 'visible' : '')} key={i}>
                    <b className="num">{i + 1}</b>
                    <strong>{text}</strong>
                    <div className="pts">
                      {points} <small>pts</small>
                    </div>
                    <button
                      disabled={disabled}
                      onClick={() => send({ type: visible ? 'hide' : 'show', row: i + 1 })}
                    >
                      {visible ? <EyeOff /> : <Eye />}
                      {visible ? 'Ocultar' : 'Revelar'}
                    </button>
                  </div>
                )
              })}
            </section>
            <div className="teams">
              {b.scores.map((score, i) => (
                <section key={i} className={'team t' + i}>
                  <button
                    className="award"
                    disabled={disabled || !p.last}
                    aria-label={p.last ? `Dar ${p.last} puntos al equipo ${i + 1}` : `Equipo ${i + 1}`}
                    onClick={() => send({ type: 'award', team: i })}
                  />
                  <div className="team-name" aria-hidden="true">
                    <Trophy />
                    Equipo {i + 1}
                    {!!p.last && <span>+{p.last}</span>}
                  </div>
                  <div className="counter">
                    <button
                      aria-label={'Restar al equipo ' + (i + 1)}
                      disabled={disabled}
                      onClick={() => adjust(i, -1)}
                    >
                      <Minus />
                    </button>
                    <strong style={{ fontSize: String(score).length > 5 ? '1rem' : undefined }}>
                      {score}
                    </strong>
                    <button
                      aria-label={'Sumar al equipo ' + (i + 1)}
                      disabled={disabled}
                      onClick={() => adjust(i, 1)}
                    >
                      <Plus />
                    </button>
                  </div>
                </section>
              ))}
            </div>
            <div className="helpers">
              <button
                disabled={disabled || Object.keys(b.rows ?? {}).length === 5}
                onClick={() =>
                  confirmAction(
                    'Revelar todas',
                    'Se mostrarán las respuestas restantes. Los puntos y errores se conservan.',
                    { type: 'all' },
                  )
                }
              >
                <Eye />
                Revelar todas
              </button>
              <button
                disabled={disabled || !p.adjustment}
                onClick={() => p.adjustment && send({ type: 'undo', target: p.adjustment.id })}
              >
                <Undo2 />
                Deshacer
                {p.adjustment ? ' ' + (p.adjustment.delta > 0 ? '+' : '') + p.adjustment.delta : ''}
              </button>
            </div>
          </main>
          <footer>
            <div>
              <button
                className="red"
                disabled={disabled || b.strikes === 3}
                onClick={() => send({ type: 'strike' })}
              >
                <CircleX />
                Añadir X
              </button>
              <div className="strikes" aria-label={b.strikes + ' de 3 errores'}>
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    aria-label={n === b.strikes ? 'Retirar X' : 'Error ' + n}
                    className={n <= b.strikes ? 'hit' : ''}
                    disabled={disabled || n !== b.strikes}
                    onClick={() => send({ type: 'remove' })}
                  >
                    <X />
                  </button>
                ))}
              </div>
              <button
                className="remove"
                disabled={!b.strikes || disabled}
                onClick={() => send({ type: 'remove' })}
              >
                <Undo2 />
                Quitar última
              </button>
              <button
                className="gold"
                disabled={disabled}
                onClick={() => (next ? choose(...next) : open('end'))}
              >
                Siguiente <ArrowRight />
              </button>
            </div>
          </footer>
        </>
      ) : (
        <main className="center">
          <div className="panel">
            <h1>Prepara la primera ronda</h1>
            <p>
              {list.length
                ? 'Elige una pregunta y revisa las respuestas antes de mostrar la pregunta en la TV.'
                : 'Crea una pregunta con cinco respuestas y sus puntos. Podrás revisarla antes de empezar.'}
            </p>
            <button
              className="gold"
              disabled={disabled}
              onClick={() => (list.length ? choose(...list[0]) : open('bank'))}
            >
              {list.length ? 'Ver primera pregunta' : 'Abrir banco de preguntas'}
            </button>
            {list.length > 0 && <button onClick={() => open('bank')}>Elegir otra pregunta</button>}
            <button onClick={() => open('help')}>Cómo jugar</button>
          </div>
        </main>
      )}
      {panel && (
        <dialog
          open
          ref={(el) => {
            if (el && !el.matches(':modal')) {
              el.close()
              el.showModal()
            }
          }}
          onCancel={close}
          onClick={(e) => {
            if (e.target === e.currentTarget) close()
          }}
        >
          <div className="modal">
            <button className="close" aria-label="Cerrar" onClick={close}>
              <X />
            </button>
            {panel === 'bank' && <BankPanel {...{ list, choose, perform, disabled }} />}
            {panel === 'preview' && selected && (
              <>
                <h2>{b ? 'Cambiar pregunta' : 'Iniciar ronda'}</h2>
                <Preview q={selected.question} />
                <p>
                  {b
                    ? 'Se conservan los marcadores. Se ocultan las respuestas y se borran las X.'
                    : 'Ambos equipos empiezan con cero puntos.'}
                </p>
                <button
                  disabled={disabled}
                  className="gold"
                  onClick={() => apply({ type: 'start', ...selected, fresh: false })}
                >
                  Iniciar ronda
                </button>
                <button onClick={() => open('bank')}>Volver al banco</button>
              </>
            )}
            {panel === 'end' && (
              <>
                <h2>Fin del banco</h2>
                <p>Elige otra pregunta o crea una nueva.</p>
                <button className="gold" onClick={() => open('bank')}>
                  Abrir banco
                </button>
              </>
            )}
            {panel === 'score' && b && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (delta) apply({ type: 'score', team, delta })
                }}
              >
                <h2>
                  {sign > 0 ? 'Sumar' : 'Restar'} · Equipo {team + 1}
                </h2>
                <label>
                  Cantidad
                  <input
                    autoFocus
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
                  />
                </label>
                <div className="quick">
                  {[1, 5, 10, p?.last].map(
                    (n, i) =>
                      n !== undefined && (
                        <button type="button" key={i} onClick={() => setAmount(String(n))}>
                          {i === 3 ? 'Última · ' : ''}
                          {n}
                        </button>
                      ),
                  )}
                </div>
                <h2>
                  {b.scores[team]} {sign > 0 ? '+' : '−'} {Number(amount)} ={' '}
                  {b.scores[team] + delta}
                </h2>
                <button className="gold" disabled={!delta || disabled}>
                  Aplicar
                </button>
              </form>
            )}
            {panel === 'confirm' && confirm && (
              <>
                <h2>{confirm.title}</h2>
                <p>{confirm.description}</p>
                <button className="gold" disabled={disabled} onClick={() => apply(confirm.action)}>
                  Confirmar
                </button>
                <button onClick={close}>Cancelar</button>
              </>
            )}
            {panel === 'link' && (
              <>
                <h2>Pantalla TV</h2>
                <p>
                  Abre este enlace en el navegador de la laptop conectada por HDMI al televisor.
                </p>
                <input
                  aria-label="Enlace público"
                  readOnly
                  value={tvURL}
                  onClick={(e) => e.currentTarget.select()}
                />
                <button
                  className="gold"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(tvURL)
                      copy(true)
                    } catch {
                      document
                        .querySelector('dialog input')
                        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
                    }
                  }}
                >
                  {copied ? <Check /> : <Copy />}
                  {copied ? 'Copiado' : 'Copiar enlace'}
                </button>
                <a href={tvURL} target="_blank" rel="noreferrer">
                  <Tv />
                  Abrir tablero
                </a>
              </>
            )}
            {panel === 'help' && (
              <>
                <h2>Cómo jugar</h2>
                <ol className="guide">
                  <li>
                    Lee la pregunta en voz alta. Las cinco respuestas solo las ven quienes tienen el
                    mando.
                  </li>
                  <li>
                    Si aciertan, toca <b>Revelar</b> junto a la respuesta. Si te equivocas, toca{' '}
                    <b>Ocultar</b>.
                  </li>
                  <li>
                    Toca el nombre del equipo que acertó para sumar los puntos de la última
                    respuesta revelada. Si te equivocas, toca <b>Deshacer</b> y elige el otro equipo.
                  </li>
                  <li>Usa <b>+</b> o <b>−</b> para ajustar una cantidad a mano.</li>
                  <li>
                    Si fallan, toca <b>Añadir X</b>. Toca la última X roja para quitarla.
                  </li>
                  <li>
                    Toca <b>Siguiente</b> y revisa la pregunta antes de iniciar otra ronda.
                  </li>
                </ol>
                <button className="gold" onClick={close}>
                  Volver al mando
                </button>
              </>
            )}
            {panel === 'settings' && (
              <>
                <h2>Ajustes</h2>
                <button onClick={() => open('help')}>Cómo jugar</button>
                {b && (
                  <>
                    <button
                      disabled={disabled}
                      onClick={() => send({ type: 'mute', value: !b.muted })}
                    >
                      {b.muted ? <VolumeX /> : <Volume2 />}
                      {b.muted ? 'Activar sonido' : 'Silenciar juego'}
                    </button>
                    <label>
                      Volumen del juego · {volume ?? b.volume}%
                      <input
                        type="range"
                        disabled={disabled}
                        value={volume ?? b.volume}
                        onChange={(e) => setVolume(+e.target.value)}
                        onBlur={() => setVolume(undefined)}
                        onPointerUp={(e) => {
                          send({ type: 'volume', value: +e.currentTarget.value })
                          setVolume(undefined)
                        }}
                        onKeyUp={(e) => {
                          send({ type: 'volume', value: +e.currentTarget.value })
                          setVolume(undefined)
                        }}
                      />
                    </label>
                    <button
                      disabled={disabled}
                      onClick={() =>
                        confirmAction('Revelar todas', 'Se conservan los marcadores y las X.', {
                          type: 'all',
                        })
                      }
                    >
                      <Eye />
                      Revelar todas
                    </button>
                    <button
                      disabled={disabled}
                      onClick={() =>
                        confirmAction(
                          'Reiniciar ronda',
                          'Se ocultan las respuestas y se borran las X. Se conservan la pregunta, los marcadores y el banco.',
                          { type: 'reset' },
                        )
                      }
                    >
                      <RotateCcw />
                      Reiniciar ronda
                    </button>
                    <button
                      disabled={disabled}
                      onClick={() =>
                        confirmAction(
                          'Nueva partida',
                          'Se ponen a cero los marcadores y las X. Empezarás con la pregunta actual oculta. El banco se conserva.',
                          { type: 'new' },
                        )
                      }
                    >
                      <Plus />
                      Nueva partida
                    </button>
                  </>
                )}
                <button onClick={logout}>
                  <LogOut />
                  Cerrar sesión
                </button>
              </>
            )}
            {!online && <p>Reconectando…</p>}
          </div>
        </dialog>
      )}
    </div>
  )
}
function App() {
  if (location.pathname === '/')
    return (
      <Center>
        <nav className="welcome" aria-label="Elige cómo entrar">
          <a className="gold" href={familyControl}>
            <Smartphone />
            <span>
              Entrar al mando
              <small>Celular del presentador</small>
            </span>
            <ArrowRight />
          </a>
          <a href={familyTV}>
            <Tv />
            <span>
              Abrir tablero TV
              <small>Laptop conectada por HDMI</small>
            </span>
            <ArrowRight />
          </a>
        </nav>
      </Center>
    )
  if (!room)
    return (
      <Center>
        <h2>Mando del juego</h2>
        <a className="gold" href={familyControl}>
          Unirse a familia
        </a>
      </Center>
    )
  return location.pathname.startsWith('/tv/') ? <TV /> : <Login />
}
createRoot(document.getElementById('root')!).render(<App />)

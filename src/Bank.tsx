import { useState } from 'react'
import { Pencil, Plus, Trash2, Search } from 'lucide-react'
import { set, child, push, remove } from 'firebase/database'
import { bankRef } from './firebase'
import { positions, valid, type Question } from './game'

export function Preview({ q }: { q: Question }) {
  const size = (length: number) => (length > 100 ? 'small' : length > 34 ? 'medium' : '')
  return (
    <div className="preview">
      <strong className={size(q.title.length)}>{q.title}</strong>
      {q.answers.map((a, i) => (
        <div key={i}>
          <b>{i + 1}</b>
          <span className={size(a.text.length)}>{a.text}</span>
          <b>{a.points}</b>
        </div>
      ))}
    </div>
  )
}

type Props = {
  list: [string, Question][]
  choose: (id: string, q: Question) => void
  disabled: boolean
  perform: (work: () => Promise<unknown>) => Promise<void>
}
export function BankPanel({ list, choose, perform, disabled }: Props) {
  const [search, setSearch] = useState('')
  const [draft, edit] = useState<Question>()
  const [key, id] = useState('')
  const [deleting, del] = useState<string>()
  const [error, setError] = useState('')
  const sorted = draft && {
    ...draft,
    answers: [...draft.answers].sort((a, b) => b.points - a.points),
  }
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  if (deleting)
    return (
      <>
        <h2>Eliminar pregunta</h2>
        <strong>{list.find(([k]) => k === deleting)?.[1].title}</strong>
        <p>Se quitará del banco. Una ronda iniciada conserva su copia.</p>
        <button
          disabled={disabled}
          className="red"
          onClick={() =>
            perform(async () => {
              await remove(child(bankRef, deleting))
              del(undefined)
            })
          }
        >
          Eliminar
        </button>
        <button onClick={() => del(undefined)}>Cancelar</button>
      </>
    )
  if (draft && sorted)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid(sorted))
            return setError('Completa todos los textos y usa puntos enteros de 0 a 100.')
          void perform(async () => {
            const target = key ? child(bankRef, key) : push(bankRef)
            await set(target, {
              ...sorted,
              title: sorted.title.trim(),
              answers: sorted.answers.map((a) => ({ ...a, text: a.text.trim() })),
            })
            edit(undefined)
            setSearch('')
          })
        }}
      >
        <h2>{key ? 'Editar' : 'Crear'} pregunta</h2>
        <label>
          Pregunta
          <textarea
            maxLength={160}
            required
            value={draft.title}
            onChange={(e) => edit({ ...draft, title: e.target.value.replace(/[\r\n]/g, ' ') })}
          />
        </label>
        <div className="fields">
          <b>Respuestas</b>
          <b>Puntos</b>
        </div>
        {draft.answers.map((a, i) => (
          <div key={i} className="fields">
            <input
              aria-label={'Respuesta ' + (i + 1)}
              maxLength={60}
              value={a.text}
              required
              onChange={(e) =>
                edit({
                  ...draft,
                  answers: draft.answers.map((v, j) =>
                    i === j ? { ...v, text: e.target.value } : v,
                  ),
                })
              }
            />
            <input
              aria-label={'Puntos ' + (i + 1)}
              type="number"
              inputMode="numeric"
              required
              min={0}
              max={100}
              value={isNaN(a.points) ? '' : a.points}
              onChange={(e) =>
                edit({
                  ...draft,
                  answers: draft.answers.map((v, j) =>
                    i === j ? { ...v, points: e.target.valueAsNumber } : v,
                  ),
                })
              }
            />
          </div>
        ))}
        <b>Total · {draft.answers.reduce((sum, a) => sum + (a.points || 0), 0)} pts</b>
        {error && <p>{error}</p>}
        <button disabled={disabled} className="gold">
          Guardar
        </button>
        <button type="button" onClick={() => edit(undefined)}>
          Cancelar
        </button>
        <h3>Vista previa del tablero</h3>
        <Preview q={sorted} />
      </form>
    )
  return (
    <>
      <h2>Banco de preguntas</h2>
      <div className="search">
        <Search />
        <input
          type="search"
          placeholder="Buscar pregunta"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <button
        className="gold"
        disabled={disabled}
        onClick={() => {
          id('')
          edit({
            title: '',
            answers: positions.map(() => ({ text: '', points: 0 })),
            order: Math.max(Date.now(), (list.at(-1)?.[1].order ?? 0) + 1),
          })
        }}
      >
        <Plus />
        {list.length ? 'Crear pregunta' : 'Crear primera pregunta'}
      </button>
      {list.map(
        ([k, q], i) =>
          normalize(q.title).includes(normalize(search)) && (
            <section className="entry" key={k}>
              <button onClick={() => choose(k, q)}>
                <b>{String(i + 1).padStart(2, '0')}</b>
                {q.title}
              </button>
              <button
                aria-label="Editar"
                onClick={() => {
                  id(k)
                  edit(q)
                }}
              >
                <Pencil />
              </button>
              <button aria-label="Eliminar" onClick={() => del(k)}>
                <Trash2 />
              </button>
            </section>
          ),
      )}
      {list.length > 0 && !list.some(([, q]) => normalize(q.title).includes(normalize(search))) && (
        <p>Sin coincidencias</p>
      )}
    </>
  )
}

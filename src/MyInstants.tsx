import { useEffect, useRef, useState } from 'react'
import { ExternalLink, Pencil, Trash2, X } from 'lucide-react'
import { instantSlug, instantURL, type Instant } from './instants'

export type Editor = { mode: 'add' } | { mode: 'edit' | 'delete'; item: Instant }

export function InstantEditor({ editor, items, save, close }: {
  editor: Editor
  items: Instant[]
  save: (next: Instant[]) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const current = editor.mode === 'add' ? null : editor.item
  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    let next = items.filter((item) => item !== current)
    if (editor.mode !== 'delete') {
      const name = String(data.get('name') ?? '').trim()
      const slug = instantSlug(String(data.get('link') ?? ''))
      if (!slug) return setError('Pega el enlace completo de un sonido de Myinstants.')
      if (!name) return setError('Escribe un nombre para el botón.')
      if (next.some((item) => item.slug === slug)) return setError('Ya guardaste ese enlace.')
      if (next.some((item) => item.name.toLowerCase() === name.toLowerCase()))
        return setError('Ya usas ese nombre. Elige otro.')
      const pad = { name, slug }
      next = current ? items.map((item) => item === current ? pad : item) : [pad, ...items]
    }
    try {
      save(next)
    } catch {
      setError('No se pudo guardar. Revisa el almacenamiento del navegador.')
    }
  }

  return (
    <dialog ref={dialog} className="modal instant-editor" onCancel={close} aria-labelledby="effect-title">
      <button className="close" aria-label="Cerrar" onClick={close}><X /></button>
      <h2 id="effect-title">
        {editor.mode === 'delete' ? '¿Eliminar «' + editor.item.name + '»?' :
          current ? 'Editar sonido' : 'Nuevo sonido'}
      </h2>
      <form onSubmit={submit}>
        {editor.mode !== 'delete' && (
          <>
            <label>
              Enlace de Myinstants
              <input name="link" type="url" required autoCapitalize="none" spellCheck={false}
                defaultValue={current ? instantURL(current.slug) : ''}
                placeholder="https://www.myinstants.com/…" />
            </label>
            <label>
              Nombre del botón
              <input name="name" required maxLength={32} placeholder="Ej. ¡Qué sorpresa!"
                defaultValue={current?.name} />
            </label>
            <p>Se guarda en este navegador para tu cuenta y se escucha solo aquí.</p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className={editor.mode === 'delete' ? 'red' : 'gold'} type="submit">
          {editor.mode === 'delete' ? 'Confirmar eliminación' : 'Guardar sonido'}
        </button>
        <button type="button" onClick={close}>Cancelar</button>
      </form>
    </dialog>
  )
}

export function InstantPads({ items, edit }: {
  items: Instant[]
  edit: (editor: Editor) => void
}) {
  return (
    <section>
      <h2>Myinstants</h2>
      <p>Toca el botón de Myinstants para escucharlo solo aquí. Cada enlace se guarda en este navegador.</p>
      <div className="instant-list">
        {items.map((item) => (
          <article key={item.slug}>
            <h3>{item.name}</h3>
            <iframe
              title={'Myinstants · ' + item.name}
              src={instantURL(item.slug) + 'embed/'}
              width="110"
              height="200"
              loading="lazy"
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            />
            <div>
              <a href={instantURL(item.slug)} target="_blank" rel="noopener noreferrer"
                aria-label={'Abrir ' + item.name + ' en Myinstants'}><ExternalLink /></a>
              <button aria-label={'Editar ' + item.name} onClick={() => edit({ mode: 'edit', item })}><Pencil /></button>
              <button aria-label={'Eliminar ' + item.name} onClick={() => edit({ mode: 'delete', item })}><Trash2 /></button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

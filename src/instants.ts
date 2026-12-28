export type Instant = { slug: string; name: string }

// Solo se conserva el identificador del botón. El enlace compartido puede incluir idioma y seguimiento.
export function instantSlug(link: string) {
  try {
    const url = new URL(link.trim())
    if (
      url.protocol !== 'https:' ||
      !['www.myinstants.com', 'myinstants.com'].includes(url.host) ||
      url.username || url.password
    ) return null
    return url.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?instant\/([a-zA-Z0-9_-]{1,200})(?:\/embed)?\/?$/)?.[1] ?? null
  } catch {
    return null
  }
}

export const instantURL = (slug: string) => 'https://www.myinstants.com/instant/' + slug + '/'

export function readInstants(key: string): Instant[] {
  const saved = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(saved)) throw new Error('Lista inválida')
  return saved.filter((item) =>
    typeof item?.name === 'string' && item.name.trim() && item.name.length <= 32 &&
    typeof item.slug === 'string' && instantSlug(instantURL(item.slug)) === item.slug,
  )
}

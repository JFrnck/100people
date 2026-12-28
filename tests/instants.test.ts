import test from 'node:test'
import assert from 'node:assert/strict'
import { instantSlug, instantURL } from '../src/instants.ts'

test('Myinstants acepta el enlace de compartir y conserva solo el botón oficial', () => {
  for (const link of [
    'https://www.myinstants.com/en/instant/anime-wow/?utm_source=copy&utm_medium=share',
    'https://myinstants.com/es/instant/anime-wow/',
    'https://www.myinstants.com/instant/anime-wow/embed/',
  ]) {
    const slug = instantSlug(link)
    assert.equal(slug, 'anime-wow')
    assert.equal(instantURL(slug!) + 'embed/', 'https://www.myinstants.com/instant/anime-wow/embed/')
  }
})

test('Myinstants descarta otros sitios, páginas genéricas y enlaces a archivos', () => {
  for (const input of [
    'https://myinstants.com.example.org/instant/gato/',
    'https://myinstants.com@example.org/instant/gato/',
    'javascript:alert(1)',
    'https://www.myinstants.com/en/',
    'https://www.myinstants.com/instant/a%2Fb/',
    'https://www.myinstants.com/media/sounds/gato.mp3',
    'https://myinstants.com/instant/gato/vista/',
  ]) assert.equal(instantSlug(input), null)
})

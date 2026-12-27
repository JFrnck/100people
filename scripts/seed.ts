import { reduce, type Question } from '../src/game.ts'
import { randomUUID } from 'node:crypto'

const examples = [
  [
    '¿Qué no puede faltar en una fiesta de Año Nuevo?',
    'Música',
    'Comida',
    'Bebidas',
    'Uvas',
    'Fuegos artificiales',
  ],
  [
    '¿Qué suele hacer la familia justo después de las doce?',
    'Abrazarse',
    'Brindar',
    'Llamar a alguien',
    'Tomarse fotos',
    'Bailar',
  ],
  [
    '¿Qué se pierde con frecuencia en la sala?',
    'Control remoto',
    'Llaves',
    'Celular',
    'Monedas',
    'Gafas',
  ],
  [
    '¿Qué lleva la gente a un día de playa?',
    'Toalla',
    'Protector solar',
    'Sombrilla',
    'Agua',
    'Pelota',
  ],
  [
    '¿Qué se acaba primero en una reunión familiar?',
    'Hielo',
    'Refrescos',
    'Postre',
    'Servilletas',
    'Sillas libres',
  ],
  [
    '¿Qué propósito suele durar solo hasta febrero?',
    'Hacer ejercicio',
    'Ahorrar',
    'Comer mejor',
    'Madrugar',
    'Leer más',
  ],
  [
    '¿Qué se escucha en casa antes de salir de viaje?',
    '¿Llevas las llaves?',
    '¡Vamos tarde!',
    '¿Está todo apagado?',
    '¿Y mi maleta?',
    '¡Tengo hambre!',
  ],
  [
    '¿Qué se le añade a un chocolate caliente?',
    'Leche',
    'Canela',
    'Azúcar',
    'Malvaviscos',
    'Vainilla',
  ],
  [
    '¿Qué puede arruinar una foto familiar?',
    'Ojos cerrados',
    'Una mueca',
    'Poca luz',
    'Alguien que falta',
    'Un dedo en la cámara',
  ],
  [
    '¿Dónde se esconde un regalo en casa?',
    'En el armario',
    'Debajo de la cama',
    'En una maleta',
    'En el garaje',
    'En la despensa',
  ],
]
const room = process.argv[2] ?? 'familia'
if (!/^[a-zA-Z0-9_-]{1,80}$/.test(room)) throw Error('Sala inválida')
const url = process.env.BANK_URL
async function request(url: string, method: string, data?: unknown, token?: string) {
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw Error('Error de carga ' + res.status)
  return res.json()
}

let base = 'http://127.0.0.1:9011',
  query = '?ns=demo-ronda-default-rtdb',
  token: string | undefined = 'owner'
if (url) {
  if (!url.startsWith('https://') || !process.env.ID_TOKEN)
    throw Error('Falta URL HTTPS o ID_TOKEN del presentador')
  base = url.replace(/\/$/, '')
  query = '?auth=' + encodeURIComponent(process.env.ID_TOKEN)
  token = undefined
} else {
  const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'
  for (const name of ['mando', 'invitado']) {
    const user = { email: name + '@ronda.test', password: 'ronda-local' }
    const account = await request(auth + 'signInWithPassword?key=demo', 'POST', user).catch(() =>
      request(auth + 'signUp?key=demo', 'POST', user),
    )
    if (name === 'mando')
      await request(
        base + '/roles/' + room + '/' + account.localId + '.json' + query,
        'PUT',
        true,
        token,
      )
  }
}
const bank = base + '/bancos/' + room + '.json' + query
const current = await request(bank, 'GET', undefined, token)
const order = Math.max(0, ...Object.values(current ?? {}).map((q) => (q as Question).order))
const data: Record<string, Question> = {}
examples.forEach(([title, ...texts], i) => {
  const key = 'ejemplo' + (i + 1)
  if (!current?.[key])
    data[key] = {
      title,
      answers: texts.map((text, j) => ({ text, points: [35, 25, 20, 12, 8][j] })),
      order: order + i + 1,
    }
})
if (Object.keys(data).length) await request(bank, 'PATCH', data, token)
if (!url) {
  const game = base + '/partidas/' + room + '.json' + query
  if (!(await request(game, 'GET', undefined, token))) {
    const question = current?.ejemplo1 ?? data.ejemplo1
    await request(
      game,
      'PUT',
      reduce(null, {
        expected: '',
        rev: 0,
        id: randomUUID(),
        action: { type: 'start', fresh: true, key: 'ejemplo1', question },
      }),
      token,
    )
  }
}
console.log('Banco listo en /control/' + room)

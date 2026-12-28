import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

const room = 'test' + Date.now()
execFileSync(process.execPath, ['--experimental-strip-types', 'scripts/seed.ts', room])
const db = 'http://127.0.0.1:9011/'
const ns = '?ns=demo-ronda-default-rtdb'
const path = 'partidas/' + room
const web = 'http://127.0.0.1:5173/'
const secret = 'BandaPrivada' + room
async function store(key, body) {
  const res = await fetch(db + key + '.json' + ns, {
    method: body ? 'PUT' : 'GET',
    headers: { Authorization: 'Bearer owner' },
    body: JSON.stringify(body),
  })
  assert.ok(res.ok)
  return res.json()
}
const state = await store(path)
state.privado.question.answers[0] = { text: secret, points: 97 }
await store(path, state)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const mobile = await browser.newPage({ viewport: { width: 375, height: 667 } })
  mobile.setDefaultTimeout(8000)
  await mobile.goto(web)
  assert.equal(await mobile.locator('.welcome a').count(), 2)
  await mobile.getByText('Abrir tablero TV').click()
  await mobile.getByText('Entrar con sonido').waitFor()
  assert.equal(mobile.url(), web + 'tv/familia')
  await mobile.goBack()
  await mobile.getByText('Entrar al mando').click()
  await mobile.waitForURL(web + 'control/familia')
  assert.equal(await mobile.locator('#room').count(), 0)
  await mobile.goto(web + 'control')
  assert.equal(await mobile.locator('input').count(), 0)
  await mobile.getByText('Unirse a familia').click()
  await mobile.waitForURL(web + 'control/familia')
  await mobile.goto(web + 'control/' + room)
  await mobile.locator('.answer').last().waitFor()
  await mobile.getByLabel('Ajustes').click()
  assert.equal(await mobile.getByText('Código de sala').count(), 0)
  await mobile.getByText('Cómo jugar').click()
  await mobile.getByText('Volver al mando').click()
  await mobile.getByLabel('Sonidos').click()
  await mobile.getByRole('heading', { name: 'Sonidos' }).waitFor()
  assert.equal(await mobile.locator('.pads button').count(), 18)
  assert(await mobile.evaluate(() => document.body.scrollWidth <= innerWidth))
  await mobile.getByText('Probar aquí').click()
  await mobile.getByRole('button', { name: 'Gato', exact: true }).click()
  await mobile.waitForFunction(() => document.querySelector('audio')?.currentTime > 0)
  assert.equal(await store('sonidos/' + room), null)
  await mobile.getByRole('button', { name: 'Detener', exact: true }).click()
  assert(await mobile.locator('audio').evaluate((el) => el.paused))
  await mobile.route('https://www.myinstants.com/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<button>Probar</button>' }),
  )
  await mobile.getByRole('button', { name: 'Nuevo sonido' }).click()
  const editor = mobile.getByRole('dialog')
  const link = editor.getByLabel('Enlace de Myinstants')
  await link.fill('https://example.org/instant/risas/')
  await editor.getByLabel('Nombre del botón').fill('¡Qué sorpresa!')
  await editor.getByText('Guardar sonido').click()
  await editor.getByRole('alert').waitFor()
  await link.fill('https://www.myinstants.com/en/instant/anime-wow/?utm_source=copy&utm_medium=share')
  await editor.getByText('Guardar sonido').click()
  const embedded = mobile.getByTitle('Myinstants · ¡Qué sorpresa!')
  await embedded.waitFor()
  assert.equal(await embedded.getAttribute('src'), 'https://www.myinstants.com/instant/anime-wow/embed/')
  assert(await mobile.evaluate(() => document.body.scrollWidth <= innerWidth))
  await mobile.reload()
  await mobile.getByText('Mis sonidos', { exact: true }).click()
  await mobile.getByLabel('Editar ¡Qué sorpresa!').click()
  await editor.getByLabel('Nombre del botón').fill('Guau')
  await editor.getByText('Guardar sonido').click()
  await mobile.getByLabel('Eliminar Guau').click()
  await editor.getByText('Confirmar eliminación').click()
  assert.equal(await mobile.locator('iframe').count(), 0)
  assert.equal(await store('sonidos/' + room), null)
  await mobile.getByRole('link', { name: 'Mando', exact: true }).click()
  await mobile.waitForURL(web + 'control/' + room)
  await mobile.close()
  console.log('Entrada a familia sin código en móvil verificada')
  const a = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const b = await browser.newPage({ viewport: { width: 375, height: 667 } })
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const traffic = []
  tv.on('websocket', (ws) => ws.on('framereceived', (f) => traffic.push(String(f.payload))))
  tv.on('response', async (res) => {
    if (['document', 'script', 'xhr', 'fetch'].includes(res.request().resourceType()))
      traffic.push(await res.text().catch(() => ''))
  })
  await tv.addInitScript(() => {
    window.sounds = 0
    window.counts = []
    const play = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when, offset) {
      window.counts.push({ duration: this.buffer.duration, offset, stopped: false })
      const count = window.counts.at(-1)
      this.onended = () => (count.stopped = true)
      return play.call(this, when, offset)
    }
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...args) {
      window.sounds++
      return start.apply(this, args)
    }
  })
  for (const page of [a, b, tv]) {
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => console.error(e.message))
  }
  await Promise.all([
    a.goto(web + 'control/' + room),
    b.goto(web + 'control/' + room),
    tv.goto(web + 'tv/' + room),
  ])
  await tv.getByText('Entrar con sonido').click()
  await tv.waitForFunction(() => document.querySelector('video')?.currentTime > 0.1)
  assert.equal(await tv.locator('video').evaluate((v) => v.muted), false)
  await tv.getByText('Saltar presentación').click()
  const silentTV = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await silentTV.goto(web + 'tv/' + room)
  await silentTV.getByText('Entrar en silencio').click()
  await silentTV.waitForFunction(() => document.querySelector('video')?.currentTime > 0.05)
  assert(await silentTV.locator('video').evaluate((v) => v.muted))
  await silentTV.locator('.screen').waitFor({ timeout: 18000 })
  const panel = await browser.newPage({ viewport: { width: 390, height: 844 } })
  panel.setDefaultTimeout(6000)
  await panel.goto(web + 'control/' + room + '/sounds')
  const original = await store(path)
  await panel.getByRole('button', { name: 'Lluvia', exact: true }).click()
  await tv.waitForFunction(() => window.counts.some((c) => c.duration > 4 && c.duration < 5))
  await panel.getByRole('button', { name: 'Detener', exact: true }).click()
  await tv.waitForFunction(() => window.counts[0].stopped)
  assert.deepEqual(await store(path), original)
  await tv.evaluate(() => { window.counts = [] })
  await panel.close()
  await silentTV.close()
  const row = (n) =>
    tv
      .locator('.screen section>div')
      .nth(n - 1)
      .locator('strong')
  const toggle = (n) =>
    a
      .locator('.answer button')
      .nth(n - 1)
      .click()
  await tv
    .locator('.screen h1')
    .getByText(/Año Nuevo/)
    .waitFor()
  await a.getByText(secret).waitFor()
  await b.getByText(secret).waitFor()
  assert(await a.locator('.award').first().isDisabled())
  await toggle(5)
  await row(5).waitFor()
  await a.getByLabel('Dar 8 puntos a Equipo 2').click()
  const scores = tv.locator('.totals strong')
  await scores.nth(1).getByText('8', { exact: true }).waitFor()
  await b.locator('.award:disabled').first().waitFor()
  await b.getByText('Deshacer +8').click()
  await a.locator('.award:enabled').first().waitFor()
  assert.deepEqual(await scores.allTextContents(), ['0', '0'])
  // El botón del equipo cubre el marcador, con excepción de los ajustes manuales.
  const marker = await a.locator('.team .counter strong').first().boundingBox()
  await a.mouse.click(marker.x + marker.width / 2, marker.y + marker.height / 2)
  await tv.waitForFunction(() => document.querySelector('.totals strong').innerText === '8')
  await a.getByText('Deshacer +8').click()
  await tv.waitForFunction(() => document.querySelector('.totals strong').innerText === '0')
  await toggle(5)
  await row(5).waitFor({ state: 'detached' })
  for (const n of [5, 2, 4]) {
    await toggle(n)
    await row(n).waitFor()
  }
  await toggle(2)
  await row(2).waitFor({ state: 'detached' })
  assert.deepEqual(Object.keys((await store(path)).publico.rows).sort(), ['r4', 'r5'])
  assert(traffic.some((t) => t.includes('Fuegos artificiales')))
  assert(!traffic.some((t) => t.includes(secret) || t.includes('"points":97')))
  console.log('5 → 2 → 4, ocultar 2 y tráfico verificados')
  const login = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'invitado@ronda.test',
        password: 'ronda-local',
        returnSecureToken: true,
      }),
    },
  )
  const guest = await login.json()
  assert(guest.idToken)
  for (const token of ['', guest.idToken]) {
    const cue = await fetch(db + 'sonidos/' + room + '.json' + ns + (token ? '&auth=' + token : ''), {
      method: 'PUT',
      body: JSON.stringify({ clip: 'risas', at: { '.sv': 'timestamp' } }),
    })
    assert([401, 403].includes(cue.status))
    for (const key of [
      'partidas',
      path,
      path + '/privado',
      'bancos/' + room,
      'roles/' + room,
      path + '/publico',
    ]) {
      const res = await fetch(
        db + key + '.json' + ns + (token ? '&auth=' + token : ''),
        key.endsWith('publico') ? { method: 'PUT', body: 'null' } : {},
      )
      assert([401, 403].includes(res.status), key + ' ' + res.status)
    }
  }
  const presenter = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'mando@ronda.test',
        password: 'ronda-local',
        returnSecureToken: true,
      }),
    },
  )
  const { idToken } = await presenter.json()
  assert(idToken)
  for (const [child, value] of [
    ['strikes', [3, 0]],
    ['strikes', [0, 3]],
    ['strikes', [1]],
    ['strikes', [0, 1, 0]],
    ['names', ['A', 'B', 'C']],
    ['names', ['', 'B']],
    ['timerEnd', Date.now() + 60000],
  ]) {
    const res = await fetch(db + path + '/publico/' + child + '.json' + ns + '&auth=' + idToken, {
      method: 'PUT',
      body: JSON.stringify(value),
    })
    assert([401, 403].includes(res.status), 'Reglas del tablero: ' + child)
  }
  async function add(page, n) {
    await page.getByLabel('Sumar a Equipo 1').click()
    await page.getByLabel('Cantidad').fill(String(n))
    await page.getByText('Aplicar').click()
  }
  await Promise.all([add(a, 20), add(b, 15)])
  await tv.locator('.totals strong').getByText('35', { exact: true }).waitFor()
  console.log('Permisos y concurrencia correctos')
  await a.getByLabel('Ajustes').click()
  await a.getByText('Nombres de equipos').click()
  await a.locator('dialog').getByLabel('Equipo 1', { exact: true }).fill('Los primos')
  await a.locator('dialog').getByLabel('Equipo 2', { exact: true }).fill('Las tías')
  await a.getByText('Guardar nombres').click()
  await tv.getByText('Las tías', { exact: true }).waitFor()
  await b.locator('.team-name').first().getByText('Los primos').waitFor()
  const strikes = a.locator('.strike-add')
  for (const i of [0, 1, 0, 1]) {
    await strikes.nth(i).click()
    await tv.locator('.flash svg').last().waitFor()
  }
  await tv.locator('.strikes .hit').nth(3).waitFor()
  await tv.locator('.flash svg').nth(1).waitFor()
  assert(await strikes.first().isDisabled())
  assert(await strikes.last().isDisabled())
  await a.getByLabel('Quitar X de Los primos').click()
  await tv.locator('.flash').waitFor({ state: 'detached' })
  await tv.locator('.t0 .strikes .hit').nth(1).waitFor({ state: 'detached' })
  assert.equal(await tv.locator('.t1 .strikes .hit').count(), 2)
  await strikes.first().click()
  await tv.locator('.t0 .strikes .hit').nth(1).waitFor()
  await a.getByText('Iniciar 15 s').click()
  const clock = tv.getByRole('timer')
  await clock.waitFor()
  assert([14, 15].includes(Number(await clock.innerText())))
  assert(
    await tv.locator('.countdown').evaluate((el) => {
      const ring = el.querySelector('svg').getBoundingClientRect()
      return el.clientWidth === innerWidth && el.clientHeight === innerHeight &&
        ring.width === ring.height && ring.height > Math.min(innerWidth, innerHeight) * 0.9
    }),
  )
  await tv.waitForFunction(() => window.counts.length === 1)
  assert(Math.abs((await tv.evaluate(() => window.counts[0].duration)) - 16) < 0.1)
  await b.getByText(/Detener ·/).click()
  await clock.waitFor({ state: 'detached' })
  await tv.waitForFunction(() => window.counts[0].stopped)
  await a.getByText('Iniciar 15 s').click()
  await clock.waitFor()
  await clock.getByText('14', { exact: true }).waitFor()
  await tv.reload()
  await tv.getByText('Haz clic para activar el sonido').click()
  await clock.waitFor()
  assert(Number(await clock.innerText()) < 15)
  await tv.waitForFunction(() => window.counts[0]?.offset >= 0.9)
  await tv.locator('.countdown.urgent').waitFor({ timeout: 12000 })
  assert.equal(await tv.evaluate(() => window.counts.length), 1)
  await tv.getByText('¡Tiempo!').waitFor({ timeout: 18000 })
  // El audio debe continuar tras el último número hasta completar «¡Tiempo!».
  await tv.waitForTimeout(300)
  assert.equal(await tv.evaluate(() => window.counts[0].stopped), false)
  await tv.waitForFunction(() => window.counts[0].stopped, null, { timeout: 1500 })
  await tv.getByText('¡Tiempo!').waitFor({ state: 'detached' })
  console.log('Presentación, nombres, X acumuladas y reloj verificados')
  await tv.context().setOffline(true)
  await tv.getByText('Reconectando…').waitFor({ timeout: 30000 })
  const before = await tv.evaluate(() => window.sounds)
  await toggle(3)
  await a.locator('.visible').nth(2).waitFor()
  await tv.context().setOffline(false)
  await row(3).waitFor({ timeout: 30000 })
  assert.equal(await tv.evaluate(() => window.sounds), before)
  await a.getByText('Revelar todas').first().click()
  await a.getByText('Confirmar').click()
  await row(1).waitFor()
  assert.equal(await tv.evaluate(() => window.sounds), before + 1)
  await Promise.all([a.reload(), tv.reload()])
  await row(1).waitFor()
  await a.locator('.visible').nth(4).waitFor()
  const times = []
  for (let i = 0; i < 20; i++) {
    await toggle(1)
    await row(1).waitFor({ state: 'detached' })
    const start = performance.now()
    await toggle(1)
    await row(1).waitFor()
    times.push(Math.round(performance.now() - start))
  }
  console.log('20 métricas locales (ms)', times)
  for (const page of [a, b, tv]) {
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  await tv.screenshot({ path: '/private/tmp/ronda-screen.png' })
  await tv.setViewportSize({ width: 1920, height: 1080 })
  assert(await tv.evaluate(() => document.documentElement.scrollHeight === innerHeight))
  await a.context().setOffline(true)
  await a.getByText('Reconectando…').waitFor({ timeout: 30000 })
  assert(await a.locator('.answer button').first().isDisabled())
  await b.locator('.answer button').first().click()
  await row(1).waitFor({ state: 'detached' })
  await a.context().setOffline(false)
  await a.locator('.answer button:enabled').first().waitFor({ timeout: 30000 })
  assert.equal(await a.locator('.visible').count(), 4)
  const active = await store(path)
  await store('bancos/' + room + '/ejemplo1/title', 'Otro título')
  await a.getByLabel('Ajustes').click()
  await a.getByText('Reiniciar ronda').click()
  await a.getByText('Confirmar').click()
  await row(5).waitFor({ state: 'detached' })
  const reset = (await store(path)).publico
  assert.equal(reset.title, active.publico.title)
  assert.equal(reset.scores[0], 35)
  assert.deepEqual(reset.strikes, [0, 0])
  assert.deepEqual(reset.names, ['Los primos', 'Las tías'])
  await a.getByLabel('Ajustes').click()
  await a.getByText('Nueva partida').click()
  await a.getByText('Confirmar').click()
  await tv.locator('.totals strong').first().getByText('0', { exact: true }).waitFor()
  console.log('Reconexión, copia privada y reinicios verificados')
} finally {
  await browser.close()
}

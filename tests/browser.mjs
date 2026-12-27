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
  await a.getByLabel('Dar 8 puntos al equipo 2').click()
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
  async function add(page, n) {
    await page.getByLabel('Sumar al equipo 1').click()
    await page.getByLabel('Cantidad').fill(String(n))
    await page.getByText('Aplicar').click()
  }
  await Promise.all([add(a, 20), add(b, 15)])
  await tv.locator('.totals strong').getByText('35', { exact: true }).waitFor()
  console.log('Permisos y concurrencia correctos')
  const strike = a.getByText('Añadir X')
  for (let i = 1; i <= 3; i++) {
    await strike.click()
    await tv
      .locator('.strikes .hit')
      .nth(i - 1)
      .waitFor()
  }
  assert(await strike.isDisabled())
  await a.locator('.answer button:enabled').first().waitFor()
  await a.getByLabel('Retirar X').click()
  await tv.locator('.flash').waitFor({ state: 'detached' })
  await strike.click()
  await tv.locator('.strikes .hit').nth(2).waitFor()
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
  assert.equal(reset.strikes, 0)
  await a.getByLabel('Ajustes').click()
  await a.getByText('Nueva partida').click()
  await a.getByText('Confirmar').click()
  await tv.locator('.totals strong').first().getByText('0', { exact: true }).waitFor()
  console.log('Reconexión, copia privada y reinicios verificados')
} finally {
  await browser.close()
}

import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  page.on('pageerror', (err) => console.error(err.message))
  page.on('console', (msg) => console.log(msg.text().slice(0, 170)))
  await page.goto('http://127.0.0.1:5173/control/familia')
  await page.locator('.answer').nth(4).waitFor()
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [1360, 860],
    [390, 844],
    [375, 667],
    [430, 932],
  ]) {
    await page.setViewportSize({ width, height })
    await page.screenshot({ path: '/private/tmp/r' + width + '.png' })
    const fits = await page.evaluate(() =>
      document.body.scrollWidth <= innerWidth &&
      document.querySelector('.helpers').getBoundingClientRect().bottom <=
        document.querySelector('footer').getBoundingClientRect().top
    )
    console.log(width, height, fits)
    if (!fits) throw Error('Controles fuera de pantalla')
  }
} finally {
  await browser.close()
}

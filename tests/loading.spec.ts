import { expect, test, type Page } from '@playwright/test'

const targets = {
  vite: 'http://localhost:5174/',
  preview: 'http://127.0.0.1:4173/',
}
const stylesheet = /\/(?:src\/style\.css|assets\/[^/?]+\.css)(?:\?|$)/
const mainModule = /\/(?:src\/main\.ts|assets\/main-[^/?]+\.js)(?:\?|$)/
const entryModule = /\/(?:src\/bootstrap\.ts|assets\/index-[^/?]+\.js)(?:\?|$)/

async function ready(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ready')
  await expect(page.locator('#startup')).toBeHidden()
  const canvas = page.locator('#world canvas')
  await expect(canvas).toBeVisible()
  expect(await canvas.evaluate((node: HTMLCanvasElement) => {
    const gl = node.getContext('webgl2')
    return !!gl && !gl.isContextLost() && node.width>0 && node.height>0
  })).toBe(true)
  return page.evaluate(() => Math.round(performance.getEntriesByName('food-empire:ready')[0].startTime))
}

for (const [mode, url] of Object.entries(targets)) {
  test.describe(mode, () => {
    test('cold navigation, ordinary reload, and a reload without HTTP cache', async ({ page, browserName, context }, info) => {
      const assets: Record<string, { status: number; type: string }> = {}
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('response', response => {
        const path = new URL(response.url()).pathname
        const kind = stylesheet.test(path) ? 'css' : mainModule.test(path) ? 'main' :
          entryModule.test(path) ? 'bootstrap' : path.endsWith('/donut.svg') ? 'svg' : ''
        if (kind) assets[kind] = { status: response.status(), type: response.headers()['content-type'] ?? '' }
      })
      await page.goto(url, { waitUntil:'domcontentloaded' })
      const cold = await ready(page)
      await page.locator('.brand img').evaluate((node: HTMLImageElement) => node.decode())
      const logo = await page.locator('.brand img').boundingBox()
      expect(logo!.width).toBeLessThanOrEqual(96)
      expect(logo!.height).toBeLessThanOrEqual(96)
      for (const kind of ['css','main','bootstrap','svg']) expect(assets[kind]?.status, kind).toBe(200)
      expect(assets.svg.type).toContain('image/svg+xml')
      expect(assets.bootstrap.type).toContain('javascript')
      expect(assets.main.type).toContain('javascript')
      expect(assets.css.type).toContain(mode==='preview' ? 'text/css' : 'javascript')

      await page.reload({ waitUntil:'domcontentloaded' })
      const reload = await ready(page)
      if (browserName === 'chromium') {
        const cdp = await context.newCDPSession(page)
        await cdp.send('Network.enable')
        await cdp.send('Network.setCacheDisabled', { cacheDisabled:true })
        await Promise.all([
          page.waitForNavigation({ waitUntil:'domcontentloaded' }),
          cdp.send('Page.reload', { ignoreCache:true }),
        ])
        await cdp.detach()
      } else {
        await page.route('**/*', route => route.continue({
          headers: { ...route.request().headers(), 'cache-control':'no-cache', pragma:'no-cache' },
        }))
        await page.reload({ waitUntil:'domcontentloaded' })
      }
      const bypassCache = await ready(page)
      const timings = { mode, browser: browserName, cold, reload, bypassCache }
      await info.attach('startup-ms', { body: JSON.stringify(timings), contentType:'application/json' })
      console.log('Startup ms', JSON.stringify(timings))
      expect(errors).toEqual([])
    })

    test('slow CSS shows the built-in loader, a CSS failure is visible, and retry recovers', async ({ page }) => {
      let unblock!: () => void
      const wait = new Promise<void>(resolve => { unblock=resolve })
      let fail = true
      await page.route(stylesheet, async route => {
        if (!fail) return route.continue()
        await wait
        return route.abort()
      })
      try {
        await page.goto(url, { waitUntil:'domcontentloaded' })
        await expect(page.locator('#startup')).toBeVisible()
        await expect(page.locator('#startup-progress')).toBeVisible()
        await expect(page.locator('#game')).toBeHidden()
        const logo = page.locator('#startup img')
        await logo.evaluate((node: HTMLImageElement) => node.decode())
        expect((await logo.boundingBox())!.width).toBeLessThanOrEqual(96)
        expect((await logo.boundingBox())!.height).toBeLessThanOrEqual(96)
        expect(await logo.evaluate((node: HTMLImageElement) => [node.naturalWidth,node.naturalHeight])).toEqual([96,96])
      } finally { unblock() }
      await expect(page.locator('html')).toHaveAttribute('data-boot-error','styles')
      await expect(page.locator('#startup-message')).toContainText('оформление')
      fail=false
      await page.getByRole('button', { name:'Запустить снова' }).click()
      await ready(page)
    })

    test('entry point failure still shows a retry button without external JavaScript', async ({ page }) => {
      let fail = true
      await page.route(entryModule, route => fail ? route.abort() : route.continue())
      await page.goto(url, { waitUntil:'domcontentloaded' })
      await expect(page.locator('html')).toHaveAttribute('data-boot-error','files')
      await expect(page.locator('#game')).toBeHidden()
      fail=false
      await page.getByRole('button', { name:'Запустить снова' }).click()
      await ready(page)
    })

    test('WebGL failure displays the cause without changing the saved game, then retry starts 3D', async ({ page }) => {
      await page.addInitScript(() => {
        const key = 'food-empire.v3'
        document.addEventListener('food-empire:ready', () => {
          document.documentElement.dataset.startingCoins = document.getElementById('coins')!.textContent!
        }, { once:true })
        if (sessionStorage.getItem('fail-webgl')) return
        sessionStorage.setItem('fail-webgl','yes')
        localStorage.setItem(key, JSON.stringify({ coins:27,levels:[3,0,0],orders:0,sold:0 }))
        const original = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function(type: string, ...args: unknown[]) {
          if (type==='webgl2') return null
          return Reflect.apply(original,this,[type,...args])
        } as typeof original
      })
      await page.goto(url)
      await expect(page.locator('html')).toHaveAttribute('data-boot-error','webgl')
      await expect(page.locator('#startup-message')).toContainText('WebGL 2')
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('food-empire.v3')!))).toEqual({
        coins:27,levels:[3,0,0],orders:0,sold:0,
      })
      await page.getByRole('button', { name:'Запустить снова' }).click()
      await ready(page)
      await expect(page.locator('html')).toHaveAttribute('data-starting-coins','27')
    })
  })
}

test('a stalled Vite download times out independently of the bundled app', async ({ page }) => {
  let release!: () => void
  const suspend = new Promise<void>(resolve => { release=resolve })
  await page.clock.install()
  await page.route(mainModule, async route => {
    await suspend
    await route.abort()
  })
  try {
    await page.goto(targets.vite, { waitUntil:'domcontentloaded' })
    await expect(page.locator('#startup-progress')).toBeVisible()
    await page.clock.fastForward(21_000)
    await expect(page.locator('html')).toHaveAttribute('data-boot-error','timeout')
    await expect(page.getByRole('button', { name:'Запустить снова' })).toBeVisible()
  } finally { release() }
})

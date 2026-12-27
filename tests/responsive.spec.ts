import { expect, test, type Page } from '@playwright/test'

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    document.documentElement.style.scrollBehavior = 'auto'
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
}

async function fitsViewport(page: Page) {
  const result = await page.evaluate(() => {
    const client = document.documentElement.clientWidth
    return {
      client,
      scroll: document.documentElement.scrollWidth,
      overflowing: [...document.querySelectorAll('main *')].filter(element => {
        const box = element.getBoundingClientRect()
        return box.right > client + 1 && !element.closest('.gallery-track')
      }).slice(0, 8).map(element => ({ tag: element.tagName, class: element.className })),
    }
  })
  expect(result.scroll, JSON.stringify(result)).toBeLessThanOrEqual(result.client + 1)
}

test.beforeEach(async ({ page }) => {
  await page.route('https://api.country.is/', route => route.fulfill({ json: { country: 'US' } }))
})

test.describe('mobile pages', () => {
  test.use({ isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
  for (const width of [320, 360, 390, 414, 430]) {
    for (const path of ['', 'download/', 'download/history/', 'changelog/', 'privacy/']) {
      test(`${width}px ${path || 'home'} fits the viewport`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 })
        await page.goto(path || './')
        await settle(page)
        await fitsViewport(page)
        if (!path) {
          const button = await page.locator('.hero .btn-primary').evaluate(element => ({
            height: element.getBoundingClientRect().height,
            width: element.clientWidth,
            content: element.scrollWidth,
          }))
          expect(button.height).toBeGreaterThanOrEqual(44)
          expect(button.height).toBeLessThanOrEqual(56)
          expect(button.content).toBeLessThanOrEqual(button.width + 1)
        }
      })
    }
  }

  for (const path of ['zh/', 'zh/download/', 'zh/download/history/', 'zh/changelog/', 'zh/privacy/']) {
    test(`320px ${path} fits the viewport`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 844 })
      await page.goto(path)
      await settle(page)
      await fitsViewport(page)
    })
  }

  for (const language of ['zh-hant', 'es', 'fr', 'pt', 'de', 'ja']) {
    for (const route of ['', 'download/', 'download/history/', 'changelog/', 'privacy/']) {
      test(`320px ${language}/${route} fits the viewport`, async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 844 })
        await page.goto(`${language}/${route}`)
        await settle(page)
        await fitsViewport(page)
      })
    }
  }

  for (const width of [320, 390]) {
    for (const reducedMotion of ['reduce', 'no-preference'] as const) {
      test(`home scroll ${width}px ${reducedMotion}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 })
        await page.emulateMedia({ reducedMotion })
        await page.goto('./')
        await settle(page)
        const offsets = await page.evaluate(() => {
          const screens = document.querySelector('#screens') as HTMLElement
          return [0, screens.offsetTop, screens.offsetTop + innerHeight,
            screens.offsetTop + screens.offsetHeight - innerHeight, document.documentElement.scrollHeight]
        })
        for (const top of offsets) {
          await page.evaluate(top => scrollTo(0, top), top)
          await settle(page)
          await fitsViewport(page)
        }
      })
    }
  }

  for (const [localePath, expectedPlan] of [
    ['zh/download/', '阿里云百炼 · Coding Plan'],
    ['de/download/', 'Alibaba Bailian · Coding Plan'],
  ] as const) {
    test(`320px ${localePath} AI setup guide switches tabs, expands all cards, supports keyboard & reduced-motion`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 844 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(localePath)
      await settle(page)

      // Expand every Standard provider card and confirm zero overflow
      await page.locator('#ai-panel-standard details:not([open]) summary').evaluateAll(els =>
        els.forEach(el => (el as HTMLElement).click()),
      )
      await settle(page)
      await expect(page.locator('#ai-panel-standard .wk-svg').first()).toBeVisible()
      await fitsViewport(page)

      // Switch to Agent / Token Plan tab via keyboard arrow navigation on focused radio
      await page.locator('#ai-tab-standard').focus()
      await page.keyboard.press('ArrowRight')
      await settle(page)
      await expect(page.locator('#ai-panel-standard')).toBeHidden()
      await expect(page.locator('#ai-panel-plan')).toBeVisible()

      // Expand every Token Plan card and verify animated SVG, content, and zero 320px overflow
      await page.locator('#ai-panel-plan details:not([open]) summary').evaluateAll(els =>
        els.forEach(el => (el as HTMLElement).click()),
      )
      await settle(page)
      await expect(page.locator('#ai-panel-plan .wk-svg').first()).toBeVisible()
      await expect(page.locator('#ai-panel-plan')).toContainText(expectedPlan)
      await expect(page.locator('#ai-panel-plan')).toContainText('sk-sp-')
      await fitsViewport(page)
    })
  }
})

test.describe('desktop pages', () => {
  test.use({ viewport: { width: 1440, height: 1000 } })
  for (const path of ['', 'download/']) test(path || 'home', async ({ page }) => {
    await page.goto(path || './')
    await settle(page)
    await fitsViewport(page)
  })

  test('latest.json update manifest is served with valid schema and 8-locale summaries/notes', async ({ request }) => {
    const response = await request.get('latest.json')
    expect(response.status()).toBe(200)
    const manifest = await response.json()
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+(?:-r\d+)?$/)
    expect(manifest.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(manifest.size).toBeGreaterThan(1024)
    expect(manifest.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(manifest.apkUrl).toBe(`https://github.com/nix18/wardrobe-website/releases/download/v${manifest.version}/wardrobe-${manifest.version}.apk`)
    expect(manifest.releaseUrl).toBe(`https://github.com/nix18/wardrobe-website/releases/tag/v${manifest.version}`)
    for (const lang of ['en', 'zh', 'zh-hant', 'fr', 'pt', 'es', 'de', 'ja']) {
      expect(manifest.summaries[lang], `summaries.${lang}`).toBeTruthy()
      expect(manifest.notes[lang], `notes.${lang}`).toBeTruthy()
    }
  })

  for (const [width, height] of [
    [1536, 720],
    [1366, 660],
    [1280, 540],
    [1440, 900],
    [390, 844],
  ] as const) {
    test(`screens section heading is never clipped or covered at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('zh/')
      await settle(page)
      // Scroll directly to the #screens section (and mid-scroll when sticky horizontal gallery is active)
      const checkHeading = async (scrollFraction: number) => {
        const metrics = await page.evaluate(async (fraction) => {
          const section = document.querySelector('#screens') as HTMLElement
          const sticky = section.querySelector('.hs-sticky') as HTMLElement
          const header = document.querySelector('.site-header') as HTMLElement
          const eyebrow = section.querySelector('.eyebrow') as HTMLElement
          const heading = section.querySelector('h2') as HTMLElement
          const hsOn = section.classList.contains('hs-on')
          const headerBottom = header.getBoundingClientRect().bottom
          const targetTop = hsOn
            ? section.offsetTop + Math.max(0, (section.offsetHeight - sticky.offsetHeight) * fraction)
            : section.offsetTop - headerBottom - 8
          window.scrollTo(0, targetTop)
          await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())))
          const stickyBox = sticky.getBoundingClientRect()
          const eyebrowBox = eyebrow.getBoundingClientRect()
          const headingBox = heading.getBoundingClientRect()
          return {
            hsOn,
            headerBottom,
            stickyTop: stickyBox.top,
            stickyBottom: stickyBox.bottom,
            eyebrowTop: eyebrowBox.top,
            headingTop: headingBox.top,
            headingBottom: headingBox.bottom,
            headingText: heading.textContent?.trim(),
          }
        }, scrollFraction)
        expect(metrics.headingText).toBe('温柔水彩留白，让你的漂亮衣服做主角')
        // Eyebrow and H2 must never be clipped above .hs-sticky or hidden behind the 72px sticky .site-header
        expect(metrics.eyebrowTop, JSON.stringify(metrics)).toBeGreaterThanOrEqual(metrics.headerBottom - 0.5)
        expect(metrics.eyebrowTop, JSON.stringify(metrics)).toBeGreaterThanOrEqual(metrics.stickyTop - 0.5)
        expect(metrics.headingTop, JSON.stringify(metrics)).toBeGreaterThanOrEqual(metrics.headerBottom + 20)
        expect(metrics.headingBottom, JSON.stringify(metrics)).toBeLessThanOrEqual(height)
      }
      await checkHeading(0.05)
      await checkHeading(0.5)
      await fitsViewport(page)
    })
  }
})

// Captures the laboratory at several viewport sizes for visual review.
// Usage: node scripts/screenshots.mjs [baseURL] [outDir]
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const base = process.argv[2] ?? 'http://localhost:5183'
const out = process.argv[3] ?? 'screenshots'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch()
const shot = async (name, width, height, prepare, query = '?animate=0#/bench') => {
  const page = await browser.newPage({ viewport: { width, height } })
  await page.goto(base + '/' + query)
  await page.waitForSelector('[data-testid="workspace-svg"], [data-testid="flow-view"]')
  if (prepare) await prepare(page)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/${name}.png` })
  await page.close()
}
const steps = (n) => async (page) => {
  for (let i = 0; i < n; i++) { await page.getByTestId('btn-clock-step').click(); await page.waitForTimeout(300) }
}

await shot('diagram-1440', 1440, 900, undefined, '?animate=0')
await shot('diagram-1440-moving', 1440, 900, async (p) => {
  for (let i = 0; i < 4; i++) { await p.getByTestId('btn-primary').click(); await p.waitForTimeout(100) }
  await p.waitForTimeout(700)
}, '?animate=1')
await shot('diagram-1280', 1280, 720, undefined, '?animate=0')
await shot('breadboard-1440', 1440, 900, undefined, '?animate=0#/breadboard')
await shot('exercise-1440', 1440, 900, undefined, '?animate=0#/exercises/load-a')
await shot('lab-1440-initial', 1440, 900)
await shot('lab-1440-moving', 1440, 900, async (p) => {
  for (let i = 0; i < 3; i++) { await p.getByTestId('btn-clock-step').click(); await p.waitForTimeout(1500) }
  await p.getByTestId('btn-clock-step').click(); await p.waitForTimeout(350)
}, '?animate=1#/bench')
await shot('lab-1440-t3', 1440, 900, steps(3))
await shot('lab-1920-add', 1920, 1080, steps(9))
await shot('lab-1280', 1280, 720, steps(3))
await shot('lab-1440-schematic', 1440, 900, async (p) => { await steps(3)(p); await p.getByTestId('view-schematic').click() })
await shot('lab-1440-contention', 1440, 900, async (p) => {
  await p.getByTestId('mode-manual').click()
  await p.getByTestId('sig-RO').click(); await p.getByTestId('sig-AO').click(); await p.getByTestId('sig-BI').click()
})
await shot('lab-narrow', 600, 1000, steps(3))
await shot('circuit-only', 1700, 1250, async (p) => {
  await steps(8)(p)
  for (const name of ['Hide panel', 'Hide panel']) await p.getByRole('button', { name }).first().click()
})
for (const route of ['architecture', 'instructions', 'exercises']) {
  await shot(`page-${route}`, 1440, 900, async (p) => {
    if (route === 'architecture') await p.getByTestId('nav-reference').click()
    await p.getByTestId(`nav-${route}`).click()
  })
}
await browser.close()
console.log('screenshots written to', out)

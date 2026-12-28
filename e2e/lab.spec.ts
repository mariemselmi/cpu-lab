import { expect, test, type Page } from '@playwright/test'

const t = (page: Page, id: string) => page.getByTestId(id)

/**
 * Opens the laboratory on the advanced bench. Transfer
 * animation is off by default in tests so that steps complete immediately.
 */
async function instruments(page: Page) {
  await t(page,'toggle-timeline').check()
  const pane = page.getByLabel('Show program and memory panel')
  if (await pane.count()) await pane.click()
  for (const id of ['section-memory','section-state']) await t(page,id).getByRole('button').first().click()
}

async function open(page: Page, animate = false) {
  await page.goto(`/?animate=${animate ? 1 : 0}#/bench`)
  await expect(t(page, 'workspace-svg')).toBeVisible()
  await instruments(page)
}

/** One full clock cycle, waiting until the clock has returned low and the cycle counter has advanced. */
async function clockStep(page: Page) {
  const before = Number(await t(page, 'status-cycle').textContent())
  await t(page, 'btn-clock-step').click()
  await expect(t(page, 'status-cycle')).toHaveText(String(before + 1))
  await expect(t(page, 'btn-half-step')).toContainText('Rising Edge')
}

async function manualPulse(page: Page, signals: string[]) {
  await t(page, 'btn-clear-signals').click()
  for (const s of signals) await t(page, `sig-${s}`).click()
  await clockStep(page)
}

const toBench = async (page: Page) => {
  await t(page, 'nav-reference').click()
  await t(page, 'nav-bench').click()
  await instruments(page)
}

test.describe('default program', () => {
  test('the advanced bench opens with secondary panels folded', async ({ page }) => {
    await page.goto('/?animate=0#/bench')
    await expect(t(page,'workspace-svg')).toBeVisible()
    await expect(t(page,'timeline')).toBeHidden()
    await expect(t(page,'section-memory')).toBeHidden()
    await expect(t(page,'trace-toggle')).toHaveAttribute('aria-expanded','false')
    await expect(t(page,'section-state').getByRole('button').first()).toHaveAttribute('aria-expanded','false')
  })

  test('the laboratory opens directly on the CPU with the demonstration program loaded', async ({ page }) => {
    await open(page)
    await expect(page.getByRole('heading', { name: 'CPU Lab' })).toBeVisible()
    await expect(t(page, 'module-A')).toBeVisible()
    await expect(t(page, 'ram-0-bin')).toHaveValue('00001110')
    await expect(t(page, 'ram-1-bin')).toHaveValue('00011111')
    await expect(t(page, 'ram-2-bin')).toHaveValue('00100000')
    await expect(t(page, 'ram-14-dec')).toHaveValue('30')
    await expect(t(page, 'ram-15-dec')).toHaveValue('14')
    await expect(t(page, 'display-text')).toHaveText('000')
  })

  test('stepping through the microinstructions shows each documented transfer', async ({ page }) => {
    await open(page)
    // 000: PC drives the bus, MAR will capture.
    await expect(t(page, 'status-step')).toHaveText('000')
    await expect(t(page, 'step-title')).toContainText('Address the next instruction')
    await expect(t(page, 'step-signals')).toHaveText('MI CO')
    await expect(t(page, 'step-driver')).toHaveText('Program counter (CO)')
    await expect(t(page, 'link-PC')).toHaveAttribute('data-mode', 'out')
    await expect(t(page, 'link-MAR')).toHaveAttribute('data-mode', 'in')
    await clockStep(page)

    // T1: instruction register is loaded from RAM.
    await expect(t(page, 'status-step')).toHaveText('001')
    await expect(t(page, 'step-signals')).toHaveText('RO II')
    await expect(t(page, 'status-bus')).toHaveText('0000 1110')
    await clockStep(page)
    await expect(t(page, 'state-IR-bin')).toHaveText('0000 1110')
    await expect(t(page, 'bb-IR-text')).toHaveText('LDA 14')
    await expect(t(page, 'step-signals')).toHaveText('CE')
    await clockStep(page)
    await expect(t(page, 'state-PC-dec')).toHaveText('1')

    // 010 counts, 011 and 100 carry out LDA.
    await expect(t(page, 'step-signals')).toHaveText('MI IO')
    await clockStep(page)
    await expect(t(page, 'state-MAR-dec')).toHaveText('14')
    await expect(t(page, 'ram-row-14')).toHaveAttribute('data-mar', '1')
    await expect(t(page, 'step-title')).toHaveText('State 100 — Load A from memory')
    await expect(t(page, 'step-lines')).toContainText('RAM address 14 contains 30')
    await clockStep(page)
    await expect(t(page, 'state-A-dec')).toHaveText('30')
    await expect(t(page, 'led-A-bit4')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'led-A-bit3')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'led-A-bit2')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'led-A-bit0')).toHaveAttribute('data-on', '0')
    await expect(t(page, 'status-step')).toHaveText('000') // LDA takes five states

    // ADD 15.
    for (let i = 0; i < 5; i++) await clockStep(page)
    await expect(t(page, 'state-B-dec')).toHaveText('14')
    await expect(t(page, 'state-ALU-dec')).toHaveText('44')
    await expect(t(page, 'state-A-dec')).toHaveText('30')
    await expect(t(page, 'step-signals')).toHaveText('AI EO')
    await clockStep(page)
    await expect(t(page, 'state-A-dec')).toHaveText('44')

    // OUT: the display changes only when the output register captures.
    await clockStep(page)
    await clockStep(page)
    await clockStep(page)
    await expect(t(page, 'display-text')).toHaveText('000')
    await expect(t(page, 'step-signals')).toHaveText('AO OI')
    await clockStep(page)
    await expect(t(page, 'state-OUT-dec')).toHaveText('44')
    await expect(t(page, 'display-text')).toHaveText('044')
  })

  test('a single edge separates capture from the step advance', async ({ page }) => {
    await open(page)
    await t(page, 'btn-half-step').click()
    await expect(t(page, 'bb-clk')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'status-step')).toHaveText('000')
    await expect(t(page, 'edge-report')).toContainText('MAR')
    await expect(t(page, 'phase-3')).toHaveAttribute('data-state', 'done')
    await t(page, 'btn-half-step').click()
    await expect(t(page, 'bb-clk')).toHaveAttribute('data-on', '0')
    await expect(t(page, 'status-step')).toHaveText('001')
  })

  test('instruction step, editing RAM and reset', async ({ page }) => {
    await open(page)
    for (let i = 0; i < 3; i++) await t(page, 'btn-instr-step').click()
    await expect(t(page, 'display-text')).toHaveText('044')

    await t(page, 'ram-14-dec').fill('50')
    await t(page, 'ram-14-dec').press('Enter')
    await t(page, 'ram-15-bin').fill('00011001')
    await t(page, 'ram-15-bin').press('Enter')
    await expect(t(page, 'ram-14-bin')).toHaveValue('00110010')
    await expect(t(page, 'ram-15-dec')).toHaveValue('25')

    await t(page, 'btn-reset').click()
    await expect(t(page, 'state-A-dec')).toHaveText('0')
    await expect(t(page, 'display-text')).toHaveText('000')
    await expect(t(page, 'status-cycle')).toHaveText('0')
    await expect(t(page, 'ram-14-dec')).toHaveValue('50')

    for (let i = 0; i < 3; i++) await t(page, 'btn-instr-step').click()
    await expect(t(page, 'display-text')).toHaveText('075')
  })

  test('an invalid memory entry is rejected and marked', async ({ page }) => {
    await open(page)
    await t(page, 'ram-14-dec').fill('999')
    await t(page, 'ram-14-dec').press('Enter')
    await expect(t(page, 'ram-14-dec')).toHaveAttribute('aria-invalid', 'true')
    await expect(t(page, 'ram-14-bin')).toHaveValue('00011110')
  })
})

test.describe('running programs', () => {
  test('runs to the end of the program, and can be paused on the way', async ({ page }) => {
    await open(page)
    await t(page, 'example-each').click()
    await t(page, 'freq-slider').fill('100')
    await t(page, 'btn-run').click()
    await expect(t(page, 'status-run')).toHaveText('Finished')
    await expect(t(page, 'display-text')).toHaveText('015')
    await expect(t(page, 'btn-clock-step')).toBeDisabled()

    await t(page, 'example-multiply').click()
    await t(page, 'freq-slider').fill('20')
    await t(page, 'btn-run').click()
    await expect(t(page, 'status-run')).toHaveText('Running')
    await expect(t(page, 'btn-pause')).toBeVisible()
    await expect.poll(async () => Number(await t(page, 'status-cycle').textContent())).toBeGreaterThan(2)
    await t(page, 'btn-pause').click()
    await expect(t(page, 'status-run')).toHaveText('Stopped')
    const cycle = await t(page, 'status-cycle').textContent()
    await page.waitForTimeout(250)
    await expect(t(page, 'status-cycle')).toHaveText(cycle!)
    expect(Number(cycle)).toBeGreaterThan(2)
    expect(Number(cycle)).toBeLessThan(27)
  })

  test('assembles and runs a program written in the editor; reports assembly errors', async ({ page }) => {
    await open(page)
    await t(page, 'tab-write').click()
    await t(page, 'asm-source').fill('LDA 9\nADD 9\nOUT\n9: 5\n')
    await t(page, 'btn-assemble').click()
    await expect(t(page, 'asm-message')).toContainText('Assembled and loaded')
    await expect(t(page, 'ram-0-bin')).toHaveValue('00001001')
    for (let i = 0; i < 3; i++) await t(page, 'btn-instr-step').click()
    await expect(t(page, 'display-text')).toHaveText('010')
    await expect(t(page, 'status-run')).toHaveText('Finished')

    await t(page, 'asm-source').fill('LDA 99\nFOO\n')
    await t(page, 'btn-assemble').click()
    await expect(t(page, 'asm-errors')).toContainText('line 1')
    await expect(t(page, 'asm-errors')).toContainText('Unknown instruction')
    await expect(t(page, 'ram-0-bin')).toHaveValue('00001001')
  })

  test('trace records every cycle; snapshots can be inspected and execution stepped back', async ({ page }) => {
    await open(page)
    for (let i = 0; i < 5; i++) await clockStep(page)
    await expect(t(page, 'state-A-dec')).toHaveText('30')
    // The trace is collapsed by default on short windows.
    if ((await t(page, 'trace-toggle').getAttribute('aria-expanded')) === 'false') await t(page, 'trace-toggle').click()
    await expect(t(page, 'trace-row-4')).toContainText('RO AI')
    await expect(t(page, 'trace-row-4')).toContainText('A 0→30')

    await t(page, 'trace-row-0').click()
    await expect(t(page, 'snapshot-bar')).toBeVisible()
    await expect(t(page, 'status-step')).toHaveText('000')
    await expect(t(page, 'state-A-dec')).toHaveText('0')
    await t(page, 'btn-return-live').click()
    await expect(t(page, 'state-A-dec')).toHaveText('30')

    await t(page, 'btn-step-back').click()
    await expect(t(page, 'state-A-dec')).toHaveText('0')
    await expect(t(page, 'status-step')).toHaveText('100')
    await expect(t(page, 'status-cycle')).toHaveText('4')
  })
})

test.describe('manual control', () => {
  test('switching modes preserves state; manual transfers reproduce LDA', async ({ page }) => {
    await open(page)
    await expect(t(page, 'sig-CO')).toHaveAttribute('aria-disabled', 'true')
    await t(page, 'mode-manual').click()
    await expect(t(page, 'notice')).toContainText('Manual mode')
    await expect(t(page, 'status-step')).toHaveText('manual')
    await expect(t(page, 'btn-instr-step')).toBeDisabled()
    await expect(t(page, 'status-bus')).toHaveText('undriven')

    // The bus reacts to the switches before any clock edge.
    await t(page, 'sig-CO').click()
    await expect(t(page, 'status-bus')).toHaveText('0000 0000')
    await expect(t(page, 'bb-bus-source')).toContainText('Program counter')

    await manualPulse(page, ['CO', 'MI'])
    await manualPulse(page, ['RO', 'II', 'CE'])
    await expect(t(page, 'state-IR-bin')).toHaveText('0000 1110')
    await manualPulse(page, ['IO', 'MI'])
    await expect(t(page, 'state-MAR-dec')).toHaveText('14')
    await manualPulse(page, ['RO', 'AI'])
    await expect(t(page, 'state-A-dec')).toHaveText('30')

    // ADD 15 and OUT by hand.
    await manualPulse(page, ['CO', 'MI'])
    await manualPulse(page, ['RO', 'II', 'CE'])
    await manualPulse(page, ['IO', 'MI'])
    await manualPulse(page, ['RO', 'BI'])
    await manualPulse(page, ['EO', 'AI'])
    await manualPulse(page, ['AO', 'OI'])
    await expect(t(page, 'display-text')).toHaveText('044')

    // Back to automatic: registers kept, step counter at T0.
    await t(page, 'mode-auto').click()
    await expect(t(page, 'notice')).toContainText('Automatic mode')
    await expect(t(page, 'status-step')).toHaveText('000')
    await expect(t(page, 'state-A-dec')).toHaveText('44')
    await expect(t(page, 'state-PC-dec')).toHaveText('2')
  })

  test('bus contention and undriven loads are diagnosed inline', async ({ page }) => {
    await open(page)
    await t(page, 'mode-manual').click()
    await t(page, 'sig-RO').click()
    await t(page, 'sig-AO').click()
    await expect(t(page, 'fault-BUS_CONTENTION')).toContainText('RO and AO')
    await expect(t(page, 'fault-BUS_CONTENTION')).toContainText('RAM')
    await expect(t(page, 'status-bus')).toHaveText('conflict')
    await expect(t(page, 'link-RAM')).toHaveAttribute('data-mode', 'conflict')
    await expect(t(page, 'link-A')).toHaveAttribute('data-mode', 'conflict')

    // A load during contention is inhibited.
    await t(page, 'sig-BI').click()
    await clockStep(page)
    await expect(t(page, 'state-B-dec')).toHaveText('0')

    await t(page, 'sig-AO').click()
    await expect(t(page, 'fault-BUS_CONTENTION')).toHaveCount(0)
    await clockStep(page)
    await expect(t(page, 'state-B-dec')).toHaveText('14')

    await t(page, 'btn-clear-signals').click()
    await t(page, 'sig-AI').click()
    await expect(t(page, 'fault-UNDRIVEN_LOAD')).toBeVisible()
  })
})

test.describe('views and inspection', () => {
  test('the schematic shows the same state without resetting execution', async ({ page }) => {
    await open(page)
    await t(page, 'btn-instr-step').click()
    await t(page, 'view-schematic').click()
    await expect(t(page, 'sch-A')).toContainText('30')
    await expect(t(page, 'sch-lane-CO')).toHaveAttribute('data-active', '1')
    await expect(t(page, 'status-cycle')).toHaveText('5')
    await clockStep(page)
    await expect(t(page, 'sch-lane-RO')).toHaveAttribute('data-active', '1')
    await t(page, 'view-breadboard').click()
    await expect(t(page, 'bb-A-dec')).toHaveText('30')
    await expect(t(page, 'status-cycle')).toHaveText('6')
  })

  test('selecting a module, an LED and a memory cell fills the inspector', async ({ page }) => {
    await open(page)
    await t(page, 'btn-instr-step').click()
    await t(page, 'module-A').click({ position: { x: 20, y: 10 } })
    await expect(t(page, 'inspector-title')).toHaveText('Register A (accumulator)')
    await expect(t(page, 'inspector-bin')).toHaveText('0001 1110')
    await t(page, 'led-A-bit4').click()
    await expect(t(page, 'inspector-bit')).toContainText('Bit 4')
    await expect(t(page, 'inspector-bit')).toContainText('LED lit')
    await t(page, 'bb-ram-15').click()
    await expect(t(page, 'inspector-title')).toContainText('cell 15')
    await expect(t(page, 'inspector-bin')).toHaveText('0000 1110')
  })

  test('display modes show the output register as unsigned, signed or hexadecimal', async ({ page }) => {
    await open(page)
    await t(page, 'ram-14-dec').fill('200')
    await t(page, 'ram-14-dec').press('Enter')
    await t(page, 'ram-15-dec').fill('0')
    await t(page, 'ram-15-dec').press('Enter')
    for (let i = 0; i < 3; i++) await t(page, 'btn-instr-step').click()
    await expect(t(page, 'display-text')).toHaveText('200')
    await t(page, 'display-mode-signed').click()
    await expect(t(page, 'display-text')).toHaveText('-056')
    await t(page, 'display-mode-hex').click()
    await expect(t(page, 'display-text')).toHaveText('C8')
  })

  test('narrow screens get the stacked layout with the state table', async ({ page }) => {
    await page.setViewportSize({ width: 620, height: 900 })
    await open(page)
    await expect(t(page, 'lab-narrow')).toBeVisible()
    await expect(t(page, 'state-table')).toBeVisible()
    await t(page, 'btn-instr-step').click()
    await expect(t(page, 'state-A-dec')).toHaveText('30')
  })
})

test.describe('watching instructions execute', () => {
  test('the timeline lists the transfers of the current instruction, cycle by cycle', async ({ page }) => {
    await open(page)
    await expect(t(page, 'timeline-T0')).toHaveAttribute('data-current', '1')
    await expect(t(page, 'timeline-T0')).toContainText('PC → MAR')
    await expect(t(page, 'timeline-T1')).toContainText('RAM → IR')
    await expect(t(page, 'timeline-T2')).toContainText('PC + 1')
    await expect(t(page, 'timeline-T3')).toContainText('known after 001')
    await clockStep(page)
    await clockStep(page)
    await expect(t(page, 'timeline-T2')).toHaveAttribute('data-current', '1')
    await expect(t(page, 'timeline-T3')).toContainText('IR → MAR')
    await expect(t(page, 'timeline-T4')).toContainText('RAM → A')
    await t(page, 'btn-instr-step').click()
    await clockStep(page)
    await clockStep(page)
    await expect(t(page, 'timeline-T5')).toContainText('ALU (A + B) → A')
  })

  test('a clock step acts out the transfer before the edge captures it', async ({ page }) => {
    await open(page, true)
    await t(page, 'btn-clock-step').click()
    // The value is on its way from the program counter to the MAR; nothing is captured yet.
    await expect(t(page, 'token-bus-MAR')).toBeVisible()
    await expect(t(page, 'token-bus-MAR')).toContainText('0000')
    await expect(t(page, 'status-cycle')).toHaveText('0')
    await expect(t(page, 'status-cycle')).toHaveText('1')
    await expect(t(page, 'status-step')).toHaveText('001')
    await expect(t(page, 'transfer-layer')).toHaveCount(0)

    // 001: RAM to IR. 010: the PC counts up.
    await t(page, 'btn-clock-step').click()
    await expect(t(page, 'token-bus-IR')).toContainText('0000 1110')
    await expect(t(page, 'state-IR-bin')).toHaveText('0000 1110')
    await expect(t(page, 'status-step')).toHaveText('010')
    await t(page, 'btn-clock-step').click()
    await expect(t(page, 'token-increment')).toContainText('0+1')
    await expect(t(page, 'state-PC-dec')).toHaveText('1')

    // Instruction Step plays the remaining cycles of LDA one after another.
    await t(page, 'btn-instr-step').click()
    await expect(t(page, 'token-bus-A')).toContainText('0001 1110', { timeout: 8000 })
    await expect(t(page, 'status-step')).toHaveText('000', { timeout: 8000 })
    await expect(t(page, 'state-A-dec')).toHaveText('30')

    // ADD: operands travel to the ALU directly, the result returns over the bus.
    for (let i = 0; i < 5; i++) {
      const before = Number(await t(page, 'status-cycle').textContent())
      await t(page, 'btn-clock-step').click()
      await expect(t(page, 'status-cycle')).toHaveText(String(before + 1))
    }
    await t(page, 'btn-clock-step').click()
    await expect(t(page, 'token-opA')).toContainText('A 30')
    await expect(t(page, 'token-opB')).toContainText('B 14')
    await expect(t(page, 'token-bus-A')).toContainText('0010 1100')
    await expect(t(page, 'state-A-dec')).toHaveText('44')
  })

})

test.describe('pages', () => {
  test('reference pages render and keep the machine state', async ({ page }) => {
    await open(page)
    await t(page, 'btn-instr-step').click()
    await t(page, 'nav-reference').click()
    await t(page, 'nav-architecture').click()
    await expect(page.getByRole('heading', { name: 'Parts of the CPU', exact: true })).toBeVisible()
    await expect(t(page, 'sch-A')).toContainText('30')
    await toBench(page)
    await expect(t(page, 'state-A-dec')).toHaveText('30')
  })

  test('keyboard shortcuts drive the clock', async ({ page }) => {
    await open(page)
    await page.keyboard.press('i')
    await expect(t(page, 'state-A-dec')).toHaveText('30')
    await page.keyboard.press('e')
    await expect(t(page, 'bb-clk')).toHaveAttribute('data-on', '1')
    await page.keyboard.press('e')
    await page.keyboard.press('r')
    await expect(t(page, 'state-A-dec')).toHaveText('0')
    await page.keyboard.press('m')
    await expect(t(page, 'mode-manual')).toHaveAttribute('aria-pressed', 'true')
  })
})

test.describe('diagram page', () => {
  const simple = (page: Page, animate = false) => page.goto(`/?animate=${animate ? 1 : 0}`)
  /** Presses Next cycle and waits until that cycle is over. */
  const next = async (page: Page, cycle: number) => {
    await t(page, 'btn-primary').click()
    await expect(t(page, 'dock-heading')).toHaveText(`Cycle ${cycle + 1}`)
  }

  test('a first visit opens the diagram, ready to start and without a dialog', async ({ page }) => {
    await page.goto('/?animate=0')
    await expect(t(page, 'learn-page')).toBeVisible()
    await expect(t(page, 'tour')).toHaveCount(0)
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 1')
    await expect(t(page, 'btn-primary')).toContainText('Next cycle')
    await expect(t(page, 'part-PC')).toHaveAttribute('data-role', 'send')
    await expect(t(page, 'part-MAR')).toHaveAttribute('data-role', 'store')
    await expect(t(page, 'part-A')).toHaveAttribute('data-role', 'idle')
  })

  test('each cycle moves the track, the code line, the values and the explanation', async ({ page }) => {
    await simple(page)
    await expect(t(page, 'active-line')).toHaveAttribute('data-line', '1')
    for (let i = 1; i <= 4; i++) await next(page, i)
    await expect(t(page, 'guide-command')).toContainText('LDA 14')
    await expect(t(page, 'guide-title')).toContainText('RAM[14] → A')
    await expect(t(page, 'timeline-T4')).toHaveAttribute('data-current', '1')
    await next(page, 5)
    await expect(t(page, 'flow-A')).toHaveText('30')
    for (let i = 6; i <= 10; i++) await next(page, i)
    await expect(t(page, 'active-line')).toHaveAttribute('data-line', '2')
    await expect(t(page, 'guide-title')).toContainText('ALU → A')
    for (let i = 11; i <= 14; i++) await next(page, i)
    await t(page, 'btn-primary').click()
    await expect(t(page, 'display-text')).toHaveText('044')
  })

  test('a value travels to its destination before it is stored', async ({ page }) => {
    await simple(page, true)
    await t(page, 'btn-primary').click()
    await expect(t(page, 'token-bus-MAR')).toBeVisible()
    await expect(t(page, 'flow-view')).toHaveAttribute('data-phase', 'moving')
    await expect(t(page, 'flow-view')).toHaveAttribute('data-phase', 'stored')
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 2')
    await t(page, 'btn-primary').click()
    await expect(t(page, 'token-bus-IR')).toContainText('LDA 14')
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 3')
    await t(page, 'btn-primary').click()
    await expect(t(page, 'token-increment')).toBeVisible()
  })

  test('a finished cycle can be opened again from the track and from the table', async ({ page }) => {
    await simple(page)
    for (let i = 1; i <= 4; i++) await next(page, i)
    await t(page, 'timeline-T0').getByRole('button').click()
    await expect(t(page, 'dock-heading')).toHaveText('Before Cycle 1')
    await expect(t(page, 'flow-A')).toHaveText('0')
    await t(page, 'btn-primary').click()
    await next(page, 5)
    await expect(t(page, 'flow-A')).toHaveText('30')
    await t(page, 'tab-table').click()
    await expect(t(page, 'cycle-row-4')).toContainText('RAM → A')
    await t(page, 'cycle-row-4').click()
    await expect(t(page, 'dock-heading')).toHaveText('Before Cycle 5')
    await expect(t(page, 'flow-view')).toBeVisible()
  })

  test('playing runs to the end of the program, and restarting begins again', async ({ page }) => {
    await simple(page)
    await t(page, 'program-select').selectOption('each')
    await t(page, 'speed').selectOption('100')
    await t(page, 'btn-run').click()
    await expect(t(page, 'dock-heading')).toHaveText(/^Finished/)
    await expect(t(page, 'guide-title')).toContainText('OUT = 15')
    await t(page, 'nav-breadboard').click()
    await expect(t(page, 'module-OUT')).toHaveAttribute('data-dimmed', '0') // the answer is not faded
    await expect(t(page, 'btn-primary')).toContainText('Start again')
    await page.keyboard.press('c')
    await expect(t(page, 'dock-heading')).toHaveText(/^Finished/)
    await t(page, 'btn-primary').click()
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 1')
  })

  test('a program can be written, corrected, loaded, run and is kept', async ({ page }) => {
    await simple(page)
    await t(page, 'program-select').selectOption('mine')
    await t(page, 'asm-source').fill('LDA 14\nFOO\nOUT\n14: 7')
    await expect(t(page, 'asm-errors')).toContainText('Line 2: Unknown instruction "FOO"')
    await expect(t(page, 'btn-primary')).toBeDisabled()
    await expect(t(page, 'btn-run')).toBeDisabled()
    await t(page, 'asm-source').fill('LDA 14\nOUT\n14: 7')
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 1')
    await expect(t(page, 'cell-0-value')).toHaveText('LDA 14')
    await page.getByRole('heading', { name: 'CPU Lab' }).click()
    await page.keyboard.press('i')
    await expect(t(page, 'flow-A')).toHaveText('7')

    await t(page, 'program-select').selectOption('add')
    await page.reload()
    await t(page, 'program-select').selectOption('mine')
    await expect(t(page, 'asm-source')).toHaveValue('LDA 14\nOUT\n14: 7')
  })

  test('changing a ready-made program can be undone', async ({ page }) => {
    await simple(page)
    const original = await t(page, 'asm-source').inputValue()
    await expect(t(page, 'btn-restore')).toHaveCount(0)
    await t(page, 'asm-source').fill(original.replace('14: 30', '14: 31'))
    await t(page, 'btn-primary').click()
    await expect(t(page, 'cell-14-value')).toHaveText('31')
    await t(page, 'btn-restore').click()
    await expect(t(page, 'asm-source')).toHaveValue(original)
    await expect(t(page, 'cell-14-value')).toHaveText('30')
  })

  test('store and loop programs execute the new instructions', async ({ page }) => {
    await simple(page)
    await t(page, 'program-select').selectOption('store')
    await t(page, 'speed').selectOption('100')
    await t(page, 'btn-run').click()
    await expect(t(page,'guide-title')).toHaveText('OUT = 7')
    await t(page, 'program-select').selectOption('loop')
    await page.getByRole('heading', { name: 'CPU Lab' }).click()
    for (let i = 0; i < 3; i++) await page.keyboard.press('i')
    await expect(t(page,'display-text')).toHaveText('005')
    for (let i = 0; i < 3; i++) await page.keyboard.press('i')
    await expect(t(page,'display-text')).toHaveText('010')
  })

  test('invalid instructions still surface line errors', async ({ page }) => {
    await simple(page)
    await t(page,'asm-source').fill('LDA 14\nJC 3')
    await expect(t(page,'asm-errors')).toContainText('Line 2')
    await expect(t(page,'btn-run')).toBeDisabled()
  })

  test('a part explains itself when clicked', async ({ page }) => {
    await simple(page)
    await t(page, 'part-MAR').click()
    await expect(t(page, 'part-drawer')).toContainText('Memory address register')
    await page.keyboard.press('Escape')
    await expect(t(page, 'part-drawer')).toHaveCount(0)
  })

  test('Help opens a short tour that follows the first cycle', async ({ page }) => {
    await simple(page)
    await t(page, 'btn-tour').click()
    await t(page, 'tour-next').click()
    await t(page, 'tour-next').click()
    await expect(t(page, 'tour')).toHaveAttribute('data-step', '2')
    await t(page, 'btn-primary').click()
    await expect(t(page, 'tour')).toHaveAttribute('data-step', '3')
    await t(page, 'tour-next').click()
    await expect(t(page, 'tour')).toHaveCount(0)
  })

  test('the advanced bench keeps every instrument, and coming back keeps the machine', async ({ page }) => {
    await simple(page)
    await expect(t(page, 'section-memory')).toHaveCount(0)
    await page.keyboard.press('i')
    await toBench(page)
    for (const id of ['section-memory', 'section-state', 'trace-toggle', 'sig-AI', 'btn-half-step']) await expect(t(page, id)).toBeVisible()
    await expect(t(page, 'state-A-dec')).toHaveText('30')
    await t(page, 'mode-manual').click()
    await t(page, 'nav-breadboard').click()
    await expect(t(page, 'bb-A-dec')).toHaveText('30')
    await expect(t(page, 'btn-primary')).toContainText('Next cycle')
  })
})

test.describe('the lecture on screen', () => {
  test('the states of a command are shown from the start, with their signals', async ({ page }) => {
    await page.goto('/?animate=0')
    const shows = async (signals: string[]) => {
      for (const [i, text] of signals.entries()) await expect(t(page, `timeline-T${i}`).locator('[title]').last()).toHaveAttribute('title', new RegExp(text))
    }
    await expect(t(page, 'timeline-T0')).toContainText('a 000')
    await expect(t(page, 'timeline-T4')).toContainText('e 100')
    await shows(['CO, MI', 'RO, II', 'CE', 'IO, MI', 'RO, AI'])
    await expect(t(page, 'timeline-T5')).toHaveCount(0)
    await page.keyboard.press('i')
    await expect(t(page, 'guide-command')).toHaveText('ADD 15')
    await shows(['CO, MI', 'RO, II', 'CE', 'IO, MI', 'RO, BI', 'EO, AI'])
    await page.keyboard.press('i')
    await shows(['CO, MI', 'RO, II', 'CE', 'AO, OI'])
    await expect(t(page, 'timeline-T4')).toHaveCount(0)
    await page.keyboard.press('i')
    // Finished: the next fetch never happens, so nothing sends or stores.
    await expect(t(page, 'dock-heading')).toHaveText(/^Finished/)
    await expect(t(page, 'timeline-T3').getByRole('button')).toBeVisible()
    await expect(t(page, 'part-PC')).toHaveAttribute('data-role', 'idle')
    await expect(t(page, 'pin-CO')).toHaveAttribute('data-on', '0')
  })

  test('the state table marks the present state, and the signals light up on the parts', async ({ page }) => {
    await page.goto('/?animate=0')
    await expect(t(page, 'pin-CO')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'pin-MI')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'pin-RO')).toHaveAttribute('data-on', '0')
    await t(page, 'tab-states').click()
    await expect(t(page, 'lecture-table').locator('tbody tr[data-current]')).toHaveCount(16)
    await expect(page.locator('body')).not.toContainText('not in the lecture')
    await expect(t(page, 'state-fetch-000')).toHaveAttribute('data-current', '1')
    for (let i = 1; i <= 8; i++) { await t(page, 'btn-primary').click(); await expect(t(page, 'dock-heading')).toHaveText(`Cycle ${i + 1}`) }
    await expect(t(page, 'state-ADD-011')).toHaveAttribute('data-current', '1')
    await expect(t(page, 'lecture-table').locator('[data-current="1"]')).toHaveCount(1)
  })

  test('the state diagram follows each command through its own states', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'tab-fsm').click()
    const path = ['a-b', 'b-c', 'c-d', 'd-e', 'e-a', 'a-b', 'b-c', 'c-d', 'd-e', 'e-f', 'f-a', 'a-b', 'b-c', 'c-d', 'd-a']
    for (const [i, edge] of path.entries()) {
      await expect(t(page, `node-${edge[0]}`)).toHaveAttribute('data-current', '1')
      await expect(t(page, `edge-${edge}`)).toHaveAttribute('data-on', '1')
      await expect(t(page, 'state-diagram').locator('[data-on="1"]')).toHaveCount(1)
      await t(page, 'btn-primary').click()
      if (i < path.length - 1) await expect(t(page, 'dock-heading')).toHaveText(`Cycle ${i + 2}`)
    }
    await expect(t(page, 'dock-heading')).toHaveText(/^Finished/)
  })
})

test.describe('breadboard page', () => {
  test('shows the breadboard under the same clock cycles, on the same machine as the diagram', async ({ page }) => {
    await page.goto('/?animate=0')
    await expect(t(page, 'learn-page')).toBeVisible()
    await page.keyboard.press('i')
    await t(page, 'nav-breadboard').click()
    await expect(t(page, 'module-CLOCK')).toBeVisible()
    await expect(t(page, 'bb-A-dec')).toHaveText('30')
    await expect(t(page, 'timeline-T0')).toHaveAttribute('data-current', '1')
    await expect(t(page, 'module-PC')).toHaveAttribute('data-dimmed', '0')
    await expect(t(page, 'module-B')).toHaveAttribute('data-dimmed', '1')
    await t(page, 'btn-primary').click()
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 7')
    await t(page, 'timeline-T0').getByRole('button').click()
    await expect(t(page, 'dock-heading')).toHaveText('Before Cycle 6')
    await t(page, 'btn-primary').click()
    await t(page, 'nav-laboratory').click()
    await expect(t(page, 'flow-MAR')).toHaveText('1')
  })

  test('the value travels along the breadboard bus', async ({ page }) => {
    await page.goto('/?animate=1#/breadboard')
    await t(page, 'btn-primary').click()
    await expect(t(page, 'token-bus-MAR')).toContainText('0000')
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 2')
  })

  test('the same guide leads through the breadboard', async ({ page }) => {
    await page.goto('/?animate=0#/breadboard')
    await expect(t(page, 'guide-title')).toHaveText(/PC → MAR/)
    await expect(t(page, 'active-state')).toContainText('CO, MI')
  })
})

test.describe('playing slowly', () => {
  test('stops to be read before and after each move, and pauses at once', async ({ page }) => {
    await page.goto('/?animate=1')
    await t(page, 'btn-run').click()
    await page.waitForTimeout(900)
    await expect(t(page, 'flow-view')).toHaveAttribute('data-phase', 'ready') // time to read what comes
    await expect(t(page, 'flow-view')).toHaveAttribute('data-phase', 'moving')
    await expect(t(page, 'flow-view')).toHaveAttribute('data-phase', 'stored')
    await page.waitForTimeout(900)
    await expect(t(page, 'flow-view')).toHaveAttribute('data-phase', 'stored') // time to read what happened
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 2')
    await t(page, 'btn-pause').click()
    await page.waitForTimeout(1600)
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 2')
    // Changing the speed while it plays carries on from the same place.
    await t(page, 'btn-run').click()
    await t(page, 'speed').selectOption('100')
    await expect(t(page, 'dock-heading')).toHaveText(/^Finished/)
    await expect(t(page, 'display-text')).toHaveText('044')
  })
})

test.describe('guided programs', () => {
  test('every cycle has a title that leads through the command', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'program-select').selectOption('multiply')
    for (let i = 0; i < 11; i++) {
      await expect(t(page,'guide-title')).toContainText('→')
      await expect(t(page,'guide-command')).toHaveText(i < 5 ? 'LDA 15' : 'ADD 15')
      await t(page,'btn-primary').click()
    }
    await t(page, 'speed').selectOption('100')
    await t(page, 'btn-run').click()
    await expect(t(page, 'guide-title')).toHaveText('OUT = 24')
    await expect(t(page, 'dock-heading')).toContainText('27 cycles')
  })

  test('the numbers of a program can be changed in boxes, which rewrites and reloads the code', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'program-select').selectOption('multiply')
    await t(page, 'value-0').fill('7')
    await t(page, 'value-1').fill('3')
    await expect(t(page, 'goal-how')).toContainText('7 + 7 + 7')
    await expect(t(page, 'asm-source')).toHaveValue(/^LDA 15[^\n]*\nADD 15[^\n]*\nADD 15[^\n]*\nOUT[^\n]*\n\n15: 7\n$/)
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 1')
    await t(page, 'value-1').fill('15')
    await expect(t(page, 'value-error')).toContainText('Type a number from 1 to 14.')
    await t(page, 'speed').selectOption('100')
    await t(page, 'btn-run').click()
    await expect(t(page, 'guide-title')).toHaveText('OUT = 21')
    await page.reload()
    await t(page, 'program-select').selectOption('multiply')
    await expect(t(page, 'value-0')).toHaveValue('7')
    await t(page, 'btn-restore').click()
    await expect(t(page, 'value-0')).toHaveValue('6')
    await t(page, 'value-0').fill('100')
    await t(page, 'speed').selectOption('100')
    await t(page, 'btn-run').click()
    await expect(t(page, 'guide-title')).toHaveText('OUT = 144')
    await expect(t(page, 'result')).toHaveText('100 × 4 = 400. 8 bits only hold 0 to 255, so the display shows 144.')
    await expect(t(page, 'display-text')).toHaveText('144')
    // Other commands: the boxes no longer describe the program.
    await t(page, 'asm-source').fill('LDA 15\nOUT\nOUT\n\n15: 6\n')
    await expect(t(page, 'goal')).toContainText('Custom code')
  })

  test('the state diagram stays, and each command marks its route once it is known', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'tab-fsm').click()
    await expect(t(page, 'routes').locator('[data-on="1"]')).toHaveCount(0)
    for (let i = 1; i <= 2; i++) { await t(page, 'btn-primary').click(); await expect(t(page, 'dock-heading')).toHaveText(`Cycle ${i + 1}`) }
    await expect(t(page, 'route-LDA')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'state-diagram').locator('[data-route="1"]')).toHaveCount(5)
  })
})

test.describe('guidance', () => {
  test('an empty program has no cycles, and the cycles then follow the code as it is typed', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'write-code').click()
    await expect(t(page, 'asm-source')).toHaveValue('')
    await expect(t(page, 'no-cycles')).toContainText('Write a command')
    await expect(t(page, 'part-PC')).toHaveAttribute('data-role', 'idle')
    await expect(t(page, 'cell-0-value')).toHaveText('0')
    await expect(t(page, 'guide-bar')).toHaveCount(0)
    await t(page, 'asm-source').fill('ADD 14\n14: 5')
    await expect(t(page, 'phases')).toContainText('only for ADD 14')
    await expect(t(page, 'timeline-T5')).toContainText('ALU → A')
    await expect(t(page, 'warning')).toContainText('Add OUT')
    await t(page, 'asm-source').fill('ADD 14\nOUX\n14: 5')
    await expect(t(page, 'no-cycles')).toContainText('Correct line 2')
    await expect(t(page, 'part-PC')).toHaveAttribute('data-role', 'idle')
    await t(page, 'asm-source').fill('LDA 14\nOUT\n14: 5')
    await expect(t(page, 'line-by-line')).toContainText('shows 5')
    await t(page, 'expected').fill('6')
    await expect(t(page, 'verdict')).toContainText('It shows 5')
    await t(page, 'expected').fill('5')
    await expect(t(page, 'verdict')).toContainText('Yes')
  })
  test('each cycle says what it does and why, with the real values', async ({ page }) => {
    await page.goto('/?animate=0')
    await expect(t(page, 'about')).toContainText('The program of the lecture')
    for (const [title, why] of [['Find the next command.', 'PC holds its address, 0'], ['Read the command.', 'Address 0 holds LDA 14'], ['Point to the command', 'from 0 to 1'], ['Find the number.', 'is an address'], ['Load the number in A.', 'Address 14 holds 30']]) {
      await expect(t(page, 'step-title')).toContainText(title)
      await expect(t(page, 'step-why')).toContainText(why)
      await t(page, 'btn-primary').click()
    }
    await expect(t(page, 'guide-bar')).toContainText('A = 30 + 14 = 44')
    await t(page, 'timeline-T5').getByRole('button').click()
    await expect(t(page, 'step-title')).toHaveText('Keep the sum in A.')
  })
  test('pointing at a command explains it', async ({ page }) => {
    await page.goto('/?animate=0')
    for (const c of ['LDA', 'JMP']) {
      await expect(t(page, 'tip-' + c)).toBeHidden()
      await t(page, 'cmd-' + c).hover()
      await expect(t(page, 'tip-' + c)).toBeVisible()
    }
  })
  test('an exercise is written from an empty page and tested with several numbers', async ({ page }) => {
    await page.goto('/?animate=0#/exercises')
    await t(page, 'open-task-add').click()
    await t(page, 'btn-test').click()
    await expect(t(page, 'verdict')).toHaveText('There is no command yet.')
    await t(page, 'asm-source').fill('LDA 14\nOUT\n14: 30\n15: 14')
    await t(page, 'btn-test').click()
    await expect(t(page, 'verdict')).toContainText('30, 1444✗ 30')
    await expect(t(page, 'next-task')).toHaveCount(0)
    await t(page, 'asm-source').fill('LDA 14\nADD 15\nOUT\n14: 30\n15: 14')
    await expect(t(page, 'verdict')).toHaveCount(0)
    await t(page, 'btn-test').click()
    await expect(t(page, 'verdict')).toContainText('Correct')
    await t(page, 'next-task').click()
    await expect(t(page, 'goal')).toContainText('addresses 13, 14 and 15')
    await t(page, 'nav-exercises').click()
    await expect(t(page, 'open-task-add')).toContainText('✓')
  })
})

test.describe('nothing misleads', () => {
  test('once a program is over the CPU is at rest, and its last cycle can still be replayed', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'speed').selectOption('100')
    await t(page, 'btn-run').click()
    await expect(t(page, 'result')).toBeVisible()
    for (const part of ['PC', 'MAR']) await expect(t(page, 'part-' + part)).toHaveAttribute('data-role', 'idle')
    await expect(t(page, 'flow-view').locator('[data-testid^="pin-"][data-on="1"]')).toHaveCount(0)
    await expect(t(page, 'flow-bus')).toHaveText('empty')
    await expect(t(page, 'flow-A')).toHaveText('44')
    await t(page, 'tab-states').click()
    await expect(t(page, 'lecture-table').locator('[data-current="1"]')).toHaveCount(0)
    await t(page, 'timeline-T3').getByRole('button').click()
    await expect(t(page, 'part-A')).toHaveAttribute('data-role', 'send')
    await t(page, 'btn-primary').click()
    await t(page, 'nav-breadboard').click()
    await expect(t(page, 'workspace-svg').locator('[data-testid^="tag-"][data-active="1"]')).toHaveCount(0)
    await t(page, 'btn-primary').click()
    await expect(t(page, 'tag-CO')).toHaveAttribute('data-active', '1')
  })
  test('on the breadboard a sending signal is orange and a storing one green', async ({ page }) => {
    await page.goto('/?animate=0#/breadboard')
    const fill = (s: string) => t(page, 'tag-' + s).locator('rect').getAttribute('fill')
    expect(await fill('CO')).toBe('#b9451c')
    expect(await fill('MI')).toBe('#14713f')
  })
  test('only the address half of the command goes on the bus', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'timeline-T3').getByRole('button').click()
    await expect(t(page, 'part-IR')).toContainText('opcode')
    await expect(t(page, 'step-why')).toContainText('only those 4 bits, 1110')
    await expect(t(page, 'flow-bus')).toHaveText('0000 1110')
  })
  test('the line above the breadboard resizes it, and a double click puts it back', async ({ page }) => {
    await page.goto('/?animate=0#/breadboard')
    const height = async () => (await page.locator('.machine-stage').boundingBox())!.height
    const drag = async (dy: number) => {
      const b = (await t(page, 'stage-handle').boundingBox())!
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
      await page.mouse.down()
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + dy, { steps: 5 })
      await page.mouse.up()
    }
    const start = await height()
    await drag(-300)
    expect(await height()).toBeGreaterThan(start + 70)
    await expect(t(page, 'timeline-T0')).toBeHidden()
    const large = await height()
    await page.reload()
    expect(Math.abs(await height() - large)).toBeLessThan(2)
    await t(page, 'stage-handle').dblclick()
    await expect.poll(async () => Math.abs(await height() - start)).toBeLessThan(2)
    await drag(80)
    expect(await height()).toBeLessThan(start - 60)
    await expect(t(page, 'timeline-T0')).toBeVisible()
  })
})

test.describe('example programs', () => {
  test('are grouped by the commands they need, and each one opens and says what came out', async ({ page }) => {
    await page.goto('/?animate=0')
    await expect(t(page, 'program-select').locator('optgroup')).toHaveCount(6)
    await expect(t(page, 'result')).toHaveCount(0)
    const results = { show: 'RAM[15] = 42.', add: '30 + 14 = 44.', sub: '30 − 14 = 16.', addsub: '20 + 15 − 5 = 30.', down: '10 − 2 − 2 − 2 = 4.', double: '3 × 2 × 2 × 2 = 24.',
      perimeter: '2 × (8 + 5) = 26.', swap: 'Address 14 now holds 7. Address 15 holds 3.', store: '12 − 5 = 7.', addi: '7 + 20 = 27.' }
    await t(page, 'speed').selectOption('100')
    for (const [id, text] of Object.entries(results)) {
      await t(page, 'program-select').selectOption(id)
      await expect(t(page, 'result')).toHaveCount(0)
      await t(page, 'btn-run').click()
      await expect(t(page, 'result')).toHaveText(text)
    }
    await t(page, 'program-select').selectOption('sub')
    await t(page, 'value-0').fill('5')
    await t(page, 'value-1').fill('9')
    await t(page, 'btn-run').click()
    await expect(t(page, 'result')).toHaveText('5 − 9 = −4. 8 bits only hold 0 to 255, so the display shows 252.')
  })
  test('the Fibonacci loop keeps going until it is paused', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'program-select').selectOption('fibonacci')
    await page.getByRole('heading', { name: 'CPU Lab' }).click()
    for (const n of ['001', '002', '003', '005', '008']) {
      for (let i = 0; i < 9; i++) { await page.keyboard.press('i') ; if (i === 2) await expect(t(page, 'display-text')).toHaveText(n) }
    }
    await expect(t(page, 'result')).toHaveCount(0)
  })
})

test.describe('reference page', () => {
  test('lists seven commands and their signals', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'nav-instructions').click()
    await expect(t(page, 'instruction-list').locator('tbody tr')).toHaveText([/^LDA address/, /^ADD address/, /^OUT/, /^SUB/, /^STA/, /^LDI number/, /^JMP/])
    for (const name of ['LDA','ADD','OUT','SUB','STA','LDI','JMP']) await expect(t(page,'instruction-' + name)).toBeVisible()
    await expect(page.locator('body')).not.toContainText(/After the fetch|Beyond this course|Cycles/i)
    await expect(page.locator('body')).not.toContainText(/flag|carry\b(?! out)/i)
    await t(page, 'link-diagram').click()
    await expect(t(page, 'learn-page')).toBeVisible()
  })
})

test.describe('exercises', () => {
  test('are programs to write, and only that', async ({ page }) => {
    await page.goto('/?animate=0#/exercises')
    await expect(t(page, 'exercise-list').getByRole('button')).toHaveCount(12)
    await expect(t(page, 'exercise-list').locator('[data-next]')).toContainText('Show a number')
    await expect(page.locator('body')).not.toContainText(/predict|guess/i)
  })
  test('open on the first empty line, and a loop has to go on for ever', async ({ page }) => {
    await page.goto('/?animate=0#/exercises')
    await t(page, 'open-task-count').click()
    await expect(t(page, 'asm-source')).toBeFocused()
    await page.keyboard.type('ADD 15\nOUT')
    await expect(t(page, 'line-by-line')).toContainText('A = 0 + 5 = 5')
    await t(page, 'btn-test').click()
    await expect(t(page, 'verdict').locator('[data-ok="0"]')).toHaveCount(3)
    await page.keyboard.press('Escape')
    await t(page, 'asm-source').fill('ADD 15\nOUT\nJMP 0\n15: 5')
    await t(page, 'btn-test').click()
    await expect(t(page, 'verdict')).toContainText('Correct')
    await t(page, 'all-exercises').click()
    await expect(t(page, 'exercise-progress')).toHaveText('1 of 12 solved')
  })
  test('leaving an exercise keeps what was written', async ({ page }) => {
    await page.goto('/?animate=0#/exercises')
    await t(page, 'open-task-show').click()
    await t(page, 'asm-source').fill('LDA 14\n14: 30')
    await t(page, 'program-select').selectOption('each')
    await t(page, 'nav-exercises').click()
    await t(page, 'open-task-show').click()
    await expect(t(page, 'asm-source')).toHaveValue('LDA 14\n14: 30')
  })
})

test.describe('guided layout', () => {
  test('code, opcodes and clock cycles are visible together', async ({page}) => {
    await page.goto('/?animate=0')
    await expect(t(page,'opcode-key')).toContainText('0001')
    await expect(t(page,'timeline-T1')).toContainText('RAM → IR')
    await expect(t(page,'asm-source')).toBeVisible()
    await expect(page.locator('.readout, .cycle-instruction')).toHaveCount(0)
    for (const id of ['btn-edge','edge-guide','btn-check','asm-ok','dock-done','btn-commands']) await expect(t(page,id)).toHaveCount(0)
    await t(page,'btn-primary').click()
    await expect(t(page,'guide-title')).toContainText('RAM[0] → IR')
  })

  test('preview a future transfer, clock the active card, then replay without changing live registers', async ({ page }) => {
    await page.goto('/?animate=1')
    await t(page,'timeline-T4').getByRole('button').click()
    await expect(t(page,'token-bus-A')).toHaveText('30')
    await expect(t(page,'flow-MAR')).toHaveText('14')
    await expect(t(page,'flow-A')).toHaveText('0')
    await expect(t(page,'guide-title')).toContainText('RAM[14] → A')
    await t(page,'btn-primary').click()
    await expect(t(page,'flow-MAR')).toHaveText('0')
    await t(page,'timeline-T0').getByRole('button').click()
    await expect(t(page,'token-bus-MAR')).toBeVisible()
    await expect(t(page,'dock-heading')).toHaveText('Cycle 2')
    await t(page,'timeline-T0').getByRole('button').click()
    await expect(t(page,'token-bus-MAR')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(t(page,'dock-heading')).toHaveText('Cycle 2')
    await t(page,'nav-breadboard').click()
    await t(page,'timeline-T1').getByRole('button').click()
    await expect(t(page,'token-bus-IR')).toBeVisible()
    await expect(t(page,'dock-heading')).toHaveText('Cycle 3')
  })

  test('write a program beside the circuit and watch its opcode change', async ({page}) => {
    await page.goto('/?animate=0')
    await t(page,'write-code').click()
    await t(page,'asm-source').fill('LDI 7\nOUT')
    await expect(t(page,'guide-command')).toHaveText('LDI 7')
    await expect(t(page,'opcode-key').locator('[aria-current]')).toContainText('LDI')
    for (let i=0;i<4;i++) await t(page,'timeline-T'+i).getByRole('button').click()
    await expect(t(page,'active-line')).toHaveAttribute('data-line','2')
    await expect(t(page,'flow-A')).toHaveText('7')
    await expect(t(page,'opcode-key').locator('[aria-current]')).toContainText('0010')
  })
})

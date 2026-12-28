import { expect, test, type Page } from '@playwright/test'

const t = (page: Page, id: string) => page.getByTestId(id)

/**
 * Opens the laboratory on the advanced bench. Transfer
 * animation is off by default in tests so that steps complete immediately.
 */
async function open(page: Page, animate = false) {
  await page.goto(`/?animate=${animate ? 1 : 0}#/bench`)
  await expect(t(page, 'workspace-svg')).toBeVisible()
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
}

test.describe('default program', () => {
  test('the laboratory opens directly on the CPU with the demonstration program loaded', async ({ page }) => {
    await open(page)
    await expect(page.getByRole('heading', { name: '8-bit CPU Laboratory' })).toBeVisible()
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
    await expect(page.getByRole('heading', { name: 'Architecture', exact: true })).toBeVisible()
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
    await expect(t(page, 'dock-done')).toContainText(`Cycle ${cycle}:`)
  }

  test('a first visit opens the diagram, ready to start and without a dialog', async ({ page }) => {
    await page.goto('/?animate=0')
    await expect(t(page, 'learn-page')).toBeVisible()
    await expect(t(page, 'tour')).toHaveCount(0)
    await expect(t(page, 'dock-heading')).toHaveText('Ready to start')
    await expect(t(page, 'btn-primary')).toContainText('Next cycle')
    await expect(t(page, 'part-PC')).toHaveAttribute('data-role', 'send')
    await expect(t(page, 'part-MAR')).toHaveAttribute('data-role', 'store')
    await expect(t(page, 'part-A')).toHaveAttribute('data-role', 'idle')
  })

  test('each cycle moves the track, the code line, the values and the explanation', async ({ page }) => {
    await simple(page)
    await expect(t(page, 'active-line')).toHaveAttribute('data-line', '1')
    for (let i = 1; i <= 4; i++) await next(page, i)
    await expect(t(page, 'track-instruction')).toContainText('LDA 14')
    await expect(t(page, 'timeline-T4')).toContainText('RAM → A: 30')
    await expect(t(page, 'timeline-T4')).toHaveAttribute('data-current', '1')
    await next(page, 5)
    await expect(t(page, 'dock-done')).toContainText('A changed from 0 to 30')
    await expect(t(page, 'flow-A')).toHaveText('30')
    for (let i = 6; i <= 10; i++) await next(page, i)
    await expect(t(page, 'active-line')).toHaveAttribute('data-line', '2')
    await expect(t(page, 'dock-text')).toContainText('The ALU adds 30 + 14. The result, 44, goes into A')
    for (let i = 11; i <= 14; i++) await next(page, i)
    await t(page, 'btn-primary').click()
    await expect(t(page, 'display-text')).toHaveText('044')
  })

  test('a value travels to its destination before it is stored', async ({ page }) => {
    await simple(page, true)
    await t(page, 'btn-primary').click()
    await expect(t(page, 'token-bus-MAR')).toBeVisible()
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 1: moving')
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 1: stored')
    await expect(t(page, 'dock-heading')).toHaveText('Next, cycle 2')
    await t(page, 'btn-primary').click()
    await expect(t(page, 'token-bus-IR')).toContainText('LDA 14')
    await expect(t(page, 'dock-heading')).toHaveText('Next, cycle 3')
    await t(page, 'btn-primary').click()
    await expect(t(page, 'token-increment')).toBeVisible()
  })

  test('a finished cycle can be opened again from the track and from the table', async ({ page }) => {
    await simple(page)
    for (let i = 1; i <= 4; i++) await next(page, i)
    await t(page, 'timeline-T0').getByRole('button').click()
    await expect(t(page, 'dock-heading')).toHaveText('Looking back at cycle 1')
    await expect(t(page, 'flow-A')).toHaveText('0')
    await t(page, 'btn-primary').click()
    await next(page, 5)
    await expect(t(page, 'flow-A')).toHaveText('30')
    await t(page, 'tab-table').click()
    await expect(t(page, 'cycle-row-4')).toContainText('RAM → A')
    await t(page, 'cycle-row-4').click()
    await expect(t(page, 'dock-heading')).toHaveText('Looking back at cycle 5')
    await expect(t(page, 'flow-view')).toBeVisible()
  })

  test('playing runs to the end of the program, and restarting begins again', async ({ page }) => {
    await simple(page)
    await t(page, 'example-each').click()
    await t(page, 'speed').selectOption('100')
    await t(page, 'btn-run').click()
    await expect(t(page, 'dock-heading')).toHaveText('The program is finished')
    await expect(t(page, 'dock-text')).toContainText('The display shows 15')
    await t(page, 'nav-breadboard').click()
    await expect(t(page, 'module-OUT')).toHaveAttribute('data-dimmed', '0') // the answer is not faded
    await expect(t(page, 'btn-primary')).toContainText('Start again')
    await page.keyboard.press('c')
    await expect(t(page, 'dock-heading')).toHaveText('The program is finished')
    await t(page, 'btn-primary').click()
    await expect(t(page, 'dock-heading')).toHaveText('Ready to start')
  })

  test('a program can be written, corrected, loaded, run and is kept', async ({ page }) => {
    await simple(page)
    await t(page, 'example-mine').click()
    await t(page, 'asm-source').fill('LDA 14\nFOO\nOUT\n14: 7')
    await expect(t(page, 'asm-errors')).toContainText('Line 2: Unknown instruction "FOO"')
    await expect(t(page, 'btn-primary')).toBeDisabled()
    await expect(t(page, 'btn-run')).toBeDisabled()
    await t(page, 'asm-source').fill('LDA 14\nOUT\n14: 7')
    await expect(t(page, 'asm-ok')).toContainText('Valid, 3 of 16 bytes used')
    await expect(t(page, 'guide-title')).toHaveText('You changed the program.')
    await t(page, 'btn-primary').click()
    await expect(t(page, 'cell-0-value')).toHaveText('LDA 14')
    await page.getByRole('heading', { name: '8-bit CPU Laboratory' }).click()
    await page.keyboard.press('i')
    await expect(t(page, 'flow-A')).toHaveText('7')

    await t(page, 'example-add').click()
    await page.reload()
    await t(page, 'example-mine').click()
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

  test('the answer check tells right from wrong', async ({ page }) => {
    await simple(page)
    await t(page, 'example-multiply').click()
    await t(page, 'check-expected').fill('25')
    await t(page, 'btn-check').click()
    await expect(t(page, 'check-result')).toContainText('Not yet. You expected 25, but the display ends on 24.')
    await t(page, 'check-expected').fill('24')
    await t(page, 'btn-check').click()
    await expect(t(page, 'check-result')).toContainText('Correct.')
    await expect(t(page, 'dock-heading')).toHaveText('Ready to start') // the live machine is untouched
  })

  test('commands can be picked from a list that leads to the reference page', async ({ page }) => {
    await simple(page)
    await t(page, 'example-mine').click()
    await t(page, 'asm-source').fill('LDA 14')
    await t(page, 'btn-commands').click()
    await expect(t(page, 'command-list').getByRole('listitem')).toHaveCount(3)
    await t(page, 'cmd-OUT').click()
    await expect(t(page, 'asm-source')).toHaveValue('LDA 14\nOUT')
    await t(page, 'link-instructions').click()
    await expect(t(page, 'instructions-page')).toBeVisible()
  })

  test('commands outside the course are refused with what to write instead', async ({ page }) => {
    await simple(page)
    await t(page, 'asm-source').fill('LDA 14\nHLT\n.org 14\n.byte 28\nJC 3')
    await expect(t(page, 'asm-errors')).toContainText('Line 2: There is no HLT command.')
    await expect(t(page, 'asm-errors')).toContainText('Line 3: There is no .org command. To put 28 at address 14, write 14: 28')
    await expect(t(page, 'asm-errors')).toContainText('Line 4: There is no .byte command.')
    await expect(t(page, 'asm-errors')).toContainText('Line 5: There is no JC command.')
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
      for (const [i, text] of signals.entries()) await expect(t(page, `signals-${i}`)).toHaveText(text)
    }
    await expect(t(page, 'timeline-T0')).toContainText('a 000')
    await expect(t(page, 'timeline-T4')).toContainText('e 100')
    await shows(['CO, MI', 'RO, II', 'CE', 'IO, MI', 'RO, AI'])
    await expect(t(page, 'timeline-T5')).toHaveCount(0)
    await page.keyboard.press('i')
    await expect(t(page, 'track-instruction')).toHaveText('Execute ADD 15')
    await shows(['CO, MI', 'RO, II', 'CE', 'IO, MI', 'RO, BI', 'EO, AI'])
    await page.keyboard.press('i')
    await shows(['CO, MI', 'RO, II', 'CE', 'AO, OI'])
    await expect(t(page, 'timeline-T4')).toHaveCount(0)
    await page.keyboard.press('i')
    // Finished: the last command stays on show and nothing looks about to move.
    await expect(t(page, 'dock-heading')).toHaveText('The program is finished')
    await expect(t(page, 'timeline-T3')).toContainText('done')
    await expect(t(page, 'part-PC')).toHaveAttribute('data-role', 'idle')
    await expect(t(page, 'pin-CO')).toHaveAttribute('data-on', '0')
  })

  test('the state table marks the present state, and the signals light up on the parts', async ({ page }) => {
    await page.goto('/?animate=0')
    await expect(t(page, 'pin-CO')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'pin-MI')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'pin-RO')).toHaveAttribute('data-on', '0')
    await t(page, 'tab-states').click()
    await expect(t(page, 'lecture-table').locator('tbody tr')).toHaveCount(9)
    await expect(t(page, 'state-fetch-000')).toHaveAttribute('data-current', '1')
    for (let i = 1; i <= 8; i++) { await t(page, 'btn-primary').click(); await expect(t(page, 'dock-done')).toContainText(`Cycle ${i}:`) }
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
      if (i < path.length - 1) await expect(t(page, 'dock-done')).toContainText(`Cycle ${i + 1}:`)
    }
    await expect(t(page, 'dock-heading')).toHaveText('The program is finished')
    await expect(t(page, 'edge-e-f')).toHaveText('ADD / RO, BI')
    await expect(t(page, 'edge-d-e')).toHaveText('LDA or ADD / IO, MI')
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
    await expect(t(page, 'dock-done')).toContainText('Cycle 6:')
    await t(page, 'timeline-T0').getByRole('button').click()
    await expect(t(page, 'dock-heading')).toHaveText('Looking back at cycle 6')
    await t(page, 'btn-primary').click()
    await t(page, 'nav-laboratory').click()
    await expect(t(page, 'flow-MAR')).toHaveText('1')
  })

  test('the value travels along the breadboard bus', async ({ page }) => {
    await page.goto('/?animate=1#/breadboard')
    await t(page, 'btn-primary').click()
    await expect(t(page, 'token-bus-MAR')).toContainText('0000')
    await expect(t(page, 'dock-heading')).toHaveText('Next, cycle 2')
  })

  test('the same guide leads through the breadboard', async ({ page }) => {
    await page.goto('/?animate=0#/breadboard')
    await expect(t(page, 'guide-title')).toHaveText('First, find the next command.')
    await expect(t(page, 'dock-text')).toContainText('so that memory opens that address')
  })
})

test.describe('playing slowly', () => {
  test('stops to be read before and after each move, and pauses at once', async ({ page }) => {
    await page.goto('/?animate=1')
    await t(page, 'btn-run').click()
    await page.waitForTimeout(900)
    await expect(t(page, 'flow-view')).toHaveAttribute('data-phase', 'ready') // time to read what comes
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 1: moving')
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 1: stored')
    await page.waitForTimeout(900)
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 1: stored') // time to read what happened
    await expect(t(page, 'dock-heading')).toHaveText('Cycle 2: moving')
    await t(page, 'btn-pause').click()
    await page.waitForTimeout(1600)
    await expect(t(page, 'dock-heading')).toHaveText('Next, cycle 2')
    // Changing the speed while it plays carries on from the same place.
    await t(page, 'btn-run').click()
    await t(page, 'speed').selectOption('100')
    await expect(t(page, 'dock-heading')).toHaveText('The program is finished')
    await expect(t(page, 'display-text')).toHaveText('044')
  })
})

test.describe('guided programs', () => {
  test('every cycle has a title that leads through the command', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'example-multiply').click()
    const LDA = ['First, find the next command.', 'Then, fetch it from memory.', 'Before we carry it out, increase the program counter.', 'Now carry out LDA 15: find its number.', 'Last, load the number in A.']
    const ADD = [...LDA.slice(0, 3), 'Now carry out ADD 15: find its number.', 'Next, bring the number to B.', 'Last, store the sum in A.']
    await expect(t(page, 'guide-command')).toHaveText('Command 1 of 5 LDA 15 Put 6 in A. That is 6 × 1.')
    for (const [i, title] of [...LDA, ...ADD].entries()) {
      await expect(t(page, 'guide-title')).toHaveText(title)
      if (i === 10) await expect(t(page, 'guide-command')).toHaveText('Command 2 of 5 ADD 15 Add 6 to A: 6 + 6 = 12. That is 6 × 2.')
      await t(page, 'btn-primary').click()
      await expect(t(page, 'dock-done')).toContainText(`Cycle ${i + 1}:`)
    }
    await t(page, 'speed').selectOption('100')
    await t(page, 'btn-run').click()
    await expect(t(page, 'guide-title')).toHaveText('6 × 4 = 24')
    await expect(t(page, 'dock-text')).toContainText('It took 27 clock cycles.')
  })

  test('the numbers of a program can be changed in boxes, which rewrites and reloads the code', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'example-multiply').click()
    await expect(t(page, 'goal-how')).toContainText('So we work out 6 + 6 + 6 + 6.')
    await t(page, 'value-0').fill('7')
    await t(page, 'value-1').fill('3')
    await expect(t(page, 'goal-how')).toContainText('7 + 7 + 7')
    await expect(t(page, 'asm-source')).toHaveValue(/^LDA 15[^\n]*\nADD 15[^\n]*\nADD 15[^\n]*\nOUT[^\n]*\n\n15: 7\n$/)
    await expect(t(page, 'dock-heading')).toHaveText('Ready to start')
    await t(page, 'value-1').fill('15')
    await expect(t(page, 'value-error')).toContainText('Type a number from 1 to 14.')
    await t(page, 'speed').selectOption('100')
    await t(page, 'btn-run').click()
    await expect(t(page, 'guide-title')).toHaveText('7 × 3 = 21')
    await page.reload()
    await t(page, 'example-multiply').click()
    await expect(t(page, 'value-0')).toHaveValue('7')
    await t(page, 'btn-restore').click()
    await expect(t(page, 'value-0')).toHaveValue('6')
    // A sum above 255 is explained rather than just shown.
    await t(page, 'value-0').fill('100')
    await t(page, 'speed').selectOption('100')
    await t(page, 'btn-run').click()
    await expect(t(page, 'guide-title')).toHaveText('100 × 4 = 400 does not fit.')
    await expect(t(page, 'display-text')).toHaveText('144')
    // Other commands: the boxes no longer describe the program.
    await t(page, 'asm-source').fill('LDA 15\nOUT\nOUT\n\n15: 6\n')
    await expect(t(page, 'goal')).toContainText('You changed the commands of this program')
  })

  test('the state diagram stays, and each command marks its route once it is known', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'tab-fsm').click()
    await expect(t(page, 'routes')).toContainText('The same for every program')
    await expect(t(page, 'routes').locator('[data-on="1"]')).toHaveCount(0)
    for (let i = 1; i <= 2; i++) { await t(page, 'btn-primary').click(); await expect(t(page, 'dock-done')).toContainText(`Cycle ${i}:`) }
    await expect(t(page, 'route-LDA')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'state-diagram').locator('[data-route="1"]')).toHaveCount(5)
  })
})

test.describe('reference page', () => {
  test('lists every command, the signals and commands of other CPUs, without running anything', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'nav-instructions').click()
    await expect(t(page, 'instruction-list').locator('tbody tr')).toHaveCount(3)
    for (const [name, opcode, cycles] of [['LDA', '0000', '5'], ['ADD', '0001', '6'], ['OUT', '0010', '4']]) {
      await expect(t(page, `instruction-${name}`)).toContainText(opcode)
      await expect(t(page, `instruction-${name}`).locator('td').last()).toHaveText(cycles)
    }
    await expect(t(page, 'elsewhere')).toContainText('SUB a')
    await expect(page.locator('body')).not.toContainText(/flag|carry\b(?! out)/i)
    await t(page, 'link-diagram').click()
    await expect(t(page, 'learn-page')).toBeVisible()
  })
})

test.describe('exercises', () => {
  /** Does what the green box says, and nothing else. */
  const ANSWERS: Record<string, string[]> = {
    'a-to-out': ['AO>OI'],
    'load-a': ['CO>MI', 'RO>II', 'pulse', 'IO>MI', 'RO>AI'],
    'add-by-hand': ['IO>MI', 'RO>BI', 'EO>AI'],
    add: ['play', 'edit', 'play'],
    'add-three': ['ADD-15', 'play'],
    'machine-code': ['ADD-15', 'play'],
    signals: ['RO-BI', 'play'],
    contention: ['show', 'RO>BI'],
  }
  for (const [id, steps] of Object.entries(ANSWERS)) {
    test(`${id} is solved by doing what the green box says`, async ({ page }) => {
      await page.goto('/?animate=0#/exercises')
      await t(page, `start-${id}`).click()
      for (const [i, what] of steps.entries()) {
        await expect(t(page, 'now')).toHaveAttribute('data-step', String(i + 1))
        if (what.includes('>')) {
          const [from, to] = what.split('>')
          await expect(t(page, 'btn-move')).toBeDisabled()
          await expect(t(page, 'pick-from')).toHaveAttribute('data-now', '1')
          await t(page, `from-${from}`).click()
          await expect(t(page, 'pick-to')).toHaveAttribute('data-now', '1')
          await t(page, `to-${to}`).click()
          await t(page, 'btn-move').click()
        } else if (what === 'play') {
          await t(page, 'speed').selectOption('4')
          await t(page, 'btn-run').click()
          await expect(t(page, 'exercise-done').getByRole('listitem')).toHaveCount(i + 1, { timeout: 20000 })
        } else if (what === 'pulse') {
          await t(page, 'btn-pulse').click()
        } else if (what === 'edit') {
          await t(page, 'asm-source').fill('LDA 14\nADD 15\nOUT\n\n14: 86\n15: 14\n')
        } else if (what === 'show') {
          await t(page, 'btn-show').click()
          await expect(t(page, 'caption-heading')).toHaveText('Two parts are sending at once')
          await t(page, 'btn-continue').click()
        } else await t(page, `option-${what}`).click()
      }
      await expect(t(page, 'exercise-finished')).toBeVisible()
      await t(page, 'btn-all-exercises').click()
      await expect(t(page, 'exercise-progress')).toHaveText('1 of 8 done')
    })
  }

  test('a wrong pick is explained and changes nothing', async ({ page }) => {
    await page.goto('/?animate=0#/exercises/load-a')
    await t(page, 'from-RO').click()
    await expect(t(page, 'wrong')).toHaveText('Not Memory. Program counter has to send.')
    await expect(t(page, 'part-RAM')).toHaveAttribute('data-role', 'idle')
    await t(page, 'from-CO').click()
    await expect(t(page, 'wrong')).toHaveCount(0)
    await expect(t(page, 'part-PC')).toHaveAttribute('data-role', 'send')

    await page.goto('/?animate=0#/exercises/add-three')
    await t(page, 'option-LDA-15').click()
    await expect(t(page, 'wrong')).toContainText('LDA 15 would replace what is in A')
    await expect(t(page, 'asm-source')).toHaveValue(/; add the last number/)
  })

  test('a move travels before it is stored, and then the next step appears', async ({ page }) => {
    await page.goto('/?animate=1#/exercises/load-a')
    await t(page, 'from-CO').click()
    await t(page, 'to-MI').click()
    await t(page, 'btn-move').click()
    await expect(t(page, 'token-bus-MAR')).toBeVisible()
    await expect(t(page, 'btn-move')).toHaveText('Watch it move')
    await expect(t(page, 'caption-heading')).toHaveText('Stored')
    await expect(t(page, 'now')).toHaveAttribute('data-step', '2')
  })

  test('leaving an exercise gives back the program', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'example-each').click()
    await t(page, 'nav-exercises').click()
    await t(page, 'start-load-a').click()
    await expect(t(page, 'cell-0-value')).toHaveText('LDA 14')
    await t(page, 'nav-laboratory').click()
    await expect(t(page, 'cell-1-value')).toHaveText('OUT')
    await expect(t(page, 'dock-heading')).toHaveText('Ready to start')
  })
})

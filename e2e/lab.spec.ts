import { expect, test, type Page } from '@playwright/test'

const t = (page: Page, id: string) => page.getByTestId(id)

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

  test('the signals light up on the parts', async ({ page }) => {
    await page.goto('/?animate=0')
    await expect(t(page, 'pin-CO')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'pin-MI')).toHaveAttribute('data-on', '1')
    await expect(t(page, 'pin-RO')).toHaveAttribute('data-on', '0')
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
  test('each cycle says what it is for in one short line, with the real values', async ({ page }) => {
    await page.goto('/?animate=0')
    await expect(t(page, 'about')).toContainText('The program of the lecture')
    for (const [title, why] of [['Find the next command.', 'at address 0, so PC sends 0 to MAR'], ['Read the command.', 'Memory sends LDA 14 to IR'], ['Get ready', 'from 0 to 1'], ['Find the number.', 'at address 14'], ['Load the number in A.', 'Memory sends 30 to A']]) {
      await expect(t(page, 'step-title')).toContainText(title)
      await expect(t(page, 'step-why')).toContainText(why)
      await t(page, 'btn-primary').click()
    }
    await t(page, 'timeline-T5').getByRole('button').click()
    await expect(t(page, 'step-title')).toHaveText('Keep the sum in A.')
    await expect(t(page, 'guide-bar').locator('p')).toHaveCount(1) // nothing beside it
  })
  test('pointing at a command explains it', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'all-commands').click()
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
    await t(page, 'timeline-T3').getByRole('button').click()
    await expect(t(page, 'part-A')).toHaveAttribute('data-role', 'send')
    await t(page, 'btn-primary').click()
    await expect(t(page, 'part-A')).toHaveAttribute('data-role', 'idle')
  })
  test('only the address half of the command goes on the bus', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'timeline-T3').getByRole('button').click()
    await expect(t(page, 'part-IR')).toContainText('opcode')
    await expect(t(page, 'step-why')).toContainText('IR sends 14 (1110) to MAR')
    await expect(t(page, 'flow-bus')).toHaveText('0000 1110')
  })
  test('the line above the circuit resizes it, and a double click puts it back', async ({ page }) => {
    await page.goto('/?animate=0')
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
      perimeter: '2 × (8 + 5) = 26.', swap: 'Address 14 now holds 7. Address 15 holds 3.', store: '12 − 5 = 7.', skip: 'ADD was skipped, so A = 30.', addi: '7 + 20 = 27.' }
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
  test('explains every command with a program of its own', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'nav-instructions').click()
    const results: Record<string, RegExp> = {
      LDA: /A = 42.*A = 6/, LDI: /A = 14.*A = 99/, STA: /A = 9.*address 15 = 9.*A = 0.*A = 9/, OUT: /shows 3.*shows 8/,
      ADD: /A = 50 \+ 25 = 75.*A = 75 \+ 25 = 100/, SUB: /A = 90 − 35 = 55/, JMP: /shows 10.*next: address 1.*A = 10 \+ 10 = 20.*shows 20/,
    }
    await expect(t(page, 'instruction-list').locator('article')).toHaveCount(7)
    for (const [name, result] of Object.entries(results)) await expect(t(page, 'instruction-' + name)).toContainText(result)
    await expect(t(page, 'instruction-ADD')).toContainText('IR → MAR, then RAM → B, then ALU → A')
    await expect(t(page, 'recipes').locator('dt')).toHaveCount(5)
    await expect(t(page, 'other-commands')).toContainText('HLT')
    await expect(page.locator('body')).not.toContainText(/flag|carry\b(?! out)/i)
    await t(page, 'jump-others').click()
    await expect(t(page, 'other-commands')).toBeInViewport()
    await t(page, 'try-JMP').click()
    await expect(t(page, 'program-select')).toHaveValue('loop')
    await t(page, 'nav-instructions').click()
    await t(page, 'link-diagram').click()
    await expect(t(page, 'learn-page')).toBeVisible()
  })
})

test.describe('exercises', () => {
  test('are programs to write, and only that', async ({ page }) => {
    await page.goto('/?animate=0#/exercises')
    await expect(t(page, 'exercise-list').getByRole('button')).toHaveCount(16) // and the link to the solutions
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
    await expect(t(page, 'exercise-progress')).toHaveText('1 of 15 solved')
  })
  test('every solution can be read and run, and the student keeps their own program', async ({ page }) => {
    await page.goto('/?animate=0#/exercises')
    await t(page, 'open-task-add').click()
    await t(page, 'asm-source').fill('LDA 14\n14: 30\n15: 14')
    await expect(t(page, 'solution-task-add')).toBeHidden()
    await t(page, 'answer').locator('summary').click()
    await expect(t(page, 'solution-task-add')).toContainText('A = 30 + 14 = 44')
    await t(page, 'run-task-add').click()
    await expect(t(page, 'asm-source')).toHaveValue('LDA 14\nADD 15\nOUT\n\n14: 30\n15: 14\n')
    await t(page, 'speed').selectOption('100')
    await t(page, 'btn-run').click()
    await expect(t(page, 'display-text')).toHaveText('044')
    await t(page, 'back-to-task').click()
    await expect(t(page, 'asm-source')).toHaveValue('LDA 14\n14: 30\n15: 14')
    await t(page, 'nav-exercises').click()
    await expect(t(page, 'exercise-progress')).not.toContainText('solved') // looking is not solving
    await expect(t(page, 'solutions').locator('details')).toHaveCount(15)
    await t(page, 'solutions').locator('summary').nth(12).click()
    await expect(t(page, 'solution-task-count').locator('li')).toHaveText([/^ADD 15/, /^OUT/, /^JMP 0/])
    await t(page, 'run-task-count').click()
    await expect(t(page, 'goal')).toContainText('Solution of exercise 13')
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

  test('detail is shown only where something happens, and on pointing', async ({ page }) => {
    await page.goto('/?animate=0')
    const bits = (id: string) => t(page, 'part-' + id).locator('.bits')
    await expect(bits('PC')).toHaveCSS('opacity', '1')
    await expect(bits('A')).toHaveCSS('opacity', '0')
    await t(page, 'part-A').hover()
    await expect(bits('A')).toHaveCSS('opacity', '1')
    await expect(t(page, 'pin-CO').locator('path')).toHaveCount(1)
    await expect(t(page, 'pin-AO').locator('path')).toHaveCount(0)
    await expect(t(page, 'opcode-key')).toBeHidden()
    await t(page, 'all-commands').click()
    await expect(t(page, 'opcode-key')).toBeVisible()
  })

  test('the list of commands fits its panel', async ({ page }) => {
    await page.goto('/?animate=0')
    await t(page, 'write-code').click()
    const table = (await t(page, 'opcode-key').boundingBox())!, pane = (await page.locator('#program-pane').boundingBox())!
    expect(table.x + table.width).toBeLessThanOrEqual(pane.x + pane.width)
    for (const row of await t(page, 'opcode-key').locator('tbody tr').all()) expect((await row.boundingBox())!.height).toBeLessThan(40)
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

test.describe('pages', () => {
  test('there are four, and old addresses open the Simulator', async ({ page }) => {
    for (const old of ['breadboard', 'bench']) {
      await page.goto('/?animate=0#/' + old)
      await expect(t(page, 'learn-page')).toBeVisible()
    }
    await expect(page.locator('.lab-header nav a')).toHaveText(['Simulator', 'Exercises', 'Reference', 'CPU parts'])
    await expect(page.getByRole('group', { name: 'What to show' }).getByRole('button')).toHaveText(['Data path', 'History'])
    // A part opens its card, and the card leads to the same part on the page of parts.
    await t(page, 'part-MAR').click()
    await expect(t(page, 'part-drawer')).toContainText('MI stores an address')
    await page.getByRole('button', { name: 'All CPU parts' }).click()
    await expect(t(page, 'about-MAR')).toBeInViewport()
    await expect(t(page, 'parts-page').locator('article')).toHaveCount(11)
    await expect(t(page, 'parts-page').locator('.signal')).toHaveCount(15)
    await expect(page.locator('body')).not.toContainText(/74LS|flag|extended|microcode/i)
    // Nothing on the pages to read is small.
    for (const id of ['architecture', 'instructions']) {
      await t(page, 'nav-' + id).click()
      await expect(t(page, id === 'architecture' ? 'parts-page' : 'instructions-page')).toBeVisible()
      const smallest = await page.locator('.sheet').evaluate((el) => Math.min(...[...el.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize))))
      expect(smallest).toBeGreaterThanOrEqual(15)
    }
    await t(page, 'nav-architecture').click()
    await expect(page.locator('body')).not.toContainText(/breadboard|bench/i)
  })
})

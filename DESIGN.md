# CPU Lab desktop design

> An earlier design pass, kept for its measurements. The breadboard, state diagram, state table and advanced bench it mentions were removed on 28 December 2026.

**Decision** — Open on the circuit with a single clock control. Keep the editor one click away.

## Starting from the lecture

The design question was whether a student can point to the source, receiver and value at any clock cycle. The inputs for this concept were the single bus, the fetch sequence, the control states and the addition example in CPU-Fall26.pptx. I had seen the existing project, so this was a design exercise with a known baseline. No external examples were used for this pass.

1. **Observe.** Put the bus in the middle. Keep the components in fixed positions. Pair orange and blue with arrows and sender/receiver labels, so color alone never has to explain the direction.
2. **Step.** Keep Next cycle in reach. Show one transfer at a time. In the opening example, PC → MAR selects address 0. RAM[0] → IR fetches LDA 14. CE advances the PC locally. IR → MAR selects address 14. RAM[14] → A loads 30. This separates the instruction read from the data read.
3. **Inspect.** Keep the program and machine state across Simulator and Breadboard. Let students revisit a cycle, switch to the state diagram or table, and return to live execution.
4. **Experiment.** Open the source for edits. Use repeated addition for multiplication and an unconditional jump for a counter. SUB, STA, LDI and JMP are lab additions using the existing CPU signals. The lecture opcodes and fetch sequence stay intact.
5. **Assess.** Ask for a prediction before stepping. Compare it with the simulated register at a specific cycle. Give students a chance to correct the prediction using the visible evidence. Then change a program, read its bits and diagnose a bus conflict.
6. **Investigate.** Keep manual signals and individual edges together on the advanced bench. Reveal memory, timeline, phase details and trace when needed.

## Desktop benchmark

I compared three versions in Edge with the opening program at cycle 1. The baseline had a permanent editor, a program outline and several explanations of one transfer. A removed the repeated information while retaining the editor and the full row of state cards. B moved the editor behind Edit program and condensed the states into selectable markers.

| Desktop viewport | Original | A · trimmed | B · circuit first |
|---|---:|---:|---:|
| 1280 × 720 | 942 × 360 · 37% | 942 × 455 · 46% | 1248 × 570 · 77% |
| 1440 × 900 | 1054 × 443 · 36% | 1054 × 561 · 46% | 1408 × 740 · 80% |
| 1920 × 1080 | 1514 × 623 · 45% | 1514 × 741 · 54% | 1888 × 920 · 84% |

Figures are the simulator SVG bounding rectangle in CSS pixels and its share of the browser viewport, rounded. This includes whitespace. As a separate legibility check, the diagram’s Program counter label at 1280 × 720 grew from 10.4 px to 12.6 px in A and 16.4 px in B, using font size times the SVG screen scale. The breadboard in B has a 1246 × 568 viewport at that size. Its fixed proportions leave side margins. The module title is 12.7 px and fine chip markings still benefit from zoom.

**B wins for demonstrations** on all three screens. Both designs take one click to advance the clock. A wins for immediate editing and comparing future signal combinations. B costs one click to reveal the editor, and the full set of signals is available through State table. The live transfer stays visible in either case.

These measurements test layout and interaction costs. They cannot establish a learning gain. A student study could ask learners to distinguish the two LDA reads, identify exactly when A becomes 44 and predict PC before and after JMP. Measure first-attempt accuracy and time to locate each transfer.

## Screens at 1280 × 720

[Original](design-screenshots/basesim1280.png) · [A – trimmed](design-screenshots/trimsim1280.png) · [B – implemented](design-screenshots/laboratory1280.png)

![Implemented simulator](design-screenshots/laboratory1280.png)

[Breadboard](design-screenshots/breadboard1280.png) · [Prediction exercise](design-screenshots/exFinal.png) · [Advanced bench](design-screenshots/benchFinal.png)

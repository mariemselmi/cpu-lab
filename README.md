# 8-bit CPU Laboratory

An interactive, microinstruction-level simulator of Ben Eater's 8-bit breadboard computer.
Every register, the shared bus, the clock and the microprogrammed control unit are simulated;
the interface shows them as a breadboard bench and as an architecture schematic, and lets you
drive the machine automatically (from the microcode ROM) or by hand (one control signal at a time).

The simulation engine in `src/cpu` is plain TypeScript with no dependency on React or the DOM.

## Running

Requires Node.js 20 or later.

```bash
npm install
npm run dev
```

Open http://localhost:5183.

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Engine unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright; run `npx playwright install chromium` once) |
| `npm run test:all` | Both |

## Using the laboratory

Two pages show the same machine, with the same program, clock cycles and controls: **Diagram** (the first page), a simplified data path, and **Breadboard**, the layout of Ben Eater's video series. Both are read in three steps:

1. **Program.** Click a ready-made program, or *My own program*.
2. **Code.** The editor checks every line as you type and shows the memory address of each one. *Commands* lists the instruction set; click a command to insert it. Changed text must be loaded with **Load program** (`Ctrl+Enter`). Your version of each program is kept in the browser, and *Restore original* restores a ready-made one. To test an answer, enter the *Expected result* and press **Check**: the program runs on a separate copy of the machine. *Save* / *Open* exchange programs.
3. **Run.** **Next cycle** (`C`) carries out one clock cycle, **Play** (`Space`) runs at the chosen speed (*Slow* stops before and after every move, long enough to read it), the `I` key completes the instruction, *Back one* (`B`) undoes a cycle and *Restart* (`R`) begins again.

The states of the current command are drawn under the clock signal, each with the transfer it makes and the value it moves; click a finished cycle to look at it again. In the diagram the value travels along the bus from the part that sends it (orange) to the part that stores it (blue). The guide at the top says what this cycle is for. **History** lists every cycle so far with the contents of each register. Click any part for a short explanation; **Help** opens a short tour.

**Reference** lists the three commands, how a program is written, every signal, and a few commands of other CPUs. Nothing runs there.

**Exercises** are eight short tasks. A green box says the one thing to do now: choose who sends and who stores, pick a command, change a number, or play. A wrong pick is explained and changes nothing. Leaving an exercise brings back your own program.

**Advanced bench** (under *More*) has every instrument: breadboard and schematic, manual control of every signal, single clock edges, the memory table, the machine state and the execution trace.

## The lecture's CPU

The interface follows the final course lecture (`CPU-Fall26.pptx`): three commands and a control unit with three flip-flops and six states, a to f.

| Command | Opcode | a 000 | b 001 | c 010 | d 011 | e 100 | f 101 |
|---|---|---|---|---|---|---|---|
| `LDA a` | 0000 | `CO MI` | `RO II` | `CE` | `IO MI` | `RO AI` | |
| `ADD a` | 0001 | `CO MI` | `RO II` | `CE` | `IO MI` | `RO BI` | `EO AI` |
| `OUT` | 0010 | `CO MI` | `RO II` | `CE` | `AO OI` | | |

A command returns to state a after its last state, so LDA takes five cycles, ADD six and OUT four. The *States* tab is the lecture's state diagram and *State table* its table; both mark the present state. Unit tests compare the table with the slide row by row, the arrows with the table, and the slide's D0 equation with every row. `BO` is in the lecture, but no command uses it.

Each ready-made program is a small lesson (`src/content/lessons.ts`): a goal with number boxes, one sentence on how three commands reach it, and a guide (`src/content/guide.ts`) that titles every clock cycle. The boxes and the code are two views of the same text. The *Reference* page lists the commands, the notation and the signals.

Data is written `14: 30`, and a program is over after its last command. This layer is `src/content/course.ts` (commands, states, assembler messages, programs) and `src/content/commands.ts` (explanations). To add a command later, add it to `COURSE_INSTRUCTIONS` and `EXECUTE` there. The sections below describe the engine in `src/cpu`, which models a larger machine. One thing was added to it for the lecture: a command takes as many states as its microprogram is long (`stepCount` in `controlUnit.ts`). For the original programs that is always five, as before. The pages that used its other features are in `archive/`, outside the app.

## CPU architecture (engine)

| Component | Width | Signals | Notes |
|---|---|---|---|
| Program counter | 4 | `CO` out, `CE` count, `J` load | Wraps 15 → 0. `J` has priority over `CE`. Drives bus bits 3–0 only. |
| Memory address register | 4 | `MI` | Captures bus bits 3–0; outputs go directly to the RAM address inputs. |
| RAM | 16 × 8 | `RO` out, `RI` write | Instruction/data labels are annotations only. |
| Instruction register | 8 | `II` in, `IO` out | Captures 8 bits; outputs only the operand (bits 3–0). Opcode goes directly to the control ROM. |
| Register A | 8 | `AI`, `AO` | Also feeds the ALU directly. |
| Register B | 8 | `BI` | Feeds the ALU directly; never drives the bus. |
| ALU | 8 | `EO` out, `SU` (+ `X2 X1 X0` in extended mode) | Combinational; never modifies A or B. |
| Flags register | 2 | `FI` | CF, ZF. Outputs are address bits of the control ROM. |
| Output register | 8 | `OI` | Drives the sign + 3-digit seven-segment display. |
| Clock | – | `HLT` | Manual pulse, single edge, or free-running 0.5–200 Hz. |
| Control unit | – | – | Step counter T0–T4 and microcode ROM. |
| Bus | 8 | – | Undriven / driven / contention; see below. |

### Clock and edge semantics

One clock cycle = one microstep, evaluated as a pipeline (`src/cpu/CPU.ts`):

1. the control unit produces the control word (combinational: flags, opcode, step → ROM);
2. the ALU computes; enabled outputs drive the bus;
3. the bus is resolved and checked;
4. pending register updates are computed from the pre-edge state;
5. **rising edge** – all enabled registers capture simultaneously;
6. **falling edge** – the step counter advances (it is clocked by the inverted clock).

`HLT` gates the clock: no edge occurs while it is asserted.

### Bus semantics

| Enabled outputs | State | Effect |
|---|---|---|
| none | undriven | value is undefined (`null`), not zero; a register load is reported (`UNDRIVEN_LOAD`) and inhibited |
| one | driven | lines the source does not drive (PC and IR drive only bits 3–0) read 0, as with the pull-down resistors on the board |
| two or more | contention | value undefined; `BUS_CONTENTION` names the sources; all loads from the bus are inhibited |

### Control signals

Control-word bit order (MSB first), identical to the original EEPROM sketch:

`HLT MI RI RO IO II AI AO EO SU BI OI CE CO J FI`

| Signal | Meaning | Signal | Meaning |
|---|---|---|---|
| `HLT` | halt the clock | `EO` | ALU out |
| `MI` | MAR in | `SU` | subtract |
| `RI` | RAM in (write) | `BI` | B in |
| `RO` | RAM out | `OI` | output register in |
| `IO` | instruction register out (operand) | `CE` | program counter enable (count) |
| `II` | instruction register in | `CO` | program counter out |
| `AI` | A in | `J` | jump (program counter load) |
| `AO` | A out | `FI` | flags in |

Polarity: the simulator uses logical values (asserted = the effect happens). On the hardware
`MI RO IO II AI AO EO BI CO J FI` are active-low at the chips and pass through inverters; this is
recorded in `SIGNAL_INFO` (`src/cpu/controlUnit.ts`).

Extended mode adds `X2 X1 X0` (control-word bits 18–16): ALU function-select lines.

## Instruction set of the engine (compatibility mode)

| Mnemonic | Opcode | T2 | T3 | T4 |
|---|---|---|---|---|
| `NOP` | 0000 | – | – | – |
| `LDA a` | 0001 | `IO MI` | `RO AI` | – |
| `ADD a` | 0010 | `IO MI` | `RO BI` | `EO AI FI` |
| `SUB a` | 0011 | `IO MI` | `RO BI` | `EO AI SU FI` |
| `STA a` | 0100 | `IO MI` | `AO RI` | – |
| `LDI n` | 0101 | `IO AI` | – | – |
| `JMP a` | 0110 | `IO J` | – | – |
| `JC a` | 0111 | `IO J` if CF = 1, else – | – | – |
| `JZ a` | 1000 | `IO J` if ZF = 1, else – | – | – |
| `OUT` | 1110 | `AO OI` | – | – |
| `HLT` | 1111 | `HLT` | – | – |

Fetch, common to all: T0 `CO MI`, T1 `RO II CE`. Opcodes 1001–1101 are unassigned (fetch only).
Every instruction takes five clock cycles because the step counter is reset at step 5.

Flags: CF is the adder's carry out, ZF is set when the 8-bit result is zero; both are captured only with `FI`.
Subtraction is `A + NOT(B) + 1`, so after `SUB` CF = 1 means *no* borrow.

## Microcode

`src/cpu/microcode.ts` transcribes `UCODE_TEMPLATE` and `initUCode()` from
`beneater/eeprom-programmer/microcode-eeprom-with-flags`: one template, copied for the four flag
conditions (index = ZF·2 + CF), then patched for `JC` / `JZ`. A unit test compares the
compatibility configuration against that construction cell by cell.

## Compatibility mode and extended mode

**Compatibility** is the original machine and is immutable: eleven instructions, original ROM, add/subtract ALU.

**Extended** is a separate configuration (saved in `localStorage`) built from four independent layers:

1. **ALU functions** – `MUL AND OR XOR NOT INC DEC SHL SHR` (MUL is the low eight bits of the product; it is not in the original hardware), plus user-defined operations written as formulas over `A` and `B` (`+ - & | ^ ~ << >>`, parentheses, constants). Formulas are parsed and interpreted by `src/cpu/aluExpression.ts`; nothing is passed to `eval`.
2. **Selector signals** – `X2 X1 X0 SU` form a 4-bit function selector; a table maps selector codes to functions. Codes 0000/0001 stay add/subtract.
3. **Decoding** – `AND`, `OR`, `XOR`, `MUL` use the free opcodes 1001–1100 (remove one to make room for your own operand-taking instruction). Because the remaining operations do not fit in the 4-bit opcode space, opcode **1101 is an explicit extension prefix**: `1101 ssss` selects one of sixteen operand-less instructions by a secondary opcode (`NOT INC DEC SHL SHR` by default).
4. **Microcode** – every ROM cell is editable, per flag condition or for all four.

Switching modes never changes CPU state.

## Example programs

The interface offers add (default), add three numbers, multiply by adding and show each sum (`src/content/course.ts`). The engine's own examples are in `src/cpu/programs.ts`.

Assembler syntax: `LDA 14`, labels (`loop:`), `14: 28`, comments with `;` or `//`,
numbers in decimal, `0x`, `$` or `0b`.

## Project structure

```text
src/
  cpu/            simulation engine (no UI dependencies)
    types.ts        state, signals, configuration types
    registers.ts    state construction, reset, formatting
    memory.ts       RAM helpers, program file format
    alu.ts          ALU operations and function selection
    aluExpression.ts  parser/interpreter for custom ALU formulas
    bus.ts          bus drivers and resolution
    controlUnit.ts  ROM lookup, signal reference
    microcode.ts    original ROM, compatibility/extended configurations
    instructionSet.ts  instruction definitions, decoder
    CPU.ts          evaluate / risingEdge / fallingEdge pipeline, CPU class
    clock.ts        free-running clock generator
    assembler.ts    two-pass assembler
    explain.ts      generated microstep explanations
    programs.ts     example programs
  stores/labStore.ts   application state (Zustand); calls the engine
  components/
    learn/          the Diagram and Breadboard pages: program pane, cycle track, data-path diagram, run controls
    workspace/      breadboard view, schematic view, pan/zoom, SVG parts
    control/        toolbar, control-signal strip and diagnostics, trace
    inspectors/     microstep explanation, state table, inspector
    memory/ editor/
  exercises/      the exercises and their player
  pages/          one file per page
  content/        the course: commands, programs, explanations, component reference
  tests/          engine unit tests
e2e/              Playwright tests
```

## Design decisions

- **Functional engine.** `evaluate(state, ctx)` derives everything combinational; `risingEdge` / `fallingEdge` return new states. Manual and automatic mode share these functions and differ only in where the control word comes from, which a unit test exploits to show equivalence.
- **Derived, not stored.** The control word, bus value and `halted` are computed from state on demand rather than stored, so they cannot go stale.
- **Faults do not stop the clock.** On a bus fault the edge still happens; only captures from the bus are inhibited. Free-running execution pauses so the fault can be read.
- **History as snapshots.** Each rising edge records the pre-edge state and its evaluation (max 4000). Trace inspection renders a snapshot through the same views as the live machine.
- **Custom SVG instead of React Flow.** The breadboard is a fixed physical layout, not a node graph the user rearranges; hand-drawn SVG gives exact control over chips, LEDs and jumpers with one fewer dependency. Pan/zoom is ~80 lines in `Workspace.tsx`.
- **Animation is presentation only.** A clock step with animation on shows the pending transfer (taken from the evaluation: source, value, destinations), then applies the same rising edge as without animation. Tests run with `?animate=0`; one test covers the animated path.
- **Mode switching.** To manual: state kept, step counter held, switches take over. To automatic: state kept, step counter reset to T0 so execution resumes with a fetch at PC.
- **Fonts** (IBM Plex Sans / Mono) are bundled via `@fontsource`; the app makes no network requests.

## Tests

- `src/tests/cpu.test.ts`, `src/tests/extended.test.ts` – 94 engine tests: PC increment/wrap/jump, MAR nibble capture, RAM read/write gating, IR, A, B, ALU add/subtract/overflow, flags, output latch, bus contention, undriven bus, conditional jumps for all flag combinations, HLT, microcode sequences, the demonstration program (42, and other operands), manual/automatic equivalence over every example program, extended ALU, custom formulas (including rejection of non-grammar input), assembler, program files, explanations.
- `src/tests/checkProgram.test.ts` – the answer check, the course's commands and programs, the refused commands, and the exercises' definitions.
- `e2e/lab.spec.ts` – browser tests: the guided programs and their number boxes, the Reference page, every exercise, slow playing and pausing, writing and checking programs, and the Diagram, Breadboard and Advanced bench pages.

## Verification against the references

Checked directly against source files fetched from the references:

- control-word bit assignments, microcode for all opcodes and flag conditions (`microcode-eeprom-with-flags.ino`);
- display digit patterns, leading zeros and the sign digit (`multiplexed-display.ino`);
- parts lists per module (eater.net module pages).

Not machine-verified (the videos and schematic images could not be read; these follow my understanding of the published design):
the step counter being clocked on the inverted clock, bus pull-down resistors, which registers the reset line clears, and the
active-low polarity of individual control lines.

## Limitations

- Logical, synchronous simulation: no propagation delay, setup/hold or analogue effects; on a bus fault real parts would latch garbage, the simulator inhibits the load.
- Clock, reset and power wiring is not drawn; control wiring is drawn as one bundle; bus jumpers are routed straight.
- The RAM programming DIP switches are replaced by the memory table.
- Step Back restores CPU state only, not edits to memory or microcode made in between; history is capped at 4000 cycles.
- The display has unsigned, signed and hexadecimal modes; binary is read from the output register LEDs.
- On narrow screens the panels stack vertically; the circuit stays pannable/zoomable rather than being reflowed.
- Extended configuration is stored per browser; it is not included in exported program files.

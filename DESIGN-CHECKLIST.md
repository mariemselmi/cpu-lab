# What makes a site look AI-made, and what CPU Lab does instead

These are recurring complaints in design articles, not a standard. Most of the authors sell design work,
so treat the list as a set of warnings. The first test for any element: does it tell the student something?

| Sign | Did CPU Lab have it? | Now |
|---|---|---|
| Purple, blue or indigo gradients, glowing shapes | No | Still none |
| Cream background with muted accents, the second default | Partly: off-white and dusty teal | White sheet, black ink, one blue |
| Colours chosen for mood | Yes: teal, mint and pale blue boxes | Blue = you are here (pale) or click next (strong). Orange = sends. Green = stores. Answers are marked with a tick or a cross as well as a colour |
| Default fonts (Inter, and the usual alternatives) | Yes: IBM Plex | Atkinson Hyperlegible, made so that 0 and O, 1 and l cannot be confused |
| Everything in a rounded card, cards inside cards | Yes, on every page | Rules and spacing. A box is only drawn around a real part of the CPU, the code, or a control |
| The same corner radius and border everywhere | Yes | Square corners. Thin lines are wires, thick lines are active |
| Coloured line down the left of a box | Yes: the explanation bar | Plain text under the timing diagram |
| Small uppercase labels above headings | Yes: CODE, YOUR CODE | Normal headings |
| Pill badges and chips | Yes: "sends", "stores", the state routes | Plain coloured words |
| Numbers in decorative circles | Yes: exercise list | A numbered problem sheet |
| Pulsing buttons, fade-ins, decorative motion | Unused pulse left in the styles | Removed. The only motion is a value moving, or bit weights appearing when you point at a part |
| Drop shadows and glass effects | Yes: menus and tips | None on the main pages |
| Dots between words, two-word fragments | Yes: "Left column · RAM address" | Full sentences |
| Pictures unrelated to the product | No | The pictures are the product: clock signal, eight bus wires, flip-flops, seven-segment digits |
| Sales talk, invented numbers or quotes | No | Still none |

## The idea behind the look

A ban list alone leads to the next default, so the design follows one real object: the **chip datasheet**.
Datasheets explain hardware with black rules, tables and timing diagrams.

- The clock cycles are a timing diagram. The value is on the bus while the clock is low, and is stored at the rising edge.
- The bus is eight wires. A wire carrying 1 is thick and orange.
- A register is a row of flip-flops. A filled one holds 1. Point at a part to see what each bit is worth.
- The breadboard keeps its realistic look, because it shows a physical object.

## Sources

- [60+ signs of AI slop in UI design](https://supercharge.design/blog/60-signs-of-ai-slop-in-ui-design), Supercharge Design
- [LLM UI smells, and the half a checklist cannot fix](https://yage.ai/share/llm-ui-smells-two-step-audit-en-20261212.md), Superlinear Academy (marked by its publisher as AI generated)
- [AI slop web design guide](https://www.925studios.co/blog/ai-slop-web-design-guide), 925 Studios
- [Why every AI-built website looks the same](https://dev.to/alanwest/why-every-ai-built-website-looks-the-same-blame-tailwinds-indigo-500-3h2p), DEV Community (search summary only)

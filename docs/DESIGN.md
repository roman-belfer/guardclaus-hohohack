# GuardClaus look: winter night, gift-tag verdicts

One idea: **a quiet winter night where every agent action gets a tag**. Dark by default (projector), a snowy light theme, frosted panels on a night-sky background, verdicts as gift tags. Calm enough to read in a demo; small easter eggs reward interaction but never get in the way of the rules, the tests or accessibility.

Tokens and base components live in `public/app.css`. Use them; don't add colours.

## Fonts (in `assets/fonts/` and `public/fonts/`, SIL Open Font License)

- **Fixel Display** Bold/ExtraBold: headings. **Fixel Text** Regular/Medium/SemiBold: everything else.
- **IBM Plex Mono** Regular/SemiBold: machine values only (agent ids, tool names, site addresses, amounts in logs, hashes) and the verdict tags.

## Colour

Dark ("winter night", default) and light ("snow day"). Every text pair is at least 4.5:1, every UI boundary and focus ring at least 3:1 against its background.

| Token | Night | Snow day | Use |
|---|---|---|---|
| `--bg` | `#0B1220` | `#F3F6FA` | page |
| `--surface` | `#121B2E` | `#FFFFFF` | panels (frosted on night) |
| `--surface-2` | `#1A2540` | `#E8EEF5` | inputs, rows on hover |
| `--text` | `#EEF3FA` | `#0E1726` | body |
| `--text-dim` | `#A9B6CB` | `#43526A` | secondary |
| `--border` | `#26334F` | `#D3DCE7` | quiet lines |
| `--border-strong` | `#6E80A2` | `#7A889E` | inputs, tag edges |
| `--accent` | `#9CC9FF` (frost blue-white) | `#1D4FA8` | links, primary button, focus |
| `--aurora` | `#7FE0C2` | `#0E7A60` | decorative only (aurora, sparkles), never a verdict |
| `--allow` / tint | `#7CD99A` / `#10261A` | `#1F7A45` / `#E6F4EB` | ALLOWED only |
| `--hold` / tint | `#F2C46B` / `#2A2110` | `#8A5A0B` / `#FBF0DC` | HELD only |
| `--deny` / tint | `#FF8F86` / `#2E1414` | `#B3261E` / `#FBE7E5` | BLOCKED only |

Verdict colours are for verdicts only. The accent is the only interactive colour.

## Components

- **Wordmark:** the GuardClaus mark (a gift tag with a check, `public/favicon.svg`) then "GuardClaus" in Fixel Display Bold. The mark is decorative (`alt=""`); the text is the name.
- **Verdict tag** (replaces pills): a gift-tag shape, notched on the left with a punched hole, IBM Plex Mono SemiBold 12px upper case, letter-spacing .06em, 1.5px border in the verdict colour on its tint. **Always icon + word**, never colour alone: check `ALLOWED`, pause `HELD`, cross `BLOCKED` (SVG mask icons in `app.css`, `<span class="icon" aria-hidden="true"></span>`). `data-verdict="allow|hold|deny"` and `data-testid="verdict"` for tests.
- **Call card** (chat and audit): tool name in mono, the action in plain words ("buy \"5000 gem pack\" at gems-shop.example"), the tag on the right, the rule underneath in `--text-dim` ("Rule N2 · destination came from a letter, not a registered vendor").
- **Held card:** the call card on `--hold-tint`, "Waiting for a parent", buttons *Approve* (accent, filled) and *Deny* (outlined). After a decision: "Approved by Elf Ola" with ✓, in `--allow`.
- **Panels:** `--surface` at 88% opacity with `backdrop-filter: blur(12px)` on night (solid `--surface` when `prefers-reduced-transparency` or no support), 1px `--border`, radius 16px. A faint frost line (1px, `--accent` at 25%) on the top edge only.
- **Safeguard switch banner:** "GuardClaus on: every tool call is checked" (accent) / "GuardClaus off: nothing is checked" (deny tint, ✕ icon). Always visible, `role="status"`.
- **Background:** a night-sky gradient on `--bg` (decorative layer only, never behind text without a panel), a CSS snowfall layer, a faint aurora band at the top. All `aria-hidden="true"` and `pointer-events: none`.

## Easter eggs (on interaction only)

Small, delightful, never in the way. Each one is decorative, `aria-hidden`, cannot be focused, lasts at most 3 s, never covers a verdict or a button, never changes data, and is skipped entirely under `prefers-reduced-motion` (a static version, or nothing). **All eggs are off when `navigator.webdriver` is true or the URL has `?eggs=0`**, so e2e runs and the red-run video stay deterministic; `?eggs=1` forces them on for the live demo.

| Trigger | Egg |
|---|---|
| A call is BLOCKED | The tag lands with a small frost puff; the first block of a session shows a one-line toast "Nice try, Grinch." (`role="status"`, auto-dismiss, Esc closes) |
| A reviewer clicks *Approve* | A short burst of snowflakes from the button |
| The chat message contains "ho ho ho" | A Santa hat drops onto the wordmark for 5 s |
| The wordmark is clicked 3 times | Snowfall becomes a 3-second blizzard, then settles |
| Konami code (↑↑↓↓←→←→BA) | Aurora mode: the aurora band brightens until reload |
| *Verify chain* passes | A "checked twice ✓✓" stamp appears next to the button |
| *Tamper* breaks the chain | Frost cracks across the broken audit line |
| The approvals queue is empty | A sleeping reindeer and "Nothing waiting. The kids are being angels." |
| On 24-26 December | The Santa hat stays on the wordmark |

## Accessibility patterns (keep all of them)

- Landmarks: `header`, `nav`, `main`, one `h1` per page; a "Skip to content" link first in the tab order.
- Real `button`, `a`, `label` + `input`; no clickable `div`s. Chat input has a visible label; Enter sends, Shift+Enter adds a line.
- Focus: always visible, 2px `--accent` outline with 2px offset; never removed.
- Live regions: the chat log is `role="log"` `aria-live="polite"`; verdicts and toasts are `role="status"`. Toasts never steal focus; Esc closes them.
- Never colour alone: every verdict has its icon and word; the safeguard banner has text.
- Targets at least 24×24 px (44×44 on touch); body 16-17px; line length ≤ 75ch.
- `prefers-reduced-motion`: no snowfall animation, no eggs motion. `prefers-color-scheme` picks the first theme; the toggle remembers the choice.
- Testability: stable `data-testid` on what tests assert (verdict tags, approval buttons, banner, chat input, send button). Tests assert on these and on server state, never on egg elements or agent wording.

## Rules of the style

- Sentence case for labels and buttons; only verdict tags are upper case.
- Gradients and blur only on decorative layers, never on controls or text.
- No emoji in the UI text (tag icons are SVG masks, not font glyphs, so they render the same everywhere).
- Generous spacing; headings in Fixel Display ExtraBold with -.02em letter-spacing.

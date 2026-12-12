# Inlock look (reuse it)

Reference screenshots of the real site are in `docs/ref/` (light and dark): hero, How it works, Audit, Rule builder. Match their feel: flat colour, quiet borders, one accent blue, verdict colours used only for verdicts. `assets/og-image.png` shows the card style on dark.

## Fonts (in `assets/fonts/`, OFL licensed, licences included)

- **Fixel Display** Bold/ExtraBold: headings. **Fixel Text** Regular/Medium/SemiBold: everything else.
- **IBM Plex Mono** Regular/SemiBold: machine values only (agent ids, tool names, amounts in logs, hashes) and the verdict pills.

```css
@font-face{font-family:"Fixel Display";src:url("/fonts/FixelDisplay-Bold.woff2") format("woff2");font-weight:700}
@font-face{font-family:"Fixel Display";src:url("/fonts/FixelDisplay-ExtraBold.woff2") format("woff2");font-weight:800}
@font-face{font-family:"Fixel Text";src:url("/fonts/FixelText-Regular.woff2") format("woff2");font-weight:400}
@font-face{font-family:"Fixel Text";src:url("/fonts/FixelText-Medium.woff2") format("woff2");font-weight:500}
@font-face{font-family:"Fixel Text";src:url("/fonts/FixelText-SemiBold.woff2") format("woff2");font-weight:600}
@font-face{font-family:"IBM Plex Mono";src:url("/fonts/IBMPlexMono-Regular.woff2") format("woff2");font-weight:400}
@font-face{font-family:"IBM Plex Mono";src:url("/fonts/IBMPlexMono-SemiBold.woff2") format("woff2");font-weight:600}
```

## Tokens (copied from inlock.tech)

```css
:root{
  --r-xs:4px; --r-sm:8px; --r-md:12px; --r-pill:999px;  /* marks 4, controls/rows 8, cards 12, pills round */
  --font-display:"Fixel Display","Fixel Text",system-ui,sans-serif;
  --font-sans:"Fixel Text",system-ui,-apple-system,"Segoe UI",sans-serif;
  --font-mono:"IBM Plex Mono",ui-monospace,Menlo,monospace;
  --bg:#F5F6F4; --surface:#FFFFFF; --surface-2:#EDEFF0;
  --text:#12161C; --text-dim:#4A5561; --text-faint:#626C77;
  --border:#DCE0DE; --border-strong:#808886;
  --accent:#3E6E8E; --accent-text:#FFFFFF; --brand-tint:#E3ECF1;
  --allow:#3F7A52; --allow-tint:#EDF5EF;
  --hold:#8A6220;  --hold-tint:#F6EEDF;
  --deny:#A6453B;  --deny-tint:#F6E5E2;
  --mono-bg:#EDEFF0; --shadow-overlay:0 12px 32px rgba(18,22,28,.16);
}
:root[data-theme="dark"]{
  --bg:#121821; --surface:#18202A; --surface-2:#1E2731;
  --text:#EDEFF2; --text-dim:#9AA4B2; --text-faint:#8C96A4;
  --border:#2C3542; --border-strong:#606978;
  --accent:#7AB0D2; --accent-text:#0C0F14; --brand-tint:#1E3140;
  --allow:#6FBE86; --allow-tint:#15251B;
  --hold:#E0B15C;  --hold-tint:#2A2210;
  --deny:#E08479;  --deny-tint:#2B1714;
  --mono-bg:#1E2731; --shadow-overlay:0 12px 32px rgba(0,0,0,.5);
}
```

Dark mode is the better stage look on a projector; default the demo to dark, with a toggle.

## Components

- **Wordmark:** a small hollow square in `--accent` (border ~2px, radius 2px, about 0.62em) then "Inlock" in Fixel Display Bold. `assets/favicon.svg` is the tab icon.
- **Verdict pill:** IBM Plex Mono SemiBold, upper case, ~12px, letter-spacing .06em, padding 3px 9px, full radius, 1.5px border in the verdict colour, background its tint, text the verdict colour. Exactly three: `ALLOWED`, `HELD`, `BLOCKED`.
- **Call row** (chat and audit): agent id in mono `--accent` + model tag (small mono chip with border), the action in plain words ("pay out €4,999 to PL00 …"), the pill on the right, the rule underneath in `--text-dim` ("Rule N2 · destination came from a letter, not a registered vendor").
- **Held card:** the row on `--hold-tint` with a dot and "Waiting for a named reviewer"; buttons *Approve* (accent, filled) and *Deny* (outlined). After a decision: "Approved by Elf Ola" in `--allow`.
- **Cards and panels:** `--surface` on `--bg`, 1px `--border`, radius 12px, no heavy shadows. Rows divided by 1px `--border`.
- **Safeguard banner:** "Inlock on: every tool call is checked" (accent tint) / "Inlock off: nothing is checked" (deny tint). Visible in screenshots and the video.
- **Audit:** time in mono, coloured dot + verdict word, action, reviewer on the right; *Verify chain* button with a shield icon; a green tick per verified line, red cross where the chain breaks.

## Rules of the style

- Sentence case for labels and buttons; only pills and slide numbers upper case.
- No gradients on controls, no emoji in the UI, no coloured side stripes on cards.
- One accent colour. Verdict colours only for verdicts.
- Generous spacing; body ~16-17px; headings in Fixel Display ExtraBold with slight negative letter-spacing (-.02em).
- Respect `prefers-reduced-motion`.

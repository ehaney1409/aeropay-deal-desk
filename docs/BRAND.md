# Aeropay brand for the Deal Desk app (internal use)

These tokens were read from aeropay.com's live stylesheet on 2026-12-03, using its CSS custom properties and computed styles.
The logo files in `docs/brand/` were supplied by Eric for internal Aeropay use; do not alter the artwork.
**This replaces the green theme in VISION.md.** Keep VISION.md's layout and behavior.

## The feel
Calm, paper-toned and airy. Warm off-white "papergrain" grounds, deep slate ink, and **aero aqua** as the single
signature accent. Big headings at regular weight (400), not bold. Soft 1–2px neutral outlines instead of heavy fills.
Pastel brand tints (aqua, contrail blue, sunburst, twilight purple, signal green) are for status fills and gradients.
Never use them as text colors on white, because they fail contrast.

## Color tokens (paste into `:root`)
```css
:root{
  /* grounds */
  --paper:#FCFCF9;          /* --color--light-papergrain: page background */
  --paper-2:#F6F6F1;        /* --color--papergrain: alternate bands, table stripes */
  --paper-3:#ECECE8;        /* --color--dark-papergrain: pressed/hover */
  --surface:#FFFFFF;        /* cards */
  --neutral-fill:#F6F6F6;
  /* ink */
  --ink:#202A35;            /* --color--text: all primary text, header band */
  --ink-2:#313A52;          /* --color--dark-box-bg: dark cards */
  --text-2:#545456;         /* --color--interface-text */
  --muted:#687782;          /* --color--subline-dark: labels, captions */
  --line:#D4DADE;           /* --color--box-outline-neutral: borders */
  --line-2:#B2B9BF;         /* --color--subline */
  /* signature accent */
  --aqua:#64DFEB;           /* --color--aero-aqua: accent fills, focus rings, chart highlight. NOT body text on light */
  --aqua-lt:#C4F2F6;        /* aqua light-1: selected rows, approve pill fill */
  --aqua-dk:#2D6368;        /* aqua dark-2: accent TEXT, links, primary buttons (white text) */
  --aqua-dk1:#459EA6;
  /* supporting palette */
  --blue:#8F9CE5;  --blue-lt:#CCD1EE;  --blue-dk:#4B537E;    /* contrail blue */
  --sun:#F2C86B;   --sun-lt:#F6E0B0;   --sun-dk:#716345;     /* sunburst yellow */
  --violet:#CAC1DD;--violet-lt:#EDE8F8;--violet-dk:#857C99;  /* twilight purple */
  --green:#7FDCC8; --green-lt:#BDECE1; --green-dk:#43675F;   /* signal green */
  --red:#A8322B;   --red-lt:#F8E1DE;                          /* not in brand: errors and Decline only */
}
```
Brand gradients, for hero art or charts only: aqua `#58DCE6 → #A3EAEF`, blue `#8F9CE5 → #A0BFEC`,
green `#69DFB2 → #A5E0CD`, purple `#BCA9E8 → #D7CDE5`, yellow `#F7C24B → #FFDA87`.

## Status mapping (always pair color with the word)
| Status | Fill | Text |
|---|---|---|
| Approve within policy | `--aqua-lt` | `--aqua-dk` |
| Escalate | `--sun-lt` | `--sun-dk` |
| Revise terms | `--violet-lt` | `#5E5672` |
| Decline as proposed | `--red-lt` | `--red` |
| Trigger chip | `--paper-2` with `--line` border | `--ink` |
| Margin bar: ≥ floor / below / negative | `--aqua-dk1` / `--sun` / `--red` | n/a |

## Type
Aeropay's site uses **Saans** (a licensed variable font, not on Google Fonts). Use this stand-in:
```html
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
```
- Headings: `'Inter Tight'`, **weight 400–500**, tight tracking (-0.01em). The site's H1 is about 63px and its H2 about 42px, both at weight 400.
- Body: `'Inter'` 16px / 1.5, color `--ink`.
- Labels and captions: 13–14px, `--muted`.
- Numbers: `font-variant-numeric: tabular-nums`.

## Components
- **Header:** a `--ink` (#202A35) band with the white-on-dark treatment. Place `docs/brand/aeropay-wordmark.svg` on a small `--paper` rounded chip at the left, because the wordmark is black.
  Then the title "Deal Desk", a policy-version chip (`--aqua` dot plus text), and KPI tiles on `--ink-2`.
- **Tabs:** text tabs on the band. The active tab gets a `--paper` background joining the page, plus a 3px `--aqua` underline.
- **Cards:** `--surface`, 1px `--line` border, radius 14px, no heavy shadow (at most `0 1px 2px rgb(32 42 53 / .06)`).
- **Buttons:**
  - Primary: `--aqua-dk` fill, white text, radius 10px.
  - Secondary: `--surface` fill, `--line` border, `--ink` text.
  - Focus ring: 2px `--aqua`.
- **Tables:** header row in `--muted` 12–13px; rows divided by 1px `--line`; zebra stripes in `--paper-2`; hover in `--aqua-lt` at 40%.
- **Charts:** the main series is `--aqua-dk1`, comparisons use `--blue` / `--sun` / `--violet-dk`, and the downside series is `--red`. Gridlines in `--line`.
- **Links:** `--aqua-dk`, underlined on hover.
- **Dark mode (optional):** background `#14191F`, cards `--ink-2`, text `#E8ECEF`, accent text `--aqua`.

## Accessibility guardrails
- Body text is always `--ink` on `--paper` or `--surface`, at 13:1 or better.
- `--aqua` (#64DFEB) on white is about 1.6:1. Never use it for text; use `--aqua-dk` (#2D6368, about 7:1).
- Pastel fills carry dark text only.
- Every color signal also has a word: Approve, Escalate, Revise or Decline.

## "Hard on the eyes": the specific fixes
1. Replace the saturated green band with the `--ink` band and papergrain page.
2. Drop bold weights on headings (400–500) and big numbers (500).
3. Swap any pure `#FFFFFF` page or `#000000` text for `--paper` / `--ink`.
4. Use one accent, aqua. Status colors are limited to the pills and margin bars listed above.
5. Increase whitespace: 24px card padding, 32px between sections, 1240px max content width.

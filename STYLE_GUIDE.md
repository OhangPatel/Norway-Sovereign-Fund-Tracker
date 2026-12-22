# GPFG Global — "Lime" Design System

A two-theme editorial dashboard built around a lime accent and a Swiss-grid data
aesthetic. Use this as the single source of truth for building the rest of the website.
Reference implementation: `frontend/index.html` (the `<style>` block holds every token).

The two themes have names, and the names are load-bearing:

- **Light = "Whisper olive."** The page keeps the lime's hue (72°) but at ~20% saturation
  and 95% lightness. This replaced the earlier "Olive wash" (`#E3E8CE`, 36% saturation at
  86% lightness) — more saturated and darker than any comparable finance UI puts behind a
  page of white cards, so it read as a color rather than as a surface. Hue is unchanged;
  only the volume came down.
- **Dark = "Onyx field."** Pure neutral greys on true black. **No hue anywhere except
  `--accent` and the `--sector-*` chart colors.** This replaced the earlier "Ink field,"
  whose neutrals were derived from the lime's own hue (~67°) — that tinted every dark
  surface olive and stopped `--ink` from ever reading as white. The greys below are
  Apple's system scale, the ground the Stocks app uses for the same kind of dense
  numeric page.

If you are adding a dark-theme color: **it must be a grey (R=G=B, or within a few points
of it) unless it is the accent or a sector hue.** That single rule is what keeps the dark
theme neutral.

---

## 1. Theming model

Two themes — **Light** (default) and **Dark** — implemented with CSS custom properties on
`:root[data-theme="light"]` and `:root[data-theme="dark"]`. Both selectors are explicit;
there is no bare-`:root` fallback for the palette. Toggle by setting the attribute on
`<html>`:

```js
document.documentElement.setAttribute("data-theme", "dark"); // or "light"
```

Theme choice persists in `localStorage` under the key `sov-theme` (see `src/app.jsx`).
**Always reference colors through the `var(--token)` names below — never hardcode hex
values in components.** The JSX is already clean on this; keep it that way.

**Every palette token is per-theme.** There is no bare-`:root` group any more. The
`--nav-*` text tokens used to live there because the nav card stayed cream on both themes
and so could not inherit `--ink`; now that the nav follows the theme, they are ordinary
theme-scoped tokens like everything else.

---

## 2. Color tokens

### Surface & text (theme-dependent)

| Token                  | Light       | Dark        | Use |
|------------------------|-------------|-------------|-----|
| `--bg`                 | `#F4F5F0`   | `#000000`   | Page background |
| `--surface`            | `#FFFFFF`   | `#1C1C1E`   | Cards / panels |
| `--line`               | `#E2E4D7`   | `#2C2C2E`   | Borders, dividers |
| `--track`              | `#E2E4D7`   | `#2C2C2E`   | Progress-bar track |
| `--ink`                | `#16170F`   | `#FFFFFF`   | Primary text |
| `--sub`                | `#626054`   | `#98989D`   | Secondary text |
| `--soft`               | `#5E624C`   | `#8E8E93`   | Tertiary / mono labels |
| `--row-hover`          | `#F2F3ED`   | `#242426`   | List-row hover |
| `--card-hover-border`  | `#16170F`   | `#D8F34A`   | Card hover border |

**Elevation runs opposite ways in the two themes, and that is not a mistake.** Dark goes
`--bg` → `--surface` → `--row-hover` → `--line`, darkest to lightest: elevated means
lighter, and a row hover that outruns `--line` would erase the borders inside the row it
is highlighting. Light has nothing above white, so `--surface` is the ceiling and
`--row-hover` steps *down* from it.

**Card definition is carried differently in each theme too.** On dark, the `#000` page
against `#1C1C1E` cards does the work. On light, white cards on a 95%-lightness field is
only 1.10:1, so `--line` carries it — 1.29:1 against `--surface`, 1.17:1 against `--bg`.
Under the old olive field `--line` was the same luminance as `--bg` (1.00:1) and
contributed nothing. **Do not lighten `--line` on the light theme**; it is load-bearing now.

**Contrast.** Every text token clears WCAG AA (4.5:1) against every background it can
land on. Secondary and tertiary text is mostly 9–11px, so the 4.5:1 *normal-text* bar
applies, not the 3:1 large-text one.

| Token    | Dark: `--bg` / `--surface` / `--row-hover` | Light: `--bg` / `--surface` / `--row-hover` |
|----------|--------------------------------------------|---------------------------------------------|
| `--ink`  | 21.00 / 17.01 / 15.49                      | 16.47 / 18.05 / 16.17                       |
| `--sub`  | 7.31 / 5.93 / 5.40                         | 5.77 / 6.32 / 5.67                          |
| `--soft` | 6.44 / 5.22 / 4.75                         | 5.76 / 6.31 / 5.66                          |

`--soft` on dark `--row-hover` (4.75) is the tightest pair in the system. Re-check every
column if any of those backgrounds change.

### Accent

| Token            | Light       | Dark        | Use |
|------------------|-------------|-------------|-----|
| `--accent`       | `#D8F34A`   | `#D8F34A`   | Lime accent (bars, dots, CTAs) — same in both themes |
| `--accent-text`  | `#617416`   | `#D8F34A`   | Accent used as text (needs to be legible on `--bg`) |

> **Note:** raw lime `#D8F34A` is too low-contrast for text on the light background, so
> `--accent-text` darkens to `#6C8118` in light mode. Use `--accent` for fills/shapes and
> `--accent-text` for any accent-colored text. On the dark theme the raw lime is fine
> (16.84:1 on `--bg`), so the two are the same value there.

> ✅ **`--accent-text` used to fail AA on the light theme** at `#6C8118` — 4.00:1 on
> `--bg`, 4.38 on `--surface`, 3.93 on `--row-hover`, under the 4.5:1 bar, on 9–13px text
> (`table.jsx` "HIGH" labels and sorted column headers, `compare.jsx` ownership figures).
> It is now `#617416`: **4.77 / 5.23 / 4.68**, hue (72°) and saturation unchanged — the
> same lightness-only technique already used on `--sub` and `--soft`. `--nav-accent-text`
> and the static pages' `--accent-ink` moved with it, so there is one light accent-text
> value across all three surfaces.

### Feature card (the inverted highlight card)

| Token            | Light       | Dark        | Use |
|------------------|-------------|-------------|-----|
| `--feature`      | `#14150F`   | `#D8F34A`   | Feature card background |
| `--feature-ink`  | `#F4F2EC`   | `#000000`   | Feature card text |
| `--feature-sub`  | `#8F9180`   | `#5A6B12`   | Feature card secondary text |
| `--feature-num`  | `#D8F34A`   | `#000000`   | Feature card hero number |

The feature card inverts between themes: a near-black card in light mode becomes a solid
lime card in dark mode. Use it for the single most important stat on a screen.

`--feature-sub` is dark olive in the dark theme, and that is *not* a violation of the
no-hue rule: it sits on the lime card, and text on a colored fill takes a darker shade
from that same color family.

### Nav shell, footer, hero (self-contained surfaces)

These carry their own tokens rather than reading `--surface` / `--ink` directly, because
the ticker band and the footer keep a look of their own. The nav and hero cards now
*match* the page tokens — they have their own names, but the same values.

| Token             | Light                     | Dark                      | Use |
|-------------------|---------------------------|---------------------------|-----|
| `--nav-surface`   | `#FFFFFF`                 | `#1C1C1E`                 | Floating nav card |
| `--nav-line`      | `#E2E4D7`                 | `#2C2C2E`                 | Nav card border |
| `--nav-field`     | `#F2F3ED`                 | `#242426`                 | Search field inside the nav |
| `--nav-ink`       | `#16170F`                 | `#FFFFFF`                 | Nav card primary text |
| `--nav-soft`      | `#646851`                 | `#8E8E93`                 | Nav card tertiary text |
| `--nav-accent-text` | `#617416`               | `#D8F34A`                 | Accent text on the nav card |
| `--nav-invert`    | `#16170F`                 | `#D8F34A`                 | Fill of an expanded nav button |
| `--nav-invert-ink`| `#D8F34A`                 | `#000000`                 | Text on `--nav-invert` |
| `--nav-band`      | `#16170F`                 | `#D8F34A`                 | Ticker band |
| `--nav-band-ink`  | `#8F9180`                 | `#2C3505`                 | Ticker band text |
| `--tick-up`       | `#9BE04A`                 | `#15490A`                 | Ticker gain |
| `--tick-down`     | `#FF7A6B`                 | `#8E1104`                 | Ticker loss |
| `--foot-line`     | `rgba(244,242,236,.11)`   | `rgba(255,255,255,.11)`   | Hairline on an ink band: the ticker's pause button |
| `--hero-surface`  | `#FFFFFF`                 | `#1C1C1E`                 | Hero card |
| `--hero-line`     | `#E2E4D7`                 | `#2C2C2E`                 | Hero card border |
| `--hero-ink`      | `#16170F`                 | `#FFFFFF`                 | Hero card text |
| `--hero-sub`      | `#6F6D5F`                 | `#98989D`                 | Hero card secondary text |

> ⚠️ **`--nav-invert` and `--nav-invert-ink` are a pair — never change one alone.**
> `NavIconBtn` in `topbar.jsx` inverts when its menu is open: it fills with `--nav-invert`
> and writes `--nav-invert-ink` on top. It used to fill with `--nav-ink` and write
> `--accent`, which only worked while `--nav-ink` was guaranteed to be a dark color. The
> moment the dark theme's nav card went dark and `--nav-ink` became white, that pattern
> produced lime-on-white at **1.25:1**. Hence the explicit pair: a text token is not a
> fill token. Verified at 14.47:1 (light) and 16.84:1 (dark).

The footer no longer has a token set of its own. It is the hero's composition closing the
page (`footer.jsx`, `.r-foot` in `index.html`): the statement on the ledger's closing
photograph with a glass "This snapshot" record beside it, then the links, the legal lines,
and the site's name set as wide as the column with that photograph inside its letters. It
reads the page tokens, so it follows the theme like everything else.

### Shimmer

`--shimmer` is the gradient swept across the total-holdings figure (clipped to the
numerals, 5s infinite). Light: lime → white → lime on the ink card. Dark: black → white →
black on the lime card.

> **Removed:** `--page-glow`. The dark theme used to wash a lime
> `radial-gradient(…rgba(216,243,74,.13)…)` across the top-right of the page via
> `body::before`. It was the largest single source of hue on the dark UI and is gone
> along with the `body::before` rule that painted it. Do not reintroduce a tinted page
> wash — the onyx field is flat by design.

### Sector palette (shared — identical in both themes)

Categorical colors for charts, treemaps, tags. Pick by sector, not by index.

| Token                   | Hex       |
|-------------------------|-----------|
| `--sector-tech`         | `#60A5FA` |
| `--sector-financials`   | `#D6E134` |
| `--sector-healthcare`   | `#2DD4BF` |
| `--sector-energy`       | `#FB923C` |
| `--sector-industrials`  | `#A78BFA` |
| `--sector-consumer`     | `#F472B6` |
| `--sector-utilities`    | `#FBBF24` |
| `--sector-realestate`   | `#4ADE80` |

### Market signals

| Token         | Light     | Dark      | Use |
|---------------|-----------|-----------|-----|
| `--bull`      | `#4ADE80` | `#4ADE80` | Positive — **fills**: chart areas, chip grounds, micro-bars, the 52-week gradient |
| `--bear`      | `#F87171` | `#F87171` | Negative — fills, same list |
| `--bull-text` | `#16793A` | `#4ADE80` | Positive — **text and glyphs**: deltas, arrows, status dots, a 1px chart stroke |
| `--bear-text` | `#C62828` | `#F87171` | Negative — text and glyphs |

> ⚠️ **The pair splits the same way `--accent` / `--accent-text` does, and for the same
> reason.** The mint and coral are unreadable as text on a light field: `#4ADE80` is
> **1.59:1** on `--bg` and `#F87171` is **2.52:1** — the two worst contrasts the app has
> ever shipped, and they carried the 24h change column, every delta in the drawer, the
> added/removed counts, and the "live price" dot. The `-text` values keep each hue and
> saturation and drop only lightness until they clear AA on all three light grounds
> (`--bg` 5.00 / 4.91 · `--surface` 5.48 / 5.62 · `--row-hover` 4.91 / 5.04). On the onyx
> field the fills are already legible (9.76 and 6.15 on `--surface`), so there the two
> tokens are the same value — exactly as `--accent-text` equals `--accent` on dark.
>
> **The rule: anything with area takes `--bull` / `--bear`; anything read as a shape —
> text, an arrow, a dot, a hairline — takes `--bull-text` / `--bear-text`.**

When placing sector colors as a treemap/chart fill, text on top uses
`--treemap-cell-fg` (`#16170F` light, `#000000` dark) — these sector hues are all light
enough to take dark text in both themes.

Sector and signal colors are the **only** hues allowed on the dark theme besides
`--accent`. They are data, not decoration.

> ⚠️ **`--sector-financials` is `#D6E134`, which is the *retired* accent lime.** That is a
> coincidence of how the sector palette was picked, not a link. It is the last live use of
> that hex in the codebase, so **never search-and-replace `#D6E134`** — doing so recolors
> Financial Services across every chart and treemap. The accent is `#D8F34A`.

### Logo (its own palette, on purpose)

The Crown Ridge mark is the brand; lime stays the UI accent. These tokens deliberately do
not track `--accent` or the neutrals, so do not "fix" them to match a theme.

| Token           | Light         | Dark      | Use |
|-----------------|---------------|-----------|-----|
| `--logo-tile`   | `#16181B`     | `#0F1113` | Mark tile |
| `--logo-stroke` | `transparent` | `#2B2F33` | Tile hairline (dark only — the tile is a shade off the onyx ground and needs an edge to read as a tile) |
| `--logo-crown`  | `#F7F6F2`     | `#F7F6F2` | Crown |
| `--logo-gold`   | `#C9A227`     | `#C9A227` | Bar |

### Surfaces outside the app bundle

Three non-SPA surfaces carry hardcoded copies of the dark palette. They are not wired to
the tokens, so **changing a dark neutral means changing all four files**:

| File | What it renders | Notes |
|------|-----------------|-------|
| `frontend/index.html` | The app's tokens | Source of truth |
| `frontend/scripts/build-static.mjs` | Static `/holdings/*` SEO pages | Same token names and values as the app now, plus the same radius/gutter/control scale. Reads `sov-theme` from `localStorage` before first paint, so the reader's chosen theme follows them here; falls back to the OS preference. |
| `frontend/scripts/generate-images.py` | `og-image.png`, icon PNGs | Not part of `npm run build`; re-run by hand |
| `frontend/index.html` `<meta name="theme-color">` | Mobile browser chrome | Dark value must equal `--bg` |

---

## 3. Typography

Two families, loaded from Google Fonts:

```html
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
```

| Token             | Family                          | Use |
|-------------------|---------------------------------|-----|
| `--font-display`  | `'Space Grotesk', sans-serif`   | Headings, body, UI labels |
| `--font-mono`     | `'JetBrains Mono', monospace`   | Numbers, eyebrows, indices, tags, data values |

### Type scale & treatment

| Role            | Size  | Weight | Notes |
|-----------------|-------|--------|-------|
| Hero headline   | 62px  | 600    | `line-height: 0.98; letter-spacing: -0.03em` |
| Feature number  | 48px  | 600    | `letter-spacing: -0.03em` |
| Stat value      | 38px  | 600    | `letter-spacing: -0.02em` |
| Panel H2        | 26px  | 600    | `letter-spacing: -0.02em` |
| Body            | 15px  | 400    | `line-height: 1.6`, color `--sub` |
| List item name  | 16px  | 600    | — |
| Data value      | 13px  | mono   | — |
| Eyebrow / label | 10–11px | 500–600 mono | `text-transform: uppercase; letter-spacing: 0.1–0.16em` |

**Rule of thumb:** anything numeric or label-like → `--font-mono`, uppercase, wide tracking.
Anything sentence-like → `--font-display`, tight negative tracking on large sizes.

**The `.eyebrow` scale is three steps and nothing else: 11px (base) · 10px · 9px.** It had
drifted to five — 11, 10.5, 10, 9.5, 9, with three of them inside the detail drawer alone,
where 10.5 against 11 and 9.5 against 10 are differences no reader can see but which stop
anything lining up. 11 heads a block, 10 labels a section or a field, 9 is only for a
label in a multi-column row that has no width to spare (the drawer's 3-up `Metric` cells).
**Nothing below 9px** — 8.5px had reached three places in the drawer.

---

## 4. Spacing, radius, motion

**Geometry is theme-independent and lives on bare `:root` in `index.html`** — the palette
is per-theme, but a radius is the same object in both. Reference these through `var()`
exactly as you would a colour; a bare number in a `style={{}}` object is how the drift
below happened in the first place.

### Radius

| Token | Value | Use |
|-------|-------|-----|
| `--r-xs` | `4px` | Micro tags, key hints, the 16px checkbox |
| `--r-sm` | `8px` | Chips, icon tiles, tooltips |
| `--r-md` | `12px` | **Controls** — buttons, inputs, icon buttons |
| `--r-lg` | `16px` | **Floating surfaces** — nav shell, modals, popovers, sheets — and panels nested *inside* a card |
| `--r-xl` | `18px` | **Cards** — the page's own surfaces |
| `--r-pill` | `999px` | Pills, status dots, progress rails |

`lg` and `xl` are one step apart on purpose, and the gap is the rule: **18px is a card,
16px is anything that floats above one or sits inside one.** That is what keeps a drawer's
sub-panels reading as subordinate to the card they are in rather than as more cards.

Chart internals — legend swatches, the sparkline marker — stay at `2px` inline. They are
graphics, not surfaces, and do not belong on this scale.

This replaced sixteen radii in live use (`0 2 3 4 6 7 8 10 11 12 13 14 16 18 50% 999`),
with the *same* component drawn three ways: the ticker chip at 3px in the compare modal,
4px in the table and 8px in the drawer.

### Rhythm and layout

| Token | Value | Use |
|-------|-------|-----|
| `--page-max` | `1680px` | Content column, centred |
| `--gutter` | `clamp(14px, 2vw, 22px)` | Page gutter — nav, main, admin bar and footer, all of them |
| `--gap` | `16px` | Bento, split, metric groups, the section stack |
| `--gap-tight` | `10px` | Dense groups inside a card; the phone bento |
| `--pad-card` | `24px` | Standard card padding |
| `--pad-card-lg` | `clamp(28px, 3vw, 40px)` | The hero card |

**One gutter, no exceptions.** The nav, the main column, the admin bar and the footer each
held their own clamp — `clamp(14,2vw,22)`, `clamp(16,3vw,32)`, `clamp(20,3vw,44)` — so at
1440px the footer's columns began 21px inboard of the cards above them. It was the one
misalignment visible on every page, and a single token is what closes it.

### Controls

| Token | Value | Use |
|-------|-------|-----|
| `--control-h` | `34px` | Pills, ghost buttons, compact icon buttons |
| `--control-h-lg` | `40px` | Nav search field and nav icon buttons; full-width panel actions |

A control's **height** is fixed, not derived from symmetric padding. That is what makes a
pill, an icon button and a search field line up when they share a row — the nav's buttons
were 40px beside a 34px field and never did.

### Scrim and accent tints

| Token | Value | Use |
|-------|-------|-----|
| `--scrim` / `--scrim-blur` | `rgba(0,0,0,.5)` / `blur(3px)` | Every overlay: drawer, compare modal, phone filter sheet |
| `--accent-tint` | `accent 12%` over transparent | A **compared** row, a live tab |
| `--accent-tint-soft` | `accent 5%` over transparent | A **pinned** row |
| `--accent-edge` | `accent 40%` | The border of an accent-marked panel |
| `--accent-ring` | `accent 55%` | Focus ring on the search field |
| `--accent-wash` | **per-theme** | The ground of a highlighted panel |

The scrim was three values (`.45`, `.5`, `.55`) with two blur radii for one gesture. The
tints were eleven ad-hoc `color-mix()` percentages.

The ledger's two marked states take the two tint strengths — compared strong, pinned weak
— and **neither may borrow `--accent-wash`**: on dark that token is `--row-hover`, so a
pinned row would be indistinguishable from a hovered one.

**Always mix the accent `in srgb`.** A polar space drags the lime's hue toward whatever
neutral it is mixed with; two `oklch` mixes had survived in `detail.jsx` and `period.jsx`
next to sixteen `srgb` ones.

**`--accent-wash` is the one tint that is per-theme, and it has to be.** On light it is the
lime laid thinly over the card. On dark, 8% of the lime over `#1C1C1E` lands on `#2B2D22` —
a 12-point spread across the channels, i.e. a visibly olive panel in a page of true greys.
That is precisely the "Ink field" mistake this theme was rebuilt to undo, and a whole panel
ground is the worst place to make it. On dark the token resolves to `--row-hover`: the panel
rises one step up the surface scale like everything else, and the accent border and lime
label carry the emphasis.

### Motion

- **Hover:** cards lift `translateY(-4px)` and shift border to `--card-hover-border` over `.25s`.
- **Theme transition:** `background .25s, color .25s` on `body`.
- **Borders:** `1px solid var(--line)` everywhere; never use shadows for separation — a
  shadow says "this floats above the page", a border says "this is part of it".

### Elevation

Four tokens, per-theme. Nine hand-written `rgba()` shadows used to sit inline across the
components — `0 24px 48px -24px .45` beside `0 24px 48px -20px .45` beside
`0 28px 56px -28px .5`, differences no eye can resolve but which meant nothing lined up —
and every one of them was mixed for a white page, so they vanished on `#000`.

| Token               | Use |
|---------------------|-----|
| `--shadow-pop`      | Tooltips, the chat launcher — attached to the thing they explain |
| `--shadow-menu`     | Dropdowns, popovers, the filter sheet, the chat panel |
| `--shadow-overlay`  | The detail drawer, the compare dock, the compare modal |
| `--shadow-lift`     | The `.lift` card hover only |

Pick by **how far the thing floats off the page**, not by how big you want the shadow.
Never write a raw `rgba()` shadow in a component.

---

## 5. Components

### Card
Use the `.card` class (`index.html`) — `--surface` fill, `1px solid var(--line)`, radius
`18px`. **Do not repeat those three inline.** Beyond DRY: `.lift:hover` shifts
`border-color` to `--card-hover-border`, and an inline `border` shorthand sets
border-color inline, which beats a class rule — written that way round the hover border
silently never applies, which is why `--card-hover-border` sat unused in both themes for
so long.

Hover (`.lift`): `translateY(-4px)` + `--shadow-lift` + `border-color:
var(--card-hover-border)`, with the same treatment on `:focus-visible`.

**`.lift` means "this responds to you."** Put it on cards you can act on — the chart
panels, the clickable stat cell — and leave it off cards that only display (the hero
copy, the feature figure). A card that lifts under the cursor and then does nothing is a
lie; a clickable card that does not move is a control nobody finds. A clickable card also
renders as a real `<button>`, so it is in the tab order and takes the focus ring.

### The glass finish
Every `.glass`, `.glass-float`, `.r-sheet`, the nav and the ticker are drawn as real glass:
`src/glass.js` traces light through each panel onto the photograph behind the page, and
`src/glass.css` holds the shapes, shadows and token values that go with it, scoped to
`html[data-finish="glass"]`. To put a new panel in glass, give it one of those classes.

- Type is **light in both themes**: the light theme is daylight-blue glass, not white.
- The glass bends the photographs only. Page content behind a menu never shows through it.
- `public/boot.js` turns it on when the browser has WebGL2. Without it, or if it fails to
  start, the page is the plain design in `index.html`, so keep that working too.
- Each frame is drawn on one sheet and copied out once. Safari drops to 15 fps otherwise.

### Feature card
Inverted highlight card using `--feature*` tokens. One per screen, max.

### Buttons

**One primitive: `btn()` in `src/format.jsx`.** Do not write a button's geometry inline,
and do not add a local `pillStyle`/`btnStyle` — that is exactly how this ended up as five
near-copies (`filters.jsx`, `compare.jsx`, `period.jsx`, `app.jsx`, `.r-sheet-done`) that
agreed on intent and on nothing else: radius 7 / 12 / 999, four different paddings, two
font families, three accent fills.

`btn({ variant, shape, tone, active })`:

| Axis | Values | Meaning |
|------|--------|---------|
| `variant` | `primary` · `ghost` · `solid` | The button's **weight** in the hierarchy |
| `shape` | `pill` · `block` | A **mode** you toggle, vs. a **committed action** in a panel |
| `tone` | `label` · `text` | Mono/uppercase for a **command**; sentence case for a **destination** |

- **`primary`** — the accent fill. One per view; it is the thing to press.
- **`ghost`** — a hairline. Everything else. The app has no destructive/red button and
  does not need one.
- **`solid`** — `--ink` fill. Only for a trigger whose menu is **open**, where it must read
  as pressed rather than as the page's primary action.
- **`tone: 'text'`** exists because uppercasing "Yahoo Finance" mangles it. Use it when the
  label names an object or a destination, not a command.

Icon-only buttons use `iconBtnStyle({ active, large })` — same heights, `--r-md`, so they
sit on one baseline with everything else in the row.

### Chips and tags

Two primitives, and the difference is semantic, not decorative:

- **`Chip`** — rounded (`--r-pill`), takes a `tone`. Says something about **state**: an
  analyst rating, a delta, a status.
- **`Tag`** — square-ish (`--r-xs`). Names an **identifier**: a ticker, a keyboard key, a
  data-source marker. Never coloured by tone alone.

There were six hand-rolled versions of `Tag` at three radii, each with its own padding and
font size, all rendering the same ticker symbol.

### Stat
Mono uppercase `--soft` label + large `--ink` value.

### Data row (list)
Flex row: mono rank (`--soft`) · name (`--ink`, 600) · flexible progress bar · mono value.
Progress bar = `--track` background, `--accent` fill, fully rounded. Hover `--row-hover`.

### Treemap (sector weight)
Two flex-wrap rows at `height: 50%` each; each cell's `width` = its share of that row's
total. Fill with a `--sector-*` token; `2px solid var(--surface)` gutters; label uses
`--treemap-cell-fg`. This is the canonical way to show categorical weight — prefer it over
pie/donut for sector breakdowns.

### Histogram (distribution)
Full-width glass panel of slim pills (`.r-night-bar`, 14px at most), lit at the top and fading
toward the foot, with the count above in mono and the band's range under it in `--soft`. A band
with no companies is a short hatched stub. Each band is a button that filters the table.

Bands are clean ranges, never equal slices of the maximum: one outlier at 23% left 14 of 28
equal bars empty. No band is narrower than 0.5. The panel's width picks the set
(`OWNERSHIP_TIERS`, summary.jsx), and a narrower set only merges bands of a wider one, so an edge
never moves between screens.

### Theme switcher
A row in the nav menu (`topbar.jsx`), not a floating pill. It writes `sov-theme` to
`localStorage`, and **the static `/holdings/*` pages read that same key before first
paint** — so the choice follows the reader across the whole site, not just the SPA.

---

## 6. Layout patterns

- **Footer:** four columns, introduced by mono eyebrow labels and separated by whitespace
  alone. **No vertical rules.** There were decorative hairlines down the column edges; they
  were the only free-floating vertical rules in the product — everywhere else grouping is
  carried by a card border, a horizontal divider or an eyebrow — so they read as borrowed
  from another site. (They were also misaligned: painted every 25% while the columns are
  four `1fr` tracks with a ~38px gap, which drifted 10/19/29px across the row.) Do not
  reintroduce them.
- **Bento hero:** 3-column grid (`.r-bento`). Lead card spans 2, feature card spans 1, then
  a 3-up stat row. `grid-auto-rows: minmax(118px, auto)`. Collapses 3 → 2 at 900px, and the
  stat cards pair off two-up at 640px rather than taking a row each.
- **Detail row:** `1.5fr / 1fr` two-column split (`.r-split`) — primary data table left,
  supporting visual (treemap/chart) right, matched heights. One column below 900px.
- Every section — nav, admin bar, main column, footer — sits in `max-width: var(--page-max)`
  with `var(--gutter)` left and right. **Nothing invents its own container.**

**Column counts live in `index.html`, not in components.** Components style themselves with
inline `style={{}}` objects, which cannot express media queries, so any grid whose column
count changes with viewport is an `.r-*` class. Breakpoints: `900px` (tablet), `640px`
(phone).

### The static `/holdings/*` pages

`scripts/build-static.mjs` emits them at build time, so they cannot import the app's
`<style>` block and carry their own copy of the palette. **The geometry is no longer
copied — it is the same scale, written out** (`--r-*`, `--page-max`, `--gutter`,
`--control-h`), and the chrome is the app's: the floating nav card, the `.card` + lift
sector tiles, the ledger-styled table, the ink footer band with the oversized lockup.

They also load Space Grotesk and JetBrains Mono. Before this pass they rendered in
`system-ui` and `ui-monospace`, which was the single loudest signal that they belonged to
a different product.

---

## 7. Do / Don't

- ✅ Use `var(--*)` tokens for every color. ✅ Mono for all numerals & labels.
  ✅ Negative letter-spacing on big display type. ✅ 1px borders over shadows.
  ✅ Keep every new dark-theme neutral a true grey.
- ❌ Don't hardcode hex in components. ❌ Don't use raw `#D8F34A` for text on light bg (use `--accent-text`).
  ❌ Don't introduce gradients, drop shadows on cards, or new accent colors.
  ❌ Don't mix sector colors arbitrarily — map each to its semantic `--sector-*` token.
  ❌ Don't tint a dark neutral toward the lime — that is the mistake the "Ink field"
  palette made, and undoing it is why the dark theme is neutral today.

---

## 8. Known drift

Recorded rather than silently fixed. Each is a separate decision, not a bug in the
palette above.

- **§3–§6 have had their pass.** They previously described the pre-redesign build — 24px
  radii, a 14px grid gap, a 1760px container, a floating theme pill — none of which
  matched the code. They now document what ships, and the geometry they describe is
  tokenised rather than prose, so the two can no longer drift silently.
- **The static pages still carry a copy of the palette**, and that is unavoidable: they are
  written by a build script and served without the app bundle, so they cannot read
  `index.html`'s `<style>` block. Changing a colour token still means changing both files.
  What they no longer duplicate is the *geometry* — radius, gutter, container width and
  control height are the same scale, spelled out.
- **`--accent-ink` on the static pages has converged with the app.** It was `#6F7610`
  against the app's `#6C8118` — deliberately, because it was the better value of the two
  — and both are now `#617416`. There is one light accent-text value in the project.
- **`site.webmanifest` is split across themes, deliberately.** `theme_color` is `#000000`
  (dark `--bg`) so installed-app chrome reads as an extension of the dark theme;
  `background_color` is `#F4F5F0` (light `--bg`) because the app boots into the light
  theme, so the splash matches what actually loads. A manifest holds one value per field
  and cannot follow the theme — unlike `<meta name="theme-color">` in `index.html`, which
  has proper light/dark variants. **This is only self-consistent while the app defaults to
  light** (`src/app.jsx`, `localStorage.getItem('sov-theme') || 'light'`). If that default
  changes, `background_color` has to move with it.
- **The light theme's ink surfaces are now neutral too** — this reverses an earlier entry
  here. `--feature`, `--nav-band` and `--foot-surface` were `#14150F`/`#16170F`, kept olive
  on the argument that at 7% lightness a 6-point channel spread is not perceivable. **It
  is**, and the reason the old entry missed it is that it only looked at the grounds. The
  secondary text on those grounds was far more tinted — `--foot-sub` `#A9AB9C` and
  `--foot-soft` `#8A8C7D` at **15 points**, `--feature-sub`/`--nav-band-ink` `#8F9180` at
  **17** — and a yellow-green grey set over a slightly olive ground compounds, so the whole
  band read green.

  The old entry's other point was sound and is preserved: neutralizing to `#000000` would
  have changed these surfaces' *weight* on a light page. So each new value is the **exact
  neutral equivalent** of the one it replaces — the grey with identical relative luminance
  — `#141414`, `#161616`. Same weight, zero hue. The no-hue rule now holds on both themes.

  The footer's text was also raised while it was being neutralized: `--foot-soft` carries
  the 12px provenance paragraphs and the 10px column headings but sat at 5.36:1, the
  *lowest* contrast in the footer, which is backwards for its smallest type. Both themes
  now step **16.5 / 9.5 / 7.0** (`--foot-ink` / `--foot-sub` / `--foot-soft`). The app-wide
  `--sub` and `--soft` are untouched — the footer has its own tokens precisely so it can be
  tuned on its own.
- **`--nav-sub` was removed**, not renamed. It had zero consumers — the restructure would
  have duplicated a dead token into both theme blocks. Nav secondary text uses
  `--nav-soft`.
- **The sector fold in `src/sectors.js` is a display-layer patch, not a fix.** `data.json`
  carries two taxonomies — Yahoo's `sector` for most rows, GICS `industry` for the 51 with
  no sector — and they disagree on five labels, so the same sector arrived under two
  spellings (Healthcare/Health Care, Financial Services/Financials, Consumer
  Cyclical/Consumer Discretionary, Consumer Defensive/Consumer Staples, Communication
  Services/Telecommunications). Nineteen rows out of 1,398, but enough for five duplicate
  entries in the Sector filter with split counts, five duplicate slivers in the treemap,
  and "16 sectors" on a stat card whose honest answer is 11. `sectorOf()` folds them for
  both the app and the static build. **The durable fix is normalising `sector` in
  `backend/pipeline/merge_and_enrich.py`** — that changes the shape of `data.json` and so
  affects the chatbot, the CSVs and the static pages, which is a call for whoever owns the
  dataset.
- **The holdings table needs 324px of track at a 290px viewport on a 320px phone.** The
  five phone-default columns' `min` widths (`ALL_COLUMNS`) sum past what an iPhone SE
  offers, so the ledger scrolls ~34px sideways inside its card. Contained — it does not
  push the page — but it defeats the point of the `--cols-m` template. There is no set of
  five minimums that fits: closing it means dropping a column below ~360px (24h change,
  or the pin), which is a product call about what the smallest phone shows.

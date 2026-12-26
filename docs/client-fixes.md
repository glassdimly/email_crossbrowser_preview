# Client fixes: what email clients did to our HTML, and what worked (verified 2026-11-14)

Suggestions, not guarantees. Each one was found while sending real newsletters
and checked with real-client screenshots (Mailgun Inspect and Migma, through
this tool): first in small lab emails that tested one technique per row, then
in full emails. The two emails behind most of it were a light design with dark
text on a parchment background image ("the codex email") and a dark CRT-style
design ("the terminal email"). Helper names in backticks (`inkSource()`,
`wordBlind()`, `darkFill()`, `wordColors()`) are the functions those templates
used; the technique is what matters.

General template rules: [building-emails.md](building-emails.md).

> **By tactic, with dates:** the same behaviours are listed client by client in
> [tactics.md](tactics.md) (what a client does, who was seen doing it, when). That list
> feeds the **experimental** simulator (`email-crossbrowser-preview simulate`), which an
> agent can run for free between edits to catch these known problems before paying for
> real-client previews. It is not a test that an email works: clients change, and only
> real-client screenshots count. Everything on this page was true on 2026-11-14.

## The problem these solve

Light designs with **dark text on a background image** (codex: text on the
parchment band). In dark mode, several clients turn dark text light but never
touch background images, so the text came out light on light. Nothing in
`color-scheme: light only` / `supported-color-schemes` stops them.

A solid `bgcolor` under the text works everywhere (it darkens with the text)
but turns the column into a dark box in dark mode. Rejected on looks.

## The three inks

| Ink | How | Where it is used |
| --- | --- | --- |
| **Blend ink** | Text painted in a light *source* colour X with `mix-blend-mode: difference`. On parchment P the result is `\|P − X\|`, chosen to equal the real colour (`inkSource()`: per channel `P + t` if it fits under 255, else `P − t`, with P = measured parchment average `239,224,192`). No client darkens a colour that is already light, so it looks the same in light and dark mode. | Gmail, Outlook.com, Outlook Mac |
| **Shadow ink** | `color: rgba(r,g,b,0)` plus `text-shadow: 0 0 0 <real colour>` (body text keeps its etch shadows after it). The glyphs are drawn by the shadow. | Every other client that reads `<style>`: Yahoo, AOL, Apple Mail, iOS Mail, ... |
| **Word-blind inline colour** | Body/muted/faint text colours written inline as `hsl()` (`wordBlind()`). Every client reads `hsl()`; Word can't, so it keeps its default black. | Outlook on Windows; also the fallback for clients that ignore `<style>` |

Order in `inkCss()`: shadow ink (plain class rules) first, then the blend rules
for each client, which override it. All of it sits inside `@media`, which Word
ignores. Elements get the ink through `ink(role)` classes (`cx-ink cx-ink--text`
etc.).

Never put an ink class on an element that holds an image or a button: the blend
inverts them. Floated marginal figures (`data-float`) are moved out in front of
their paragraph so the paragraph can take the ink and still wrap around them.

## Per client

### Gmail app, Android
- Dark mode: lightens dark text, darkens solid backgrounds (even `#000`).
  Leaves background images **and CSS gradients** alone. Ignores `color-scheme`.
- Supports `<style>`, `mix-blend-mode`, class selectors.
- Target it with `u + .body .x` (Gmail rewrites `<body>`; needs
  `<body class="body">`). Works for Gmail web and iOS too.
- No help: `-webkit-text-fill-color`, `background-clip:text`, inline or class
  `!important`, `rgba()`, near-black `#000001`, `<font color>`.
- Blend with a **dark** source colour works in dark mode only and hides the
  text in light mode. Always use a light source.
- Keep dark areas as `background-color:C;background-image:linear-gradient(C,C)`
  (`darkFill()`).
- Turns plain-text domains ("example.com") into links with its own styling.
- Phone text: scale with a `max-width:600px` media query; `text-size-adjust:100%`
  stops WebView font boosting.

### Gmail app, iOS / Gmail web
- With `light only`, no recolouring seen in dark mode. Same `u + .body` selector
  works, and the blend ink renders correctly.

### Outlook.com (and the new Outlook for Windows, same engine, unverified)
- Dark mode: lightens text colours in inline styles **and** in `<style>` rules.
- Prefixes class names with `x_` (`.cx-ink` becomes `.x_cx-ink`).
- Target it with `[class~="x_cx-ink"]`: attribute selectors are not rewritten,
  so this matches only here.
- Strips `@supports` blocks. `[data-ogsc]` overrides had no effect.
- Supports `mix-blend-mode` (blend ink works in light and dark mode).

### Outlook Mac (Microsoft 365, macOS)
- Dark mode: lightens dark text.
- Draws **no `text-shadow` at all**. The shadow ink left the text invisible in
  light mode, so it must get the blend ink in both schemes:
  `@media (prefers-color-scheme: light), (prefers-color-scheme: dark)`.
- `@supports` blocks don't apply. `body[data-outlook-cycle]` did not match.
- `-webkit-text-fill-color` keeps text dark in dark mode (not needed now).

### Outlook on Windows (Word engine: 2016, 2021, 2024, Microsoft 365 desktop)
- Ignores `@media`, `@supports`, `mix-blend-mode`, `text-shadow`.
- Applies class rules (a bare `.x { color: #fff }` showed white text).
- Dark mode: inverts **every colour it can parse** (hex, `rgb(a,b,c)`, class
  colours, `<font color>`). A colour it **can't** parse (`hsl()`,
  `rgb(10 20 31)`, `rgba()`) falls back to its default black, which stays dark.
  That is the Word-blind trick.
- Accents still lighten in dark mode: the title (teal), links, dropcap
  (purple), gold kicker. Making them `hsl()` would make them black in light
  mode too, so they stay hex.
- No help: `mso-style-textfill-fill-color`, `mso-color-alt`, near-black.
- Background images need VML (`v:rect` + `v:fill`), already in the template.
- Animated GIFs show only their first frame.

### Yahoo Mail / AOL (same engine)
- Applies `<style>` class rules and `@media screen`; **strips
  `mix-blend-mode`**, inline and in `<style>`. A blend rule reaching Yahoo
  leaves the light source colour: pale text even in light mode.
- Dark mode (Yahoo; AOL dark did not recolour): lightens **every** text colour,
  whatever its form: spans, links, purple, `hsl()`, `<font>`, class rules with
  `!important`, `-webkit-text-fill-color`. Darkens solid `bgcolor`. Leaves
  gradient backgrounds, background images, **`text-shadow`** and **alpha-0
  `rgba()`** alone (alpha 0.01 and 0.05 also survive). The `transparent`
  keyword gets replaced. Hence the shadow ink.
- No selector matches only Yahoo: `@media screen yahoo`, `[class^="yiv"]`,
  `[id^="yiv"] .x`, `[class*="yiv"]` all failed.

### Apple Mail (macOS) / iOS Mail
- Honour `color-scheme: light only`: no recolouring. Support everything used
  here (blend, shadow, media queries).

### Outlook iOS, Mailbird
- Fine with all inks; no recolouring problems seen.

## Dark designs (terminal template)

- Declare `light only` even for a dark email. With `light dark`, the Gmail iOS
  app dimmed the off-white intro text to grey on black in dark mode. Gmail
  Android, Outlook.com and Apple Mail looked the same either way.
- Paint dark areas with `darkFill()` (solid colour plus a same-colour
  gradient): Gmail's apps recolour solid backgrounds but not gradients.
- **Outlook on Windows dark mode flips a dark design to light** (the
  near-black page became pale lavender). Word inverts every background and
  text colour it can parse. Fixed in the terminal template:
  - The container background is a **VML image fill** (`v:rect` + `v:fill`
    with the scanline PNG) in Word-only markup, and Word gets **no
    background colours** (the ghost table has none, and the outer table/td
    with `bgcolor` are wrapped in `<!--[if !mso]>`). Word never recolours
    images.
  - Every text colour is written as **`hsl()`** (`wordColors()` runs over
    the finished HTML, both `style="…"` and `style='…'`). Word can't parse
    it; every other client shows the real colour.
  - Word gets its own colour per element instead, from a Word-only
    `<style>` class (`w-c<hex>`). Word's dark mode goes by brightness: it
    pushes bright colours dark and dim ones light. The same hue at a
    **relative luminance of about 0.30** reads well on the dark background in
    both modes (`wordColor()`; ladder-tested in Outlook 2021). Near-white
    text gets no Word colour, so Word uses its automatic colour, which is
    white on the dark image.
  - **Word applies only the first class** on an element, so the Word colour
    class is put first.
  - Links without a colour class get `a { color: windowtext }` (Word-only);
    otherwise Word paints its default dark blue.
  - Buttons: Word ignores border and padding on `<a>`, so each button gets a
    Word-only bordered table cell in its Word colour, with no fill (a fill
    would flip to lavender in dark mode).
  - **Don't** add a page background (`v:background`): Word inverts its colour
    to white in dark mode and then picks black automatic text, which is
    invisible on the dark card.
  - Cost: Word's colours are a little dimmer than the design's, and the area
    around the card is Outlook's own canvas (white in light mode, grey in
    dark).
- Outlook.com shows the unsubstituted `{{amazonSESUnsubscribeUrl}}` link text
  in *previews* only; SES fills it in on a real send.

## Testing notes
- Cheapest first: `email-crossbrowser-preview simulate` (free, EXPERIMENTAL, catches only the tactics we
  know), then one real-client run, then a test send. 
- Lab emails test one trick per labelled row on the real band image: a cheap
  way to learn a client (1 preview per client).
- Mailgun Inspect: the new Outlook for Windows (`olk_win_dm_dt`,
  `olk_win_lm_dt`) stalls every time. Desktop shots stop at 14,000 px, and
  Outlook 2021 shots at about 2,500 px, so long emails are not fully covered
  there.
- Migma: an explicit device list returned a bare 400; leave devices empty for
  its defaults.
- Always check **light mode too** after a dark-mode fix: two of the attempts
  above broke light mode (Yahoo pale text, Outlook Mac blank text).

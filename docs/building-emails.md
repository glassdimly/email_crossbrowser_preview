# Email Templates — Responsive HTML Email Best Practices

Rules for hand-built HTML emails that hold up in Outlook, Gmail, Yahoo and Apple Mail. Suggestions from real sends; check your own email with real-client screenshots.

File and helper names in backticks (`codex.ts`, `terminal.ts`, `inkSource()`, `darkFill()`) refer to the two templates these rules were worked out on (a light parchment design and a dark terminal design); see [client-fixes.md](client-fixes.md). The techniques carry over to any template.

## The Fundamental Rules

### 1. Tables are for layout scaffolding only — NOT for wrapping text

Tables exist to solve two problems in email HTML:

- **Centering the outer container** (required for Comcast, Libero webmail)
- **Multi-column side-by-side layouts** (requires ghost tables for Outlook)

Tables are **not** for wrapping individual paragraphs, headings, or text blocks. Every `<p>`, `<h1>`–`<h6>`, citation, separator, and CTA that belongs to the same visual section should be **sibling block elements inside a single `<td>`**. Block elements stack vertically by default — that is their whole job.

```html
<!-- WRONG: one <tr><td> per text block (creates mystery gaps, breaks responsiveness) -->
<table>
  <tr><td><p>Title</p></td></tr>
  <tr><td><p>Byline</p></td></tr>
  <tr><td><p>Body paragraph 1</p></td></tr>
  <tr><td><p>Body paragraph 2</p></td></tr>
</table>

<!-- CORRECT: all related text in ONE <td> as sibling block elements -->
<table role="presentation" style="width:100%;border:0;border-spacing:0;">
  <tr>
    <td style="padding:20px 28px;">
      <p style="margin:0 0 8px;font-size:38px;font-weight:bold;">Title</p>
      <p style="margin:0 0 6px;font-size:13px;">Byline</p>
      <p style="margin:0 0 14px;font-size:13px;line-height:1.85;">Body paragraph 1</p>
      <p style="margin:0;font-size:13px;line-height:1.85;">Body paragraph 2</p>
    </td>
  </tr>
</table>
```

### 2. Use margin on text elements, padding on `<td>`

- `margin` on `<p>`, `<h1>`–`<h6>` → controls spacing between elements (well-supported)
- `padding` on `<td>` → controls inset from the container edges
- Do NOT use `padding` on `<p>` for spacing; inconsistent across clients

### 3. Tables must always have `role="presentation"`

All layout tables must have `role="presentation"` so screen readers don't announce row/column structure.

---

## Responsive: The Fluid-Hybrid Method

The fluid-hybrid method makes emails responsive **without relying on media queries as the sole mechanism**. Gmail strips `<head>` for non-Gmail accounts, taking all `<style>` and media queries with it. Fluid-hybrid is the baseline; media queries are progressive enhancement only.

### The two properties that make it work

| Property | Role |
|---|---|
| `width:96%` | Fluid — fills the viewport on small screens (2% breathing room each side) |
| `max-width:560px` | Hybrid — caps expansion at the design width on large screens |

A `<div style="width:96%;max-width:560px;margin:0 auto;">` is responsive with zero CSS in `<head>`. It fills 96% of any narrow viewport and caps at 560px on wide ones.

### Outlook ghost tables

Outlook on Windows ignores `div` widths and `max-width`. It requires a fixed-width table via MSO conditional comments:

```html
<!--[if mso]>
<table role="presentation" align="center" style="width:560px;">
  <tr><td style="padding:0;">
<![endif]-->

<div style="width:96%;max-width:560px;background-color:#07000e;">
  <!-- email content -->
</div>

<!--[if mso]>
  </td></tr>
</table>
<![endif]-->
```

Outlook sees only the ghost table (fixed 560px). Every other client sees only the fluid `<div>`.

### `word-spacing:normal` on `<body>` — required

Gmail injects `word-spacing:1px` on the body element. This pushes elements apart and can break layouts. Always override it:

```html
<body style="margin:0;padding:0;word-spacing:normal;background-color:#000000;">
```

---

## Correct HTML Structure for a Single-Column Email

```html
<!DOCTYPE html>
<html lang="en" dir="ltr"
  xmlns:v="urn:schemas-microsoft-com:vml"
  xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=yes">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <!--[if mso]>
  <noscript><xml><o:OfficeDocumentSettings>
    <o:PixelsPerInch>96</o:PixelsPerInch>
  </o:OfficeDocumentSettings></xml></noscript>
  <![endif]-->
  <style>
    /* Media queries: progressive enhancement only (stripped by Gmail app) */
    @media only screen and (max-width:600px) {
      .et { font-size:26px !important; }
      .ep { padding-left:16px !important; padding-right:16px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;word-spacing:normal;background-color:#000000;">
  <div role="article" aria-roledescription="email" lang="en"
       style="background-color:#000000;">

    <!-- Full-width centering table (required for Comcast/Libero webmail) -->
    <table role="presentation" style="width:100%;border:0;border-spacing:0;">
      <tr>
        <td align="center" style="padding:24px 0;">

          <!-- Outlook ghost: fixed 560px -->
          <!--[if mso]>
          <table role="presentation" align="center"
            style="width:560px;background-color:#07000e;border:1px solid #1a003a;">
            <tr><td style="padding:0;">
          <![endif]-->

          <!-- Fluid container: 96% wide on mobile, capped at 560px -->
          <div style="width:96%;max-width:560px;background-color:#07000e;border:1px solid #1a003a;">

            <!-- Sections with different background colors get their own tables -->
            <!-- e.g. title bar, footer -->
            <table role="presentation" style="width:100%;border:0;border-spacing:0;
                   background-color:#0a0a0a;border-bottom:2px solid #c9a84c;">
              <tr>
                <td><!-- title bar content --></td>
              </tr>
            </table>

            <!-- All main content: ONE table, ONE row, ONE cell -->
            <table role="presentation" style="width:100%;border:0;border-spacing:0;">
              <tr>
                <td class="ep" style="padding:20px 28px 28px;">

                  <!-- ALL text content flows here as sibling block elements -->
                  <p style="margin:0 0 8px;font-size:38px;font-weight:bold;">TITLE</p>
                  <p style="margin:0 0 6px;font-size:13px;">Byline</p>
                  <p style="margin:0 0 20px;font-size:11px;">Tagline</p>
                  <p style="margin:0;overflow:hidden;white-space:nowrap;">─────────</p>

                  <!-- Praise blurbs — just more <p> elements -->
                  <p style="margin:18px 0 3px;font-size:13px;">"Quote here."</p>
                  <p style="margin:0;font-size:10px;">— Attribution</p>

                  <p style="margin:18px 0 0;overflow:hidden;white-space:nowrap;">─────────</p>

                  <!-- Body paragraphs -->
                  <p style="margin:18px 0 14px;font-size:13px;line-height:1.85;">First paragraph.</p>
                  <p style="margin:0;font-size:13px;line-height:1.85;">Second paragraph.</p>

                  <p style="margin:18px 0 0;overflow:hidden;white-space:nowrap;">─────────</p>

                  <!-- CTA buttons: display:inline-block <a> tags, NOT nested tables -->
                  <div style="margin:18px 0 0;">
                    <a href="https://example.com/..."
                       style="display:inline-block;padding:11px 26px;
                              border:1px solid #bf4fff;background-color:#1a003a;
                              color:#bf4fff;text-decoration:none;font-size:13px;">
                      &gt; GET THE BOOK_
                    </a>
                  </div>
                  <div style="margin:10px 0 0;">
                    <a href="https://example.com/..."
                       style="display:inline-block;padding:11px 26px;
                              border:1px solid #1aff1a;background-color:transparent;
                              color:#1aff1a;text-decoration:none;font-size:13px;">
                      &gt; READ CHAPTER 1_
                    </a>
                  </div>

                </td>
              </tr>
            </table>

            <!-- Footer: separate table because it has a different background -->
            <table role="presentation" style="width:100%;border:0;border-spacing:0;
                   background-color:#0a0a0a;border-top:1px solid #0d2020;">
              <tr>
                <td style="padding:10px 28px;">
                  <!-- footer content -->
                </td>
              </tr>
            </table>

          </div><!-- /fluid container -->

          <!--[if mso]>
            </td></tr>
          </table>
          <![endif]-->

        </td>
      </tr>
    </table>

  </div>
</body>
</html>
```

---

## CTA Buttons

Do **not** use nested tables for CTA buttons (the old approach of `<table><tr><td><a>`). Use `display:inline-block` directly on the `<a>` tag:

```html
<div style="margin:18px 0 0;">
  <a href="https://example.com/book"
     style="display:inline-block;padding:11px 26px;
            border:1px solid #bf4fff;background-color:#1a003a;
            color:#bf4fff;text-decoration:none;
            font-family:'Space Mono','Courier New',Courier,monospace;
            font-size:13px;letter-spacing:0.06em;">
    &gt; GET THE BOOK_
  </a>
</div>
```

`display:inline-block` with `padding` and `border` on `<a>` works in Gmail, Apple Mail, Outlook on Windows, Outlook on Mac, iOS Mail, Samsung Mail.

---

## Separator Lines (Terminal Aesthetic)

Unicode box-drawing characters (`────────`) are used as separator lines. Add `overflow:hidden;white-space:nowrap` to prevent wrapping or overflow on narrow screens:

```html
<p style="font-family:...; font-size:11px; color:#1a1a30;
          margin:0; overflow:hidden; white-space:nowrap;">
  ────────────────────────────────────────────────────
</p>
```

---

## Images

```html
<img src="banner.png" width="560" alt="Description"
     style="display:block;width:100%;max-width:560px;height:auto;">
```

- `width="560"` — HTML attribute: Outlook uses this, ignores CSS
- `width:100%` — fluid in all other clients
- `max-width:560px` — never stretches beyond original size
- `display:block` — eliminates Gmail's 4px descender gap under inline images

---

## Anti-Pattern Reference

| Anti-pattern | Problem | Fix |
|---|---|---|
| One `<tr><td>` per `<p>` | Mystery gaps, breaks responsiveness | All text in one `<td>` |
| `width="560"` table with no fluid fallback | Horizontal overflow on mobile | Fluid `<div style="width:96%;max-width:560px">` + MSO ghost |
| Media queries as sole responsive mechanism | Stripped by Gmail app | Fluid-hybrid as baseline, media queries as enhancement |
| Nested `<table>` per CTA button | Unnecessary complexity | `display:inline-block` on `<a>` |
| No `word-spacing:normal` on `<body>` | Gmail adds 1px word-spacing, breaks layouts | Always set inline on `<body>` |
| `padding` on `<p>` for spacing | Inconsistent across clients | Use `margin` on `<p>`, `padding` on `<td>` |

---


## Dark text on a background image: the difference-blend ink (verified 2026-11-14)

Per-client details and every trick tried: [client-fixes.md](client-fixes.md).

Readers reported light text on the light parchment in a light-design newsletter (the codex email, sent 2026-11-12). Real-client screenshots (Mailgun Inspect + Migma, through this tool) reproduced it in dark mode on **Gmail Android, Outlook.com, Outlook 2021 (Windows), Outlook Mac and Yahoo**. Fine: Apple Mail (Mac, iPhone), Gmail iOS, Gmail web, Mailbird.

These clients recolour dark text to light but leave background **images** alone, whatever `color-scheme` says. None of them darkens a colour that is already light. So codex paints each text element in a **light source colour with `mix-blend-mode: difference`**: `|parchment − source|` gives back the intended dark colour, in light and dark mode alike (`inkSource()`, `INK`, `INK_CSS` in `codex.ts`; use `ink(role)` on any new text element).

Tested in three lab rounds plus the real email (about 50 Mailgun previews):

| Client | What works |
| --- | --- |
| Gmail apps + web | the ink, gated with `u + .body .x` (needs `<body class="body">`) |
| Outlook.com / new Outlook | the ink, gated with `[class~="x_x"]` (it prefixes classes with `x_`); `@supports` and `[data-ogsc]` are stripped or ignored |
| Outlook Mac | the ink, inside `@media (prefers-color-scheme: light), (prefers-color-scheme: dark)`. It draws no `text-shadow` at all, so it must never fall through to the shadow ink. `body[data-outlook-cycle]` did not match. |
| Outlook 2021 Windows (Word) | no blend; it inverts every colour it can parse, but leaves a colour it **can't** parse (`hsl()`, `rgb(10 20 31)`) at its default black. Body/muted/faint text is written inline as `hsl()`. Accents (title, links, dropcap) stay hex and still lighten in Word dark mode. |
| Yahoo / AOL | strips `mix-blend-mode`, and its dark mode lightens every text colour (spans, links, class rules, `!important`, `hsl()`, `<font>`). It leaves **text-shadow** and **alpha-0 `rgba()`** alone, so the base rule for every client that reads `<style>` is the **shadow ink**: `color: rgba(r,g,b,0); text-shadow: 0 0 0 <ink>` (`shadowRules()`). No selector matches only Yahoo: `@media screen yahoo`, `[class^=yiv]`, `[id^=yiv]`, `[class*=yiv]` all failed. |

Didn't work anywhere useful: `-webkit-text-fill-color` (Outlook Mac only), `background-clip:text`, `color: … !important`, near-black `#000001`, `<font color>`, `mso-style-textfill-fill-color`, `mso-color-alt`. A solid `bgcolor` under the text does work, but it turns the column into a dark box in dark mode.

Order in `inkCss()`: shadow ink first (plain classes, in `@media screen`), then the blend rules, which override it where blending works. Never put `cx-ink` on an element holding an image or a button: the blend inverts them. Floated marginal figures (`data-float`) are therefore moved out in front of their paragraph, which still wraps around them and keeps the ink. Check any template change with the free, experimental `email-review simulate` first (catches known tactics only), then "Capture with all services" before sending. New templates: `docs/email-template-building.md`.

## Gmail app dark mode (verified on Android, 2026-11-07)

- **Solid backgrounds get recoloured, even `#000000`.** A `bgcolor` / `background-color` alone flipped a near-black container (and a pure-black one) to white, leaving light text unreadable. **CSS gradients are left alone**: paint dark areas as `background-color:C;background-image:linear-gradient(C,C);` (see `darkFill()` in `terminal.ts` / `codex.ts`).
- **Background PNGs were not drawn** there (CSS `url()` or the `background=` attribute), so a dark tile image does not protect a section. `repeating-linear-gradient` scanlines also appear flat; give such sections **no solid colour of their own** so they fall through to a parent's flat gradient. Outlook takes its colour from the MSO ghost table.
- **`color-scheme: light dark` on a light email (codex) makes Gmail recolour dark body text to near-white on a parchment background image.** Keep light-designed emails `light only`; Gmail then shows its own white frame around the message, which no email CSS can reach.
- **Phone text size:** Gmail's app scales text by the phone's text-size setting; `text-size-adjust:100%` did not help. Use a `@media (max-width:600px)` rule with a smaller size (codex: 18px, desktop keeps the site's 21.6px).
- **Text recolouring can't be blocked on Gmail Android (tested 2026-11-07).** In a `light dark` email, all of these still came out light: plain `color`, `-webkit-text-fill-color`, `background-clip:text` gradient text, the multiply+difference `mix-blend-mode` hack (with the text declared light), and `rgba()` colours. So a light design with dark text over a background *image* must stay `light only` and live with Gmail's white frame. (2026-11-14: a single `difference` blend with a light source colour **does** work; see the ink section above.)

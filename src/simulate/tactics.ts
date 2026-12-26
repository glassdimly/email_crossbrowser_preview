/**
 * Dark-mode and rendering TACTICS that email clients were seen using.
 *
 * EXPERIMENTAL (beta). This list is the single source for the simulator, the
 * CLI (`email-crossbrowser-preview tactics`) and docs/tactics.md (`npm run docs`).
 *
 * A tactic is a behaviour, not a client: several clients share one, and a
 * client can drop or change one in any update. Each tactic records which
 * clients showed it, on which date, and how we saw it. Nothing here is
 * guaranteed to still be true. Re-check with real-client screenshots.
 */

export interface Sighting {
  /** Client as the screenshot service named it. */
  client: string
  /** Date it was seen (YYYY-MM-DD). */
  date: string
  /** How it was seen. */
  via: string
  mode?: "light" | "dark" | "both"
}

export type SimSupport =
  /** The simulator applies it. */
  | "yes"
  /** Applied, but the exact amount or trigger is a guess. */
  | "approximate"
  /** Not simulated (listed for people and agents only). */
  | "no"

export interface Tactic {
  id: string
  name: string
  /** What the client does. */
  what: string
  /** What it does to an email. */
  effect: string
  /** What worked against it, if anything. */
  workaround?: string
  /** Things tried that did not work. */
  failed?: string
  seen: Sighting[]
  sim: SimSupport
  simNote?: string
}

const MG = "Mailgun Inspect screenshot"
const MIGMA = "Migma screenshot"
const PHONE = "The maintainer's own phone (real device)"

export const TACTICS: Tactic[] = [
  {
    id: "recolor-dark-text",
    name: "Lightens dark text in dark mode",
    what: "Text colours below a brightness threshold are rewritten to light ones. Applies to inline styles AND <style> rules, including !important.",
    effect: "Dark text on a light background IMAGE becomes light-on-light, because the image is not darkened with it.",
    workaround:
      "Colours that are already light are never darkened. Use the blend ink (light source colour + mix-blend-mode:difference) or the shadow ink (see `keep-shadow-and-alpha0`).",
    failed:
      "-webkit-text-fill-color, background-clip:text, inline or class !important, rgba(), near-black #000001, <font color>, [data-ogsc] overrides (Outlook.com), the screen+difference two-layer blend.",
    seen: [
      { client: "Gmail app, Android", date: "2026-11-07", via: PHONE, mode: "dark" },
      { client: "Gmail app, Android 16", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Gmail app, Android 16 (colour probe: only luminance > 0.6 darkened)", date: "2026-11-25", via: MG, mode: "dark" },
      { client: "Outlook.com (Chrome, Firefox)", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Outlook for Mac 2019 / Microsoft 365", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Yahoo Mail (Chrome, Windows 10)", date: "2026-11-14", via: MG, mode: "dark" },
    ],
    sim: "approximate",
    simNote:
      "Text whose relative luminance is under 0.25 gets its HSL lightness inverted (L → 1−L). Calibrated on 2026-11-14 shots: #0a141f and #4d1b7e were lightened, the blend source rgb(248,111,87) (luminance 0.32) was not. The real curves are unknown.",
  },
  {
    id: "recolor-every-colour-form",
    name: "Recolours every colour syntax",
    what: "Recolouring works on the computed colour, so the syntax does not matter: hex, hsl(), <font color>, links, purple accents, class rules with !important, -webkit-text-fill-color.",
    effect: "No colour syntax escapes it (unlike Word, see `word-unparseable-colour`).",
    seen: [{ client: "Yahoo Mail (Chrome, Windows 10)", date: "2026-11-14", via: `${MG}, lab email`, mode: "dark" }],
    sim: "yes",
    simNote: "The simulator always works on computed colours.",
  },
  {
    id: "keep-shadow-and-alpha0",
    name: "Leaves text-shadow and alpha-0 colours alone",
    what: "The recolouring skips text-shadow colours and colours with alpha 0 (alpha 0.01 and 0.05 also survived). The `transparent` keyword is replaced, though.",
    effect: "Glyphs drawn by a shadow keep their colour.",
    workaround: "Shadow ink: `color: rgba(r,g,b,0) !important; text-shadow: 0 0 0 <ink>`.",
    seen: [{ client: "Yahoo Mail (Chrome, Windows 10)", date: "2026-11-14", via: `${MG}, lab email`, mode: "dark" }],
    sim: "approximate",
    simNote: "Alpha ≤ 0.05 and text-shadow are skipped by every recolouring profile (only Yahoo was tested). `color: transparent` becomes #e8e8e8 in Yahoo dark (the real replacement colour is unknown).",
  },
  {
    id: "recolor-solid-backgrounds",
    name: "Recolours solid background colours",
    what: "bgcolor and background-color are rewritten: light ones darkened. Gmail Android once (2026-11-07/14) flipped near-black and pure-black containers to light; the 2026-11-25 colour probe showed it darkening ONLY backgrounds with luminance above ~0.6 (white, parchment, #ffd866) and keeping #c0c0c0, greys, black, #07000e, purple, teal and #bf4fff. Black text still went white, even on the kept #c0c0c0.",
    effect: "Light designs get dark boxes; dark designs can turn white with their light text on top.",
    workaround: "Dark areas: Gmail Android (2026-11-25) leaves them alone. Gradients are NOT a safe escape any more: Gmail Android, Outlook.com, Yahoo and Outlook Mac drop every gradient (feature probe).",
    seen: [
      { client: "Gmail app, Android", date: "2026-11-07", via: PHONE, mode: "dark" },
      { client: "Gmail app, Android 16", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Outlook.com", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Yahoo Mail", date: "2026-11-14", via: MG, mode: "dark" },
    ],
    sim: "approximate",
    simNote: "Gmail Android profile inverts light (L > 0.5) and near-black (L < 0.05) backgrounds and leaves the rest (#1a003a, L 0.11, was left alone on 2026-11-14); Outlook.com, Outlook Mac and Yahoo profiles darken only light ones. Outlook Mac's background handling was not checked.",
  },
  {
    id: "keep-images-and-gradients",
    name: "Leaves background images and CSS gradients alone",
    what: "Background images (CSS url(), background= attribute, VML fills) and linear-gradient backgrounds are drawn as authored in dark mode.",
    effect: "Pairs badly with `recolor-dark-text`; pairs well with dark fills painted as gradients.",
    seen: [
      { client: "Gmail app, Android", date: "2026-11-07", via: PHONE, mode: "dark" },
      { client: "Gmail app, Android 16", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Outlook.com", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Outlook for Mac", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Outlook 2021 / 2024 / Microsoft 365 desktop (Windows, VML fill)", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Yahoo Mail", date: "2026-11-14", via: MG, mode: "dark" },
    ],
    sim: "yes",
  },
  {
    id: "ignore-light-only",
    name: "Ignores color-scheme: light only",
    what: "`<meta name=color-scheme content=\"light only\">`, supported-color-schemes and `:root{color-scheme:light only}` do not stop the recolouring.",
    effect: "You cannot opt out of dark mode in these clients.",
    seen: [
      { client: "Gmail app, Android", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Outlook.com", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Outlook for Mac", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Outlook 2016–2024 / Microsoft 365 desktop (Windows)", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Yahoo Mail", date: "2026-11-14", via: MG, mode: "dark" },
    ],
    sim: "yes",
  },
  {
    id: "honour-light-only",
    name: "Honours color-scheme: light only",
    what: "With `light only` declared, no recolouring was seen in dark mode.",
    effect: "The email looks the same in both modes.",
    seen: [
      { client: "Apple Mail (macOS)", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "iOS Mail (iPhone)", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Gmail app, iOS 26", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Gmail web (Chrome)", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Outlook iOS", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Mailbird", date: "2026-11-14", via: MIGMA, mode: "dark" },
    ],
    sim: "yes",
  },
  {
    id: "dim-light-text",
    name: "Dims light text in dark mode",
    what: "Light text colours are dimmed. Gmail iOS did it only when the email declared `color-scheme: light dark`; Gmail Android dimmed bright green and off-white text in a dark design that declared `light only`.",
    effect: "A dark design looks muddy.",
    workaround: "Gmail iOS: declare `light only`, even for a dark design. Gmail Android: none found.",
    seen: [
      { client: "Gmail app, iOS 26 (email declared light dark)", date: "2026-11-14", via: MG, mode: "dark" },
      { client: "Gmail app, Android 16 (email declared light only)", date: "2026-11-14", via: MG, mode: "dark" },
    ],
    sim: "approximate",
    simNote: "Text with HSL lightness above 0.7 gets lightness × 0.72 (Gmail iOS profile: only without `light only`). The real amount is a guess; contrast usually still passes, so look at the screenshot.",
  },
  {
    id: "strip-blend",
    name: "Strips mix-blend-mode",
    what: "mix-blend-mode is removed, inline and in <style>.",
    effect: "A blend ink reaching these clients shows its light SOURCE colour: pale text even in LIGHT mode.",
    workaround: "Gate blend rules per client; never ship a bare blend class.",
    seen: [
      { client: "Yahoo Mail", date: "2026-11-14", via: MG, mode: "both" },
      { client: "AOL Mail", date: "2026-11-14", via: MG, mode: "both" },
    ],
    sim: "yes",
  },
  {
    id: "darken-light-text-light-only",
    name: "Darkens light text in LIGHT mode when the email says `light only`",
    what: "In light mode, light text colours are rewritten to dark ones when the email declares `color-scheme: light only`. The same dark design declaring `light dark` was left alone. -webkit-text-fill-color is not rewritten.",
    effect: "A dark design (light text on a dark card) turns into dark text on a dark card: unreadable.",
    workaround: "Pin each text colour with `-webkit-text-fill-color` inside `@media (prefers-color-scheme: light), (prefers-color-scheme: dark)` (terminal.ts `m-c<hex>` classes, after the Word class).",
    seen: [
      { client: "Outlook for Mac (Microsoft 365, macOS 13), email declared light only", date: "2026-11-15", via: MG, mode: "light" },
      { client: "Outlook for Mac (Microsoft 365, macOS 13), email declared light dark: NOT darkened", date: "2026-11-14", via: MG, mode: "light" },
    ],
    sim: "no",
    simNote: "RETRACTED 2026-11-25: the colour probe v2 (light only, light dark and none) showed Outlook Mac LIGHT mode leaving every text and background colour alone. The 2026-11-15 darkening was the hsl() colours being dropped (drop-modern-colour-functions), not a recolouring. No longer simulated.",
  },
  {
    id: "no-stripe-gradients",
    name: "Does not draw stripe (multi-colour) gradients",
    what: "A horizontal hard-stop linear-gradient (one stripe period), as one layer or under a shading layer, was not drawn; the cell showed its background-color, which Gmail's dark mode then darkened. Single-colour gradients (`linear-gradient(C,C)`) may or may not be drawn: they look the same either way.",
    effect: "CSS stripes and textures vanish; the fallback colour shows instead.",
    workaround: "Use a small tiled background image (christmas.ts hatbox walls). Background images were drawn in both clients.",
    seen: [
      { client: "Gmail app, Android 16", date: "2026-11-15", via: MG, mode: "dark" },
      { client: "Outlook for Mac (Microsoft 365, macOS 13)", date: "2026-11-15", via: MG, mode: "both" },
      { client: "Gmail app, Android (repeating-linear-gradient scanlines looked flat)", date: "2026-11-07", via: PHONE, mode: "dark" },
    ],
    sim: "yes",
  },
  {
    id: "drop-modern-colour-functions",
    name: "Drops hsl(), oklch(), var() and color-mix() colours",
    what: "Declarations whose value uses hsl()/hsla(), oklch(), var() or color-mix() were dropped (any property), so the element fell back to an earlier declaration or the inherited colour. Yahoo cuts only the colour out (an hsl() border keeps its width and draws in the text colour) and also drops 8-digit hex.",
    effect: "Text colours written in hsl() inherit instead: light text on a dark card can come out black.",
    workaround: "Write colours in hex. To hide a colour from Word only, put the hex in a <style> rule inside @media screen (Word ignores every @media).",
    seen: [
      { client: "Outlook.com (Chrome, Windows 10)", date: "2026-11-25", via: `${MG}, feature probe`, mode: "both" },
      { client: "Yahoo Mail (Chrome, Windows 10), token removal + #rrggbbaa", date: "2026-11-25", via: `${MG}, feature probe`, mode: "both" },
      { client: "Outlook for Mac (Microsoft 365, macOS 13)", date: "2026-11-25", via: `${MG}, feature probe`, mode: "both" },
      { client: "AOL Mail (Chrome, Windows 10)", date: "2026-11-25", via: `${MG}, feature probe`, mode: "dark" },
    ],
    sim: "yes",
    simNote: "Outlook.com, Yahoo and Outlook Mac profiles remove these declarations before rendering (Yahoo: only the colour token).",
  },
  {
    id: "gmail-strip-style-attr",
    name: "Gmail throws away the whole style attribute over one unsupported value",
    what: "A style=\"\" containing rgb() with space-separated values, oklch() or color-mix() lost EVERY declaration, including the fallback background before it. hsl(), var() with a fallback and 8-digit hex were fine.",
    effect: "An element silently loses all its inline styling.",
    workaround: "Only comma rgb(), hex, hsl() inline; keep newer syntax in <style>.",
    seen: [
      { client: "Gmail web (Chrome, Windows 10)", date: "2026-11-25", via: `${MG}, feature probe`, mode: "light" },
      { client: "Gmail app, Android 16", date: "2026-11-25", via: `${MG}, feature probe`, mode: "light" },
    ],
    sim: "yes",
    simNote: "Gmail profiles delete the whole style attribute when it contains rgb space syntax, oklch() or color-mix().",
  },
  {
    id: "drop-all-gradients",
    name: "Drops every background gradient, single-colour ones too",
    what: "linear-gradient(C,C), repeating stripes and two-colour gradients were all dropped; the background-color fallback showed. Gmail web and Apple drew them.",
    effect: "Gradient-painted areas show their fallback colour, or nothing.",
    workaround: "Always pair a gradient with a background-color (or bgcolor) you can live with.",
    seen: [
      { client: "Gmail app, Android 16", date: "2026-11-25", via: `${MG}, feature probe`, mode: "both" },
      { client: "Outlook.com", date: "2026-11-25", via: `${MG}, feature probe`, mode: "light" },
      { client: "Yahoo Mail", date: "2026-11-25", via: `${MG}, feature probe`, mode: "both" },
      { client: "Outlook for Mac (Microsoft 365, macOS 13)", date: "2026-11-25", via: `${MG}, feature probe`, mode: "both" },
    ],
    sim: "yes",
    simNote: "Those profiles drop every declaration containing gradient(.",
  },
  {
    id: "drop-data-uri",
    name: "Drops url(data:…) backgrounds",
    what: "A data: URI background image was not drawn.",
    effect: "Inline images used as backgrounds vanish.",
    workaround: "Host images.",
    seen: [
      { client: "Gmail (web and Android)", date: "2026-11-25", via: `${MG}, feature probe`, mode: "light" },
      { client: "Outlook.com", date: "2026-11-25", via: `${MG}, feature probe`, mode: "light" },
      { client: "Yahoo Mail", date: "2026-11-25", via: `${MG}, feature probe`, mode: "light" },
    ],
    sim: "yes",
  },
  {
    id: "drop-selectors",
    name: "Drops rules using :not(), attribute selectors or :root",
    what: ":not() rules were ignored by Gmail, Outlook.com, Yahoo and Outlook Mac; attribute selectors like [class~=x] by Gmail and Yahoo (Outlook.com renames classes, so they miss there); :root by everything except Apple Mail.",
    effect: "Rules written with these selectors never apply.",
    workaround: "Plain class selectors.",
    seen: [{ client: "Gmail, Outlook.com, Yahoo, Outlook Mac, new Outlook (Windows)", date: "2026-11-25", via: `${MG}, feature probe`, mode: "light" }],
    sim: "yes",
  },
  {
    id: "drop-custom-properties",
    name: "Drops CSS custom properties",
    what: "`--x:` definitions in <style> were removed. Outlook.com, Yahoo and Outlook Mac also dropped declarations using var(); Gmail kept them, so the value resolved to nothing (transparent).",
    effect: "Anything coloured through a CSS variable loses its colour.",
    workaround: "No CSS variables in email.",
    seen: [{ client: "Gmail, Outlook.com, Yahoo, Outlook Mac", date: "2026-11-25", via: `${MG}, feature probe`, mode: "light" }],
    sim: "yes",
  },
  {
    id: "drop-text-fill",
    name: "Drops -webkit-text-fill-color",
    what: "-webkit-text-fill-color was removed; the plain colour showed.",
    effect: "Colour pins that rely on it (terminal.ts m-c fill rules) do nothing there.",
    workaround: "Use it only as an extra for Apple Mail / Outlook Mac.",
    seen: [{ client: "Gmail (web and Android), Outlook.com, Yahoo", date: "2026-11-25", via: `${MG}, feature probe`, mode: "light" }],
    sim: "yes",
  },
  {
    id: "gmail-drop-body-style",
    name: "Gmail drops <style> blocks inside <body>",
    what: "A second <style> placed in <body> was ignored by Gmail web and Gmail Android (Outlook.com, Yahoo, Outlook Mac, Apple used it).",
    effect: "Rules there never reach Gmail.",
    workaround: "Keep every <style> in <head>.",
    seen: [{ client: "Gmail (web and Android)", date: "2026-11-25", via: `${MG}, feature probe`, mode: "light" }],
    sim: "yes",
  },
  {
    id: "yahoo-cut-after-scheme-media",
    name: "Yahoo ignores everything after the first prefers-color-scheme query in a <style>",
    what: "In the feature probe every rule placed after the first `@media (prefers-color-scheme…)` block in the same <style> was ignored (@supports, CSS variables, display:none, :root, u + .body), while a separate <style> in <body> still worked. In Thinspace Christmas v6 the hex colour block placed right after such a query did not apply, and the text stayed dark on the dark card.",
    effect: "Any rule written after a dark-mode query never reaches Yahoo.",
    workaround: "Put prefers-color-scheme queries LAST in each <style> block (terminal.ts since 2026-11-25).",
    seen: [
      { client: "Yahoo Mail (Chrome, Windows 10), feature probe", date: "2026-11-25", via: `${MG}, feature probe`, mode: "both" },
      { client: "Yahoo Mail (Chrome, Windows 10), Thinspace Christmas v6", date: "2026-11-25", via: MG, mode: "light" },
    ],
    sim: "yes",
    simNote: "Yahoo profiles cut each <style> block at its first prefers-color-scheme query.",
  },
  {
    id: "no-style-blocks",
    name: "Ignores <style> blocks entirely",
    what: "No rule from any <style> block applied (classes, ids, @media, all of it); only inline styles worked. Also dropped rgba(), currentColor, opacity and modern colour functions; comma rgb() and hex were fine.",
    effect: "Anything styled only through classes falls back to the inline styles, so responsive and dark-mode rules never apply.",
    workaround: "Inline every style that matters.",
    seen: [
      { client: "GMX (Chrome, Windows 10)", date: "2026-11-25", via: `${MG}, feature probe v2`, mode: "light" },
      { client: "web.de (Chrome, Windows 10)", date: "2026-11-25", via: `${MG}, feature probe v2`, mode: "light" },
    ],
    sim: "yes",
    simNote: "gmx-webde-light profile.",
  },
  {
    id: "probe-v2-hiding-layout",
    name: "Hiding, layout and selector support (probe v2)",
    what: "Gmail: no visibility:hidden, hidden attribute, position, :first-child, :nth-child, ::before, data: or inline SVG images. Outlook.com and Outlook Mac: no position, hidden attribute, :first-child/:nth-child/::before, inline SVG (Outlook.com showed a data: PNG but not a data: SVG). Yahoo: no max-height:0/overflow:hidden hiding, position, :nth-child, ::before. Outlook 2016 (Windows) did NOT hide inline display:none (2021 and 365 did); Word drew no border-radius, box-shadow, opacity, floats, inline-block or min-width.",
    effect: "Hidden preheaders/alternates can show; overlay and pseudo-element tricks vanish.",
    workaround: "Hide with inline display:none + mso-hide:all + max-height:0;overflow:hidden together; avoid position and pseudo-elements.",
    seen: [{ client: "Gmail, Outlook.com, Yahoo, Outlook Mac, Outlook 2016/2021/365", date: "2026-11-25", via: `${MG}, feature probe v2`, mode: "light" }],
    sim: "approximate",
    simNote: "Modelled per profile (removed properties, selectors, hidden attribute, data:/inline SVG images); Word's layout losses are not.",
  },
  {
    id: "measured-dark-colour-maps",
    name: "Dark-mode colour maps, measured",
    what: "Colour probe v2 (12 backgrounds × 3 paint methods × 5 text colours, schemes none / light only / light dark). Text mapping never depended on the background. Gmail web, AOL: no recolouring. Gmail Android, Yahoo: only backgrounds with luminance > ~0.6 darkened; black text → white (Yahoo also lightens grey/green/purple text). Outlook.com, Outlook Mac: light backgrounds darkened, all text lightened. Outlook Windows (2021, 365): every colour mirrored (white → #242424, black → #f4f4f4). Apple Mail (iOS, macOS): mirrored like Word when NO scheme is declared; left alone when `light only` or `light dark` is declared. Gmail iOS: mirrored when no scheme or `light dark` is declared; left alone only for `light only`. Gmail Android, Outlook.com, Outlook Mac, Word, Yahoo ignored the declared scheme.",
    effect: "Undeclared emails get inverted in Apple Mail, Gmail iOS and Word; `light only` protects you in Apple Mail and Gmail iOS, nowhere else.",
    workaround: "Declare `color-scheme` (Apple honours it). For the rest, design for the measured maps (src/simulate/colour-maps.json).",
    seen: [{ client: "Gmail web/Android/iOS, Outlook.com, Outlook Mac, Outlook 2021/365, new Outlook, Yahoo, AOL, Apple Mail iOS/macOS", date: "2026-11-25", via: `${MG}, colour probe v2`, mode: "dark" }],
    sim: "yes",
    simNote: "Profiles with colourMap use the measured input → output pairs (inverse-distance interpolation between them) instead of a formula; chosen by the email's declared scheme. Regenerate with scripts/derive-colour-maps.py after a new capture.",
  },
  {
    id: "preheader-hiding",
    name: "Hidden preheader: which hiding methods leak",
    what: "Preheader probe (12 methods, red LEAK text in a green cell). Outlook 2016 (Windows) showed the text for display:none on a <div> (with or without mso-hide:all), max-height:0, the usual full set (display:none, 1px, max 0, opacity 0, mso-hide), visibility:hidden, a <style> class and width/height 0. It hid: a <span> with display:none + mso-hide:all, a <table> with display:none + mso-hide:all, and an !mso conditional; font-size:0 + line-height:0 left a 1px sliver. Outlook 2019 leaked only max-height:0 + overflow:hidden. Every other client tested (Gmail web/Android/iOS, Apple Mail macOS/iOS, Outlook.com, Outlook 2021, 365, new Outlook, Outlook Mac, Yahoo, AOL) hid all 12.",
    effect: "A <div>-based preheader shows up as stray text at the top of the email in Outlook 2016.",
    workaround: "Use <span style=\"display:none;mso-hide:all;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden\">…</span> (P08 passed everywhere tested).",
    seen: [
      { client: "Outlook 2016 (Windows 10)", date: "2026-11-25", via: `${MG}, preheader probe`, mode: "light" },
      { client: "Outlook 2019 (Windows)", date: "2026-11-25", via: `${MG}, preheader probe`, mode: "light" },
    ],
    sim: "no",
    simNote: "Not simulated: there is no Outlook 2016 profile.",
  },
  {
    id: "drop-hsl-colour",
    name: "Ignores text and background colours written with hsl()",
    what: "`color:hsl(…)` and `background-color:hsl(…)` were ignored: purple/green terminal headings, quotes and body text fell back to the inherited colour (white/grey), links to default blue.",
    effect: "The design's accent colours vanish; in light mode the fallback text can end up dark on a dark card.",
    workaround: "Restate each colour in hex behind the Outlook Mac / Apple Mail gate (terminal.ts `m-c<hex>` classes), or write colours in hex.",
    seen: [
      { client: "Outlook for Mac (Microsoft 365, macOS 13), sent Thinspace launch cd4c6f289941", date: "2026-11-25", via: MG, mode: "both" },
    ],
    sim: "yes",
    simNote: "Outlook Mac profiles delete color/background-color declarations written in hsl() before rendering.",
  },
  {
    id: "drop-hsl-border",
    name: "Drops a border shorthand written with hsl()",
    what: "`border:1px solid hsl(…)` on a link button drew no border at all. A later rule setting only `border-color` (hex) did not bring it back; a rule restating the full `border:1px solid #hex` did. hsl() background-color and text colour on the same link were drawn.",
    effect: "Outlined buttons lose their box and read as plain links.",
    workaround: "Restate the whole shorthand in hex behind a gate only Outlook Mac and Apple Mail apply (terminal.ts `m-b<hex>` classes inside `@media (prefers-color-scheme: light), (prefers-color-scheme: dark)`).",
    seen: [
      { client: "Outlook for Mac (Microsoft 365, macOS 13)", date: "2026-11-15", via: MG, mode: "both" },
    ],
    sim: "yes",
    simNote: "Outlook Mac profiles delete every border declaration that uses hsl(), inline or in <style>, before rendering (added 2026-11-19).",
  },
  {
    id: "drop-scheme-media",
    name: "Ignores prefers-color-scheme media queries",
    what: "Rules inside `@media (prefers-color-scheme: …)` do not apply, in either mode.",
    effect: "A rule gated on `(prefers-color-scheme: light), (prefers-color-scheme: dark)` reaches Outlook Mac and Apple Mail but not these clients.",
    workaround: "That is how the Outlook Mac blend ink is kept away from Yahoo, which would otherwise show the pale blend source.",
    seen: [
      { client: "Yahoo Mail (Chrome, Windows 10) — INFERRED: the final codex email, whose Outlook Mac blend gate would have paled Yahoo's text, rendered correctly", date: "2026-11-14", via: MG, mode: "both" },
    ],
    sim: "yes",
  },
  {
    id: "no-text-shadow",
    name: "Draws no text-shadow",
    what: "text-shadow is not drawn at all, in either mode.",
    effect: "Shadow ink leaves the text invisible.",
    workaround: "Give these clients the blend ink in both schemes: `@media (prefers-color-scheme: light), (prefers-color-scheme: dark)`.",
    seen: [
      { client: "Outlook for Mac (Microsoft 365)", date: "2026-11-14", via: MG, mode: "both" },
      { client: "Outlook 2016–2024 (Windows, Word engine)", date: "2026-11-14", via: MG, mode: "both" },
    ],
    sim: "yes",
  },
  {
    id: "prefix-class-names",
    name: "Prefixes class names",
    what: "Every class gets an `x_` prefix, and class selectors in <style> are rewritten to match. Attribute selector VALUES are not rewritten.",
    effect: "`[class~=\"x_name\"]` matches only in this client: a reliable way to target it.",
    seen: [{ client: "Outlook.com", date: "2026-11-14", via: MG, mode: "both" }],
    sim: "yes",
  },
  {
    id: "drop-supports",
    name: "Drops @supports blocks",
    what: "@supports rules are stripped or never apply.",
    effect: "@supports cannot be used as a gate.",
    seen: [
      { client: "Outlook.com (stripped)", date: "2026-11-14", via: MG, mode: "both" },
      { client: "Outlook for Mac (not applied)", date: "2026-11-14", via: MG, mode: "both" },
      { client: "Outlook Windows (Word, ignored)", date: "2026-11-14", via: MG, mode: "both" },
    ],
    sim: "yes",
  },
  {
    id: "body-replaced",
    name: "Replaces the body element (the `u + .body` hook)",
    what: "The <body> element is rewritten into a div that keeps its class and follows a <u> element.",
    effect: "`u + .body .x` matches only in Gmail, given `<body class=\"body\">`.",
    seen: [
      { client: "Gmail app, Android 16", date: "2026-11-14", via: MG, mode: "both" },
      { client: "Gmail app, iOS 26", date: "2026-11-14", via: MG, mode: "both" },
      { client: "Gmail web", date: "2026-11-14", via: MG, mode: "both" },
    ],
    sim: "yes",
  },
  {
    id: "no-client-only-selector",
    name: "Offers no selector that matches only it",
    what: "None of these matched Yahoo alone: `@media screen yahoo`, `[class^=\"yiv\"]`, `[id^=\"yiv\"] .x`, `[class*=\"yiv\"]`. `body[data-outlook-cycle]` did not match in Outlook Mac.",
    effect: "Fixes for these clients have to be the default rule that the other clients override.",
    seen: [
      { client: "Yahoo Mail", date: "2026-11-14", via: `${MG}, lab email` },
      { client: "Outlook for Mac", date: "2026-11-14", via: `${MG}, lab email` },
    ],
    sim: "no",
    simNote: "Nothing to simulate: the absence of a hook.",
  },
  {
    id: "autolink-domains",
    name: "Turns plain domain names into links",
    what: "Text like `example.com` becomes a link with the client's own styling.",
    effect: "Unexpected blue, underlined text.",
    seen: [{ client: "Gmail app, Android", date: "2026-11-07", via: PHONE }],
    sim: "approximate",
    simNote: "The simulator links .com/.org/.net/.io/.music words in #1155cc (Gmail's real colour not measured).",
  },
  {
    id: "phone-text-scale",
    name: "Scales text on phones",
    what: "The Gmail Android app applied the system text scale (~1.45×) to the email.",
    effect: "Desktop-sized body text becomes huge on a phone.",
    workaround: "Size phone text down in a `max-width:600px` media query; `text-size-adjust:100%` gave mixed results.",
    seen: [{ client: "Gmail app, Android", date: "2026-11-07", via: PHONE }],
    sim: "no",
  },
  {
    id: "word-ignores-modern-css",
    name: "Ignores @media, blending, shadows and CSS background images",
    what: "Word ignores @media, @supports, mix-blend-mode, text-shadow and CSS background images (only VML fills draw images). It still applies plain class rules.",
    effect: "Everything inside @media is free to target other clients; images need VML.",
    seen: [{ client: "Outlook 2016 / 2021 / 2024 / Microsoft 365 desktop (Windows)", date: "2026-11-14", via: `${MG}, ${MIGMA}`, mode: "both" }],
    sim: "yes",
    simNote: "The Word profile also uncomments `<!--[if mso]>` blocks, drops `<!--[if !mso]><!-->` blocks and draws v:rect/v:fill as a plain tiled div. No other Word layout rule is simulated.",
  },
  {
    id: "word-first-class-only",
    name: "Applies only the first class",
    what: "With `class=\"a b\"`, only `a`'s rules apply.",
    effect: "Client-specific classes must come first.",
    seen: [{ client: "Outlook 2021 (Windows)", date: "2026-11-14", via: MG, mode: "both" }],
    sim: "yes",
  },
  {
    id: "word-invert-parseable",
    name: "Inverts every colour it can parse",
    what: "In dark mode Word inverts text and background colours it understands (hex, rgb(a,b,c), class colours, <font color>). Bright colours are pushed dark and dim ones light; a relative luminance of about 0.30 reads well in both modes.",
    effect: "Dark designs flip to pale lavender; accents lighten.",
    workaround: "Give Word its own ~0.30-luminance colour per element in a Word-only class (`wordColor()` in terminal.ts).",
    seen: [{ client: "Outlook 2021 / 2024 / Microsoft 365 desktop (Windows)", date: "2026-11-14", via: MG, mode: "dark" }],
    sim: "approximate",
    simNote: "Relative luminance mirrored around 0.30 (0.30 stays, black ↔ white), hue and saturation kept. The 0.30 point is from a ladder test; the rest of the curve is a guess.",
  },
  {
    id: "word-unparseable-colour",
    name: "Falls back to its automatic colour for colours it can't parse",
    what: "hsl(), rgba() and space-separated rgb() are dropped. The text takes Word's automatic colour, which contrasts with the background Word thinks it is on (a VML fill colour is NOT recoloured).",
    effect: "`color:hsl(...)` is the \"Word-blind\" trick: every other client shows the real colour, Word shows auto.",
    seen: [{ client: "Outlook 2021 (Windows)", date: "2026-11-14", via: `${MG}, lab email`, mode: "both" }],
    sim: "approximate",
    simNote: "Auto = black or white, whichever contrasts more with the nearest solid background or VML fill colour (Outlook's canvas when none).",
  },
  {
    id: "word-page-background",
    name: "Inverts the v:background page colour",
    what: "A `v:background` page fill is inverted to white in dark mode, and automatic text turns black.",
    effect: "Text on a dark VML card becomes invisible.",
    workaround: "Don't add a page background for Word.",
    seen: [{ client: "Outlook 2021 (Windows)", date: "2026-11-14", via: MG, mode: "dark" }],
    sim: "no",
  },
  {
    id: "word-div-background",
    name: "Does not paint <div> backgrounds",
    what: "A <div> with background-color #07000e, visible to Word, did not show (neither dark nor inverted) in dark mode; the VML image fill behind it did.",
    effect: "Div backgrounds are a safe place for colours Word must not invert, and useless for colours Word must show.",
    seen: [{ client: "Outlook 2021 / 2024 / Microsoft 365 desktop (Windows) — INFERRED from the fixed Thinspace email", date: "2026-11-14", via: MG, mode: "dark" }],
    sim: "yes",
  },
  {
    id: "word-link-box",
    name: "Paints a link's background only behind its text",
    what: "On an <a> button, a hex border is drawn and the padding stays as space inside it, but the background colour fills only the text's own box. A border written in hsl() is dropped whole (Word can't parse the colour).",
    effect: "Filled buttons look like a highlighted word inside an empty frame; hsl()-bordered buttons lose their box.",
    workaround: "Wrap each button in a Word-only table cell that carries the fill, border and padding.",
    seen: [
      { client: "Outlook 2021 (Windows), Thinspace hsl() borders: box gone", date: "2026-11-14", via: MG, mode: "both" },
      { client: "Outlook 2021 (Windows), Codex hex border: box drawn, fill behind text only", date: "2026-11-14", via: MG, mode: "light" },
    ],
    sim: "yes",
    simNote: "Word profiles drop border declarations whose colour Word can't parse, and move an <a>'s background colour onto an inner span (recalibrated 2026-11-19; before that the simulator wrongly removed every link border and padding).",
  },
  {
    id: "word-default-link-colour",
    name: "Paints links its own dark blue",
    what: "Links without a colour Word can use get Word's default blue.",
    workaround: "`a { color: windowtext }` in a Word-only <style>.",
    effect: "Dark-blue links on a dark design.",
    seen: [{ client: "Outlook 2021 (Windows)", date: "2026-11-14", via: MG, mode: "both" }],
    sim: "no",
  },
  {
    id: "first-gif-frame",
    name: "Shows only the first frame of animated GIFs",
    what: "Animated GIFs do not animate.",
    effect: "Put the meaningful frame first.",
    seen: [{ client: "Outlook Windows (Word)", date: "2026-11-14", via: MG }],
    sim: "no",
  },
  {
    id: "thread-trim",
    name: "Hides repeated content in a thread",
    what: "Messages with the same subject are threaded and content seen before is collapsed behind \"•••\".",
    effect: "Repeated proofs look cut off.",
    workaround: "Give each test send a unique subject.",
    seen: [{ client: "Gmail web / app", date: "2026-11-14", via: PHONE }],
    sim: "no",
  },
]

export const tacticById = new Map(TACTICS.map((t) => [t.id, t]))

/**
 * Probe emails: self-reporting test cards sent to real clients so their behaviour can be copied into the
 * simulator's tactics (src/simulate/tactics.ts).  Writes fixtures/probes/*.html.
 *
 *   node --no-warnings=ExperimentalWarning scripts/probes.ts
 *
 * Feature probe (probe-features-<scheme>.html): every result cell starts RED (#d01010) and the feature under
 * test paints it GREEN (#10a010). Green = the client applied it, red = it dropped it. A few rows are only
 * meant to go green in one client family (they say so). Each row has a short id (F01…) for the notes.
 *
 * Colour probe (probe-colours-<scheme>.html): a grid of known background × text colours, each cell
 * labelled with its hex values, painted three ways (background-color, background-image gradient,
 * and on a bgcolor attribute). Read off a dark-mode screenshot to see each client's colour transform.
 *
 * <scheme>: "none" (no color-scheme declared), "light" (`light only`), "lightdark" (`light dark`).
 */

import { mkdirSync, writeFileSync } from "node:fs"

const RED = "#d01010"
const GREEN = "#10a010"
const out = new URL("../fixtures/probes/", import.meta.url)
mkdirSync(out, { recursive: true })

type Scheme = "none" | "light" | "lightdark"
const head = (title: string, scheme: Scheme, css: string) => `<!doctype html>
<html lang="en"${scheme === "none" ? "" : ` style="color-scheme:${scheme === "light" ? "light only" : "light dark"}"`}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${scheme === "none" ? "" : `<meta name="color-scheme" content="${scheme === "light" ? "light only" : "light dark"}">
<meta name="supported-color-schemes" content="${scheme === "light" ? "light only" : "light dark"}">`}
<title>${title}</title>
<style>
${css}
</style>
</head>`

interface Row {
  id: string
  label: string
  /** Attributes for the result <td> (style is prefixed with the red base unless raw). */
  td?: string
  style?: string
  inner?: string
  /** Don't add the red base background. */
  raw?: boolean
}

const F: Row[] = [
  // Colour syntax (inline)
  { id: "F01", label: "control: hex background", style: `background-color:${GREEN};` },
  { id: "F02", label: "hsl() background", style: "background-color:hsl(120,82%,35%);" },
  { id: "F03", label: "hsla() background", style: "background-color:hsla(120,82%,35%,1);" },
  { id: "F04", label: "rgb(r,g,b) background", style: "background-color:rgb(16,160,16);" },
  { id: "F05", label: "rgb(r g b) space syntax", style: "background-color:rgb(16 160 16);" },
  { id: "F06", label: "8-digit hex #rrggbbaa", style: "background-color:#10a010ff;" },
  { id: "F07", label: "named colour (green)", style: "background-color:green;" },
  { id: "F08", label: "oklch()", style: "background-color:oklch(0.6 0.18 142);" },
  { id: "F09", label: "var(--x, fallback) inline", style: `background-color:var(--nope,${GREEN});` },
  { id: "F10", label: "color-mix()", style: `background-color:color-mix(in srgb, ${GREEN} 100%, white);` },
  { id: "F11", label: "background shorthand, hsl()", style: "background:hsl(120,82%,35%);" },
  { id: "F12", label: "bgcolor attribute only", raw: true, td: `bgcolor="${GREEN}"` },
  // Images and gradients
  { id: "F13", label: "linear-gradient, one colour", style: `background-image:linear-gradient(${GREEN},${GREEN});` },
  { id: "F14", label: "repeating stripes (green/dark green)", style: `background-image:repeating-linear-gradient(90deg,${GREEN} 0,${GREEN} 6px,#0a600a 6px,#0a600a 12px);` },
  { id: "F15", label: "two-colour linear-gradient", style: `background-image:linear-gradient(90deg,${GREEN},#0a600a);` },
  { id: "F16", label: "data: URI background image (green)", style: "background-image:url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%222%22 height=%222%22><rect width=%222%22 height=%222%22 fill=%22%2310a010%22/></svg>');" },
  // Borders (a 24px top border paints over the red)
  { id: "F17", label: "border-top hex", inner: `<div style="border-top:28px solid ${GREEN};font-size:0;line-height:0;">&nbsp;</div>`, style: "padding:0;" },
  { id: "F18", label: "border-top hsl()", inner: `<div style="border-top:28px solid hsl(120,82%,35%);font-size:0;line-height:0;">&nbsp;</div>`, style: "padding:0;" },
  { id: "F19", label: "hsl border, then border-color hex", inner: `<div style="border-top:28px solid hsl(0,80%,40%);border-top-color:${GREEN};font-size:0;line-height:0;">&nbsp;</div>`, style: "padding:0;" },
  { id: "F20", label: "border-top on <a>", style: "padding:0;", inner: `<a href="https://example.com/" style="display:block;border-top:28px solid ${GREEN};font-size:0;line-height:0;text-decoration:none;">&nbsp;</a>` },
  { id: "F21", label: "padding on <a> with green fill", style: "padding:0;", inner: `<a href="https://example.com/" style="display:block;padding:8px 0;background-color:${GREEN};color:${GREEN};text-decoration:none;font-size:12px;">link</a>` },
  // Text ink
  { id: "F22", label: "text colour hsl() (blocks green?)", raw: true, td: `style="background-color:#ffffff;color:${RED};font-size:22px;font-weight:bold;"`, inner: `<span style="color:hsl(120,82%,35%);">████████</span>` },
  { id: "F23", label: "-webkit-text-fill-color over red", raw: true, td: `style="background-color:#ffffff;font-size:22px;font-weight:bold;"`, inner: `<span style="color:${RED};-webkit-text-fill-color:${GREEN};">████████</span>` },
  { id: "F24", label: "shadow ink: alpha-0 text + text-shadow (blank = no)", raw: true, td: `style="background-color:#ffffff;font-size:22px;font-weight:bold;"`, inner: `<span style="color:rgba(0,0,0,0);text-shadow:0 0 0 ${GREEN};">████████</span>` },
  { id: "F25", label: "mix-blend-mode difference (pink = no)", raw: true, td: `style="background-color:#ffffff;font-size:22px;font-weight:bold;"`, inner: `<span style="color:#ef5fef;mix-blend-mode:difference;">████████</span>` },
  // <style> block
  { id: "F26", label: "<style> class rule", td: `class="p-cls"` },
  { id: "F27", label: "second class only (class=\"zz p-second\")", td: `class="zz p-second"` },
  { id: "F28", label: "attribute selector [class~=p-attr]", td: `class="p-attr"` },
  { id: "F29", label: ":not() selector", td: `class="p-not"` },
  { id: "F30", label: "@media screen", td: `class="p-screen"` },
  { id: "F31", label: "@media (min-width:1px)", td: `class="p-minw"` },
  { id: "F32", label: "@media (prefers-color-scheme: dark): green in DARK only", td: `class="p-dark"` },
  { id: "F33", label: "@media (prefers-color-scheme: light)", td: `class="p-light"` },
  { id: "F34", label: "@media (light),(dark) gate (Mac/Apple)", td: `class="p-gate"` },
  { id: "F35", label: "@supports (display:block)", td: `class="p-supports"` },
  { id: "F36", label: "CSS variable in <style>", td: `class="p-var"` },
  { id: "F37", label: "second <style> block in <body>", td: `class="p-body-style"` },
  { id: "F38", label: "display:none hides a red layer", raw: true, td: `style="background-color:${GREEN};padding:0;"`, inner: `<div class="p-hide" style="background-color:${RED};height:28px;font-size:0;line-height:0;">&nbsp;</div>` },
  // Client fingerprints (green only in one family)
  { id: "F39", label: "u + .body (green = Gmail)", td: `class="p-gmail"` },
  { id: "F40", label: "[class~=x_p-olc] (green = Outlook.com)", td: `class="p-olc"` },
  { id: "F41", label: "[data-ogsb] (green = Outlook.com dark)", td: `class="p-ogsb"` },
  { id: "F42", label: "mso conditional (green = Word engine)", raw: true, td: `style="background-color:${RED};padding:0;"`, inner: `<!--[if mso]><table role="presentation" width="100%"><tr><td bgcolor="${GREEN}" style="background-color:${GREEN};height:28px;">&nbsp;</td></tr></table><![endif]-->` },
  { id: "F43", label: "!mso conditional (green = not Word)", raw: true, td: `style="background-color:${RED};padding:0;"`, inner: `<!--[if !mso]><!--><div style="background-color:${GREEN};height:28px;font-size:0;line-height:0;">&nbsp;</div><!--<![endif]-->` },
  { id: "F44", label: ":root / html selector", td: `class="p-root"` },
  { id: "F45", label: "border-radius 14px (corners visible?)", raw: true, td: `style="background-color:#ffffff;padding:2px;"`, inner: `<div style="background-color:${GREEN};border-radius:14px;height:24px;font-size:0;line-height:0;">&nbsp;</div>` },
  { id: "F46", label: "box-shadow (dark halo = yes)", raw: true, td: `style="background-color:#ffffff;padding:6px 10px;"`, inner: `<div style="background-color:${GREEN};box-shadow:0 0 0 5px #000000;height:16px;font-size:0;line-height:0;">&nbsp;</div>` },
]


// ── Probe v2 extras (2026-11-25) ─────────────────────────────────────────
const SVG_GREEN = "data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%2210%22><rect width=%2210%22 height=%2210%22 fill=%22%2310a010%22/></svg>"
const PNG_GREEN = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMQWMAAAAFOAKmbjF8dAAAAAElFTkSuQmCC"
const F2: Row[] = [
  // Hiding (green = the red layer was hidden)
  { id: "H01", label: "inline display:none hides red", raw: true, td: `style="background-color:${GREEN};padding:0;"`, inner: `<div style="display:none;background-color:${RED};height:28px;">&nbsp;</div>` },
  { id: "H02", label: "max-height:0;overflow:hidden hides red", raw: true, td: `style="background-color:${GREEN};padding:0;height:28px;"`, inner: `<div style="max-height:0;overflow:hidden;background-color:${RED};height:28px;">&nbsp;</div>` },
  { id: "H03", label: "mso-hide:all hides red (Word only)", raw: true, td: `style="background-color:${GREEN};padding:0;height:28px;"`, inner: `<div style="mso-hide:all;background-color:${RED};height:28px;">&nbsp;</div>` },
  { id: "H04", label: "visibility:hidden hides red", raw: true, td: `style="background-color:${GREEN};padding:0;"`, inner: `<div style="visibility:hidden;background-color:${RED};height:28px;">&nbsp;</div>` },
  { id: "H05", label: "opacity:0 hides red", raw: true, td: `style="background-color:${GREEN};padding:0;"`, inner: `<div style="opacity:0;background-color:${RED};height:28px;">&nbsp;</div>` },
  { id: "H06", label: "hidden attribute hides red", raw: true, td: `style="background-color:${GREEN};padding:0;height:28px;"`, inner: `<div hidden style="background-color:${RED};height:28px;">&nbsp;</div>` },
  { id: "H07", label: "width:0;height:0;overflow:hidden hides red", raw: true, td: `style="background-color:${GREEN};padding:0;height:28px;"`, inner: `<div style="width:0;height:0;overflow:hidden;background-color:${RED};">&nbsp;&nbsp;&nbsp;&nbsp;</div>` },
  { id: "H08", label: "<style> .x{display:none} BEFORE any scheme query", td: `class="p2-hide-wrap"`, raw: true, inner: `<div class="p2-hide" style="background-color:${RED};height:28px;">&nbsp;</div>` },
  // Layout (green fills the cell only when supported)
  { id: "L01", label: "flex-grow fills (half red = no)", style: "padding:0;", inner: `<div style="display:flex;"><div style="flex-grow:1;width:50%;background-color:${GREEN};height:28px;">&nbsp;</div></div>` },
  { id: "L02", label: "float left+right halves", style: "padding:0;", inner: `<div style="overflow:hidden;height:28px;"><div style="float:left;width:50%;height:28px;background-color:${GREEN};"></div><div style="float:right;width:50%;height:28px;background-color:${GREEN};"></div></div>` },
  { id: "L03", label: "position:absolute; inset 0", style: "padding:0;", inner: `<div style="position:relative;height:28px;"><div style="position:absolute;top:0;left:0;right:0;bottom:0;background-color:${GREEN};"></div></div>` },
  { id: "L04", label: "min-width:100% on a 50% div", style: "padding:0;", inner: `<div style="width:50%;min-width:100%;height:28px;background-color:${GREEN};"></div>` },
  { id: "L05", label: "calc() width", style: "padding:0;", inner: `<div style="width:50%;width:calc(100% - 0px);height:28px;background-color:${GREEN};"></div>` },
  { id: "L06", label: "max-width:50% on a 100% div (half red = yes!)", style: "padding:0;", inner: `<div style="width:100%;max-width:50%;height:28px;background-color:${GREEN};"></div>` },
  { id: "L07", label: "display:inline-block width 50% x2", style: "padding:0;font-size:0;", inner: `<div style="display:inline-block;width:50%;height:28px;background-color:${GREEN};"></div><div style="display:inline-block;width:50%;height:28px;background-color:${GREEN};"></div>` },
  { id: "L08", label: "nested table width=100% bgcolor", style: "padding:0;", inner: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="${GREEN}" height="28" style="background-color:${GREEN};height:28px;">&nbsp;</td></tr></table>` },
  { id: "L09", label: "@media (max-width:600px): green on narrow", td: `class="p2-narrow"` },
  { id: "L10", label: "@media (min-width:601px): green on wide", td: `class="p2-wide"` },
  // Selectors
  { id: "S01", label: "#id selector", td: `id="p2id"` },
  { id: "S02", label: "descendant .a .b", raw: true, td: `class="p2-a" style="padding:0;"`, inner: `<div class="p2-b" style="background-color:${RED};height:28px;">&nbsp;</div>` },
  { id: "S03", label: "child .a > .b", raw: true, td: `class="p2-ca" style="padding:0;"`, inner: `<div class="p2-cb" style="background-color:${RED};height:28px;">&nbsp;</div>` },
  { id: "S04", label: "adjacent .a + .b", raw: true, td: `style="padding:0;"`, inner: `<span class="p2-sa"></span><div class="p2-sb" style="background-color:${RED};height:28px;">&nbsp;</div>` },
  { id: "S05", label: ":first-child", raw: true, td: `style="padding:0;"`, inner: `<div class="p2-fc" style="background-color:${RED};height:28px;">&nbsp;</div>` },
  { id: "S06", label: ":nth-child(1)", raw: true, td: `style="padding:0;"`, inner: `<div class="p2-nth" style="background-color:${RED};height:28px;">&nbsp;</div>` },
  { id: "S07", label: "::before content block", raw: true, td: `class="p2-before" style="background-color:${RED};padding:0;"` },
  { id: "S08", label: "element.class (td.p2-el)", td: `class="p2-el"` },
  { id: "S09", label: "UPPER-case class (.P2-UP)", td: `class="P2-UP"` },
  { id: "S10", label: "rule without !important vs inline red", td: `class="p2-noimp"` },
  // Text / colour forms
  { id: "T01", label: "currentColor border", style: "padding:0;", inner: `<div style="color:${GREEN};border-top:28px solid currentColor;font-size:0;line-height:0;">&nbsp;</div>` },
  { id: "T02", label: "background-color:transparent over green", raw: true, td: `style="background-color:${GREEN};padding:0;"`, inner: `<div style="background-color:${RED};background-color:transparent;height:28px;">&nbsp;</div>` },
  { id: "T03", label: "color:inherit (text blocks)", raw: true, td: `style="background-color:#ffffff;font-size:22px;font-weight:bold;color:${GREEN};"`, inner: `<span style="color:${RED};color:inherit;">████████</span>` },
  { id: "T04", label: "<font color> attribute (text blocks)", raw: true, td: `style="background-color:#ffffff;font-size:22px;font-weight:bold;"`, inner: `<font color="${GREEN}">████████</font>` },
  { id: "T05", label: "rgba() background alpha 1", style: "background-color:rgba(16,160,16,1);" },
  { id: "T06", label: "rgba() alpha 0.5 over green (green/olive = yes)", raw: true, td: `style="background-color:${GREEN};padding:0;"`, inner: `<div style="background-color:rgba(16,160,16,0.5);height:28px;">&nbsp;</div>` },
  // Images
  { id: "I01", label: "<img> data: SVG", style: "padding:0;", inner: `<img src="${SVG_GREEN}" width="100%" height="28" alt="" style="display:block;width:100%;height:28px;">` },
  { id: "I02", label: "<img> data: PNG base64", style: "padding:0;", inner: `<img src="${PNG_GREEN}" width="100%" height="28" alt="" style="display:block;width:100%;height:28px;">` },
  { id: "I03", label: "inline <svg>", style: "padding:0;", inner: `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="28" style="display:block;"><rect width="100%" height="28" fill="${GREEN}"/></svg>` },
]
const feature2Css = `
.p2-hide { display:none !important; }
@media (max-width:600px) { .p2-narrow { background-color:${GREEN} !important; } }
@media (min-width:601px) { .p2-wide { background-color:${GREEN} !important; } }
#p2id { background-color:${GREEN} !important; }
.p2-a .p2-b { background-color:${GREEN} !important; }
.p2-ca > .p2-cb { background-color:${GREEN} !important; }
.p2-sa + .p2-sb { background-color:${GREEN} !important; }
.p2-fc:first-child { background-color:${GREEN} !important; }
.p2-nth:nth-child(1) { background-color:${GREEN} !important; }
.p2-before::before { content:""; display:block; height:28px; background-color:${GREEN}; }
td.p2-el { background-color:${GREEN} !important; }
.P2-UP { background-color:${GREEN} !important; }
.p2-noimp { background-color:${GREEN}; }
`

const featureCss = `
body { margin:0; padding:0; }
.p-cls { background-color:${GREEN} !important; }
.p-second { background-color:${GREEN} !important; }
[class~="p-attr"] { background-color:${GREEN} !important; }
.p-not:not(.nope) { background-color:${GREEN} !important; }
@media screen { .p-screen { background-color:${GREEN} !important; } }
@media (min-width:1px) { .p-minw { background-color:${GREEN} !important; } }
@media (prefers-color-scheme: dark) { .p-dark { background-color:${GREEN} !important; } }
@media (prefers-color-scheme: light) { .p-light { background-color:${GREEN} !important; } }
@media (prefers-color-scheme: light), (prefers-color-scheme: dark) { .p-gate { background-color:${GREEN} !important; } }
@supports (display:block) { .p-supports { background-color:${GREEN} !important; } }
.p-var { --pg:${GREEN}; background-color:var(--pg) !important; }
.p-hide { display:none !important; }
u + .body .p-gmail { background-color:${GREEN} !important; }
[class~="x_p-olc"] { background-color:${GREEN} !important; }
[data-ogsb] .p-ogsb, [data-ogsb].p-ogsb { background-color:${GREEN} !important; }
:root .p-root { background-color:${GREEN} !important; }
`

function featureProbe(scheme: Scheme): string {
  const rows = F.map((r) => {
    const base = r.raw ? "" : `background-color:${RED};`
    const td = r.raw ? r.td ?? "" : `${r.td ?? ""} style="${base}${r.style ?? ""}height:28px;"`
    return `<tr>
<td width="55%" style="width:55%;padding:4px 8px;border-bottom:1px solid #cccccc;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;color:#111111;background-color:#ffffff;"><b>${r.id}</b> ${r.label.replace(/</g, "&lt;")}</td>
<td width="45%" ${td}>${r.inner ?? "&nbsp;"}</td>
</tr>`
  }).join("\n")
  return `${head(`Probe: features (${scheme})`, scheme, featureCss)}
<body class="body" style="margin:0;padding:0;background-color:#ffffff;">
<style>.p-body-style { background-color:${GREEN} !important; }</style>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border-collapse:collapse;">
<tr><td colspan="2" style="padding:10px 8px;font-family:Arial,Helvetica,sans-serif;font-size:16px;color:#111111;background-color:#ffffff;"><b>Feature probe · scheme: ${scheme}</b><br><span style="font-size:12px;">Right column: GREEN = applied, RED = dropped.</span></td></tr>
${rows}
</table>
</td></tr></table>
</body>
</html>
`
}

// ── Colour probe ──────────────────────────────────────────────────────────
const BGS = ["#ffffff", "#f0e6d2", "#c0c0c0", "#808080", "#404040", "#1a1a1a", "#000000", "#07000e", "#4d1b7e", "#097169", "#bf4fff", "#ffd866"]
const INKS = ["#000000", "#ffffff", "#808080", "#bf4fff", "#10a010"]

function colourProbe(scheme: Scheme): string {
  const cell = (bg: string, how: "color" | "image" | "attr") => {
    const paint = how === "color" ? `background-color:${bg};` : how === "image" ? `background-image:linear-gradient(${bg},${bg});` : ""
    const attr = how === "attr" ? ` bgcolor="${bg}"` : ""
    const inks = INKS.map((c) => `<span style="color:${c};font-weight:bold;">${c.slice(1)}</span>`).join(" ")
    return `<td${attr} style="${paint}padding:6px 8px;font-family:'Courier New',Courier,monospace;font-size:12px;line-height:15px;border-bottom:1px solid #777777;">${inks}</td>`
  }
  const rows = BGS.map((bg) => `<tr>
<td style="padding:6px 8px;font-family:Arial,Helvetica,sans-serif;font-size:12px;width:70px;">${bg}</td>
${cell(bg, "color")}
${cell(bg, "image")}
${cell(bg, "attr")}
</tr>`).join("\n")
  return `${head(`Probe: colours (${scheme})`, scheme, "body { margin:0; padding:0; }")}
<body style="margin:0;padding:0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;max-width:700px;">
<tr><td colspan="4" style="padding:10px 8px;font-family:Arial,Helvetica,sans-serif;font-size:15px;"><b>Colour probe · scheme: ${scheme}</b><br><span style="font-size:12px;">Rows: background. Columns: painted with background-color | background-image gradient | bgcolor attribute. Text in each cell: 000000 ffffff 808080 bf4fff 10a010 written in that colour.</span></td></tr>
<tr><td style="font-family:Arial,sans-serif;font-size:11px;padding:4px 8px;">bg</td><td style="font-family:Arial,sans-serif;font-size:11px;padding:4px 8px;">background-color</td><td style="font-family:Arial,sans-serif;font-size:11px;padding:4px 8px;">gradient image</td><td style="font-family:Arial,sans-serif;font-size:11px;padding:4px 8px;">bgcolor attr</td></tr>
${rows}
</table>
</body>
</html>
`
}


const MARK = "#0000ff"
function featureProbe2(scheme: Scheme): string {
  const all = [...F, ...F2]
  const rows = all.map((r) => {
    const base = r.raw ? "" : `background-color:${RED};`
    const td = r.raw ? r.td ?? "" : `${r.td ?? ""} style="${base}${r.style ?? ""}height:28px;"`
    return `<tr><td width="14" bgcolor="${MARK}" style="width:14px;background-color:${MARK};font-size:0;line-height:0;">&nbsp;</td>
<td width="52%" style="width:52%;padding:4px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;color:#111111;background-color:#ffffff;"><b>${r.id}</b> ${r.label.replace(/</g, "&lt;")}</td>
<td width="45%" ${td}>${r.inner ?? "&nbsp;"}</td></tr>
<tr><td colspan="3" height="6" style="height:6px;font-size:0;line-height:0;">&nbsp;</td></tr>`
  }).join("\n")
  return `${head(`Probe v2: features (${scheme})`, scheme, feature2Css + featureCss)}
<body class="body" style="margin:0;padding:0;background-color:#ffffff;">
<style>.p-body-style { background-color:${GREEN} !important; }</style>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border-collapse:collapse;">
<tr><td colspan="3" style="padding:10px 8px;font-family:Arial,Helvetica,sans-serif;font-size:16px;color:#111111;background-color:#ffffff;"><b>Feature probe v2 · scheme: ${scheme}</b><br><span style="font-size:12px;">Blue = row marker. Right column: GREEN = applied, RED = dropped. ${all.length} rows.</span></td></tr>
${rows}
</table>
</td></tr></table>
</body>
</html>
`
}


// ── Colour probe v2: one row per background × paint method, blue markers, ink cells ──
const SEP = `<td width="5" bgcolor="#0000ff" style="width:5px;min-width:5px;background-color:#0000ff;font-size:0;line-height:0;">&nbsp;</td>`
function colourProbe2(scheme: Scheme): string {
  const ink = (bgStyle: string, attr: string, c: string) =>
    `<td${attr} style="${bgStyle}padding:6px 3px;font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:20px;font-weight:bold;"><span style="color:${c};">██</span></td>`
  const rows: string[] = []
  for (const bg of BGS) {
    for (const how of ["color", "image", "attr"] as const) {
      const st = how === "color" ? `background-color:${bg};` : how === "image" ? `background-image:linear-gradient(${bg},${bg});` : ""
      const at = how === "attr" ? ` bgcolor="${bg}"` : ""
      rows.push(`<tr><td width="12" bgcolor="#0000ff" style="width:12px;min-width:12px;background-color:#0000ff;font-size:0;line-height:0;">&nbsp;</td>
<td style="padding:2px 4px;font-family:Arial,Helvetica,sans-serif;font-size:10px;width:56px;">${bg}<br>${how}</td>
${SEP}<td${at} style="${st}width:24px;font-size:0;line-height:0;">&nbsp;</td>
${INKS.map((c) => SEP + ink(st, at, c)).join("")}${SEP}</tr>
<tr><td colspan="14" height="6" style="height:6px;font-size:0;line-height:0;">&nbsp;</td></tr>`)
    }
  }
  return `${head(`Probe v2: colours (${scheme})`, scheme, "body { margin:0; padding:0; }")}
<body style="margin:0;padding:0;">
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
<tr><td colspan="14" style="padding:8px;font-family:Arial,Helvetica,sans-serif;font-size:14px;"><b>Colour probe v2 · scheme: ${scheme}</b><br><span style="font-size:11px;">Per row: marker | label | background alone | inks ${INKS.join(" ")}</span></td></tr>
${rows.join("\n")}
</table>
</body>
</html>
`
}


// ── Preheader probe: hiding methods; any RED = the hidden text leaks ──
const LEAK = `LEAK LEAK LEAK`
const hid = (tag: string, style: string, cls = "") => `<${tag}${cls ? ` class="${cls}"` : ""} style="${style}background-color:${RED};color:${RED};font-family:Arial,sans-serif;font-size:14px;">${LEAK}</${tag}>`
const PH: Row[] = [
  { id: "P01", label: "display:none", inner: hid("div", "display:none;") },
  { id: "P02", label: "display:none + mso-hide:all", inner: hid("div", "display:none;mso-hide:all;") },
  { id: "P03", label: "max-height:0 + overflow:hidden", inner: hid("div", "max-height:0;overflow:hidden;") },
  { id: "P04", label: "display:none + max-height:0 + overflow:hidden + mso-hide:all", inner: hid("div", "display:none;max-height:0;overflow:hidden;mso-hide:all;") },
  { id: "P05", label: "standard full set (display, size 1px, max 0, opacity 0, mso-hide)", inner: hid("div", "display:none;font-size:1px;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;") },
  { id: "P06", label: "visibility:hidden + max-height:0 + overflow + mso-hide", inner: hid("div", "visibility:hidden;max-height:0;overflow:hidden;mso-hide:all;") },
  { id: "P07", label: "font-size:0 + line-height:0 + max-height:0 + overflow + mso-hide", inner: hid("div", "font-size:0 !important;line-height:0;max-height:0;overflow:hidden;mso-hide:all;") },
  { id: "P08", label: "<span> display:none + mso-hide:all", inner: hid("span", "display:none;mso-hide:all;") },
  { id: "P09", label: "<style> class display:none (head, before any scheme query)", inner: hid("div", "", "ph-hide") },
  { id: "P10", label: "!mso conditional + display:none", inner: `<!--[if !mso]><!-->${hid("div", "display:none;")}<!--<![endif]-->` },
  { id: "P11", label: "<table> display:none + mso-hide:all", inner: `<table role="presentation" style="display:none;mso-hide:all;"><tr><td style="background-color:${RED};color:${RED};">${LEAK}</td></tr></table>` },
  { id: "P12", label: "width:0;height:0;overflow:hidden;font-size:0 + mso-hide", inner: hid("div", "width:0;height:0;overflow:hidden;font-size:0;mso-hide:all;") },
]
function preheaderProbe(): string {
  const rows = PH.map((r) => `<tr><td width="12" bgcolor="#0000ff" style="width:12px;background-color:#0000ff;font-size:0;line-height:0;">&nbsp;</td>
<td width="52%" style="width:52%;padding:4px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;color:#111111;background-color:#ffffff;"><b>${r.id}</b> ${r.label.replace(/</g, "&lt;")}</td>
<td width="45%" bgcolor="${GREEN}" style="background-color:${GREEN};padding:0;height:28px;">${r.inner}</td></tr>
<tr><td colspan="3" height="6" style="height:6px;font-size:0;line-height:0;">&nbsp;</td></tr>`).join("\n")
  return `${head("Probe: preheader hiding", "none", ".ph-hide { display:none !important; }")}
<body style="margin:0;padding:0;background-color:#ffffff;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border-collapse:collapse;">
<tr><td colspan="3" style="padding:10px 8px;font-family:Arial,Helvetica,sans-serif;font-size:16px;color:#111111;"><b>Preheader probe</b><br><span style="font-size:12px;">Right column must be solid GREEN. Any red or LEAK = that hiding method shows its text.</span></td></tr>
${rows}
</table>
</td></tr></table>
</body>
</html>
`
}

for (const s of ["none", "light", "lightdark"] as Scheme[]) {
  writeFileSync(new URL(`probe-features-${s}.html`, out), featureProbe(s))
  writeFileSync(new URL(`probe-colours-${s}.html`, out), colourProbe(s))
  writeFileSync(new URL(`probe-features2-${s}.html`, out), featureProbe2(s))
  writeFileSync(new URL(`probe-colours2-${s}.html`, out), colourProbe2(s))
}
writeFileSync(new URL("probe-preheader.html", out), preheaderProbe())
console.log(`wrote ${F.length} feature rows × 3 schemes and colour grids to fixtures/probes/`)

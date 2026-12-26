/**
 * Applies a simulated profile's tactics to an email in Chromium, and measures
 * text contrast afterwards.  EXPERIMENTAL (beta).
 *
 * Two stages:
 *  1. preprocess(): string rewrites the client does before rendering
 *     (Word's conditional comments and colour parsing, Outlook.com's class
 *     prefix, Yahoo's `transparent` replacement).
 *  2. applyInPage(): DOM/CSSOM changes and recolouring after layout.
 *
 * contrastReport() then hides all text, screenshots the backdrop, and
 * compares each text block's effective ink (colour, shadow ink, or
 * difference blend) with the average backdrop under it. That gives agents a
 * text answer ("12 blocks under 3:1") without reading the screenshots.
 */

import type { Page } from "playwright-core"
import type { ColourFn, SimOptions, Unsupported } from "./profiles.ts"

/** Word's "automatic" colour, as a sentinel the page can recognise. */
const AUTO = "rgb(1, 2, 3)"

export function declaresLightOnly(html: string): boolean {
  return /color-scheme[^>]*content\s*=\s*["']\s*light\s+only/i.test(html) || /color-scheme\s*:\s*light\s+only/i.test(html)
}

/** The colour scheme an email declares: "light" (light only), "lightdark", or "none". */
export function declaredScheme(html: string): "none" | "light" | "lightdark" {
  if (declaresLightOnly(html)) return "light"
  if (/color-scheme[^>]*content\s*=\s*["']\s*light\s+dark/i.test(html) || /color-scheme\s*:\s*light\s+dark/i.test(html)) return "lightdark"
  return "none"
}

/** Can Word parse this colour value? (hex, rgb(a,b,c), named.) */
function wordParses(v: string): boolean {
  const s = v.trim()
  return /^#[0-9a-f]{3,8}$/i.test(s) || /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/i.test(s) || /^[a-z]+$/i.test(s)
}

export function preprocess(html: string, o: SimOptions, theme: "light" | "dark"): string {
  let h = html
  if (o.word) {
    // Word renders what other clients never see, and skips what only they see.
    h = h.replace(/<!--\[if !mso\]><!-->[\s\S]*?<!--<!\[endif\]-->/gi, "")
    h = h.replace(/<!--\[if ([^\]]*)\]>([\s\S]*?)<!\[endif\]-->/gi, (m, cond: string, body: string) =>
      /!\s*mso/i.test(cond) ? "" : /mso|\bIE\b/i.test(cond) ? body : m,
    )
    // Borders with a colour Word can't parse (hsl) are dropped whole.
    h = h.replace(/(^|[;{\s"'])(border(?:-(?:top|right|bottom|left))?(?:-color)?)\s*:([^;}"']*)(?=[;}"'])/gi, (m, pre: string, _p, val: string) => {
      const col = val.match(/(?:hsla?|rgba?)\([^)]*\)|#[0-9a-f]{3,8}\b|\b[a-z]+\b(?!\()/gi)?.find((c) => !/^(solid|dashed|dotted|double|none|hidden|thin|medium|thick|inherit|initial)$/i.test(c))
      return col && !wordParses(col) ? pre : m
    })
    // Unparseable colours are dropped; text then inherits Word's automatic colour.
    h = h.replace(/(^|[;{\s"'])((?:background-)?color)\s*:\s*([^;}"'!]+?)(\s*!important)?\s*(?=[;}"'])/gi, (m, pre: string, _p, val: string) =>
      wordParses(val) ? m : pre,
    )
    const base = `<style>html{background:${theme === "dark" ? "#262626" : "#ffffff"}}body{color:${AUTO}}</style>`
    h = /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, (t) => t + base) : base + h
  }
  if (o.dropHslBorder) {
    // The whole declaration goes (width and style too), so a later
    // border-color alone draws nothing; a full hex shorthand still does.
    h = h.replace(/(^|[;{\s"'])border(?:-(?:top|right|bottom|left))?(?:-color)?\s*:[^;}"']*hsla?\([^)]*\)[^;}"']*;?/gi, "$1")
    // Text and background colours written in hsl() are ignored too (sent Thinspace email, 2026-11-25).
    h = h.replace(/(^|[;{\s"'])((?:background-)?color)\s*:\s*hsla?\([^)]*\)\s*(?:!important)?\s*;?/gi, "$1")
  }
  if (o.unsupported) h = sanitise(h, o.unsupported)
  if (o.replaceTransparent) h = h.replace(/(?<![-\w])(color\s*:\s*)transparent/gi, "$1#e8e8e8")
  if (o.prefixClasses) {
    h = h.replace(/\bclass\s*=\s*(["'])(.*?)\1/gi, (_m, q: string, v: string) =>
      `class=${q}${v.split(/\s+/).filter(Boolean).map((c) => `x_${c}`).join(" ")}${q}`,
    )
    h = h.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, a: string, css: string, b: string) =>
      a + css.replace(/([^{}]+)\{/g, (m, sel: string) => (sel.trim().startsWith("@") ? m : `${sel.replace(/\.(-?[_a-zA-Z][\w-]*)/g, ".x_$1")}{`)) + b,
    )
  }
  return h
}

const COLOUR_RE: Record<ColourFn, RegExp> = {
  hsl: /\bhsla?\(/i,
  oklch: /\b(?:oklch|oklab|lab|lch)\(/i,
  var: /\bvar\(/i,
  "color-mix": /\bcolor-mix\(/i,
  hex8: /#[0-9a-f]{8}\b/i,
  "rgb-space": /\brgba?\(\s*[\d.]+%?\s+[\d.]/i,
  rgba: /\brgba\(/i,
  currentcolor: /\bcurrentcolor\b/i,
  calc: /\bcalc\(/i,
}

/** Noticeable gradients (stops differing by 1.5:1 or more) removed by the last sanitise() call. */
export let droppedNoticeableGradients = 0

function noticeableGradient(val: string): boolean {
  const cols = [...val.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b|rgba?\(([^)]*)\)/gi)].map((m) => {
    if (m[1]) { const h = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1]; return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) }
    return m[2].split(/[\s,/]+/).slice(0, 3).map(Number)
  })
  const L = cols.map((c) => { const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]) })
  return L.length > 1 && (Math.max(...L) + 0.05) / (Math.min(...L) + 0.05) >= 1.5
}

/** Rewrites one declaration list ("a:b;c:d"), keeping what the client's sanitiser keeps. */
function editDecls(decls: string, u: Unsupported, inStyleBlock: boolean): string {
  return decls.split(/;(?![^(]*\))/).map((d): string | null => {
    const i = d.indexOf(":")
    if (i < 0) return d.trim() === "" ? null : d
    const prop = d.slice(0, i).trim().toLowerCase()
    let val = d.slice(i + 1)
    if (u.colours?.some((c) => COLOUR_RE[c].test(val))) {
      if (u.colourMode !== "token") return null
      // Cut the colour value out; drop the declaration if nothing but keywords/!important is left.
      val = val.replace(/\b(?:hsla?|oklch|oklab|lab|lch|color-mix|var)\((?:[^()]|\([^()]*\))*\)|#[0-9a-f]{8}\b/gi, "")
      if (/^\s*(?:!important)?\s*$/i.test(val)) return null
      return `${d.slice(0, i)}:${val}`
    }
    if (u.gradients && /gradient\(/i.test(val)) {
      if (noticeableGradient(val)) droppedNoticeableGradients++
      return null
    }
    if (u.dataUri && /url\(\s*['"]?data:/i.test(val)) return null
    if (u.fill && prop === "-webkit-text-fill-color") return null
    if (!inStyleBlock && u.props?.includes(prop)) return null
    if (u.noFlex && prop === "display" && /\b(?:inline-)?(?:flex|grid)\b/i.test(val)) return null
    if (u.customProps && prop.startsWith("--")) return null
    if (u.customProps === "drop" && /\bvar\(/i.test(val)) return null
    return d
  }).filter((d): d is string => d !== null).join(";")
}

/** Client CSS sanitisers, from the feature probe (fixtures/probes, real captures 2026-11-25). */
function sanitise(html: string, u: Unsupported): string {
  droppedNoticeableGradients = 0
  let h = html
  if (u.bodyStyle) {
    const b = h.search(/<body\b/i)
    if (b >= 0) h = h.slice(0, b) + h.slice(b).replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
  }
  if (u.noStyleBlocks) h = h.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
  if (u.hiddenAttr) h = h.replace(/(<[a-z][^>]*?)\shidden(?=[\s>])/gi, "$1")
  // Real <svg> elements only, not "<svg" inside a data: URL.
  if (u.inlineSvg) h = h.replace(/(^|[>\s])<svg\b[\s\S]*?<\/svg>/gi, "$1")
  if (u.dataImg) {
    const re = u.dataImg === "svg" ? /(<img\b[^>]*?\ssrc\s*=\s*["'])data:image\/svg[^"']*/gi : /(<img\b[^>]*?\ssrc\s*=\s*["'])data:[^"']*/gi
    h = h.replace(re, "$1")
  }
  h = h.replace(/\bstyle\s*=\s*(["'])([\s\S]*?)\1/gi, (m, q: string, v: string) => {
    if (u.stripStyleOn?.some((c) => COLOUR_RE[c].test(v))) return ""
    return `style=${q}${editDecls(v, u, false)}${q}`
  })
  h = h.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, a: string, css0: string, z: string) => {
    const k = u.cutAfterSchemeMedia ? css0.search(/@media[^{]*prefers-color-scheme/i) : -1
    const css = k >= 0 ? css0.slice(0, k) : css0
    const out = css.replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel: string, body: string) => {
      const s = sel.trim()
      if (s.startsWith("@")) return m
      if (u.selectors?.some((x) => (x === "attr" ? /\[/.test(s) : s.includes(x)))) return ""
      return `${sel}{${editDecls(body, u, true)}}`
    })
    return a + out + z
  })
  return h
}

export interface ApplyArgs {
  o: SimOptions
  theme: "light" | "dark"
  lightOnly: boolean
  /** Measured colour map for this client and the email's declared scheme (colour-maps.json). */
  cmap?: { bg: Record<string, string>; text: Record<string, string> } | null
}

/** Runs inside the page. Must stay self-contained (no outer references). */
export function applyInPage({ o, theme, lightOnly, cmap }: ApplyArgs): string[] {
  const notes: string[] = []
  const doc = document
  const all = () => [...doc.querySelectorAll<HTMLElement>("*")]
  const imp = (el: HTMLElement, p: string, v: string) => el.style.setProperty(p, v, "important")

  type RGBA = [number, number, number, number]
  const parse = (s: string): RGBA | null => {
    const m = s.match(/rgba?\(([^)]+)\)/)
    if (!m) return null
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]
  }
  const css = (c: RGBA) => `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${c[3]})`
  const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const lum = (c: RGBA) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])
  const toHsl = (c: RGBA): [number, number, number] => {
    const [r, g, b] = [c[0] / 255, c[1] / 255, c[2] / 255]
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2
    if (mx === mn) return [0, 0, l]
    const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
    const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
    return [h / 6, s, l]
  }
  const fromHsl = (h: number, s: number, l: number, a: number): RGBA => {
    if (s === 0) return [l * 255, l * 255, l * 255, a]
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q
    const f = (t: number) => {
      t = (t + 1) % 1
      return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p
    }
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255, a]
  }
  const invertL = (c: RGBA): RGBA => {
    const [h, s, l] = toHsl(c)
    return fromHsl(h, s, 1 - l, c[3])
  }
  const isVml = (el: Element) => el.localName.startsWith("v:")
  /** Word dark mode: luminance mirrored around 0.30 (0.30 stays, black → white, white → black), hue and saturation kept. */
  const wordDark = (c: RGBA): RGBA => {
    const y = lum(c)
    const t = y < 0.3 ? 0.3 + (0.3 - y) * (0.7 / 0.3) : 0.3 - (y - 0.3) * (0.3 / 0.7)
    const [h, s] = toHsl(c)
    let lo = 0, hi = 1
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2
      if (lum(fromHsl(h, s, mid, 1)) < t) lo = mid
      else hi = mid
    }
    return fromHsl(h, s, (lo + hi) / 2, c[3])
  }

  // ── Structure ──────────────────────────────────────────────────────────
  if (o.bodyReplaced) {
    const div = doc.createElement("div")
    div.className = doc.body.className
    const st = doc.body.getAttribute("style")
    if (st) div.setAttribute("style", st)
    while (doc.body.firstChild) div.appendChild(doc.body.firstChild)
    doc.body.removeAttribute("class")
    doc.body.removeAttribute("style")
    doc.body.append(doc.createElement("u"), div)
  }

  if (o.autolink) {
    const re = /\b(?:[a-z0-9-]+\.)+(?:com|org|net|io|music)\b/gi
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
    const hits: Text[] = []
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.parentElement?.closest("a,style,script,title")) continue
      re.lastIndex = 0
      if (re.test(n.nodeValue ?? "")) hits.push(n as Text)
    }
    for (const t of hits) {
      const frag = doc.createDocumentFragment()
      let last = 0
      const s = t.nodeValue ?? ""
      for (const m of s.matchAll(re)) {
        frag.append(s.slice(last, m.index))
        const a = doc.createElement("a")
        a.href = `https://${m[0]}`
        a.textContent = m[0]
        a.setAttribute("style", "color:#1155cc;text-decoration:underline")
        frag.append(a)
        last = (m.index ?? 0) + m[0].length
      }
      frag.append(s.slice(last))
      t.replaceWith(frag)
    }
    if (hits.length) notes.push(`autolinked ${hits.length} text runs`)
  }

  if (o.word) {
    for (const el of all()) {
      if (isVml(el)) el.style.display = "block"
      if (el.localName === "v:rect" || el.localName === "v:roundrect") {
        const fill = el.getElementsByTagName("v:fill")[0]
        const src = fill?.getAttribute("src")
        const color = fill?.getAttribute("color") || el.getAttribute("fillcolor") || ""
        if (color) el.dataset.vmlColor = color
        el.style.background = `${color} ${src ? `url("${src}")` : ""}`.trim()
      }
    }
    for (const el of all()) {
      if (isVml(el)) continue
      if (el.classList.length > 1) el.className = el.classList[0]
      imp(el, "background-image", "none")
      // Inferred: Word left a dark design's <div> background unpainted (Thinspace, 2026-11-14).
      // Probe v2 (2026-11-25): mso-hide:all hides; div height is ignored (an empty div collapses);
      // border widths are capped (a 28px border drew thin).
      if (/mso-hide\s*:\s*all/i.test(el.getAttribute("style") ?? "")) imp(el, "display", "none")
      if (el.localName === "div") { imp(el, "height", "auto"); imp(el, "min-height", "0") }
      for (const side of ["top", "right", "bottom", "left"]) {
        if (parseFloat(getComputedStyle(el).getPropertyValue(`border-${side}-width`)) > 6) imp(el, `border-${side}-width`, "6px")
      }
      // Probe v2 (2026-11-25): Word paints div backgrounds in LIGHT mode, so this stays dark-only.
      if (el.localName === "div" && theme === "dark") imp(el, "background-color", "transparent")
      if (el.localName === "a") {
        // Real Outlook 2021 (Codex 042caa8f108e, 2026-11-14): a hex border is drawn with the padding as space
        // inside it, but the background colour only behind the text. Unparseable (hsl) borders are removed in
        // preprocess, which is what Thinspace's buttons lost.
        const bgc = getComputedStyle(el).backgroundColor
        if (bgc && !/rgba\([^)]*,\s*0\)$/.test(bgc) && bgc !== "transparent") {
          const span = doc.createElement("span")
          span.style.setProperty("background-color", bgc, "important")
          while (el.firstChild) span.appendChild(el.firstChild)
          el.appendChild(span)
          imp(el, "background-color", "transparent")
        }
      }
    }
  }

  // ── Style sheets ──────────────────────────────────────────────────────
  const prune = (rules: CSSRuleList, del: (i: number) => void, drop: (r: CSSRule) => boolean) => {
    for (let i = rules.length - 1; i >= 0; i--) {
      const r = rules[i]
      if (drop(r)) del(i)
      else if (r instanceof CSSGroupingRule) prune(r.cssRules, (j) => r.deleteRule(j), drop)
    }
  }
  if (o.word || o.dropSupports || o.dropSchemeMedia) {
    let n = 0
    const drop = (r: CSSRule) =>
      (o.word || o.dropSupports) && r instanceof CSSSupportsRule
        ? (n++, true)
        : r instanceof CSSMediaRule && (o.word || (o.dropSchemeMedia && /prefers-color-scheme/.test(r.conditionText)))
          ? (n++, true)
          : false
    for (const sheet of doc.styleSheets) {
      try {
        prune(sheet.cssRules, (i) => sheet.deleteRule(i), drop)
      } catch {
        /* cross-origin sheet */
      }
    }
    if (n) notes.push(`dropped ${n} @media/@supports rules`)
  }

  if (o.dropStripeGradients) {
    // Gradients whose stops are all one colour (darkFill) look the same drawn or not; others are dropped.
    let n = 0, seen = 0
    for (const el of all()) {
      const bi = getComputedStyle(el).backgroundImage
      if (!bi.includes("gradient(") || bi.includes("url(")) continue
      const cols = new Set(bi.match(/rgba?\([^)]*\)/g) ?? [])
      if (cols.size > 1) {
        // Noticeable when some stop differs from the fallback colour by 1.5:1 or more.
        const fb = parse(getComputedStyle(el).backgroundColor)
        const ratio = (a: RGBA, b: RGBA) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return x > y ? x / y : y / x }
        // No fallback of its own (transparent): compare the stops with each other instead.
        const stops = [...cols].map(parse).filter((c): c is RGBA => !!c && c[3] > 0)
        const refs = fb && fb[3] > 0 ? [fb] : stops
        if (stops.some((c) => refs.some((r) => ratio(c, r) >= 1.5))) seen++
        imp(el, "background-image", "none")
        n++
      }
    }
    if (n) notes.push(`dropped ${n} multi-colour gradients (${seen} noticeably different from their fallback colour)`)
  }

  for (const el of all()) {
    if (o.stripBlend) imp(el, "mix-blend-mode", "normal")
    if (o.noTextShadow || o.word) imp(el, "text-shadow", "none")
  }

  // ── Recolouring ───────────────────────────────────────────────────────
  const dark = theme === "dark"
  const respected = !!o.honourLightOnly && lightOnly
  const els = all().filter((e) => !isVml(e))
  const before = els.map((el) => {
    const cs = getComputedStyle(el)
    const color = parse(cs.color)
    const fill = parse(cs.webkitTextFillColor)
    // An explicit -webkit-text-fill-color differs from the colour; the default follows it.
    const ownFill = !!fill && !!color && css(fill) !== css(color) ? fill : null
    return { el, color, bg: parse(cs.backgroundColor), ownFill }
  })
  const lightenDark = (c: RGBA): RGBA => (c[3] > 0.05 && lum(c) < 0.25 && toHsl(c)[2] < 0.5 ? invertL(c) : c)

  const newBg = new Map<Element, RGBA>()
  if (cmap) {
    // Measured (colour probe v2, 2026-11-25): map every background and text colour by inverse-distance
    // weighting over the probe's measured input → output pairs. Text never depended on the background.
    const pts = (m: Record<string, string>) => Object.entries(m).map(([a, b]) => [hexRgb(a), hexRgb(b)] as const)
    const bgPts = pts(cmap.bg), textPts = pts(cmap.text)
    const mapC = (c: RGBA, P: (readonly [number[], number[]])[]): RGBA => {
      let wsum = 0
      const acc = [0, 0, 0]
      for (const [i, o2] of P) {
        const d = Math.abs(c[0] - i[0]) + Math.abs(c[1] - i[1]) + Math.abs(c[2] - i[2])
        if (d < 1) return [o2[0], o2[1], o2[2], c[3]]
        const w = 1 / (d * d)
        wsum += w
        for (let k = 0; k < 3; k++) acc[k] += w * (c[k] + (o2[k] - i[k]))
      }
      return [Math.max(0, Math.min(255, acc[0] / wsum)), Math.max(0, Math.min(255, acc[1] / wsum)), Math.max(0, Math.min(255, acc[2] / wsum)), c[3]]
    }
    // The unstyled page canvas and default text go through the same maps.
    if (dark) {
      imp(doc.documentElement, "background-color", css(mapC([255, 255, 255, 1], bgPts)))
      imp(doc.body, "color", css(mapC([0, 0, 0, 1], textPts)))
    }
    let nb = 0, nt = 0
    for (const { el, color, bg, ownFill } of before) {
      if (bg && bg[3] > 0.05 && bgPts.length) { const v = mapC(bg, bgPts); newBg.set(el, v); imp(el, "background-color", css(v)); nb++ }
      if (color && color[3] > 0.05 && textPts.length) { imp(el, "color", css(mapC(color, textPts))); nt++ }
      if (ownFill && o.recolorFill && textPts.length) imp(el, "-webkit-text-fill-color", css(mapC(ownFill, textPts)))
    }
    notes.push(`measured colour map: ${nb} backgrounds, ${nt} text colours`)
    return notes
  }
  if (dark && o.bg && !respected) {
    let n = 0
    for (const { el, bg } of before) {
      if (!bg || bg[3] <= 0.05) continue
      const [, , l] = toHsl(bg)
      if (o.bg === "darken-light" && l <= 0.5) continue
      if (o.bg === "flip-extremes" && l <= 0.5 && l >= 0.05) continue
      // Gmail Android 2026-11-25 colour probe: only luminance > ~0.6 darkened (#c0c0c0 at 0.53 kept, black kept).
      if (o.bg === "darken-very-light" && lum(bg) <= 0.6) continue
      const v = o.bg === "word" ? wordDark(bg) : invertL(bg)
      newBg.set(el, v)
      imp(el, "background-color", css(v))
      n++
    }
    notes.push(`recoloured ${n} backgrounds`)
  }

  if (o.text && !respected && (dark || o.word)) {
    const canvas: RGBA = dark ? [38, 38, 38, 1] : [255, 255, 255, 1]
    const under = (el: Element): RGBA => {
      for (let p: Element | null = el; p; p = p.parentElement) {
        const vml = (p as HTMLElement).dataset?.vmlColor
        if (vml) {
          const probe = doc.createElement("i")
          probe.style.color = vml
          doc.body.append(probe)
          const c = parse(getComputedStyle(probe).color)
          probe.remove()
          if (c) return c
        }
        const b = newBg.get(p) ?? before.find((x) => x.el === p)?.bg
        if (b && b[3] > 0.05) return b
      }
      return canvas
    }
    let n = 0
    for (const { el, color, ownFill } of before) {
      if (!color) continue
      let v: RGBA = color
      if (ownFill && o.recolorFill && o.text !== "word") imp(el, "-webkit-text-fill-color", css(lightenDark(ownFill)))
      if (o.text === "word") {
        if (css(color) === "rgba(1, 2, 3, 1)") v = lum(under(el)) > 0.18 ? [0, 0, 0, 1] : [255, 255, 255, 1]
        else if (dark) v = wordDark(color)
      } else {
        v = lightenDark(color)
      }
      if (v !== color) n++
      imp(el, "color", css(v))
    }
    notes.push(`recoloured ${n} text colours`)
  }
  if (o.dimLight && dark && (o.dimLight === "always" || !lightOnly)) {
    let n = 0
    for (const { el, color } of before) {
      if (!color || color[3] <= 0.05) continue
      const [h, s, l] = toHsl(color)
      // Only colours that were light to begin with (recoloured dark text is left as recoloured).
      if (l <= 0.7) continue
      imp(el, "color", css(fromHsl(h, s, l * 0.72, color[3])))
      n++
    }
    notes.push(`dimmed ${n} light text colours`)
  }
  if (o.darkenLightText && !dark && lightOnly) {
    let n = 0
    for (const { el, color } of before) {
      if (!color || color[3] <= 0.05 || lum(color) <= 0.4) continue
      // Light ink under a difference blend reads dark; real Outlook Mac left it alone (Codex, 2026-11-14).
      let blended = false
      for (let p: Element | null = el; p && !blended; p = p.parentElement) blended = getComputedStyle(p).mixBlendMode === "difference"
      if (blended) continue
      // Kept when the element paints its own dark background-color (a button): real Outlook Mac kept the Codex
      // button's white text on purple (042caa8f108e), but darkened Christmas text on its dark card (ada4580cc6ca).
      const own = parse(getComputedStyle(el).backgroundColor)
      if (own && own[3] > 0.5 && lum(own) < 0.4) continue
      imp(el, "color", css(invertL(color)))
      n++
    }
    notes.push(`darkened ${n} light text colours (light only + light mode)`)
  }
  if (respected) notes.push("`light only` declared: no recolouring")
  return notes
}

// ── Contrast report ──────────────────────────────────────────────────────

export interface TextBlock {
  text: string
  /** Rect in CSS px, document coordinates. */
  x: number
  y: number
  w: number
  h: number
  /** Effective ink before blending, or null when the text is invisible (alpha-0 colour, no shadow). */
  ink: [number, number, number, number] | null
  blend: boolean
}

export interface ContrastFinding {
  text: string
  ink: string
  backdrop: string
  ratio: number
  /** The same block's contrast in the untouched design, when it could be matched. */
  design?: number
  y: number
}

/**
 * Links and buttons that draw a visible box (any border side), keyed "text#n".
 * Runs inside the page; self-contained.
 */
export function boxesInPage(): string[] {
  const seen = new Map<string, number>()
  const out: string[] = []
  for (const a of document.querySelectorAll<HTMLElement>("a")) {
    const t = (a.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60)
    if (!t) continue
    const n = (seen.get(t) ?? 0) + 1
    seen.set(t, n)
    const boxed = (el: Element) => {
      const cs = getComputedStyle(el)
      return ["top", "right", "bottom", "left"].some((side) => {
        const w = parseFloat(cs.getPropertyValue(`border-${side}-width`))
        const st = cs.getPropertyValue(`border-${side}-style`)
        const c = cs.getPropertyValue(`border-${side}-color`)
        return w > 0 && st !== "none" && st !== "hidden" && !/rgba\([^)]*,\s*0\)$/.test(c) && c !== "transparent"
      })
    }
    // The box may sit on a wrapper holding only this link (Word's mso-only <td>, Thinspace 2026-11-14).
    let drawn = boxed(a)
    for (let p = a.parentElement, i = 0; !drawn && p && i < 3; p = p.parentElement, i++) {
      if ((p.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60) !== t) break
      drawn = boxed(p)
    }
    if (drawn) out.push(`${t}#${n}`)
  }
  return out
}

export interface ContrastReport {
  /** Contrast of every block, keyed "text#n" (n = occurrence), for comparing with the design baseline. */
  ratios: Record<string, number>
  checked: number
  low: ContrastFinding[]
  invisible: ContrastFinding[]
}

/** Runs inside the page: every element with its own visible text. */
function textBlocksInPage(): TextBlock[] {
  type RGBA = [number, number, number, number]
  const parse = (s: string): RGBA | null => {
    const m = s.match(/rgba?\(([^)]+)\)/)
    if (!m) return null
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]
  }
  const out: TextBlock[] = []
  for (const el of document.body.querySelectorAll<HTMLElement>("*")) {
    if (el.closest("style,script,title,head")) continue
    const nodes = [...el.childNodes].filter((n) => n.nodeType === 3 && (n.nodeValue ?? "").trim().length >= 2)
    if (!nodes.length) continue
    const cs = getComputedStyle(el)
    if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity
    for (const n of nodes) {
      const r = document.createRange()
      r.selectNodeContents(n)
      for (const b of r.getClientRects()) {
        if (b.width < 1 || b.height < 1) continue
        x1 = Math.min(x1, b.left); y1 = Math.min(y1, b.top); x2 = Math.max(x2, b.right); y2 = Math.max(y2, b.bottom)
      }
    }
    if (!isFinite(x1)) continue
    let ink = parse(cs.webkitTextFillColor) ?? parse(cs.color)
    if (ink && ink[3] <= 0.05) {
      const sh = cs.textShadow && cs.textShadow !== "none" ? parse(cs.textShadow) : null
      ink = sh && sh[3] > 0.05 ? sh : null
    }
    let blend = false
    for (let p: HTMLElement | null = el; p; p = p.parentElement) if (getComputedStyle(p).mixBlendMode === "difference") blend = true
    out.push({
      text: nodes.map((n) => n.nodeValue).join(" ").replace(/\s+/g, " ").trim().slice(0, 70),
      x: x1 + scrollX, y: y1 + scrollY, w: x2 - x1, h: y2 - y1, ink, blend,
    })
  }
  return out.slice(0, 3000)
}

/** Runs inside the page: hide every glyph so the screenshot shows only the backdrop. */
function hideTextInPage(): void {
  for (const el of document.querySelectorAll<HTMLElement>("*")) {
    el.style.setProperty("color", "transparent", "important")
    el.style.setProperty("-webkit-text-fill-color", "transparent", "important")
    el.style.setProperty("text-shadow", "none", "important")
    el.style.setProperty("text-decoration-color", "transparent", "important")
  }
}

const hex = (c: number[]) => `#${c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`
const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])
export const contrast = (a: number[], b: number[]) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

/** Measure text contrast on a page that already has a profile applied. Leaves the page with its text hidden. */
/**
 * Measure text contrast on a page that already has a profile applied. Leaves the page with its text hidden.
 * A block is "low" when it is under minRatio AND, if the untouched design (baseline) has the same block,
 * at least 25% worse than there. So intentionally faint design elements are not reported.
 */
export async function contrastReport(page: Page, scale: number, baseline?: Record<string, number>, minRatio = 3): Promise<ContrastReport> {
  const blocks = await page.evaluate(textBlocksInPage)
  await page.evaluate(hideTextInPage)
  const png = await page.screenshot({ fullPage: true, type: "png" })

  const sampler = await page.context().newPage()
  try {
    await sampler.route("http://sim.invalid/backdrop.png", (r) => r.fulfill({ body: png, contentType: "image/png" }))
    await sampler.goto("http://sim.invalid/backdrop.png").catch(() => {})
    const avgs: number[][] = await sampler.evaluate(
      async ({ rects, scale }) => {
        const img = new Image()
        img.src = "http://sim.invalid/backdrop.png"
        await img.decode()
        const c = document.createElement("canvas")
        c.width = c.height = 32
        const g = c.getContext("2d", { willReadFrequently: true })!
        return rects.map((r) => {
          const sw = Math.max(1, Math.round(r.w * scale)), sh = Math.max(1, Math.round(r.h * scale))
          g.clearRect(0, 0, 32, 32)
          g.drawImage(img, Math.round(r.x * scale), Math.round(r.y * scale), sw, sh, 0, 0, 32, 32)
          const d = g.getImageData(0, 0, 32, 32).data
          let R = 0, G = 0, B = 0, n = 0
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 128) continue
            R += d[i]; G += d[i + 1]; B += d[i + 2]; n++
          }
          return n ? [R / n, G / n, B / n] : [255, 255, 255]
        })
      },
      { rects: blocks.map(({ x, y, w, h }) => ({ x, y, w, h })), scale },
    )

    const low: ContrastFinding[] = []
    const ratios: Record<string, number> = {}
    const seen = new Map<string, number>()
    const invisible: ContrastFinding[] = []
    blocks.forEach((b, i) => {
      const back = avgs[i]
      const n = (seen.get(b.text) ?? 0) + 1
      seen.set(b.text, n)
      const key = `${b.text}#${n}`
      const design = baseline?.[key]
      const f = (ink: number[], ratio: number): ContrastFinding => ({
        text: b.text, ink: hex(ink), backdrop: hex(back), ratio: Math.round(ratio * 100) / 100, design, y: Math.round(b.y),
      })
      if (!b.ink) {
        invisible.push(f(back, 1))
        return
      }
      let ink: number[] = b.ink
      if (b.ink[3] < 1) ink = ink.slice(0, 3).map((v, k) => v * b.ink![3] + back[k] * (1 - b.ink![3]))
      if (b.blend) ink = ink.slice(0, 3).map((v, k) => Math.abs(back[k] - v))
      const ratio = contrast(ink, back)
      ratios[key] = Math.round(ratio * 100) / 100
      if (ratio < minRatio && (design === undefined || ratio < design * 0.75)) low.push(f(ink, ratio))
    })
    low.sort((a, b) => a.ratio - b.ratio)
    return { checked: blocks.length, low, invisible, ratios }
  } finally {
    await sampler.close()
  }
}

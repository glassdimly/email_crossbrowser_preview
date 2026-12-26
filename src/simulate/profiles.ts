/**
 * Simulated client profiles: a viewport, a mode and the tactics to apply.
 * EXPERIMENTAL (beta). See tactics.ts for what each tactic is and who was seen
 * using it. A profile is a bundle of tactics, NOT a model of the real client.
 */

import type { Theme } from "../types.ts"

export type ColourFn = "hsl" | "oklch" | "var" | "color-mix" | "hex8" | "rgb-space" | "rgba" | "currentcolor" | "calc"
export type Selector = ":not" | "attr" | ":root" | ":first-child" | ":nth-child" | "::before" | ">" | "+"
export interface Unsupported {
  /** Declarations using these colour forms are dropped (any property). */
  colours?: ColourFn[]
  /** "token": only the colour value is cut out of the declaration (Yahoo: an hsl() border keeps its width and draws in currentColor). */
  colourMode?: "declaration" | "token"
  /** Gmail: one of these anywhere in a style="" attribute removes the WHOLE attribute. */
  stripStyleOn?: ColourFn[]
  /** Every background gradient is dropped, single-colour ones too. */
  gradients?: boolean
  /** url(data:…) backgrounds are dropped. */
  dataUri?: boolean
  /** <style> rules whose selector uses these are dropped. */
  selectors?: Selector[]
  /** "drop": custom properties and var() declarations go; "unset": only `--x:` definitions go (var() then resolves to nothing). */
  customProps?: "drop" | "unset"
  /** -webkit-text-fill-color is removed. */
  fill?: boolean
  /** <style> blocks inside <body> are removed. */
  bodyStyle?: boolean
  /** Everything after the first prefers-color-scheme query in a <style> block is ignored (Yahoo). */
  cutAfterSchemeMedia?: boolean
  /** Inline properties removed (probe v2: position, visibility, max-height…). */
  props?: string[]
  /** The `hidden` attribute is removed. */
  hiddenAttr?: boolean
  /** <img src="data:…"> is not shown: "all", or "svg" (Outlook.com showed a PNG but not an SVG). */
  dataImg?: "all" | "svg"
  /** Inline <svg> is removed. */
  inlineSvg?: boolean
  /** Every <style> block is removed (GMX, web.de). */
  noStyleBlocks?: boolean
  /** display:flex / display:grid are removed (Gmail Android). */
  noFlex?: boolean
}

export interface SimOptions {
  /** Skip all recolouring when the email declares `light only`. */
  honourLightOnly?: boolean
  text?: "lighten-dark" | "word"
  bg?: "flip-extremes" | "darken-light" | "darken-very-light" | "word"
  /** Dim light text: "always", or "unless-light-only" (only when the email allows dark mode). */
  dimLight?: "always" | "unless-light-only"
  stripBlend?: boolean
  noTextShadow?: boolean
  prefixClasses?: boolean
  dropSupports?: boolean
  /** Drop @media rules that test prefers-color-scheme. */
  dropSchemeMedia?: boolean
  bodyReplaced?: boolean
  autolink?: boolean
  /** Word engine: mso conditionals, VML, first class only, no @media, auto colour. */
  word?: boolean
  /** Also recolour an explicit -webkit-text-fill-color (Gmail Android, Yahoo; assumed for Outlook.com). */
  recolorFill?: boolean
  /** Light mode, email declares `light only`: darken light text (Outlook Mac). */
  darkenLightText?: boolean
  /** Don't draw multi-colour (stripe, hard-stop) gradients; the fallback colour shows. */
  dropStripeGradients?: boolean
  /** Drop any border declaration whose value uses hsl() (Outlook Mac). */
  dropHslBorder?: boolean
  /** What the client's CSS sanitiser removes (feature probe, 2026-11-25). */
  unsupported?: Unsupported
  /** Replace `color: transparent` (Yahoo dark). */
  replaceTransparent?: boolean
}

export interface SimProfile {
  /** Key into colour-maps.json (measured dark-mode colour maps); replaces the bg/text algorithms when the email's scheme has a map. */
  colourMap?: string
  id: string
  name: string
  device: "desktop" | "mobile"
  theme: Theme
  tactics: string[]
  opts: SimOptions
}

// Sanitiser behaviour from the feature probe (fixtures/probes, real Mailgun captures 2026-11-25).
const GMAIL_UNSUPPORTED: Unsupported = { stripStyleOn: ["rgb-space", "oklch", "color-mix"], dataUri: true, selectors: [":not", "attr", ":root", ":first-child", ":nth-child", "::before"], props: ["position", "visibility"], hiddenAttr: true, dataImg: "all", inlineSvg: true, customProps: "unset", fill: true, bodyStyle: true }
const GMAIL = { bodyReplaced: true, autolink: true, dropSupports: true, dropSchemeMedia: true, noTextShadow: true, unsupported: GMAIL_UNSUPPORTED }
const GMAIL_ANDROID = { ...GMAIL, unsupported: { ...GMAIL_UNSUPPORTED, gradients: true, noFlex: true } }
const OLCOM = { prefixClasses: true, dropSupports: true, noTextShadow: true, unsupported: { colours: ["hsl", "oklch", "var", "color-mix", "calc"], gradients: true, dataUri: true, selectors: [":not", ":root", ":first-child", ":nth-child", "::before"], customProps: "drop", fill: true, props: ["position"], hiddenAttr: true, dataImg: "svg", inlineSvg: true } as Unsupported }
const OLMAC = { noTextShadow: true, dropSupports: true, dropHslBorder: true, unsupported: { colours: ["hsl", "oklch", "var", "color-mix"], gradients: true, selectors: [":not", ":root", ":first-child", ":nth-child", "::before"], customProps: "drop", props: ["position"], hiddenAttr: true, dataImg: "all", inlineSvg: true } as Unsupported }
const YAHOO_UNSUPPORTED: Unsupported = { colours: ["hsl", "oklch", "var", "color-mix", "hex8"], colourMode: "token", gradients: true, dataUri: true, selectors: [":not", "attr", ":root", ":nth-child", "::before"], customProps: "drop", fill: true, cutAfterSchemeMedia: true, props: ["position", "max-height"], hiddenAttr: true, dataImg: "svg", inlineSvg: true }
const DARK_RECOLOR = { text: "lighten-dark", bg: "darken-light" } as const

export const PROFILES: SimProfile[] = [
  {
    id: "gmail-android-light", name: "Gmail Android-like · light", device: "mobile", theme: "light",
    tactics: ["body-replaced", "autolink-domains", "no-stripe-gradients", "gmail-strip-style-attr", "drop-all-gradients", "drop-data-uri", "drop-selectors", "drop-custom-properties", "drop-text-fill", "gmail-drop-body-style"], opts: { ...GMAIL_ANDROID },
  },
  {
    id: "gmail-android-dark", colourMap: "gmail-android-dark", name: "Gmail Android-like · dark", device: "mobile", theme: "dark",
    tactics: ["body-replaced", "autolink-domains", "no-stripe-gradients", "ignore-light-only", "recolor-dark-text", "dim-light-text", "recolor-solid-backgrounds", "keep-images-and-gradients", "keep-shadow-and-alpha0", "gmail-strip-style-attr", "drop-all-gradients", "drop-data-uri", "drop-selectors", "drop-custom-properties", "drop-text-fill", "gmail-drop-body-style"],
    opts: { ...GMAIL_ANDROID, text: "lighten-dark", bg: "darken-very-light", dimLight: "always", recolorFill: true },
  },
  {
    id: "gmail-ios-dark", colourMap: "gmail-ios-dark", name: "Gmail iOS-like · dark", device: "mobile", theme: "dark",
    tactics: ["body-replaced", "autolink-domains", "honour-light-only", "dim-light-text", "gmail-strip-style-attr", "drop-data-uri", "drop-selectors", "drop-custom-properties", "drop-text-fill", "gmail-drop-body-style"],
    opts: { ...GMAIL, honourLightOnly: true, dimLight: "unless-light-only" },
  },
  {
    id: "outlookcom-light", name: "Outlook.com-like · light", device: "desktop", theme: "light",
    tactics: ["prefix-class-names", "drop-supports", "drop-modern-colour-functions", "drop-all-gradients", "drop-data-uri", "drop-selectors", "drop-custom-properties", "drop-text-fill"], opts: { ...OLCOM },
  },
  {
    id: "outlookcom-dark", colourMap: "outlookcom-dark", name: "Outlook.com-like · dark", device: "desktop", theme: "dark",
    tactics: ["prefix-class-names", "drop-supports", "ignore-light-only", "recolor-dark-text", "recolor-solid-backgrounds", "keep-images-and-gradients", "keep-shadow-and-alpha0", "drop-modern-colour-functions", "drop-all-gradients", "drop-data-uri", "drop-selectors", "drop-custom-properties", "drop-text-fill"],
    opts: { ...OLCOM, ...DARK_RECOLOR, recolorFill: true },
  },
  {
    id: "outlook-mac-light", name: "Outlook Mac-like · light", device: "desktop", theme: "light",
    tactics: ["no-text-shadow", "drop-supports", "no-stripe-gradients", "drop-hsl-border", "drop-hsl-colour", "drop-modern-colour-functions", "drop-all-gradients", "drop-selectors", "drop-custom-properties"], opts: { ...OLMAC },
  },
  {
    id: "outlook-mac-dark", colourMap: "outlook-mac-dark", name: "Outlook Mac-like · dark", device: "desktop", theme: "dark",
    tactics: ["no-text-shadow", "drop-supports", "no-stripe-gradients", "drop-hsl-border", "drop-hsl-colour", "ignore-light-only", "recolor-dark-text", "recolor-solid-backgrounds", "keep-images-and-gradients", "drop-modern-colour-functions", "drop-all-gradients", "drop-selectors", "drop-custom-properties"],
    opts: { ...OLMAC, ...DARK_RECOLOR },
  },
  {
    id: "outlook-win-light", name: "Outlook Windows (Word)-like · light · roughest", device: "desktop", theme: "light",
    tactics: ["word-ignores-modern-css", "word-first-class-only", "word-div-background", "word-unparseable-colour", "word-link-box", "no-text-shadow", "drop-supports"],
    opts: { word: true, text: "word", bg: "word", stripBlend: true, unsupported: { fill: true, colours: ["hsl", "oklch", "var", "color-mix", "hex8", "rgb-space", "rgba", "currentcolor", "calc"], gradients: true, dataUri: true, selectors: [":not", "attr", ":root", ":first-child", ":nth-child", "::before", ">", "+"], customProps: "drop", props: ["opacity", "visibility", "max-height", "position", "float", "min-width"], hiddenAttr: true, dataImg: "all", inlineSvg: true } },
  },
  {
    id: "outlook-win-dark", colourMap: "outlook-win-dark", name: "Outlook Windows (Word)-like · dark · roughest", device: "desktop", theme: "dark",
    tactics: ["word-ignores-modern-css", "word-first-class-only", "word-div-background", "word-invert-parseable", "word-unparseable-colour", "word-link-box", "no-text-shadow", "drop-supports", "ignore-light-only", "keep-images-and-gradients"],
    opts: { word: true, text: "word", bg: "word", stripBlend: true, unsupported: { fill: true, colours: ["hsl", "oklch", "var", "color-mix", "hex8", "rgb-space", "rgba", "currentcolor", "calc"], gradients: true, dataUri: true, selectors: [":not", "attr", ":root", ":first-child", ":nth-child", "::before", ">", "+"], customProps: "drop", props: ["opacity", "visibility", "max-height", "position", "float", "min-width"], hiddenAttr: true, dataImg: "all", inlineSvg: true } },
  },
  {
    id: "yahoo-light", name: "Yahoo-like · light", device: "desktop", theme: "light",
    tactics: ["strip-blend", "drop-scheme-media", "drop-modern-colour-functions", "drop-all-gradients", "drop-data-uri", "drop-selectors", "drop-custom-properties", "drop-text-fill", "yahoo-cut-after-scheme-media"], opts: { stripBlend: true, dropSchemeMedia: true, dropSupports: true, unsupported: YAHOO_UNSUPPORTED },
  },
  {
    id: "yahoo-dark", colourMap: "yahoo-dark", name: "Yahoo-like · dark", device: "desktop", theme: "dark",
    tactics: ["strip-blend", "drop-scheme-media", "ignore-light-only", "recolor-dark-text", "recolor-every-colour-form", "recolor-solid-backgrounds", "keep-images-and-gradients", "keep-shadow-and-alpha0", "drop-modern-colour-functions", "drop-all-gradients", "drop-data-uri", "drop-selectors", "drop-custom-properties", "drop-text-fill", "yahoo-cut-after-scheme-media"],
    opts: { stripBlend: true, dropSchemeMedia: true, dropSupports: true, unsupported: YAHOO_UNSUPPORTED, ...DARK_RECOLOR, replaceTransparent: true, recolorFill: true },
  },
  {
    id: "gmx-webde-light", name: "GMX / web.de-like · light", device: "desktop", theme: "light",
    tactics: ["no-style-blocks", "drop-modern-colour-functions", "drop-all-gradients", "drop-data-uri", "strip-blend"],
    opts: { stripBlend: true, unsupported: { noStyleBlocks: true, colours: ["hsl", "oklch", "var", "color-mix", "hex8", "rgb-space", "rgba", "currentcolor"], gradients: true, dataUri: true, props: ["opacity"], dataImg: "svg", inlineSvg: true, hiddenAttr: true, fill: true } },
  },
  {
    id: "apple-mail-dark", colourMap: "apple-mail-dark", name: "Apple Mail / iOS Mail-like · dark", device: "mobile", theme: "dark",
    tactics: ["honour-light-only"], opts: { honourLightOnly: true },
  },
]

export const VIEWPORTS = {
  desktop: { width: 1024, height: 800, scale: 1, mobile: false },
  mobile: { width: 390, height: 844, scale: 2, mobile: true },
} as const

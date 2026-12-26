/**
 * Simulated clients.  STATUS: EXPERIMENTAL (beta). Fidelity: "simulated".
 *
 * Applies the tactics in src/simulate/tactics.ts (behaviours real clients were
 * seen using, with dates) to the email in Chromium, screenshots the result,
 * and measures text contrast. Free and fast.
 *
 * What it is for: an agent's inner loop. Catch the failures we already know
 * about (dark text going light on a background image, a blend ink stripped,
 * shadow ink not drawn, Word's colour handling) BEFORE spending paid
 * real-client previews, so fewer paid rounds are needed.
 *
 * What it is NOT: evidence that an email looks right in any real client.
 * Clients change without notice, the recolouring curves here are guesses, and
 * everything we never observed is not simulated at all. Always finish with a
 * real-client capture (mailgun-inspect, migma) before sending.
 */

import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import { chromium } from "playwright-core"
import COLOUR_MAPS_JSON from "../simulate/colour-maps.json" with { type: "json" }
import { applyInPage, boxesInPage, droppedNoticeableGradients, contrastReport, declaredScheme, declaresLightOnly, preprocess, type ContrastReport } from "../simulate/engine.ts"
import { PROFILES, VIEWPORTS } from "../simulate/profiles.ts"
import type { CaptureContext, CaptureRequest, CaptureResult, ClientInfo, Provider, Shot } from "../types.ts"
import { launch } from "./local.ts"

export const SIM_WARNING =
  "EXPERIMENTAL SIMULATION. Not real email clients. A clean result here does NOT mean the email looks right in Gmail, Outlook, Yahoo or Apple Mail. " +
  "It only replays tactics real clients were seen using (dated, and liable to change) so an agent can fix known problems before paying for real-client previews. " +
  "Always confirm with a real-client capture before sending."

export interface SimFindings {
  profile: string
  name: string
  notes: string[]
  report: ContrastReport
  /** Links that had a border box in the untouched design and lost it here. */
  lostBoxes: string[]
}

export function summarize(f: SimFindings[], top = 3): string[] {
  const lines: string[] = []
  for (const p of f) {
    const { checked, low, invisible } = p.report
    const droppedArt = p.notes.some((x) => /^dropped \d+ multi-colour gradients \([1-9]/.test(x))
    const flag = low.length || invisible.length || (p.lostBoxes ?? []).length || droppedArt ? "CHECK" : "ok   "
    const n = p.notes.filter((x) => !/^recoloured 0 |^dropped 0 /.test(x)).join("; ")
    lines.push(`${flag} ${p.profile.padEnd(20)} ${checked} text blocks, ${low.length} worse than design and under 3:1, ${invisible.length} invisible${n ? `  [${n}]` : ""}`)
    if ((p.lostBoxes ?? []).length) lines.push(`        lost button/link border: ${(p.lostBoxes ?? []).slice(0, top).map((k) => `"${k.replace(/#\d+$/, "")}"`).join(", ")}`)
    if (droppedArt) lines.push("        multi-colour gradient not drawn: the fallback colour shows instead (check it is acceptable)")
    for (const x of [...invisible.slice(0, top), ...low.slice(0, top)]) {
      lines.push(`        ${x.ratio.toFixed(2)}:1  ink ${x.ink} on ${x.backdrop}  y=${x.y}  "${x.text}"`)
    }
  }
  return lines
}

const COLOUR_MAPS = COLOUR_MAPS_JSON as unknown as Record<string, Record<string, { bg: Record<string, string>; text: Record<string, string> }>>

export class SimulatedProvider implements Provider {
  id = "simulated"
  label = "Simulated clients (experimental)"
  status = "wip" as const
  paid = false

  async listClients(): Promise<ClientInfo[]> {
    return PROFILES.map((p) => ({ id: p.id, name: `${p.name} — tactics: ${p.tactics.join(", ")}`, platform: p.device, theme: p.theme }))
  }

  async capture(req: CaptureRequest, ctx: CaptureContext): Promise<CaptureResult> {
    const wanted = req.clients?.length ? new Set(req.clients) : null
    const profiles = PROFILES.filter((p) => !wanted || wanted.has(p.id))
    const browser = await launch("chromium", chromium)
    if (!browser) throw new Error("Chromium is not available (set CHROMIUM_PATH).")
    const lightOnly = declaresLightOnly(req.html)
    const scheme = declaredScheme(req.html)
    const shots: Shot[] = []
    const findings: SimFindings[] = []
    // The untouched design per device: what "intended" contrast looks like.
    const baseline: Record<string, Record<string, number>> = {}
    const baseBoxes: Record<string, string[]> = {}
    try {
      for (const device of new Set(profiles.map((p) => p.device))) {
        const vp = VIEWPORTS[device]
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.scale, isMobile: vp.mobile, colorScheme: "light" })
        try {
          const page = await context.newPage()
          await page.setContent(req.html, { waitUntil: "load", timeout: 30_000 })
          await page.waitForLoadState("networkidle", { timeout: 4_000 }).catch(() => {})
          baseBoxes[device] = await page.evaluate(boxesInPage)
          baseline[device] = (await contrastReport(page, vp.scale)).ratios
        } finally {
          await context.close()
        }
      }
      for (const p of profiles) {
        const vp = VIEWPORTS[p.device]
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: vp.scale,
          isMobile: vp.mobile,
          hasTouch: vp.mobile,
          colorScheme: p.theme,
        })
        const name = `${p.name} (simulated)`
        try {
          const page = await context.newPage()
          await page.setContent(preprocess(req.html, p.opts, p.theme), { waitUntil: "load", timeout: 30_000 })
          await page.waitForLoadState("networkidle", { timeout: 4_000 }).catch(() => {})
          const maps = COLOUR_MAPS[p.colourMap ?? ""]
          const cmap = maps ? (maps[scheme] ?? null) : null
          const notes = await page.evaluate(applyInPage, { o: p.opts, theme: p.theme, lightOnly, cmap })
          if (droppedNoticeableGradients) notes.unshift(`dropped ${droppedNoticeableGradients} multi-colour gradients (${droppedNoticeableGradients} noticeably different from their fallback colour)`)
          const boxes = new Set(await page.evaluate(boxesInPage))
          const lostBoxes = (baseBoxes[p.device] ?? []).filter((k) => !boxes.has(k))
          const image = `${p.id}.jpg`
          await page.screenshot({ path: join(ctx.outDir, image), fullPage: true, type: "jpeg", quality: 80 })
          const report = await contrastReport(page, vp.scale, baseline[p.device])
          findings.push({ profile: p.id, name: p.name, notes, report, lostBoxes })
          shots.push({ clientId: p.id, clientName: name, theme: p.theme, fidelity: "simulated", status: "ok", image })
          ctx.log(`  ${p.id}: ${report.low.length} under 3:1, ${report.invisible.length} invisible${lostBoxes.length ? `, ${lostBoxes.length} lost borders` : ""}`)
        } catch (e) {
          shots.push({ clientId: p.id, clientName: name, theme: p.theme, fidelity: "simulated", status: "failed", error: String(e) })
        } finally {
          await context.close()
        }
      }
    } finally {
      await browser.close()
    }
    const slim = findings.map((f) => ({ ...f, report: { ...f.report, ratios: undefined } }))
    await writeFile(join(ctx.outDir, "findings.json"), JSON.stringify({ warning: SIM_WARNING, lightOnly, findings: slim }, null, 2))
    return {
      shots,
      notes: [SIM_WARNING, `Email declares light only: ${lightOnly ? "yes" : "no"}`, "Contrast: text blocks under 3:1 that are also 25%+ worse than in the untouched design (light, no tactics):", ...summarize(findings, 5)],
    }
  }
}

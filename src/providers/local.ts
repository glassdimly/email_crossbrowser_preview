/**
 * Local browser-engine captures with Playwright.  STATUS: stable.
 *
 * Fidelity is "browser-engine": the right engine for some clients (WebKit is
 * Apple Mail's engine, Gecko is Thunderbird's), but none of the clients' own
 * processing (Gmail's CSS stripping, Outlook's Word renderer, forced dark-mode
 * inversion). Free and fast, so it is the baseline to compare real shots with.
 *
 * Engines run only if their browser is already installed. This package never
 * downloads browsers. Chromium falls back to the system binary
 * (CHROMIUM_PATH, default /usr/bin/chromium) when Playwright's own is missing.
 */

import { existsSync } from "node:fs"
import { join } from "node:path"
import { chromium, firefox, webkit, type Browser, type BrowserType } from "playwright-core"
import type { CaptureContext, CaptureRequest, CaptureResult, ClientInfo, Provider, Shot, Theme } from "../types.ts"

interface Profile {
  device: "desktop" | "mobile"
  width: number
  height: number
  mobile: boolean
  scale: number
}

const PROFILES: Profile[] = [
  { device: "desktop", width: 1024, height: 800, mobile: false, scale: 1 },
  { device: "mobile", width: 390, height: 844, mobile: true, scale: 2 },
]

const ENGINES: Array<{ name: string; type: BrowserType; note: string }> = [
  { name: "chromium", type: chromium, note: "Gmail/Outlook web, new Outlook (WebView2), Android WebViews" },
  { name: "webkit", type: webkit, note: "Apple Mail, iOS Mail" },
  { name: "firefox", type: firefox, note: "Thunderbird" },
]

const THEMES: Theme[] = ["light", "dark"]

function clientId(engine: string, p: Profile, theme: Theme): string {
  return `${engine}-${p.device}-${theme}`
}

export async function launch(engine: string, type: BrowserType): Promise<Browser | null> {
  try {
    return await type.launch()
  } catch {
    if (engine !== "chromium") return null
    const path = process.env.CHROMIUM_PATH ?? "/usr/bin/chromium"
    if (!existsSync(path)) return null
    try {
      return await type.launch({ executablePath: path })
    } catch {
      return null
    }
  }
}

export class LocalProvider implements Provider {
  id = "local"
  label = "Local browser engines"
  status = "stable" as const
  paid = false

  async listClients(): Promise<ClientInfo[]> {
    return ENGINES.flatMap((e) =>
      PROFILES.flatMap((p) =>
        THEMES.map((theme) => ({
          id: clientId(e.name, p, theme),
          name: `${e.name} ${p.device} ${theme} (${p.width}px) — stands in for ${e.note}`,
          platform: p.device,
          theme,
        })),
      ),
    )
  }

  async capture(req: CaptureRequest, ctx: CaptureContext): Promise<CaptureResult> {
    const wanted = req.clients?.length ? new Set(req.clients) : null
    const shots: Shot[] = []
    const notes: string[] = []

    for (const engine of ENGINES) {
      const jobs = PROFILES.flatMap((p) => THEMES.map((theme) => ({ p, theme, id: clientId(engine.name, p, theme) }))).filter(
        (j) => !wanted || wanted.has(j.id),
      )
      if (!jobs.length) continue
      const browser = await launch(engine.name, engine.type)
      if (!browser) {
        notes.push(`${engine.name}: not installed, skipped (install it yourself to enable)`)
        continue
      }
      try {
        for (const { p, theme, id } of jobs) {
          const name = `${engine.name} · ${p.device} ${p.width}px · ${theme}`
          const context = await browser.newContext({
            viewport: { width: p.width, height: p.height },
            deviceScaleFactor: p.scale,
            isMobile: engine.name === "firefox" ? undefined : p.mobile,
            hasTouch: p.mobile,
            colorScheme: theme,
          })
          try {
            const page = await context.newPage()
            await page.setContent(req.html, { waitUntil: "load", timeout: 30_000 })
            await page.waitForLoadState("networkidle", { timeout: 4_000 }).catch(() => {})
            const image = `${id}.jpg`
            await page.screenshot({ path: join(ctx.outDir, image), fullPage: true, type: "jpeg", quality: 82 })
            shots.push({ clientId: id, clientName: name, theme, fidelity: "browser-engine", status: "ok", image })
            ctx.log(`  ${name}`)
          } catch (e) {
            shots.push({ clientId: id, clientName: name, theme, fidelity: "browser-engine", status: "failed", error: String(e) })
          } finally {
            await context.close()
          }
        }
      } finally {
        await browser.close()
      }
    }
    return { shots, notes }
  }
}

/**
 * Mailgun Inspect (formerly Email on Acid) email previews.  STATUS: WIP.
 *
 * Written from the public API reference (2026-11-14), which documents the
 * endpoints but not the shapes of the client list or per-client results. The
 * adapter therefore reads those responses defensively and keeps the raw JSON
 * in the manifest notes, so the first real run tells us the true shapes.
 *
 *   Auth      HTTP Basic, user "api", password = API key
 *   Base      https://api.mailgun.net  (EU: https://api.eu.mailgun.net, set MAILGUN_REGION=eu)
 *   Create    POST   /v2/preview/tests            { subject, html, clients? }  -> { id }
 *   Poll      GET    /v2/preview/tests/{id}       -> { completed[], processing[], bounced[] }
 *   Result    GET    /v2/preview/tests/{id}/results/{client_id}
 *   Clients   GET    /v1/preview/tests/clients    -> { clients: {...} }
 *
 * Billing: every client in a test is one preview (trial: 1,000 previews, then
 * $0.15 each). The CLI refuses to run this provider without --yes.
 */

import type { CaptureContext, CaptureRequest, CaptureResult, ClientInfo, Provider, Shot } from "../types.ts"
import { download, findImageUrls, getSecret, poll, requestJson, slug, themeFromName } from "../util.ts"

type ClientRef = string | { id?: string; client?: string; client_id?: string; display_name?: string; name?: string }

interface TestStatus {
  completed?: ClientRef[]
  processing?: ClientRef[]
  bounced?: ClientRef[]
}

function refId(r: ClientRef): string {
  return typeof r === "string" ? r : (r.id ?? r.client_id ?? r.client ?? JSON.stringify(r))
}

export class MailgunInspectProvider implements Provider {
  id = "mailgun-inspect"
  label = "Mailgun Inspect"
  status = "wip" as const
  paid = true

  private base(): string {
    return process.env.MAILGUN_REGION?.toLowerCase() === "eu" ? "https://api.eu.mailgun.net" : "https://api.mailgun.net"
  }

  private headers(): Record<string, string> {
    const key = getSecret("MAILGUN_API_KEY", "mailgun")
    return {
      Authorization: "Basic " + Buffer.from(`api:${key}`).toString("base64"),
      "Content-Type": "application/json",
      Accept: "application/json",
    }
  }

  async listClients(): Promise<ClientInfo[]> {
    const res = await requestJson<{ clients?: unknown }>(`${this.base()}/v1/preview/tests/clients`, {
      headers: this.headers(),
    })
    const raw = res.clients ?? res
    // Documented only as "object". Accept a map keyed by client id or an array of objects.
    const entries: Array<[string, Record<string, unknown>]> = Array.isArray(raw)
      ? raw.map((c) => [String((c as Record<string, unknown>).id ?? (c as Record<string, unknown>).client), c as Record<string, unknown>])
      : Object.entries(raw as Record<string, Record<string, unknown>>)
    return entries.map(([id, c]) => {
      const name = String(c.display_name ?? c.name ?? id)
      return {
        id,
        name,
        platform: [c.os, c.category, c.browser].filter(Boolean).join(" · ") || undefined,
        theme: themeFromName(id, name),
      }
    })
  }

  async capture(req: CaptureRequest, ctx: CaptureContext): Promise<CaptureResult> {
    const base = this.base()
    const headers = this.headers()
    const body: Record<string, unknown> = { subject: req.subject, html: req.html }
    if (req.clients?.length) body.clients = req.clients

    const created = await requestJson<{ id: string; warnings?: unknown[] }>(`${base}/v2/preview/tests`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    })
    ctx.log(`Mailgun Inspect test ${created.id} created; waiting for screenshots…`)
    const notes: string[] = []
    if (created.warnings?.length) notes.push(`create warnings: ${JSON.stringify(created.warnings)}`)

    const status = await poll(
      () => requestJson<TestStatus>(`${base}/v2/preview/tests/${created.id}`, { headers }),
      (s) => {
        ctx.log(`  completed ${s.completed?.length ?? 0}, processing ${s.processing?.length ?? 0}, bounced ${s.bounced?.length ?? 0}`)
        return (s.processing?.length ?? 0) === 0 && ((s.completed?.length ?? 0) > 0 || (s.bounced?.length ?? 0) > 0)
      },
      { timeoutMs: 15 * 60_000, label: "Mailgun Inspect" },
    )

    const shots: Shot[] = []
    let rawLogged = false
    for (const ref of status.completed ?? []) {
      const clientId = refId(ref)
      try {
        const result = await requestJson<unknown>(
          `${base}/v2/preview/tests/${created.id}/results/${encodeURIComponent(clientId)}`,
          { headers },
        )
        if (!rawLogged) {
          notes.push(`first result payload (shape is undocumented): ${JSON.stringify(result).slice(0, 4000)}`)
          rawLogged = true
        }
        const node = (result as Record<string, unknown>)[clientId] ?? result
        const name = String((node as Record<string, unknown>).display_name ?? clientId)
        const urls = findImageUrls(node)
        // Prefer the main screenshot over thumbnails and image-blocked variants.
        const pick =
          urls.find((u) => /default|full/i.test(u.key) && !/thumb/i.test(u.key)) ??
          urls.find((u) => !/thumb|no_images|blocked/i.test(u.key)) ??
          urls[0]
        if (!pick) throw new Error("no screenshot URL in result")
        const image = await download(pick.url, ctx.outDir, slug(clientId))
        shots.push({ clientId, clientName: name, theme: themeFromName(clientId, name), fidelity: "real-client", status: "ok", image, sourceUrl: pick.url })
      } catch (e) {
        shots.push({ clientId, clientName: clientId, theme: themeFromName(clientId), fidelity: "real-client", status: "failed", error: String(e) })
      }
    }
    for (const ref of status.bounced ?? []) {
      const clientId = refId(ref)
      shots.push({ clientId, clientName: clientId, theme: themeFromName(clientId), fidelity: "real-client", status: "failed", error: "bounced by Mailgun Inspect" })
    }
    return { shots, remoteId: created.id, notes }
  }
}

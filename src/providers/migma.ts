/**
 * Migma email previews.  STATUS: WIP.
 *
 * Written from docs.migma.ai (2026-11-14). The docs disagree with their own
 * OpenAPI spec on the result shape and on device-ID spelling, so results are
 * read defensively and the raw payload is kept in the manifest notes.
 *
 *   Auth      Authorization: Bearer <key>        (Settings → Developers → API Keys)
 *   Base      https://api.migma.ai
 *   Create    POST /v1/emails/previews            { html, subject, devices[] } -> data.previewId
 *   Status    GET  /v1/emails/previews/{id}/status -> data.status processing|completed|partial|failed
 *   Result    GET  /v1/emails/previews/{id}       -> data.previewData.previews[] or data.previews[]
 *   Devices   GET  /v1/emails/devices/supported   -> data.categories, data.defaultDevices
 *   Credits   GET  /v1/billing/credits            (needs billing:read)
 *
 * Billing: 2 credits per preview request, whatever the device count. Free plan
 * has 5 credits a month. Dark mode is not documented.
 */

import type { CaptureContext, CaptureRequest, CaptureResult, ClientInfo, Provider, Shot } from "../types.ts"
import { download, getSecret, poll, requestJson, slug, themeFromName } from "../util.ts"

const BASE = "https://api.migma.ai"

interface Envelope<T> {
  success: boolean
  data: T
  error?: string
  code?: string
}

interface DeviceShot {
  deviceKey?: string
  device?: string
  deviceName?: string
  platform?: string
  status?: string
  imageUrl?: string
  thumbnailUrl?: string
}

export class MigmaProvider implements Provider {
  id = "migma"
  label = "Migma"
  status = "wip" as const
  paid = true

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${getSecret("MIGMA_API_KEY", "migma")}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    }
  }

  async listClients(): Promise<ClientInfo[]> {
    const res = await requestJson<Envelope<{ categories?: Record<string, unknown[]>; defaultDevices?: string[] }>>(
      `${BASE}/v1/emails/devices/supported`,
      { headers: this.headers() },
    )
    const out: ClientInfo[] = []
    for (const [platform, list] of Object.entries(res.data.categories ?? {})) {
      for (const d of list ?? []) {
        const o = (typeof d === "string" ? { key: d } : d) as Record<string, unknown>
        const id = String(o.deviceKey ?? o.key ?? o.id ?? o.device)
        const name = String(o.deviceName ?? o.name ?? id)
        out.push({ id, name, platform, theme: themeFromName(id, name) })
      }
    }
    return out
  }

  async defaultDevices(): Promise<string[]> {
    const res = await requestJson<Envelope<{ defaultDevices?: string[] }>>(`${BASE}/v1/emails/devices/supported`, {
      headers: this.headers(),
    })
    return res.data.defaultDevices ?? []
  }

  async capture(req: CaptureRequest, ctx: CaptureContext): Promise<CaptureResult> {
    const headers = this.headers()
    if (Buffer.byteLength(req.html, "utf8") > 500 * 1024) throw new Error("Migma rejects HTML over 500 KB")
    // The spec marks devices as required although the guide says it defaults; always send it.
    const devices = req.clients?.length ? req.clients : await this.defaultDevices()

    const created = await requestJson<Envelope<{ previewId: string }>>(`${BASE}/v1/emails/previews`, {
      method: "POST",
      headers,
      body: JSON.stringify({ html: req.html, subject: req.subject, devices }),
    })
    const id = created.data.previewId
    ctx.log(`Migma preview ${id} created for ${devices.length} devices; waiting…`)

    await poll(
      () => requestJson<Envelope<{ status: string }>>(`${BASE}/v1/emails/previews/${id}/status`, { headers }),
      (s) => {
        ctx.log(`  status ${s.data.status}`)
        return ["completed", "partial", "failed"].includes(s.data.status)
      },
      { timeoutMs: 10 * 60_000, label: "Migma" },
    )

    const full = await requestJson<Envelope<{ previewData?: { previews?: DeviceShot[] }; previews?: DeviceShot[] }>>(
      `${BASE}/v1/emails/previews/${id}`,
      { headers },
    )
    const notes = [`result payload (docs and spec disagree on shape): ${JSON.stringify(full.data).slice(0, 4000)}`]
    const list = full.data.previewData?.previews ?? full.data.previews ?? []

    const shots: Shot[] = []
    for (const d of list) {
      const clientId = d.deviceKey ?? d.device ?? "unknown"
      const clientName = d.deviceName ?? clientId
      const base = { clientId, clientName, theme: themeFromName(clientId, clientName), fidelity: "real-client" as const }
      if (!d.imageUrl) {
        shots.push({ ...base, status: "failed", error: `no image (status ${d.status ?? "unknown"})` })
        continue
      }
      try {
        const image = await download(d.imageUrl, ctx.outDir, slug(clientId))
        shots.push({ ...base, status: "ok", image, sourceUrl: d.imageUrl })
      } catch (e) {
        shots.push({ ...base, status: "failed", error: String(e) })
      }
    }
    return { shots, remoteId: id, notes }
  }
}

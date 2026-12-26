/**
 * Core types shared by the store, the providers and the gallery server.
 *
 * Vocabulary
 * ─────────────────────────────────────────────────────────────────────────
 *  email     one HTML email under review (stored once, keyed by content hash)
 *  provider  something that produces screenshots of an email: a paid preview
 *            API (Mailgun Inspect, Migma), a local browser engine, or a folder
 *            of screenshots downloaded by hand (EmailQA, Testi@)
 *  client    one rendering target inside a provider ("Outlook 2016 Windows",
 *            "Gmail Android dark", "chromium-mobile-dark")
 *  shot      one screenshot of one email in one client
 */

/** How much a screenshot can be trusted to match what a reader sees. */
export type Fidelity =
  /** Captured in the real email client (real device or real webmail). */
  | "real-client"
  /** Rendered by the same browser engine a client uses, without the client's own processing. */
  | "browser-engine"
  /** Our own imitation of a client. Never a substitute for a real-client shot. */
  | "simulated"

export type Theme = "light" | "dark"

/** Maturity of a provider adapter. "wip" = written from docs, not yet proven against the live API. */
export type ProviderStatus = "stable" | "wip"

export interface ClientInfo {
  id: string
  name: string
  platform?: string
  theme?: Theme
}

export interface Shot {
  clientId: string
  clientName: string
  theme: Theme
  fidelity: Fidelity
  status: "ok" | "failed"
  /** Path relative to the capture directory. Absent when status is "failed". */
  image?: string
  /** Where the provider served the image from, if remote. */
  sourceUrl?: string
  error?: string
}

/** One provider run against one email, written to captures/<provider>/manifest.json. */
export interface CaptureManifest {
  provider: string
  providerLabel: string
  providerStatus: ProviderStatus
  capturedAt: string
  /** Provider-side ID of the test or preview, for looking it up later. */
  remoteId?: string
  shots: Shot[]
  /** Anything the provider returned that may matter later (raw API responses, warnings). */
  notes?: string[]
}

export interface EmailMeta {
  id: string
  subject: string
  name: string
  createdAt: string
  /** Free-form origin, e.g. "glass11:template=codex". */
  source?: string
  bytes: number
}

export interface CaptureRequest {
  html: string
  subject: string
  /** Provider client IDs to capture. Empty or absent = the provider's default set. */
  clients?: string[]
}

export interface CaptureContext {
  /** Absolute directory the provider writes its images into. */
  outDir: string
  log: (msg: string) => void
}

export interface CaptureResult {
  shots: Shot[]
  remoteId?: string
  notes?: string[]
}

export interface Provider {
  id: string
  label: string
  status: ProviderStatus
  /** True when each capture costs money or paid credits. The CLI asks for --yes before running these. */
  paid: boolean
  listClients(): Promise<ClientInfo[]>
  capture(req: CaptureRequest, ctx: CaptureContext): Promise<CaptureResult>
}

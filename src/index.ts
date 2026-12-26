/** Library entry point: store, providers, and one capture() that ties them together. */

import { ImportProvider } from "./providers/import.ts"
import { LocalProvider } from "./providers/local.ts"
import { MailgunInspectProvider } from "./providers/mailgun-inspect.ts"
import { MigmaProvider } from "./providers/migma.ts"
import { SimulatedProvider } from "./providers/simulated.ts"
import { Store } from "./store.ts"
import type { CaptureManifest, Provider } from "./types.ts"

export * from "./types.ts"
export { Store, ImportProvider, LocalProvider, MailgunInspectProvider, MigmaProvider, SimulatedProvider }

export const PROVIDERS: Record<string, () => Provider> = {
  local: () => new LocalProvider(),
  simulated: () => new SimulatedProvider(),
  "mailgun-inspect": () => new MailgunInspectProvider(),
  migma: () => new MigmaProvider(),
}

export function getProvider(id: string): Provider {
  const make = PROVIDERS[id]
  if (!make) throw new Error(`Unknown provider "${id}". Known: ${Object.keys(PROVIDERS).join(", ")}, or use "import".`)
  return make()
}

/** Run one provider against one stored email and save the manifest. Replaces that provider's previous captures. */
export async function capture(
  store: Store,
  emailId: string,
  provider: Provider,
  opts: { clients?: string[]; log?: (m: string) => void } = {},
): Promise<CaptureManifest> {
  const log = opts.log ?? (() => {})
  const meta = await store.getEmail(emailId)
  if (!meta) throw new Error(`No stored email ${emailId}`)
  const html = await store.getHtml(emailId)
  const outDir = await store.resetCapture(emailId, provider.id)
  const result = await provider.capture({ html, subject: meta.subject, clients: opts.clients }, { outDir, log })
  const manifest: CaptureManifest = {
    provider: provider.id,
    providerLabel: provider.label,
    providerStatus: provider.status,
    capturedAt: new Date().toISOString(),
    remoteId: result.remoteId,
    shots: result.shots,
    notes: result.notes,
  }
  await store.saveManifest(emailId, manifest)
  return manifest
}

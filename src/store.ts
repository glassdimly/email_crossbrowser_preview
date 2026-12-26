/**
 * File-based store.
 *
 *   <root>/emails/<id>/email.html
 *   <root>/emails/<id>/email.json                    EmailMeta
 *   <root>/emails/<id>/captures/<provider>/manifest.json
 *   <root>/emails/<id>/captures/<provider>/<image>
 *
 * <id> is a short hash of subject + HTML, so adding the same email twice
 * reuses its existing captures instead of paying for new ones.
 */

import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import type { CaptureManifest, EmailMeta } from "./types.ts"

export class Store {
  readonly root: string

  constructor(root: string) {
    this.root = resolve(root)
  }

  emailDir(id: string): string {
    if (!/^[a-f0-9]{12}$/.test(id)) throw new Error(`Invalid email id: ${id}`)
    return join(this.root, "emails", id)
  }

  captureDir(id: string, provider: string): string {
    if (!/^[a-z0-9-]+$/.test(provider)) throw new Error(`Invalid provider id: ${provider}`)
    return join(this.emailDir(id), "captures", provider)
  }

  static hash(subject: string, html: string): string {
    return createHash("sha256").update(subject).update("\0").update(html).digest("hex").slice(0, 12)
  }

  async addEmail(html: string, opts: { subject: string; name?: string; source?: string }): Promise<EmailMeta> {
    const id = Store.hash(opts.subject, html)
    const dir = this.emailDir(id)
    const existing = await this.getEmail(id)
    if (existing) return existing
    await mkdir(dir, { recursive: true })
    const meta: EmailMeta = {
      id,
      subject: opts.subject,
      name: opts.name ?? opts.subject,
      createdAt: new Date().toISOString(),
      source: opts.source,
      bytes: Buffer.byteLength(html, "utf8"),
    }
    await writeFile(join(dir, "email.html"), html)
    await writeFile(join(dir, "email.json"), JSON.stringify(meta, null, 2))
    return meta
  }

  async getEmail(id: string): Promise<EmailMeta | null> {
    const file = join(this.emailDir(id), "email.json")
    if (!existsSync(file)) return null
    return JSON.parse(await readFile(file, "utf8")) as EmailMeta
  }

  async getHtml(id: string): Promise<string> {
    return readFile(join(this.emailDir(id), "email.html"), "utf8")
  }

  async listEmails(): Promise<EmailMeta[]> {
    const dir = join(this.root, "emails")
    if (!existsSync(dir)) return []
    const ids = await readdir(dir)
    const metas = await Promise.all(ids.filter((i) => /^[a-f0-9]{12}$/.test(i)).map((i) => this.getEmail(i)))
    return metas
      .filter((m): m is EmailMeta => m !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  /** Clear a provider's capture directory before a new run, so stale images never mix with new ones. */
  async resetCapture(id: string, provider: string): Promise<string> {
    const dir = this.captureDir(id, provider)
    await rm(dir, { recursive: true, force: true })
    await mkdir(dir, { recursive: true })
    return dir
  }

  async saveManifest(id: string, manifest: CaptureManifest): Promise<void> {
    const file = join(this.captureDir(id, manifest.provider), "manifest.json")
    await writeFile(file, JSON.stringify(manifest, null, 2))
  }

  async listCaptures(id: string): Promise<CaptureManifest[]> {
    const dir = join(this.emailDir(id), "captures")
    if (!existsSync(dir)) return []
    const out: CaptureManifest[] = []
    for (const provider of await readdir(dir)) {
      const file = join(dir, provider, "manifest.json")
      if (existsSync(file)) out.push(JSON.parse(await readFile(file, "utf8")) as CaptureManifest)
    }
    return out.sort((a, b) => a.provider.localeCompare(b.provider))
  }

  /** Resolve an email by full id, id prefix, or exact name. */
  async resolve(ref: string): Promise<EmailMeta> {
    const all = await this.listEmails()
    const hits = all.filter((m) => m.id === ref || m.id.startsWith(ref) || m.name === ref)
    if (hits.length === 1) return hits[0]
    if (hits.length === 0) throw new Error(`No stored email matches "${ref}". Run "email-crossbrowser-preview list".`)
    throw new Error(`"${ref}" matches ${hits.length} emails; use a longer id.`)
  }
}

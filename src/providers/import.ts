/**
 * Import screenshots downloaded by hand from a preview service's web app
 * (EmailQA free tier, a Testi@ pass, Litmus…).  STATUS: stable.
 *
 * Point it at a folder of images. Each file becomes one shot; its name is the
 * client ("outlook-2019-windows-dark.png"). A name containing "dark" or "_dm"
 * is filed as a dark-mode shot. The provider id is the service's name, so
 * imports from different services sit side by side in the gallery.
 */

import { copyFile, readdir } from "node:fs/promises"
import { extname, join } from "node:path"
import type { CaptureContext, CaptureResult, ClientInfo, Provider, Shot } from "../types.ts"
import { slug, themeFromName } from "../util.ts"

const IMAGE = /\.(png|jpe?g|webp|gif)$/i

export class ImportProvider implements Provider {
  id: string
  label: string
  status = "stable" as const
  paid = false
  private dir: string

  constructor(service: string, dir: string) {
    this.id = slug(service)
    this.label = `${service} (imported)`
    this.dir = dir
  }

  async listClients(): Promise<ClientInfo[]> {
    return []
  }

  async capture(_req: unknown, ctx: CaptureContext): Promise<CaptureResult> {
    const files = (await readdir(this.dir)).filter((f) => IMAGE.test(f)).sort()
    if (!files.length) throw new Error(`No images in ${this.dir}`)
    const shots: Shot[] = []
    for (const f of files) {
      const stem = f.slice(0, -extname(f).length)
      const id = slug(stem)
      const image = `${id}${extname(f).toLowerCase()}`
      await copyFile(join(this.dir, f), join(ctx.outDir, image))
      shots.push({
        clientId: id,
        clientName: stem.replace(/[-_]+/g, " "),
        theme: themeFromName(stem),
        fidelity: "real-client",
        status: "ok",
        image,
      })
    }
    ctx.log(`  imported ${shots.length} screenshots from ${this.dir}`)
    return { shots, notes: [`imported from ${this.dir}`] }
  }
}

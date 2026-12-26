/**
 * Gallery server. Plain node:http, no framework.
 *
 *   GET /                                    the gallery app (ui/index.html)
 *   GET /api/emails                          EmailMeta[]
 *   GET /api/emails/:id                      { meta, captures }
 *   GET /api/emails/:id/html                 the email HTML (served sandboxed: CSP blocks scripts)
 *   GET /shots/:id/:provider/:file           a screenshot
 *
 * Binds to 127.0.0.1 by default. From another machine use an SSH tunnel:
 *   ssh -L 4477:localhost:4477 <host>
 */

import { createReadStream, existsSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { createServer, type ServerResponse } from "node:http"
import { basename, extname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { Store } from "./store.ts"

const UI = join(fileURLToPath(new URL(".", import.meta.url)), "..", "ui", "index.html")

const TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
}

function json(res: ServerResponse, body: unknown, status = 200) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" })
  res.end(JSON.stringify(body))
}

export async function serve(store: Store, opts: { port: number; host: string }): Promise<void> {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://x")
      const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent)

      if (parts.length === 0) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" })
        res.end(await readFile(UI, "utf8"))
        return
      }

      if (parts[0] === "api" && parts[1] === "emails") {
        if (parts.length === 2) return json(res, await store.listEmails())
        const id = parts[2]
        const meta = await store.getEmail(id)
        if (!meta) return json(res, { error: "not found" }, 404)
        if (parts[3] === "html") {
          res.writeHead(200, {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": "script-src 'none'; object-src 'none'",
            "cache-control": "no-store",
          })
          res.end(await store.getHtml(id))
          return
        }
        return json(res, { meta, captures: await store.listCaptures(id) })
      }

      if (parts[0] === "shots" && parts.length === 4) {
        const [, id, provider, file] = parts
        const safe = basename(file)
        const path = join(store.captureDir(id, provider), safe)
        const type = TYPES[extname(safe).toLowerCase()]
        if (!type || safe !== file || !existsSync(path)) return json(res, { error: "not found" }, 404)
        res.writeHead(200, { "content-type": type, "cache-control": "max-age=60" })
        createReadStream(path).pipe(res)
        return
      }

      json(res, { error: "not found" }, 404)
    } catch (e) {
      json(res, { error: String(e) }, 400)
    }
  })

  await new Promise<void>((resolve) => server.listen(opts.port, opts.host, resolve))
  console.log(`email-crossbrowser-preview gallery: http://${opts.host}:${opts.port}/  (store: ${store.root})`)
}

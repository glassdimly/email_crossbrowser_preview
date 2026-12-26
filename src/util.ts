/** Small helpers shared by providers: secrets, HTTP with retries, downloads, polling. */

import { execFileSync } from "node:child_process"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import type { Theme } from "./types.ts"

/**
 * Read an API key from an env var, falling back to the desktop keyring
 * (`secret-tool lookup service email-review key <name>`). Never logs the value.
 */
export function getSecret(envVar: string, keyringKey: string): string {
  const fromEnv = process.env[envVar]
  if (fromEnv) return fromEnv
  try {
    const v = execFileSync("secret-tool", ["lookup", "service", "email-review", "key", keyringKey], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim()
    if (v) return v
  } catch {
    // secret-tool missing or no entry; fall through
  }
  throw new Error(
    `No API key. Set ${envVar}, or store it in the keyring:\n` +
      `  secret-tool store --label="email-review ${keyringKey}" service email-review key ${keyringKey}`,
  )
}

export class HttpError extends Error {
  readonly status: number
  readonly body: string
  constructor(status: number, body: string, url: string) {
    super(`HTTP ${status} from ${url}: ${body.slice(0, 500)}`)
    this.status = status
    this.body = body
  }
}

/** fetch + JSON with retry on 429/503 (honours Retry-After). */
export async function requestJson<T>(url: string, init: RequestInit = {}, attempts = 4): Promise<T> {
  for (let i = 1; ; i++) {
    const res = await fetch(url, init)
    if ((res.status === 429 || res.status === 503) && i < attempts) {
      const wait = Number(res.headers.get("retry-after")) || 2 ** i
      await sleep(wait * 1000)
      continue
    }
    const text = await res.text()
    if (!res.ok) throw new HttpError(res.status, text, url)
    return (text ? JSON.parse(text) : {}) as T
  }
}

export async function download(url: string, dir: string, baseName: string): Promise<string> {
  const res = await fetch(url)
  if (!res.ok) throw new HttpError(res.status, await res.text(), url)
  const type = res.headers.get("content-type") ?? ""
  const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : type.includes("gif") ? "gif" : "jpg"
  const file = `${baseName}.${ext}`
  await writeFile(join(dir, file), Buffer.from(await res.arrayBuffer()))
  return file
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Poll until done() is true or the timeout passes. Backs off from 3s to 15s. */
export async function poll<T>(
  fn: () => Promise<T>,
  done: (v: T) => boolean,
  opts: { timeoutMs: number; log?: (m: string) => void; label?: string },
): Promise<T> {
  const start = Date.now()
  let delay = 3000
  for (;;) {
    const v = await fn()
    if (done(v)) return v
    if (Date.now() - start > opts.timeoutMs) {
      throw new Error(`${opts.label ?? "poll"}: timed out after ${Math.round(opts.timeoutMs / 1000)}s`)
    }
    await sleep(delay)
    delay = Math.min(delay * 1.5, 15000)
  }
}

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "client"
}

/** Guess a theme from a client id or display name ("..._dm", "Dark Mode", "dark"). */
export function themeFromName(...names: string[]): Theme {
  return names.some((n) => /dark|(^|[_-])dm($|[_-])/i.test(n)) ? "dark" : "light"
}

/** Walk any JSON value and collect http(s) URLs that look like images, with the key they were under. */
export function findImageUrls(value: unknown, path = ""): Array<{ key: string; url: string }> {
  const out: Array<{ key: string; url: string }> = []
  if (typeof value === "string") {
    if (/^https?:\/\//.test(value) && /\.(png|jpe?g|webp|gif)(\?|$)|screenshot|image/i.test(value)) {
      out.push({ key: path, url: value })
    }
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => out.push(...findImageUrls(v, `${path}[${i}]`)))
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) out.push(...findImageUrls(v, path ? `${path}.${k}` : k))
  }
  return out
}

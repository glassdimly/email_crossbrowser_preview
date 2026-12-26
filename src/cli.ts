#!/usr/bin/env node
/**
 * email-crossbrowser-preview CLI
 *
 *   email-crossbrowser-preview add <file.html> --subject "..." [--name n] [--source s]
 *   email-crossbrowser-preview list
 *   email-crossbrowser-preview clients <provider>
 *   email-crossbrowser-preview capture <email> --provider local|mailgun-inspect|migma [--clients a,b] [--yes]
 *   email-crossbrowser-preview import <email> --service emailqa --dir <folder>
 *   email-crossbrowser-preview serve [--port 4477] [--host 127.0.0.1]
 *   email-crossbrowser-preview simulate <file.html|email> [--subject s] [--clients a,b]   (EXPERIMENTAL)
 *   email-crossbrowser-preview tactics
 *
 * Global: --store <dir> (default: $EMAIL_REVIEW_STORE or ./.email-review)
 */

import { readFile } from "node:fs/promises"
import { parseArgs } from "node:util"
import { capture, getProvider, ImportProvider, Store } from "./index.ts"
import { serve } from "./server.ts"
import { SIM_WARNING, summarize, type SimFindings } from "./providers/simulated.ts"
import { TACTICS } from "./simulate/tactics.ts"
import { existsSync } from "node:fs"
import { join } from "node:path"

const { values: o, positionals: args } = parseArgs({
  allowPositionals: true,
  options: {
    store: { type: "string" },
    subject: { type: "string" },
    name: { type: "string" },
    source: { type: "string" },
    provider: { type: "string" },
    service: { type: "string" },
    dir: { type: "string" },
    clients: { type: "string" },
    yes: { type: "boolean", default: false },
    port: { type: "string", default: "4477" },
    host: { type: "string", default: "127.0.0.1" },
    help: { type: "boolean", short: "h", default: false },
  },
})

const store = new Store(o.store ?? process.env.EMAIL_REVIEW_STORE ?? ".email-review")
const log = (m: string) => console.error(m)
const [cmd, ...rest] = args

function usage(): never {
  console.log(`email-crossbrowser-preview: review HTML emails across clients before sending

  add <file.html> --subject "..." [--name n] [--source s]   store an email
  list                                                        stored emails
  clients <provider>                                          a provider's client IDs
  capture <email> --provider <id> [--clients a,b] [--yes]     take screenshots
  import <email> --service <name> --dir <folder>             add hand-downloaded screenshots
  serve [--port 4477] [--host 127.0.0.1]                      open the gallery
  simulate <file.html|email> [--subject s] [--clients a,b]    EXPERIMENTAL: replay known client
                                                              tactics + contrast report (free)
  tactics                                                     the client tactics, with dates seen

  providers: local (free), simulated (free, EXPERIMENTAL), mailgun-inspect (WIP, paid), migma (WIP, credits)
  --store <dir>  default $EMAIL_REVIEW_STORE or ./.email-review`)
  process.exit(0)
}

const BANNER = `\n${"!".repeat(78)}\n${SIM_WARNING.replace(/(.{1,76})(\s|$)/g, "! $1\n")}${"!".repeat(78)}\n`

async function main() {
  if (o.help || !cmd) usage()

  switch (cmd) {
    case "add": {
      const file = rest[0]
      if (!file || !o.subject) throw new Error("usage: add <file.html> --subject \"...\"")
      const html = await readFile(file, "utf8")
      const meta = await store.addEmail(html, { subject: o.subject, name: o.name, source: o.source })
      console.log(meta.id)
      if (meta.bytes > 102 * 1024) log(`warning: ${Math.round(meta.bytes / 1024)} KB — Gmail clips messages over 102 KB`)
      break
    }

    case "list": {
      for (const m of await store.listEmails()) {
        const caps = await store.listCaptures(m.id)
        const summary = caps.map((c) => `${c.provider}:${c.shots.filter((s) => s.status === "ok").length}`).join(" ")
        console.log(`${m.id}  ${m.name.padEnd(40)}  ${(m.bytes / 1024).toFixed(1)} KB  ${summary}`)
      }
      break
    }

    case "clients": {
      const p = getProvider(rest[0] ?? o.provider ?? "local")
      for (const c of await p.listClients()) console.log(`${c.id.padEnd(36)} ${c.theme === "dark" ? "dark " : "     "} ${c.name}${c.platform ? `  [${c.platform}]` : ""}`)
      break
    }

    case "capture": {
      if (!rest[0] || !o.provider) throw new Error("usage: capture <email> --provider <id>")
      const meta = await store.resolve(rest[0])
      const p = getProvider(o.provider)
      const clients = o.clients?.split(",").map((s) => s.trim()).filter(Boolean)
      if (p.status === "wip") log(`note: ${p.label} adapter is WIP (written from docs, not yet proven against the live API)`)
      if (p.paid && !o.yes) {
        const n = clients?.length ? `${clients.length} clients` : "the provider's default client set"
        throw new Error(`${p.label} costs previews/credits (${n}). Re-run with --yes to spend them.`)
      }
      if (p.id === "simulated") log(BANNER)
      log(`capturing ${meta.name} (${meta.id}) with ${p.label}…`)
      const m = await capture(store, meta.id, p, { clients, log })
      const ok = m.shots.filter((s) => s.status === "ok").length
      console.log(`${ok}/${m.shots.length} screenshots saved`)
      for (const s of m.shots.filter((s) => s.status === "failed")) log(`  failed ${s.clientId}: ${s.error}`)
      for (const n of m.notes ?? []) if (n.length < 300) log(`  note: ${n}`)
      break
    }

    case "import": {
      if (!rest[0] || !o.service || !o.dir) throw new Error("usage: import <email> --service <name> --dir <folder>")
      const meta = await store.resolve(rest[0])
      const m = await capture(store, meta.id, new ImportProvider(o.service, o.dir), { log })
      console.log(`${m.shots.length} screenshots imported as "${m.provider}"`)
      break
    }

    case "simulate": {
      const target = rest[0]
      if (!target) throw new Error("usage: simulate <file.html|email id> [--subject s]")
      log(BANNER)
      const meta = existsSync(target)
        ? await store.addEmail(await readFile(target, "utf8"), { subject: o.subject ?? "simulation", name: o.name, source: o.source ?? "simulate" })
        : await store.resolve(target)
      const clients = o.clients?.split(",").map((s) => s.trim()).filter(Boolean)
      const m = await capture(store, meta.id, getProvider("simulated"), { clients, log })
      const dir = join(store.root, "emails", meta.id, "captures", "simulated")
      const { findings } = JSON.parse(await readFile(join(dir, "findings.json"), "utf8")) as { findings: SimFindings[] }
      console.log(`email ${meta.id}: ${m.shots.filter((s) => s.status === "ok").length}/${m.shots.length} simulated profiles`)
      for (const l of summarize(findings, 3)) console.log(l)
      for (const s of m.shots.filter((s) => s.status === "failed")) console.log(`FAILED ${s.clientId}: ${s.error}`)
      console.log(`screenshots + findings.json: ${dir}`)
      console.log("Reminder: simulated only. Confirm with a real-client capture before sending.")
      break
    }

    case "tactics": {
      for (const t of TACTICS) {
        console.log(`${t.id.padEnd(28)} sim:${t.sim.padEnd(12)} ${t.name}`)
        for (const s of t.seen) console.log(`${"".padEnd(30)}${s.date}  ${s.client}${s.mode ? ` (${s.mode})` : ""}`)
      }
      console.log("\nSightings are dated; clients change. Details: docs/tactics.md")
      break
    }

    case "serve": {
      await serve(store, { port: Number(o.port), host: o.host })
      break
    }

    default:
      usage()
  }
}

main().catch((e) => {
  console.error(`error: ${e instanceof Error ? e.message : e}`)
  process.exit(1)
})

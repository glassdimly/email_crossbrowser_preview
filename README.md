# email_crossbrowser_preview

Review HTML emails across email clients before they go out: real-client
screenshots from preview services, free local browser-engine captures, and a
gallery to compare them side by side, in light and dark mode.

What is new about this module is that I've attempted to document what I've learned sending ships what we learned sending real
newsletters, written for people and for AI coding agents. I've taken all the cross-browser issues I encountered and attempted to simulate them, that way, with no subscription to a cross-browser service, you can fix the majority of your own edge cases. You can see this repo as a set of best practices, with tests and guardrails. Bear in mind, all of this is highly experimental, and your mileage may vary. That's why there are integrations with real cross-browser testing libraries. This library is a collection of learnings rather than hard rules. And, if you find a bug, or an undocumented cross-browser issue, please contribute back. 

Start at [AGENTS.md](AGENTS.md):

- [docs/client-fixes.md](docs/client-fixes.md): what Gmail, Outlook (Word,
  .com, Mac), Yahoo and Apple Mail did to our HTML, and what worked.
- [docs/building-emails.md](docs/building-emails.md): template rules that
  hold up (fluid-hybrid layout, Outlook ghost tables, buttons, dark mode).
- [docs/tactics.md](docs/tactics.md): every client behaviour seen, with the
  date and the evidence. The simulator is built from this list.

![Simulated clients in the Easy SES Newsletter admin: one screenshot per simulated client, light and dark; the ones outlined in red have hard-to-read text](docs/images/email-previews.png)

*The simulated clients, as shown on a Drupal mailing's Client previews page. Red outlines mark shots where text became hard to read.*

## Why

A browser cannot show you what Outlook (Word's renderer), the Gmail apps
(CSS stripping, forced dark-mode inversion) or Samsung Email will do to an
email. Only the real clients can. Services that run those clients sell
screenshots; this tool drives them, keeps the screenshots, and lays them out
for review. Every shot is labelled with how far it can be trusted:

| Label | Meaning |
| --- | --- |
| **real client** | Captured in the actual client (a preview service, or screenshots you imported) |
| **browser engine** | Same engine as some clients (WebKit ≈ Apple Mail, Gecko ≈ Thunderbird) but none of their processing |
| **simulated** | Our own imitation (the `simulated` provider, EXPERIMENTAL). Never fully-reliable substitute for a real-client shot |

## Providers

| Provider | Status | Cost | Notes |
| --- | --- | --- | --- |
| `local` | stable | free | Playwright: Chromium (plus WebKit and Firefox if you installed them), desktop 1024px and mobile 390px, light and dark. Never downloads browsers; falls back to `/usr/bin/chromium` (`CHROMIUM_PATH`). |
| `mailgun-inspect` | **WIP** | 1 preview per client; first month free (1,000 previews), then $99/mo + $0.15/preview | Formerly Email on Acid. 100+ real clients. Written from the API reference; response shapes are undocumented, so the first run's raw JSON is saved in the manifest notes.  |
| `migma` | **WIP** | 2 credits per run, any number of devices; free plan has 5 credits/month | 10 default devices incl. Outlook 2016, Gmail iOS/Android, Samsung. Docs and spec disagree on shapes and device IDs; same raw-JSON safeguard. Dark mode undocumented. |
| `simulated` | **EXPERIMENTAL (beta)** | free | Chromium with the client *tactics* we have seen applied, plus a text-contrast report. For agents' inner loop only. See below. |
| `import` | stable | — | Screenshots you downloaded by hand (EmailQA free tier, a Testi@ pass). File name = client name; `dark` or `_dm` in the name marks a dark-mode shot. |

Paid providers refuse to run without `--yes`.

### API keys

From an env var, or the keyring (never pasted into config):

```sh
secret-tool store --label="email-review mailgun" service email-review key mailgun   # or MAILGUN_API_KEY
secret-tool store --label="email-review migma"   service email-review key migma     # or MIGMA_API_KEY
# MAILGUN_REGION=eu for the EU endpoint
```

## Use

```sh
npm install
alias email-crossbrowser-preview="node --no-warnings=ExperimentalWarning $PWD/src/cli.ts"

email-crossbrowser-preview add email.html --subject "Hello" --name "welcome v3"   # prints an id
email-crossbrowser-preview capture <id> --provider local
email-crossbrowser-preview clients mailgun-inspect                                 # pick client ids to save previews
email-crossbrowser-preview capture <id> --provider mailgun-inspect --clients a,b --yes
email-crossbrowser-preview import <id> --service emailqa --dir ~/Downloads/emailqa-run
email-crossbrowser-preview serve                                                   # http://127.0.0.1:4477
```

The store defaults to `./.email-review` (`--store` or `EMAIL_REVIEW_STORE`).
An email's id is a hash of subject + HTML, so re-adding an unchanged email
reuses its screenshots instead of paying again.


## Use from Drupal

The [Easy SES Newsletter](https://www.drupal.org/project/easy_ses_newsletter)
module uses this tool when it's installed: each mailing gets a **Client
previews** page that captures the free providers (`local`, `simulated`) in
the background and shows the screenshots with the simulator's verdicts. Point
the site at the tool in `settings.php`:

```php
$settings['easy_ses_newsletter']['crossbrowser_preview'] = [
  'command' => ['/usr/bin/node', '/path/to/email_crossbrowser_preview/src/cli.ts'],
  // Optional: share the store with `serve` to see the same shots in the gallery.
  'store' => '/path/to/email_crossbrowser_preview/.email-review',
];
```

The web server's user must be able to run Node 22.18+ and Chromium.

## Simulated clients (EXPERIMENTAL, beta)

> [!WARNING]
> **This is not a test that an email works.** It replays a short list of things real clients were
> *seen* doing (each dated, see [docs/tactics.md](docs/tactics.md)), in Chromium. Clients change
> without notice, the recolouring amounts are guesses, and everything we never observed is not
> simulated. A clean result does **not** mean the email looks right anywhere. Always finish with a
> real-client capture (`mailgun-inspect`, `migma`) before sending.

**What it is for:** cutting down paid rounds. An agent editing a template can run the simulator
after every change (free, about a minute, text output, no screenshots to read) and fix the
problems we already know about, then spend one paid real-client run at the end instead of several.

```sh
email-crossbrowser-preview simulate email.html --subject "Draft"       # or a stored email id
email-crossbrowser-preview tactics                                     # what is simulated, with dates seen
```

Output, one line per profile, then the worst text blocks:

```
CHECK outlookcom-dark   86 text blocks, 83 worse than design and under 3:1, 0 invisible  [recoloured 412 text colours]
        1.05:1  ink #e0eaf5 on #f1e3c2  y=2674  "Later in the decade, I moved to a less literal book theme."
ok    yahoo-dark        86 text blocks, 0 worse than design and under 3:1, 0 invisible
```

- `CHECK` = text that ends up under 3:1 *and* 25% worse than in the untouched design. `invisible`
  = text with no ink at all (e.g. shadow ink in a client that draws no shadows).
- Screenshots and `findings.json` are saved like any capture; the gallery shows them in a separate,
  warning-framed section.
- Profiles are named "Gmail Android-like" etc. They are bundles of tactics, not the clients.

The agent loop:

1. Edit the template, render the email to HTML.
2. `email-crossbrowser-preview simulate email.html`. Fix every `CHECK`. Glance at a screenshot only when needed.
3. Repeat until clean.
4. One real-client capture of the clients that matter. Anything the real shots show that the
   simulator missed: add it to `src/simulate/tactics.ts` with the client and date, simulate it if
   possible, run `npm run docs`, and add a row to the calibration record in docs/tactics.md.

## Gallery

- Email list → one email's screenshots, grouped by provider, filterable by
  provider and light/dark.
- Click a shot: full screenshot (fit or 100%), **compare** with any other shot
  side by side, or the **live HTML** at 375/600/1024px. ← → step through
  shots, Esc closes.

## Trap corpus

`fixtures/traps/` holds small emails that each break in a known way (dark-mode
inversion, Outlook ignoring `max-width`, style blocks stripped, CSS background
images, padded link buttons, web fonts, flexbox). `expectations.json` says
which client families should break. Plan: capture them on real clients once,
then score any local simulation against those real shots before trusting it.

```sh
scripts/add-traps.sh --capture-local
```

## Library

```ts
import { Store, capture, getProvider } from "email-crossbrowser-preview"
const store = new Store(".email-review")
const meta = await store.addEmail(html, { subject: "Hi" })
await capture(store, meta.id, getProvider("local"))
```

Add a provider by implementing `Provider` in `src/types.ts`
(`listClients`, `capture`) and registering it in `src/index.ts`.

## Status

0.1.0. The local, import and gallery parts are tested. The simulated provider is experimental
(calibrated 2026-11-14 on four emails; see the calibration record in docs/tactics.md).
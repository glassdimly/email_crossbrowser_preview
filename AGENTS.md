# email_crossbrowser_preview: instructions for AI coding agents

You are helping someone make an HTML email look right in the email clients
their readers use. This tool takes screenshots of an email in browser
engines, in simulated clients, and (paid) in real clients, and lays them out
in a gallery. Read this before running a capture or changing a template.

## What to read

| You are… | Read |
| --- | --- |
| Fixing an email that looks wrong somewhere | [docs/client-fixes.md](docs/client-fixes.md): what each client did to our HTML and what worked |
| Building or restructuring a template | [docs/building-emails.md](docs/building-emails.md): fluid-hybrid layout, tables, Outlook ghost tables, buttons, images, anti-patterns |
| Checking whether a client does X, and since when | [docs/tactics.md](docs/tactics.md): every behaviour seen, by tactic, with clients, dates and evidence (generated from `src/simulate/tactics.ts`) |
| Using the CLI, providers, gallery | [README.md](README.md) |

Treat the fixes as **suggestions with dates**, not rules. Each was true when
it was seen; clients change without notice. Prefer the fix that degrades
gracefully, and confirm with real-client screenshots.

## Hard rules

1. **Paid providers cost money per preview.** `mailgun-inspect` and `migma`
   refuse to run without `--yes`. Never pass `--yes` without the person's
   go-ahead for that run, and name the clients (`--clients a,b`) rather than
   taking a provider's whole default set.
2. **A clean `simulate` result is not proof.** The simulator replays only
   the tactics in `docs/tactics.md`. Say "the simulator found no known
   problems", never "it works in Gmail".
3. **API keys never pass through you.** They come from the keyring
   (`secret-tool lookup service email-review key mailgun|migma`) or the
   environment (`MAILGUN_API_KEY`, `MIGMA_API_KEY`). Don't print them, log
   them, or ask the person to paste them.
4. **Don't feed it real recipients' data.** Render the email for a sample
   reader. Personalised links (unsubscribe, preferences) should be
   placeholders: the store keeps the HTML, and paid providers receive it.
5. **Never launch a browser window.** Captures are headless. The gallery is
   a local web server (`serve`, 127.0.0.1:4477); give the person the URL.

## The loop

1. Render the email to an HTML file.
2. `email-crossbrowser-preview simulate email.html --subject "Draft"`
   (free, about a minute, text output). Fix every `CHECK` line, using
   docs/client-fixes.md. Look at a screenshot only when the text isn't
   enough.
3. Repeat until clean. Check light mode after every dark-mode fix: fixes
   for one mode broke the other more than once.
4. Ask, then do one real-client run of the clients that matter:
   `email-crossbrowser-preview capture <id> --provider mailgun-inspect --clients … --yes`.
5. If the real shots show something the simulator missed, record it:
   add a tactic to `src/simulate/tactics.ts` (what the client did, which
   client, the date, how it was seen, what worked), simulate it if possible,
   run `npm run docs`, and add a row to the calibration record at the end of
   docs/tactics.md. That is how the next person's fix list grows.

## Commands

```sh
npm install                       # playwright-core only; never downloads browsers
npm run typecheck
alias ecp="node --no-warnings=ExperimentalWarning $PWD/src/cli.ts"
ecp simulate email.html --subject "Draft"
ecp add email.html --subject "Draft"         # prints the id (hash of subject + HTML)
ecp capture <id> --provider local            # Chromium (+ WebKit/Firefox if installed)
ecp tactics                                  # the tactic list, with dates
ecp serve                                    # gallery on http://127.0.0.1:4477
```

Chromium: `CHROMIUM_PATH`, else `/usr/bin/chromium`. The store defaults to
`./.email-review` (`--store`, `EMAIL_REVIEW_STORE`).

## Where things are

| Area | Code |
| --- | --- |
| CLI | `src/cli.ts` |
| Store (content-hash ids, manifests) | `src/store.ts`, `src/types.ts` |
| Providers | `src/providers/` (`local`, `simulated`, `mailgun-inspect`, `migma`, `import`) |
| Simulator: profiles, engine, tactic list | `src/simulate/` |
| Gallery | `src/server.ts`, `ui/index.html` |
| Probe emails used to learn clients | `scripts/probes.ts`, `fixtures/probes/` |
| Small emails that break in known ways | `fixtures/traps/` |

## Using it from another app (optional)

The tool doesn't depend on any CMS or framework. Anything that can write an
HTML file and run a command can drive it: a build script, a CI job, a
newsletter system in any language. The pattern:

1. Render the email for a sample reader to a file (placeholder links, no
   real recipient data).
2. Run `add <file> --subject …`, then `capture <id> --provider local`
   and/or `simulate <id>`. Simulate takes about a minute, so run it in the
   background if a web request starts it.
3. Read the results from the store:
   `emails/<id>/captures/<provider>/manifest.json` (shots) and
   `captures/simulated/findings.json` (verdicts). The id is the first 12
   hex characters of sha256(subject + "\0" + html), so the host can compute
   it without parsing output.

Keep the `add`/`capture`/`simulate` arguments and that store layout stable:
integrations depend on them.

**Only if you are working in Drupal:** the Easy SES Newsletter module
(drupal.org/project/easy_ses_newsletter) is one such integration. A
mailing's **Client previews** page runs the free providers in the
background and shows the screenshots; it is configured in `settings.php`
(`$settings['easy_ses_newsletter']['crossbrowser_preview']`). Skip this
paragraph otherwise.

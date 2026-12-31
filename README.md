# LinuxForge (v0.18.0)

A Linux command-line practice course that runs entirely in the browser: no backend, accounts or
secrets. The terminal is a **simulation**, not a real Linux system: nothing you type touches your
computer or any network. Independent project, not affiliated with Red Hat.

## What works

- 67 lessons (phases 00–14) with tasks and quizzes, and 3 missions. Progress is saved in the browser.
- A dashboard (continue learning, progress, daily challenge, badges) and a roadmap with level and
  career-track filters. A locked phase is advice only: it can still be opened.
- A command library, a glossary and search (`Ctrl+K`). Every page has its own `#/` address.
- A terminal with tabs, full screen, resizing, copy, suggestions and highlighting.
- Dark and light themes.
- A simulated shell with a virtual filesystem, users, groups and permissions.
- Every command has a manual page: try `man grep`, `help` or `apropos link`.

## Shell syntax

Supported: quotes and `\`, `$VAR`, `${VAR}`, `$?`, `$PWD`, `$OLDPWD`, `$( )`, `~`, `*` and `?`, `|`,
`;`, `&&`, `||`, `<`, `>`, `>>`, `2>`, `2>>`, `2>&1`, `&>`, `/dev/null` and `cd -`.

`grep` supports `-i -v -n -c -r -R -E`, with GNU basic and extended patterns.

## Limits

- Not supported: background jobs (`&`), here-documents, subshells `( )`, backticks, `$(( ))`, shell
  scripts, `if` and loops, and `grep` options other than those above.
- Wildcards are matched in the last part of a path only.
- One login user. `sudo` asks for no password and only checks membership of `wheel`. No `su`, ACLs
  or capabilities.
- Command output, system services, packages and networking are simplified models.
- Times are shown in UTC.
- Terminal tabs other than the first are not kept after a reload.
- Badges are not certificates, and study times are estimates.
- The page loads two fonts from Google Fonts. This is its only third-party request.

## Develop

Needs Node.js 22.

```sh
npm ci
npm run dev          # local development server
npm run check        # lint, formatting, unit tests and build
npm run test:e2e     # browser tests at desktop and 380px widths
```

The browser tests need Chromium once: `npx playwright install chromium`.

| Path            | Contents                                               |
| --------------- | ------------------------------------------------------ |
| `src/core/`     | Parser, expansion, shell, filesystem, permissions      |
| `src/commands/` | Command handlers and the registry                      |
| `src/app/`      | Pages, components, routing, progress and search        |
| `src/docs.ts`   | Syntax, options, examples and safety class per command |
| `src/phase*.ts` | Lessons; each `check(state)` decides if a task is done |

To add a command, write its handler in `src/commands/` and describe it in `src/docs.ts`. Tests fail
if either is missing or an example does not run.

## Deploy

In the repository, set **Settings → Pages → Source** to **GitHub Actions**, then push to `main`.
The workflow runs all checks and publishes only if they pass.

## Planned

Missing commands in phases 00–14 (aliases, jobs, `less`, ACL tools), deeper lessons, phases 15
onwards, scripting, labs, export and import, and a licence.

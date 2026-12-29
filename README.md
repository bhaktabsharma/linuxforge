# LinuxForge (v0.1)

Independent, frontend-only Linux practice app. Not affiliated with Red Hat. The terminal is a simulation, not a real Linux system.

Run: `npm ci`, `npm run dev`. Check: `npm test`, `npm run build`.
Deploy: push to `main`, then set Settings > Pages > Source to GitHub Actions.

Works: 67 lessons (Phases 00–14) with quizzes, 3 missions, saved progress, `help` lists commands, pipes and redirects.
Limits: one user, simplified sudo (no password or sudoers); no su; no ACLs or capabilities yet; no `2>&1`, `&`, `$( )` or `${VAR}`; wildcards only in the last path segment; `grep` matches plain text.
Pending: curriculum awk, vim modes, phases 15–25, aliases and jobs, lesson locking, interactive diagrams, roadmap, users/processes/services/network engines, labs, visualizers, export/import, license.

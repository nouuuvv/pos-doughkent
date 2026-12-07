<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Conventions

UI work follows [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md): semantic tokens only (no legacy Material-3 names in new code), `src/components/ui` primitives, `lucide-react` for new icons, files under ~250 lines.

# Definition of done

Every task must run `npm run verify` (`lint` + `tsc` + unit tests + `e2e` walk-in + `snapshot:compare`) and paste its output. If any step cannot run or fails, report **NOT VERIFIED** and state why.

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Read [AGENTS.md](AGENTS.md) for the source map and change rules. It is also published as the docs site's contributor guide.

## Project rules

@.ai/rules.md

How these rules apply here:
- The TypeScript rules also cover the TS template strings in `project.ts` and `resource.ts`, because they become users' strict-mode code.
- Zod is not a dependency, so don't add it. Narrow `unknown` with type guards, like `isFramework` in `project.ts`.
- TypeScript stays on `~6.0` (men-pack and templates) until `typescript-eslint` supports newer versions.
- Inquirer 14 has no `list` prompt; use `select`. Type-checking won't catch a wrong prompt type, so test the wizard in a real terminal.
- Existing exports rely on inferred return types. Add explicit return types to code you write or touch; lint doesn't check this.
- `npx tsc --noEmit` checks only `src/`. Tests are `node:test` `.mjs` files in `tests/` that import `dist/`. For template changes, also install, lint, test and build the affected generated stacks.

## Commands

Node 22.13+, ESM, TypeScript compiled into `dist/` (never edit `dist/`).

```sh
npx tsc --noEmit
npm run lint
npm test              # runs build + docs:build, then node --test tests/*.test.mjs
npm run build
npm audit --audit-level=moderate && npm pack --dry-run
```

Tests use `dist/`, so build before running a single test:

```sh
npm run build && node --test --test-name-pattern "dry-run" tests/cli.test.mjs
```

`tests/docs-site.test.mjs` also needs `npm run docs:build`. To try the CLI: `node dist/cli/index.js init demo --yes --output-dir <tmp>`.

## Architecture

- **Templates are strings** in `src/cli/project.ts`: `generatedFiles` returns `Record<path, contents>`, switched on framework × database × language. Writes use `flag: "wx"` and roll back on failure.
- **`generate` reads the stack from the `menPack` field** in the generated `package.json` (`src/cli/resource.ts`).
- **Marker registration:** `// men-pack:resource-imports`, `// men-pack:resource-routes` (Express/Fastify `src/app.*`) and `/* men-pack:modules */` (Nest `src/app.module.*`) must each appear exactly once. Keep `project.ts` templates and `resource.ts` in sync.
- **Errors:** handlers in `src/cli/commands/` throw, and `src/cli/index.ts` prints the error (JSON on stderr with `--json`) and exits with code 1. `--json` output follows `docs/schemas/cli-result.schema.json`.
- **API docs:** `src/cli/docs.ts` emits a dependency-free `api-docs` module (TS, CommonJS, or ESM) that builds OpenAPI from live routes; `docs-ui.ts` holds the page. The page assets are embedded in template literals, so they must not contain backticks, backslashes, or `${`. `resource.ts` adds route docs only when the project has `src/api-docs.*`.
- **Stack lists** (`frameworks`/`databases`/`languages` in `project.ts`) drive the test matrix. `project.test.mjs` only syntax-checks generated code and never installs it.

## Docs and release

- `scripts/build-docs.mjs` has a hard-coded page list. Register new `docs/*.md` pages there. The output goes to `site/` (gitignored).
- CI tests on Node 22 and 24. A `vX.Y.Z` tag publishes to npm only if it matches the `package.json` version. Pushes to `main` deploy the docs to GitHub Pages.

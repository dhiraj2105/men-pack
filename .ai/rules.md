# Project Rules

## Core Principles

- **Keep `CLAUDE.md` concise:** Maintain short, high-signal rules with zero bloat.
- **No generic/boilerplate code:** Write tailored, production-ready, scalable implementations specific to this codebase.
- **Minimal footprint:** Avoid unnecessary files, abstractions, or extra lines of code. Keep responses and diffs concise to conserve tokens.
- **Test everything:** Write and run unit/integration tests for every change; verify all tests pass before finishing.

## TypeScript Standards

- **Zero `any`:** Never use explicit or implicit `any`. Use `unknown` with type guards or schema validation (e.g., Zod).
- **No type-bypass hacks:** Never use `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, or double assertions (`as unknown as T`).
- **Explicit contracts:** Define explicit function return types and strict interfaces/types for API payloads, events, and utilities.
- **Verify types:** Run `tsc --noEmit` before completing any task and resolve all compiler errors.

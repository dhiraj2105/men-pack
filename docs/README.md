# men-pack documentation

men-pack is a command-line tool that creates a ready-to-run Node.js API. You choose a framework (Express, Fastify or NestJS), a database (MongoDB, PostgreSQL or SQLite) and a language (TypeScript or JavaScript). men-pack writes a project that connects to the database, applies security defaults, includes tests and serves live API docs, so you can start on your own endpoints right away.

Read these guides on the [documentation website](https://dhiraj2105.github.io/men-pack/), where they are searchable and every command has a copy button.

## What you get

A generated project includes:

- An app in your chosen framework with a `/health` endpoint
- A database connection that is checked before the server starts, and a clean shutdown
- Helmet security headers, a CORS allowlist, rate limiting and a JSON body-size limit
- Live, interactive API docs at `/docs` and an OpenAPI 3.1 description at `/openapi.json`
- Tests, ESLint, a TypeScript build where relevant, `.env.example` and Docker Compose for MongoDB or PostgreSQL

The code is plain framework code that you own. men-pack is not a runtime dependency of the API it creates.

## Three commands

```sh
npx men-pack init my-api            # create a project
npx men-pack generate users         # add GET and POST /api/users with tests
npx men-pack docs                   # add live API docs to an existing project
```

## Guides

**Start here**

- [Getting started](./getting-started.md): create, configure and run your first API.
- [CLI reference](./cli-reference.md): every command, option and alias, with examples.

**Build**

- [Supported stacks](./supported-stacks.md): the 18 framework, database and language combinations, generated files, environment variables and defaults.
- [Resource generation](./resource-generation.md): add endpoints with tests and register them automatically.
- [Interactive API docs](./api-docs.md): live `/docs` and `/openapi.json` for any Express, Fastify or NestJS project.
- [AI agent and RAG usage](./ai-agents.md): prompt-free JSON output for scripts, CI and coding agents.
- [CLI result JSON Schema](./schemas/cli-result.schema.json): the contract for every `--json` result.

**Contribute**

- [CI and npm publishing](./ci-and-publishing.md): checks, release tags and provenance.

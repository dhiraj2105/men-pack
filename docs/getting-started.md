# Getting started

This guide takes you from an empty folder to a running API with live docs in a few minutes. You'll create a project, configure it, start it and try an endpoint in the browser.

## Requirements

- Node.js 22.13 or newer, and npm.
- Docker Compose, only if you choose MongoDB or PostgreSQL. It runs the local database. SQLite needs nothing extra.

## 1. Create a project

Run men-pack with `npx`. Nothing is installed globally:

```sh
npx men-pack init my-api
```

men-pack asks for the framework, database and language. Press Enter to accept the defaults: Express, MongoDB and TypeScript. To skip the questions, pass the choices as flags:

```sh
npx men-pack init my-api --framework fastify --database postgresql --language typescript
```

```text output
Created my-api (fastify + postgresql + typescript).

  cd my-api
  npm install
  cp .env.example .env
  docker compose up -d
  npm run dev
```

The project is created in a new `my-api` folder. men-pack never writes into a folder that already exists.

Prefer a global install? Run `npm install --global men-pack`, then use `men-pack init`.

## 2. Install and configure

```sh
cd my-api
npm install
cp .env.example .env
```

`.env` holds the port, the allowed browser origins and the database connection. The defaults work for local development.

For MongoDB or PostgreSQL, start the local database:

```sh
docker compose up -d
```

## 3. Start the API

```sh
npm run dev
```

The server checks the database connection first, then listens on port 3000. If the database isn't reachable, it stops with an error instead of accepting requests. Check that it's up:

```sh
curl http://localhost:3000/health
```

```json output
{ "status": "ok" }
```

## 4. Try it in the browser

Open <http://localhost:3000/docs>. The page lists every route in your API. Open one, fill in its parameters and select **Send request** to call it. The docs update as you add routes. See [Interactive API docs](./api-docs.md).

## 5. Add your first resource

```sh
npx men-pack generate users
```

```text output
Created resource "users" with endpoint /api/users.
  src/resources/users.routes.ts
  test/users.test.ts
  src/app.ts
```

This adds `GET /api/users` and `POST /api/users`, a test for both and their API docs description, and registers the routes in your app. Run `npm test` to check them. See [Resource generation](./resource-generation.md).

## Next steps

- Connect the generated handlers to your database. They return example data until you do.
- Preview the files a stack would create with `--dry-run`, or create projects from scripts with `--json`. See the [CLI reference](./cli-reference.md).
- Before deploying, set `CORS_ORIGIN` to your real origins and replace the development database credentials. See [Supported stacks](./supported-stacks.md).

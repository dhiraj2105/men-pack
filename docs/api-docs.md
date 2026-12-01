# Interactive API docs

men-pack gives your API live, interactive documentation: a page at `/docs` where you can browse every endpoint and send real requests, plus an OpenAPI 3.1 description at `/openapi.json`. There is nothing to install and nothing to configure. When you add a route, it appears in the docs the next time the server starts (`npm run dev` restarts on save).

The docs come from a single dependency-free file, `src/api-docs.ts` or `.js`, in your project. It reads the routes your framework has already registered, so it adds no work to normal requests: the description is built only when `/openapi.json` is requested, and the page is about 10 KB of HTML, CSS, and JavaScript served by your app. It works offline and with the generated Helmet security headers.

## Get the docs

- **New projects:** every project created with `men-pack init` includes the docs.
- **Projects created with an earlier men-pack:** run `men-pack docs` in the project. men-pack adds the module and a test, and registers the docs in your app.
- **Any other Express, Fastify, or NestJS project:** run `men-pack docs` in the project. men-pack adds the module and prints the two lines to add to your app, because it doesn't edit code it didn't generate.

```sh
men-pack docs
men-pack docs --directory ./services/billing-api
men-pack docs --json
```

| Framework | Supported versions | Register the docs |
| --- | --- | --- |
| Express | 4 and 5 | `mountApiDocs(app)` after your middleware and before any catch-all 404 handler |
| Fastify | 5 | `registerApiDocs(app)` right after creating the instance, before routes and plugins |
| NestJS | 12, on the Express platform | `mountApiDocs(app)` in `main.ts`, after `NestFactory.create()` and before `app.listen()` |

JavaScript projects with `"type": "module"` get an ES module; others get CommonJS. TypeScript projects get a `.ts` file. In ES module projects, import it as `./api-docs.js`.

## Open the docs

Start the server and open <http://localhost:3000/docs>. Endpoints are grouped by tag. By default, the tag is the first path segment after any `api` or version segment, such as `users` for `/api/v1/users/{id}`. Open an endpoint, fill in its path and query parameters and JSON body, and select **Send request** to see the status, time, and response.

## Describe routes

Every route is documented automatically with its method, path, and path parameters. Add summaries, tags, query parameters, request bodies, and responses with [JSON Schema](https://json-schema.org/). Resources created with `men-pack generate` include these descriptions already.

**Express** — add `apiDoc()` before the handler:

```ts
import { apiDoc } from "../api-docs";

router.post(
  "/",
  apiDoc({
    summary: "Create a user",
    tags: ["users"],
    body: { type: "object", required: ["email"], properties: { email: { type: "string" } } },
    responses: { 201: { description: "Created" } },
  }),
  createUser,
);
```

**Fastify** — use the route's native `schema`. Fastify also validates requests against it:

```ts
app.get(
  "/users/:id",
  {
    schema: {
      summary: "Get a user",
      params: { type: "object", properties: { id: { type: "string" } } },
      querystring: { type: "object", properties: { fields: { type: "string" } } },
      response: { 200: { type: "object", properties: { id: { type: "string" } } } },
    },
  },
  getUser,
);
```

Add `hide: true` to a route's schema to leave it out of the docs.

**NestJS** — add the `@ApiDoc()` decorator to a handler:

```ts
import { ApiDoc } from "../../api-docs";

@Post()
@ApiDoc({ summary: "Create a user", body: { type: "object" }, responses: { 201: { description: "Created" } } })
create(@Body() payload: unknown) {}
```

`apiDoc()` and `@ApiDoc()` accept `summary`, `description`, `tags`, `params` and `query` (object schemas whose properties describe the parameters), `body`, and `responses` (keyed by status code). Add `examples` to a body schema to pre-fill the request editor.

## Production

The docs are on unless `NODE_ENV=production`. Set `API_DOCS=true` or `API_DOCS=false` to override this in either direction. When they are off, no docs routes are registered.

The docs page can send requests to your API, so only enable it in production deliberately, for example behind authentication or on an internal network.

## Limits

- The title and version come from `package.json`. Pass `{ title, version }` as the second argument to `mountApiDocs` or `registerApiDocs` to override them.
- The routes are fixed: `/docs`, `/docs/app.js`, and `/openapi.json`.
- Express routes defined with regular expressions, and Express 4 routers mounted on a parameterized path, are listed with a best-effort path.
- NestJS projects must use the Express platform (`@nestjs/platform-express`).

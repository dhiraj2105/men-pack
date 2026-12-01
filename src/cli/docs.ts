import fs from "node:fs";
import path from "node:path";
import { docsHtml, docsScript } from "./docs-ui.js";
import { isFramework, isLanguage, type Framework, type Language } from "./project.js";

/** "ts" covers TypeScript in CommonJS and ESM projects; "cjs" and "esm" are JavaScript. */
export type ModuleFormat = "ts" | "cjs" | "esm";

const embed = (text: string): string => {
  if (/[`\\]|\$\{/.test(text)) {
    throw new Error("Docs UI assets must not contain backticks, backslashes, or ${.");
  }
  return `\`${text}\``;
};

const fsImport = (format: ModuleFormat): string =>
  format === "cjs"
    ? 'const { readFileSync } = require("node:fs");\n'
    : 'import { readFileSync } from "node:fs";\n';

const commonSource = (format: ModuleFormat): string => {
  const ts = format === "ts";
  const t = (annotation: string): string => (ts ? annotation : "");
  const exp = format === "cjs" ? "" : "export ";
  return `${
    ts
      ? `export type JsonSchema = { [keyword: string]: unknown };

export interface ApiResponseDoc {
  description?: string;
  schema?: JsonSchema;
}

/** Documentation for one route. Every field is optional. */
export interface ApiDocInfo {
  summary?: string;
  description?: string;
  tags?: string[];
  /** Object schema whose properties describe path parameters. */
  params?: JsonSchema;
  /** Object schema whose properties become query parameters. */
  query?: JsonSchema;
  /** JSON request body schema. */
  body?: JsonSchema;
  /** Keyed by HTTP status code, such as 200 or "404". */
  responses?: Record<string, ApiResponseDoc>;
}

export interface ApiDocsOptions {
  title?: string;
  version?: string;
}

interface RouteInfo {
  method: string;
  path: string;
  doc?: ApiDocInfo;
}

type ObjectLike = Record<PropertyKey, unknown>;

`
      : ""
  }const DOC_PATHS = ["/docs", "/docs/app.js", "/openapi.json"];
const HTTP_METHODS = ["get", "post", "put", "patch", "delete"];

const isObjectLike = (value${t(": unknown")})${t(": value is ObjectLike")} =>
  (typeof value === "object" && value !== null) || typeof value === "function";

const asSchema = (value${t(": unknown")})${t(": JsonSchema | undefined")} =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? ${ts ? "{ ...value }" : "value"} : undefined;

/** Docs are on outside production unless API_DOCS is "true" or "false". */
${exp}function apiDocsEnabled()${t(": boolean")} {
  if (process.env.API_DOCS === "true") return true;
  if (process.env.API_DOCS === "false") return false;
  return process.env.NODE_ENV !== "production";
}

function toOpenApiPath(routePath${t(": string")})${t(": string")} {
  const segments = routePath
    .replace(/[{}?]/g, "")
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) =>
      segment.startsWith(":") || segment.startsWith("*")
        ? "{" + (segment.slice(1) || "wildcard") + "}"
        : segment,
    );
  return "/" + segments.join("/");
}

function propertiesOf(schema${t(": JsonSchema | undefined")})${t(": ObjectLike")} {
  return schema && isObjectLike(schema.properties) ? schema.properties : {};
}

function parametersOf(openApiPath${t(": string")}, doc${t(": ApiDocInfo")})${t(": JsonSchema[]")} {
  const pathProperties = propertiesOf(doc.params);
  const pathParameters = openApiPath
    .split("/")
    .filter((segment) => segment.startsWith("{"))
    .map((segment) => {
      const name = segment.slice(1, -1);
      return { name, in: "path", required: true, schema: asSchema(pathProperties[name]) ?? { type: "string" } };
    });
  const required${t(": unknown[]")} = Array.isArray(doc.query?.required) ? doc.query.required : [];
  const queryParameters = Object.entries(propertiesOf(doc.query)).map(([name, schema]) => ({
    name,
    in: "query",
    required: required.includes(name),
    schema: asSchema(schema) ?? {},
  }));
  return [...pathParameters, ...queryParameters];
}

function responsesOf(responses${t(": ApiDocInfo[\"responses\"]")})${t(": JsonSchema")} {
  if (!responses || Object.keys(responses).length === 0) return { default: { description: "Response" } };
  const result${t(": JsonSchema")} = {};
  for (const [code, response] of Object.entries(responses)) {
    result[code] = response.schema
      ? { description: response.description ?? "Response", content: { "application/json": { schema: response.schema } } }
      : { description: response.description ?? "Response" };
  }
  return result;
}

/** First path segment that is not "api", a version such as "v1", or a parameter. */
function defaultTag(openApiPath${t(": string")})${t(": string")} {
  const tag = openApiPath
    .split("/")
    .find((segment) => segment && segment !== "api" && !/^v[0-9]+$/.test(segment) && !segment.startsWith("{"));
  return tag ?? "default";
}

let manifest${t(": ObjectLike | undefined")};

/** The app's package.json name or version, for apps not started through npm scripts. */
function packageField(field${t(': "name" | "version"')})${t(": string | undefined")} {
  if (manifest === undefined) {
    try {
      const parsed${t(": unknown")} = JSON.parse(readFileSync("package.json", "utf8"));
      manifest = isObjectLike(parsed) ? parsed : {};
    } catch {
      manifest = {};
    }
  }
  const value = manifest[field];
  return typeof value === "string" ? value : undefined;
}

function buildSpec(routes${t(": RouteInfo[]")}, options${t(": ApiDocsOptions")})${t(": JsonSchema")} {
  const paths${t(": Record<string, JsonSchema>")} = {};
  for (const route of routes) {
    const method = route.method.toLowerCase();
    const openApiPath = toOpenApiPath(route.path);
    if (!HTTP_METHODS.includes(method) || DOC_PATHS.includes(openApiPath)) continue;
    const doc = route.doc ?? {};
    const operation${t(": JsonSchema")} = {
      tags: doc.tags ?? [defaultTag(openApiPath)],
      responses: responsesOf(doc.responses),
    };
    if (doc.summary) operation.summary = doc.summary;
    if (doc.description) operation.description = doc.description;
    const parameters = parametersOf(openApiPath, doc);
    if (parameters.length > 0) operation.parameters = parameters;
    if (doc.body) operation.requestBody = { required: true, content: { "application/json": { schema: doc.body } } };
    paths[openApiPath] = { ...paths[openApiPath], [method]: operation };
  }
  return {
    openapi: "3.1.0",
    info: {
      title: options.title ?? process.env.npm_package_name ?? packageField("name") ?? "API",
      version: options.version ?? process.env.npm_package_version ?? packageField("version") ?? "1.0.0",
    },
    paths,
  };
}

const DOCS_HTML = ${embed(docsHtml)};

const DOCS_SCRIPT = ${embed(docsScript)};
`;
};

const expressCollectorSource = (format: ModuleFormat): string => {
  const t = (annotation: string): string => (format === "ts" ? annotation : "");
  return `
const DOC_KEY = Symbol.for("men-pack.api-doc");

const isApiDoc = (value${t(": unknown")})${t(": value is ApiDocInfo")} => isObjectLike(value);
const BACKSLASH = String.fromCharCode(92);

function findDoc(stack${t(": unknown")})${t(": ApiDocInfo | undefined")} {
  const layers${t(": unknown[]")} = Array.isArray(stack) ? stack : [];
  for (const layer of layers) {
    const doc = isObjectLike(layer) && isObjectLike(layer.handle) ? layer.handle[DOC_KEY] : undefined;
    if (isApiDoc(doc)) return doc;
  }
  return undefined;
}

/** Mount path of a nested router: Express 5 keeps it; Express 4 only keeps a RegExp. */
function mountPath(layer${t(": ObjectLike")})${t(": string")} {
  if (typeof layer.rawPath === "string") return layer.rawPath;
  const regexp = layer.regexp;
  if (!(regexp instanceof RegExp) || ${format === "ts" ? 'Reflect.get(regexp, "fast_slash")' : "regexp.fast_slash"} === true) return "";
  const source = regexp.source.split(BACKSLASH).join("");
  const end = source.indexOf("/?(?=");
  return source.startsWith("^") && end > 0 && !source.slice(1, end).includes("(") ? source.slice(1, end) : "";
}

function walkStack(stack${t(": unknown[]")}, prefix${t(": string")}, routes${t(": RouteInfo[]")})${t(": void")} {
  for (const layer of stack) {
    if (!isObjectLike(layer)) continue;
    const route = layer.route;
    if (isObjectLike(route) && typeof route.path === "string" && isObjectLike(route.methods)) {
      const doc = findDoc(route.stack);
      for (const [method, enabled] of Object.entries(route.methods)) {
        if (enabled === true) routes.push({ method, path: prefix + "/" + route.path, doc });
      }
    } else if (isObjectLike(layer.handle) && Array.isArray(layer.handle.stack)) {
      walkStack(layer.handle.stack, prefix + "/" + mountPath(layer), routes);
    }
  }
}

function collectExpressRoutes(app${t(": unknown")})${t(": RouteInfo[]")} {
  if (!isObjectLike(app)) return [];
  let router = app._router;
  if (router === undefined) {
    try {
      router = app.router;
    } catch {
      return [];
    }
  }
  const routes${t(": RouteInfo[]")} = [];
  if (isObjectLike(router) && Array.isArray(router.stack)) walkStack(router.stack, "", routes);
  return routes;
}
`;
};

const expressSource = (format: ModuleFormat): string => {
  const ts = format === "ts";
  const t = (annotation: string): string => (ts ? annotation : "");
  const exp = format === "cjs" ? "" : "export ";
  return `${fsImport(format)}${ts ? 'import type { Express, RequestHandler } from "express";\n' : ""}\n${commonSource(format)}${expressCollectorSource(format)}
/** Documents an Express route: router.post("/", apiDoc({ summary: "Create" }), handler). */
${exp}function apiDoc(doc${t(": ApiDocInfo")})${t(": RequestHandler")} {
  const handler${t(": RequestHandler")} = (_request, _response, next) => next();
  return Object.assign(handler, { [DOC_KEY]: doc });
}

/** Serves GET /docs and GET /openapi.json, built from the app's routes on each request. */
${exp}function mountApiDocs(app${t(": Express")}, options${t(": ApiDocsOptions")} = {})${t(": void")} {
  if (!apiDocsEnabled()) return;
  app.get("/openapi.json", (_request, response) => {
    response.json(buildSpec(collectExpressRoutes(app), options));
  });
  app.get("/docs", (_request, response) => {
    response.type("html").send(DOCS_HTML);
  });
  app.get("/docs/app.js", (_request, response) => {
    response.type("js").send(DOCS_SCRIPT);
  });
}
${format === "cjs" ? "\nmodule.exports = { apiDoc, apiDocsEnabled, mountApiDocs };\n" : ""}`;
};

const nestSource = (format: ModuleFormat): string => {
  const ts = format === "ts";
  const t = (annotation: string): string => (ts ? annotation : "");
  const exp = format === "cjs" ? "" : "export ";
  const imports =
    format === "cjs"
      ? `${fsImport(format)}require("reflect-metadata");\nconst { RequestMethod } = require("@nestjs/common");\n\n`
      : `${fsImport(format)}import "reflect-metadata";\nimport { RequestMethod${ts ? ", type INestApplication" : ""} } from "@nestjs/common";\n${ts ? 'import type { Request, Response } from "express";\n' : ""}\n`;
  return `${imports}${commonSource(format)}${expressCollectorSource(format)}
const nestDocs${t(": { target: object; key: string | symbol; doc: ApiDocInfo }[]")} = [];

/** Documents a Nest route handler: @Post() @ApiDoc({ summary: "Create" }) create() {} */
${exp}function ApiDoc(doc${t(": ApiDocInfo")})${t(": MethodDecorator")} {
  return (target, key) => {
    nestDocs.push({ target, key, doc });
  };
}

function nestDocFor(method${t(": string")}, openApiPath${t(": string")})${t(": ApiDocInfo | undefined")} {
  for (const entry of nestDocs) {
    const handler${t(": unknown")} = Reflect.get(entry.target, entry.key);
    if (typeof handler !== "function") continue;
    const requestMethod${t(": unknown")} = Reflect.getMetadata("method", handler);
    if (typeof requestMethod !== "number" || RequestMethod[requestMethod]?.toLowerCase() !== method) continue;
    const controllerPath${t(": unknown")} = Reflect.getMetadata("path", entry.target.constructor);
    const handlerPath${t(": unknown")} = Reflect.getMetadata("path", handler);
    const fullPath = toOpenApiPath(
      (typeof controllerPath === "string" ? controllerPath : "") + "/" + (typeof handlerPath === "string" ? handlerPath : ""),
    );
    if (openApiPath === fullPath || openApiPath.endsWith(fullPath)) return entry.doc;
  }
  return undefined;
}

/** Serves GET /docs and GET /openapi.json for a Nest app on the Express platform. */
${exp}function mountApiDocs(app${t(": INestApplication")}, options${t(": ApiDocsOptions")} = {})${t(": void")} {
  if (!apiDocsEnabled()) return;
  const adapter = app.getHttpAdapter();
  adapter.get("/openapi.json", (_request${t(": Request")}, response${t(": Response")}) => {
    const instance${t(": unknown")} = adapter.getInstance();
    const routes = collectExpressRoutes(instance).map((route) => ({
      ...route,
      doc: route.doc ?? nestDocFor(route.method.toLowerCase(), toOpenApiPath(route.path)),
    }));
    response.json(buildSpec(routes, options));
  });
  adapter.get("/docs", (_request${t(": Request")}, response${t(": Response")}) => {
    response.type("html").send(DOCS_HTML);
  });
  adapter.get("/docs/app.js", (_request${t(": Request")}, response${t(": Response")}) => {
    response.type("js").send(DOCS_SCRIPT);
  });
}
${format === "cjs" ? "\nmodule.exports = { ApiDoc, apiDocsEnabled, mountApiDocs };\n" : ""}`;
};

const fastifySource = (format: ModuleFormat): string => {
  const ts = format === "ts";
  const t = (annotation: string): string => (ts ? annotation : "");
  const exp = format === "cjs" ? "" : "export ";
  const header = ts
    ? `${fsImport(format)}import type { FastifyInstance, FastifySchema } from "fastify";

declare module "fastify" {
  interface FastifySchema {
    summary?: string;
    description?: string;
    tags?: string[];
    /** Leave the route out of /docs and /openapi.json. */
    hide?: boolean;
  }
}

`
    : `${fsImport(format)}\n`;
  return `${header}${commonSource(format)}
function docFromSchema(schema${t(": FastifySchema | undefined")})${t(": ApiDocInfo")} {
  if (!schema) return {};
  const responses${t(": Record<string, ApiResponseDoc>")} = {};
  if (isObjectLike(schema.response)) {
    for (const [code, value] of Object.entries(schema.response)) {
      const responseSchema = asSchema(value);
      responses[code] = {
        description: typeof responseSchema?.description === "string" ? responseSchema.description : undefined,
        schema: responseSchema,
      };
    }
  }
  return {
    summary: schema.summary,
    description: schema.description,
    tags: schema.tags,
    params: asSchema(schema.params),
    query: asSchema(schema.querystring),
    body: asSchema(schema.body),
    responses,
  };
}

/**
 * Serves GET /docs and GET /openapi.json, using each route's Fastify schema.
 * Call it right after creating the instance: routes registered earlier are not seen.
 */
${exp}function registerApiDocs(app${t(": FastifyInstance")}, options${t(": ApiDocsOptions")} = {})${t(": void")} {
  if (!apiDocsEnabled()) return;
  const routes${t(": RouteInfo[]")} = [];
  app.addHook("onRoute", (route) => {
    if (route.schema?.hide) return;
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    for (const method of methods) routes.push({ method, path: route.url, doc: docFromSchema(route.schema) });
  });
  app.get("/openapi.json", async () => buildSpec(routes, options));
  app.get("/docs", async (_request, reply) => reply.type("text/html; charset=utf-8").send(DOCS_HTML));
  app.get("/docs/app.js", async (_request, reply) =>
    reply.type("text/javascript; charset=utf-8").send(DOCS_SCRIPT),
  );
}
${format === "cjs" ? "\nmodule.exports = { apiDocsEnabled, registerApiDocs };\n" : ""}`;
};

export const apiDocsSource = (framework: Framework, format: ModuleFormat): string =>
  framework === "express"
    ? expressSource(format)
    : framework === "fastify"
      ? fastifySource(format)
      : nestSource(format);

export const apiDocsFormat = (language: Language): ModuleFormat =>
  language === "typescript" ? "ts" : "cjs";

/** Test for the docs endpoints of a men-pack project. */
export const apiDocsTestSource = (framework: Framework, language: Language): string => {
  const ts = language === "typescript";
  const imp = (names: string, from: string): string =>
    ts ? `import ${names} from "${from}";` : `const ${names} = require("${from}");`;
  const header = [imp("assert", "node:assert/strict"), imp("{ test }", "node:test")];
  const checks = (indent: string): string =>
    [
      'assert.equal(spec.openapi, "3.1.0");',
      'assert.ok(spec.paths["/health"].get);',
      'assert.equal(spec.paths["/docs"], undefined);',
    ].join(`\n${indent}`);
  if (framework === "fastify") {
    return `${[...header, imp("{ createApp }", "../src/app")].join("\n")}

test("serves interactive API docs and an OpenAPI description", async () => {
  const app = await createApp();
  try {
    const page = await app.inject({ method: "GET", url: "/docs" });
    assert.equal(page.statusCode, 200);
    assert.match(page.body, /<html/);
    const response = await app.inject({ method: "GET", url: "/openapi.json" });
    assert.equal(response.statusCode, 200);
    const spec = response.json();
    ${checks("    ")}
  } finally {
    await app.close();
  }
});
`;
  }
  if (framework === "express") {
    return `${[...header, imp("request", "supertest"), imp("{ createApp }", "../src/app")].join("\n")}

test("serves interactive API docs and an OpenAPI description", async () => {
  const app = createApp();
  const page = await request(app).get("/docs");
  assert.equal(page.status, 200);
  assert.match(page.text, /<html/);
  const response = await request(app).get("/openapi.json");
  assert.equal(response.status, 200);
  const spec = response.body;
  ${checks("  ")}
});
`;
  }
  return `${[
    ...header,
    imp("{ Test }", "@nestjs/testing"),
    imp("request", "supertest"),
    imp("{ AppModule }", "../src/app.module"),
    imp("{ mountApiDocs }", "../src/api-docs"),
  ].join("\n")}

test("serves interactive API docs and an OpenAPI description", async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  mountApiDocs(app);
  await app.init();
  try {
    const page = await request(app.getHttpServer()).get("/docs");
    assert.equal(page.status, 200);
    assert.match(page.text, /<html/);
    const response = await request(app.getHttpServer()).get("/openapi.json");
    assert.equal(response.status, 200);
    const spec = response.body;
    ${checks("    ")}
  } finally {
    await app.close();
  }
});
`;
};

interface DocsProject {
  framework: Framework;
  language: Language;
  format: ModuleFormat;
  /** True when package.json has "type": "module", so relative imports need a file extension. */
  esm: boolean;
  /** True when the project carries men-pack metadata, so its files can be edited safely. */
  menPack: boolean;
  sourceDir: string;
}

export interface AddApiDocsResult {
  framework: Framework;
  language: Language;
  files: string[];
  registered: boolean;
  nextSteps: string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const detectProject = (projectPath: string): DocsProject => {
  const packagePath = path.join(projectPath, "package.json");
  if (!fs.existsSync(packagePath)) {
    throw new Error(`No package.json found in ${projectPath}. Run this command in a Node.js project.`);
  }
  let manifest: unknown;
  try {
    manifest = JSON.parse(fs.readFileSync(packagePath, "utf8"));
  } catch {
    throw new Error(`${packagePath} is not valid JSON.`);
  }
  if (!isRecord(manifest)) throw new Error(`${packagePath} must contain a JSON object.`);
  const dependencies = {
    ...(isRecord(manifest.dependencies) ? manifest.dependencies : {}),
    ...(isRecord(manifest.devDependencies) ? manifest.devDependencies : {}),
  };
  const metadata = isRecord(manifest.menPack) ? manifest.menPack : undefined;
  const framework: Framework | undefined = isFramework(metadata?.framework)
    ? metadata.framework
    : "@nestjs/core" in dependencies
      ? "nestjs"
      : "fastify" in dependencies
        ? "fastify"
        : "express" in dependencies
          ? "express"
          : undefined;
  if (!framework) {
    throw new Error("No supported framework found. Add API docs to an Express, Fastify, or NestJS project.");
  }
  if (framework === "nestjs" && !("@nestjs/platform-express" in dependencies)) {
    throw new Error("API docs support NestJS on the Express platform (@nestjs/platform-express).");
  }
  const language: Language = isLanguage(metadata?.language)
    ? metadata.language
    : fs.existsSync(path.join(projectPath, "tsconfig.json"))
      ? "typescript"
      : "javascript";
  const format: ModuleFormat =
    language === "typescript" ? "ts" : manifest.type === "module" ? "esm" : "cjs";
  const sourceDir = fs.existsSync(path.join(projectPath, "src")) ? "src" : ".";
  return {
    framework,
    language,
    format,
    esm: manifest.type === "module",
    menPack: metadata !== undefined && isFramework(metadata.framework),
    sourceDir,
  };
};

const insertOnce = (contents: string, pattern: RegExp, insertion: string, after: boolean): string | undefined => {
  const matches = [...contents.matchAll(new RegExp(pattern.source, "gm"))];
  if (matches.length !== 1) return undefined;
  const [match] = matches;
  const index = (match.index ?? 0) + (after ? match[0].length : 0);
  return `${contents.slice(0, index)}${insertion}${contents.slice(index)}`;
};

const importLine = (names: string, from: string, format: ModuleFormat): string =>
  format === "cjs" ? `const { ${names} } = require("${from}");\n` : `import { ${names} } from "${from}";\n`;

/** Registers the docs in an unmodified men-pack project; returns the edited file or undefined. */
const registerInMenPackProject = (
  projectPath: string,
  project: DocsProject,
): { file: string; contents: string } | undefined => {
  const ext = project.language === "typescript" ? "ts" : "js";
  if (project.framework === "nestjs") {
    const file = `src/server.${ext}`;
    const target = path.join(projectPath, file);
    if (!fs.existsSync(target)) return undefined;
    const source = fs.readFileSync(target, "utf8");
    const withImport = insertOnce(
      source,
      /^.*connectDatabase.*"\.\/config\/database"\)?;?\n/,
      importLine("mountApiDocs", "./api-docs", project.format),
      true,
    );
    const contents =
      withImport && insertOnce(withImport, /^ {4}app\.use\(rateLimit\(.*\n/, "    mountApiDocs(app);\n", true);
    return contents ? { file, contents } : undefined;
  }

  const file = `src/app.${ext}`;
  const target = path.join(projectPath, file);
  if (!fs.existsSync(target)) return undefined;
  const source = fs.readFileSync(target, "utf8");
  const name = project.framework === "express" ? "mountApiDocs" : "registerApiDocs";
  const withImport = insertOnce(
    source,
    /^\/\/ men-pack:resource-imports\n/,
    importLine(name, "./api-docs", project.format),
    false,
  );
  // Fastify only sees routes registered after its onRoute hook, so register before any routes.
  const contents =
    withImport &&
    (project.framework === "express"
      ? insertOnce(withImport, /^ *\/\/ men-pack:resource-routes\n/, "  mountApiDocs(app);\n\n", false)
      : insertOnce(withImport, /^ {2}await app\.register\(rateLimit.*\n/, "  registerApiDocs(app);\n", true));
  return contents ? { file, contents } : undefined;
};

const manualSteps = (project: DocsProject): string[] => {
  const from = project.esm ? "./api-docs.js" : "./api-docs";
  if (project.framework === "fastify") {
    return [
      `Import it where you create the Fastify instance: ${importLine("registerApiDocs", from, project.format).trim()}`,
      "Call registerApiDocs(app) right after creating the instance, before registering routes or plugins.",
    ];
  }
  const where =
    project.framework === "nestjs"
      ? "in main.ts, after NestFactory.create() and before app.listen()"
      : "after your middleware (such as express.json()) and before any catch-all 404 handler";
  return [
    `Import it: ${importLine("mountApiDocs", from, project.format).trim()}`,
    `Call mountApiDocs(app) ${where}.`,
  ];
};

/** Adds the API docs module to a project and registers it when the project layout is known. */
export const addApiDocs = (directory: string): AddApiDocsResult => {
  const projectPath = path.resolve(directory);
  const project = detectProject(projectPath);
  const ext = project.format === "ts" ? "ts" : "js";
  const docsFile = path.join(project.sourceDir, `api-docs.${ext}`);
  const files: Record<string, string> = {
    [docsFile]: apiDocsSource(project.framework, project.format),
  };
  if (project.menPack) {
    files[`test/api-docs.test.${ext}`] = apiDocsTestSource(project.framework, project.language);
  }
  const existing = Object.keys(files).find((file) => fs.existsSync(path.join(projectPath, file)));
  if (existing) {
    throw new Error(`API docs files already exist: ${path.join(projectPath, existing)}`);
  }
  const registration = project.menPack ? registerInMenPackProject(projectPath, project) : undefined;

  const created: string[] = [];
  try {
    for (const [file, contents] of Object.entries(files)) {
      const target = path.join(projectPath, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, contents, { flag: "wx" });
      created.push(target);
    }
    if (registration) fs.writeFileSync(path.join(projectPath, registration.file), registration.contents);
  } catch (error) {
    for (const target of created) fs.rmSync(target, { force: true });
    throw error;
  }

  return {
    framework: project.framework,
    language: project.language,
    files: [...Object.keys(files), ...(registration ? [registration.file] : [])].map((file) =>
      path.normalize(file),
    ),
    registered: registration !== undefined,
    nextSteps: registration ? [] : manualSteps(project),
  };
};

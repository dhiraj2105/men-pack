import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { addApiDocs, apiDocsSource } from "../dist/cli/docs.js";
import { docsScript } from "../dist/cli/docs-ui.js";
import { createProject, frameworks, languages } from "../dist/cli/project.js";
import { createResource } from "../dist/cli/resource.js";

const cliPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist/cli/index.js");
const tempDir = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), `men-pack-${prefix}-`));

/** Loads a generated CommonJS module with stubbed packages. */
const loadCjs = (source, stubs = {}) => {
  const dir = tempDir("docs-module");
  const file = path.join(dir, "api-docs.js");
  fs.writeFileSync(file, source);
  const realRequire = createRequire(file);
  const module = { exports: {} };
  new vm.Script(`(function (exports, require, module) {${source}\n})`).runInThisContext()(
    module.exports,
    (id) => (id in stubs ? stubs[id] : realRequire(id)),
    module,
  );
  fs.rmSync(dir, { recursive: true, force: true });
  return module.exports;
};

/** Minimal Express-like app that records handlers registered with get(). */
const fakeExpressApp = (stack) => {
  const handlers = new Map();
  return {
    handlers,
    _router: { stack },
    get: (routePath, handler) => handlers.set(routePath, handler),
  };
};

const callJson = (handler) => {
  let body;
  handler({}, { json: (value) => (body = value) });
  return body;
};

const routeLayer = (routePath, methods, handles = []) => ({
  route: { path: routePath, methods: Object.fromEntries(methods.map((m) => [m, true])), stack: handles.map((handle) => ({ handle })) },
});

test("generated docs modules are valid in every framework and module format", () => {
  for (const framework of frameworks) {
    const tsSource = apiDocsSource(framework, "ts");
    assert.doesNotMatch(tsSource, /\bany\b/, `${framework} TypeScript module must not use any`);
    const result = ts.transpileModule(tsSource, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      reportDiagnostics: true,
    });
    assert.deepEqual(result.diagnostics ?? [], [], framework);

    assert.doesNotThrow(() => new vm.Script(apiDocsSource(framework, "cjs")), `${framework} cjs`);
    const dir = tempDir("docs-esm");
    try {
      const file = path.join(dir, "api-docs.mjs");
      fs.writeFileSync(file, apiDocsSource(framework, "esm"));
      const check = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
      assert.equal(check.status, 0, `${framework} esm: ${check.stderr}`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  assert.doesNotThrow(() => new vm.Script(docsScript), "docs page script");
});

test("Express docs describe nested routers, path parameters and apiDoc metadata", () => {
  const { apiDoc, mountApiDocs } = loadCjs(apiDocsSource("express", "cjs"));
  const create = apiDoc({ summary: "Create a note", tags: ["notes"], body: { type: "object" }, responses: { 201: { description: "Created" } } });
  const express5Router = { rawPath: "/v1/notes", handle: { stack: [routeLayer("/", ["get"]), routeLayer("/:noteId", ["put", "delete"]), routeLayer("/", ["post"], [create])] } };
  const express4Router = { regexp: /^\/api\/items\/?(?=\/|$)/i, handle: { stack: [routeLayer("/:id?", ["get"])] } };
  const app = fakeExpressApp([routeLayer("/health", ["get", "head"]), express5Router, express4Router, routeLayer("*splat", ["_all"])]);

  mountApiDocs(app, { title: "Notes API", version: "2.0.0" });
  assert.deepEqual([...app.handlers.keys()], ["/openapi.json", "/docs", "/docs/app.js"]);
  const spec = callJson(app.handlers.get("/openapi.json"));

  assert.equal(spec.openapi, "3.1.0");
  assert.deepEqual(spec.info, { title: "Notes API", version: "2.0.0" });
  assert.deepEqual(Object.keys(spec.paths).sort(), ["/api/items/{id}", "/health", "/v1/notes", "/v1/notes/{noteId}"]);
  assert.deepEqual(Object.keys(spec.paths["/health"]), ["get"]);
  assert.deepEqual(spec.paths["/v1/notes/{noteId}"].put.parameters, [{ name: "noteId", in: "path", required: true, schema: { type: "string" } }]);
  assert.deepEqual(spec.paths["/v1/notes"].get.tags, ["notes"]);
  assert.deepEqual(spec.paths["/api/items/{id}"].get.tags, ["items"]);
  const post = spec.paths["/v1/notes"].post;
  assert.equal(post.summary, "Create a note");
  assert.deepEqual(post.requestBody.content["application/json"].schema, { type: "object" });
  assert.deepEqual(post.responses, { 201: { description: "Created" } });

  let nextCalled = false;
  create({}, {}, () => (nextCalled = true));
  assert.ok(nextCalled, "apiDoc passes requests through");
});

test("Fastify docs use native route schemas and skip hidden routes", () => {
  const { registerApiDocs } = loadCjs(apiDocsSource("fastify", "cjs"));
  const hooks = [];
  const handlers = new Map();
  const app = { addHook: (name, hook) => hooks.push([name, hook]), get: (url, handler) => handlers.set(url, handler) };
  registerApiDocs(app);
  assert.equal(hooks[0][0], "onRoute");
  const onRoute = hooks[0][1];
  onRoute({ method: ["GET", "HEAD"], url: "/products/:sku", schema: { summary: "Get a product", params: { type: "object", properties: { sku: { type: "string", minLength: 3 } } }, querystring: { type: "object", properties: { currency: { type: "string" } }, required: ["currency"] }, response: { 200: { description: "Found", type: "object" } } } });
  onRoute({ method: "POST", url: "/internal", schema: { hide: true } });

  return Promise.resolve(handlers.get("/openapi.json")()).then((spec) => {
    assert.deepEqual(Object.keys(spec.paths), ["/products/{sku}"]);
    const get = spec.paths["/products/{sku}"].get;
    assert.equal(get.summary, "Get a product");
    assert.deepEqual(get.parameters, [
      { name: "sku", in: "path", required: true, schema: { type: "string", minLength: 3 } },
      { name: "currency", in: "query", required: true, schema: { type: "string" } },
    ]);
    assert.equal(get.responses[200].description, "Found");
  });
});

test("docs are disabled in production unless API_DOCS overrides it", () => {
  const original = { NODE_ENV: process.env.NODE_ENV, API_DOCS: process.env.API_DOCS };
  const { apiDocsEnabled, mountApiDocs } = loadCjs(apiDocsSource("express", "cjs"));
  try {
    const cases = [
      [undefined, undefined, true],
      ["production", undefined, false],
      ["production", "true", true],
      ["development", "false", false],
      ["development", "", true],
    ];
    for (const [nodeEnv, apiDocs, expected] of cases) {
      for (const [key, value] of [["NODE_ENV", nodeEnv], ["API_DOCS", apiDocs]]) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      assert.equal(apiDocsEnabled(), expected, `NODE_ENV=${nodeEnv} API_DOCS=${apiDocs}`);
    }
    process.env.NODE_ENV = "production";
    delete process.env.API_DOCS;
    const app = fakeExpressApp([]);
    mountApiDocs(app);
    assert.equal(app.handlers.size, 0);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

const removeDocs = (projectPath, framework, ext) => {
  fs.rmSync(path.join(projectPath, `src/api-docs.${ext}`));
  fs.rmSync(path.join(projectPath, `test/api-docs.test.${ext}`));
  const file = path.join(projectPath, framework === "nestjs" ? `src/server.${ext}` : `src/app.${ext}`);
  const kept = fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => !/api-docs|mountApiDocs\(|registerApiDocs\(/.test(line));
  fs.writeFileSync(file, kept.join("\n"));
};

test("docs command registers docs in existing men-pack projects of every stack", () => {
  const outputDir = tempDir("docs-existing");
  try {
    for (const framework of frameworks) {
      for (const language of languages) {
        const ext = language === "typescript" ? "ts" : "js";
        const { projectPath } = createProject({ name: `${framework}-${ext}`, framework, database: "sqlite", language, outputDir });
        removeDocs(projectPath, framework, ext);
        createResource("orders", projectPath);
        const before = fs.readFileSync(path.join(projectPath, `src/resources/${framework === "nestjs" ? "orders/orders.controller" : "orders.routes"}.${ext}`), "utf8");
        assert.doesNotMatch(before, /api-docs/, "resources in projects without docs stay undocumented");

        const result = addApiDocs(projectPath);
        assert.equal(result.registered, true, `${framework}/${language}`);
        assert.deepEqual(result.nextSteps, []);
        const entry = framework === "nestjs" ? `src/server.${ext}` : `src/app.${ext}`;
        assert.deepEqual(result.files, [`src/api-docs.${ext}`, `test/api-docs.test.${ext}`, entry]);
        const source = fs.readFileSync(path.join(projectPath, entry), "utf8");
        assert.equal(source.match(/api-docs/g).length, 1);
        assert.match(source, framework === "fastify" ? /^ {2}registerApiDocs\(app\);$/m : /^ +mountApiDocs\(app\);$/m);
        if (framework === "fastify") {
          assert.ok(source.indexOf("registerApiDocs(app)") < source.indexOf("OrdersRoutes, {"), "Fastify docs register before routes");
        }
        assert.throws(() => addApiDocs(projectPath), /already exist/);

        createResource("users", projectPath);
        const documented = fs.readFileSync(path.join(projectPath, `src/resources/${framework === "nestjs" ? "users/users.controller" : "users.routes"}.${ext}`), "utf8");
        assert.match(documented, framework === "fastify" ? /schema: \{/ : /api-docs/);
      }
    }
  } finally {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }
});

test("docs command adds a module to projects not created by men-pack", () => {
  const outputDir = tempDir("docs-foreign");
  const project = (name, manifest, extra = {}) => {
    const dir = path.join(outputDir, name);
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify(manifest));
    for (const [file, contents] of Object.entries(extra)) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), contents);
    }
    return dir;
  };
  try {
    const express4 = addApiDocs(project("express4", { dependencies: { express: "^4.21.0" } }));
    assert.deepEqual(express4, {
      framework: "express",
      language: "javascript",
      files: ["api-docs.js"],
      registered: false,
      nextSteps: [
        'Import it: const { mountApiDocs } = require("./api-docs");',
        "Call mountApiDocs(app) after your middleware (such as express.json()) and before any catch-all 404 handler.",
      ],
    });

    const esm = addApiDocs(project("esm", { type: "module", dependencies: { express: "^5.0.0" } }, { "src/index.js": "" }));
    assert.deepEqual(esm.files, [path.normalize("src/api-docs.js")]);
    assert.match(esm.nextSteps[0], /import \{ mountApiDocs \} from "\.\/api-docs\.js";/);
    assert.match(fs.readFileSync(path.join(outputDir, "esm/src/api-docs.js"), "utf8"), /^export function mountApiDocs/m);

    const fastify = addApiDocs(project("fastify-ts", { type: "module", dependencies: { fastify: "^5.0.0" } }, { "tsconfig.json": "{}", "src/main.ts": "" }));
    assert.equal(fastify.language, "typescript");
    assert.match(fastify.nextSteps[0], /import \{ registerApiDocs \} from "\.\/api-docs\.js";/);

    const nest = addApiDocs(project("nest", { dependencies: { "@nestjs/core": "^12.0.0", "@nestjs/platform-express": "^12.0.0", express: "^5.0.0" } }, { "tsconfig.json": "{}", "src/main.ts": "" }));
    assert.equal(nest.framework, "nestjs");
    assert.match(nest.nextSteps[1], /NestFactory\.create\(\)/);

    assert.throws(() => addApiDocs(project("koa", { dependencies: { koa: "^2.0.0" } })), /No supported framework/);
    assert.throws(
      () => addApiDocs(project("nest-fastify", { dependencies: { "@nestjs/core": "^12.0.0", "@nestjs/platform-fastify": "^12.0.0" } })),
      /Express platform/,
    );
    assert.throws(() => addApiDocs(path.join(outputDir, "missing")), /No package\.json/);
  } finally {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }
});

test("docs command reports JSON results and errors", () => {
  const outputDir = tempDir("docs-cli");
  try {
    const projectPath = path.join(outputDir, "api");
    fs.mkdirSync(projectPath);
    fs.writeFileSync(path.join(projectPath, "package.json"), JSON.stringify({ dependencies: { fastify: "^5.0.0" } }));
    const ok = spawnSync(process.execPath, [cliPath, "docs", "-C", projectPath, "--json"], { encoding: "utf8" });
    assert.equal(ok.status, 0, ok.stderr);
    const result = JSON.parse(ok.stdout);
    assert.equal(result.ok, true);
    assert.equal(result.command, "docs");
    assert.equal(result.projectPath, projectPath);
    assert.equal(result.registered, false);
    assert.equal(result.nextSteps.length, 2);

    const again = spawnSync(process.execPath, [cliPath, "docs", "-C", projectPath, "--json"], { encoding: "utf8" });
    assert.equal(again.status, 1);
    assert.match(JSON.parse(again.stderr).error, /already exist/);
  } finally {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }
});

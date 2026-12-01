import fs from "node:fs";
import path from "node:path";
import {
  isDatabase,
  isFramework,
  isLanguage,
  type Database,
  type Framework,
  type Language,
} from "./project.js";

interface ResourceProject {
  framework: Framework;
  database: Database;
  language: Language;
}

const resourceNamePattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export const isValidResourceName = (name: string): boolean =>
  resourceNamePattern.test(name);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const getProjectConfig = (directory: string): ResourceProject => {
  const packagePath = path.join(directory, "package.json");
  if (!fs.existsSync(packagePath)) {
    throw new Error(`No package.json found in ${directory}. Run this command inside a men-pack project.`);
  }

  let manifest: unknown;
  try {
    manifest = JSON.parse(fs.readFileSync(packagePath, "utf8"));
  } catch {
    throw new Error(`${packagePath} is not valid JSON. Fix it before generating a resource.`);
  }
  const config = isRecord(manifest) ? manifest.menPack : undefined;
  if (
    !isRecord(config) ||
    !isFramework(config.framework) ||
    !isDatabase(config.database) ||
    !isLanguage(config.language)
  ) {
    throw new Error(
      "This project is missing men-pack stack metadata. Create it with the current men-pack init command first.",
    );
  }

  return {
    framework: config.framework,
    database: config.database,
    language: config.language,
  };
};

const getResourceName = (name: string, framework: Framework) => {
  const pascal = name
    .split("-")
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join("");
  if (framework === "nestjs" && pascal === "App") {
    throw new Error(`The resource name "${name}" would clash with the root AppModule. Choose another name.`);
  }
  return { kebab: name, pascal };
};

const replaceMarker = (contents: string, marker: string, insertion: string): string => {
  const index = contents.indexOf(marker);
  if (index < 0 || contents.indexOf(marker, index + marker.length) >= 0) {
    throw new Error(`Cannot safely register the resource: expected one "${marker}" marker.`);
  }
  // A marker on its own line gets the insertion above that line, keeping both indented.
  const lineStart = contents.lastIndexOf("\n", index - 1) + 1;
  const at = contents.slice(lineStart, index).trim() === "" ? lineStart : index;
  return `${contents.slice(0, at)}${insertion}${contents.slice(at)}`;
};

/** Returns the directories, deepest first, that writing `targets` would create. */
const missingDirectories = (targets: string[]): string[] => {
  const missing = new Set<string>();
  for (const target of targets) {
    let directory = path.dirname(target);
    while (!fs.existsSync(directory)) {
      missing.add(directory);
      directory = path.dirname(directory);
    }
  }
  return [...missing].sort((a, b) => b.length - a.length);
};

interface RouteDoc {
  summary: string;
  status: 200 | 201;
  description: string;
  responseSchema: string;
  hasBody: boolean;
}

const itemSchema =
  'const item = { type: "object", additionalProperties: true, examples: [{ name: "Ada" }] };\n\n';

const listDoc = (name: string): RouteDoc => ({
  summary: `List ${name}`,
  status: 200,
  description: "OK",
  responseSchema: '{ type: "object", properties: { data: { type: "array", items: item } } }',
  hasBody: false,
});

const createDoc = (name: string): RouteDoc => ({
  summary: `Create an item in ${name}`,
  status: 201,
  description: "Created",
  responseSchema: '{ type: "object", properties: { data: item } }',
  hasBody: true,
});

/** Argument for apiDoc() / @ApiDoc(), indented for a call nested one level deep. */
const apiDocLiteral = (name: string, doc: RouteDoc, indent: string): string =>
  [
    "{",
    `  summary: "${doc.summary}",`,
    `  tags: ["${name}"],`,
    ...(doc.hasBody ? ["  body: item,"] : []),
    `  responses: { ${doc.status}: { description: "${doc.description}", schema: ${doc.responseSchema} } },`,
    "}",
  ].join(`\n${indent}`);

/** Fastify route options with a native schema, indented for a call inside a plugin. */
const fastifyOptionsLiteral = (name: string, doc: RouteDoc): string =>
  [
    "{",
    "  schema: {",
    `    summary: "${doc.summary}",`,
    `    tags: ["${name}"],`,
    ...(doc.hasBody ? ["    body: item,"] : []),
    `    response: { ${doc.status}: ${doc.responseSchema} },`,
    "  },",
    "}",
  ].join("\n    ");

const expressResource = (name: string, language: Language, documented: boolean): string => {
  const ts = language === "typescript";
  const imports = ts
    ? `import { Router } from "express";\n${documented ? 'import { apiDoc } from "../api-docs";\n' : ""}`
    : `const { Router } = require("express");\n${documented ? 'const { apiDoc } = require("../api-docs");\n' : ""}`;
  const route = (method: string, doc: RouteDoc, handler: string): string =>
    documented
      ? `router.${method}(\n  "/",\n  apiDoc(${apiDocLiteral(name, doc, "  ")}),\n  ${handler.replaceAll("\n", "\n  ")},\n);`
      : `router.${method}("/", ${handler});`;
  return `${imports}
${documented ? itemSchema : ""}const router = Router();

${route("get", listDoc(name), `(_request, response) => {
  response.status(200).json({ data: [] });
}`)}

${route("post", createDoc(name), `(request, response) => {
  response.status(201).json({ data: request.body });
}`)}

${ts ? "export default router;" : "module.exports = router;"}
`;
};

const fastifyResource = (name: string, language: Language, documented: boolean): string => {
  const ts = language === "typescript";
  const route = (method: string, doc: RouteDoc, handler: string): string =>
    documented
      ? `  app.${method}(\n    "/",\n    ${fastifyOptionsLiteral(name, doc)},\n    ${handler.replaceAll("\n", "\n    ")},\n  );`
      : `  app.${method}("/", ${handler.replaceAll("\n", "\n  ")});`;
  return `${ts ? 'import type { FastifyInstance } from "fastify";\n\n' : ""}${documented ? itemSchema : ""}${
    ts
      ? "export default async function registerResourceRoutes(app: FastifyInstance) {"
      : "async function registerResourceRoutes(app) {"
  }
${route("get", listDoc(name), "async () => ({ data: [] })")}
${route("post", createDoc(name), `async (request, reply) => {
  reply.code(201);
  return { data: request.body };
}`)}
}
${ts ? "" : "\nmodule.exports = registerResourceRoutes;\n"}`;
};

const nestResource = (
  name: string,
  pascal: string,
  language: Language,
  documented: boolean,
): { controller: string; module: string } => {
  const className = `${pascal}Controller`;
  const moduleName = `${pascal}Module`;
  if (language === "typescript") {
    const decorator = (doc: RouteDoc): string =>
      documented ? `\n  @ApiDoc(${apiDocLiteral(name, doc, "  ")})` : "";
    return {
      controller: `import { Body, Controller, Get, Post } from "@nestjs/common";
${documented ? 'import { ApiDoc } from "../../api-docs";\n\n' + itemSchema.trimEnd() + "\n" : ""}
@Controller("api/${name}")
export class ${className} {
  @Get()${decorator(listDoc(name))}
  list() {
    return { data: [] };
  }

  @Post()${decorator(createDoc(name))}
  create(@Body() payload: unknown) {
    return { data: payload };
  }
}
`,
      module: `import { Module } from "@nestjs/common";
import { ${className} } from "./${name}.controller";

@Module({ controllers: [${className}] })
export class ${moduleName} {}
`,
    };
  }

  const descriptor = (method: string): string =>
    `Object.getOwnPropertyDescriptor(${className}.prototype, "${method}")`;
  const apply = (method: string, doc: RouteDoc): string =>
    documented
      ? `ApiDoc(${apiDocLiteral(name, doc, "")})(${className}.prototype, "${method}", ${descriptor(method)});\n`
      : "";
  return {
    controller: `const { Body, Controller, Get, Post } = require("@nestjs/common");
${documented ? 'const { ApiDoc } = require("../../api-docs");\n\n' + itemSchema.trimEnd() + "\n" : ""}
class ${className} {
  list() {
    return { data: [] };
  }

  create(payload) {
    return { data: payload };
  }
}

Get()(${className}.prototype, "list", ${descriptor("list")});
${apply("list", listDoc(name))}Post()(${className}.prototype, "create", ${descriptor("create")});
${apply("create", createDoc(name))}Body()(${className}.prototype, "create", 0);
Controller("api/${name}")(${className});

module.exports = { ${className} };
`,
    module: `const { Module } = require("@nestjs/common");
const { ${className} } = require("./${name}.controller");

class ${moduleName} {}

Module({ controllers: [${className}] })(${moduleName});

module.exports = { ${moduleName} };
`,
  };
};

const resourceTest = (
  name: string,
  framework: Framework,
  language: Language,
) => {
  const endpoint = `/api/${name}`;
  if (framework === "express") {
    return language === "typescript"
      ? `import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { createApp } from "../src/app";

test("${name} resource supports listing and creating items", async () => {
  const app = createApp();
  const list = await request(app).get("${endpoint}");
  assert.equal(list.status, 200);
  assert.deepEqual(list.body, { data: [] });

  const created = await request(app).post("${endpoint}").send({ name: "Ada" });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, { data: { name: "Ada" } });
});
`
      : `const assert = require("node:assert/strict");
const { test } = require("node:test");
const request = require("supertest");
const { createApp } = require("../src/app");

test("${name} resource supports listing and creating items", async () => {
  const app = createApp();
  const list = await request(app).get("${endpoint}");
  assert.equal(list.status, 200);
  assert.deepEqual(list.body, { data: [] });

  const created = await request(app).post("${endpoint}").send({ name: "Ada" });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, { data: { name: "Ada" } });
});
`;
  }

  if (framework === "fastify") {
    return language === "typescript"
      ? `import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "../src/app";

test("${name} resource supports listing and creating items", async () => {
  const app = await createApp();
  try {
    const list = await app.inject({ method: "GET", url: "${endpoint}" });
    assert.equal(list.statusCode, 200);
    assert.deepEqual(list.json(), { data: [] });

    const created = await app.inject({
      method: "POST",
      url: "${endpoint}",
      payload: { name: "Ada" },
    });
    assert.equal(created.statusCode, 201);
    assert.deepEqual(created.json(), { data: { name: "Ada" } });
  } finally {
    await app.close();
  }
});
`
      : `const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createApp } = require("../src/app");

test("${name} resource supports listing and creating items", async () => {
  const app = await createApp();
  try {
    const list = await app.inject({ method: "GET", url: "${endpoint}" });
    assert.equal(list.statusCode, 200);
    assert.deepEqual(list.json(), { data: [] });

    const created = await app.inject({
      method: "POST",
      url: "${endpoint}",
      payload: { name: "Ada" },
    });
    assert.equal(created.statusCode, 201);
    assert.deepEqual(created.json(), { data: { name: "Ada" } });
  } finally {
    await app.close();
  }
});
`;
  }

  return language === "typescript"
    ? `import assert from "node:assert/strict";
import { test } from "node:test";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";

test("${name} resource supports listing and creating items", async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  try {
    const list = await request(app.getHttpServer()).get("${endpoint}");
    assert.equal(list.status, 200);
    assert.deepEqual(list.body, { data: [] });

    const created = await request(app.getHttpServer())
      .post("${endpoint}")
      .send({ name: "Ada" });
    assert.equal(created.status, 201);
    assert.deepEqual(created.body, { data: { name: "Ada" } });
  } finally {
    await app.close();
  }
});
`
    : `const assert = require("node:assert/strict");
const { test } = require("node:test");
const { Test } = require("@nestjs/testing");
const request = require("supertest");
const { AppModule } = require("../src/app.module");

test("${name} resource supports listing and creating items", async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  try {
    const list = await request(app.getHttpServer()).get("${endpoint}");
    assert.equal(list.status, 200);
    assert.deepEqual(list.body, { data: [] });

    const created = await request(app.getHttpServer())
      .post("${endpoint}")
      .send({ name: "Ada" });
    assert.equal(created.status, 201);
    assert.deepEqual(created.body, { data: { name: "Ada" } });
  } finally {
    await app.close();
  }
});
`;
};

export const createResource = (
  name: string,
  directory: string,
): { files: string[]; endpoint: string } => {
  if (!isValidResourceName(name)) {
    throw new Error("Resource names must be lowercase kebab-case, such as user-profiles.");
  }
  const projectPath = path.resolve(directory);
  const config = getProjectConfig(projectPath);
  const { kebab, pascal } = getResourceName(name, config.framework);
  const ext = config.language === "typescript" ? "ts" : "js";
  // Projects with the API docs module get route summaries and schemas.
  const documented = fs.existsSync(path.join(projectPath, "src", `api-docs.${ext}`));
  const files: Record<string, string> = {};
  const appFile =
    config.framework === "nestjs"
      ? path.join(projectPath, "src", `app.module.${ext}`)
      : path.join(projectPath, "src", `app.${ext}`);
  if (!fs.existsSync(appFile)) {
    throw new Error(
      `Cannot find ${path.relative(projectPath, appFile)}. Restore it or register the resource manually.`,
    );
  }
  const appContents = fs.readFileSync(appFile, "utf8");
  let updatedApp: string;

  if (config.framework === "express") {
    const resourcePath = `src/resources/${kebab}.routes.${ext}`;
    files[resourcePath] = expressResource(kebab, config.language, documented);
    files[`test/${kebab}.test.${ext}`] = resourceTest(
      kebab,
      config.framework,
      config.language,
    );
    const importLine =
      config.language === "typescript"
        ? `import ${pascal}Routes from "./resources/${kebab}.routes";`
        : `const ${pascal}Routes = require("./resources/${kebab}.routes");`;
    updatedApp = replaceMarker(
      replaceMarker(appContents, "// men-pack:resource-imports", `${importLine}\n`),
      "// men-pack:resource-routes",
      `  app.use("/api/${kebab}", ${pascal}Routes);\n`,
    );
  } else if (config.framework === "fastify") {
    const resourcePath = `src/resources/${kebab}.routes.${ext}`;
    files[resourcePath] = fastifyResource(kebab, config.language, documented);
    files[`test/${kebab}.test.${ext}`] = resourceTest(
      kebab,
      config.framework,
      config.language,
    );
    const importLine =
      config.language === "typescript"
        ? `import ${pascal}Routes from "./resources/${kebab}.routes";`
        : `const ${pascal}Routes = require("./resources/${kebab}.routes");`;
    updatedApp = replaceMarker(
      replaceMarker(appContents, "// men-pack:resource-imports", `${importLine}\n`),
      "// men-pack:resource-routes",
      `  await app.register(${pascal}Routes, { prefix: "/api/${kebab}" });\n`,
    );
  } else {
    const { controller, module } = nestResource(kebab, pascal, config.language, documented);
    const moduleName = `${pascal}Module`;
    files[`src/resources/${kebab}/${kebab}.controller.${ext}`] = controller;
    files[`src/resources/${kebab}/${kebab}.module.${ext}`] = module;
    files[`test/${kebab}.test.${ext}`] = resourceTest(
      kebab,
      config.framework,
      config.language,
    );
    const importLine =
      config.language === "typescript"
        ? `import { ${moduleName} } from "./resources/${kebab}/${kebab}.module";`
        : `const { ${moduleName} } = require("./resources/${kebab}/${kebab}.module");`;
    updatedApp = replaceMarker(
      replaceMarker(
        appContents,
        "// men-pack:resource-imports",
        `${importLine}\n`,
      ),
      "/* men-pack:modules */",
      `${moduleName}, `,
    );
  }

  const targets = Object.keys(files).map((file) => path.join(projectPath, file));
  const existingTarget = targets.find((target) => fs.existsSync(target));
  if (existingTarget) {
    throw new Error(`Resource files already exist: ${existingTarget}`);
  }

  const createdDirectories = missingDirectories(targets);
  const createdFiles: string[] = [];
  try {
    for (const [file, contents] of Object.entries(files)) {
      const target = path.join(projectPath, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, contents, { flag: "wx" });
      createdFiles.push(target);
    }
    fs.writeFileSync(appFile, updatedApp);
  } catch (error) {
    for (const target of createdFiles) {
      fs.rmSync(target, { force: true });
    }
    for (const createdDirectory of createdDirectories) {
      fs.rmSync(createdDirectory, { recursive: true, force: true });
    }
    throw error;
  }

  return {
    files: [...Object.keys(files), path.relative(projectPath, appFile)],
    endpoint: `/api/${kebab}`,
  };
};

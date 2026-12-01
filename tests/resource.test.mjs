import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createProject, databases, frameworks, languages } from "../dist/cli/project.js";
import { createResource } from "../dist/cli/resource.js";

test("generates and registers resource endpoints for every supported stack", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "men-pack-resources-"));
  try {
    for (const framework of frameworks) {
      for (const database of databases) {
        for (const language of languages) {
          const name = `${framework}-${database}-${language}`;
          const { projectPath } = createProject({
            name,
            framework,
            database,
            language,
            outputDir,
          });
          const result = createResource("user-profiles", projectPath);
          const appFile =
            framework === "nestjs"
              ? `src/app.module.${language === "typescript" ? "ts" : "js"}`
              : `src/app.${language === "typescript" ? "ts" : "js"}`;
          const app = fs.readFileSync(path.join(projectPath, appFile), "utf8");

          assert.equal(result.endpoint, "/api/user-profiles");
          assert.ok(result.files.some((file) => file.startsWith("test/user-profiles.test.")));
          assert.match(app, /user-profiles/);
          assert.throws(() => createResource("user-profiles", projectPath), /already exist/);
        }
      }
    }

    assert.throws(
      () => createResource("../unsafe", outputDir),
      /lowercase kebab-case/,
    );
  } finally {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }
});

test("rejects a NestJS resource name that clashes with AppModule", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "men-pack-resource-clash-"));
  try {
    const { projectPath } = createProject({
      name: "nest-api",
      framework: "nestjs",
      database: "sqlite",
      language: "typescript",
      outputDir,
    });
    const moduleFile = path.join(projectPath, "src/app.module.ts");
    const original = fs.readFileSync(moduleFile, "utf8");

    assert.throws(() => createResource("app", projectPath), /clash with the root AppModule/);
    assert.equal(fs.readFileSync(moduleFile, "utf8"), original);
    assert.equal(fs.existsSync(path.join(projectPath, "src/resources")), false);
  } finally {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }
});

test("explains invalid projects and rolls back partial resources", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "men-pack-resource-errors-"));
  try {
    const invalidJson = path.join(outputDir, "invalid-json");
    fs.mkdirSync(invalidJson);
    fs.writeFileSync(path.join(invalidJson, "package.json"), "{");
    assert.throws(() => createResource("users", invalidJson), /is not valid JSON/);

    const missingApp = path.join(outputDir, "missing-app");
    fs.mkdirSync(missingApp);
    fs.writeFileSync(
      path.join(missingApp, "package.json"),
      JSON.stringify({ menPack: { framework: "express", database: "sqlite", language: "javascript" } }),
    );
    assert.throws(() => createResource("users", missingApp), /Cannot find src\/app\.js/);

    const { projectPath } = createProject({
      name: "nest-api",
      framework: "nestjs",
      database: "sqlite",
      language: "javascript",
      outputDir,
    });
    const moduleFile = path.join(projectPath, "src/app.module.js");
    const original = fs.readFileSync(moduleFile, "utf8");
    fs.writeFileSync(moduleFile, original.replace("/* men-pack:modules */", ""));
    assert.throws(() => createResource("users", projectPath), /expected one/);
    assert.equal(fs.existsSync(path.join(projectPath, "src/resources")), false);

    // A failure while updating the app file must remove resource files and new directories.
    fs.writeFileSync(moduleFile, original);
    fs.chmodSync(moduleFile, 0o444);
    try {
      if (process.getuid?.() !== 0) {
        assert.throws(() => createResource("users", projectPath), /EACCES|EPERM/);
        assert.equal(fs.existsSync(path.join(projectPath, "src/resources")), false);
        assert.equal(fs.existsSync(path.join(projectPath, "test/users.test.js")), false);
        assert.equal(fs.readFileSync(moduleFile, "utf8"), original);
      }
    } finally {
      fs.chmodSync(moduleFile, 0o644);
    }
  } finally {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }
});

test("generated Fastify create handlers return 201", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "men-pack-resource-fastify-"));
  try {
    for (const language of languages) {
      const { projectPath } = createProject({
        name: `fastify-${language}`,
        framework: "fastify",
        database: "sqlite",
        language,
        outputDir,
      });
      createResource("users", projectPath);
      const ext = language === "typescript" ? "ts" : "js";
      const routes = fs.readFileSync(path.join(projectPath, `src/resources/users.routes.${ext}`), "utf8");
      const test = fs.readFileSync(path.join(projectPath, `test/users.test.${ext}`), "utf8");
      assert.match(routes, /reply\.code\(201\)/);
      assert.match(test, /created\.statusCode, 201/);
    }
  } finally {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }
});

test("registers resources at the marker's indentation", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "men-pack-resource-indent-"));
  try {
    const { projectPath } = createProject({
      name: "indent-api",
      framework: "express",
      database: "sqlite",
      language: "typescript",
      outputDir,
    });
    createResource("orders", projectPath);
    createResource("users", projectPath);
    const app = fs.readFileSync(path.join(projectPath, "src/app.ts"), "utf8");
    assert.match(
      app,
      /\n {2}app\.use\("\/api\/orders", OrdersRoutes\);\n {2}app\.use\("\/api\/users", UsersRoutes\);\n {2}\/\/ men-pack:resource-routes\n/,
    );
    assert.match(app, /\nimport UsersRoutes from "\.\/resources\/users\.routes";\n\/\/ men-pack:resource-imports\n/);
  } finally {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }
});

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const site = path.join(root, "site");

test("builds a complete responsive documentation website with working local links", () => {
  const expectedPages = [
    "index.html",
    "docs/index.html",
    "docs/getting-started.html",
    "docs/cli-reference.html",
    "docs/supported-stacks.html",
    "docs/resource-generation.html",
    "docs/api-docs.html",
    "docs/ai-agents.html",
    "docs/ci-and-publishing.html",
    "docs/agents.html",
  ];

  for (const relativePath of expectedPages) {
    const file = path.join(site, relativePath);
    assert.ok(fs.existsSync(file), `missing page ${relativePath}`);
    const html = fs.readFileSync(file, "utf8");
    assert.match(html, /<html lang="en"/);
    assert.match(html, /<meta name="description"/);
    assert.match(html, /rel="canonical"/);

    for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^(?:https?:|mailto:|#|data:)/.test(href)) continue;
      const localPath = href.split("#")[0].split("?")[0];
      if (!localPath) continue;
      const target = path.resolve(path.dirname(file), localPath);
      assert.ok(fs.existsSync(target), `${relativePath} has broken local URL ${href}`);
    }
  }

  const home = fs.readFileSync(path.join(site, "index.html"), "utf8");
  const packageVersion = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
  assert.match(home, /name="viewport"/);
  assert.match(home, /application\/ld\+json/);
  assert.match(home, /https:\/\/www\.npmjs\.com\/package\/men-pack/);
  assert.match(home, /https:\/\/github\.com\/dhiraj2105\/men-pack/);
  assert.ok(home.includes(`> v${packageVersion}</span>`));
  assert.match(home, /id="npm-download-count"/);
  assert.match(home, /all-time npm downloads/);
  assert.match(home, /<a href="https:\/\/dhirajkumar\.co\.in\/" rel="author" target="_blank">Dhiraj Kumar<\/a>/, "the author credit is a followed link");
  assert.match(home, /"author": \{\s*"@type": "Person",\s*"name": "Dhiraj Kumar",\s*"url": "https:\/\/dhirajkumar\.co\.in\/"/);

  const stylesheet = fs.readFileSync(path.join(site, "assets/site.css"), "utf8");
  assert.match(stylesheet, /max-width: 540px/);
  assert.match(stylesheet, /data-theme="dark"/);
  const script = fs.readFileSync(path.join(site, "assets/site.js"), "utf8");
  assert.match(script, /men-pack-theme/);
  assert.match(script, /search-index\.json/);
  assert.match(script, /npm-downloads\.json/);

  const searchIndex = JSON.parse(fs.readFileSync(path.join(site, "search-index.json"), "utf8"));
  assert.ok(searchIndex.length >= 8);
  assert.ok(searchIndex.some((entry) => entry.title === "AI & automation"));
  assert.ok(fs.existsSync(path.join(site, "sitemap.xml")));
  assert.ok(fs.existsSync(path.join(site, "robots.txt")));
});

test("home page explains the product and offers a live stack picker", () => {
  const home = fs.readFileSync(path.join(site, "index.html"), "utf8");
  assert.match(home, /<h1 id="hero-title">Start your Node\.js API with the setup already done\.<\/h1>/);
  assert.match(home, /Try it: responses are simulated/, "the /docs preview says its responses are simulated");
  assert.equal(home.match(/role="tab" /g).length, 3);
  assert.equal(home.match(/role="tabpanel"[^>]* hidden>/g).length, 2, "only the first tab panel starts visible");
  assert.equal(home.match(/<details>/g).length, 6, "the FAQ has six questions");
  assert.match(home, /data-copy="npx men-pack init my-api"/);
  for (const value of ["express", "fastify", "nestjs", "mongodb", "postgresql", "sqlite", "typescript", "javascript"]) {
    assert.match(home, new RegExp(`<input type="radio" name="[a-z]+" value="${value}"`));
  }
  assert.match(home, /id="picker-command"/);
  assert.match(home, /API docs that keep up with your code/);
  assert.doesNotMatch(home, /class="sidebar"[^>]*>\s*<nav class="side-nav">\s*<\/nav>/);
});

test("doc pages render labeled, copyable code blocks, tables and navigation", () => {
  const page = fs.readFileSync(path.join(site, "docs/getting-started.html"), "utf8");
  assert.match(page, /<h1 class="page-title">Getting started<\/h1>/);
  assert.match(page, /<figcaption><span>Terminal<\/span><button class="copy-button" type="button" data-copy-code/);
  assert.match(page, /<figure class="code-block code-output">\s*<figcaption><span>Output<\/span>/);
  assert.match(page, /<span class="line line-command">npx men-pack init my-api<\/span>/);
  assert.match(page, /<nav class="toc" aria-label="On this page">/);
  assert.match(page, /<h2 id="requirements"><a class="heading-anchor" href="#requirements"/);
  assert.match(page, /class="pager-link pager-next" href="\.\/cli-reference\.html"/);
  assert.match(page, /<details class="toc-mobile"><summary>On this page<\/summary>/);
  assert.match(page, /href="https:\/\/github\.com\/dhiraj2105\/men-pack\/edit\/main\/docs\/getting-started\.md"/);

  const reference = fs.readFileSync(path.join(site, "docs/cli-reference.html"), "utf8");
  assert.match(reference, /<div class="table-wrap"><table>/);
  assert.match(reference, /<span class="line line-continued">[^\n]*--framework<\/span> nestjs/);
  assert.doesNotMatch(reference, /<pre><code class="language-/, "every fence goes through the code block renderer");

  const stacks = fs.readFileSync(path.join(site, "docs/supported-stacks.html"), "utf8");
  assert.match(stacks, /<figcaption><span>Project layout<\/span>/);
});

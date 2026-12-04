import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageVersion = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
const docsDirectory = path.join(root, "docs");
const siteDirectory = path.join(root, "site");
const siteUrl = "https://dhiraj2105.github.io/men-pack/";
const pages = [
  { source: null, route: "index.html", title: "Home", section: "Home", nav: false },
  { source: "README.md", route: "index.html", title: "Overview", section: "Start here" },
  { source: "getting-started.md", route: "getting-started.html", title: "Getting started", section: "Start here" },
  { source: "cli-reference.md", route: "cli-reference.html", title: "CLI reference", section: "Start here" },
  { source: "supported-stacks.md", route: "supported-stacks.html", title: "Supported stacks", section: "Build" },
  { source: "resource-generation.md", route: "resource-generation.html", title: "Resource generation", section: "Build" },
  { source: "api-docs.md", route: "api-docs.html", title: "Interactive API docs", section: "Build" },
  { source: "ai-agents.md", route: "ai-agents.html", title: "AI & automation", section: "Build" },
  { source: "ci-and-publishing.md", route: "ci-and-publishing.html", title: "CI & publishing", section: "Contribute" },
  { source: "../AGENTS.md", route: "agents.html", title: "Contributor guide", section: "Contribute" },
];
const docPages = pages.filter((page) => page.source !== null);

const escapeHtml = (value) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const readSource = (source) => fs.readFileSync(path.resolve(docsDirectory, source), "utf8");

const getDescription = (markdown) => {
  const paragraph = markdown
    .split(/\r?\n/)
    .find((line) => line.trim() && !line.startsWith("#") && !line.startsWith(">"));
  return paragraph?.replace(/[*`]/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").slice(0, 155) ??
    "Documentation for men-pack, the Node.js backend scaffolding CLI.";
};

const rewriteLinks = (html) =>
  html
    .replace(/href="([^"]+)\.md(#[^"]*)?"/g, 'href="$1.html$2"')
    .replaceAll('href="../AGENTS.html"', 'href="./agents.html"')
    .replace(/<a href="https?:\/\/([^"]+)">/g, '<a href="https://$1" target="_blank" rel="noopener noreferrer">');

// Minimal syntax highlighting, applied at build time so pages ship no highlighter.
const tokenPatterns = {
  sh: { pattern: /(\s#.*$)|("(?:[^"\\]|\\.)*"|'[^']*')|((?:^|\s)--?[A-Za-z][\w-]*)/gm, classes: ["comment", "string", "flag"] },
  js: {
    pattern:
      /(\/\/.*$)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(import|from|export|default|const|let|async|await|return|function|new|class|if|else|require|type|interface|extends)\b|(@[A-Za-z]+)|\b(\d+(?:\.\d+)?|true|false|null|undefined)\b/gm,
    classes: ["comment", "string", "keyword", "decorator", "number"],
  },
  json: { pattern: /("(?:[^"\\]|\\.)*")(?=\s*:)|("(?:[^"\\]|\\.)*")|\b(-?\d+(?:\.\d+)?|true|false|null)\b/g, classes: ["key", "string", "number"] },
};

const highlight = (code, language) => {
  const rules = tokenPatterns[language];
  if (!rules) return escapeHtml(code);
  let html = "";
  let last = 0;
  for (const match of code.matchAll(rules.pattern)) {
    const group = match.slice(1).findIndex((value) => value !== undefined);
    html += escapeHtml(code.slice(last, match.index));
    html += `<span class="tok-${rules.classes[group]}">${escapeHtml(match[0])}</span>`;
    last = match.index + match[0].length;
  }
  return html + escapeHtml(code.slice(last));
};

/** Shell blocks get a prompt per command line; the prompt is CSS, so copying skips it. */
const renderShell = (code) => {
  let continued = false;
  return code
    .split("\n")
    .map((line) => {
      const comment = line.trimStart().startsWith("#");
      const kind = comment ? "comment" : continued ? "continued" : line.trim() ? "command" : "blank";
      continued = !comment && line.trimEnd().endsWith("\\");
      return `<span class="line line-${kind}">${comment ? escapeHtml(line) : highlight(line, "sh")}</span>`;
    })
    .join("\n");
};

const languageLabels = { sh: "Terminal", bash: "Terminal", json: "JSON", ts: "TypeScript", js: "JavaScript", text: "Text", yaml: "YAML" };
const languageAliases = { bash: "sh", ts: "js", typescript: "js", javascript: "js" };

/** Code fences accept `output` and `title="..."` after the language, e.g. ```json output. */
const renderCode = ({ text, lang = "" }) => {
  const [language = "", ...flags] = lang.trim().split(/\s+/);
  const meta = flags.join(" ");
  const isOutput = /\boutput\b/.test(meta);
  const title = meta.match(/title="([^"]+)"/)?.[1];
  const label = title ?? (isOutput ? "Output" : languageLabels[language] ?? (language ? language.toUpperCase() : "Code"));
  const grammar = languageAliases[language] ?? language;
  const body = grammar === "sh" && !isOutput ? renderShell(text) : highlight(text, grammar);
  const kind = isOutput ? "output" : grammar === "sh" ? "terminal" : "source";
  return `<figure class="code-block code-${kind}">
<figcaption><span>${escapeHtml(label)}</span><button class="copy-button" type="button" data-copy-code aria-label="Copy ${escapeHtml(label.toLowerCase())}">Copy</button></figcaption>
<pre><code>${body}</code></pre>
</figure>\n`;
};

const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z]+;/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "section";

const renderMarkdown = (markdown) => {
  const headings = [];
  const used = new Set();
  const marked = new Marked({
    gfm: true,
    breaks: false,
    renderer: {
      code: renderCode,
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        if (depth === 1) return `<h1 class="page-title">${html}</h1>\n`;
        let id = slugify(html);
        for (let index = 2; used.has(id); index += 1) id = `${slugify(html)}-${index}`;
        used.add(id);
        if (depth === 2) headings.push({ id, html });
        return `<h${depth} id="${id}"><a class="heading-anchor" href="#${id}" aria-label="Link to this section">#</a>${html}</h${depth}>\n`;
      },
    },
  });
  const html = rewriteLinks(marked.parse(markdown))
    .replaceAll("<table>", '<div class="table-wrap"><table>')
    .replaceAll("</table>", "</table></div>");
  return { html, headings };
};

const toSearchText = (markdown) =>
  markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_~|-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const navMarkup = (currentPage, assetPrefix) =>
  [...new Set(docPages.map((page) => page.section))]
    .map((section) => {
      const links = docPages
        .filter((page) => page.section === section)
        .map((page) => {
          const current = page === currentPage ? ' aria-current="page"' : "";
          return `<a class="nav-link${current ? " is-active" : ""}" href="${assetPrefix}docs/${page.route}"${current}>${escapeHtml(page.title)}</a>`;
        })
        .join("\n");
      return `<div class="nav-group"><p class="nav-label">${section}</p>${links}</div>`;
    })
    .join("\n");

const tocMarkup = (headings) =>
  headings.length < 2
    ? ""
    : `<nav class="toc" aria-label="On this page"><p>On this page</p>${headings
        .map((heading) => `<a href="#${heading.id}">${heading.html}</a>`)
        .join("")}</nav>`;

const tocMobileMarkup = (headings) =>
  headings.length < 2
    ? ""
    : `<details class="toc-mobile"><summary>On this page</summary><nav aria-label="On this page">${headings
        .map((heading) => `<a href="#${heading.id}">${heading.html}</a>`)
        .join("")}</nav></details>`;

const editUrl = (page) =>
  `https://github.com/dhiraj2105/men-pack/edit/main/${path.posix.normalize(`docs/${page.source}`)}`;

const pagerMarkup = (page) => {
  const index = docPages.indexOf(page);
  const link = (target, direction) =>
    target
      ? `<a class="pager-link pager-${direction}" href="./${target.route}"><small>${direction === "prev" ? "Previous" : "Next"}</small><span>${escapeHtml(target.title)}</span></a>`
      : "<span></span>";
  return index < 0
    ? ""
    : `<p class="edit-link"><a href="${editUrl(page)}" target="_blank" rel="noopener noreferrer">Edit this page on GitHub</a></p><nav class="pager" aria-label="Previous and next pages">${link(docPages[index - 1], "prev")}${link(docPages[index + 1], "next")}</nav>`;
};

const renderPage = ({ page, description, content, headings, assetPrefix }) => {
  const isHome = page.source === null;
  const canonical = `${siteUrl}${isHome ? "" : `docs/${page.route}`}`;
  const template = fs.readFileSync(path.join(docsDirectory, "site", "page.html"), "utf8");
  const values = {
    TITLE: escapeHtml(isHome ? "Node.js APIs, ready on day one" : page.title),
    DESCRIPTION: escapeHtml(description),
    VERSION: escapeHtml(packageVersion),
    CANONICAL: canonical,
    ASSET_PREFIX: assetPrefix,
    BODY_CLASS: isHome ? "is-home" : "is-doc",
    ARTICLE_CLASS: isHome ? "home" : "prose",
    NAV: navMarkup(page, assetPrefix),
    TOC: isHome ? "" : tocMarkup(headings),
    TOC_MOBILE: isHome ? "" : tocMobileMarkup(headings),
    PAGER: isHome ? "" : pagerMarkup(page),
    CONTENT: content,
  };
  // A replacer function keeps `$&`-style sequences in page content literal.
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (placeholder, key) => values[key] ?? placeholder);
};

fs.rmSync(siteDirectory, { recursive: true, force: true });
fs.mkdirSync(path.join(siteDirectory, "docs", "schemas"), { recursive: true });
fs.mkdirSync(path.join(siteDirectory, "assets"), { recursive: true });

for (const page of pages) {
  const isHome = page.source === null;
  const markdown = isHome ? "" : readSource(page.source);
  const { html, headings } = isHome
    ? { html: fs.readFileSync(path.join(docsDirectory, "site", "home.html"), "utf8"), headings: [] }
    : renderMarkdown(markdown);
  const description = isHome
    ? "men-pack creates a ready-to-run Express, Fastify or NestJS API with a database, security defaults, tests and live API docs, in one command."
    : getDescription(markdown);
  const output = isHome ? path.join(siteDirectory, page.route) : path.join(siteDirectory, "docs", page.route);
  fs.writeFileSync(
    output,
    renderPage({ page, description, content: html, headings, assetPrefix: isHome ? "" : "../" }),
  );
}

const searchIndex = docPages.map((page) => {
  const markdown = readSource(page.source);
  return {
    title: page.title,
    url: `docs/${page.route}`,
    excerpt: getDescription(markdown),
    text: toSearchText(markdown),
  };
});
fs.writeFileSync(path.join(siteDirectory, "search-index.json"), `${JSON.stringify(searchIndex)}\n`);
fs.copyFileSync(
  path.join(docsDirectory, "schemas", "cli-result.schema.json"),
  path.join(siteDirectory, "docs", "schemas", "cli-result.schema.json"),
);
const llms = fs
  .readFileSync(path.join(root, "llms.txt"), "utf8")
  .replaceAll("(docs/README.md)", "(docs/index.html)")
  .replace(/\(docs\/([^)]*)\.md\)/g, "(docs/$1.html)");
fs.writeFileSync(path.join(siteDirectory, "llms.txt"), llms);
fs.writeFileSync(path.join(siteDirectory, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${siteUrl}sitemap.xml\n`);
fs.writeFileSync(
  path.join(siteDirectory, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
    .map((page) => `  <url><loc>${siteUrl}${page.source === null ? "" : `docs/${page.route}`}</loc></url>`)
    .join("\n")}\n</urlset>\n`,
);
for (const asset of ["favicon.svg", "site.css", "site.js"]) {
  fs.copyFileSync(path.join(docsDirectory, "site", asset), path.join(siteDirectory, "assets", asset));
}

console.log(`Built ${pages.length} documentation pages in ${path.relative(root, siteDirectory)}/`);

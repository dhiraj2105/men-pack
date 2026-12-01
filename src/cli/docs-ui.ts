// Assets for the generated /docs page. They are embedded in generated code as template
// literals, so they must not contain backticks, "${" or backslashes (enforced by tests).

export const docsHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>API docs</title>
<link rel="icon" href="data:,">
<style>
:root{color-scheme:light dark;--bg:#f6f7f9;--card:#fff;--text:#1d2129;--muted:#5d6675;--line:#e2e5ea;--accent:#4f46e5;--on:#fff;--get:#0f7b4d;--post:#2563eb;--put:#b45309;--patch:#7c3aed;--delete:#c2410c;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
@media (prefers-color-scheme:dark){:root{--bg:#111318;--card:#1a1d24;--text:#e7e9ee;--muted:#9aa3b2;--line:#2b2f39;--accent:#8b85ff;--on:#111318;--get:#34d399;--post:#60a5fa;--put:#fbbf24;--patch:#c4b5fd;--delete:#fb923c}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font-size:15px;line-height:1.5}
header{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;padding:14px 24px;background:var(--card);border-bottom:1px solid var(--line)}
header h1{margin:0;font-size:18px}
header small{color:var(--muted)}
header a{color:var(--accent);font-size:13px}
#filter{margin-left:auto;width:auto;min-width:240px}
main{max-width:980px;margin:0 auto;padding:12px 24px 48px}
h2{margin:28px 0 10px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
details{margin-bottom:10px;background:var(--card);border:1px solid var(--line);border-radius:10px}
summary{display:flex;gap:12px;align-items:center;padding:11px 16px;cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}
.method{flex:none;width:68px;padding:2px 0;border-radius:6px;text-align:center;font:700 12px ui-monospace,Menlo,monospace;color:var(--on)}
.get{background:var(--get)}.post{background:var(--post)}.put{background:var(--put)}.patch{background:var(--patch)}.delete{background:var(--delete)}
.path{font:600 14px ui-monospace,Menlo,monospace;word-break:break-all}
.summary{color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.panel{padding:4px 16px 16px;border-top:1px solid var(--line)}
.panel p{margin:12px 0 0;color:var(--muted)}
label{display:block;margin:12px 0 4px;font-size:13px;font-weight:600}
input,textarea{width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:inherit;font:13px ui-monospace,Menlo,monospace}
textarea{min-height:120px;resize:vertical}
button{margin-top:14px;padding:8px 16px;border:0;border-radius:8px;background:var(--accent);color:var(--on);font:600 14px system-ui,sans-serif;cursor:pointer}
button:disabled{opacity:.6;cursor:progress}
pre{margin:8px 0 0;padding:12px;max-height:360px;overflow:auto;border:1px solid var(--line);border-radius:8px;background:var(--bg);font:13px ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-word}
.status{margin-top:14px;font-size:13px;color:var(--muted)}
.ok{color:var(--get)}.err{color:var(--delete)}
</style>
</head>
<body>
<header><h1 id="title">API docs</h1><small id="version"></small><a href="/openapi.json">openapi.json</a><input id="filter" type="search" placeholder="Filter endpoints" aria-label="Filter endpoints"></header>
<main id="app"><p class="status">Loading…</p></main>
<script src="/docs/app.js"></script>
</body>
</html>
`;

export const docsScript = `"use strict";
(() => {
  const app = document.getElementById("app");
  const filter = document.getElementById("filter");
  const bodyMethods = ["post", "put", "patch"];

  const el = (tag, props = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "text") node.textContent = value;
      else node.setAttribute(key, value);
    }
    for (const child of children) if (child) node.append(child);
    return node;
  };

  const sample = (schema, depth = 0) => {
    if (!schema || typeof schema !== "object" || depth > 5) return {};
    if (Array.isArray(schema.examples) && schema.examples.length > 0) return schema.examples[0];
    if ("example" in schema) return schema.example;
    if ("default" in schema) return schema.default;
    if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0];
    const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
    if (type === "object" || schema.properties) {
      const result = {};
      for (const [key, value] of Object.entries(schema.properties || {})) result[key] = sample(value, depth + 1);
      return result;
    }
    if (type === "array") return schema.items ? [sample(schema.items, depth + 1)] : [];
    if (type === "integer" || type === "number") return 0;
    if (type === "boolean") return false;
    if (type === "string") return "string";
    return null;
  };

  const pretty = (text) => {
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      return text;
    }
  };

  const operationCard = (path, method, operation) => {
    const parameters = (operation.parameters || []).map((parameter) => {
      const input = el("input", { placeholder: parameter.required ? "required" : "optional" });
      const node = el("div", {}, [el("label", { text: parameter.name + " (" + parameter.in + ")" }), input]);
      return { parameter, input, node };
    });
    const content = operation.requestBody && operation.requestBody.content;
    const bodySchema = content && content["application/json"] && content["application/json"].schema;
    const body = bodyMethods.includes(method) ? el("textarea", { spellcheck: "false", "aria-label": "JSON request body" }) : null;
    if (body) body.value = JSON.stringify(sample(bodySchema || { type: "object" }), null, 2);
    const send = el("button", { type: "button", text: "Send request" });
    const status = el("div", { class: "status", role: "status" });
    const output = el("pre", { hidden: "" });
    const responses = Object.entries(operation.responses || {}).flatMap(([code, response]) => {
      const schema = response.content && response.content["application/json"] && response.content["application/json"].schema;
      if (!schema && code === "default") return [];
      return el("div", {}, [
        el("label", { text: "Response " + code + (response.description ? " · " + response.description : "") }),
        schema ? el("pre", { text: JSON.stringify(schema, null, 2) }) : null,
      ]);
    });

    send.addEventListener("click", async () => {
      let url = path;
      const query = new URLSearchParams();
      for (const { parameter, input } of parameters) {
        const value = input.value.trim();
        if (!value) {
          if (!parameter.required) continue;
          status.className = "status err";
          status.textContent = parameter.name + " is required.";
          return;
        }
        if (parameter.in === "path") url = url.replace("{" + parameter.name + "}", encodeURIComponent(value));
        else if (parameter.in === "query") query.append(parameter.name, value);
      }
      const init = { method: method.toUpperCase(), headers: {} };
      if (body && body.value.trim()) {
        try {
          JSON.parse(body.value);
        } catch {
          status.className = "status err";
          status.textContent = "The request body is not valid JSON.";
          return;
        }
        init.headers["content-type"] = "application/json";
        init.body = body.value;
      }
      const target = url + (query.toString() ? "?" + query.toString() : "");
      send.disabled = true;
      status.className = "status";
      status.textContent = "Sending…";
      const started = performance.now();
      try {
        const response = await fetch(target, init);
        const text = await response.text();
        const elapsed = Math.round(performance.now() - started);
        status.className = "status " + (response.ok ? "ok" : "err");
        status.textContent = init.method + " " + target + " → " + response.status + " " + response.statusText + " in " + elapsed + " ms";
        output.textContent = text ? pretty(text) : "(empty response)";
        output.hidden = false;
      } catch (error) {
        status.className = "status err";
        status.textContent = "Request failed: " + error.message;
      } finally {
        send.disabled = false;
      }
    });

    const card = el("details", {}, [
      el("summary", {}, [
        el("span", { class: "method " + method, text: method.toUpperCase() }),
        el("span", { class: "path", text: path }),
        el("span", { class: "summary", text: operation.summary || "" }),
      ]),
      el("div", { class: "panel" }, [
        operation.description ? el("p", { text: operation.description }) : null,
        ...parameters.map((item) => item.node),
        body ? el("label", { text: "Request body (JSON)" }) : null,
        body,
        ...responses,
        send,
        status,
        output,
      ]),
    ]);
    card.dataset.search = (method + " " + path + " " + (operation.summary || "")).toLowerCase();
    return card;
  };

  const render = (spec) => {
    document.getElementById("title").textContent = spec.info.title;
    document.getElementById("version").textContent = "v" + spec.info.version;
    document.title = spec.info.title + " · API docs";
    const groups = new Map();
    for (const [path, operations] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(operations)) {
        const tag = (operation.tags && operation.tags[0]) || "default";
        if (!groups.has(tag)) groups.set(tag, []);
        groups.get(tag).push(operationCard(path, method, operation));
      }
    }
    app.replaceChildren();
    if (groups.size === 0) app.append(el("p", { class: "status", text: "No routes are registered yet." }));
    for (const [tag, cards] of groups) {
      const section = el("section", {}, [el("h2", { text: tag }), ...cards]);
      app.append(section);
    }
  };

  filter.addEventListener("input", () => {
    const term = filter.value.trim().toLowerCase();
    for (const section of app.querySelectorAll("section")) {
      let visible = 0;
      for (const card of section.querySelectorAll("details")) {
        card.hidden = term !== "" && !card.dataset.search.includes(term);
        if (!card.hidden) visible += 1;
      }
      section.hidden = visible === 0;
    }
  });

  fetch("/openapi.json")
    .then((response) => {
      if (!response.ok) throw new Error("GET /openapi.json returned " + response.status);
      return response.json();
    })
    .then(render)
    .catch((error) => {
      app.replaceChildren(el("p", { class: "status err", text: "Could not load the API description: " + error.message }));
    });
})();
`;

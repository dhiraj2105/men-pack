const root = document.documentElement;
const scriptUrl = document.querySelector('script[src*="site.js"]')?.src;
const siteRoot = scriptUrl ? new URL("../", scriptUrl) : new URL("./", document.baseURI);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, reducedMotion.matches ? 0 : ms));
const announcer = document.querySelector("#announcer");
const announce = (message) => {
  if (!announcer) return;
  announcer.textContent = "";
  window.setTimeout(() => (announcer.textContent = message), 40);
};
const el = (tag, props = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
};

/* Theme */
const themeButton = document.querySelector("#theme-toggle");
const setTheme = (theme) => {
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  themeButton?.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#14171d" : "#f6f7f9");
};
setTheme(root.dataset.theme || "light");
themeButton?.addEventListener("click", () => {
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem("men-pack-theme", next);
  } catch {
    // Theme switching still works when storage is unavailable.
  }
  setTheme(next);
});

/* Current section in the top bar */
for (const link of document.querySelectorAll(".top-links a")) {
  if (new URL(link.href).pathname === location.pathname) link.setAttribute("aria-current", "page");
}

/* Scroll: top bar shadow, reading progress and back-to-top, batched per frame */
const progress = document.querySelector("#progress");
const toTop = document.querySelector("#to-top");
let ticking = false;
const onScroll = () => {
  ticking = false;
  const y = window.scrollY;
  document.body.classList.toggle("is-scrolled", y > 8);
  const max = document.documentElement.scrollHeight - window.innerHeight;
  progress?.style.setProperty("--read", max > 0 ? String(Math.min(1, y / max)) : "0");
  if (toTop) toTop.hidden = y < 900;
};
window.addEventListener("scroll", () => {
  if (!ticking) {
    ticking = true;
    window.requestAnimationFrame(onScroll);
  }
}, { passive: true });
onScroll();
toTop?.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
  document.querySelector(".brand")?.focus({ preventScroll: true });
});

/* Mobile navigation */
const menuToggle = document.querySelector("#menu-toggle");
const menuClose = document.querySelector("#menu-close");
const backdrop = document.querySelector("#mobile-backdrop");
const setMenu = (open, restoreFocus = true) => {
  if (open === document.body.classList.contains("menu-open")) return;
  document.body.classList.toggle("menu-open", open);
  if (backdrop) backdrop.hidden = !open;
  menuToggle?.setAttribute("aria-expanded", String(open));
  if (open) window.setTimeout(() => menuClose?.focus(), 50);
  else if (restoreFocus) menuToggle?.focus();
};
menuToggle?.addEventListener("click", () => setMenu(true));
menuClose?.addEventListener("click", () => setMenu(false));
backdrop?.addEventListener("click", () => setMenu(false));
document.querySelectorAll(".sidebar .nav-link").forEach((link) => link.addEventListener("click", () => setMenu(false, false)));

/* Copy buttons: data-copy holds the text; data-copy-code copies the block's code. */
const copy = async (button, text) => {
  window.clearTimeout(Number(button.dataset.timer));
  const label = button.dataset.label ?? button.textContent;
  button.dataset.label = label;
  button.classList.remove("is-copied", "is-failed");
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
    button.classList.add("is-copied");
    announce("Copied to the clipboard.");
  } catch {
    button.textContent = "Press Ctrl+C";
    button.classList.add("is-failed");
    const code = button.closest("figure, .command-box, .picker-command")?.querySelector("code");
    if (code) window.getSelection()?.selectAllChildren(code);
    announce("Copying is blocked. The text is selected; press Ctrl+C to copy it.");
  }
  button.dataset.timer = String(window.setTimeout(() => {
    button.textContent = label;
    button.classList.remove("is-copied", "is-failed");
  }, 1600));
};
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-copy], [data-copy-code]");
  if (!button) return;
  const text = button.hasAttribute("data-copy")
    ? button.dataset.copy
    : button.closest("figure")?.querySelector("code")?.textContent ?? "";
  copy(button, text.replace(/\n$/, ""));
});

/* Home: stack picker. The command retypes and new files slide in. */
const picker = document.querySelector(".picker");
if (picker) {
  const commandEl = document.querySelector("#picker-command");
  const treeEl = document.querySelector("#picker-tree");
  const copyButton = document.querySelector("#picker-copy");
  const names = { express: "Express", fastify: "Fastify", nestjs: "NestJS" };
  const drivers = { mongodb: "MongoDB through Mongoose", postgresql: "PostgreSQL through pg", sqlite: "SQLite through better-sqlite3" };
  const envVar = { mongodb: "MONGODB_URI", postgresql: "DATABASE_URL", sqlite: "SQLITE_PATH" };
  const value = (name) => picker.querySelector(`input[name="${name}"]:checked`).value;
  let previous = new Set([...treeEl.querySelectorAll("span")].map((span) => span.textContent));
  let run = 0;

  const files = (framework, database, language) => {
    const ext = language === "typescript" ? "ts" : "js";
    const testTool = framework === "fastify" ? "Fastify inject" : "supertest";
    const list = framework === "nestjs"
      ? [
          [`src/app.module.${ext}`, "Root module where resources are registered"],
          [`src/app.controller.${ext}`, "Health endpoint"],
          [`src/server.${ext}`, "Helmet, CORS, rate limit, clean shutdown"],
        ]
      : [
          [`src/app.${ext}`, `${names[framework]} app, Helmet, CORS, rate limit`],
          [`src/server.${ext}`, "Starts after the database check, shuts down cleanly"],
        ];
    list.push(
      [`src/config/database.${ext}`, drivers[database]],
      [`src/api-docs.${ext}`, "Live docs at /docs and /openapi.json"],
      [`test/health.test.${ext}`, `node:test with ${testTool}`],
      [`test/api-docs.test.${ext}`, "Checks the docs endpoints"],
    );
    if (database !== "sqlite") list.push(["docker-compose.yml", database === "mongodb" ? "Local MongoDB" : "Local PostgreSQL"]);
    list.push([".env.example", `PORT, CORS_ORIGIN, ${envVar[database]}, API_DOCS`]);
    if (language === "typescript") list.push(["tsconfig.json", "Strict TypeScript build to dist/"]);
    list.push(["package.json", "dev, build, start, test and lint scripts"]);
    return list;
  };

  const render = async () => {
    const token = ++run;
    const framework = value("framework");
    const database = value("database");
    const language = value("language");
    const command = `npx men-pack init my-api -f ${framework} -d ${database} -l ${language}`;
    copyButton.dataset.copy = command;
    const list = files(framework, database, language);
    let added = 0;
    treeEl.replaceChildren(
      ...list.map(([file, note]) => {
        const item = el("li", {}, [el("span", { text: file }), el("em", { text: note })]);
        if (!previous.has(file)) {
          item.className = "is-new";
          item.style.animationDelay = `${added++ * 40}ms`;
        }
        return item;
      }),
    );
    previous = new Set(list.map(([file]) => file));
    announce(`Command: ${command}. ${list.length} files.`);
    if (reducedMotion.matches) {
      commandEl.textContent = command;
      return;
    }
    const prefix = "npx men-pack init my-api ";
    const caret = el("span", { className: "caret", "aria-hidden": "true" });
    commandEl.after(caret);
    for (let index = prefix.length; index <= command.length; index += 2) {
      if (token !== run) {
        caret.remove();
        return;
      }
      commandEl.textContent = command.slice(0, index);
      await wait(14);
    }
    commandEl.textContent = command;
    await wait(500);
    caret.remove();
  };
  picker.addEventListener("change", render);
}

/* Home: the setup checklist ticks itself off once it is on screen */
const checklist = document.querySelector("#checklist");
if (checklist) {
  checklist.querySelectorAll("li").forEach((item, index) => item.style.setProperty("--i", String(index)));
  if ("IntersectionObserver" in window && !reducedMotion.matches) {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        checklist.classList.add("is-done");
        observer.disconnect();
      }
    }, { threshold: 0.12 });
    observer.observe(checklist);
  } else {
    checklist.classList.add("is-done");
  }
}

/* Home: simulated /docs preview with loading, success, empty and error states */
const preview = document.querySelector(".docs-preview");
if (preview) {
  const users = [];
  const responses = {
    list: () => [200, "OK", { data: users }, users.length ? "" : "No users yet. Send the POST request to create one."],
    health: () => [200, "OK", { status: "ok" }, ""],
    create: (op) => {
      try {
        const body = JSON.parse(op.querySelector("textarea").value);
        users.push(body);
        return [201, "Created", { data: body }, ""];
      } catch {
        return [400, "Bad Request", { error: "The request body is not valid JSON." }, "Fix the JSON and send the request again."];
      }
    },
  };
  preview.querySelectorAll(".op").forEach((op) => {
    const row = op.querySelector(".op-row");
    const panel = op.querySelector(".op-panel");
    row.addEventListener("click", () => {
      const open = row.getAttribute("aria-expanded") !== "true";
      row.setAttribute("aria-expanded", String(open));
      panel.hidden = !open;
    });
    const send = panel.querySelector(".send");
    send.addEventListener("click", async () => {
      if (send.getAttribute("aria-busy") === "true") return;
      send.setAttribute("aria-busy", "true");
      send.replaceChildren(el("span", { className: "spinner", "aria-hidden": "true" }), "Sending");
      await wait(420 + Math.random() * 260);
      const [code, text, body, note] = responses[op.dataset.op](op);
      const parts = [
        el("div", { className: `result-status${code >= 400 ? " is-error" : ""}` }, [el("b", { text: String(code) }), `${text} in ${6 + Math.round(Math.random() * 14)} ms`]),
        el("pre", { text: JSON.stringify(body, null, 2) }),
      ];
      if (note) parts.push(el("p", { className: "result-note", text: note }));
      panel.querySelector(".op-result").replaceChildren(...parts);
      send.textContent = "Send request";
      send.removeAttribute("aria-busy");
    });
  });
}

/* Home: command tabs with a sliding indicator */
const tabs = [...document.querySelectorAll('[role="tab"]')];
const indicator = document.querySelector(".tab-indicator");
const moveIndicator = (tab) => {
  if (!indicator || !tab) return;
  indicator.style.width = `${tab.offsetWidth}px`;
  indicator.style.height = `${tab.offsetHeight}px`;
  indicator.style.transform = `translate(${tab.offsetLeft}px, ${tab.offsetTop}px)`;
};
const selectTab = (tab, focus = false) => {
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute("aria-selected", String(selected));
    item.tabIndex = selected ? 0 : -1;
    document.getElementById(item.getAttribute("aria-controls")).hidden = !selected;
  }
  moveIndicator(tab);
  if (focus) tab.focus();
};
tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    const moves = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    selectTab(tabs[(moves[event.key] + tabs.length) % tabs.length], true);
  });
});
if (tabs.length) {
  const selected = tabs.find((tab) => tab.getAttribute("aria-selected") === "true");
  moveIndicator(selected);
  document.fonts?.ready.then(() => moveIndicator(tabs.find((tab) => tab.getAttribute("aria-selected") === "true")));
  window.addEventListener("resize", () => moveIndicator(tabs.find((tab) => tab.getAttribute("aria-selected") === "true")));
}

/* Docs: highlight the section being read */
const tocLinks = [...document.querySelectorAll(".toc a")];
if (tocLinks.length > 0 && "IntersectionObserver" in window) {
  const byId = new Map(tocLinks.map((link) => [decodeURIComponent(link.hash.slice(1)), link]));
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      tocLinks.forEach((link) => link.classList.remove("is-active"));
      byId.get(entry.target.id)?.classList.add("is-active");
    }
  }, { rootMargin: "-80px 0px -70% 0px" });
  byId.forEach((_link, id) => {
    const heading = document.getElementById(id);
    if (heading) observer.observe(heading);
  });
}
document.querySelectorAll(".toc-mobile a").forEach((link) => link.addEventListener("click", () => link.closest("details").removeAttribute("open")));

/* npm download total on the home page; hidden when it can't be loaded */
const downloads = document.querySelector("#npm-downloads");
if (downloads) {
  fetch(new URL("npm-downloads.json", siteRoot))
    .then((response) => {
      if (!response.ok) throw new Error(`npm download stats returned ${response.status}.`);
      return response.json();
    })
    .then((stats) => {
      if (!Number.isSafeInteger(stats.downloads) || stats.downloads < 0 || !stats.end) {
        throw new Error("npm download stats have an invalid shape.");
      }
      document.querySelector("#npm-download-count").textContent = stats.downloads.toLocaleString();
      document.querySelector("#npm-download-updated").textContent = `through ${stats.end}.`;
    })
    .catch(() => {
      downloads.hidden = true;
    });
}

/* Search: loading, results, empty and error states with keyboard navigation */
const searchInput = document.querySelector("#docs-search");
const searchBox = document.querySelector(".search-box");
const searchResults = document.querySelector("#search-results");
let searchIndex;
let active = -1;
const svgIcon = (paths) => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of paths) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
};
const loadSearchIndex = async () => {
  if (searchIndex) return searchIndex;
  const response = await fetch(new URL("search-index.json", siteRoot));
  if (!response.ok) throw new Error(`Could not load the search index (${response.status}).`);
  searchIndex = await response.json();
  return searchIndex;
};
const setOpen = (open) => {
  searchResults.hidden = !open;
  searchInput.setAttribute("aria-expanded", String(open));
  if (!open) searchInput.removeAttribute("aria-activedescendant");
};
const marked = (text, terms) => {
  const nodes = [];
  const lower = text.toLowerCase();
  let index = 0;
  while (index < text.length) {
    let at = -1;
    let length = 0;
    for (const term of terms) {
      const found = lower.indexOf(term, index);
      if (found !== -1 && (at === -1 || found < at)) [at, length] = [found, term.length];
    }
    if (at === -1) break;
    nodes.push(text.slice(index, at), el("mark", { text: text.slice(at, at + length) }));
    index = at + length;
  }
  nodes.push(text.slice(index));
  return nodes;
};
const state = (icon, title, detail, extra) =>
  el("div", { className: "search-state", role: "status" }, [icon, el("div", {}, [el("strong", { text: title }), detail, ...(extra ? [extra] : [])])]);
const search = async () => {
  const raw = searchInput.value.trim();
  const query = raw.toLowerCase();
  active = -1;
  if (query.length < 2) {
    setOpen(false);
    return;
  }
  setOpen(true);
  if (!searchIndex) searchResults.replaceChildren(el("div", { className: "search-state", role: "status" }, [el("span", { className: "spinner" }), "Loading search"]));
  let index;
  try {
    index = await loadSearchIndex();
  } catch {
    const retry = el("button", { className: "retry", type: "button", text: "Try again" });
    retry.addEventListener("click", search);
    searchResults.replaceChildren(state(svgIcon(["M12 8v5m0 3h.01", "M10.3 3.9 2.6 17.5a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"]), "Search isn't available right now", "The search index didn't load. Check your connection and try again. ", retry));
    return;
  }
  if (searchInput.value.trim().toLowerCase() !== query) return;
  // Light stemming so "generate" also finds "generation".
  const terms = query.split(/\s+/).map((term) => (term.length > 4 ? term.replace(/(?:ing|ion|es|e|s)$/, "") : term));
  const matches = index
    .map((entry) => {
      const title = entry.title.toLowerCase();
      const text = entry.text.toLowerCase();
      const score = terms.reduce((total, term) => {
        if (!`${title} ${text}`.includes(term)) return -Infinity;
        return total + (title.split(term).length - 1) * 5 + (text.split(term).length - 1);
      }, 0);
      return { ...entry, score };
    })
    .filter((entry) => Number.isFinite(entry.score))
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, 7);
  if (matches.length === 0) {
    const chips = el("div", { className: "search-chips" }, ["init", "generate", "docs", "API_DOCS"].map((term) => {
      const chip = el("button", { type: "button", text: term });
      chip.addEventListener("click", () => {
        searchInput.value = term;
        searchInput.focus();
        search();
      });
      return chip;
    }));
    searchResults.replaceChildren(state(svgIcon(["M11 17.5a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z", "m16 16 4.5 4.5M8.5 11h5"]), `No pages match "${raw}"`, "Try a command or setting:", chips));
    return;
  }
  searchResults.replaceChildren(
    el("div", { className: "search-count", role: "status", text: `${matches.length} matching ${matches.length === 1 ? "page" : "pages"}` }),
    ...matches.map((entry, position) =>
      el("a", { className: "search-result", id: `search-result-${position}`, role: "option", href: new URL(entry.url, siteRoot).href }, [
        el("strong", {}, marked(entry.title, terms)),
        el("span", {}, marked(entry.excerpt, terms)),
      ])),
  );
};
const move = (step) => {
  const items = [...searchResults.querySelectorAll(".search-result")];
  if (!items.length) return;
  active = (active + step + items.length) % items.length;
  items.forEach((item, position) => item.classList.toggle("is-active", position === active));
  items[active].scrollIntoView({ block: "nearest" });
  searchInput.setAttribute("aria-activedescendant", items[active].id);
};
searchInput?.addEventListener("input", search);
searchInput?.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    move(event.key === "ArrowDown" ? 1 : -1);
  } else if (event.key === "Enter" && active >= 0) {
    event.preventDefault();
    searchResults.querySelectorAll(".search-result")[active]?.click();
  }
});
searchBox?.addEventListener("click", () => {
  if (window.matchMedia("(max-width: 540px)").matches) {
    searchBox.classList.add("is-open");
    searchInput?.focus();
  }
});
document.addEventListener("click", (event) => {
  if (searchResults && !searchResults.contains(event.target) && !searchBox?.contains(event.target)) {
    setOpen(false);
    searchBox?.classList.remove("is-open");
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setMenu(false);
    if (searchResults && !searchResults.hidden) {
      setOpen(false);
      searchBox?.classList.remove("is-open");
      searchInput.blur();
    }
  }
  const typing = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
  if ((event.key === "/" && !typing) || (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey))) {
    event.preventDefault();
    searchBox?.classList.add("is-open");
    searchInput?.focus();
    searchInput?.select();
  }
});

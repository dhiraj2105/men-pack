const root = document.documentElement;
const scriptUrl = document.querySelector('script[src*="site.js"]')?.src;
const siteRoot = scriptUrl ? new URL("../", scriptUrl) : new URL("./", document.baseURI);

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

/* Mobile navigation */
const menuToggle = document.querySelector("#menu-toggle");
const backdrop = document.querySelector("#mobile-backdrop");
const setMenu = (open) => {
  document.body.classList.toggle("menu-open", open);
  if (backdrop) backdrop.hidden = !open;
  menuToggle?.setAttribute("aria-expanded", String(open));
  menuToggle?.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
};
menuToggle?.addEventListener("click", () => setMenu(!document.body.classList.contains("menu-open")));
backdrop?.addEventListener("click", () => setMenu(false));
document.querySelectorAll(".sidebar .nav-link").forEach((link) => link.addEventListener("click", () => setMenu(false)));

/* Copy buttons: data-copy holds the text; data-copy-code copies the block's code. */
const copy = async (button, text) => {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
    button.classList.add("is-copied");
  } catch {
    button.textContent = "Copy failed";
  }
  window.setTimeout(() => {
    button.textContent = label;
    button.classList.remove("is-copied");
  }, 1500);
};
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-copy], [data-copy-code]");
  if (!button) return;
  const text = button.hasAttribute("data-copy")
    ? button.dataset.copy
    : button.closest("figure")?.querySelector("code")?.textContent ?? "";
  copy(button, text.replace(/\n$/, ""));
});

/* Stack picker on the home page */
const picker = document.querySelector(".picker");
if (picker) {
  const commandEl = document.querySelector("#picker-command");
  const treeEl = document.querySelector("#picker-tree");
  const copyButton = document.querySelector("#picker-copy");
  const names = { express: "Express", fastify: "Fastify", nestjs: "NestJS" };
  const drivers = { mongodb: "MongoDB through Mongoose", postgresql: "PostgreSQL through pg", sqlite: "SQLite through better-sqlite3" };
  const envVar = { mongodb: "MONGODB_URI", postgresql: "DATABASE_URL", sqlite: "SQLITE_PATH" };
  const value = (name) => picker.querySelector(`input[name="${name}"]:checked`).value;
  let previous = new Set();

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

  const render = () => {
    const framework = value("framework");
    const database = value("database");
    const language = value("language");
    const command = `npx men-pack init my-api -f ${framework} -d ${database} -l ${language}`;
    commandEl.textContent = command;
    copyButton.dataset.copy = command;
    const list = files(framework, database, language);
    treeEl.replaceChildren(
      ...list.map(([file, note]) => {
        const item = document.createElement("li");
        const name = document.createElement("span");
        const detail = document.createElement("em");
        name.textContent = file;
        detail.textContent = note;
        if (previous.size > 0 && !previous.has(file)) item.className = "is-new";
        item.append(name, detail);
        return item;
      }),
    );
    previous = new Set(list.map(([file]) => file));
  };
  picker.addEventListener("change", render);
  render();
}

/* Table of contents: highlight the section being read */
const tocLinks = [...document.querySelectorAll(".toc a")];
if (tocLinks.length > 0 && "IntersectionObserver" in window) {
  const byId = new Map(tocLinks.map((link) => [decodeURIComponent(link.hash.slice(1)), link]));
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        tocLinks.forEach((link) => link.classList.remove("is-active"));
        byId.get(entry.target.id)?.classList.add("is-active");
      }
    },
    { rootMargin: "-80px 0px -70% 0px" },
  );
  byId.forEach((_link, id) => {
    const heading = document.getElementById(id);
    if (heading) observer.observe(heading);
  });
}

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

/* Search */
const searchInput = document.querySelector("#docs-search");
const searchBox = document.querySelector(".search-box");
const searchResults = document.querySelector("#search-results");
let searchIndex;
const loadSearchIndex = async () => {
  if (searchIndex) return searchIndex;
  const response = await fetch(new URL("search-index.json", siteRoot));
  if (!response.ok) throw new Error(`Could not load the search index (${response.status}).`);
  searchIndex = await response.json();
  return searchIndex;
};
const showResults = (entries, query) => {
  searchResults.replaceChildren();
  searchResults.hidden = !query;
  if (!query) return;
  const label = document.createElement("div");
  label.className = entries.length ? "search-result-label" : "search-empty";
  label.textContent = entries.length ? `${entries.length} matching pages` : "No pages match. Try a command name such as init or docs.";
  searchResults.append(label);
  for (const entry of entries.slice(0, 7)) {
    const link = document.createElement("a");
    link.className = "search-result";
    link.href = new URL(entry.url, siteRoot).href;
    const title = document.createElement("strong");
    title.textContent = entry.title;
    const excerpt = document.createElement("span");
    excerpt.textContent = entry.excerpt;
    link.append(title, excerpt);
    searchResults.append(link);
  }
};
searchInput?.addEventListener("input", async () => {
  const query = searchInput.value.trim().toLowerCase();
  if (query.length < 2) {
    showResults([], "");
    return;
  }
  try {
    const terms = query.split(/\s+/);
    const matches = (await loadSearchIndex())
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
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
    showResults(matches, query);
  } catch {
    showResults([], query);
  }
});
searchBox?.addEventListener("click", () => {
  if (window.matchMedia("(max-width: 540px)").matches) {
    searchBox.classList.add("is-open");
    searchInput?.focus();
  }
});
document.addEventListener("click", (event) => {
  if (!searchResults?.contains(event.target) && !searchBox?.contains(event.target)) {
    if (searchResults) searchResults.hidden = true;
    searchBox?.classList.remove("is-open");
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setMenu(false);
    if (searchResults) searchResults.hidden = true;
    searchBox?.classList.remove("is-open");
  }
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) {
    event.preventDefault();
    searchInput?.focus();
  }
});

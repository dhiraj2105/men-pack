import path from "node:path";
import { addApiDocs } from "../docs.js";

export interface DocsCommandOptions {
  directory?: string;
  json?: boolean;
}

export const execDocs = (options: DocsCommandOptions): void => {
  const projectPath = path.resolve(options.directory ?? process.cwd());
  const result = addApiDocs(projectPath);

  if (options.json) {
    console.log(JSON.stringify({ ok: true, command: "docs", projectPath, ...result }, null, 2));
    return;
  }

  console.log(`Added interactive API docs (${result.framework} + ${result.language}).`);
  for (const file of result.files) {
    console.log(`  ${file}`);
  }
  if (result.registered) {
    console.log("\nStart the server and open http://localhost:<port>/docs.");
    return;
  }
  console.log("\nRegister them in your app:");
  for (const step of result.nextSteps) {
    console.log(`  - ${step}`);
  }
};

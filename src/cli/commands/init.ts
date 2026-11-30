import path from "node:path";
import {
  askDatabase,
  askFramework,
  askLanguage,
  askProjectName,
} from "./helpers/prompts.js";
import {
  createProject,
  formatStack,
  normalizeOptions,
  planProject,
  type ProjectOptions,
} from "../project.js";

export interface InitCommandOptions {
  framework?: string;
  database?: string;
  language?: string;
  outputDir?: string;
  yes?: boolean;
  dryRun?: boolean;
  json?: boolean;
}

const initResult = (
  options: ProjectOptions,
  projectPath: string,
  files: string[],
  dryRun: boolean,
): string =>
  JSON.stringify(
    {
      ok: true,
      command: "init",
      dryRun,
      name: options.name,
      framework: options.framework,
      database: options.database,
      language: options.language,
      projectPath,
      files,
    },
    null,
    2,
  );

export const execInit = async (
  requestedName: string | undefined,
  options: InitCommandOptions,
): Promise<void> => {
  if (!requestedName && (options.yes || options.json)) {
    throw new Error("Provide a project name when using --yes or --json.");
  }
  if (options.json && !options.yes) {
    const missingOptions = [
      options.framework === undefined ? "--framework" : undefined,
      options.database === undefined ? "--database" : undefined,
      options.language === undefined ? "--language" : undefined,
    ].filter((option) => option !== undefined);
    if (missingOptions.length > 0) {
      throw new Error(
        `JSON mode requires ${missingOptions.join(", ")} or --yes to use defaults.`,
      );
    }
  }
  const name = requestedName ?? (await askProjectName());
  const framework =
    options.framework ?? (options.yes ? "express" : await askFramework());
  const database =
    options.database ?? (options.yes ? "mongodb" : await askDatabase());
  const language =
    options.language ?? (options.yes ? "typescript" : await askLanguage());

  const projectOptions = normalizeOptions({
    name,
    framework,
    database,
    language,
    outputDir: path.resolve(options.outputDir ?? process.cwd()),
  });
  if (options.dryRun) {
    const { projectPath, files } = planProject(projectOptions);
    const fileList = Object.keys(files);
    if (options.json) {
      console.log(initResult(projectOptions, projectPath, fileList, true));
      return;
    }
    console.log(`Would create ${projectOptions.name} (${formatStack(projectOptions)}):`);
    for (const file of fileList) {
      console.log(`  ${file}`);
    }
    return;
  }

  const result = createProject(projectOptions);
  if (options.json) {
    console.log(initResult(projectOptions, result.projectPath, result.files, false));
    return;
  }
  console.log(`Created ${projectOptions.name} (${formatStack(projectOptions)}).`);
  console.log(`\n  cd ${path.relative(process.cwd(), result.projectPath) || "."}`);
  console.log("  npm install");
  console.log("  cp .env.example .env");
  if (projectOptions.database !== "sqlite") {
    console.log("  docker compose up -d");
  }
  console.log("  npm run dev");
};

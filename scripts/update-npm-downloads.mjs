import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getNpmDownloadStats } from "./npm-downloads.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "site", "npm-downloads.json");
const stats = await getNpmDownloadStats();

fs.writeFileSync(output, `${JSON.stringify(stats)}\n`);
console.log(`Updated npm downloads total: ${stats.downloads.toLocaleString()} (through ${stats.end}).`);

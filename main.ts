// Harbor Derby hand-in program.
// Copies game/ and screenshots/ from this repository to the output
// directory and writes dossier.json with the kit's buildDossier library.
// Runs on Node's standard library only; output is byte-for-byte
// deterministic across runs.

import {
  chmodSync, cpSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

// The grader collects /output as a different user, so every file and
// directory handed in must be world-readable.
function makeReadable(path: string): void {
  const stat = statSync(path);
  if (stat.isDirectory()) {
    chmodSync(path, 0o755);
    for (const name of readdirSync(path).sort()) makeReadable(join(path, name));
  } else {
    chmodSync(path, 0o644);
  }
}

const shots = readdirSync(join(repoRoot, "screenshots"))
  .filter((name) => !name.startsWith("."))
  .sort();
if (shots.length < 3 || shots.length > 4) {
  throw new Error(`Harbor Derby needs 3 or 4 screenshots, found ${shots.length}`);
}

mkdirSync(outputDir, { recursive: true });
for (const name of ["game", "screenshots"]) {
  rmSync(join(outputDir, name), { recursive: true, force: true });
  cpSync(join(repoRoot, name), join(outputDir, name), { recursive: true });
  makeReadable(join(outputDir, name));
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);
chmodSync(join(outputDir, "dossier.json"), 0o644);
console.log(
  `Harbor Derby handed in: ${shots.length} screenshots, dossier.json ${dossier.length} bytes`,
);

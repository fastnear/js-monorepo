#!/usr/bin/env node

/*
  Brand spelling audit.

  The brand is spelled `FastNEAR` (post-acquisition, December 2026; FastNEAR is a
  SVRN company). This audit fails when the legacy mixed-case spelling appears as a
  standalone word in prose, comments, strings, docs, examples or the generated
  agent artifacts, so it cannot creep back in.

  Identifiers keep their own casing and never match: exported names such as
  `FastNearRpcError`, `FastNearNetworkId` and `createFastNearWalletSigner` are
  public API, so renaming them would break consumers. The same goes for the
  `X-FastNear-Smoke-Wallet` header and `FASTNEAR_*` / lowercase `fastnear` names.

  Scans git's source files (tracked plus untracked, non-ignored), so a new file is
  caught before it is added and gitignored build output is not.

  Run:
      yarn audit:brand

  See the "Brand wording" rule in CLAUDE.md.
*/

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Built from parts so this file never matches itself.
const LEGACY_SPELLING = ["Fast", "Near"].join("");
const CANONICAL_SPELLING = "FastNEAR";
// Standalone word only: not preceded by an identifier character or "-" (header
// names), not followed by an identifier character.
const LEGACY_WORD = new RegExp(`(?<![A-Za-z0-9_$-])${LEGACY_SPELLING}(?![A-Za-z0-9_$])`);

const TEXT_EXTENSIONS = new Set([
  ".cjs", ".css", ".html", ".js", ".json", ".md", ".mjs", ".ts", ".txt", ".yml", ".yaml",
]);
const EXCLUDE = new Set(["yarn.lock"]);

const files = execFileSync(
  "git",
  ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
  { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
)
  .split("\0")
  .filter((rel) => rel && !EXCLUDE.has(rel) && TEXT_EXTENSIONS.has(path.extname(rel).toLowerCase()));

const findings = [];
for (const rel of files) {
  let source;
  try {
    source = readFileSync(path.join(repoRoot, rel), "utf8");
  } catch {
    continue; // deleted in the working tree but still in the index
  }
  if (!source.includes(LEGACY_SPELLING)) continue;
  source.split("\n").forEach((line, index) => {
    if (LEGACY_WORD.test(line)) {
      findings.push(`  ${rel}:${index + 1}: ${line.trim().slice(0, 140)}`);
    }
  });
}

if (findings.length === 0) {
  console.log(`✓ Brand spelling audit clean (${files.length} files scanned).`);
} else {
  console.log(
    `✗ Brand spelling audit: ${findings.length} line(s) use "${LEGACY_SPELLING}" as a word; write "${CANONICAL_SPELLING}".\n`,
  );
  console.log(findings.join("\n"));
  console.log(
    `\nGenerated files (llms.txt, llms-full.txt, recipes/index.json, README agent sections) are fixed at their source` +
      ` (recipes/source.mjs, scripts/generate-agent-artifacts.mjs), then regenerated with \`yarn generate:agent\`.`,
  );
  console.log(`See the "Brand wording" rule in CLAUDE.md.`);
  process.exitCode = 1;
}

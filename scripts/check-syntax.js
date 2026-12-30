// Syntax-checks every JavaScript file in the project (server, lib, public, scripts). Usage: node scripts/check-syntax.js
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const SKIP = new Set(["node_modules", ".git", "data"]);

function collect(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, out);
    else if (entry.name.endsWith(".js")) out.push(full);
  }
  return out;
}

const files = collect(ROOT);
let failed = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${path.relative(ROOT, file)}\n${String(error.stderr || error.message).trim()}`);
  }
}
console.log(`${files.length - failed} of ${files.length} JavaScript files pass the syntax check.`);
process.exitCode = failed ? 1 : 0;

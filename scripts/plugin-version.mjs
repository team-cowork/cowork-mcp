import { readFileSync, writeFileSync } from "node:fs";

const manifests = [".claude-plugin/plugin.json", ".codex-plugin/plugin.json", ".antigravity-plugin/plugin.json"];
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
for (const path of manifests) {
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  if (manifest.version === version) continue;
  if (process.argv[2] === "--write") {
    manifest.version = version;
    writeFileSync(path, JSON.stringify(manifest, null, 2) + "\n");
  } else {
    throw new Error(`${path} version must match package.json (${version}).`);
  }
}

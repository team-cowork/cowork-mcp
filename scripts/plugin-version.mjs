import { readFileSync, writeFileSync } from "node:fs";

const manifests = [".codex-plugin/plugin.json", ".antigravity-plugin/plugin.json"];
const { version } = JSON.parse(readFileSync(".claude-plugin/plugin.json", "utf8"));
if (typeof version !== "string" || !/^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)$/.test(version)) {
  throw new Error(".claude-plugin/plugin.json must declare a stable SemVer version.");
}
for (const path of manifests) {
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  if (manifest.version === version) continue;
  if (process.argv[2] === "--write") {
    manifest.version = version;
    writeFileSync(path, JSON.stringify(manifest, null, 2) + "\n");
  } else {
    throw new Error(`${path} version must match .claude-plugin/plugin.json (${version}).`);
  }
}

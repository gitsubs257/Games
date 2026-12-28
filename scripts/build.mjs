import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "dist");

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

function copyRecursive(src, dst) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dst, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

copyRecursive(path.join(rootDir, "index.html"), path.join(distDir, "index.html"));
copyRecursive(path.join(rootDir, "src"), path.join(distDir, "src"));
copyRecursive(path.join(rootDir, "shared"), path.join(distDir, "shared"));
copyRecursive(path.join(rootDir, "public", "vendor"), path.join(distDir, "vendor"));
if (fs.existsSync(path.join(rootDir, "public", "models"))) {
  copyRecursive(path.join(rootDir, "public", "models"), path.join(distDir, "models"));
}

console.log("Built Smash Kartz static bundle -> dist/");

// 在 GitHub Actions assemble 阶段组装域名根目录（yapu.studio/）：
// 无论人音版是否开启，始终放置入口门户（portal/index.html、404.html、图标）与全站共享大文件（audio/vocal、art/works、art/skin），
// 并过滤掉已下线教材的门户封面图，保证任何单版/多版组合都能独立上线运行。
import { access, copyFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { EDITION_CATALOG, loadPublishConfig } from "./sync-publish-config.mjs";

const root = path.resolve("dist/client");
const portalRoot = path.resolve("portal");
const publicRoot = path.resolve("public");
const ROOT_ICONS = ["favicon.ico", "favicon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png"];
const SHARED_DIRS = ["audio/vocal", "art/works", "art/skin"];

const cfg = loadPublishConfig(process.cwd());
const disabledArtFiles = new Set(
  EDITION_CATALOG.filter((item) => !cfg[item.key]).map((item) => path.basename(item.art)),
);

await mkdir(root, { recursive: true });
await writeFile(path.join(root, ".nojekyll"), "");

await cp(portalRoot, root, {
  recursive: true,
  filter: (source) => {
    const rel = path.relative(portalRoot, source).split(path.sep).join("/");
    if (rel.startsWith("art/") && disabledArtFiles.has(path.basename(rel))) return false;
    return true;
  },
});

for (const icon of ROOT_ICONS) {
  const src = path.join(publicRoot, icon);
  if (await exists(src)) await copyFile(src, path.join(root, icon));
}
await copyFile(path.join(root, "index.html"), path.join(root, "404.html"));

for (const dir of SHARED_DIRS) {
  const src = path.join(publicRoot, dir);
  if (await exists(src)) {
    const dest = path.join(root, dir);
    await rm(dest, { recursive: true, force: true });
    await cp(src, dest, { recursive: true });
  }
}

const enabledItems = EDITION_CATALOG.filter((item) => cfg[item.key]);
const disabledItems = EDITION_CATALOG.filter((item) => !cfg[item.key]);
if (!enabledItems.length) throw new Error("editions/publish.json 至少需要开启一个教材板块");
const portalHtml = await readFile(path.join(root, "index.html"), "utf8");
for (const item of enabledItems) {
  if (!portalHtml.includes(`href="${item.href}"`)) throw new Error(`门户首页缺少已上线教材链接：${item.href}`);
}
for (const item of disabledItems) {
  if (portalHtml.includes(`href="${item.href}"`)) throw new Error(`门户首页仍包含已下线教材链接：${item.href}`);
  const disabledDir = path.join(root, item.href.replace(/^\/+|\/+$/g, ""));
  if (await exists(disabledDir)) throw new Error(`部署产物中不应存在已下线教材目录：${disabledDir}`);
}
const enabledKeys = enabledItems.map((item) => item.key);
console.log(`PORTAL_ROOT_PREPARED enabled=${enabledKeys.join(",")}`);

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

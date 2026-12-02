// 本地教材版本上下线可视化控制台（仅绑定 127.0.0.1，零外部依赖）。
// 用法：node scripts/edition-manager.mjs   （或直接双击 E:\Projects\芽谱教材上下线控制台.bat）
import http from "node:http";
import { execFileSync } from "node:child_process";
import { EDITION_CATALOG, REPO_ROOT, loadPublishConfig, savePublishConfig, syncPublishConfig } from "./sync-publish-config.mjs";

const PORT = Number(process.env.YAPU_MANAGER_PORT ?? 4399);
const MANAGED_FILES = [
  "editions/publish.json",
  "portal/index.html",
  "app/lib/app/published-editions.json",
];

const PRESETS = [
  { id: "renyin-only", label: "人音社专场（简谱 + 五线谱 + 高中）", keys: ["renyin", "renyin-staff", "gaozhong"] },
  { id: "renjiao-only", label: "人教社专场（简谱 + 五线谱）", keys: ["renjiao", "renjiao-staff"] },
  { id: "xiangyi-only", label: "湘艺社专场", keys: ["xiangyi"] },
  { id: "huacheng-only", label: "花城社专场", keys: ["huacheng"] },
  { id: "sushao-only", label: "苏少社专场", keys: ["sushao"] },
  { id: "all", label: "全部 8 个板块上线", keys: EDITION_CATALOG.map((e) => e.key) },
];

function git(args) {
  return execFileSync("git", ["-C", REPO_ROOT, ...args], { encoding: "utf8" }).trim();
}

function renderHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>芽谱 AI · 教材上下线控制台</title>
<style>
  :root {
    --bg: #F4F7F5; --card: #FFFFFF; --ink: #17221C; --muted: #5B6B62; --line: #DCE5DF;
    --green: #1E7A4A; --green-soft: #E9F5EE; --red: #AF4236; --red-soft: #FCECEB; --amber: #B06A12;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.6 "PingFang SC", "Microsoft YaHei", system-ui, sans-serif; color: var(--ink); background: var(--bg); }
  .wrap { max-width: 920px; margin: 0 auto; padding: 28px 20px 64px; }
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 20px; }
  h1 { margin: 0; font-size: 24px; color: #14432B; }
  .sub { margin: 4px 0 0; font-size: 13.5px; color: var(--muted); }
  .pill { padding: 6px 14px; border-radius: 999px; background: var(--green-soft); color: var(--green); font-weight: 700; font-size: 13.5px; }
  .presets { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 14px 16px; background: var(--card); border: 1px solid var(--line); border-radius: 14px; margin-bottom: 18px; }
  .presets span { font-size: 13px; font-weight: 700; color: var(--muted); margin-right: 4px; }
  .preset-btn { height: 34px; padding: 0 12px; border: 1px solid var(--line); border-radius: 999px; background: #FAFBF9; color: var(--ink); font: 600 13px/1 inherit; cursor: pointer; transition: .15s; }
  .preset-btn:hover { border-color: var(--green); color: var(--green); background: var(--green-soft); }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  @media (max-width: 720px) { .grid { grid-template-columns: 1fr; } }
  .item { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 16px 18px; background: var(--card); border: 1.5px solid var(--line); border-radius: 14px; transition: .18s; }
  .item.is-on { border-color: #9CCDB2; background: #FAFDFB; }
  .item.is-off { opacity: .82; }
  .meta b { display: block; font-size: 17px; color: var(--ink); }
  .meta small { display: block; margin-top: 2px; font-size: 12.5px; color: var(--muted); }
  .meta code { display: inline-block; margin-top: 4px; padding: 1px 7px; border-radius: 6px; background: #EEF3F0; font-size: 12px; color: #365043; }
  .toggle { flex: none; min-width: 112px; height: 44px; padding: 0 16px; border: 1.5px solid transparent; border-radius: 999px; font: 700 15px/1 inherit; cursor: pointer; transition: .15s; }
  .toggle.is-on { background: var(--green-soft); border-color: var(--green); color: var(--green); }
  .toggle.is-on:hover { background: var(--green); color: #fff; }
  .toggle.is-off { background: var(--red-soft); border-color: #E3B3AE; color: var(--red); }
  .toggle.is-off:hover { background: var(--red); color: #fff; }
  .bar { position: sticky; bottom: 16px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-top: 22px; padding: 14px 18px; background: rgba(255,255,255,.96); border: 1px solid var(--line); border-radius: 16px; box-shadow: 0 16px 36px -22px rgba(18,45,30,.45); }
  .actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .btn { height: 42px; padding: 0 20px; border-radius: 999px; font: 700 14.5px/1 inherit; cursor: pointer; border: 1px solid var(--line); background: #fff; color: var(--ink); }
  .btn:hover:not(:disabled) { border-color: var(--green); color: var(--green); }
  .btn.primary { background: var(--green); border-color: var(--green); color: #fff; }
  .btn.primary:hover:not(:disabled) { filter: brightness(1.06); color: #fff; }
  .btn:disabled { opacity: .5; cursor: wait; }
  .dirty-hint { font-size: 13px; color: var(--muted); }
  .dirty-hint.is-dirty { color: var(--amber); font-weight: 700; }
  .log { margin-top: 16px; padding: 14px 16px; border-radius: 12px; background: #17221C; color: #DCECE3; font: 13px/1.65 Consolas, monospace; white-space: pre-wrap; min-height: 76px; }
  .log a { color: #8DE0B4; text-decoration: underline; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>芽谱 AI · 教材版本上下线控制台</h1>
      <p class="sub">点击 ✅ 上线 / ❌ 下线即可切换公开展示与 GitHub Pages 部署范围；已下线教材数据完整保留在仓库，随时可重新打开。</p>
    </div>
    <span class="pill" id="countPill">加载中…</span>
  </header>

  <section class="presets">
    <span>一键出版社专场：</span>
    ${PRESETS.map((p) => `<button type="button" class="preset-btn" data-preset="${p.id}">${p.label}</button>`).join("")}
  </section>

  <section class="grid" id="grid"></section>

  <div class="bar">
    <span class="dirty-hint" id="dirtyHint">已与本地配置同步</span>
    <div class="actions">
      <button type="button" class="btn" id="saveBtn">仅保存本地配置</button>
      <button type="button" class="btn primary" id="publishBtn">保存并一键发布上线 🚀</button>
    </div>
  </div>

  <div class="log" id="log">等待操作…</div>
</div>
<script>
const PRESETS = ${JSON.stringify(PRESETS)};
let catalog = [];
let saved = {};
let draft = {};
let busy = false;

function isDirty() {
  return catalog.some(item => Boolean(draft[item.key]) !== Boolean(saved[item.key]));
}

function render() {
  const onCount = catalog.filter(item => draft[item.key]).length;
  document.getElementById("countPill").textContent = "已选上线：" + onCount + " / " + catalog.length + " 个板块";
  const hint = document.getElementById("dirtyHint");
  if (isDirty()) {
    hint.textContent = "有未保存的开关变动，请点击右侧按钮保存或发布";
    hint.className = "dirty-hint is-dirty";
  } else {
    hint.textContent = "当前开关与本地 editions/publish.json 一致";
    hint.className = "dirty-hint";
  }
  const grid = document.getElementById("grid");
  grid.innerHTML = catalog.map(item => {
    const on = Boolean(draft[item.key]);
    return '<div class="item ' + (on ? 'is-on' : 'is-off') + '">' +
      '<div class="meta"><b>' + item.label + '</b><small>' + item.press + ' · ' + item.foot + '</small><code>' + item.href + '</code></div>' +
      '<button type="button" class="toggle ' + (on ? 'is-on' : 'is-off') + '" data-key="' + item.key + '">' + (on ? '✅ 已上线' : '❌ 已下线') + '</button>' +
      '</div>';
  }).join("");
  document.getElementById("saveBtn").disabled = busy;
  document.getElementById("publishBtn").disabled = busy;
}

document.getElementById("grid").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-key]");
  if (!btn || busy) return;
  const key = btn.getAttribute("data-key");
  const nextVal = !draft[key];
  const nextCount = catalog.filter(item => (item.key === key ? nextVal : draft[item.key])).length;
  if (nextCount < 1) {
    document.getElementById("log").textContent = "⚠ 至少需要保留 1 个上线教材板块，不能全部下线。";
    return;
  }
  draft[key] = nextVal;
  render();
});

document.querySelector(".presets").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-preset]");
  if (!btn || busy) return;
  const preset = PRESETS.find(p => p.id === btn.getAttribute("data-preset"));
  if (!preset) return;
  const set = new Set(preset.keys);
  catalog.forEach(item => { draft[item.key] = set.has(item.key); });
  render();
});

async function submit(push) {
  busy = true;
  render();
  const log = document.getElementById("log");
  log.textContent = push ? "正在同步门户/导航配置、提交并推送到 GitHub Pages，请稍候…" : "正在写入本地配置并同步门户/导航…";
  try {
    const res = await fetch("/api/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config: draft, push }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      log.textContent = "❌ 操作失败：\\n" + (data.error || res.statusText);
    } else {
      saved = { ...data.config };
      draft = { ...data.config };
      log.innerHTML = data.message;
    }
  } catch (err) {
    log.textContent = "❌ 请求失败：" + err;
  } finally {
    busy = false;
    render();
  }
}

document.getElementById("saveBtn").addEventListener("click", () => submit(false));
document.getElementById("publishBtn").addEventListener("click", () => submit(true));

fetch("/api/state").then(r => r.json()).then(data => {
  catalog = data.catalog;
  saved = { ...data.config };
  draft = { ...data.config };
  render();
  document.getElementById("log").textContent = "就绪。当前分支：" + data.branch + "（HEAD " + data.head + "）";
});
</script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(renderHtml());
    return;
  }
  if (req.method === "GET" && req.url === "/api/state") {
    const config = loadPublishConfig(REPO_ROOT);
    const branch = git(["branch", "--show-current"]);
    const head = git(["rev-parse", "--short", "HEAD"]);
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ catalog: EDITION_CATALOG, config, branch, head }));
    return;
  }
  if (req.method === "POST" && req.url === "/api/apply") {
    let body = "";
    for await (const chunk of req) body += chunk;
    try {
      const { config: nextConfig, push } = JSON.parse(body);
      const saved = savePublishConfig(nextConfig, REPO_ROOT);
      const { enabled } = syncPublishConfig(REPO_ROOT);
      const names = enabled.map((e) => e.short).join("、");
      if (!push) {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({
          ok: true,
          config: saved,
          message: `✅ 已保存到本地并同步门户与顶栏配置！\n当前开启（${enabled.length} 个）：${names}\n（尚未推送到线上，确认无误后点「保存并一键发布上线」即可生效）`,
        }));
        return;
      }
      // 先同步远端检查是否落后，避免非快进推送失败
      git(["fetch", "github", "main"]);
      const behind = Number(git(["rev-list", "--count", "HEAD..github/main"]) || "0");
      if (behind > 0) {
        throw new Error(`本地分支落后 github/main ${behind} 个提交，请先执行 git rebase github/main 后再推送。`);
      }
      // 仅暂存 3 个受控文件，绝不误提交仓库里的其他改动。
      git(["add", ...MANAGED_FILES]);
      const staged = git(["diff", "--cached", "--name-only"]);
      let commitLine = "（配置与上次提交相同，无需新提交）";
      if (staged) {
        git(["commit", "-m", `chore(publish): 上线 ${names}（共 ${enabled.length} 板块）`]);
        commitLine = `新提交：${git(["rev-parse", "--short", "HEAD"])}`;
      }
      git(["push", "github", "HEAD:refs/heads/main"]);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({
        ok: true,
        config: saved,
        message: `🚀 已推送至 github/main！GitHub Actions 正在自动重新构建部署（约 4–6 分钟生效，仅构建所选 ${enabled.length} 个板块，其余已彻底下线）。\n当前上线：${names}\n${commitLine}\n查看部署进度：<a href="https://github.com/zpw0211-netizen/lezhi-music-graph/actions" target="_blank">GitHub Actions</a> · <a href="https://yapu.studio/" target="_blank">打开 yapu.studio</a>`,
      }));
    } catch (err) {
      res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    }
    return;
  }
  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${PORT}/`;
  console.log(`芽谱 AI 教材上下线控制台已启动：${url}`);
  console.log("按 Ctrl+C 结束控制台进程。");
  if (process.platform === "win32" && process.env.YAPU_NO_OPEN !== "1") {
    try { execFileSync("cmd", ["/c", "start", "", url], { stdio: "ignore" }); } catch { /* ignore */ }
  }
});

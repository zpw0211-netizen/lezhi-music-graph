// 单一事实来源：读取 editions/publish.json，自动同步生成：
//   1. portal/index.html（域名总门户页，仅包含已开启教材的卡片、简介与版权声明）
//   2. app/lib/app/published-editions.json（站内顶栏切换器，仅显示已开启教材）
// 用法：node scripts/sync-publish-config.mjs
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "..");
export const PUBLISH_CONFIG_PATH = path.join(REPO_ROOT, "editions", "publish.json");
export const PORTAL_HTML_PATH = path.join(REPO_ROOT, "portal", "index.html");
export const NAV_EDITIONS_PATH = path.join(REPO_ROOT, "app", "lib", "app", "published-editions.json");

const CHINESE_NUMS = ["壹", "贰", "叁", "肆", "伍", "陆", "柒", "捌", "玖", "拾"];

export const EDITION_CATALOG = [
  {
    key: "renyin",
    short: "人音·简谱",
    label: "人音版 · 简谱",
    href: "/renyin/",
    art: "/art/renyin.webp",
    press: "人民音乐出版社",
    group: "人民音乐出版社",
    ogName: "人音版义务教育音乐教材（简谱）",
    desc: "按课学习、知识图谱、音乐探索与创造、问问教材。全套十五册的歌曲旋律都已对照课本逐页核对，配有逐课插图与人声示范，可以直接播放。",
    foot: "小学一至六年级 · 初中七至九年级 · 十五册",
  },
  {
    key: "renyin-staff",
    short: "人音·五线谱",
    label: "人音版 · 五线谱",
    href: "/renyin-staff/",
    art: "/art/renyin-staff.webp",
    press: "人民音乐出版社",
    group: "人民音乐出版社",
    ogName: "人音版义务教育音乐教材（五线谱）",
    desc: "与简谱版同一套课程和旋律，谱例按五线谱课本排成五线谱，页码与谱例原图对照五线谱课本。",
    foot: "已整理十二册（五线谱）",
  },
  {
    key: "renjiao",
    short: "人教·简谱",
    label: "人教版 · 简谱",
    href: "/renjiao/",
    art: "/art/renjiao.webp",
    press: "人民教育出版社",
    group: "人民教育出版社",
    ogName: "人教版义务教育音乐教材（简谱）",
    desc: "十四册的单元、栏目与课本页码已经整理好，配上剪纸风格逐课插图。全套十四册旋律均已对照课本逐页核对，可以直接播放。",
    foot: "小学一至六年级 · 初中七至九年级 · 十四册",
  },
  {
    key: "renjiao-staff",
    short: "人教·五线谱",
    label: "人教版 · 五线谱",
    href: "/renjiao-staff/",
    art: "/art/renjiao-staff.webp",
    press: "人民教育出版社",
    group: "人民教育出版社",
    ogName: "人教版义务教育音乐教材（五线谱）",
    desc: "与人教简谱版同一套课程和旋律，谱例排成五线谱，页码与谱面图对照人教五线谱课本。",
    foot: "小学一至六年级 · 初中七至九年级 · 十四册（五线谱）",
  },
  {
    key: "xiangyi",
    short: "湘艺·简谱",
    label: "湘艺版 · 简谱",
    href: "/xiangyi/",
    art: "/art/xiangyi.webp",
    press: "湖南文艺出版社",
    group: "湖南文艺出版社",
    ogName: "湘艺版义务教育音乐教材",
    desc: "按课编排，一课一课对照课本页码整理，配上湘绣风格插图。旋律对照课本逐册核对，可以直接播放。",
    foot: "小学一至六年级 · 初中七至九年级 · 十四册",
  },
  {
    key: "gaozhong",
    short: "高中教材",
    label: "高中音乐教材",
    href: "/gaozhong/",
    art: "/art/gaozhong.webp",
    press: "人民音乐出版社",
    group: "人民音乐出版社",
    ogName: "人音版普通高中音乐教材",
    desc: "普通高中音乐必修两册：《音乐鉴赏》按单元听赏作品、学习知识；《音乐编创》从旋律、主题、歌曲结构讲到伴奏编配。谱例和要点都对照课本页码整理。",
    foot: "必修1 音乐鉴赏 · 必修4 音乐编创 · 二册",
  },
  {
    key: "huacheng",
    short: "花城·简谱",
    label: "花城版 · 简谱",
    href: "/huacheng/",
    art: "/art/huacheng.webp",
    press: "广东教育出版社、花城出版社",
    group: "广东教育出版社、花城出版社",
    ogName: "花城版义务教育音乐教材",
    desc: "按单元对照课本页码整理，小学与初中十四册全部配上广彩瓷画风格逐课插图。全套旋律与人声均已对照课本逐页核对，可以直接播放。",
    foot: "小学一至六年级 · 初中七至九年级 · 十四册",
  },
  {
    key: "sushao",
    short: "苏少·简谱",
    label: "苏少版 · 简谱",
    href: "/sushao/",
    art: "/art/sushao.webp",
    press: "江苏凤凰少年儿童出版社",
    group: "江苏凤凰少年儿童出版社",
    ogName: "苏少版义务教育音乐教材",
    desc: "按单元对照课本页码整理，配上南通植物套彩蓝印花布风格封面与单元头图。小学与初中全套十四册曲谱、旋律与人声示范均已逐页核对上线。",
    foot: "小学一至六年级 · 初中七至九年级 · 十四册",
  },
];

export function loadPublishConfig(repoRoot = REPO_ROOT) {
  const cfgPath = path.join(repoRoot, "editions", "publish.json");
  const raw = JSON.parse(readFileSync(cfgPath, "utf8"));
  const out = {};
  for (const item of EDITION_CATALOG) {
    out[item.key] = Boolean(raw[item.key]);
  }
  return out;
}

export function savePublishConfig(nextConfig, repoRoot = REPO_ROOT) {
  const clean = {};
  let enabledCount = 0;
  for (const item of EDITION_CATALOG) {
    const on = Boolean(nextConfig[item.key]);
    clean[item.key] = on;
    if (on) enabledCount += 1;
  }
  if (enabledCount < 1) {
    throw new Error("至少需要保留 1 个上线教材板块，不能全部下线。");
  }
  const cfgPath = path.join(repoRoot, "editions", "publish.json");
  writeFileSync(cfgPath, `${JSON.stringify(clean, null, 2)}\n`, "utf8");
  return clean;
}

function summarizePublishers(enabled) {
  const presses = [];
  for (const item of enabled) {
    for (const p of item.press.split("、")) {
      if (!presses.includes(p)) presses.push(p);
    }
  }
  return presses.join("、");
}

function summarizeEditionsText(enabled) {
  const parts = [];
  const hasRenyin = enabled.some((e) => e.key === "renyin");
  const hasRenyinStaff = enabled.some((e) => e.key === "renyin-staff");
  if (hasRenyin && hasRenyinStaff) parts.push("人音版义务教育音乐教材（简谱、五线谱）");
  else if (hasRenyin) parts.push("人音版义务教育音乐教材（简谱）");
  else if (hasRenyinStaff) parts.push("人音版义务教育音乐教材（五线谱）");

  const hasRenjiao = enabled.some((e) => e.key === "renjiao");
  const hasRenjiaoStaff = enabled.some((e) => e.key === "renjiao-staff");
  if (hasRenjiao && hasRenjiaoStaff) parts.push("人教版义务教育音乐教材（简谱、五线谱）");
  else if (hasRenjiao) parts.push("人教版义务教育音乐教材（简谱）");
  else if (hasRenjiaoStaff) parts.push("人教版义务教育音乐教材（五线谱）");

  if (enabled.some((e) => e.key === "xiangyi")) parts.push("湘艺版义务教育音乐教材");
  if (enabled.some((e) => e.key === "huacheng")) parts.push("花城版义务教育音乐教材");
  if (enabled.some((e) => e.key === "sushao")) parts.push("苏少版义务教育音乐教材");
  if (enabled.some((e) => e.key === "gaozhong")) parts.push("人音版普通高中音乐教材");
  return parts.join("、");
}

export function renderPortalHtml(enabled) {
  const defaultHref = enabled[0]?.href ?? "/renyin/";
  const ogSummary = summarizeEditionsText(enabled);
  const presses = summarizePublishers(enabled);
  const cards = enabled.map((item, idx) => `  <a class="card" href="${item.href}" style="--i: ${idx}">
    <div class="art"><img src="${item.art}" alt="" width="800" height="500" loading="eager"></div>
    <div class="body">
      <div class="head"><span class="num">${CHINESE_NUMS[idx] ?? String(idx + 1)}</span><h2>${item.label}</h2><span class="press">${item.press}</span></div>
      <p class="desc">${item.desc}</p>
      <div class="foot"><span>${item.foot}</span><span class="chip live">已上线</span><span class="go">进入 <b>→</b></span></div>
    </div>
  </a>`).join("\n\n");

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>芽谱AI — 音乐数字教材平台</title>
<meta name="description" content="芽谱AI把中小学音乐教科书一课一课做成数字教材：看谱、听旋律、查知识之间的联系。">
<meta property="og:title" content="芽谱AI — 音乐数字教材平台">
<meta property="og:description" content="${ogSummary}的数字教材。">
<meta property="og:image" content="https://yapu.studio/og.jpg">
<meta property="og:url" content="https://yapu.studio/">
<link rel="icon" href="/favicon.ico?v=2" sizes="16x16 32x32 48x48">
<link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2" sizes="180x180">
<script>
  // Links shared before the entry page existed (yapu.studio/#/records/…) and any account
  // callback forward to the primary active edition.
  (function () {
    function forward() {
      var h = location.hash, q = location.search;
      if (/^#\\/|access_token=|error_description=/.test(h) || /[?&]code=/.test(q)) location.replace("${defaultHref}" + q + h);
    }
    forward();
    window.addEventListener("hashchange", forward);
  })();
</script>
<style>
  @font-face { font-family: "Yapu Kai"; src: url("/portal-kai.woff2") format("woff2"); font-display: swap; }
  :root {
    --paper: #F7F9F8; --paper-2: #EEF3F0; --sheet: #FFFFFF; --ink: #17221C; --ink-2: #44544B; --ink-3: #68766E;
    --pine: #276344; --pine-deep: #194D35; --seal: #AF4236; --line: #DCE5DF; --amber: #E9A83A;
    --kai: "Yapu Kai", "LXGW WenKai", "STKaiti", "KaiTi", serif;
    --serif: "Songti SC", "STSong", "Noto Serif SC", "SimSun", serif;
    --ui: "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
    --ease: cubic-bezier(.16, 1, .3, 1);
  }
  * { box-sizing: border-box; }
  html { background: var(--paper); }
  body { margin: 0; color: var(--ink); background: var(--paper); font: 16px/1.75 var(--ui); -webkit-font-smoothing: antialiased; }
  a { color: inherit; text-decoration: none; }
  p, h1, h2 { margin: 0; text-wrap: pretty; line-break: strict; }

  /* Hero: faded sprout scene melting into the paper. */
  .hero { position: relative; isolation: isolate; padding: clamp(55px, 9vh, 89px) 21px 34px; text-align: center; }
  .hero::before {
    position: absolute; z-index: -1; inset: 0; content: ""; opacity: .2; pointer-events: none;
    background: url("/art/home-sprouts.webp") 50% 46% / cover no-repeat;
    -webkit-mask-image: linear-gradient(180deg, #000 55%, transparent); mask-image: linear-gradient(180deg, #000 55%, transparent);
  }
  /* The research project this platform belongs to, in the top-left corner. */
  .project { margin: calc(18px - clamp(55px, 9vh, 89px)) 0 28px clamp(0px, 1.4vw - 6px, 13px); color: var(--ink-2); font: 13px/1.75 var(--serif); text-align: left; }
  .project b { color: var(--ink); font-weight: 600; }
  .brand { display: inline-flex; align-items: center; gap: clamp(8px, 1.4vw, 21px); }
  .brand img { display: block; width: clamp(220px, 34vw, 400px); height: auto; }
  .kicker { margin-top: 13px; color: var(--seal); font: 15px/1.6 var(--serif); letter-spacing: .5em; text-indent: .5em; }
  .brand h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .rule { display: flex; align-items: center; justify-content: center; gap: 13px; margin: 21px auto 0; color: var(--pine); }
  .rule::before, .rule::after { width: 55px; height: 1px; background: var(--line); content: ""; }
  .rule i { width: 7px; height: 7px; border-radius: 50%; background: var(--pine); opacity: .7; }
  .lead { max-width: 34em; margin: 21px auto 0; color: var(--ink-2); font: clamp(15px, 1.25vw, 17px)/2 var(--serif); text-wrap: balance; }

  /* Modules: one card per textbook series. Inside a card: art 0.382, text 0.618. */
  main { width: min(960px, calc(100% - 32px)); margin: 0 auto; padding: 21px 0 89px; }
  .label { margin: 0 0 21px; color: var(--ink-3); font: 13px/1 var(--serif); letter-spacing: .5em; text-align: center; text-indent: .5em; }
  .card {
    position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.618fr); min-height: 233px;
    margin-bottom: 21px; overflow: hidden; border: 1px solid var(--line); border-radius: 4px; background: var(--sheet);
    box-shadow: 0 1px 0 rgb(23 34 28 / 3%); transition: transform .45s var(--ease), box-shadow .45s var(--ease), border-color .3s;
    animation: rise .8s var(--ease) both; animation-delay: calc(.25s + var(--i) * .12s);
  }
  a.card:hover, a.card:focus-visible { transform: translateY(-4px); border-color: rgb(39 99 68 / 45%); box-shadow: 0 21px 40px -26px rgb(23 50 36 / 55%); }
  a.card:focus-visible { outline: 2px solid var(--pine); outline-offset: 3px; }
  .art { position: relative; overflow: hidden; background: var(--paper-2); }
  .art img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform 1.2s var(--ease); }
  a.card:hover .art img { transform: scale(1.05); }
  .art::after { position: absolute; inset: 0; content: ""; background: linear-gradient(90deg, transparent 60%, rgb(255 255 255 / 55%)); }
  .card.is-building .art img { filter: grayscale(.55) contrast(.9); opacity: .55; }
  .body { display: flex; flex-direction: column; padding: 34px clamp(21px, 3.4vw, 40px) 26px; }
  .head { display: flex; align-items: baseline; gap: 13px; flex-wrap: wrap; }
  .num { color: var(--seal); font: 20px/1 var(--kai); }
  .card h2 { font: 400 clamp(26px, 2.6vw, 32px)/1.3 var(--kai); letter-spacing: .04em; white-space: nowrap; }
  .press { color: var(--ink-3); font: 14px/1.5 var(--serif); white-space: nowrap; }
  .desc { margin-top: 13px; color: var(--ink-2); font: 15px/1.9 var(--serif); text-wrap: pretty; }
  .foot { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 13px; margin-top: auto; padding-top: 21px; color: var(--ink-3); font: 13px/1.5 var(--ui); }
  .chip { padding: 2px 10px; border: 1px solid currentColor; border-radius: 2px; font-size: 12px; white-space: nowrap; }
  .chip.live { color: var(--pine); }
  .chip.building { color: var(--seal); }
  .go { margin-left: auto; color: var(--pine); font: 15px/1.5 var(--serif); white-space: nowrap; }
  .go b { display: inline-block; font-weight: 400; transition: transform .35s var(--ease); }
  a.card:hover .go b { transform: translateX(5px); }
  .muted { margin-left: auto; color: var(--ink-3); font: 14px/1.5 var(--serif); white-space: nowrap; }
  footer { padding: 0 21px 34px; color: var(--ink-3); font: 12px/1.8 var(--ui); text-align: center; }
  footer .rights { max-width: 46em; margin: 6px auto 0; text-wrap: pretty; }

  .brand img { animation: rise .9s cubic-bezier(.34, 1.56, .64, 1) .1s both; }
  @keyframes rise { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }

  @media (max-width: 640px) {
    .project { font-size: 12px; }
    .kicker { letter-spacing: .3em; text-indent: .3em; font-size: 14px; }
    .card { grid-template-columns: 1fr; }
    .art { height: 144px; }
    .art::after { background: linear-gradient(180deg, transparent 55%, rgb(255 255 255 / 60%)); }
    .body { padding: 21px 21px 21px; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation: none !important; transition: none !important; }
  }
</style>
</head>
<body>
<header class="hero">
  <p class="project">国家社科基金教育学国家一般项目<br><b>《指向核心素养的青少年音乐创造力培养模式研究》</b><br>项目编号：BLA230249</p>
  <div class="brand">
    <img src="/yapu-logo.webp" alt="" width="900" height="408">
    <h1>芽谱AI — 音乐数字教材平台</h1>
  </div>
  <p class="kicker">芽谱AI · 音乐数字教材平台</p>
  <div class="rule" aria-hidden="true"><i></i></div>
  <p class="lead">芽谱AI把中小学音乐教科书一课一课做成数字教材：看谱、听旋律、查知识之间的联系。内容以课本为准，并标出所在页码。</p>
</header>

<main>
  <p class="label">教材板块</p>

${cards}
</main>

<footer>
  <div>芽谱AI · 音乐数字教材平台 · yapu.studio</div>
  <p class="rights">本站依据${ogSummary}编写，教材内容版权归${presses}所有。</p>
</footer>
</body>
</html>
`;
}

export function syncPublishConfig(repoRoot = REPO_ROOT) {
  const cfg = loadPublishConfig(repoRoot);
  const enabled = EDITION_CATALOG.filter((item) => cfg[item.key]);
  if (!enabled.length) {
    throw new Error("editions/publish.json 中至少需要开启 1 个教材板块。");
  }
  const portalHtml = renderPortalHtml(enabled);
  const navJson = enabled.map(({ key, short, label, href }) => ({ key, short, label, href }));
  writeFileSync(path.join(repoRoot, "portal", "index.html"), portalHtml, "utf8");
  writeFileSync(path.join(repoRoot, "app", "lib", "app", "published-editions.json"), `${JSON.stringify(navJson, null, 2)}\n`, "utf8");
  return { config: cfg, enabled };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { enabled } = syncPublishConfig();
  console.log(`SYNC_PUBLISH_OK enabled=${enabled.length} (${enabled.map((e) => e.key).join(", ")})`);
}

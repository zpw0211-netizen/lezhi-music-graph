export type CustomSlide = {
  id: string;
  title: string;
  body: string;
  note?: string;
  imageDataUrl?: string;
};

/** 生成一张新的空白自定义课件页（纯事件工厂，避免组件渲染期调用 Date.now）。 */
export function createCustomSlide(): CustomSlide {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: "自定义拓展页",
    body: "在这里写下想展示给学生的要点、问题或节奏提示。",
  };
}

/** 按用户保存的顺序重排课件页；新出现或不在 order 里的页自动保底保留，绝不丢页。 */
export function applySlideOrder<T extends { key: string }>(slides: T[], order?: string[]): T[] {
  if (!order?.length) return slides;
  const byKey = new Map(slides.map((slide) => [slide.key, slide]));
  const used = new Set<string>();
  const out: T[] = [];
  for (const key of order) {
    const found = byKey.get(key);
    if (found && !used.has(key)) {
      used.add(key);
      out.push(found);
    }
  }
  for (const slide of slides) {
    if (!used.has(slide.key)) out.push(slide);
  }
  return out;
}

/** 在页码列表里将第 index 页左移 (-1) 或右移 (+1)，越界时原样返回。 */
export function moveSlideKey(keys: string[], index: number, delta: -1 | 1): string[] {
  const target = index + delta;
  if (index < 0 || index >= keys.length || target < 0 || target >= keys.length) return keys;
  const next = [...keys];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** 将老师选入自定义课件页的本地图片压缩为轻量 DataURL（最长边 ≤ 960px），避免撑爆 localStorage。 */
export function compressSlideImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode failed"));
      img.onload = () => {
        const maxSide = 960;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) { reject(new Error("no canvas")); return; }
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        // 导出 .pptx 时桌面版 PowerPoint / WPS / 希沃白板普遍不支持原生 WebP，直接压为标准 JPEG。
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export type ClassroomSummaryInput = {
  work: string;
  bookName?: string;
  unitName?: string;
  modelLabel: string;
  picks: Record<string, string[]>;
  boards: string[];
  stars: Record<string, number>;
  groupScores?: number[];
};

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    if (!para.trim()) { out.push(""); continue; }
    let line = "";
    for (const ch of para) {
      if (ctx.measureText(line + ch).width > maxWidth && line) {
        out.push(line);
        line = ch;
      } else {
        line += ch;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

/** 将本节课的初听感知勾选、小组共识板与课堂自评导出为一张清晰 PNG 课堂记录图。 */
export function exportClassroomSummaryPng(input: ClassroomSummaryInput): boolean {
  if (typeof document === "undefined") return false;
  const pickRows = Object.entries(input.picks).filter(([, list]) => list.length > 0);
  const boardRows = input.boards
    .map((text, idx) => ({ group: `第 ${idx + 1} 组`, text: text.trim() }))
    .filter((item) => item.text.length > 0);
  const starRows = Object.entries(input.stars).filter(([, score]) => score > 0);

  const width = 1080;
  const padX = 64;
  const contentW = width - padX * 2;
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d");
  if (!mctx) return false;

  type Block = { kind: "section" | "line" | "spacer"; text?: string; label?: string };
  const blocks: Block[] = [];

  if (pickRows.length) {
    blocks.push({ kind: "section", text: "一、初听感知共识" });
    for (const [label, list] of pickRows) {
      blocks.push({ kind: "line", label, text: list.join("、") });
    }
    blocks.push({ kind: "spacer" });
  }
  if (boardRows.length) {
    blocks.push({ kind: "section", text: "二、小组合作共识板" });
    for (const row of boardRows) {
      blocks.push({ kind: "line", label: row.group, text: row.text });
    }
    blocks.push({ kind: "spacer" });
  }
  if (starRows.length) {
    blocks.push({ kind: "section", text: "三、课堂自评星级" });
    for (const [area, score] of starRows) {
      blocks.push({ kind: "line", label: area, text: `${"★".repeat(score)}${"☆".repeat(Math.max(0, 3 - score))}（${score}/3）` });
    }
    blocks.push({ kind: "spacer" });
  }
  const scoredGroups = (input.groupScores ?? []).some((n) => n > 0);
  if (scoredGroups && input.groupScores) {
    blocks.push({ kind: "section", text: "四、小组课堂积分榜" });
    input.groupScores.forEach((score, idx) => {
      blocks.push({ kind: "line", label: `第 ${idx + 1} 组`, text: `${"★".repeat(Math.min(10, score))}（共 ${score} 颗星）` });
    });
    blocks.push({ kind: "spacer" });
  }
  if (!blocks.length) {
    blocks.push({ kind: "section", text: "课堂互动记录" });
    blocks.push({ kind: "line", label: "提示", text: "本节课尚未在初听感知表、小组共识板或自评星级中勾选记录；上课时点选后即可在此生成完整课堂纪要。" });
  }

  mctx.font = '24px "Microsoft YaHei", "PingFang SC", sans-serif';
  let bodyHeight = 0;
  const rendered: Array<{ kind: Block["kind"]; label?: string; lines?: string[]; text?: string }> = [];
  for (const b of blocks) {
    if (b.kind === "section") {
      bodyHeight += 54;
      rendered.push({ kind: "section", text: b.text });
    } else if (b.kind === "spacer") {
      bodyHeight += 18;
      rendered.push({ kind: "spacer" });
    } else {
      const lines = wrapLines(mctx, b.text ?? "", contentW - 150);
      bodyHeight += Math.max(44, lines.length * 36 + 14) + 10;
      rendered.push({ kind: "line", label: b.label, lines });
    }
  }

  const headerH = 192;
  const bodyTopGap = 22;
  const footerH = 74;
  const height = Math.max(460, headerH + bodyTopGap + bodyHeight + footerH);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  // 宣纸背景与细边框
  ctx.fillStyle = "#FAF7EE";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#DCE5DF";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // 顶部松绿装饰条
  ctx.fillStyle = "#1E7A4A";
  ctx.fillRect(24, 24, width - 48, 8);

  // 标题区
  const today = new Date().toISOString().slice(0, 10);
  ctx.fillStyle = "#AF4236";
  ctx.font = '600 20px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(`芽谱 AI · 课堂记录单 · ${input.modelLabel}`, padX, 76);

  ctx.fillStyle = "#17221C";
  ctx.font = '700 42px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
  ctx.fillText(input.work, padX, 132);

  ctx.fillStyle = "#44544B";
  ctx.font = '20px "Microsoft YaHei", "PingFang SC", sans-serif';
  const meta = [input.bookName, input.unitName, today].filter(Boolean).join(" · ");
  ctx.fillText(meta, padX, 168);

  ctx.strokeStyle = "#DCE5DF";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, 186);
  ctx.lineTo(width - padX, 186);
  ctx.stroke();

  // 正文区
  let y = headerH + 22;
  for (const item of rendered) {
    if (item.kind === "section") {
      ctx.fillStyle = "#194D35";
      ctx.font = '700 26px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(item.text ?? "", padX, y + 26);
      y += 54;
    } else if (item.kind === "spacer") {
      y += 18;
    } else {
      const lines = item.lines ?? [];
      const rowH = Math.max(44, lines.length * 36 + 14);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(padX, y, contentW, rowH);
      ctx.strokeStyle = "#E4EBE6";
      ctx.lineWidth = 1;
      ctx.strokeRect(padX, y, contentW, rowH);

      ctx.fillStyle = "#1E7A4A";
      ctx.font = '700 22px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(item.label ?? "", padX + 18, y + 32);

      ctx.fillStyle = "#1D2B24";
      ctx.font = '24px "Microsoft YaHei", "PingFang SC", sans-serif';
      lines.forEach((line, idx) => {
        ctx.fillText(line, padX + 150, y + 32 + idx * 36);
      });
      y += rowH + 10;
    }
  }

  // 页脚
  ctx.fillStyle = "#62675B";
  ctx.font = '18px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText("由芽谱 AI（yapu.studio）本地生成 · 可直接用于教研复盘或家校分享", padX, height - 42);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const bare = input.work.replace(/[《》\\/:*?"<>|]/g, "");
    a.href = url;
    a.download = `${bare}课堂记录-${today.replace(/-/g, "")}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, "image/png");
  return true;
}

export type LessonPrepSavedData = {
  kind?: string;
  hidden?: string[];
  edits?: Record<string, string>;
  skin?: string;
  syncedFromPlanAt?: string;
  boardNote?: string;
  customSlides?: CustomSlide[];
  order?: string[];
  compact?: boolean;
};

export type LessonPrepPack = {
  format: "yapu-lesson-prep";
  version: 1;
  workId: string;
  workName: string;
  exportedAt: string;
  model?: "reflective" | "regular" | "score";
  saved: LessonPrepSavedData;
};

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** 将单课备课配置（插页、调序、改写提问、隐藏页、板书、大屏大字）打包成跨电脑可导入的 JSON 文本。 */
export function serializeLessonPrepPack(input: {
  workId: string;
  workName: string;
  model?: "reflective" | "regular" | "score";
  saved: LessonPrepSavedData;
  exportedAt?: string;
}): string {
  const pack: LessonPrepPack = {
    format: "yapu-lesson-prep",
    version: 1,
    workId: input.workId,
    workName: input.workName,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    ...(input.model ? { model: input.model } : {}),
    saved: input.saved,
  };
  return JSON.stringify(pack, null, 2);
}

/** 校验并清洗导入的备课包 JSON，拒绝非法格式与不安全的非图片 DataURL。 */
export function parseLessonPrepPack(
  raw: string,
): { ok: true; pack: LessonPrepPack } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "文件不是有效的 JSON 备课包" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "备课包格式不正确" };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.format !== "yapu-lesson-prep" || obj.version !== 1) {
    return { ok: false, error: "不是芽谱备课包（v1）文件" };
  }
  if (!obj.saved || typeof obj.saved !== "object" || Array.isArray(obj.saved)) {
    return { ok: false, error: "备课包缺少有效的课件配置" };
  }
  const src = obj.saved as Record<string, unknown>;
  const cleanSaved: LessonPrepSavedData = {};
  if (typeof src.kind === "string" && src.kind.trim()) cleanSaved.kind = src.kind.trim();
  if (typeof src.skin === "string" && src.skin.trim()) cleanSaved.skin = src.skin.trim();
  if (typeof src.syncedFromPlanAt === "string") cleanSaved.syncedFromPlanAt = src.syncedFromPlanAt;
  if (typeof src.boardNote === "string") cleanSaved.boardNote = src.boardNote;
  if (typeof src.compact === "boolean") cleanSaved.compact = src.compact;
  if (Array.isArray(src.hidden)) {
    cleanSaved.hidden = src.hidden.filter((item): item is string => typeof item === "string" && item.length > 0);
  }
  if (Array.isArray(src.order)) {
    cleanSaved.order = src.order.filter((item): item is string => typeof item === "string" && item.length > 0);
  }
  if (src.edits && typeof src.edits === "object" && !Array.isArray(src.edits)) {
    const edits: Record<string, string> = {};
    for (const [k, v] of Object.entries(src.edits as Record<string, unknown>)) {
      if (!FORBIDDEN_KEYS.has(k) && typeof v === "string") edits[k] = v;
    }
    if (Object.keys(edits).length > 0) cleanSaved.edits = edits;
  }
  if (Array.isArray(src.customSlides)) {
    const slides: CustomSlide[] = [];
    for (const item of src.customSlides) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const row = item as Record<string, unknown>;
      if (typeof row.id !== "string" || !row.id.trim()) continue;
      const slide: CustomSlide = {
        id: row.id.trim().slice(0, 64),
        title: typeof row.title === "string" ? row.title : "自定义拓展页",
        body: typeof row.body === "string" ? row.body : "",
      };
      if (typeof row.note === "string" && row.note) slide.note = row.note;
      if (typeof row.imageDataUrl === "string" && /^data:image\/(webp|jpeg|jpg|png);base64,/i.test(row.imageDataUrl)) {
        slide.imageDataUrl = row.imageDataUrl;
      }
      slides.push(slide);
    }
    if (slides.length > 0) cleanSaved.customSlides = slides;
  }
  const model = obj.model === "regular" || obj.model === "reflective" || obj.model === "score" ? obj.model : undefined;
  return {
    ok: true,
    pack: {
      format: "yapu-lesson-prep",
      version: 1,
      workId: typeof obj.workId === "string" ? obj.workId : "",
      workName: typeof obj.workName === "string" ? obj.workName : "",
      exportedAt: typeof obj.exportedAt === "string" ? obj.exportedAt : "",
      ...(model ? { model } : {}),
      saved: cleanSaved,
    },
  };
}

/** 触发浏览器下载单课备课包（.yapu-prep.json），方便在家备课后带到教室一体机一键导入。 */
export function downloadLessonPrepPack(packJson: string, workName: string): boolean {
  if (typeof document === "undefined") return false;
  const blob = new Blob([packJson], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const bare = workName.replace(/[《》\\/:*?"<>|]/g, "") || "课程";
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  a.href = url;
  a.download = `${bare}-备课包-${today}.yapu-prep.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}

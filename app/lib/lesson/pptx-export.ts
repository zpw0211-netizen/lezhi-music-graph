// 零依赖纯浏览器 OOXML PowerPoint（.pptx）生成器：
// 导出标准 16:9 宽屏课件，PowerPoint / WPS / LibreOffice / 希沃白板 EN5 均可直接打开并二次编辑；
// 教师的设计意图、教学重难点与板书设计自动写入每页“演讲者备注”，不占大屏学生视角。
import type { LessonPlan } from "./plan";
import type { LessonKind, StageKey } from "./reflective";

const KIND_LABELS: Record<LessonKind, string> = {
  sing: "歌唱课",
  play: "演奏课",
  listen: "欣赏课",
  create: "编创课",
};

export type PptxSlideSpec = {
  /** 阶段色标识 */
  stage?: StageKey;
  /** 左上角小标（如「第一环节 · 情境导入」） */
  kicker?: string;
  /** 页面主标题 */
  title: string;
  /** 副标题或引导语（封面与内容页可选） */
  subtitle?: string;
  /** 正文要点（每条渲染为清晰段落/项目符号） */
  bullets?: string[];
  /** 可选配图（仅支持 data:image/(png|jpeg|jpg|webp);base64,...） */
  imageDataUrl?: string;
  /** 演讲者备注（给老师看的提词、设计意图、板书） */
  notes?: string;
  /** 是否为封面页 */
  isCover?: boolean;
};

export type PptxDeckInput = {
  workName: string;
  subtitle?: string;
  slides: PptxSlideSpec[];
};

const STAGE_HEX: Record<StageKey, string> = {
  motivate: "C9773A",
  conflict: "B5473A",
  construct: "1E7A4A",
  transfer: "3E5C9A",
  summary: "2D7A4F",
};

const xmlEsc = (value: string) =>
  value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

// ---- 最小无压缩 ZIP 打包器（支持文本与二进制图片） ----
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

type ZipEntry = { name: string; data: Uint8Array };

function zipEntries(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034B50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 filename flag
    local.setUint16(8, 0, true); // STORE (uncompressed)
    local.setUint16(10, 0, true);
    local.setUint16(12, 0x21, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014B50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, 0, true);
    cd.setUint16(14, 0x21, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, nameBytes.length, true);
    cd.setUint32(42, offset, true);

    parts.push(new Uint8Array(local.buffer), nameBytes, data);
    central.push(new Uint8Array(cd.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((sum, p) => sum + p.length, 0);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054B50, true);
  eocd.setUint16(8, entries.length, true);
  eocd.setUint16(10, entries.length, true);
  eocd.setUint32(12, centralSize, true);
  eocd.setUint32(16, offset, true);

  const all = [...parts, ...central, new Uint8Array(eocd.buffer)];
  const out = new Uint8Array(all.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of all) { out.set(part, at); at += part.length; }
  return out;
}

function decodeDataImage(dataUrl: string): { ext: "png" | "jpg" | "webp"; mime: string; bytes: Uint8Array } | null {
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const ext: "png" | "jpg" | "webp" = rawExt === "png" ? "png" : rawExt === "webp" ? "webp" : "jpg";
  const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  try {
    if (typeof Buffer !== "undefined") {
      return { ext, mime, bytes: new Uint8Array(Buffer.from(match[2], "base64")) };
    }
    const bin = atob(match[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return { ext, mime, bytes };
  } catch {
    return null;
  }
}

// ---- OOXML 幻灯片图形元素辅助函数 ----
function rectShape(id: number, name: string, x: number, y: number, cx: number, cy: number, fillHex: string, borderHex?: string): string {
  const ln = borderHex
    ? `<a:ln w="12700"><a:solidFill><a:srgbClr val="${borderHex}"/></a:solidFill></a:ln>`
    : "<a:ln><a:noFill/></a:ln>";
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xmlEsc(name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill>${ln}</p:spPr></p:sp>`;
}

type TextParagraph = {
  text: string;
  sizePt: number;
  color: string;
  bold?: boolean;
  font?: string;
  align?: "l" | "ctr" | "r";
  spaceAfterPt?: number;
  bulletColor?: string;
};

function textBox(
  id: number,
  name: string,
  x: number,
  y: number,
  cx: number,
  cy: number,
  paragraphs: TextParagraph[],
  opts?: { fillHex?: string; borderHex?: string; vAlign?: "t" | "ctr" | "b"; pad?: number },
): string {
  const fill = opts?.fillHex
    ? `<a:solidFill><a:srgbClr val="${opts.fillHex}"/></a:solidFill>`
    : "<a:noFill/>";
  const ln = opts?.borderHex
    ? `<a:ln w="12700"><a:solidFill><a:srgbClr val="${opts.borderHex}"/></a:solidFill></a:ln>`
    : "<a:ln><a:noFill/></a:ln>";
  const pad = opts?.pad ?? 91440;
  const anchor = opts?.vAlign ?? "t";

  const pXml = paragraphs.map((p) => {
    const font = xmlEsc(p.font ?? "Microsoft YaHei");
    const sz = Math.round(p.sizePt * 100);
    const spcAft = p.spaceAfterPt ? `<a:spcAft><a:spcPts val="${Math.round(p.spaceAfterPt * 100)}"/></a:spcAft>` : "";
    const bu = p.bulletColor
      ? `<a:buClr><a:srgbClr val="${p.bulletColor}"/></a:buClr><a:buChar char="•"/>`
      : "<a:buNone/>";
    const indent = p.bulletColor ? ' marL="274320" indent="-228600"' : "";
    const align = p.align ? ` algn="${p.align}"` : "";
    return `<a:p><a:pPr${align}${indent}>${spcAft}${bu}</a:pPr><a:r><a:rPr lang="zh-CN" sz="${sz}"${p.bold ? ' b="1"' : ""} dirty="0"><a:solidFill><a:srgbClr val="${p.color}"/></a:solidFill><a:latin typeface="${font}"/><a:ea typeface="${font}"/></a:rPr><a:t>${xmlEsc(p.text)}</a:t></a:r><a:endParaRPr lang="zh-CN" sz="${sz}"/></a:p>`;
  }).join("");

  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xmlEsc(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="${opts?.fillHex ? "roundRect" : "rect"}"><a:avLst/></a:prstGeom>${fill}${ln}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="${pad}" tIns="${pad}" rIns="${pad}" bIns="${pad}" anchor="${anchor}"/><a:lstStyle/>${pXml}</p:txBody></p:sp>`;
}

function picShape(id: number, name: string, rId: string, x: number, y: number, cx: number, cy: number): string {
  return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${xmlEsc(name)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom><a:ln w="12700"><a:solidFill><a:srgbClr val="DCE5DF"/></a:solidFill></a:ln></p:spPr></p:pic>`;
}

function buildSlideXml(slide: PptxSlideSpec, index: number, total: number, workName: string, imageRelId?: string): string {
  const accent = STAGE_HEX[slide.stage ?? "construct"];
  const shapes: string[] = [];
  let shapeId = 2;

  // 顶部阶段装饰条（16:9 宽 12192000 × 高 6858000）
  shapes.push(rectShape(shapeId++, "TopAccent", 0, 0, 12192000, 114300, accent));

  if (slide.isCover) {
    // 封面页：左侧深绿装饰竖条 + 超大楷体作品名 + 副标题 + 环节路线提示
    shapes.push(rectShape(shapeId++, "CoverBar", 731520, 1371600, 91440, 3200400, accent));
    if (slide.kicker) {
      shapes.push(textBox(shapeId++, "CoverKicker", 1005840, 1371600, 10200000, 457200, [
        { text: slide.kicker, sizePt: 18, color: accent, bold: true },
      ]));
    }
    shapes.push(textBox(shapeId++, "CoverTitle", 1005840, 1920240, 10200000, 1371600, [
      { text: slide.title, sizePt: slide.title.length > 12 ? 40 : 52, color: "17221C", bold: true, font: "KaiTi" },
    ], { vAlign: "ctr" }));
    if (slide.subtitle) {
      shapes.push(textBox(shapeId++, "CoverSub", 1005840, 3383280, 10200000, 640080, [
        { text: slide.subtitle, sizePt: 20, color: "44544B" },
      ]));
    }
    if (slide.bullets?.length) {
      shapes.push(textBox(shapeId++, "CoverMeta", 1005840, 4206240, 10200000, 1737360,
        slide.bullets.slice(0, 6).map((line) => ({
          text: line,
          sizePt: 16,
          color: "2C3B33",
          spaceAfterPt: 8,
          bulletColor: accent,
        })),
        { fillHex: "FFFFFF", borderHex: "DCE5DF", pad: 160020 },
      ));
    }
  } else {
    // 内容页：顶部导航标 + 标题 + 笔触下划线 + 主内容区（有图时左右分栏）
    shapes.push(textBox(shapeId++, "Kicker", 685800, 274320, 6858000, 365760, [
      { text: slide.kicker ?? "课堂教学", sizePt: 14, color: accent, bold: true },
    ]));
    shapes.push(textBox(shapeId++, "DeckBrand", 7600000, 274320, 3906200, 365760, [
      { text: `芽谱 AI · ${workName}`, sizePt: 13, color: "62675B", align: "r" },
    ]));
    shapes.push(textBox(shapeId++, "SlideTitle", 685800, 640080, 10820400, 731520, [
      { text: slide.title, sizePt: 34, color: "17221C", bold: true, font: "KaiTi" },
    ]));
    shapes.push(rectShape(shapeId++, "TitleUnderline", 685800, 1371600, 1463040, 54864, accent));

    const contentTop = 1600200;
    const contentHeight = 4572000;
    const bodyWidth = imageRelId ? 6217920 : 10820400;
    const items: TextParagraph[] = [];
    if (slide.subtitle?.trim()) {
      items.push({ text: slide.subtitle.trim(), sizePt: 20, color: "17221C", bold: true, spaceAfterPt: 14 });
    }
    const bullets = (slide.bullets ?? []).map((b) => b.trim()).filter(Boolean);
    const totalChars = bullets.reduce((sum, b) => sum + b.length, 0) + (slide.subtitle?.length ?? 0);
    const bodySize = bullets.length > 6 || totalChars > 240 ? 15 : bullets.length > 4 || totalChars > 150 ? 18 : 21;
    const gapPt = bullets.length > 5 ? 8 : 13;
    for (const line of bullets) {
      items.push({ text: line, sizePt: bodySize, color: "1D2B24", spaceAfterPt: gapPt, bulletColor: accent });
    }
    if (!items.length) {
      items.push({ text: "（本页可在希沃白板或 PowerPoint 中继续补充图谱、音频或课堂活动）", sizePt: 18, color: "62675B" });
    }
    shapes.push(textBox(shapeId++, "BodyCard", 685800, contentTop, bodyWidth, contentHeight, items, {
      fillHex: "FFFFFF",
      borderHex: "DCE5DF",
      pad: 228600,
    }));

    if (imageRelId) {
      shapes.push(picShape(shapeId++, "SlideImage", imageRelId, 7132320, contentTop, 4373880, 3931920));
    }
  }

  // 底部页码与版权来源提示
  shapes.push(textBox(shapeId++, "FooterLeft", 685800, 6355080, 6858000, 320040, [
    { text: "芽谱 AI（yapu.studio）· 中小学音乐教学课件骨架（可直接二次编辑）", sizePt: 11, color: "62675B" },
  ]));
  shapes.push(textBox(shapeId++, "FooterPage", 9601200, 6355080, 1905000, 320040, [
    { text: `${index} / ${total}`, sizePt: 12, color: "62675B", align: "r" },
  ]));

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="FAF7EE"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${shapes.join("")}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

function buildNotesXml(notesText: string): string {
  const lines = notesText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const paras = (lines.length ? lines : [" "]).map((line) =>
    `<a:p><a:r><a:rPr lang="zh-CN" sz="1200" dirty="0"><a:latin typeface="Microsoft YaHei"/><a:ea typeface="Microsoft YaHei"/></a:rPr><a:t>${xmlEsc(line)}</a:t></a:r></a:p>`,
  ).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Notes Placeholder"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
        <p:spPr/>
        <p:txBody><a:bodyPr/><a:lstStyle/>${paras}</p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:notes>`;
}

const THEME_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="YapuTheme">
  <a:themeElements>
    <a:clrScheme name="Yapu">
      <a:dk1><a:srgbClr val="17221C"/></a:dk1>
      <a:lt1><a:srgbClr val="FAF7EE"/></a:lt1>
      <a:dk2><a:srgbClr val="194D35"/></a:dk2>
      <a:lt2><a:srgbClr val="F0EDE3"/></a:lt2>
      <a:accent1><a:srgbClr val="1E7A4A"/></a:accent1>
      <a:accent2><a:srgbClr val="AF4236"/></a:accent2>
      <a:accent3><a:srgbClr val="C9773A"/></a:accent3>
      <a:accent4><a:srgbClr val="3E5C9A"/></a:accent4>
      <a:accent5><a:srgbClr val="256F7C"/></a:accent5>
      <a:accent6><a:srgbClr val="A8701A"/></a:accent6>
      <a:hlink><a:srgbClr val="1E7A4A"/></a:hlink>
      <a:folHlink><a:srgbClr val="44544B"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="YapuFonts">
      <a:majorFont><a:latin typeface="Microsoft YaHei"/><a:ea typeface="KaiTi"/><a:cs typeface="Microsoft YaHei"/></a:majorFont>
      <a:minorFont><a:latin typeface="Microsoft YaHei"/><a:ea typeface="Microsoft YaHei"/><a:cs typeface="Microsoft YaHei"/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="YapuFmt">
      <a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
      <a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="28575"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
      <a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`;

const SLIDE_MASTER_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="FAF7EE"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`;

const SLIDE_LAYOUT_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank">
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`;

const NOTES_MASTER_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notesMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Notes Placeholder"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
        <p:spPr/>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="zh-CN"/></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
</p:notesMaster>`;

/** 将一组幻灯片规格打包成标准 OOXML `.pptx` 二进制字节流。 */
export function buildPptxBytes(deck: PptxDeckInput): Uint8Array {
  const encoder = new TextEncoder();
  const textEntry = (name: string, content: string): ZipEntry => ({ name, data: encoder.encode(content) });
  const slides = deck.slides.length ? deck.slides : [{ isCover: true, title: deck.workName, subtitle: deck.subtitle ?? "音乐教学课件" }];
  const entries: ZipEntry[] = [];
  const hasNotes = slides.some((slide) => Boolean(slide.notes?.trim()));
  const overrides: string[] = [
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
    '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
    '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
    '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>',
  ];
  const imageExts = new Map<string, string>();
  const presRels: string[] = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>',
  ];
  let nextPresRel = 2;
  let notesMasterRelId = "";
  if (hasNotes) {
    notesMasterRelId = `rId${nextPresRel++}`;
    presRels.push(`<Relationship Id="${notesMasterRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="notesMasters/notesMaster1.xml"/>`);
    overrides.push('<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>');
    entries.push(textEntry("ppt/notesMasters/notesMaster1.xml", NOTES_MASTER_XML));
    entries.push(textEntry(
      "ppt/notesMasters/_rels/notesMaster1.xml.rels",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>',
    ));
  }
  const sldIds: string[] = [];
  let mediaSeq = 0;

  slides.forEach((slide, idx) => {
    const num = idx + 1;
    const rels: string[] = [
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>',
    ];
    let nextRel = 2;

    if (slide.notes?.trim()) {
      const rId = `rId${nextRel++}`;
      rels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${num}.xml"/>`);
      entries.push(textEntry(`ppt/notesSlides/notesSlide${num}.xml`, buildNotesXml(slide.notes.trim())));
      entries.push(textEntry(
        `ppt/notesSlides/_rels/notesSlide${num}.xml.rels`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide${num}.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="../notesMasters/notesMaster1.xml"/></Relationships>`,
      ));
      overrides.push(`<Override PartName="/ppt/notesSlides/notesSlide${num}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`);
    }

    let imageRelId: string | undefined;
    if (slide.imageDataUrl) {
      const decoded = decodeDataImage(slide.imageDataUrl);
      if (decoded) {
        mediaSeq += 1;
        const fileName = `image${mediaSeq}.${decoded.ext}`;
        imageRelId = `rId${nextRel++}`;
        imageExts.set(decoded.ext, decoded.mime);
        entries.push({ name: `ppt/media/${fileName}`, data: decoded.bytes });
        rels.push(`<Relationship Id="${imageRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${fileName}"/>`);
      }
    }

    entries.push(textEntry(`ppt/slides/slide${num}.xml`, buildSlideXml(slide, num, slides.length, deck.workName, imageRelId)));
    entries.push(textEntry(
      `ppt/slides/_rels/slide${num}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join("")}</Relationships>`,
    ));
    overrides.push(`<Override PartName="/ppt/slides/slide${num}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`);
    const presRelId = `rId${nextPresRel++}`;
    presRels.push(`<Relationship Id="${presRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${num}.xml"/>`);
    sldIds.push(`<p:sldId id="${255 + num}" r:id="${presRelId}"/>`);
  });

  const mediaDefaults = [...imageExts.entries()]
    .map(([ext, mime]) => `<Default Extension="${ext}" ContentType="${mime}"/>`)
    .join("");

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${mediaDefaults}${overrides.join("")}</Types>`;
  const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>';
  const notesMasterLst = notesMasterRelId ? `<p:notesMasterIdLst><p:notesMasterId r:id="${notesMasterRelId}"/></p:notesMasterIdLst>` : "";
  const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>${notesMasterLst}<p:sldIdLst>${sldIds.join("")}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  const presentationRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels.join("")}</Relationships>`;
  const masterRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>';
  const layoutRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>';

  return zipEntries([
    textEntry("[Content_Types].xml", contentTypes),
    textEntry("_rels/.rels", rootRels),
    textEntry("ppt/presentation.xml", presentationXml),
    textEntry("ppt/_rels/presentation.xml.rels", presentationRels),
    textEntry("ppt/slideMasters/slideMaster1.xml", SLIDE_MASTER_XML),
    textEntry("ppt/slideMasters/_rels/slideMaster1.xml.rels", masterRels),
    textEntry("ppt/slideLayouts/slideLayout1.xml", SLIDE_LAYOUT_XML),
    textEntry("ppt/slideLayouts/_rels/slideLayout1.xml.rels", layoutRels),
    textEntry("ppt/theme/theme1.xml", THEME_XML),
    ...entries,
  ]);
}

/** 将「智能备课」生成的教案直接转为一套可直接授课/交教务检查的 `.pptx` 课件骨架。 */
export function buildPptxFromPlan(plan: LessonPlan): Uint8Array {
  const work = plan.workName.startsWith("《") ? plan.workName : `《${plan.workName}》`;
  const metaParts = [KIND_LABELS[plan.kind], `${plan.minutes} 分钟`, plan.className].filter(Boolean);
  const slides: PptxSlideSpec[] = [
    {
      isCover: true,
      stage: "motivate",
      kicker: `芽谱 AI · 音乐教学课件`,
      title: work,
      subtitle: metaParts.join(" · "),
      bullets: plan.stages.map((st, idx) => `环节 ${idx + 1}：${st.name}（${st.theme} · ${st.minutes} 分钟）`),
      notes: [
        plan.standard ? `课标依据：${plan.standard.band} · 学习任务“${plan.standard.task}”` : "",
        `教学重点：${plan.focus.key}`,
        `教学难点：${plan.focus.hard}`,
        plan.analysis?.textbook ? `教材分析：${plan.analysis.textbook}` : "",
      ].filter(Boolean).join("\n"),
    },
    {
      stage: "motivate",
      kicker: "核心素养目标 · 重难点",
      title: "本课学习目标",
      bullets: [
        ...plan.goals.map((g) => `${g.area}：${g.text}`),
        `教学重点：${plan.focus.key}`,
        `教学难点：${plan.focus.hard}`,
      ],
      notes: plan.analysis?.students ? `学情分析：${plan.analysis.students}` : undefined,
    },
  ];

  for (const stage of plan.stages) {
    const activeItems = stage.activities.filter((item) => item.text.trim());
    const bullets = activeItems.flatMap((item) => {
      const lines = item.text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      return item.title ? [`【${item.title}】${lines[0] ?? ""}`, ...lines.slice(1)] : lines;
    });
    const notes = activeItems
      .map((item) => (item.intent?.trim() ? `${item.title ? `[${item.title}] ` : ""}设计意图：${item.intent.trim()}` : ""))
      .filter(Boolean)
      .join("\n");
    slides.push({
      stage: stage.key,
      kicker: `${stage.name} · ${stage.theme}（${stage.minutes} 分钟）`,
      title: stage.name,
      bullets: bullets.slice(0, 8),
      notes: notes || undefined,
    });
  }

  if (plan.board?.trim()) {
    slides.push({
      stage: "summary",
      kicker: "课堂板书",
      title: "板书设计",
      bullets: plan.board.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
    });
  }

  slides.push({
    stage: "summary",
    kicker: "课后延伸",
    title: "课后作业",
    subtitle: plan.homework,
    notes: plan.homeworkIntent?.trim() ? `设计意图：${plan.homeworkIntent.trim()}` : undefined,
  });

  return buildPptxBytes({ workName: work, slides });
}

/** 触发浏览器下载 `.pptx` 课件文件。 */
export function downloadPptx(bytes: Uint8Array, workName: string): boolean {
  if (typeof document === "undefined") return false;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const bare = workName.replace(/[《》\\/:*?"<>|]/g, "") || "课程";
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  a.href = url;
  a.download = `${bare}-教学课件-${today}.pptx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
  return true;
}

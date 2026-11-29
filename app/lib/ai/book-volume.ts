const GRADES = "一二三四五六七八九";

export function requestedVolumes(question: string): string[] {
  const text = question.normalize("NFKC").replace(/[\s(),、]+/g, "");
  const references = [...text.matchAll(/([一二三四五六七八九1-9])(?:(?:年级)?([上下])(?:册|学期)?|年级)/g)]
    .filter((reference) => {
      // 避免把“介绍一下 / 查一下 / 看一下”等口语误判为一年级下册（g1s2）。
      if (reference[0] !== "一下") return true;
      const before = text.slice(0, reference.index ?? 0);
      if (!before || !/[\u4e00-\u9fff]$/.test(before)) return true;
      return /(?:版|社|人音|人教|湘艺|花城|苏少|和|与|及|或|到|至|跟|在|从)$/.test(before);
    });
  const hasSemester = references.some((reference) => reference[2]);
  return references
    .filter((reference) => !hasSemester || reference[2])
    .map(([, grade, semester]) => `g${Number(grade) || GRADES.indexOf(grade) + 1}s${semester ? (semester === "上" ? 1 : 2) : ""}`);
}

export const matchesVolume = (bookKey: string, volumes: readonly string[]) =>
  !volumes.length || volumes.some((volume) => (bookKey.match(/g[1-9]s[12]$/)?.[0] ?? "").startsWith(volume));

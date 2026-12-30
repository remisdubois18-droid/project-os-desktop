/**
 * Un texte écrit à plusieurs (D-1205) : chaque version est le texte entier tel que son auteur l'a laissé, et dit quelles versions il avait sous les
 * yeux. Le texte réuni garde les lignes ajoutées de chaque côté ; une ligne n'en sort que si quelqu'un qui la voyait l'a retirée ou changée. Deux
 * personnes qui changent la même ligne sans se voir laissent donc les deux.
 *
 * Fonction pure de l'ensemble des versions et de leur ordre : chaque ordinateur obtient le même texte. Une version qui avait vu toutes les autres donne
 * exactement son texte.
 */

export interface TextVersion {
  text: string;
  /** L'auteur avait-il sous les yeux cette version-là, rangée avant la sienne ? */
  knows(earlier: number): boolean;
}

/** Une ligne, et chaque version qui l'a écrite ; `gone` : celles qui l'en ont retirée. */
interface Line {
  text: string;
  from: { by: number; gone: number[] }[];
}

/** Comparaisons encore permises ; `isShort` : il en aurait fallu plus. */
interface Budget {
  left: number;
  isShort: boolean;
}

/** Au-delà, les textes ne se réunissent pas : un contenu fait pour cela ne doit occuper personne. */
export const SHARED_TEXT_LIMITS = { lines: 50_000, compared: 40_000_000, comparedAtOnce: 4_000_000 };

const linesOf = (text: string): string[] => text.split('\n');

/** Texte réuni des versions, de la plus ancienne à la plus récente ; `null` : trop long pour être réuni, ou aucune version. */
export function joinVersions(versions: readonly TextVersion[], maxLength = Infinity): string | null {
  if (versions.length === 0) return null;
  const start = lastShared(versions);
  const first = versions[start]!;
  if (start === versions.length - 1) return first.text;
  let doc: Line[] = linesOf(first.text).map((text) => ({ text, from: [{ by: start, gone: [] }] }));
  const budget: Budget = { left: SHARED_TEXT_LIMITS.compared, isShort: false };
  for (let n = start + 1; n < versions.length; n++) {
    const knows = versions.slice(0, n).map((_, i) => i >= start && versions[n]!.knows(i));
    doc = withVersion(doc, n, linesOf(versions[n]!.text), (i) => knows[i]!, budget);
    // Trop de lignes changées pour les comparer : les réunir quand même doublerait le texte.
    if (budget.isShort || doc.length > SHARED_TEXT_LIMITS.lines) return null;
  }
  const text = doc.filter((l) => l.from.some((f) => f.gone.length === 0)).map((l) => l.text).join('\n');
  return text.length > maxLength ? null : text;
}

/** Une saisie en cours (`mine`) et un texte enregistré entre-temps (`theirs`), tous deux partis de `base`. */
export const joinTwo = (base: string, theirs: string, mine: string): string | null =>
  joinVersions([base, theirs, mine].map((text, n) => ({ text, knows: (i) => i === 0 && n > 0 })));

/** Où remettre le curseur quand le texte du champ change de lui-même : au même endroit de la même ligne, ou à la fin de la précédente. */
export function caretAfter(before: string, after: string, at: number): number {
  const [old, now] = [linesOf(before), linesOf(after)];
  const above = linesOf(before.slice(0, at));
  const kept = new Map(pairs(old, now, { left: SHARED_TEXT_LIMITS.comparedAtOnce, isShort: false }));
  const startOf = (line: number): number => now.slice(0, line).reduce((n, l) => n + l.length + 1, 0);
  const own = kept.get(above.length - 1);
  if (own !== undefined) return startOf(own) + above.at(-1)!.length;
  for (let line = above.length - 2; line >= 0; line--) if (kept.has(line)) return startOf(kept.get(line)!) + old[line]!.length;
  return Math.min(at, after.length);
}

/** Dernière version que toutes les suivantes avaient vue, et qui avait vu toutes celles d'avant : rien d'antérieur ne compte plus. */
function lastShared(versions: readonly TextVersion[]): number {
  const upTo = (n: number): boolean => versions.slice(0, n).every((_, i) => versions[n]!.knows(i));
  for (let n = versions.length - 1; n > 0; n--) if (versions.slice(n + 1).every((v) => v.knows(n)) && upTo(n)) return n;
  return 0;
}

function withVersion(doc: readonly Line[], n: number, next: readonly string[], knows: (i: number) => boolean, budget: Budget): Line[] {
  const seen = (l: Line): Line['from'] => l.from.filter((f) => knows(f.by) && !f.gone.some(knows));
  const visible = doc.filter((l) => seen(l).length > 0);
  const kept = pairs(visible.map((l) => l.text), next, budget);
  const at = new Map(visible.map((l, i) => [l, i]));
  /** Lignes ajoutées juste après chaque ligne gardée, dans l'ordre ; `-1` : au tout début. */
  const added = new Map<number, string[]>();
  let after = -1;
  const target = new Map(kept.map(([v, k]) => [k, v]));
  next.forEach((text, k) => {
    const v = target.get(k);
    if (v !== undefined) after = v;
    else if (added.has(after)) added.get(after)!.push(text);
    else added.set(after, [text]);
  });
  const stays = new Set(kept.map(([v]) => v));
  const out: Line[] = [];
  /** Écrites au même endroit par quelqu'un d'autre au même moment, les mêmes lignes ne se répètent pas. */
  let waiting: readonly string[] = added.get(-1) ?? [];
  let done = 0;
  const flush = (): void => {
    for (; done < waiting.length; done++) out.push({ text: waiting[done]!, from: [{ by: n, gone: [] }] });
  };
  for (const line of doc) {
    const v = at.get(line);
    if (v === undefined) {
      if (done < waiting.length && line.text === waiting[done]) {
        out.push({ text: line.text, from: [...line.from, { by: n, gone: [] }] });
        done++;
      } else {
        flush();
        out.push(line);
      }
      continue;
    }
    flush();
    if (stays.has(v)) out.push(line);
    else {
      const mine = new Set(seen(line));
      out.push({ text: line.text, from: line.from.map((f) => (mine.has(f) ? { by: f.by, gone: [...f.gone, n] } : f)) });
    }
    if (stays.has(v)) [waiting, done] = [added.get(v) ?? [], 0];
  }
  flush();
  return out;
}

/** Lignes communes aux deux textes, dans l'ordre : la plus longue suite, une fois ôtés le début et la fin identiques. */
function pairs(a: readonly string[], b: readonly string[], budget: Budget): [number, number][] {
  const out: [number, number][] = [];
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) out.push([head, head++]);
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const [rows, cols] = [a.length - head - tail, b.length - head - tail];
  const size = rows * cols;
  if (size > Math.min(SHARED_TEXT_LIMITS.comparedAtOnce, budget.left)) budget.isShort = true;
  else if (size > 0) {
    budget.left -= size;
    const width = cols + 1;
    const best = new Uint32Array((rows + 1) * width);
    for (let i = rows - 1; i >= 0; i--) for (let j = cols - 1; j >= 0; j--) best[i * width + j] = a[head + i] === b[head + j] ? best[(i + 1) * width + j + 1]! + 1 : Math.max(best[(i + 1) * width + j]!, best[i * width + j + 1]!);
    for (let i = 0, j = 0; i < rows && j < cols; ) {
      if (a[head + i] === b[head + j]) out.push([head + i++, head + j++]);
      else if (best[(i + 1) * width + j]! >= best[i * width + j + 1]!) i++;
      else j++;
    }
  }
  for (let t = tail; t > 0; t--) out.push([a.length - t, b.length - t]);
  return out;
}

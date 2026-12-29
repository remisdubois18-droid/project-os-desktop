/**
 * Versions d'un document faites en même temps (D-538). Chaque version dit de quelle version elle part (`base`). Deux personnes qui
 * écrivent chacune de leur côté font donc deux branches : les deux versions sont gardées, et celle qui n'est pas la version en cours
 * est montrée « à part » jusqu'à ce que quelqu'un la fusionne ou dise l'avoir vue. Calcul seul : ni base de données, ni écran.
 */

/** Origine d'une version qui n'en suit aucune (première version). Distincte de `null` : version d'avant ce suivi, qui suit la précédente. */
export const NO_BASE = '';

export interface LineageVersion {
  id: string;
  version: number;
  /** Version de départ ; `NO_BASE` : aucune ; `null` : non relevée. */
  base: string | null;
  sha256: string;
}

/** `version` tient compte de `seen` : fusion des deux, ou « j'ai vu cette version » dit par une personne. */
export interface LineageLink {
  version: string;
  seen: string;
}

export interface ApartVersion {
  id: string;
  /** Dernière version commune avec la version en cours ; `null` : aucune. */
  common: string | null;
}

/**
 * Versions de départ de chaque version. Une version de départ absente (effacée depuis, ou pas encore arrivée) est remplacée par la
 * version qui précède la première qui la cite : deux versions parties d'elle restent deux branches.
 */
function parentsOf(rows: readonly LineageVersion[], links: readonly LineageLink[]): Map<string, string[]> {
  const known = new Set(rows.map((r) => r.id));
  const standIn = new Map<string, string | null>();
  const parents = new Map<string, string[]>();
  rows.forEach((r, i) => {
    const before = rows[i - 1]?.id ?? null;
    let from: string | null;
    if (r.base === null) from = before;
    else if (r.base === NO_BASE) from = null;
    else if (known.has(r.base) && r.base !== r.id) from = r.base;
    else {
      if (!standIn.has(r.base)) standIn.set(r.base, before);
      from = standIn.get(r.base)!;
    }
    parents.set(r.id, from === null ? [] : [from]);
  });
  for (const l of links) if (known.has(l.seen)) parents.get(l.version)?.push(l.seen);
  return parents;
}

/** Une version et toutes celles dont elle part. */
function history(id: string, parents: ReadonlyMap<string, readonly string[]>): Set<string> {
  const out = new Set<string>();
  const todo = [id];
  for (let at = todo.pop(); at !== undefined; at = todo.pop()) {
    if (out.has(at)) continue;
    out.add(at);
    todo.push(...(parents.get(at) ?? []));
  }
  return out;
}

/** Dernière version que `a` et `b` ont en commun (l'une d'elles si l'autre la reprend) ; `null` : aucune. `rows` : dans l'ordre des numéros. */
export function lastCommon(rows: readonly LineageVersion[], links: readonly LineageLink[], a: string, b: string): string | null {
  const parents = parentsOf(rows, links);
  const [one, two] = [history(a, parents), history(b, parents)];
  return rows.filter((r) => one.has(r.id) && two.has(r.id)).at(-1)?.id ?? null;
}

/** Vrai si chaque version suit la précédente : rien à part, sans lire l'historique. `rows` : dans l'ordre des numéros. */
export const isStraight = (rows: readonly LineageVersion[]): boolean => rows.every((r, i) => r.base === null || r.base === (rows[i - 1]?.id ?? NO_BASE));

/**
 * Versions que la version en cours (la dernière) ne reprend pas : la dernière de chaque branche, dans l'ordre des numéros. Un contenu
 * identique à une version de la branche en cours n'est pas montré : rien ne serait perdu. `rows` : dans l'ordre des numéros.
 */
export function apartVersions(rows: readonly LineageVersion[], links: readonly LineageLink[] = []): ApartVersion[] {
  const current = rows.at(-1);
  if (current === undefined || isStraight(rows)) return [];
  const parents = parentsOf(rows, links);
  const mainline = history(current.id, parents);
  const contents = new Set(rows.filter((r) => mainline.has(r.id)).map((r) => r.sha256));
  const others = rows.filter((r) => !mainline.has(r.id));
  const followed = new Set(others.flatMap((r) => [...history(r.id, parents)].filter((id) => id !== r.id)));
  return others
    .filter((r) => !followed.has(r.id) && !contents.has(r.sha256))
    .map((r) => {
      const own = history(r.id, parents);
      return { id: r.id, common: rows.filter((x) => own.has(x.id) && mainline.has(x.id)).at(-1)?.id ?? null };
    });
}

/**
 * Génération dont une version est la suite (D-881) : on remonte de version en version, et une reprise mène à celle dont elle a le contenu.
 * Sans reprise, c'est la dernière génération avant elle. `rows` : de la plus ancienne à la plus récente.
 */
export function generationBehind<T extends { id: string }>(rows: readonly T[], row: T, generated: (r: T) => boolean, resumedFrom: (r: T) => string | undefined): T | undefined {
  for (let at = rows.indexOf(row); at >= 0; ) {
    const r = rows[at]!;
    if (generated(r)) return r;
    const from = resumedFrom(r);
    const source = from === undefined ? -1 : rows.findIndex((x) => x.id === from);
    at = source >= 0 && source < at ? source : at - 1;
  }
  return undefined;
}
